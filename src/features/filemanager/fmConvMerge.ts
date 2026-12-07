/**
 * "Media God" audio & video merging, probing, layout, muxing, and missing media recipes.
 *
 * Handles mixed codecs, resolutions, frame rates, rotations, sample rates, mono/stereo layouts,
 * partial silent video clips, all-silent video clips, crossfades, silence gaps, loudness matching,
 * auto chapter markers, lossless stream copy auto-detection, audio mixing with auto-ducking,
 * video collages/PiP, multi-track muxing, photo slideshows, target-MB compression, splitting,
 * chaptered M4B audiobooks, and image logo watermarks.
 */
import * as fsp from "fs/promises";
import * as nodePath from "path";
import {
  AUDIO_FORMATS,
  AUDIO_NEED,
  AUD_IN,
  BASE,
  FASTSTART,
  H264,
  ORDER_OPTION,
  VID_IN,
  audioCodecArgs,
  extOfPath,
  ffEngine,
  sameCodec,
  snd,
  vid,
} from "./fmConvMedia";
import { optBool, optNum, optStr, type OptionValues } from "./fmConvOptions";
import {
  choiceOpt,
  exts,
  numberOpt,
  textOpt,
  toggleOpt,
  type BuildContext,
  type ConvDef,
  type MediaStreamProbe,
} from "./fmConvTypes";

const MERGE_IMG_IN = exts("jpg jpeg png webp bmp tif tiff");
const MERGE_ALL_IN = new Set([...VID_IN, ...AUD_IN, ...MERGE_IMG_IN]);
const H264_CONTAINERS = new Set(["mp4", "mov", "mkv", "m4v"]);

// ---------------------------------------------------------------------------------------------------------------
// Async ffprobe stream inspection & compatibility analysis
// ---------------------------------------------------------------------------------------------------------------

function classifyKindByExt(ext: string): MediaStreamProbe["kind"] {
  const e = ext.toLowerCase();
  if (VID_IN.has(e)) return "video";
  if (AUD_IN.has(e)) return "audio";
  if (MERGE_IMG_IN.has(e)) return "image";
  if (e === "srt" || e === "vtt" || e === "ass" || e === "ssa")
    return "subtitle";
  return "unknown";
}

function parseFrameRate(raw: unknown): number | null {
  if (typeof raw !== "string" || !raw.includes("/")) {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : null;
  }
  const [a, b] = raw.split("/").map(Number);
  if (
    a === undefined ||
    b === undefined ||
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    !b ||
    a <= 0
  )
    return null;
  return Math.round((a / b) * 1000) / 1000;
}

function parseRotation(stream: Record<string, unknown>): number {
  const sideData = Array.isArray(stream.side_data_list)
    ? stream.side_data_list
    : [];
  for (const item of sideData) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).rotation === "number"
    ) {
      const r = Number((item as Record<string, unknown>).rotation);
      return ((Math.round(r) % 360) + 360) % 360;
    }
  }
  const tags =
    stream.tags && typeof stream.tags === "object"
      ? (stream.tags as Record<string, unknown>)
      : null;
  if (tags && tags.rotate !== undefined) {
    const r = Number(tags.rotate);
    if (Number.isFinite(r)) return ((Math.round(r) % 360) + 360) % 360;
  }
  return 0;
}

function fallbackProbe(path: string, sizeBytes = 0): MediaStreamProbe {
  const ext = extOfPath(nodePath.basename(path));
  const kind = classifyKindByExt(ext);
  return {
    path,
    ext,
    kind,
    duration: null,
    hasVideo: kind === "video",
    hasAudio: kind === "audio",
    videoCodec: null,
    width: null,
    height: null,
    fps: null,
    pixFmt: null,
    sar: null,
    rotation: 0,
    audioCodec: null,
    sampleRate: null,
    channels: null,
    channelLayout: null,
    sizeBytes,
  };
}

async function probeSingleStream(
  ffprobeBin: string | null,
  filePath: string,
): Promise<MediaStreamProbe> {
  const ext = extOfPath(nodePath.basename(filePath));
  const kind = classifyKindByExt(ext);
  const st = await fsp.stat(filePath).catch(() => null);
  const sizeBytes = st?.isFile() ? st.size : 0;
  if (!ffprobeBin || kind === "image" || kind === "subtitle") {
    if (!ffprobeBin || kind === "subtitle") {
      return fallbackProbe(filePath, sizeBytes);
    }
  }

  let proc: ReturnType<typeof Bun.spawn> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    proc = Bun.spawn(
      [
        ffprobeBin!,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        `file:${filePath}`,
      ],
      { stdout: "pipe", stderr: "ignore", stdin: "ignore" },
    );
    const timeoutPromise = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), 5000);
    });
    const outPromise = new Response(
      proc.stdout as ReadableStream<Uint8Array>,
    ).text();
    const raced = await Promise.race([outPromise, timeoutPromise]);
    if (raced === "timeout") {
      try {
        proc.kill();
      } catch {}
      return fallbackProbe(filePath, sizeBytes);
    }
    const exitCode = await proc.exited;
    if (exitCode !== 0 || !raced.trim()) {
      return fallbackProbe(filePath, sizeBytes);
    }
    const parsed = JSON.parse(raced) as {
      format?: Record<string, unknown>;
      streams?: Array<Record<string, unknown>>;
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream =
      streams.find(
        (s) =>
          s.codec_type === "video" &&
          (s.disposition as Record<string, unknown> | undefined)
            ?.attached_pic !== 1,
      ) ?? null;
    const audioStream = streams.find((s) => s.codec_type === "audio") ?? null;

    const fmtDur = Number(parsed.format?.duration);
    const vDur = Number(videoStream?.duration);
    const aDur = Number(audioStream?.duration);
    const rawDur =
      Number.isFinite(fmtDur) && fmtDur > 0
        ? fmtDur
        : Number.isFinite(vDur) && vDur > 0
          ? vDur
          : Number.isFinite(aDur) && aDur > 0
            ? aDur
            : null;
    const duration = rawDur !== null ? Math.round(rawDur * 1000) / 1000 : null;

    const rotation = videoStream ? parseRotation(videoStream) : 0;
    const rawW = Number(videoStream?.width);
    const rawH = Number(videoStream?.height);
    const validDims =
      Number.isFinite(rawW) && rawW > 0 && Number.isFinite(rawH) && rawH > 0;
    const swapped = rotation === 90 || rotation === 270;
    const width = validDims ? (swapped ? rawH : rawW) : null;
    const height = validDims ? (swapped ? rawW : rawH) : null;

    const fps = videoStream
      ? (parseFrameRate(videoStream.avg_frame_rate) ??
        parseFrameRate(videoStream.r_frame_rate))
      : null;

    const sr = Number(audioStream?.sample_rate);
    const ch = Number(audioStream?.channels);
    const detectedKind: MediaStreamProbe["kind"] =
      kind === "image"
        ? "image"
        : videoStream
          ? "video"
          : audioStream
            ? "audio"
            : kind;

    return {
      path: filePath,
      ext,
      kind: detectedKind,
      duration,
      hasVideo: !!videoStream && detectedKind !== "image",
      hasAudio: !!audioStream,
      videoCodec:
        typeof videoStream?.codec_name === "string"
          ? videoStream.codec_name
          : null,
      width,
      height,
      fps,
      pixFmt:
        typeof videoStream?.pix_fmt === "string" ? videoStream.pix_fmt : null,
      sar:
        typeof videoStream?.sample_aspect_ratio === "string"
          ? videoStream.sample_aspect_ratio
          : null,
      rotation,
      audioCodec:
        typeof audioStream?.codec_name === "string"
          ? audioStream.codec_name
          : null,
      sampleRate: Number.isFinite(sr) && sr > 0 ? sr : null,
      channels: Number.isFinite(ch) && ch > 0 ? ch : null,
      channelLayout:
        typeof audioStream?.channel_layout === "string"
          ? audioStream.channel_layout
          : null,
      sizeBytes,
    };
  } catch {
    return fallbackProbe(filePath, sizeBytes);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Probes stream metadata for multiple media paths using `ffprobe` with bounded concurrency. */
export async function probeMediaStreams(
  ffprobeBin: string | null,
  paths: string[],
): Promise<MediaStreamProbe[]> {
  if (!paths.length) return [];
  const results = new Array<MediaStreamProbe>(paths.length);
  let cursor = 0;
  const workerCount = Math.min(8, paths.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < paths.length) {
      const idx = cursor++;
      results[idx] = await probeSingleStream(ffprobeBin, paths[idx]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Compatibility summary computed across a sequence of probed media clips. */
export interface MergeCompatibility {
  canStreamCopy: boolean;
  reasons: string[];
  recommendedMode: "copy" | "reencode";
  anyHasVideo: boolean;
  allHaveVideo: boolean;
  anyHasAudio: boolean;
  allHaveAudio: boolean;
  totalDuration: number | null;
  maxWidth: number | null;
  maxHeight: number | null;
  firstWidth: number | null;
  firstHeight: number | null;
  dominantFps: number;
  dominantSampleRate: number;
}

/** Evaluates whether clips can be joined with lossless stream copy or require smart re-encoding. */
export function analyzeMergeCompatibility(
  probes: MediaStreamProbe[],
): MergeCompatibility {
  const anyHasVideo = probes.some((p) => p.hasVideo);
  const allHaveVideo = probes.length > 0 && probes.every((p) => p.hasVideo);
  const anyHasAudio = probes.some((p) => p.hasAudio);
  const allHaveAudio = probes.length > 0 && probes.every((p) => p.hasAudio);

  const durationsKnown = probes.every(
    (p) => typeof p.duration === "number" && Number.isFinite(p.duration),
  );
  const totalDuration =
    probes.length && durationsKnown
      ? Math.round(
          probes.reduce((sum, p) => sum + (p.duration ?? 0), 0) * 1000,
        ) / 1000
      : null;

  const widths = probes
    .map((p) => p.width)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const heights = probes
    .map((p) => p.height)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const maxWidth = widths.length ? Math.max(...widths) : null;
  const maxHeight = heights.length ? Math.max(...heights) : null;
  const firstWidth = widths[0] ?? null;
  const firstHeight = heights[0] ?? null;

  const fpsList = probes
    .map((p) => p.fps)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const dominantFps = fpsList.length
    ? Math.round(Math.max(15, Math.min(60, fpsList[0]!)) * 1000) / 1000
    : 30;

  const sampleRates = probes
    .map((p) => p.sampleRate)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const dominantSampleRate = sampleRates.includes(48000)
    ? 48000
    : (sampleRates[0] ?? 48000);

  if (probes.length < 2) {
    return {
      canStreamCopy: false,
      reasons: probes.length === 1 ? ["Only one file selected."] : [],
      recommendedMode: "reencode",
      anyHasVideo,
      allHaveVideo,
      anyHasAudio,
      allHaveAudio,
      totalDuration,
      maxWidth,
      maxHeight,
      firstWidth,
      firstHeight,
      dominantFps,
      dominantSampleRate,
    };
  }

  const reasons: string[] = [];
  const extsSet = new Set(probes.map((p) => p.ext));
  if (extsSet.size > 1) {
    reasons.push(`Mixed file formats (${[...extsSet].join(", ")})`);
  }

  if (anyHasVideo && !allHaveVideo) {
    reasons.push("Mix of video and audio-only/image files");
  }

  if (allHaveVideo) {
    const vCodecs = new Set(probes.map((p) => p.videoCodec).filter(Boolean));
    if (vCodecs.size > 1) {
      reasons.push(`Different video codecs (${[...vCodecs].join(" vs ")})`);
    } else if (vCodecs.size === 0) {
      reasons.push("Video stream details unavailable");
    }

    const resSet = new Set(
      probes
        .filter((p) => p.width && p.height)
        .map((p) => `${p.width}×${p.height}`),
    );
    if (resSet.size > 1) {
      reasons.push(`Different resolutions (${[...resSet].join(" vs ")})`);
    }

    const rots = new Set(probes.map((p) => p.rotation));
    if (rots.size > 1 || (rots.size === 1 && !rots.has(0))) {
      reasons.push("Video rotation metadata differs");
    }

    const pixFmts = new Set(probes.map((p) => p.pixFmt).filter(Boolean));
    if (pixFmts.size > 1) {
      reasons.push(`Different pixel formats (${[...pixFmts].join(" vs ")})`);
    }

    if (fpsList.length >= 2) {
      const baseFps = fpsList[0]!;
      const differs = fpsList.some(
        (f) => Math.abs(f - baseFps) / Math.max(baseFps, 1) > 0.005,
      );
      if (differs) {
        reasons.push(
          `Different frame rates (${[...new Set(fpsList.map((f) => `${f} fps`))].join(" vs ")})`,
        );
      }
    }
  }

  if (anyHasAudio && !allHaveAudio) {
    reasons.push("Some clips have audio and some are silent");
  }

  if (allHaveAudio) {
    const aCodecs = new Set(probes.map((p) => p.audioCodec).filter(Boolean));
    if (aCodecs.size > 1) {
      reasons.push(`Different audio codecs (${[...aCodecs].join(" vs ")})`);
    } else if (aCodecs.size === 0) {
      reasons.push("Audio stream details unavailable");
    }
    const rates = new Set(probes.map((p) => p.sampleRate).filter(Boolean));
    if (rates.size > 1) {
      reasons.push(
        `Different sample rates (${[...rates].map((r) => `${r} Hz`).join(" vs ")})`,
      );
    }
    const chans = new Set(probes.map((p) => p.channels).filter(Boolean));
    if (chans.size > 1) {
      reasons.push(
        `Different channels (${[...chans].map((c) => (c === 1 ? "mono" : `${c}ch`)).join(" vs ")})`,
      );
    }
  }

  const canStreamCopy = reasons.length === 0;
  return {
    canStreamCopy,
    reasons,
    recommendedMode: canStreamCopy ? "copy" : "reencode",
    anyHasVideo,
    allHaveVideo,
    anyHasAudio,
    allHaveAudio,
    totalDuration,
    maxWidth,
    maxHeight,
    firstWidth,
    firstHeight,
    dominantFps,
    dominantSampleRate,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Metadata & validation helpers
// ---------------------------------------------------------------------------------------------------------------

function assertSafePaths(paths: string[], label: string): void {
  for (const p of paths) {
    if (/[\r\n\0]/.test(p)) {
      throw new Error(
        `${label} file paths cannot contain line breaks or NUL bytes.`,
      );
    }
  }
}

function concatDemuxerFile(c: BuildContext, paths: string[]): string {
  assertSafePaths(paths, "Media");
  return c.tmpFile(
    "list.txt",
    paths
      .map(
        (p) =>
          `file '${p.replace(/[\\']/g, (ch) => (ch === "\\" ? "'\\\\'" : "'\\''"))}'`,
      )
      .join("\n"),
  );
}

function escapeFfmeta(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/=/g, "\\=")
    .replace(/;/g, "\\;")
    .replace(/#/g, "\\#")
    .replace(/\r?\n/g, " ");
}

/** Formats an FFMETADATA1 chapter file with millisecond precision. */
export function buildChaptersMetadata(
  entries: Array<{ title: string; startSec: number; endSec: number }>,
): string {
  const lines = [";FFMETADATA1"];
  for (const entry of entries) {
    const startMs = Math.max(0, Math.round(entry.startSec * 1000));
    const endMs = Math.max(startMs + 1, Math.round(entry.endSec * 1000));
    lines.push(
      "[CHAPTER]",
      "TIMEBASE=1/1000",
      `START=${startMs}`,
      `END=${endMs}`,
      `title=${escapeFfmeta(entry.title)}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

function chapterEntriesFromProbes(
  originals: string[],
  probes: MediaStreamProbe[],
  overlapSec = 0,
  gapSec = 0,
): Array<{ title: string; startSec: number; endSec: number }> {
  const out: Array<{ title: string; startSec: number; endSec: number }> = [];
  let cursor = 0;
  for (let i = 0; i < originals.length; i++) {
    const rawDur = probes[i]?.duration;
    const dur = typeof rawDur === "number" && rawDur > 0 ? rawDur : 1;
    const base = nodePath.basename(originals[i]!).replace(/\.[^.]+$/, "");
    const startSec = cursor;
    const endSec = Math.max(startSec + 0.01, startSec + dur);
    out.push({ title: base || `Part ${i + 1}`, startSec, endSec });
    cursor = endSec + gapSec - (i < originals.length - 1 ? overlapSec : 0);
    if (cursor < 0) cursor = 0;
  }
  return out;
}

const even = (n: number, fallback: number): number => {
  const v = Number.isFinite(n) && n >= 2 ? Math.round(n) : fallback;
  return Math.max(2, v - (v % 2));
};

function resolveCanvasSize(
  sizeOpt: string,
  probes: MediaStreamProbe[],
): [number, number] {
  if (sizeOpt === "auto-first") {
    const first = probes.find((p) => p.width && p.height);
    return [even(first?.width ?? 1280, 1280), even(first?.height ?? 720, 720)];
  }
  if (sizeOpt === "auto-max") {
    const ws = probes.map((p) => p.width ?? 0);
    const hs = probes.map((p) => p.height ?? 0);
    return [
      even(Math.max(0, ...ws) || 1920, 1920),
      even(Math.max(0, ...hs) || 1080, 1080),
    ];
  }
  const parts = sizeOpt.split("x").map(Number);
  if (parts.length === 2 && parts[0]! > 0 && parts[1]! > 0) {
    return [even(parts[0]!, 1280), even(parts[1]!, 720)];
  }
  return [1280, 720];
}

function qualityBitrate(format: string, quality: string): string {
  if (format === "opus") {
    if (quality === "high") return "192k";
    if (quality === "compact") return "64k";
    return "128k";
  }
  if (format === "ogg") {
    return quality === "high" ? "vbr-high" : "vbr-medium";
  }
  if (quality === "high") return "320k";
  if (quality === "compact") return "128k";
  return "192k";
}

function codecArgsForFormat(format: string, quality: string): string[] {
  const rate = qualityBitrate(format, quality);
  if (format === "m4b") return ["-c:a", "aac", "-b:a", rate];
  return audioCodecArgs(format, rate);
}

function videoCodecOutArgs(
  outExt: string,
  crf: string,
  hasAudio: boolean,
): string[] {
  if (outExt === "webm") {
    return [
      "-c:v",
      "libvpx-vp9",
      "-crf",
      String(Math.min(40, Number(crf) + 10)),
      "-b:v",
      "0",
      ...(hasAudio ? ["-c:a", "libopus", "-b:a", "128k"] : ["-an"]),
    ];
  }
  const enc = H264_CONTAINERS.has(outExt)
    ? [
        ...H264,
        "-crf",
        crf,
        "-preset",
        "medium",
        ...(hasAudio ? ["-c:a", "aac", "-b:a", "192k"] : ["-an"]),
      ]
    : hasAudio
      ? ["-c:a", "aac", "-b:a", "192k"]
      : ["-an"];
  const fast =
    outExt === "mp4" || outExt === "mov" || outExt === "m4v" ? FASTSTART : [];
  return [...enc, ...fast];
}

function crfOfQuality(quality: string): string {
  if (quality === "high") return "18";
  if (quality === "small") return "28";
  return "22";
}

function resolveProbes(c: BuildContext): MediaStreamProbe[] {
  if (c.probedStreams && c.probedStreams.length === c.inputs.length) {
    return c.probedStreams;
  }
  return c.inputs.map((p) => fallbackProbe(p));
}

// ---------------------------------------------------------------------------------------------------------------
// Video fit filter builder
// ---------------------------------------------------------------------------------------------------------------

function buildClipVideoFilter(
  idx: number,
  w: number,
  h: number,
  fit: string,
  fps: number,
  outLabel: string,
  withTimebase = false,
): string {
  const tb = withTimebase ? ",settb=AVTB" : "";
  if (fit === "blur") {
    return (
      `[${idx}:v]split=2[bg_${idx}][fg_${idx}];` +
      `[bg_${idx}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=20:5[bgb_${idx}];` +
      `[fg_${idx}]scale=${w}:${h}:force_original_aspect_ratio=decrease[fgb_${idx}];` +
      `[bgb_${idx}][fgb_${idx}]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=${fps},format=yuv420p${tb},setpts=PTS-STARTPTS[${outLabel}]`
    );
  }
  if (fit === "crop") {
    return `[${idx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,fps=${fps},format=yuv420p${tb},setpts=PTS-STARTPTS[${outLabel}]`;
  }
  if (fit === "stretch") {
    return `[${idx}:v]scale=${w}:${h},setsar=1,fps=${fps},format=yuv420p${tb},setpts=PTS-STARTPTS[${outLabel}]`;
  }
  return `[${idx}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p${tb},setpts=PTS-STARTPTS[${outLabel}]`;
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Sequential Video Join (`vid-concat`)
// ---------------------------------------------------------------------------------------------------------------

const VIDEO_TRANSITIONS: Array<[string, string]> = [
  ["none", "None (direct cut)"],
  ["fade", "Crossfade (dissolve)"],
  ["fadeblack", "Fade through black"],
  ["dissolve", "Pixel dissolve"],
  ["wipeleft", "Wipe left"],
  ["wiperight", "Wipe right"],
  ["slideleft", "Slide left"],
  ["slideright", "Slide right"],
  ["circleopen", "Circle open"],
  ["smoothleft", "Smooth sweep left"],
];

/** Builds `ffmpeg` arguments for sequential video joining across all real-world edge cases. */
export function buildVideoConcatArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Video");
  const probes = resolveProbes(c);
  const compat = analyzeMergeCompatibility(probes);
  const method = optStr(o, "method") || "auto";
  const transition = optStr(o, "transition") || "none";
  const normalize = optBool(o, "normalize");
  const chapters = optBool(o, "chapters");
  const formatOpt = optStr(o, "format") || "keep";
  const firstInExt = extOfPath(c.inputs[0]!);
  const outExt = extOfPath(c.output);
  const sizeOpt = optStr(o, "size") || "auto-first";
  const fit = optStr(o, "fit") || "pad";
  const fpsOpt = optStr(o, "fps") || "auto";
  const crf = crfOfQuality(optStr(o, "quality") || "balanced");

  const wantsDspOrStyle =
    transition !== "none" ||
    normalize ||
    chapters ||
    (formatOpt !== "keep" && formatOpt !== firstInExt) ||
    fit === "blur" ||
    fit === "crop" ||
    fit === "stretch" ||
    (fpsOpt !== "auto" && Number(fpsOpt) !== Math.round(compat.dominantFps));

  const explicitSizeMismatch =
    sizeOpt !== "auto-first" &&
    sizeOpt !== "auto-max" &&
    (!compat.firstWidth ||
      !compat.firstHeight ||
      `${compat.firstWidth}x${compat.firstHeight}` !== sizeOpt);

  const useCopy =
    method === "same" ||
    (method === "auto" &&
      compat.canStreamCopy &&
      !wantsDspOrStyle &&
      !explicitSizeMismatch);

  if (useCopy) {
    const list = concatDemuxerFile(c, c.inputs);
    return [
      ...BASE,
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-c",
      "copy",
      `file:${c.output}`,
    ];
  }

  const [w, h] = resolveCanvasSize(sizeOpt, probes);
  const fps =
    fpsOpt === "auto"
      ? Math.max(15, Math.min(60, Math.round(compat.dominantFps)))
      : Number(fpsOpt) || 30;
  const anyAudio = compat.anyHasAudio;
  const useXfade = transition !== "none" && c.inputs.length >= 2;
  const filterParts: string[] = [];

  for (let i = 0; i < c.inputs.length; i++) {
    filterParts.push(
      buildClipVideoFilter(i, w, h, fit, fps, `v${i}`, useXfade),
    );
    if (anyAudio) {
      const p = probes[i]!;
      if (p.hasAudio) {
        const norm = normalize ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : "";
        filterParts.push(
          `[${i}:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo${norm},asetpts=PTS-STARTPTS[a${i}]`,
        );
      } else {
        const dur = Math.max(0.05, p.duration ?? 1);
        filterParts.push(
          `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`,
        );
      }
    }
  }

  let effectiveTransitionDur = 0;
  if (useXfade) {
    const requested = optNum(o, "transitionDuration") || 0.75;
    const durs = probes.map((p) =>
      p.duration && p.duration > 0 ? p.duration : 2,
    );
    const minDur = Math.min(...durs);
    const d = Math.max(0.1, Math.min(requested, minDur * 0.4));
    effectiveTransitionDur = d;

    let prevV = "v0";
    let prevA = "a0";
    let offset = durs[0]! - d;
    for (let i = 1; i < c.inputs.length; i++) {
      const nextV = i === c.inputs.length - 1 ? "v" : `vx${i}`;
      filterParts.push(
        `[${prevV}][v${i}]xfade=transition=${transition}:duration=${d.toFixed(3)}:offset=${Math.max(0, offset).toFixed(3)}[${nextV}]`,
      );
      prevV = nextV;
      if (anyAudio) {
        const nextA = i === c.inputs.length - 1 ? "a" : `ax${i}`;
        filterParts.push(
          `[${prevA}][a${i}]acrossfade=d=${d.toFixed(3)}:c1=tri:c2=tri[${nextA}]`,
        );
        prevA = nextA;
      }
      offset += durs[i]! - d;
    }
  } else {
    const maps = c.inputs
      .map((_p, i) => (anyAudio ? `[v${i}][a${i}]` : `[v${i}]`))
      .join("");
    filterParts.push(
      `${maps}concat=n=${c.inputs.length}:v=1:a=${anyAudio ? 1 : 0}[v]${anyAudio ? "[a]" : ""}`,
    );
  }

  const inputArgs = c.inputs.flatMap((p) => ["-i", `file:${p}`]);
  const extraInputs: string[] = [];
  const metaArgs: string[] = [];
  if (chapters) {
    const chapterData = buildChaptersMetadata(
      chapterEntriesFromProbes(c.originals, probes, effectiveTransitionDur),
    );
    const metaFile = c.tmpFile("chapters.txt", chapterData);
    extraInputs.push("-f", "ffmetadata", "-i", metaFile);
    metaArgs.push("-map_metadata", String(c.inputs.length));
  }

  return [
    ...BASE,
    ...inputArgs,
    ...extraInputs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[v]",
    ...(anyAudio ? ["-map", "[a]"] : []),
    ...metaArgs,
    ...videoCodecOutArgs(outExt, crf, anyAudio),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Sequential Audio Join (`aud-join`)
// ---------------------------------------------------------------------------------------------------------------

/** Builds `ffmpeg` arguments for sequential audio joining with auto-copy, crossfade, silence gap, normalize, and chapters. */
export function buildAudioJoinArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Audio");
  const probes = resolveProbes(c);
  const compat = analyzeMergeCompatibility(probes);
  const method = optStr(o, "method") || "auto";
  const crossfade = optNum(o, "crossfade") || 0;
  const fadeCurve = optStr(o, "fadeCurve") || "tri";
  const gap = optNum(o, "gap") || 0;
  const normalize = optBool(o, "normalize");
  const trimSilence = optBool(o, "trimSilence");
  const chapters = optBool(o, "chapters");
  const formatOpt = optStr(o, "format") || "keep";
  const quality = optStr(o, "quality") || "balanced";
  const firstExt = extOfPath(c.inputs[0]!);
  const outExt = extOfPath(c.output);

  const wantsDsp =
    crossfade > 0 ||
    gap > 0 ||
    normalize ||
    trimSilence ||
    chapters ||
    (formatOpt !== "keep" && formatOpt !== firstExt) ||
    compat.anyHasVideo;

  const useCopy =
    method === "copy" ||
    (method === "auto" && compat.canStreamCopy && !wantsDsp);

  if (useCopy) {
    const list = concatDemuxerFile(c, c.inputs);
    return [
      ...BASE,
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-c",
      "copy",
      `file:${c.output}`,
    ];
  }

  const targetRate = compat.dominantSampleRate || 48000;
  const filterParts: string[] = [];
  for (let i = 0; i < c.inputs.length; i++) {
    const chain = [
      `aresample=${targetRate}:async=1`,
      `aformat=sample_fmts=fltp:sample_rates=${targetRate}:channel_layouts=stereo`,
    ];
    if (trimSilence) {
      chain.push(
        "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05",
        "areverse",
        "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05",
        "areverse",
      );
    }
    if (normalize) {
      chain.push("loudnorm=I=-16:TP=-1.5:LRA=11");
    }
    chain.push("asetpts=PTS-STARTPTS");
    filterParts.push(`[${i}:a]${chain.join(",")}[a${i}]`);
  }

  let effectiveCrossfade = 0;
  let effectiveGap = 0;
  if (crossfade > 0 && c.inputs.length >= 2) {
    const durs = probes.map((p) =>
      p.duration && p.duration > 0 ? p.duration : 2,
    );
    const minDur = Math.min(...durs);
    const d = Math.max(0.05, Math.min(crossfade, minDur * 0.4));
    effectiveCrossfade = d;
    let prev = "a0";
    for (let i = 1; i < c.inputs.length; i++) {
      const next = i === c.inputs.length - 1 ? "a" : `ax${i}`;
      filterParts.push(
        `[${prev}][a${i}]acrossfade=d=${d.toFixed(3)}:c1=${fadeCurve}:c2=${fadeCurve}[${next}]`,
      );
      prev = next;
    }
  } else if (gap > 0 && c.inputs.length >= 2) {
    effectiveGap = gap;
    const seq: string[] = [];
    for (let i = 0; i < c.inputs.length; i++) {
      seq.push(`[a${i}]`);
      if (i < c.inputs.length - 1) {
        filterParts.push(
          `anullsrc=channel_layout=stereo:sample_rate=${targetRate},atrim=0:${gap.toFixed(3)},asetpts=PTS-STARTPTS[g${i}]`,
        );
        seq.push(`[g${i}]`);
      }
    }
    filterParts.push(`${seq.join("")}concat=n=${seq.length}:v=0:a=1[a]`);
  } else {
    const seq = c.inputs.map((_p, i) => `[a${i}]`).join("");
    filterParts.push(`${seq}concat=n=${c.inputs.length}:v=0:a=1[a]`);
  }

  const inputArgs = c.inputs.flatMap((p) => ["-i", `file:${p}`]);
  const extraInputs: string[] = [];
  const metaArgs: string[] = [];
  if (chapters) {
    const chapterData = buildChaptersMetadata(
      chapterEntriesFromProbes(
        c.originals,
        probes,
        effectiveCrossfade,
        effectiveGap,
      ),
    );
    const metaFile = c.tmpFile("chapters.txt", chapterData);
    extraInputs.push("-f", "ffmetadata", "-i", metaFile);
    metaArgs.push("-map_metadata", String(c.inputs.length));
  }

  const codecArgs =
    formatOpt === "keep" && outExt === firstExt && outExt !== "m4b"
      ? sameCodec(outExt)
      : codecArgsForFormat(outExt, quality);

  return [
    ...BASE,
    ...inputArgs,
    ...extraInputs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[a]",
    ...metaArgs,
    ...codecArgs,
    ...(outExt === "m4b" ? ["-f", "mp4"] : []),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Audio Layering / Mixing (`aud-mix`)
// ---------------------------------------------------------------------------------------------------------------

/** Parses optional JSON array of per-track volume percentages (0..300) for `studio-media-merge`. */
function parseTrackVolumes(raw: string, count: number): number[] {
  if (!raw.trim()) return Array(count).fill(100);
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return Array(count).fill(100);
    return Array.from({ length: count }, (_, i) => {
      const n = Number(parsed[i]);
      return Number.isFinite(n) ? Math.min(300, Math.max(0, n)) : 100;
    });
  } catch {
    return Array(count).fill(100);
  }
}

/** Builds `ffmpeg` arguments to layer/mix 2+ audio tracks simultaneously with optional auto-ducking. */
export function buildAudioMixArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Audio");
  const balance = optStr(o, "balance") || "equal";
  const duration = optStr(o, "duration") || "longest";
  const normalize = optBool(o, "normalize");
  const quality = optStr(o, "quality") || "balanced";
  const outExt = extOfPath(c.output);
  const volumes = parseTrackVolumes(optStr(o, "trackVolumes"), c.inputs.length);

  const filterParts: string[] = [];
  for (let i = 0; i < c.inputs.length; i++) {
    const volPct =
      volumes[i] !== 100 ? volumes[i]! : balance === "lead" && i > 0 ? 35 : 100;
    const volFilter =
      volPct !== 100 ? `,volume=${(volPct / 100).toFixed(2)}` : "";
    filterParts.push(
      `[${i}:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo${volFilter}[m${i}]`,
    );
  }

  if (balance === "duck" && c.inputs.length >= 2) {
    // Track 0 is the foreground speech/lead; tracks 1..N are background music mixed together and ducked by track 0.
    let bgLabel = "m1";
    if (c.inputs.length > 2) {
      const bgInputs = c.inputs
        .slice(1)
        .map((_p, idx) => `[m${idx + 1}]`)
        .join("");
      filterParts.push(
        `${bgInputs}amix=inputs=${c.inputs.length - 1}:duration=${duration}:normalize=0[bgsum]`,
      );
      bgLabel = "bgsum";
    }
    const padSidechain = duration === "longest";
    filterParts.push(
      padSidechain
        ? `[m0]asplit=2[leadA][leadSC0];[leadSC0]apad[leadSC]`
        : `[m0]asplit=2[leadA][leadSC]`,
      `[${bgLabel}][leadSC]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=300[ducked]`,
      `[leadA][ducked]amix=inputs=2:duration=${duration}:normalize=0${normalize ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : ""}[a]`,
    );
  } else {
    const labels = c.inputs.map((_p, i) => `[m${i}]`).join("");
    const normTail = normalize ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : "";
    filterParts.push(
      `${labels}amix=inputs=${c.inputs.length}:duration=${duration}:normalize=0${normTail}[a]`,
    );
  }

  return [
    ...BASE,
    ...c.inputs.flatMap((p) => ["-i", `file:${p}`]),
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[a]",
    ...codecArgsForFormat(outExt, quality),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Chaptered M4B Audiobook (`aud-audiobook`)
// ---------------------------------------------------------------------------------------------------------------

function buildAudiobookArgs(c: BuildContext): string[] {
  assertSafePaths(c.inputs, "Audiobook");
  const probes = resolveProbes(c);
  const audioIndices: number[] = [];
  let coverIndex = -1;
  for (let i = 0; i < c.inputs.length; i++) {
    const ext = extOfPath(c.inputs[i]!);
    if (MERGE_IMG_IN.has(ext) && coverIndex === -1) coverIndex = i;
    else if (AUD_IN.has(ext)) audioIndices.push(i);
  }
  const gap = optNum(c.opts, "gap") || 0;
  const normalize = optBool(c.opts, "normalize");
  const quality = optStr(c.opts, "quality") || "balanced";
  const rate = 44100;

  const filterParts: string[] = [];
  const seq: string[] = [];
  for (let k = 0; k < audioIndices.length; k++) {
    const idx = audioIndices[k]!;
    const norm = normalize ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : "";
    filterParts.push(
      `[${idx}:a]aresample=${rate}:async=1,aformat=sample_fmts=fltp:sample_rates=${rate}:channel_layouts=stereo${norm},asetpts=PTS-STARTPTS[a${k}]`,
    );
    seq.push(`[a${k}]`);
    if (gap > 0 && k < audioIndices.length - 1) {
      filterParts.push(
        `anullsrc=channel_layout=stereo:sample_rate=${rate},atrim=0:${gap.toFixed(3)},asetpts=PTS-STARTPTS[g${k}]`,
      );
      seq.push(`[g${k}]`);
    }
  }
  filterParts.push(`${seq.join("")}concat=n=${seq.length}:v=0:a=1[a]`);

  const audioOriginals = audioIndices.map((i) => c.originals[i]!);
  const audioProbes = audioIndices.map((i) => probes[i]!);
  const metaFile = c.tmpFile(
    "chapters.txt",
    buildChaptersMetadata(
      chapterEntriesFromProbes(audioOriginals, audioProbes, 0, gap),
    ),
  );
  const metaIdx = c.inputs.length;

  return [
    ...BASE,
    ...c.inputs.flatMap((p) => ["-i", `file:${p}`]),
    "-f",
    "ffmetadata",
    "-i",
    metaFile,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[a]",
    ...(coverIndex >= 0
      ? [
          "-map",
          `${coverIndex}:v:0`,
          "-c:v",
          "mjpeg",
          "-disposition:v:0",
          "attached_pic",
        ]
      : ["-vn"]),
    "-map_metadata",
    String(metaIdx),
    ...codecArgsForFormat("m4b", quality),
    "-f",
    "mp4",
    ...FASTSTART,
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Video Collage / Split-Screen / Picture-in-Picture (`vid-layout`)
// ---------------------------------------------------------------------------------------------------------------

/** Builds `ffmpeg` arguments to combine 2-4 videos into Side-by-Side, Stacked, 2x2 Grid, or PiP. */
export function buildVideoLayoutArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Video");
  const probes = resolveProbes(c);
  const layout = optStr(o, "layout") || "hstack";
  const [w, h] = resolveCanvasSize(optStr(o, "size") || "1280x720", probes);
  const duration = optStr(o, "duration") || "shortest";
  const audioMode = optStr(o, "audioMode") || "first";
  const fit = optStr(o, "fit") || "crop";
  const fps = 30;
  const outExt = extOfPath(c.output);
  const crf = crfOfQuality(optStr(o, "quality") || "balanced");
  const n = Math.min(4, c.inputs.length);
  const filterParts: string[] = [];

  if (layout === "pip") {
    const pipScale = Math.max(10, Math.min(50, optNum(o, "pipScale") || 28));
    const pipW = even((w * pipScale) / 100, 320);
    const pipH = even((h * pipScale) / 100, 180);
    const corner = optStr(o, "pipCorner") || "bottom-right";
    const margin = 24;
    const pos =
      corner === "top-left"
        ? `${margin}:${margin}`
        : corner === "top-right"
          ? `W-w-${margin}:${margin}`
          : corner === "bottom-left"
            ? `${margin}:H-h-${margin}`
            : `W-w-${margin}:H-h-${margin}`;
    filterParts.push(buildClipVideoFilter(0, w, h, fit, fps, "base"));
    filterParts.push(buildClipVideoFilter(1, pipW, pipH, fit, fps, "pip"));
    const shortestFlag =
      duration === "shortest" ? ":shortest=1" : ":eof_action=pass";
    filterParts.push(
      `[base][pip]overlay=${pos}${shortestFlag},format=yuv420p[v]`,
    );
  } else if (layout === "vstack") {
    const cellW = w;
    const cellH = even(h / n, 360);
    for (let i = 0; i < n; i++) {
      filterParts.push(
        buildClipVideoFilter(i, cellW, cellH, fit, fps, `c${i}`),
      );
    }
    const ins = Array.from({ length: n }, (_, i) => `[c${i}]`).join("");
    filterParts.push(
      `${ins}vstack=inputs=${n}:shortest=${duration === "shortest" ? 1 : 0},format=yuv420p[v]`,
    );
  } else if (layout === "grid") {
    const cellW = even(w / 2, 640);
    const cellH = even(h / 2, 360);
    for (let i = 0; i < n; i++) {
      filterParts.push(
        buildClipVideoFilter(i, cellW, cellH, fit, fps, `c${i}`),
      );
    }
    const slots = n <= 2 ? 2 : 4;
    if (n === 3) {
      const maxDur = Math.max(
        1,
        ...probes.map((p) => (p.duration && p.duration > 0 ? p.duration : 2)),
      );
      filterParts.push(
        `color=c=black:s=${cellW}x${cellH}:r=${fps}:d=${maxDur.toFixed(3)}[c3]`,
      );
    }
    const ins = Array.from({ length: slots }, (_, i) => `[c${i}]`).join("");
    const coords = slots === 2 ? "0_0|w0_0" : "0_0|w0_0|0_h0|w0_h0";
    filterParts.push(
      `${ins}xstack=inputs=${slots}:layout=${coords}:shortest=${duration === "shortest" ? 1 : 0},format=yuv420p[v]`,
    );
  } else {
    // hstack
    const cellW = even(w / n, 640);
    const cellH = h;
    for (let i = 0; i < n; i++) {
      filterParts.push(
        buildClipVideoFilter(i, cellW, cellH, fit, fps, `c${i}`),
      );
    }
    const ins = Array.from({ length: n }, (_, i) => `[c${i}]`).join("");
    filterParts.push(
      `${ins}hstack=inputs=${n}:shortest=${duration === "shortest" ? 1 : 0},format=yuv420p[v]`,
    );
  }

  const audioIndices = probes
    .slice(0, n)
    .map((p, i) => (p.hasAudio ? i : -1))
    .filter((i) => i >= 0);

  let mapAudio = false;
  if (audioMode !== "mute" && audioIndices.length > 0) {
    if (audioMode === "mix" && audioIndices.length >= 2) {
      for (const idx of audioIndices) {
        filterParts.push(
          `[${idx}:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[a${idx}]`,
        );
      }
      const ins = audioIndices.map((idx) => `[a${idx}]`).join("");
      filterParts.push(
        `${ins}amix=inputs=${audioIndices.length}:duration=${duration === "shortest" ? "shortest" : "longest"}:normalize=0[a]`,
      );
      mapAudio = true;
    } else {
      const firstAudio = audioIndices[0]!;
      filterParts.push(
        `[${firstAudio}:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[a]`,
      );
      mapAudio = true;
    }
  }

  return [
    ...BASE,
    ...c.inputs.slice(0, n).flatMap((p) => ["-i", `file:${p}`]),
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[v]",
    ...(mapAudio ? ["-map", "[a]"] : []),
    ...(duration === "shortest" ? ["-shortest"] : []),
    ...videoCodecOutArgs(outExt, crf, mapAudio),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 6. Video + Audio Mux (`vid-mux`)
// ---------------------------------------------------------------------------------------------------------------

/** Builds `ffmpeg` arguments to replace, mix, auto-duck, or add multi-track audio streams onto a video. */
export function buildVideoMuxArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Media");
  const probes = resolveProbes(c);
  const vidIdx = c.inputs.findIndex((p) => VID_IN.has(extOfPath(p)));
  const audIndices = c.inputs
    .map((p, i) => (AUD_IN.has(extOfPath(p)) ? i : -1))
    .filter((i) => i >= 0);

  if (vidIdx < 0 || audIndices.length === 0) {
    throw new Error("Select one video file and at least one audio file.");
  }

  const muxMode = optStr(o, "muxMode") || "replace";
  const bgVolume = Math.max(5, Math.min(200, optNum(o, "bgVolume") || 35));
  const loopAudio = optBool(o, "loopAudio");
  const outExt = extOfPath(c.output);
  const vidProbe = probes[vidIdx]!;
  const vidHasAudio = vidProbe.hasAudio;

  // Order ffmpeg inputs so video is input 0 and audio files are 1..K.
  const orderedInputs: Array<{ path: string; isAudio: boolean }> = [
    { path: c.inputs[vidIdx]!, isAudio: false },
    ...audIndices.map((idx) => ({ path: c.inputs[idx]!, isAudio: true })),
  ];
  const inputArgs = orderedInputs.flatMap((item) =>
    item.isAudio && loopAudio
      ? ["-stream_loop", "-1", "-i", `file:${item.path}`]
      : ["-i", `file:${item.path}`],
  );

  const fastCopyVideo = ["-c:v", "copy"];

  if (muxMode === "multitrack") {
    const maps = ["-map", "0:v:0", ...(vidHasAudio ? ["-map", "0:a"] : [])];
    for (let k = 1; k < orderedInputs.length; k++) {
      maps.push("-map", `${k}:a:0`);
    }
    return [
      ...BASE,
      ...inputArgs,
      ...maps,
      ...fastCopyVideo,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      ...(outExt === "mp4" || outExt === "mov" ? FASTSTART : []),
      `file:${c.output}`,
    ];
  }

  if (muxMode === "replace" || !vidHasAudio) {
    const bgVolFilter =
      bgVolume !== 100 && muxMode !== "replace"
        ? ["-af", `volume=${(bgVolume / 100).toFixed(2)}`]
        : [];
    return [
      ...BASE,
      ...inputArgs,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      ...bgVolFilter,
      ...fastCopyVideo,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      ...(outExt === "mp4" || outExt === "mov" ? FASTSTART : []),
      `file:${c.output}`,
    ];
  }

  const volFactor = (bgVolume / 100).toFixed(2);
  const filterParts = [
    `[0:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[orig]`,
    `[1:a]aresample=48000:async=1,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${volFactor}[bg]`,
  ];
  if (muxMode === "duck") {
    filterParts.push(
      `[orig]asplit=2[origA][origSC]`,
      `[bg][origSC]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=300[ducked]`,
      `[origA][ducked]amix=inputs=2:duration=first:normalize=0[a]`,
    );
  } else {
    filterParts.push(`[orig][bg]amix=inputs=2:duration=first:normalize=0[a]`);
  }

  return [
    ...BASE,
    ...inputArgs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "0:v:0",
    "-map",
    "[a]",
    ...fastCopyVideo,
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-shortest",
    ...(outExt === "mp4" || outExt === "mov" ? FASTSTART : []),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 7. Photo Slideshow Video (`vid-slideshow`)
// ---------------------------------------------------------------------------------------------------------------

const SLIDE_DIMS: Record<string, [number, number]> = {
  "16:9": [1280, 720],
  "9:16": [720, 1280],
  "1:1": [1080, 1080],
  "4:3": [1280, 960],
};

/** Builds `ffmpeg` arguments to turn 2+ images (plus optional soundtrack) into an MP4/MKV slideshow video. */
export function buildSlideshowArgs(
  c: BuildContext,
  overrideOpts?: OptionValues,
): string[] {
  const o = overrideOpts ?? c.opts;
  assertSafePaths(c.inputs, "Slideshow");
  const imgPaths = c.inputs.filter((p) => MERGE_IMG_IN.has(extOfPath(p)));
  const audPath = c.inputs.find((p) => AUD_IN.has(extOfPath(p))) ?? null;
  if (imgPaths.length < 2) {
    throw new Error("Select at least 2 images for a slideshow video.");
  }

  const slideDur = Math.max(1, Math.min(20, optNum(o, "slideDuration") || 3));
  const transition = optStr(o, "transition") || "fade";
  const kenBurns = optBool(o, "kenBurns");
  const aspect = optStr(o, "aspect") || "16:9";
  const fit = optStr(o, "fit") || "blur";
  const [w, h] = SLIDE_DIMS[aspect] ?? [1280, 720];
  const fps = 30;
  const outExt = extOfPath(c.output);
  const useXfade = transition !== "none" && imgPaths.length >= 2;
  const d = useXfade ? Math.min(0.75, slideDur * 0.35) : 0;

  const inputArgs: string[] = [];
  for (const img of imgPaths) {
    inputArgs.push(
      "-loop",
      "1",
      "-framerate",
      String(fps),
      "-t",
      String(slideDur),
      "-i",
      `file:${img}`,
    );
  }
  if (audPath) {
    inputArgs.push("-stream_loop", "-1", "-i", `file:${audPath}`);
  }

  const filterParts: string[] = [];
  const framesPerSlide = Math.max(1, Math.round(slideDur * fps));
  for (let i = 0; i < imgPaths.length; i++) {
    if (kenBurns) {
      filterParts.push(
        `[${i}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=decrease,pad=${w * 2}:${h * 2}:(ow-iw)/2:(oh-ih)/2:color=black,zoompan=z='min(zoom+0.0012,1.15)':d=${framesPerSlide}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${w}x${h}:fps=${fps},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v${i}]`,
      );
    } else {
      filterParts.push(
        buildClipVideoFilter(i, w, h, fit, fps, `v${i}`, useXfade),
      );
    }
  }

  if (useXfade) {
    let prev = "v0";
    let offset = slideDur - d;
    for (let i = 1; i < imgPaths.length; i++) {
      const next = i === imgPaths.length - 1 ? "v" : `vx${i}`;
      filterParts.push(
        `[${prev}][v${i}]xfade=transition=${transition}:duration=${d.toFixed(3)}:offset=${Math.max(0, offset).toFixed(3)}[${next}]`,
      );
      prev = next;
      offset += slideDur - d;
    }
  } else {
    const ins = imgPaths.map((_p, i) => `[v${i}]`).join("");
    filterParts.push(`${ins}concat=n=${imgPaths.length}:v=1:a=0[v]`);
  }

  const hasAudio = !!audPath;
  const audioIdx = imgPaths.length;
  return [
    ...BASE,
    ...inputArgs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[v]",
    ...(hasAudio ? ["-map", `${audioIdx}:a:0`, "-shortest"] : []),
    ...videoCodecOutArgs(outExt, "22", hasAudio),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 8. Missing High-Demand Utilities (`vid-split`, `vid-target-mb`, `vid-watermark`)
// ---------------------------------------------------------------------------------------------------------------

function buildTargetSizeArgs(c: BuildContext): string[] {
  const probes = resolveProbes(c);
  const probe = probes[0];
  const dur =
    probe?.duration ??
    (typeof c.probedDurationSeconds === "number" && c.probedDurationSeconds > 0
      ? c.probedDurationSeconds
      : 10);
  const preset = optStr(c.opts, "preset") || "25";
  const targetMb =
    preset === "custom"
      ? Math.max(1, optNum(c.opts, "customMb") || 25)
      : Number(preset) || 25;
  const hasAudio = probe ? probe.hasAudio : true;
  const audioKbps = hasAudio ? (targetMb <= 10 ? 64 : 96) : 0;
  // 8% safety margin for container overhead + audio muxing so the file stays under the target MB limit.
  const totalKbits = targetMb * 8 * 1024 * 0.92;
  const totalKbps = totalKbits / Math.max(0.5, dur);
  const videoKbps = Math.max(120, Math.round(totalKbps - audioKbps));
  const outExt = extOfPath(c.output);

  return [
    ...BASE,
    "-i",
    `file:${c.inputs[0]}`,
    ...H264,
    "-b:v",
    `${videoKbps}k`,
    "-maxrate",
    `${Math.round(videoKbps * 1.15)}k`,
    "-bufsize",
    `${videoKbps * 2}k`,
    "-preset",
    "medium",
    ...(hasAudio ? ["-c:a", "aac", "-b:a", `${audioKbps}k`] : ["-an"]),
    ...(outExt === "mp4" || outExt === "mov" ? FASTSTART : []),
    `file:${c.output}`,
  ];
}

function buildWatermarkArgs(c: BuildContext): string[] {
  assertSafePaths(c.inputs, "Watermark");
  const probes = resolveProbes(c);
  const vidIdx = c.inputs.findIndex((p) => VID_IN.has(extOfPath(p)));
  const imgIdx = c.inputs.findIndex((p) => MERGE_IMG_IN.has(extOfPath(p)));
  if (vidIdx < 0 || imgIdx < 0) {
    throw new Error("Select one video file and one logo/image file.");
  }
  const vidW = probes[vidIdx]?.width ?? 1280;
  const scalePct = Math.max(5, Math.min(50, optNum(c.opts, "scale") || 15));
  const opacity = Math.max(
    0.1,
    Math.min(1, (optNum(c.opts, "opacity") || 80) / 100),
  );
  const wmW = even((vidW * scalePct) / 100, 160);
  const posOpt = optStr(c.opts, "position") || "bottom-right";
  const margin = 24;
  const pos =
    posOpt === "top-left"
      ? `${margin}:${margin}`
      : posOpt === "top-right"
        ? `W-w-${margin}:${margin}`
        : posOpt === "bottom-left"
          ? `${margin}:H-h-${margin}`
          : posOpt === "center"
            ? "(W-w)/2:(H-h)/2"
            : `W-w-${margin}:H-h-${margin}`;
  const hasAudio = probes[vidIdx]?.hasAudio ?? true;
  const outExt = extOfPath(c.output);

  return [
    ...BASE,
    "-i",
    `file:${c.inputs[vidIdx]}`,
    "-i",
    `file:${c.inputs[imgIdx]}`,
    "-filter_complex",
    `[1:v]format=rgba,colorchannelmixer=aa=${opacity.toFixed(2)},scale=${wmW}:-2[wm];[0:v][wm]overlay=${pos},format=yuv420p[v]`,
    "-map",
    "[v]",
    ...(hasAudio ? ["-map", "0:a?"] : []),
    ...videoCodecOutArgs(outExt, "20", hasAudio),
    `file:${c.output}`,
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// 9. Unified Media Merge Studio (`studio-media-merge`)
// ---------------------------------------------------------------------------------------------------------------

const SAFE_OUT_STEM = (raw: string, fallback: string): string => {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
};

function studioMergeExt(
  o: OptionValues,
  files: string[],
  fallbackName: string,
): string {
  const mode = optStr(o, "mode") || "video-join";
  const fmt = optStr(o, "format") || "keep";
  if (fmt !== "keep" && fmt !== "auto") return fmt;
  if (mode === "slideshow") return "mp4";
  if (mode === "audio-join" || mode === "audio-mix") {
    const audFile = files.find((f) => AUD_IN.has(extOfPath(f)));
    const ext = audFile ? extOfPath(audFile) : extOfPath(fallbackName);
    return AUD_IN.has(ext) ? ext : "mp3";
  }
  const vidFile = files.find((f) => VID_IN.has(extOfPath(f)));
  const ext = vidFile ? extOfPath(vidFile) : extOfPath(fallbackName);
  return VID_IN.has(ext) ? ext : "mp4";
}

function studioMergeArgs(c: BuildContext): string[] {
  const mode = optStr(c.opts, "mode") || "video-join";
  switch (mode) {
    case "audio-join":
      return buildAudioJoinArgs(c, c.opts);
    case "audio-mix":
      return buildAudioMixArgs(c, c.opts);
    case "video-layout":
      return buildVideoLayoutArgs(c, c.opts);
    case "video-mux":
      return buildVideoMuxArgs(c, c.opts);
    case "slideshow":
      return buildSlideshowArgs(c, c.opts);
    default:
      return buildVideoConcatArgs(c, c.opts);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Catalog Exports
// ---------------------------------------------------------------------------------------------------------------

const VIDEO_JOIN_FORMAT_CHOICES: Array<[string, string]> = [
  ["keep", "Same as first video"],
  ["mp4", "MP4 (H.264 / AAC)"],
  ["mkv", "MKV (Matroska)"],
  ["mov", "MOV (QuickTime)"],
  ["webm", "WebM (VP9 / Opus)"],
];

const AUDIO_JOIN_FORMAT_CHOICES: Array<[string, string, string?]> = [
  ["keep", "Same as first sound"],
  ...AUDIO_FORMATS,
  ["m4b", "M4B (Audiobook with chapters)"],
];

const AUDIO_MIX_FORMAT_CHOICES: Array<[string, string, string?]> =
  AUDIO_FORMATS;

export const MERGE_VIDEO_DEFS: ConvDef[] = [
  vid(
    "vid-concat",
    "Join videos into one (Smart Merge)",
    "Put the selected videos one after the other: uses instant lossless copy when clips match, or seamlessly normalizes resolutions, silent clips, fades, and chapters.",
    (o) => (optStr(o, "format") === "keep" ? "" : optStr(o, "format")),
    "joined",
    [
      ffEngine(buildVideoConcatArgs, (ext, o) => {
        const fmt = optStr(o, "format") || "keep";
        const target = fmt === "keep" ? ext : fmt;
        if (optStr(o, "method") === "same") return undefined;
        return target === "webm" ? undefined : "x264";
      }),
    ],
    {
      mode: "all",
      allName: "Joined video",
      minFiles: 2,
      options: [
        choiceOpt(
          "method",
          "How",
          "Smart Auto copies without re-encoding when clips match, and automatically handles mixed sizes, frame rates, or silent clips.",
          [
            ["auto", "Smart Auto (instant copy if matching, else adapt)"],
            ["same", "Fast lossless copy (clips must match)"],
            ["reencode", "Always re-encode (best compatibility)"],
          ],
          "auto",
        ),
        choiceOpt(
          "size",
          "Canvas size (when adapting)",
          "Target dimensions when re-encoding or adding transitions.",
          [
            ["auto-first", "Match first video"],
            ["auto-max", "Largest clip size"],
            ["1920x1080", "1920 × 1080 (1080p landscape)"],
            ["1280x720", "1280 × 720 (720p landscape)"],
            ["3840x2160", "3840 × 2160 (4K UHD)"],
            ["1080x1920", "1080 × 1920 (9:16 vertical)"],
            ["1080x1080", "1080 × 1080 (1:1 square)"],
            ["854x480", "854 × 480 (480p)"],
            ["640x360", "640 × 360 (360p)"],
          ],
          "auto-first",
        ),
        choiceOpt(
          "fit",
          "Aspect ratio fit",
          "How clips with a different shape fill the frame.",
          [
            ["pad", "Fit inside (black bars)"],
            ["blur", "Blur-fill background (no black bars)"],
            ["crop", "Zoom & crop to fill"],
            ["stretch", "Stretch to fill"],
          ],
          "pad",
        ),
        choiceOpt(
          "fps",
          "Frame rate",
          "Keep the first clip's frame rate or lock to a standard FPS.",
          [
            ["auto", "Auto (match first clip)"],
            ["24", "24 fps (cinema)"],
            ["30", "30 fps (standard)"],
            ["60", "60 fps (smooth)"],
          ],
          "auto",
        ),
        choiceOpt(
          "transition",
          "Transition between clips",
          "Optional visual + audio crossfade between each clip.",
          VIDEO_TRANSITIONS,
          "none",
        ),
        numberOpt(
          "transitionDuration",
          "Transition length",
          "Duration of each transition.",
          0.2,
          3,
          0.75,
          "seconds",
          0.05,
        ),
        toggleOpt(
          "normalize",
          "Match loudness across clips",
          "Applies EBU R128 loudness normalization so quiet and loud clips match.",
          false,
        ),
        toggleOpt(
          "chapters",
          "Embed chapter markers",
          "Adds clickable chapters named after each input file.",
          false,
        ),
        choiceOpt(
          "format",
          "Output format",
          "",
          VIDEO_JOIN_FORMAT_CHOICES,
          "keep",
        ),
        choiceOpt(
          "quality",
          "Quality",
          "",
          [
            ["high", "High (larger file)"],
            ["balanced", "Balanced"],
            ["small", "Smaller file"],
          ],
          "balanced",
        ),
        ORDER_OPTION,
      ],
      keywords:
        "merge concatenate combine join video crossfade transition chapters",
    },
  ),
  vid(
    "vid-layout",
    "Video collage / split-screen / PiP",
    "Combine 2 to 4 videos into one screen: side-by-side, stacked top & bottom, 2×2 grid, or Picture-in-Picture.",
    (o) => (optStr(o, "format") === "keep" ? "" : optStr(o, "format")),
    "collage",
    [ffEngine(buildVideoLayoutArgs, "x264")],
    {
      mode: "all",
      allName: "Video collage",
      minFiles: 2,
      checkFiles: (files) =>
        files.length > 4
          ? "Video collage supports 2 to 4 videos at a time."
          : null,
      options: [
        choiceOpt(
          "layout",
          "Layout",
          "",
          [
            ["hstack", "Side-by-side (horizontal)"],
            ["vstack", "Top & bottom (vertical)"],
            ["grid", "2×2 grid (up to 4 videos)"],
            ["pip", "Picture-in-Picture (2nd video over 1st)"],
          ],
          "hstack",
        ),
        choiceOpt(
          "pipCorner",
          "PiP corner",
          "",
          [
            ["bottom-right", "Bottom right"],
            ["bottom-left", "Bottom left"],
            ["top-right", "Top right"],
            ["top-left", "Top left"],
          ],
          "bottom-right",
        ),
        numberOpt("pipScale", "PiP size (% of width)", "", 15, 45, 28, "%"),
        choiceOpt(
          "audioMode",
          "Sound",
          "",
          [
            ["first", "Keep first video's sound"],
            ["mix", "Mix all sounds together"],
            ["mute", "Mute (silent)"],
          ],
          "first",
        ),
        choiceOpt(
          "duration",
          "Length",
          "",
          [
            ["shortest", "Stop at shortest video"],
            ["longest", "Run until longest video ends"],
          ],
          "shortest",
        ),
        choiceOpt(
          "size",
          "Canvas size",
          "",
          [
            ["1280x720", "1280 × 720 (HD)"],
            ["1920x1080", "1920 × 1080 (Full HD)"],
            ["1080x1920", "1080 × 1920 (9:16 vertical)"],
            ["1080x1080", "1080 × 1080 (Square)"],
          ],
          "1280x720",
        ),
        choiceOpt(
          "format",
          "Output format",
          "",
          [
            ["mp4", "MP4"],
            ["mkv", "MKV"],
            ["mov", "MOV"],
          ],
          "mp4",
        ),
        ORDER_OPTION,
      ],
      keywords:
        "split screen collage grid hstack vstack xstack pip picture in picture",
    },
  ),
  vid(
    "vid-mux",
    "Mux video + audio tracks",
    "Select 1 video and 1 or more audio files: replace sound, mix with auto-ducking, or pack selectable multi-language audio tracks.",
    (o) => (optStr(o, "format") === "keep" ? "" : optStr(o, "format")),
    "muxed",
    [ffEngine(buildVideoMuxArgs)],
    {
      mode: "all",
      inputs: new Set([...VID_IN, ...AUD_IN]),
      allName: "Muxed video",
      minFiles: 2,
      outName: (inputName, o, files) => {
        const fmt = optStr(o, "format") || "keep";
        const vidFile = files.find((f) => VID_IN.has(extOfPath(f)));
        const ext =
          fmt !== "keep"
            ? fmt
            : vidFile
              ? extOfPath(vidFile)
              : extOfPath(inputName) || "mp4";
        return `Muxed video.${ext}`;
      },
      checkFiles: (files) => {
        const vCount = files.filter((f) => VID_IN.has(extOfPath(f))).length;
        const aCount = files.filter((f) => AUD_IN.has(extOfPath(f))).length;
        if (vCount !== 1 || aCount < 1) {
          return "Select 1 video file and 1 or more audio files.";
        }
        return null;
      },
      options: [
        choiceOpt(
          "muxMode",
          "How to combine audio",
          "",
          [
            ["replace", "Replace video sound (fast, no video re-encode)"],
            ["mix", "Mix with video sound"],
            ["duck", "Auto-duck music under video speech"],
            ["multitrack", "Keep as separate selectable audio tracks"],
          ],
          "replace",
        ),
        numberOpt("bgVolume", "Added audio volume", "", 10, 200, 35, "%"),
        toggleOpt(
          "loopAudio",
          "Loop added audio if shorter than video",
          "",
          true,
        ),
        choiceOpt(
          "format",
          "Output format",
          "",
          [
            ["keep", "Same as video"],
            ["mp4", "MP4"],
            ["mkv", "MKV"],
          ],
          "keep",
        ),
        ORDER_OPTION,
      ],
      keywords: "mux audio track voiceover ducking background music multitrack",
    },
  ),
  vid(
    "vid-slideshow",
    "Photo slideshow video",
    "Turn 2 or more pictures (and an optional soundtrack) into a smooth MP4 video with transitions or Ken Burns zoom.",
    "mp4",
    "slideshow",
    [ffEngine(buildSlideshowArgs, "x264")],
    {
      mode: "all",
      inputs: new Set([...MERGE_IMG_IN, ...AUD_IN]),
      allName: "Photo slideshow",
      minFiles: 2,
      checkFiles: (files) => {
        const imgs = files.filter((f) => MERGE_IMG_IN.has(extOfPath(f))).length;
        const auds = files.filter((f) => AUD_IN.has(extOfPath(f))).length;
        if (imgs < 2 || auds > 1) {
          return "Select at least 2 images (and at most 1 optional audio file).";
        }
        return null;
      },
      options: [
        numberOpt("slideDuration", "Seconds per photo", "", 1, 20, 3, "s", 0.5),
        choiceOpt(
          "transition",
          "Transition",
          "",
          [
            ["fade", "Crossfade"],
            ["dissolve", "Dissolve"],
            ["wipeleft", "Wipe left"],
            ["none", "Direct cut"],
          ],
          "fade",
        ),
        toggleOpt("kenBurns", "Gentle Ken Burns zoom", "", false),
        choiceOpt(
          "aspect",
          "Aspect ratio",
          "",
          [
            ["16:9", "16:9 Landscape (1280×720)"],
            ["9:16", "9:16 Vertical (720×1280)"],
            ["1:1", "1:1 Square (1080×1080)"],
            ["4:3", "4:3 Classic (1280×960)"],
          ],
          "16:9",
        ),
        choiceOpt(
          "fit",
          "Photo fit",
          "",
          [
            ["blur", "Blur-fill background"],
            ["pad", "Black bars"],
            ["crop", "Crop to fill"],
          ],
          "blur",
        ),
        ORDER_OPTION,
      ],
      keywords: "slideshow photos images music video ken burns",
    },
  ),
  vid(
    "vid-split",
    "Split video into equal parts",
    "Cuts a long video into equal-length clips in a new folder without re-encoding.",
    "",
    "parts",
    [
      ffEngine((c) => {
        const sec = Math.max(5, Math.round(optNum(c.opts, "seconds") || 60));
        const ext = extOfPath(c.inputs[0]!);
        return [
          ...BASE,
          "-i",
          `file:${c.inputs[0]}`,
          "-c",
          "copy",
          "-f",
          "segment",
          "-segment_time",
          String(sec),
          "-reset_timestamps",
          "1",
          `file:${nodePath.join(c.output, `part-%03d.${ext}`)}`,
        ];
      }),
    ],
    {
      outKind: "folder",
      makes: "folder of video clips",
      options: [
        numberOpt("seconds", "Seconds per part", "", 5, 7200, 60, "seconds"),
      ],
      keywords: "split segment cut parts chunks chapter",
    },
  ),
  vid(
    "vid-target-mb",
    "Compress to target file size (MB)",
    "Shrinks the video to fit under a specific size limit for Discord, WhatsApp, or email.",
    "mp4",
    "compressed",
    [ffEngine(buildTargetSizeArgs, "x264")],
    {
      options: [
        choiceOpt(
          "preset",
          "Target size",
          "",
          [
            ["8", "8 MB (Discord free)"],
            ["16", "16 MB (WhatsApp / email)"],
            ["25", "25 MB (Gmail / Discord Nitro basic)"],
            ["50", "50 MB"],
            ["100", "100 MB"],
            ["custom", "Custom MB below"],
          ],
          "25",
        ),
        numberOpt("customMb", "Custom size (MB)", "", 1, 2000, 25, "MB"),
      ],
      keywords: "compress target mb size limit discord whatsapp email bitrate",
    },
  ),
  vid(
    "vid-watermark",
    "Add logo / image watermark",
    "Select 1 video and 1 PNG/logo image to overlay a watermark in the corner or center.",
    "mp4",
    "watermarked",
    [ffEngine(buildWatermarkArgs, "x264")],
    {
      mode: "all",
      inputs: new Set([...VID_IN, ...MERGE_IMG_IN]),
      allName: "Watermarked video",
      minFiles: 2,
      checkFiles: (files) => {
        const vCount = files.filter((f) => VID_IN.has(extOfPath(f))).length;
        const iCount = files.filter((f) =>
          MERGE_IMG_IN.has(extOfPath(f)),
        ).length;
        if (vCount !== 1 || iCount !== 1) {
          return "Select exactly 1 video file and 1 image/logo file.";
        }
        return null;
      },
      options: [
        choiceOpt(
          "position",
          "Position",
          "",
          [
            ["bottom-right", "Bottom right"],
            ["bottom-left", "Bottom left"],
            ["top-right", "Top right"],
            ["top-left", "Top left"],
            ["center", "Center"],
          ],
          "bottom-right",
        ),
        numberOpt("scale", "Logo width (% of video)", "", 5, 50, 15, "%"),
        numberOpt("opacity", "Opacity", "", 10, 100, 80, "%"),
        ORDER_OPTION,
      ],
      keywords: "watermark logo overlay brand video",
    },
  ),
];

export const MERGE_SOUND_DEFS: ConvDef[] = [
  snd(
    "aud-join",
    "Join sounds into one file (Smart Merge)",
    "Put the selected audio files one after the other: supports mixed formats, crossfades, silence gaps, loudness matching, and chapter markers.",
    (o) => (optStr(o, "format") === "keep" ? "" : optStr(o, "format")),
    "joined",
    [
      ffEngine(buildAudioJoinArgs, (ext, o) => {
        const fmt = optStr(o, "format") || "keep";
        const target = fmt === "keep" ? ext : fmt;
        return AUDIO_NEED[target];
      }),
    ],
    {
      mode: "all",
      allName: "Joined sound",
      minFiles: 2,
      options: [
        choiceOpt(
          "method",
          "How",
          "Smart Auto uses lossless copy when formats match, or re-encodes when formats differ or effects are enabled.",
          [
            ["auto", "Smart Auto (instant copy if matching, else adapt)"],
            ["copy", "Fast lossless copy (formats must match)"],
            ["reencode", "Always re-encode"],
          ],
          "auto",
        ),
        numberOpt(
          "crossfade",
          "Crossfade overlap",
          "Blend the end of one track into the next (0 for none).",
          0,
          15,
          0,
          "seconds",
          0.5,
        ),
        choiceOpt(
          "fadeCurve",
          "Crossfade curve",
          "",
          [
            ["tri", "Linear (smooth)"],
            ["qsin", "Quarter sine (natural)"],
            ["hsin", "Half sine"],
            ["exp", "Exponential"],
            ["log", "Logarithmic"],
          ],
          "tri",
        ),
        numberOpt(
          "gap",
          "Silence gap between tracks",
          "Insert quiet pause between clips (ignored when crossfade > 0).",
          0,
          30,
          0,
          "seconds",
          0.5,
        ),
        toggleOpt(
          "normalize",
          "Match loudness (EBU R128)",
          "Evens out volume across tracks from different sources.",
          false,
        ),
        toggleOpt(
          "trimSilence",
          "Trim leading/trailing silence",
          "Removes quiet padding at the start and end of each track.",
          false,
        ),
        toggleOpt(
          "chapters",
          "Embed chapter markers",
          "Adds clickable chapters named after each track (works in M4B, M4A, MP3, FLAC).",
          false,
        ),
        choiceOpt(
          "format",
          "Output format",
          "",
          AUDIO_JOIN_FORMAT_CHOICES.map(
            ([v, l, n]) => (n ? [v, l, n] : [v, l]) as [string, string, string],
          ),
          "keep",
        ),
        choiceOpt(
          "quality",
          "Quality",
          "",
          [
            ["high", "High (320k / lossless)"],
            ["balanced", "Balanced (192k)"],
            ["compact", "Compact (128k)"],
          ],
          "balanced",
        ),
        ORDER_OPTION,
      ],
      keywords:
        "merge concatenate combine join audio crossfade gap normalize chapters",
    },
  ),
  snd(
    "aud-mix",
    "Mix / layer audio tracks together",
    "Play 2 or more audio files at the same time — mix vocals over beats or auto-duck music under speech.",
    (o) => optStr(o, "format") || "mp3",
    "mixed",
    [ffEngine(buildAudioMixArgs, (_ext, o) => AUDIO_NEED[optStr(o, "format")])],
    {
      mode: "all",
      allName: "Mixed audio",
      minFiles: 2,
      options: [
        choiceOpt(
          "balance",
          "Mix balance",
          "",
          [
            ["equal", "Equal mix (all tracks balanced)"],
            ["lead", "Lead track louder (track 1 full, others 35%)"],
            ["duck", "Auto-ducking (track 1 speech lowers background music)"],
          ],
          "equal",
        ),
        choiceOpt(
          "duration",
          "Length",
          "",
          [
            ["longest", "Run until longest track ends"],
            ["shortest", "Stop at shortest track"],
            ["first", "Match first track's length"],
          ],
          "longest",
        ),
        toggleOpt("normalize", "Normalize final loudness", "", true),
        choiceOpt(
          "format",
          "Output format",
          "",
          AUDIO_MIX_FORMAT_CHOICES.map(
            ([v, l, n]) => (n ? [v, l, n] : [v, l]) as [string, string, string],
          ),
          "mp3",
        ),
        choiceOpt(
          "quality",
          "Quality",
          "",
          [
            ["high", "High (320k / lossless)"],
            ["balanced", "Balanced (192k)"],
            ["compact", "Compact (128k)"],
          ],
          "balanced",
        ),
        ORDER_OPTION,
      ],
      keywords: "mix layer overlay amix sidechain ducking beat vocal podcast",
    },
  ),
  snd(
    "aud-audiobook",
    "Make chaptered audiobook (.m4b)",
    "Combine 2 or more audio chapters (plus an optional cover image) into one chaptered .m4b audiobook.",
    "m4b",
    "audiobook",
    [ffEngine(buildAudiobookArgs)],
    {
      mode: "all",
      inputs: new Set([...AUD_IN, ...MERGE_IMG_IN]),
      allName: "Audiobook",
      minFiles: 2,
      checkFiles: (files) => {
        const auds = files.filter((f) => AUD_IN.has(extOfPath(f))).length;
        const imgs = files.filter((f) => MERGE_IMG_IN.has(extOfPath(f))).length;
        if (auds < 2 || imgs > 1) {
          return "Select at least 2 audio chapters (and at most 1 optional cover image).";
        }
        return null;
      },
      options: [
        numberOpt(
          "gap",
          "Pause between chapters",
          "",
          0,
          10,
          0.5,
          "seconds",
          0.5,
        ),
        toggleOpt("normalize", "Match loudness across chapters", "", true),
        choiceOpt(
          "quality",
          "Quality",
          "",
          [
            ["compact", "Voice compact (128k AAC)"],
            ["balanced", "Standard (192k AAC)"],
            ["high", "High (320k AAC)"],
          ],
          "compact",
        ),
        ORDER_OPTION,
      ],
      keywords: "audiobook m4b chapters cover art podcast book",
    },
  ),
];

export const MERGE_STUDIO_DEFS: ConvDef[] = [
  {
    id: "studio-media-merge",
    label: "Media Merge Studio",
    hint: "Unified audio & video merging workspace.",
    group: "Video",
    inputs: MERGE_ALL_IN,
    out: (o) => (optStr(o, "format") === "keep" ? "" : optStr(o, "format")),
    suffix: "merged",
    mode: "all",
    allName: "Merged media",
    minFiles: 2,
    hidden: true,
    outName: (inputName, o, files) => {
      const ext = studioMergeExt(o, files, inputName);
      const mode = optStr(o, "mode") || "video-join";
      const defaults: Record<string, string> = {
        "audio-join": "Joined sound",
        "audio-mix": "Mixed audio",
        "video-join": "Joined video",
        "video-layout": "Video collage",
        "video-mux": "Muxed video",
        slideshow: "Photo slideshow",
      };
      const stem = SAFE_OUT_STEM(
        optStr(o, "customName"),
        defaults[mode] ?? "Merged media",
      );
      return `${stem}.${ext}`;
    },
    options: [
      choiceOpt(
        "mode",
        "Merge mode",
        "",
        [
          ["audio-join", "Join Audio"],
          ["audio-mix", "Mix Audio"],
          ["video-join", "Join Video"],
          ["video-layout", "Video Collage"],
          ["video-mux", "Mux Video + Audio"],
          ["slideshow", "Photo Slideshow"],
        ],
        "video-join",
      ),
      textOpt("customName", "Output name", "", "", 80),
      choiceOpt(
        "method",
        "Method",
        "",
        [
          ["auto", "Smart Auto"],
          ["same", "Fast copy"],
          ["copy", "Fast copy"],
          ["reencode", "Re-encode"],
        ],
        "auto",
      ),
      choiceOpt(
        "format",
        "Format",
        "",
        [
          ["keep", "Keep"],
          ["mp4", "MP4"],
          ["mkv", "MKV"],
          ["mov", "MOV"],
          ["webm", "WebM"],
          ["mp3", "MP3"],
          ["m4a", "M4A"],
          ["m4b", "M4B"],
          ["wav", "WAV"],
          ["flac", "FLAC"],
          ["ogg", "OGG"],
          ["opus", "Opus"],
        ],
        "keep",
      ),
      choiceOpt(
        "quality",
        "Quality",
        "",
        [
          ["high", "High"],
          ["balanced", "Balanced"],
          ["small", "Small"],
          ["compact", "Compact"],
        ],
        "balanced",
      ),
      choiceOpt(
        "size",
        "Size",
        "",
        [
          ["auto-first", "Match first"],
          ["auto-max", "Largest"],
          ["1920x1080", "1080p"],
          ["1280x720", "720p"],
          ["3840x2160", "4K"],
          ["1080x1920", "9:16"],
          ["1080x1080", "1:1"],
          ["854x480", "480p"],
          ["640x360", "360p"],
        ],
        "auto-first",
      ),
      choiceOpt(
        "fit",
        "Fit",
        "",
        [
          ["pad", "Pad"],
          ["blur", "Blur"],
          ["crop", "Crop"],
          ["stretch", "Stretch"],
        ],
        "pad",
      ),
      choiceOpt(
        "fps",
        "FPS",
        "",
        [
          ["auto", "Auto"],
          ["24", "24"],
          ["30", "30"],
          ["60", "60"],
        ],
        "auto",
      ),
      choiceOpt("transition", "Transition", "", VIDEO_TRANSITIONS, "none"),
      numberOpt(
        "transitionDuration",
        "Transition length",
        "",
        0.2,
        3,
        0.75,
        "s",
        0.05,
      ),
      numberOpt("crossfade", "Crossfade", "", 0, 15, 0, "s", 0.5),
      choiceOpt(
        "fadeCurve",
        "Fade curve",
        "",
        [
          ["tri", "Linear"],
          ["qsin", "Quarter sine"],
          ["hsin", "Half sine"],
          ["exp", "Exponential"],
          ["log", "Logarithmic"],
        ],
        "tri",
      ),
      numberOpt("gap", "Silence gap", "", 0, 30, 0, "s", 0.5),
      toggleOpt("normalize", "Normalize loudness", "", false),
      toggleOpt("trimSilence", "Trim silence", "", false),
      toggleOpt("chapters", "Embed chapters", "", false),
      choiceOpt(
        "balance",
        "Audio mix balance",
        "",
        [
          ["equal", "Equal"],
          ["lead", "Lead louder"],
          ["duck", "Auto-duck"],
        ],
        "equal",
      ),
      choiceOpt(
        "duration",
        "Duration",
        "",
        [
          ["longest", "Longest"],
          ["shortest", "Shortest"],
          ["first", "First"],
        ],
        "longest",
      ),
      textOpt("trackVolumes", "Track volumes JSON", "", "", 400),
      choiceOpt(
        "layout",
        "Collage layout",
        "",
        [
          ["hstack", "Side-by-side"],
          ["vstack", "Top & bottom"],
          ["grid", "2x2 grid"],
          ["pip", "PiP"],
        ],
        "hstack",
      ),
      choiceOpt(
        "pipCorner",
        "PiP corner",
        "",
        [
          ["bottom-right", "Bottom right"],
          ["bottom-left", "Bottom left"],
          ["top-right", "Top right"],
          ["top-left", "Top left"],
        ],
        "bottom-right",
      ),
      numberOpt("pipScale", "PiP scale", "", 15, 45, 28, "%"),
      choiceOpt(
        "audioMode",
        "Collage audio",
        "",
        [
          ["first", "First"],
          ["mix", "Mix"],
          ["mute", "Mute"],
        ],
        "first",
      ),
      choiceOpt(
        "muxMode",
        "Mux mode",
        "",
        [
          ["replace", "Replace"],
          ["mix", "Mix"],
          ["duck", "Auto-duck"],
          ["multitrack", "Multi-track"],
        ],
        "replace",
      ),
      numberOpt("bgVolume", "Added audio volume", "", 5, 200, 35, "%"),
      toggleOpt("loopAudio", "Loop added audio", "", true),
      numberOpt("slideDuration", "Slide duration", "", 1, 20, 3, "s", 0.5),
      toggleOpt("kenBurns", "Ken Burns zoom", "", false),
      choiceOpt(
        "aspect",
        "Slideshow aspect",
        "",
        [
          ["16:9", "16:9"],
          ["9:16", "9:16"],
          ["1:1", "1:1"],
          ["4:3", "4:3"],
        ],
        "16:9",
      ),
      ORDER_OPTION,
    ],
    engines: [
      ffEngine(studioMergeArgs, (ext, o) => {
        const mode = optStr(o, "mode") || "video-join";
        const fmt = optStr(o, "format") || "keep";
        if (mode === "audio-join" || mode === "audio-mix") {
          const target = fmt === "keep" ? ext : fmt;
          return AUDIO_NEED[target];
        }
        if (mode === "video-mux") return undefined;
        if (mode === "video-join" && optStr(o, "method") === "same") {
          return undefined;
        }
        const target = fmt === "keep" ? ext : fmt;
        return target === "webm" ? undefined : "x264";
      }),
    ],
  },
];
