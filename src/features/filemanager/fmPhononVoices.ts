/**
 * Built-in Phonon voice catalog, calibration scripts, acoustic profile types,
 * and audio/video export format metadata.
 */
import type { PhononAudioFormat } from "./fmSettings";

/**
 * Weight and fundamental frequency of a built-in reference voice used when blending a custom voice conditioning tensor.
 */
export interface PhononVoiceBlendComponent {
  voiceId: string;
  weight: number;
  f0Hz: number;
}

/**
 * Acoustic biometric measurements and prosody characteristics extracted from a user's voice recording.
 */
export interface PhononVoiceAcousticProfile {
  medianF0Hz: number;
  f0MinHz: number;
  f0MaxHz: number;
  f0StdSemitones: number;
  voiceRegister: string;
  spectralCentroidHz: number;
  timbreLabel: string;
  speakingRateSylPerSec: number;
  snrDb: number;
  voicedRatio: number;
  formantBands: {
    low: number;
    midLow: number;
    midHigh: number;
    air: number;
  };
  recommendedPitchSemitones: number;
  recommendedSpeed: number;
  baseVoiceId: string;
  blendComponents: PhononVoiceBlendComponent[];
  prosodyContour125: number[];
}

/**
 * Persisted metadata record for a custom cloned or recorded user voice in the Phonon library.
 */
export interface PhononCustomVoiceRecord {
  id: string;
  label: string;
  createdAt: number;
  durationSec: number;
  sampleRate: number;
  sampleUrl: string;
  safetensorSha256: string;
  ollamaRegistered: boolean;
  baseVoiceId: string;
  desc: string;
  profile: PhononVoiceAcousticProfile;
  refTranscript?: string;
  cloningEngine?: "f5-tts-mlx" | "phonon-transfer";
}

/**
 * Display and capability metadata for a built-in or custom Phonon TTS voice.
 */
export interface PhononVoiceInfo {
  id: string;
  label: string;
  category: "My Recorded Voices" | "Conversational" | "Narrator" | "Character";
  desc: string;
  isCustom?: boolean;
  createdAt?: number;
  durationSec?: number;
  sampleUrl?: string;
  ollamaRegistered?: boolean;
  baseVoiceId?: string;
  profile?: PhononVoiceAcousticProfile;
  refTranscript?: string;
  cloningEngine?: "f5-tts-mlx" | "phonon-transfer";
}

/**
 * Guided reading passage displayed to the user when recording a voice sample for custom voice cloning.
 */
export interface PhononCalibrationScript {
  id: string;
  label: string;
  durationHint: string;
  text: string;
}

/**
 * Built-in calibration scripts optimized for capturing vocal pitch range, timbre, and cadence during voice cloning.
 */
export const VOICE_CALIBRATION_SCRIPTS: PhononCalibrationScript[] = [
  {
    id: "rainbow",
    label: "Studio Calibration Passage (Recommended · ~10s)",
    durationHint: "8–12 sec",
    text: "When sunlight strikes raindrops in the air, they act as a prism and form a rainbow. My voice has its own natural pitch, rhythm, and warmth, and Phonon will use this recording to read any document aloud in my own voice.",
  },
  {
    id: "storyteller",
    label: "Expressive Audiobook & Storytelling (~12s)",
    durationHint: "10–14 sec",
    text: "Deep in the quiet library, the old clock chimed midnight as a warm breeze turned the pages of the manuscript. Every sentence carries a distinct melody—from calm, low reflections to bright, lively questions.",
  },
  {
    id: "technical",
    label: "Crisp Article & Technical Briefing (~10s)",
    durationHint: "8–12 sec",
    text: "Local neural text to speech runs entirely on your computer with zero cloud latency. Convert PDF reports, markdown notes, and source code into clear spoken audio and synchronized read-along video.",
  },
];

/**
 * All 38 voices built into Ollama's `phonon` (Gradium Phonon TTS) model, verified from `ollama show phonon`.
 */
export const DEFAULT_PHONON_VOICES: PhononVoiceInfo[] = [
  {
    id: "Zoey",
    label: "Zoey",
    category: "Conversational",
    desc: "Clear, warm everyday voice (Default)",
  },
  {
    id: "default",
    label: "Default",
    category: "Conversational",
    desc: "Standard balanced Phonon reference voice",
  },
  {
    id: "Alfie",
    label: "Alfie",
    category: "Conversational",
    desc: "Friendly, upbeat conversational voice",
  },
  {
    id: "Bryony",
    label: "Bryony",
    category: "Conversational",
    desc: "Crisp, articulate studio voice",
  },
  {
    id: "Delia",
    label: "Delia",
    category: "Conversational",
    desc: "Smooth, expressive reading voice",
  },
  {
    id: "Easton",
    label: "Easton",
    category: "Conversational",
    desc: "Calm, modern conversational voice",
  },
  {
    id: "Edwin",
    label: "Edwin",
    category: "Narrator",
    desc: "Measured, classic audiobook narrator",
  },
  {
    id: "Elodie-Rose",
    label: "Elodie-Rose",
    category: "Narrator",
    desc: "Gentle, poised storytelling voice",
  },
  {
    id: "Everly",
    label: "Everly",
    category: "Conversational",
    desc: "Bright, natural speaking voice",
  },
  {
    id: "Freya",
    label: "Freya",
    category: "Narrator",
    desc: "Rich, steady narrative voice",
  },
  {
    id: "Hadley",
    label: "Hadley",
    category: "Conversational",
    desc: "Relaxed, clear reading voice",
  },
  {
    id: "Harper",
    label: "Harper",
    category: "Conversational",
    desc: "Direct, engaging modern voice",
  },
  {
    id: "Hugh",
    label: "Hugh",
    category: "Narrator",
    desc: "Deep, composed documentary narrator",
  },
  {
    id: "Imogen",
    label: "Imogen",
    category: "Narrator",
    desc: "Polished, expressive literary voice",
  },
  {
    id: "Juniper",
    label: "Juniper",
    category: "Conversational",
    desc: "Lively, warm conversational voice",
  },
  {
    id: "Lottie",
    label: "Lottie",
    category: "Conversational",
    desc: "Light, cheerful speaking voice",
  },
  {
    id: "Maeve",
    label: "Maeve",
    category: "Narrator",
    desc: "Warm, resonant storytelling voice",
  },
  {
    id: "Micah",
    label: "Micah",
    category: "Conversational",
    desc: "Smooth, balanced everyday reader",
  },
  {
    id: "Miles",
    label: "Miles",
    category: "Conversational",
    desc: "Crisp, steady technical & article reader",
  },
  {
    id: "Pippa",
    label: "Pippa",
    category: "Conversational",
    desc: "Bright, spirited reading voice",
  },
  {
    id: "Preston",
    label: "Preston",
    category: "Narrator",
    desc: "Authoritative, clear announcer voice",
  },
  {
    id: "Russell",
    label: "Russell",
    category: "Narrator",
    desc: "Grounded, mature narrative voice",
  },
  {
    id: "Spencer",
    label: "Spencer",
    category: "Conversational",
    desc: "Natural, easygoing speaking voice",
  },
  {
    id: "Teddy",
    label: "Teddy",
    category: "Conversational",
    desc: "Warm, approachable storyteller",
  },
  {
    id: "Toby",
    label: "Toby",
    category: "Conversational",
    desc: "Energetic, clear conversational voice",
  },
  {
    id: "Trevor",
    label: "Trevor",
    category: "Narrator",
    desc: "Steady, classic broadcast reader",
  },
  {
    id: "Captain Silas Blackwater",
    label: "Captain Silas Blackwater",
    category: "Character",
    desc: "Weathered maritime captain character voice",
  },
  {
    id: "Fairy Godmother",
    label: "Fairy Godmother",
    category: "Character",
    desc: "Whimsical, magical fairytale character voice",
  },
  {
    id: "Fennick the Young Elf",
    label: "Fennick the Young Elf",
    category: "Character",
    desc: "Youthful fantasy adventurer voice",
  },
  {
    id: "Grub the Ogre",
    label: "Grub the Ogre",
    category: "Character",
    desc: "Heavy, gravelly fantasy ogre voice",
  },
  {
    id: "Master Aldric",
    label: "Master Aldric",
    category: "Character",
    desc: "Wise scholar & arcane mentor voice",
  },
  {
    id: "Morwenna of the Deep",
    label: "Morwenna of the Deep",
    category: "Character",
    desc: "Ethereal, mythic oceanic character voice",
  },
  {
    id: "Old Mortlake",
    label: "Old Mortlake",
    category: "Character",
    desc: "Aged, atmospheric tale-teller voice",
  },
  {
    id: "Sir Bramwell",
    label: "Sir Bramwell",
    category: "Character",
    desc: "Noble chivalric knight character voice",
  },
  {
    id: "The Snow Queen",
    label: "The Snow Queen",
    category: "Character",
    desc: "Regal, crystalline dramatic voice",
  },
  {
    id: "The Thing Under the Stairs",
    label: "The Thing Under the Stairs",
    category: "Character",
    desc: "Eerie, whispered gothic creature voice",
  },
  {
    id: "Vyrmathrax the Ancient",
    label: "Vyrmathrax the Ancient",
    category: "Character",
    desc: "Booming, ancient dragon character voice",
  },
  {
    id: "Azgorath",
    label: "Azgorath",
    category: "Character",
    desc: "Dark, cinematic fantasy villain voice",
  },
];

/**
 * Descriptor for a supported Phonon audio or read-along video export format.
 */
export interface PhononFormatInfo {
  id: PhononAudioFormat;
  label: string;
  ext: string;
  mime: string;
  needsFfmpeg: boolean;
  isVideo?: boolean;
  desc: string;
}

/**
 * Supported audio-only export formats for Phonon speech synthesis.
 */
export const AUDIO_FORMAT_INFO: PhononFormatInfo[] = [
  {
    id: "wav",
    label: "WAV (24 kHz PCM — Native)",
    ext: "wav",
    mime: "audio/wav",
    needsFfmpeg: false,
    isVideo: false,
    desc: "Uncompressed studio-grade 24 kHz 16-bit mono WAV directly from Phonon. Works without ffmpeg.",
  },
  {
    id: "mp3",
    label: "MP3 (Universal Audio)",
    ext: "mp3",
    mime: "audio/mpeg",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Compact MP3 audio file playable on every phone, car, and media player (uses ffmpeg).",
  },
  {
    id: "m4a",
    label: "M4A / AAC (Apple & Podcast)",
    ext: "m4a",
    mime: "audio/mp4",
    needsFfmpeg: true,
    isVideo: false,
    desc: "High-efficiency AAC audio in an M4A container for Apple devices and podcasts (uses ffmpeg).",
  },
  {
    id: "m4b",
    label: "M4B (Chaptered Audiobook + Cover Art)",
    ext: "m4b",
    mime: "audio/mp4",
    needsFfmpeg: true,
    isVideo: false,
    desc: "True Apple Books / Prologue / Audiobookshelf .M4B audiobook with embedded [CHAPTER] markers, cover art, and synced lyrics (uses ffmpeg).",
  },
  {
    id: "aac",
    label: "AAC (Raw ADTS Stream)",
    ext: "aac",
    mime: "audio/aac",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Advanced Audio Coding stream (uses ffmpeg).",
  },
  {
    id: "flac",
    label: "FLAC (Lossless Compressed)",
    ext: "flac",
    mime: "audio/flac",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Archival lossless compression, ~50% smaller than WAV with identical audio quality (uses ffmpeg).",
  },
  {
    id: "ogg",
    label: "OGG Vorbis",
    ext: "ogg",
    mime: "audio/ogg",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Open-source Ogg Vorbis audio format (uses ffmpeg).",
  },
  {
    id: "opus",
    label: "Opus (Best Speech Compression)",
    ext: "opus",
    mime: "audio/opus",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Modern low-bitrate voice codec ideal for long audiobooks and voice notes (uses ffmpeg).",
  },
  {
    id: "aiff",
    label: "AIFF (Apple Uncompressed PCM)",
    ext: "aiff",
    mime: "audio/aiff",
    needsFfmpeg: false,
    isVideo: false,
    desc: "Uncompressed PCM AIFF audio file. Works natively even without ffmpeg.",
  },
  {
    id: "wma",
    label: "WMA (Windows Media Audio)",
    ext: "wma",
    mime: "audio/x-ms-wma",
    needsFfmpeg: true,
    isVideo: false,
    desc: "Windows Media Audio format (uses ffmpeg).",
  },
];

/**
 * Supported read-along video export formats with synchronized text highlighting and subtitles.
 */
export const VIDEO_FORMAT_INFO: PhononFormatInfo[] = [
  {
    id: "mp4",
    label: "MP4 Read-Along Video (H.264 + Highlighted Text)",
    ext: "mp4",
    mime: "video/mp4",
    needsFfmpeg: true,
    isVideo: true,
    desc: "Universal 1080p MP4 Read-Along Video with synchronized word-by-word karaoke text highlighting and companion .SRT/.VTT subtitles.",
  },
  {
    id: "webm",
    label: "WebM Read-Along Video (VP9 + Highlighted Text)",
    ext: "webm",
    mime: "video/webm",
    needsFfmpeg: true,
    isVideo: true,
    desc: "Open-web VP9/Opus Read-Along Video with synchronized word-by-word text highlighting.",
  },
  {
    id: "mov",
    label: "MOV QuickTime Read-Along Video (Apple H.264)",
    ext: "mov",
    mime: "video/quicktime",
    needsFfmpeg: true,
    isVideo: true,
    desc: "Apple QuickTime MOV Read-Along Video with synchronized text highlighting for macOS, iPad, and Final Cut.",
  },
  {
    id: "mkv",
    label: "MKV Matroska Read-Along Video (H.264 + Subtitles)",
    ext: "mkv",
    mime: "video/x-matroska",
    needsFfmpeg: true,
    isVideo: true,
    desc: "Archival MKV Read-Along Video with synchronized burned-in text highlighting and companion subtitle files.",
  },
];

/**
 * Combined list of all supported Phonon audio and read-along video export formats.
 */
export const ALL_MEDIA_FORMAT_INFO: PhononFormatInfo[] = [
  ...AUDIO_FORMAT_INFO,
  ...VIDEO_FORMAT_INFO,
];

/**
 * Type guard checking whether a Phonon format identifier represents a read-along video container (`mp4`, `webm`, `mov`, or `mkv`).
 */
export function isPhononVideoFormat(
  format: string,
): format is "mp4" | "webm" | "mov" | "mkv" {
  return (
    format === "mp4" ||
    format === "webm" ||
    format === "mov" ||
    format === "mkv"
  );
}

/**
 * Supported aspect ratios for Phonon read-along videos.
 */
export const PHONON_VIDEO_ASPECTS = ["16:9", "9:16", "1:1"] as const;
/**
 * Aspect ratio identifier for Phonon read-along videos.
 */
export type PhononVideoAspect = (typeof PHONON_VIDEO_ASPECTS)[number];

/**
 * Canvas resolution and typography layout parameters for a Phonon read-along video aspect ratio.
 */
export interface PhononVideoAspectInfo {
  id: PhononVideoAspect;
  label: string;
  width: number;
  height: number;
  maxLineChars: number;
  maxWordsPerCue: number;
  fontSize: number;
  contextFontSize: number;
  headerFontSize: number;
  lineSpacingPx: number;
}

/**
 * Lookup table mapping each Phonon video aspect ratio to its resolution and subtitle layout parameters.
 */
export const VIDEO_ASPECT_INFO: Record<
  PhononVideoAspect,
  PhononVideoAspectInfo
> = {
  "16:9": {
    id: "16:9",
    label: "16:9 Widescreen (1920×1080 — YouTube / Desktop)",
    width: 1920,
    height: 1080,
    maxLineChars: 54,
    maxWordsPerCue: 9,
    fontSize: 56,
    contextFontSize: 34,
    headerFontSize: 28,
    lineSpacingPx: 118,
  },
  "9:16": {
    id: "9:16",
    label: "9:16 Vertical Short (1080×1920 — Shorts / Reels / TikTok)",
    width: 1080,
    height: 1920,
    maxLineChars: 30,
    maxWordsPerCue: 6,
    fontSize: 58,
    contextFontSize: 36,
    headerFontSize: 30,
    lineSpacingPx: 140,
  },
  "1:1": {
    id: "1:1",
    label: "1:1 Square (1080×1080 — Social Feed / Audiobook Card)",
    width: 1080,
    height: 1080,
    maxLineChars: 36,
    maxWordsPerCue: 7,
    fontSize: 50,
    contextFontSize: 32,
    headerFontSize: 26,
    lineSpacingPx: 115,
  },
};

/**
 * Supported visual color themes for Phonon read-along videos.
 */
export const PHONON_VIDEO_THEMES = [
  "midnight",
  "parchment",
  "cyber",
  "high_contrast",
] as const;
/**
 * Color theme identifier for Phonon read-along videos.
 */
export type PhononVideoTheme = (typeof PHONON_VIDEO_THEMES)[number];

/**
 * Canvas background color and ASS subtitle palette definitions for a Phonon read-along video theme.
 */
export interface PhononVideoThemeInfo {
  id: PhononVideoTheme;
  label: string;
  bgHex: string;
  assPrimary: string;
  assSecondary: string;
  assContext: string;
  assHeader: string;
  assBack: string;
  assOutline: string;
}

/**
 * Lookup table mapping each Phonon video theme to its canvas background and ASS karaoke color codes.
 */
export const VIDEO_THEME_INFO: Record<PhononVideoTheme, PhononVideoThemeInfo> =
  {
    midnight: {
      id: "midnight",
      label: "Midnight Studio (Electric Cyan Highlight)",
      bgHex: "0b1020",
      assPrimary: "&H00F8BD38", // #38BDF8 (BGR)
      assSecondary: "&H00F8FAFC", // #FCFAF8
      assContext: "&H55B8A394", // #94A3B8
      assHeader: "&H00F8BD38",
      assBack: "&H5520130C",
      assOutline: "&H00180D07",
    },
    parchment: {
      id: "parchment",
      label: "Warm Book Page (Amber Gold Highlight)",
      bgHex: "1c1611",
      assPrimary: "&H000B9EF5", // #F59E0B (BGR)
      assSecondary: "&H00C7F3FE", // #FEF3C7
      assContext: "&H558A9CA8", // #A89C8A
      assHeader: "&H0024BBFB",
      assBack: "&H550C0907",
      assOutline: "&H00090705",
    },
    cyber: {
      id: "cyber",
      label: "Cyber Neon (Neon Cyan & Violet Highlight)",
      bgHex: "070812",
      assPrimary: "&H00EED322", // #22D3EE (BGR)
      assSecondary: "&H00FFECFA", // #FAECFF
      assContext: "&H55B572A8", // #A872B5
      assHeader: "&H00F755A8", // #A855F7
      assBack: "&H55180914",
      assOutline: "&H0012050E",
    },
    high_contrast: {
      id: "high_contrast",
      label: "Accessible High Contrast (WCAG AAA Yellow)",
      bgHex: "000000",
      assPrimary: "&H0015CCFA", // #FACC15 (BGR)
      assSecondary: "&H00FFFFFF", // #FFFFFF
      assContext: "&H35D4D4D4", // #D4D4D4
      assHeader: "&H0015CCFA",
      assBack: "&H30000000",
      assOutline: "&H00000000",
    },
  };
