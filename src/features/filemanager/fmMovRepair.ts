/**
 * Pure-TypeScript ISO-BMFF / QuickTime (.mov / .mp4) multi-`stsd` inspector & lossless track splitter.
 *
 * When QuickTime Player or some lossless joiners concatenate clips with different resolutions, H.264/HEVC profiles,
 * or levels, they write a single video track with multiple `stsd` (sample description) entries. Plain `ffmpeg`
 * frequently fails to swap SPS/PPS (`avcC`/`hvcC`) extradata cleanly across those transitions, producing green
 * blocks and decode errors. This module inspects the container atoms directly and splits multi-`stsd` video tracks
 * into standalone single-`stsd` `.mov` segments with streaming `mdat` copies (zero Python dependency).
 */
import * as fs from "fs";
import * as nodePath from "path";

interface BoxHeader {
  type: string;
  offset: number;
  size: number;
  headerSize: number;
  end: number;
}

/** Inspection summary describing whether a MOV/MP4 container switches between multiple video `stsd` entries. */
export interface MovStsdReport {
  isBmff: boolean;
  hasMultipleVideoStsd: boolean;
  videoStsdCount: number;
  segmentCount: number;
  videoTimescale: number;
  totalSamples: number;
}

const CONTAINER_TYPES = new Set([
  "moov",
  "trak",
  "mdia",
  "minf",
  "stbl",
  "edts",
  "dinf",
]);

function readBoxHeader(
  fd: number,
  offset: number,
  limit: number,
): BoxHeader | null {
  if (offset + 8 > limit) return null;
  const hdr = Buffer.allocUnsafe(16);
  const read = fs.readSync(fd, hdr, 0, Math.min(16, limit - offset), offset);
  if (read < 8) return null;
  let size = hdr.readUInt32BE(0);
  const type = hdr.toString("ascii", 4, 8);
  let headerSize = 8;
  if (size === 1) {
    if (read < 16) return null;
    const big = hdr.readBigUInt64BE(8);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(big);
    headerSize = 16;
  } else if (size === 0) {
    size = limit - offset;
  }
  if (size < headerSize || offset + size > limit) return null;
  return { type, offset, size, headerSize, end: offset + size };
}

function listBoxes(fd: number, start: number, end: number): BoxHeader[] {
  const out: BoxHeader[] = [];
  let pos = start;
  while (pos < end) {
    const b = readBoxHeader(fd, pos, end);
    if (!b) break;
    out.push(b);
    pos = b.end;
  }
  return out;
}

function readBoxPayload(
  fd: number,
  box: BoxHeader,
  maxBytes = 64 * 1024 * 1024,
): Buffer {
  const len = box.size - box.headerSize;
  if (len < 0 || len > maxBytes) {
    throw new Error(
      `Box ${box.type} exceeds safe in-memory limit (${len} bytes).`,
    );
  }
  const buf = Buffer.allocUnsafe(len);
  let got = 0;
  while (got < len) {
    const n = fs.readSync(
      fd,
      buf,
      got,
      len - got,
      box.offset + box.headerSize + got,
    );
    if (n <= 0) break;
    got += n;
  }
  return got === len ? buf : buf.subarray(0, got);
}

function parseStsdEntries(stsdPayload: Buffer): {
  versionFlags: Buffer;
  entries: Buffer[];
} {
  if (stsdPayload.length < 8)
    return { versionFlags: Buffer.alloc(4), entries: [] };
  const versionFlags = Buffer.from(stsdPayload.subarray(0, 4));
  const count = stsdPayload.readUInt32BE(4);
  const entries: Buffer[] = [];
  let pos = 8;
  for (let i = 0; i < count && pos + 8 <= stsdPayload.length; i++) {
    const sz = stsdPayload.readUInt32BE(pos);
    if (sz < 8 || pos + sz > stsdPayload.length) break;
    entries.push(Buffer.from(stsdPayload.subarray(pos, pos + sz)));
    pos += sz;
  }
  return { versionFlags, entries };
}

function parseStsc(
  payload: Buffer,
): Array<{ firstChunk: number; samplesPerChunk: number; descIdx: number }> {
  if (payload.length < 8) return [];
  const count = payload.readUInt32BE(4);
  const rows: Array<{
    firstChunk: number;
    samplesPerChunk: number;
    descIdx: number;
  }> = [];
  for (let i = 0; i < count && 8 + (i + 1) * 12 <= payload.length; i++) {
    const off = 8 + i * 12;
    rows.push({
      firstChunk: payload.readUInt32BE(off),
      samplesPerChunk: payload.readUInt32BE(off + 4),
      descIdx: payload.readUInt32BE(off + 8),
    });
  }
  return rows;
}

function parseChunkOffsets(stco: Buffer | null, co64: Buffer | null): number[] {
  const offsets: number[] = [];
  if (stco && stco.length >= 8) {
    const count = stco.readUInt32BE(4);
    for (let i = 0; i < count && 8 + (i + 1) * 4 <= stco.length; i++) {
      offsets.push(stco.readUInt32BE(8 + i * 4));
    }
  } else if (co64 && co64.length >= 8) {
    const count = co64.readUInt32BE(4);
    for (let i = 0; i < count && 8 + (i + 1) * 8 <= co64.length; i++) {
      offsets.push(Number(co64.readBigUInt64BE(8 + i * 8)));
    }
  }
  return offsets;
}

function parseStsz(payload: Buffer): number[] {
  if (payload.length < 12) return [];
  const sampleSize = payload.readUInt32BE(4);
  const count = payload.readUInt32BE(8);
  const sizes: number[] = new Array(count);
  if (sampleSize !== 0) {
    sizes.fill(sampleSize);
    return sizes;
  }
  for (let i = 0; i < count && 12 + (i + 1) * 4 <= payload.length; i++) {
    sizes[i] = payload.readUInt32BE(12 + i * 4);
  }
  return sizes;
}

function parseStts(payload: Buffer): number[] {
  if (payload.length < 8) return [];
  const count = payload.readUInt32BE(4);
  const deltas: number[] = [];
  for (let i = 0; i < count && 8 + (i + 1) * 8 <= payload.length; i++) {
    const off = 8 + i * 8;
    const sc = payload.readUInt32BE(off);
    const sd = payload.readUInt32BE(off + 4);
    for (let j = 0; j < sc; j++) deltas.push(sd);
  }
  return deltas;
}

function parseCtts(payload: Buffer | null): Array<number> | null {
  if (!payload || payload.length < 8) return null;
  const version = payload[0]!;
  const count = payload.readUInt32BE(4);
  const offsets: number[] = [];
  for (let i = 0; i < count && 8 + (i + 1) * 8 <= payload.length; i++) {
    const off = 8 + i * 8;
    const sc = payload.readUInt32BE(off);
    const co =
      version === 1
        ? payload.readInt32BE(off + 4)
        : payload.readUInt32BE(off + 4);
    for (let j = 0; j < sc; j++) offsets.push(co);
  }
  return offsets;
}

function parseStss(payload: Buffer | null): Set<number> | null {
  if (!payload || payload.length < 8) return null;
  const count = payload.readUInt32BE(4);
  const set = new Set<number>();
  for (let i = 0; i < count && 8 + (i + 1) * 4 <= payload.length; i++) {
    set.add(payload.readUInt32BE(8 + i * 4));
  }
  return set;
}

function findVideoTrack(
  fd: number,
  moov: BoxHeader,
): {
  trak: BoxHeader;
  mdia: BoxHeader;
  minf: BoxHeader;
  stbl: BoxHeader;
  hdlrPayload: Buffer;
  mdhdPayload: Buffer;
  tkhdPayload: Buffer;
  vmhdPayload: Buffer | null;
  dinfRaw: Buffer | null;
  timescale: number;
} | null {
  const moovChildren = listBoxes(fd, moov.offset + moov.headerSize, moov.end);
  for (const trak of moovChildren) {
    if (trak.type !== "trak") continue;
    const trakChildren = listBoxes(fd, trak.offset + trak.headerSize, trak.end);
    const tkhd = trakChildren.find((b) => b.type === "tkhd");
    const mdia = trakChildren.find((b) => b.type === "mdia");
    if (!mdia || !tkhd) continue;
    const mdiaChildren = listBoxes(fd, mdia.offset + mdia.headerSize, mdia.end);
    const hdlr = mdiaChildren.find((b) => b.type === "hdlr");
    const mdhd = mdiaChildren.find((b) => b.type === "mdhd");
    const minf = mdiaChildren.find((b) => b.type === "minf");
    if (!hdlr || !mdhd || !minf) continue;
    const hdlrPayload = readBoxPayload(fd, hdlr, 1024 * 1024);
    if (hdlrPayload.length < 12) continue;
    const subtype = hdlrPayload.toString("ascii", 8, 12);
    if (subtype !== "vide") continue;
    const minfChildren = listBoxes(fd, minf.offset + minf.headerSize, minf.end);
    const stbl = minfChildren.find((b) => b.type === "stbl");
    if (!stbl) continue;
    const mdhdPayload = readBoxPayload(fd, mdhd, 64 * 1024);
    const timescale =
      mdhdPayload.length >= 20
        ? mdhdPayload[0] === 1
          ? mdhdPayload.readUInt32BE(20)
          : mdhdPayload.readUInt32BE(12)
        : 600;
    const vmhd = minfChildren.find((b) => b.type === "vmhd");
    const dinf = minfChildren.find((b) => b.type === "dinf");
    const dinfRaw = dinf
      ? (() => {
          const raw = Buffer.allocUnsafe(dinf.size);
          fs.readSync(fd, raw, 0, dinf.size, dinf.offset);
          return raw;
        })()
      : null;
    return {
      trak,
      mdia,
      minf,
      stbl,
      hdlrPayload,
      mdhdPayload,
      tkhdPayload: readBoxPayload(fd, tkhd, 64 * 1024),
      vmhdPayload: vmhd ? readBoxPayload(fd, vmhd, 64 * 1024) : null,
      dinfRaw,
      timescale: timescale > 0 ? timescale : 600,
    };
  }
  return null;
}

function makeBox(type: string, payload: Buffer): Buffer {
  const out = Buffer.allocUnsafe(8 + payload.length);
  out.writeUInt32BE(out.length, 0);
  out.write(type, 4, 4, "ascii");
  payload.copy(out, 8);
  return out;
}

function makeContainer(type: string, children: Buffer[]): Buffer {
  return makeBox(type, Buffer.concat(children));
}

function buildFtyp(): Buffer {
  const payload = Buffer.alloc(16);
  payload.write("qt  ", 0, 4, "ascii");
  payload.writeUInt32BE(0, 4);
  payload.write("qt  ", 8, 4, "ascii");
  payload.write("isom", 12, 4, "ascii");
  return makeBox("ftyp", payload);
}

function buildDefaultDinf(): Buffer {
  const url = Buffer.alloc(4);
  url.writeUInt32BE(1, 0); // self-contained flag
  const urlBox = makeBox("url ", url);
  const drefPayload = Buffer.alloc(8);
  drefPayload.writeUInt32BE(1, 4);
  const dref = makeBox("dref", Buffer.concat([drefPayload, urlBox]));
  return makeContainer("dinf", [dref]);
}

function buildMvhd(timescale: number, duration: number): Buffer {
  const b = Buffer.alloc(100);
  b.writeUInt32BE(timescale, 12);
  b.writeUInt32BE(duration >>> 0, 16);
  b.writeUInt32BE(0x00010000, 20); // rate 1.0
  b.writeUInt16BE(0x0100, 24); // volume 1.0
  b.writeUInt32BE(0x00010000, 36); // identity matrix
  b.writeUInt32BE(0x00010000, 52);
  b.writeUInt32BE(0x40000000, 68);
  b.writeUInt32BE(2, 96); // next_track_ID
  return makeBox("mvhd", b);
}

function patchDuration(
  payload: Buffer,
  duration: number,
  isMdhd: boolean,
): Buffer {
  const out = Buffer.from(payload);
  const ver = out[0] ?? 0;
  if (ver === 1) {
    const off = isMdhd ? 24 : 28;
    if (out.length >= off + 8)
      out.writeBigUInt64BE(BigInt(Math.max(0, duration)), off);
  } else {
    const off = isMdhd ? 16 : 20;
    if (out.length >= off + 4)
      out.writeUInt32BE(Math.max(0, duration) >>> 0, off);
  }
  return out;
}

function buildRunLengthStts(deltas: number[]): Buffer {
  const runs: Array<[number, number]> = [];
  for (const d of deltas) {
    const last = runs[runs.length - 1];
    if (last && last[1] === d) last[0]++;
    else runs.push([1, d]);
  }
  const buf = Buffer.allocUnsafe(8 + runs.length * 8);
  buf.writeUInt32BE(0, 0);
  buf.writeUInt32BE(runs.length, 4);
  for (let i = 0; i < runs.length; i++) {
    buf.writeUInt32BE(runs[i]![0], 8 + i * 8);
    buf.writeUInt32BE(runs[i]![1], 12 + i * 8);
  }
  return makeBox("stts", buf);
}

function buildRunLengthCtts(offsets: number[]): Buffer {
  const needsSigned = offsets.some((x) => x < 0);
  const runs: Array<[number, number]> = [];
  for (const o of offsets) {
    const last = runs[runs.length - 1];
    if (last && last[1] === o) last[0]++;
    else runs.push([1, o]);
  }
  const buf = Buffer.allocUnsafe(8 + runs.length * 8);
  buf.writeUInt32BE(needsSigned ? 0x01000000 : 0, 0);
  buf.writeUInt32BE(runs.length, 4);
  for (let i = 0; i < runs.length; i++) {
    buf.writeUInt32BE(runs[i]![0], 8 + i * 8);
    if (needsSigned) buf.writeInt32BE(runs[i]![1], 12 + i * 8);
    else buf.writeUInt32BE(runs[i]![1], 12 + i * 8);
  }
  return makeBox("ctts", buf);
}

function buildStss(indices: number[]): Buffer {
  const buf = Buffer.allocUnsafe(8 + indices.length * 4);
  buf.writeUInt32BE(0, 0);
  buf.writeUInt32BE(indices.length, 4);
  for (let i = 0; i < indices.length; i++) {
    buf.writeUInt32BE(indices[i]!, 8 + i * 4);
  }
  return makeBox("stss", buf);
}

function buildStsz(sizes: number[]): Buffer {
  const buf = Buffer.allocUnsafe(12 + sizes.length * 4);
  buf.writeUInt32BE(0, 0);
  buf.writeUInt32BE(0, 4);
  buf.writeUInt32BE(sizes.length, 8);
  for (let i = 0; i < sizes.length; i++) {
    buf.writeUInt32BE(sizes[i]!, 12 + i * 4);
  }
  return makeBox("stsz", buf);
}

function buildStscSingle(samplesPerChunk: number): Buffer {
  const buf = Buffer.alloc(20);
  buf.writeUInt32BE(1, 4);
  buf.writeUInt32BE(1, 8); // first_chunk
  buf.writeUInt32BE(samplesPerChunk, 12);
  buf.writeUInt32BE(1, 16); // single stsd index = 1
  return makeBox("stsc", buf);
}

function buildCo64Single(offset: number): Buffer {
  const buf = Buffer.alloc(16);
  buf.writeUInt32BE(1, 4);
  buf.writeBigUInt64BE(BigInt(offset), 8);
  return makeBox("co64", buf);
}

/**
 * Inspects a QuickTime / MP4 file and reports whether its primary video track contains multiple `stsd`
 * sample descriptions (the hallmark of QuickTime-merged multi-format videos that cause green blocks).
 */
export function inspectMovStsd(filePath: string): MovStsdReport {
  const empty: MovStsdReport = {
    isBmff: false,
    hasMultipleVideoStsd: false,
    videoStsdCount: 0,
    segmentCount: 0,
    videoTimescale: 0,
    totalSamples: 0,
  };
  let fd = -1;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 16) return empty;
    fd = fs.openSync(filePath, "r");
    const top = listBoxes(fd, 0, stat.size);
    const hasBmffMagic = top.some(
      (b) => b.type === "ftyp" || b.type === "moov",
    );
    const moov = top.find((b) => b.type === "moov");
    if (!hasBmffMagic || !moov) return empty;
    const vid = findVideoTrack(fd, moov);
    if (!vid) return { ...empty, isBmff: true };
    const stblChildren = listBoxes(
      fd,
      vid.stbl.offset + vid.stbl.headerSize,
      vid.stbl.end,
    );
    const stsdBox = stblChildren.find((b) => b.type === "stsd");
    const stscBox = stblChildren.find((b) => b.type === "stsc");
    const stszBox = stblChildren.find((b) => b.type === "stsz");
    if (!stsdBox || !stscBox) return { ...empty, isBmff: true };
    const { entries } = parseStsdEntries(
      readBoxPayload(fd, stsdBox, 8 * 1024 * 1024),
    );
    const stsc = parseStsc(readBoxPayload(fd, stscBox, 16 * 1024 * 1024));
    const totalSamples = stszBox
      ? parseStsz(readBoxPayload(fd, stszBox, 32 * 1024 * 1024)).length
      : 0;

    let segmentCount = 0;
    let prevDesc = -1;
    for (const row of stsc) {
      if (row.descIdx !== prevDesc) {
        segmentCount++;
        prevDesc = row.descIdx;
      }
    }
    return {
      isBmff: true,
      hasMultipleVideoStsd: entries.length > 1 || segmentCount > 1,
      videoStsdCount: entries.length,
      segmentCount: Math.max(segmentCount, entries.length > 0 ? 1 : 0),
      videoTimescale: vid.timescale,
      totalSamples,
    };
  } catch {
    return empty;
  } finally {
    if (fd >= 0) fs.closeSync(fd);
  }
}

interface SampleSegment {
  descIdx: number;
  offsets: number[];
  sizes: number[];
  deltas: number[];
  ctts: number[] | null;
  keyframes: number[];
}

/**
 * Splits a multi-`stsd` QuickTime `.mov`/`.mp4` video track into standalone single-`stsd` `.mov` segment files
 * inside `outDir`, streaming sample byte ranges from `mdat` without re-encoding.
 * Returns `[]` if the file has only one `stsd` entry or cannot be split safely.
 */
export function splitMultiStsdMovToSegments(
  filePath: string,
  outDir: string,
): string[] {
  let fd = -1;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 16) return [];
    fd = fs.openSync(filePath, "r");
    const top = listBoxes(fd, 0, stat.size);
    const moov = top.find((b) => b.type === "moov");
    if (!moov) return [];
    const vid = findVideoTrack(fd, moov);
    if (!vid) return [];
    const stblChildren = listBoxes(
      fd,
      vid.stbl.offset + vid.stbl.headerSize,
      vid.stbl.end,
    );
    const stsdBox = stblChildren.find((b) => b.type === "stsd");
    const stscBox = stblChildren.find((b) => b.type === "stsc");
    const stszBox = stblChildren.find((b) => b.type === "stsz");
    const sttsBox = stblChildren.find((b) => b.type === "stts");
    const cttsBox = stblChildren.find((b) => b.type === "ctts");
    const stssBox = stblChildren.find((b) => b.type === "stss");
    const stcoBox = stblChildren.find((b) => b.type === "stco");
    const co64Box = stblChildren.find((b) => b.type === "co64");
    if (
      !stsdBox ||
      !stscBox ||
      !stszBox ||
      !sttsBox ||
      (!stcoBox && !co64Box)
    ) {
      return [];
    }

    const stsd = parseStsdEntries(readBoxPayload(fd, stsdBox, 8 * 1024 * 1024));
    const stsc = parseStsc(readBoxPayload(fd, stscBox, 16 * 1024 * 1024));
    const chunkOffsets = parseChunkOffsets(
      stcoBox ? readBoxPayload(fd, stcoBox, 32 * 1024 * 1024) : null,
      co64Box ? readBoxPayload(fd, co64Box, 32 * 1024 * 1024) : null,
    );
    const sampleSizes = parseStsz(
      readBoxPayload(fd, stszBox, 32 * 1024 * 1024),
    );
    const sampleDeltas = parseStts(
      readBoxPayload(fd, sttsBox, 32 * 1024 * 1024),
    );
    const ctts = parseCtts(
      cttsBox ? readBoxPayload(fd, cttsBox, 32 * 1024 * 1024) : null,
    );
    const stss = parseStss(
      stssBox ? readBoxPayload(fd, stssBox, 16 * 1024 * 1024) : null,
    );

    if (
      stsd.entries.length <= 1 ||
      !stsc.length ||
      !chunkOffsets.length ||
      !sampleSizes.length
    ) {
      return [];
    }

    const segments: SampleSegment[] = [];
    let sampleIdx = 0;
    let stscIdx = 0;
    for (
      let chunkNum = 1;
      chunkNum <= chunkOffsets.length && sampleIdx < sampleSizes.length;
      chunkNum++
    ) {
      while (
        stscIdx + 1 < stsc.length &&
        stsc[stscIdx + 1]!.firstChunk <= chunkNum
      ) {
        stscIdx++;
      }
      const entry = stsc[stscIdx]!;
      const descIdx = entry.descIdx;
      if (descIdx < 1 || descIdx > stsd.entries.length) return [];

      let seg = segments[segments.length - 1];
      if (!seg || seg.descIdx !== descIdx) {
        seg = {
          descIdx,
          offsets: [],
          sizes: [],
          deltas: [],
          ctts: ctts ? [] : null,
          keyframes: [],
        };
        segments.push(seg);
      }

      let curOff = chunkOffsets[chunkNum - 1]!;
      for (
        let s = 0;
        s < entry.samplesPerChunk && sampleIdx < sampleSizes.length;
        s++
      ) {
        const sz = sampleSizes[sampleIdx]!;
        const delta =
          sampleDeltas[sampleIdx] ??
          sampleDeltas[sampleDeltas.length - 1] ??
          1000;
        if (stss && stss.has(sampleIdx + 1)) {
          seg.keyframes.push(seg.sizes.length + 1);
        }
        seg.offsets.push(curOff);
        seg.sizes.push(sz);
        seg.deltas.push(delta);
        if (seg.ctts && ctts) seg.ctts.push(ctts[sampleIdx] ?? 0);
        curOff += sz;
        sampleIdx++;
      }
    }

    if (segments.length < 2) return [];
    fs.mkdirSync(outDir, { recursive: true });
    const ftyp = buildFtyp();
    const outPaths: string[] = [];
    const copyBuf = Buffer.allocUnsafe(256 * 1024);

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      const stsdEntry = stsd.entries[seg.descIdx - 1]!;
      const totalDuration = seg.deltas.reduce((a, b) => a + b, 0);
      const mdatDataBytes = seg.sizes.reduce((a, b) => a + b, 0);
      const stsdSinglePayload = Buffer.allocUnsafe(8 + stsdEntry.length);
      stsd.versionFlags.copy(stsdSinglePayload, 0);
      stsdSinglePayload.writeUInt32BE(1, 4);
      stsdEntry.copy(stsdSinglePayload, 8);

      const buildMoov = (mdatDataOffset: number): Buffer => {
        const stblItems: Buffer[] = [
          makeBox("stsd", stsdSinglePayload),
          buildRunLengthStts(seg.deltas),
        ];
        if (seg.ctts && seg.ctts.some((v) => v !== 0)) {
          stblItems.push(buildRunLengthCtts(seg.ctts));
        }
        if (seg.keyframes.length > 0) {
          stblItems.push(buildStss(seg.keyframes));
        }
        stblItems.push(
          buildStscSingle(seg.sizes.length),
          buildStsz(seg.sizes),
          buildCo64Single(mdatDataOffset),
        );
        const stbl = makeContainer("stbl", stblItems);
        const minfItems: Buffer[] = [];
        if (vid.vmhdPayload) minfItems.push(makeBox("vmhd", vid.vmhdPayload));
        minfItems.push(vid.dinfRaw ?? buildDefaultDinf(), stbl);
        const minf = makeContainer("minf", minfItems);
        const mdia = makeContainer("mdia", [
          makeBox("mdhd", patchDuration(vid.mdhdPayload, totalDuration, true)),
          makeBox("hdlr", vid.hdlrPayload),
          minf,
        ]);
        const trak = makeContainer("trak", [
          makeBox("tkhd", patchDuration(vid.tkhdPayload, totalDuration, false)),
          mdia,
        ]);
        return makeContainer("moov", [
          buildMvhd(vid.timescale, totalDuration),
          trak,
        ]);
      };

      const dummyMoov = buildMoov(0);
      const mdatHeaderSize = 16; // 64-bit extended mdat header
      const mdatDataOffset = ftyp.length + dummyMoov.length + mdatHeaderSize;
      const moov = buildMoov(mdatDataOffset);
      const mdatHeader = Buffer.allocUnsafe(16);
      mdatHeader.writeUInt32BE(1, 0);
      mdatHeader.write("mdat", 4, 4, "ascii");
      mdatHeader.writeBigUInt64BE(BigInt(mdatHeaderSize + mdatDataBytes), 8);

      const segPath = nodePath.join(
        outDir,
        `seg_${String(i + 1).padStart(3, "0")}.mov`,
      );
      const outFd = fs.openSync(segPath, "w");
      try {
        fs.writeSync(outFd, ftyp);
        fs.writeSync(outFd, moov);
        fs.writeSync(outFd, mdatHeader);
        for (let s = 0; s < seg.sizes.length; s++) {
          let rem = seg.sizes[s]!;
          let srcOff = seg.offsets[s]!;
          while (rem > 0) {
            const toRead = Math.min(rem, copyBuf.length);
            const got = fs.readSync(fd, copyBuf, 0, toRead, srcOff);
            if (got <= 0)
              throw new Error("Unexpected EOF while copying sample data");
            fs.writeSync(outFd, copyBuf, 0, got);
            srcOff += got;
            rem -= got;
          }
        }
      } finally {
        fs.closeSync(outFd);
      }
      outPaths.push(segPath);
    }

    return outPaths;
  } catch {
    return [];
  } finally {
    if (fd >= 0) fs.closeSync(fd);
  }
}

export { CONTAINER_TYPES as _MOV_CONTAINER_TYPES };
