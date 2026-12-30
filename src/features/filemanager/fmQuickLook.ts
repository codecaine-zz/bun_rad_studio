/**
 * Quick Look: what the File Manager can show when you press Space on a file.
 *
 *  - pictures, text and code are handled by `previewFile` (fmList.ts);
 *  - sound and video are streamed to the page's own <audio> / <video> player from `/api/raw` (with Range requests, so
 *    seeking works and a big file is never loaded whole);
 *  - on macOS, documents the page cannot draw itself (PDF, Word, Excel, Keynote, HEIC pictures, camera RAW, ...) are
 *    shown as the first-page picture that the system's own Quick Look makes (`qlmanage -t`). Nothing like it exists on
 *    Windows or Linux, so there those files get the plain information card.
 *
 * Safety: the file name only ever reaches `qlmanage` as one argument (never a shell line); only regular files are read;
 * pictures made for the preview live in a private temporary folder that is removed when the File Manager stops.
 */
import { promises as fsp, rmSync } from "fs";
import { createHash, randomBytes } from "crypto";
import { tmpdir } from "os";
import * as nodePath from "path";
import { absolutePath, pathApi, type FmContext } from "./fmCore";
import { decodeImageToPngBuffer } from "./fmImageConvert";
import { classify, extensionOf, isDocumentPackageName } from "./fmPaths";
import { resolveTool } from "./fmToolDetect";

/** Map of lowercase audio file extensions to their HTTP MIME types for browser `<audio>` streaming. */
export const AUDIO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  weba: "audio/webm",
};
/** Map of lowercase video file extensions to their HTTP MIME types for browser `<video>` streaming. */
export const VIDEO_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogv: "video/ogg",
};
/** Combined map of supported audio and video file extensions to their HTTP MIME types. */
export const MEDIA_MIME: Record<string, string> = {
  ...AUDIO_MIME,
  ...VIDEO_MIME,
};

/** Files the system's Quick Look can draw a picture of but a web page cannot. */
export const VIDEO_THUMB_EXTS = new Set([
  "mp4",
  "m4v",
  "mov",
  "webm",
  "ogv",
  "mkv",
  "avi",
  "wmv",
  "flv",
  "mpg",
  "mpeg",
  "3gp",
  "ts",
  "mts",
]);

/** Checks whether `name` has a supported video extension for poster-frame thumbnail generation. */
export const isVideoThumbName = (name: string) =>
  VIDEO_THUMB_EXTS.has(extensionOf(name));

const THUMB_EXTS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "pages",
  "numbers",
  "key",
  "rtf",
  "rtfd",
  "odt",
  "ods",
  "odp",
  "epub",
  "heic",
  "heif",
  "tif",
  "tiff",
  "psd",
  "ai",
  "eps",
  "cr2",
  "cr3",
  "nef",
  "arw",
  "dng",
  "raw",
  "usdz",
  "mkv",
  "avi",
  "wmv",
  "flv",
  "mpg",
  "mpeg",
  "3gp",
]);

/** Returns `"audio"` or `"video"` if `name` has a streamable media extension, or `null` otherwise. */
export function mediaKindOf(name: string): "audio" | "video" | null {
  const ext = extensionOf(name);
  return AUDIO_MIME[ext] ? "audio" : VIDEO_MIME[ext] ? "video" : null;
}

/** Checks whether `name` has an extension that benefits from a system Quick Look thumbnail preview. */
export const wantsThumbnail = (name: string) =>
  THUMB_EXTS.has(extensionOf(name));

let cachedHasQlmanage: boolean | null = null;

/** Whether this computer can make the document pictures (macOS with its `qlmanage` tool). */
export function thumbnailsAvailable(
  ctx: Pick<FmContext, "platform" | "toolDirs">,
): boolean {
  if (ctx.platform !== "darwin" || ctx.toolDirs) return false;
  if (cachedHasQlmanage === null) cachedHasQlmanage = !!Bun.which("qlmanage");
  return cachedHasQlmanage;
}

const THUMB_SIZE = 1400;
const VIDEO_THUMB_SIZE = 256;
const THUMB_TIMEOUT_MS = 12_000;
const VIDEO_THUMB_TIMEOUT_MS = 8_000;
const MAX_CACHED = 60;
const MAX_VIDEO_THUMBS = 200;
const dirs = new WeakMap<object, string>();
const running = new Map<string, Promise<string | null>>();

async function videoThumbCacheDir(ctx: FmContext): Promise<string> {
  const dir = nodePath.join(ctx.dataDir, "thumb-cache");
  await fsp.mkdir(dir, { mode: 0o700, recursive: true });
  return dir;
}

async function pruneDir(dir: string, limit: number): Promise<void> {
  const names = (await fsp.readdir(dir)).filter((n) => n.endsWith(".png"));
  if (names.length <= limit) return;
  const withTime = await Promise.all(
    names.map(async (n) => ({
      n,
      t:
        (await fsp.stat(nodePath.join(dir, n)).catch(() => null))?.mtimeMs ?? 0,
    })),
  );
  withTime.sort((a, b) => a.t - b.t);
  for (const old of withTime.slice(0, names.length - limit))
    await fsp.rm(nodePath.join(dir, old.n), { force: true });
}

async function cacheDir(ctx: FmContext): Promise<string> {
  let dir = dirs.get(ctx);
  if (!dir) {
    const made = nodePath.join(
      tmpdir(),
      `fm-quicklook-${randomBytes(6).toString("hex")}`,
    );
    await fsp.mkdir(made, { mode: 0o700, recursive: true });
    dirs.set(ctx, made);
    ctx.disposers.push(() => {
      try {
        rmSync(made, { recursive: true, force: true });
      } catch {
        /* the system cleans /tmp anyway */
      }
    });
    dir = made;
  }
  return dir;
}

async function prune(dir: string): Promise<void> {
  await pruneDir(dir, MAX_CACHED);
}

async function runTool(
  argv: string[],
  timeoutMs = THUMB_TIMEOUT_MS,
): Promise<boolean> {
  try {
    const proc = Bun.spawn(argv, {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {}
    }, timeoutMs);
    const code = await proc.exited;
    clearTimeout(timer);
    return code === 0;
  } catch {
    return false;
  }
}

/**
 * Converts any image file into a cached temporary PNG in the private Quick Look folder, using:
 *   1. Pure-TypeScript decoders (Netpbm PBM/PGM/PPM/PAM, TGA, TIFF, PSD, QOI, XBM, BMP, embedded PNG / ICNS)
 *   2. ImageMagick (`magick` / `convert`)
 *   3. macOS `sips`
 *   4. `ffmpeg`
 *   5. macOS `qlmanage`
 */
export async function imagePreviewFor(
  ctx: FmContext,
  pathInput: unknown,
): Promise<string | null> {
  const file = absolutePath(ctx, pathInput);
  const name = nodePath.basename(file);
  if (classify(name, false).preview !== "image") return null;
  const st = await fsp.stat(file).catch(() => null);
  if (!st || !st.isFile()) return null;
  const dir = await cacheDir(ctx);
  const key = createHash("sha1")
    .update(`img|${file}|${st.mtimeMs}|${st.size}`)
    .digest("hex")
    .slice(0, 24);
  const target = nodePath.join(dir, `${key}.png`);
  if ((await fsp.stat(target).catch(() => null))?.size) return target;
  const pending = running.get(target);
  if (pending) return pending;

  const job = (async () => {
    const ext = extensionOf(name);
    const tmpTarget = nodePath.join(dir, `${key}.tmp.png`);
    try {
      // 1. Pure-TS decoder for fast, dependency-free conversion
      let fileBuf: Buffer | null = null;
      if (st.size > 0 && st.size <= 64 * 1024 * 1024) {
        fileBuf = await fsp.readFile(file);
        const decoded = decodeImageToPngBuffer(fileBuf, ext);
        if (decoded && decoded.length > 0) {
          await fsp.writeFile(target, decoded);
          await prune(dir).catch(() => {});
          return target;
        }
      }

      // 1b. Bun 1.5 native Bun.Image in-process thumbnailer (zero external process spawn)
      const BunImage = (
        Bun as unknown as {
          Image?: new (data: Uint8Array) => {
            metadata(): Promise<{ width?: number; height?: number }>;
            resize(
              w: number,
              h: number,
            ): { png(): { bytes(): Promise<Uint8Array> } };
            png(): { bytes(): Promise<Uint8Array> };
          };
        }
      ).Image;
      if (
        typeof BunImage === "function" &&
        fileBuf &&
        fileBuf.length > 0 &&
        /^(?:heic|heif|avif|webp|jpe?g|png|gif|tiff?|bmp)$/i.test(ext)
      ) {
        try {
          const img = new BunImage(fileBuf);
          const meta = await img.metadata();
          const w = Number(meta?.width ?? 0);
          const h = Number(meta?.height ?? 0);
          const pipeline =
            w > 0 && h > 0 && (w > THUMB_SIZE || h > THUMB_SIZE)
              ? w >= h
                ? img.resize(
                    THUMB_SIZE,
                    Math.max(1, Math.round((h * THUMB_SIZE) / w)),
                  )
                : img.resize(
                    Math.max(1, Math.round((w * THUMB_SIZE) / h)),
                    THUMB_SIZE,
                  )
              : img;
          const pngBytes = await pipeline.png().bytes();
          if (pngBytes && pngBytes.byteLength > 0) {
            await fsp.writeFile(target, pngBytes);
            await prune(dir).catch(() => {});
            return target;
          }
        } catch {
          // Fall through cleanly to external converters (ImageMagick, sips, ffmpeg).
        }
      }

      // 2. ImageMagick (magick / convert)
      const magick = resolveTool(ctx, "imagemagick");
      if (magick) {
        const safeMagickIn = /[\[\]]/.test(file)
          ? nodePath.join(dir, `${key}.in.${ext || "img"}`)
          : file;
        if (safeMagickIn !== file)
          await fsp.copyFile(file, safeMagickIn).catch(() => {});
        try {
          await runTool([
            magick,
            `${safeMagickIn}[0]`,
            "-auto-orient",
            "-thumbnail",
            `${THUMB_SIZE}x${THUMB_SIZE}>`,
            tmpTarget,
          ]);
        } finally {
          if (safeMagickIn !== file)
            await fsp.rm(safeMagickIn, { force: true }).catch(() => {});
        }
        if ((await fsp.stat(tmpTarget).catch(() => null))?.size) {
          await fsp.rename(tmpTarget, target);
          await prune(dir).catch(() => {});
          return target;
        }
      }

      // 3. macOS sips
      if (ctx.platform === "darwin" && !ctx.toolDirs) {
        const sips = Bun.which("sips");
        if (sips) {
          await runTool([
            sips,
            "-s",
            "format",
            "png",
            "-Z",
            String(THUMB_SIZE),
            file,
            "--out",
            tmpTarget,
          ]);
          if ((await fsp.stat(tmpTarget).catch(() => null))?.size) {
            await fsp.rename(tmpTarget, target);
            await prune(dir).catch(() => {});
            return target;
          }
        }
      }

      // 4. ffmpeg
      const ffmpeg = resolveTool(ctx, "ffmpeg");
      if (ffmpeg) {
        await runTool([
          ffmpeg,
          "-y",
          "-i",
          file,
          "-frames:v",
          "1",
          "-vf",
          `scale='min(${THUMB_SIZE},iw)':-1`,
          tmpTarget,
        ]);
        if ((await fsp.stat(tmpTarget).catch(() => null))?.size) {
          await fsp.rename(tmpTarget, target);
          await prune(dir).catch(() => {});
          return target;
        }
      }

      // 5. macOS Quick Look (qlmanage)
      if (thumbnailsAvailable(ctx)) {
        const work = nodePath.join(dir, `${key}-ql`);
        await fsp.mkdir(work, { recursive: true });
        try {
          await runTool([
            "qlmanage",
            "-t",
            "-s",
            String(THUMB_SIZE),
            "-o",
            work,
            "--",
            file,
          ]);
          const made = (await fsp.readdir(work)).find((n) =>
            n.endsWith(".png"),
          );
          if (made) {
            await fsp.rename(nodePath.join(work, made), target);
            await prune(dir).catch(() => {});
            return target;
          }
        } finally {
          await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
        }
      }

      return null;
    } catch {
      return null;
    } finally {
      await fsp.rm(tmpTarget, { force: true }).catch(() => {});
      running.delete(target);
    }
  })();

  running.set(target, job);
  return job;
}

/**
 * Extracts a persistent disk-cached poster-frame PNG thumbnail for a video file into `ctx.dataDir/thumb-cache/`.
 * Uses `ffmpeg` (argv-only, no shell) across all OSes, retrying at `0s` for short clips, with macOS `qlmanage` fallback.
 */
export async function videoThumbnailFor(
  ctx: FmContext,
  pathInput: unknown,
): Promise<string | null> {
  const file = absolutePath(ctx, pathInput);
  const base = pathApi(ctx).basename(file);
  if (!isVideoThumbName(base)) return null;
  const st = await fsp.stat(file).catch(() => null);
  if (!st || !st.isFile() || st.size <= 0) return null;
  const dir = await videoThumbCacheDir(ctx);
  const key = createHash("sha256")
    .update(`vid-v1|${file}|${st.mtimeMs}|${st.size}`)
    .digest("hex")
    .slice(0, 28);
  const target = nodePath.join(dir, `${key}.png`);
  if ((await fsp.stat(target).catch(() => null))?.size) return target;
  const pending = running.get(target);
  if (pending) return pending;

  const job = (async () => {
    const tmpTarget = nodePath.join(
      dir,
      `${key}.${randomBytes(4).toString("hex")}.tmp.png`,
    );
    try {
      const ffmpeg = resolveTool(ctx, "ffmpeg");
      if (ffmpeg) {
        const tryFrame = async (seek: string) =>
          runTool(
            [
              ffmpeg,
              "-hide_banner",
              "-loglevel",
              "error",
              "-y",
              "-ss",
              seek,
              "-i",
              file,
              "-frames:v",
              "1",
              "-vf",
              `scale='min(${VIDEO_THUMB_SIZE},iw)':-1`,
              tmpTarget,
            ],
            VIDEO_THUMB_TIMEOUT_MS,
          );
        await tryFrame("00:00:01.000");
        if (!((await fsp.stat(tmpTarget).catch(() => null))?.size ?? 0)) {
          await tryFrame("0");
        }
        if ((await fsp.stat(tmpTarget).catch(() => null))?.size) {
          await fsp.rename(tmpTarget, target);
          await pruneDir(dir, MAX_VIDEO_THUMBS).catch(() => {});
          return target;
        }
      }

      if (thumbnailsAvailable(ctx)) {
        const work = nodePath.join(dir, `${key}-ql`);
        await fsp.mkdir(work, { recursive: true });
        try {
          await runTool(
            [
              "qlmanage",
              "-t",
              "-s",
              String(VIDEO_THUMB_SIZE),
              "-o",
              work,
              "--",
              file,
            ],
            VIDEO_THUMB_TIMEOUT_MS,
          );
          const made = (await fsp.readdir(work)).find((n) =>
            n.endsWith(".png"),
          );
          if (made) {
            await fsp.rename(nodePath.join(work, made), target);
            await pruneDir(dir, MAX_VIDEO_THUMBS).catch(() => {});
            return target;
          }
        } finally {
          await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
        }
      }

      return null;
    } catch {
      return null;
    } finally {
      await fsp.rm(tmpTarget, { force: true }).catch(() => {});
      running.delete(target);
    }
  })();

  running.set(target, job);
  return job;
}

/** The path of a PNG picture of the file (made now, or reused), or null when the system could not make one. */
export async function thumbnailFor(
  ctx: FmContext,
  pathInput: unknown,
): Promise<string | null> {
  const file = absolutePath(ctx, pathInput);
  const base = pathApi(ctx).basename(file);
  if (!thumbnailsAvailable(ctx) || !wantsThumbnail(base)) return null;
  const st = await fsp.stat(file);
  if (!st.isFile() && !(st.isDirectory() && isDocumentPackageName(base)))
    return null;
  const dir = await cacheDir(ctx);
  const key = createHash("sha1")
    .update(`${file}|${st.mtimeMs}|${st.size}`)
    .digest("hex")
    .slice(0, 24);
  const target = nodePath.join(dir, `${key}.png`);
  if ((await fsp.stat(target).catch(() => null))?.size) return target;
  const pending = running.get(target);
  if (pending) return pending;
  const job = (async () => {
    const work = nodePath.join(dir, key);
    await fsp.mkdir(work, { recursive: true });
    try {
      const proc = Bun.spawn(
        ["qlmanage", "-t", "-s", String(THUMB_SIZE), "-o", work, "--", file],
        { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
      );
      const timer = setTimeout(() => {
        try {
          proc.kill();
        } catch {
          /* already over */
        }
      }, THUMB_TIMEOUT_MS);
      await proc.exited;
      clearTimeout(timer);
      const made = (await fsp.readdir(work)).find((n) => n.endsWith(".png"));
      if (!made) return null;
      await fsp.rename(nodePath.join(work, made), target);
      await prune(dir).catch(() => {});
      return target;
    } catch {
      return null;
    } finally {
      await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
      running.delete(target);
    }
  })();
  running.set(target, job);
  return job;
}

/** One byte range of a `Range: bytes=...` header: null when there is none, "bad" when it can't be served. */
export function parseRange(
  header: string | null,
  size: number,
): { start: number; end: number } | "bad" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "bad";
  let start: number;
  let end: number;
  if (m[1] === "") {
    const tail = Number(m[2]);
    if (tail === 0) return "bad";
    start = Math.max(0, size - tail);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!(start <= end) || start >= size) return "bad";
  return { start, end };
}

/** Serves a file, or the part of it that was asked for, so a player can start playing and jump around. */
export function fileResponse(
  req: Request,
  file: string,
  size: number,
  headers: Record<string, string>,
): Response {
  const range = parseRange(req.headers.get("range"), size);
  const base = { ...headers, "Accept-Ranges": "bytes" };
  if (range === "bad")
    return new Response(null, {
      status: 416,
      headers: { ...base, "Content-Range": `bytes */${size}` },
    });
  const f = Bun.file(file);
  if (!range)
    return new Response(f, {
      headers: { ...base, "Content-Length": String(size) },
    });
  return new Response(f.slice(range.start, range.end + 1), {
    status: 206,
    headers: {
      ...base,
      "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
      "Content-Length": String(range.end - range.start + 1),
    },
  });
}
