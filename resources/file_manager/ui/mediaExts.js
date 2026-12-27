// Lightweight media extension helpers shared across boot-critical UI modules
// without eagerly pulling in the full `mediacore.js` parser/queue engine.

/** The file endings the built-in player takes. Must match AUDIO_MIME and VIDEO_MIME in fmQuickLook.ts. */
export const AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "flac",
  "ogg",
  "oga",
  "opus",
  "weba",
]);
export const VIDEO_EXTS = new Set(["mp4", "m4v", "mov", "webm", "ogv"]);
export const PLAYLIST_EXTS = new Set(["m3u", "m3u8"]);

const extOf = (name) => {
  const base = String(name).toLowerCase();
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1) : "";
};

export const mediaKindOfName = (name) =>
  AUDIO_EXTS.has(extOf(name))
    ? "audio"
    : VIDEO_EXTS.has(extOf(name))
      ? "video"
      : null;

export const isPlayableOrPlaylist = (name) =>
  !!mediaKindOfName(name) || PLAYLIST_EXTS.has(extOf(name));
