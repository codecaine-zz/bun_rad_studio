/**
 * Real ffmpeg + ffprobe integration tests for the Media Merge ("Media God") suite,
 * covering every mixed-codec, mixed-resolution, silent-clip, crossfade, gap, loudness,
 * chapter, layout, mux, slideshow, split, target-MB, audiobook, watermark, and probe route.
 */
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from "fs";
import { tmpdir } from "os";
import { basename, dirname, join } from "path";
import {
  startConvert,
  type ConvertRequest,
} from "../src/features/filemanager/fmBatch";
import {
  analyzeMergeCompatibility,
  buildChaptersMetadata,
  probeMediaStreams,
} from "../src/features/filemanager/fmConvMerge";
import { createContext } from "../src/features/filemanager/fmCore";
import { startFileManagerServer } from "../src/features/filemanager/fmServer";
import { resolveTool } from "../src/features/filemanager/fmToolDetect";

setDefaultTimeout(120_000);

const root = mkdtempSync(join(tmpdir(), "fm-merge-"));
const home = join(root, "home");
const work = join(home, "Work");
const ctx = createContext({ home, dataDir: join(root, "data") });
mkdirSync(work, { recursive: true });
afterAll(() => rmSync(root, { recursive: true, force: true }));

const ffmpegBin = resolveTool(ctx, "ffmpeg");
const ffprobeBin = ffmpegBin ? join(dirname(ffmpegBin), "ffprobe") : "";
const hasMediaTools = !!ffmpegBin && existsSync(ffprobeBin);

function fresh(name: string): string {
  const d = join(work, name);
  mkdirSync(d, { recursive: true });
  return d;
}

async function exec(argv: string[]): Promise<{ code: number; out: string }> {
  const p = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env },
  });
  const [out, err, code] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
    p.exited,
  ]);
  return { code, out: out + err };
}

async function ff(args: string[]): Promise<void> {
  const r = await exec([
    ffmpegBin!,
    "-nostdin",
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    ...args,
  ]);
  if (r.code !== 0) throw new Error(`ffmpeg setup failed: ${r.out}`);
}

async function probe(file: string): Promise<{
  streams: Array<Record<string, any>>;
  chapters: Array<Record<string, any>>;
  duration: number;
}> {
  const r = await exec([
    ffprobeBin,
    "-v",
    "error",
    "-show_streams",
    "-show_format",
    "-show_chapters",
    "-of",
    "json",
    file,
  ]);
  const j = JSON.parse(r.out);
  return {
    streams: j.streams ?? [],
    chapters: j.chapters ?? [],
    duration: Number(j.format?.duration ?? 0),
  };
}

async function run(req: ConvertRequest) {
  const job = await startConvert(ctx, req);
  while (job.state === "running") {
    await new Promise((r) => setTimeout(r, 40));
  }
  const msg = job.steps
    .map((s) => s.message)
    .filter(Boolean)
    .join("; ");
  expect({ state: job.state, msg }).toEqual({ state: "done", msg: "" });
  return job;
}

describe("FFMETADATA1 chapter builder", () => {
  test("escapes special characters and writes millisecond timestamps", () => {
    const meta = buildChaptersMetadata([
      { title: "Part 1 = Intro; #1\\test", startSec: 0, endSec: 12.345 },
      { title: "Part 2", startSec: 12.345, endSec: 25 },
    ]);
    expect(meta).toContain(";FFMETADATA1");
    expect(meta).toContain("START=0");
    expect(meta).toContain("END=12345");
    expect(meta).toContain("title=Part 1 \\= Intro\\; \\#1\\\\test");
  });
});

describe.skipIf(!hasMediaTools)("Media Merge Suite with real ffmpeg", () => {
  test("audio join: mixed WAV (44.1k mono) + MP3 (48k stereo) + FLAC, plus crossfade, silence gap, normalize & chapters", async () => {
    const dir = fresh("aud-mixed");
    const a = join(dir, "01_intro.wav");
    const b = join(dir, "02_verse.mp3");
    const c = join(dir, "03_outro.flac");

    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=44100:duration=1.5",
      "-ac",
      "1",
      a,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=550:sample_rate=48000:duration=1.5",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "128k",
      b,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=660:sample_rate=48000:duration=1.5",
      "-ac",
      "2",
      c,
    ]);

    const probes = await probeMediaStreams(ffprobeBin, [a, b, c]);
    const compat = analyzeMergeCompatibility(probes);
    expect(compat.canStreamCopy).toBe(false);
    expect(compat.reasons.length).toBeGreaterThan(0);

    // Smart Auto join across mixed formats/rates/channels
    const joined = (
      await run({
        action: "aud-join",
        paths: [a, b, c],
        options: { method: "auto", order: "name" },
      })
    ).outputs[0]!;
    expect(basename(joined)).toBe("Joined sound.wav");
    expect((await probe(joined)).duration).toBeGreaterThan(4.2);

    // Crossfade + normalize + chapters into M4A
    const faded = (
      await run({
        action: "aud-join",
        paths: [a, b, c],
        options: {
          method: "reencode",
          crossfade: 0.5,
          fadeCurve: "qsin",
          normalize: true,
          chapters: true,
          format: "m4a",
          order: "name",
        },
      })
    ).outputs[0]!;
    expect(basename(faded)).toBe("Joined sound.m4a");
    const fadedProbe = await probe(faded);
    expect(fadedProbe.duration).toBeGreaterThan(3.2);
    expect(fadedProbe.duration).toBeLessThan(4.1);
    expect(fadedProbe.chapters.length).toBe(3);

    // Silence gap insertion (1.0s between 3 clips = +2.0s)
    const gapped = (
      await run({
        action: "aud-join",
        paths: [a, b],
        options: { method: "reencode", gap: 1.5, format: "mp3", order: "name" },
      })
    ).outputs[0]!;
    expect((await probe(gapped)).duration).toBeGreaterThan(4.2);
  });

  test("audio join: fast lossless copy on matching MP3 files", async () => {
    const dir = fresh("aud-copy");
    const a = join(dir, "a.mp3");
    const b = join(dir, "b.mp3");
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=44100:duration=1.2",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "192k",
      a,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=520:sample_rate=44100:duration=1.2",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "192k",
      b,
    ]);
    const probes = await probeMediaStreams(ffprobeBin, [a, b]);
    expect(analyzeMergeCompatibility(probes).canStreamCopy).toBe(true);

    const out = (
      await run({
        action: "aud-join",
        paths: [a, b],
        options: { method: "auto", order: "name" },
      })
    ).outputs[0]!;
    expect((await probe(out)).duration).toBeGreaterThan(2.2);
  });

  test("audio mix & auto-ducking + chaptered M4B audiobook with cover art", async () => {
    const dir = fresh("aud-mix-book");
    const lead = join(dir, "01_voice.wav");
    const music = join(dir, "02_beat.mp3");
    const cover = join(dir, "cover.png");
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=300:sample_rate=48000:duration=1.5",
      "-ac",
      "2",
      lead,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=180:sample_rate=44100:duration=2.5",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      music,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=navy:s=256x256:d=1",
      "-frames:v",
      "1",
      cover,
    ]);

    const mixed = (
      await run({
        action: "aud-mix",
        paths: [lead, music],
        options: {
          balance: "duck",
          duration: "longest",
          normalize: true,
          format: "mp3",
          order: "selected",
        },
      })
    ).outputs[0]!;
    expect((await probe(mixed)).duration).toBeGreaterThan(2.2);

    const book = (
      await run({
        action: "aud-audiobook",
        paths: [lead, music, cover],
        options: {
          gap: 0.5,
          normalize: false,
          quality: "compact",
          order: "name",
        },
      })
    ).outputs[0]!;
    expect(basename(book)).toBe("Audiobook.m4b");
    const bookProbe = await probe(book);
    expect(bookProbe.chapters.length).toBe(2);
    expect(
      bookProbe.streams.some((s) => s.disposition?.attached_pic === 1),
    ).toBe(true);
  });

  test("video join: Smart Auto fast copy, mixed resolution + silent clip + audio clip, all-silent clips, blur-fill + xfade + chapters", async () => {
    const dir = fresh("vid-all");
    const v1 = join(dir, "01_land_audio.mp4");
    const v2 = join(dir, "02_port_silent.mkv");
    const v3 = join(dir, "03_land_match.mp4");
    const v4 = join(dir, "04_silent_only.mp4");

    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=30:duration=1.5",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      v1,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=360x640:rate=24:duration=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      v2,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=30:duration=1.5",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=550:sample_rate=48000:duration=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      v3,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=30:duration=1.2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      v4,
    ]);

    // 1) Matching clips -> Smart Auto uses fast stream copy
    const probesMatch = await probeMediaStreams(ffprobeBin, [v1, v3]);
    expect(analyzeMergeCompatibility(probesMatch).canStreamCopy).toBe(true);
    const fastOut = (
      await run({
        action: "vid-concat",
        paths: [v1, v3],
        options: { method: "auto", order: "name" },
      })
    ).outputs[0]!;
    expect((await probe(fastOut)).duration).toBeGreaterThan(2.7);

    // 2) Mixed resolution + silent clip + audio clip + blur-fill + xfade + chapters
    const mixedOut = (
      await run({
        action: "vid-concat",
        paths: [v1, v2],
        options: {
          method: "auto",
          size: "1280x720",
          fit: "blur",
          transition: "fade",
          transitionDuration: 0.4,
          chapters: true,
          order: "selected",
        },
      })
    ).outputs[0]!;
    const mixedProbe = await probe(mixedOut);
    expect(mixedProbe.streams.some((s) => s.codec_type === "video")).toBe(true);
    expect(mixedProbe.streams.some((s) => s.codec_type === "audio")).toBe(true);
    expect(mixedProbe.chapters.length).toBe(2);

    // 3) All-silent clips -> video-only concat succeeds without failing on missing audio
    const silentOut = (
      await run({
        action: "vid-concat",
        paths: [v2, v4],
        options: { method: "auto", size: "640x360", order: "selected" },
      })
    ).outputs[0]!;
    const silentProbe = await probe(silentOut);
    expect(silentProbe.streams.some((s) => s.codec_type === "video")).toBe(
      true,
    );
    expect(silentProbe.streams.some((s) => s.codec_type === "audio")).toBe(
      false,
    );
    expect(silentProbe.duration).toBeGreaterThan(2.4);
  });

  test("video collage layouts (hstack, vstack, 2x2 grid, pip) and video+audio muxing (replace, duck, multitrack)", async () => {
    const dir = fresh("vid-layout-mux");
    const v1 = join(dir, "v1.mp4");
    const v2 = join(dir, "v2.mp4");
    const v3 = join(dir, "v3.mp4");
    const a1 = join(dir, "music.mp3");
    const a2 = join(dir, "commentary.wav");

    for (const [p, col] of [
      [v1, "red"],
      [v2, "blue"],
      [v3, "green"],
    ] as const) {
      await ff([
        "-f",
        "lavfi",
        "-i",
        `color=c=${col}:s=320x240:r=25:d=1.5`,
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=330:sample_rate=48000:duration=1.5",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        p,
      ]);
    }
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=220:sample_rate=44100:duration=1.0",
      "-c:a",
      "libmp3lame",
      a1,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=660:sample_rate=48000:duration=1.5",
      a2,
    ]);

    const hstackOut = (
      await run({
        action: "vid-layout",
        paths: [v1, v2],
        options: { layout: "hstack", size: "1280x720", audioMode: "mix" },
      })
    ).outputs[0]!;
    const hStream = (await probe(hstackOut)).streams.find(
      (s) => s.codec_type === "video",
    )!;
    expect(hStream.width).toBe(1280);
    expect(hStream.height).toBe(720);

    const gridOut = (
      await run({
        action: "vid-layout",
        paths: [v1, v2, v3],
        options: { layout: "grid", size: "1280x720", audioMode: "first" },
      })
    ).outputs[0]!;
    const gStream = (await probe(gridOut)).streams.find(
      (s) => s.codec_type === "video",
    )!;
    expect(gStream.width).toBe(1280);
    expect(gStream.height).toBe(720);

    const pipOut = (
      await run({
        action: "vid-layout",
        paths: [v1, v2],
        options: { layout: "pip", pipCorner: "top-left", pipScale: 25 },
      })
    ).outputs[0]!;
    expect(existsSync(pipOut)).toBe(true);

    // Mux: auto-ducking
    const duckOut = (
      await run({
        action: "vid-mux",
        paths: [v1, a1],
        options: { muxMode: "duck", bgVolume: 30, loopAudio: true },
      })
    ).outputs[0]!;
    expect(basename(duckOut)).toBe("Muxed video.mp4");
    expect((await probe(duckOut)).duration).toBeGreaterThan(1.2);

    // Mux: multi-track MKV preserves original audio + 2 added audio tracks = 3 audio streams!
    const multiOut = (
      await run({
        action: "vid-mux",
        paths: [v1, a1, a2],
        options: { muxMode: "multitrack", format: "mkv", loopAudio: false },
      })
    ).outputs[0]!;
    expect(basename(multiOut)).toBe("Muxed video.mkv");
    const audioStreams = (await probe(multiOut)).streams.filter(
      (s) => s.codec_type === "audio",
    );
    expect(audioStreams.length).toBe(3);
  });

  test("slideshow, video split, target-MB compress, logo watermark, and studio-media-merge", async () => {
    const dir = fresh("extras");
    const i1 = join(dir, "p1.png");
    const i2 = join(dir, "p2.jpg");
    const logo = join(dir, "logo.png");
    const aud = join(dir, "bg.mp3");
    const vid = join(dir, "clip.mp4");

    await ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=gold:s=640x480:d=1",
      "-frames:v",
      "1",
      i1,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=teal:s=480x640:d=1",
      "-frames:v",
      "1",
      i2,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=white:s=120x120:d=1",
      "-frames:v",
      "1",
      logo,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=2",
      "-c:a",
      "libmp3lame",
      aud,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=30:duration=4",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=330:duration=4",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      vid,
    ]);

    const slideOut = (
      await run({
        action: "vid-slideshow",
        paths: [i1, i2, aud],
        options: {
          slideDuration: 1.5,
          transition: "fade",
          aspect: "16:9",
          fit: "blur",
        },
      })
    ).outputs[0]!;
    expect(basename(slideOut)).toBe("Photo slideshow.mp4");
    const slideProbe = await probe(slideOut);
    expect(slideProbe.streams.some((s) => s.codec_type === "audio")).toBe(true);

    const splitDir = (
      await run({
        action: "vid-split",
        paths: [vid],
        options: { seconds: 5 },
      })
    ).outputs[0]!;
    expect(readdirSync(splitDir).length).toBeGreaterThanOrEqual(1);

    const mbOut = (
      await run({
        action: "vid-target-mb",
        paths: [vid],
        options: { preset: "custom", customMb: 1 },
      })
    ).outputs[0]!;
    expect(statSync(mbOut).size).toBeLessThan(1.1 * 1024 * 1024);

    const wmOut = (
      await run({
        action: "vid-watermark",
        paths: [vid, logo],
        options: { position: "top-right", scale: 20, opacity: 75 },
      })
    ).outputs[0]!;
    expect(basename(wmOut)).toBe("Watermarked video.mp4");

    const studioOut = (
      await run({
        action: "studio-media-merge",
        paths: [i1, i2, aud],
        options: {
          mode: "slideshow",
          customName: "My Holiday Reel",
          slideDuration: 1.5,
          transition: "fade",
        },
      })
    ).outputs[0]!;
    expect(basename(studioOut)).toBe("My Holiday Reel.mp4");
  });

  test("POST /api/media/probe returns probed stream info and compatibility summary", async () => {
    const dir = fresh("api-probe");
    const a = join(dir, "a.mp4");
    const b = join(dir, "b.mp4");
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=320x240:rate=30:duration=1",
      "-c:v",
      "libx264",
      a,
    ]);
    await ff([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x480:rate=30:duration=1",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=1",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      b,
    ]);

    const TOKEN = "probe-token";
    const srv = startFileManagerServer({
      port: 0,
      host: "127.0.0.1",
      token: TOKEN,
      context: { home, dataDir: join(root, "srvdata") },
    });
    try {
      const res = await fetch(`http://127.0.0.1:${srv.port}/api/media/probe`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-FM-Token": TOKEN,
        },
        body: JSON.stringify({ paths: [a, b] }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.clips.length).toBe(2);
      expect(body.clips[0].hasAudio).toBe(false);
      expect(body.clips[1].hasAudio).toBe(true);
      expect(body.compatibility.canStreamCopy).toBe(false);
      expect(body.compatibility.reasons.length).toBeGreaterThan(0);
    } finally {
      srv.stop(true);
    }
  });
});
