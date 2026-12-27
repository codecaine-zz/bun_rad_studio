/**
 * Phonon read-along word/phrase timing engine, subtitle formatters (SRT/VTT/ASS),
 * text chunking & speech-cleaning helpers, document plain-text extraction, FFmpeg encoding
 * helpers, and parallel SVG/BMP/Cairo-Pango read-along video renderer.
 *
 * Extracted from `fmPhonon.ts` with zero circular dependencies.
 */
import { dlopen, FFIType, ptr } from "bun:ffi";
import { randomBytes } from "crypto";
import { existsSync, mkdirSync, promises as fsp } from "fs";
import { availableParallelism, cpus, tmpdir } from "os";
import * as nodePath from "path";
import { runAsyncSubprocess } from "./fmAsyncSpawn";
import { absolutePath, type FmContext } from "./fmCore";
import {
  decodeBytes,
  htmlToText,
  normalizePlainTextDocument,
} from "./fmConvText";
import { readSpreadsheet } from "./fmConvSheet";
import { extensionOf, FmError, splitName } from "./fmPaths";
import {
  cleanEpubAndPandocClutter,
  extractFullEpubRich,
  inspectPackageDirectoryRich,
  inspectRichPreview,
  isNonProseKindlePreview,
  stripBackMatterPromoAndDuplicateChapters,
  type DocBlock,
  type RichPreview,
} from "./fmPreview";
import type { PhononAudioFormat } from "./fmSettings";
import { resolveTool } from "./fmToolDetect";
import { findExecutable, searchDirs } from "./fmTools";
import {
  computeFrameSpectralFlux,
  isAbbreviationOrInitialBeforePeriod,
  type DualTrackWordSpan,
} from "./fmPhononMaster";
import {
  VIDEO_ASPECT_INFO,
  VIDEO_THEME_INFO,
  type PhononVideoAspect,
  type PhononVideoAspectInfo,
  type PhononVideoTheme,
} from "./fmPhononVoices";

export function buildExecEnv(ctx: FmContext): Record<string, string> {
  const dirs = searchDirs(ctx);
  const sep = process.platform === "win32" ? ";" : ":";
  const existingPath = process.env.PATH ?? process.env.Path ?? "";
  const mergedPath = [...dirs, existingPath].filter(Boolean).join(sep);
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && k.toUpperCase() !== "PATH") env[k] = v;
  }
  env.PATH = mergedPath;
  if (process.platform === "win32") {
    env.Path = mergedPath;
  }
  env.NO_COLOR = "1";
  env.TERM = "dumb";
  env.OLLAMA_NUM_PARALLEL = process.env.OLLAMA_NUM_PARALLEL || "4";
  env.OLLAMA_MAX_QUEUE = process.env.OLLAMA_MAX_QUEUE || "512";
  return env;
}

/**
 * Millisecond-level timing and character offsets for a single spoken word in a read-along timeline.
 */
export interface PhononWordTiming {
  word: string;
  wordIndex: number;
  chunkIndex: number;
  cueIndex: number;
  charStart: number;
  charEnd: number;
  startMs: number;
  endMs: number;
  durationMs: number;
}

/**
 * Phrase-level subtitle cue grouping consecutive spoken words for teleprompter and subtitle display.
 */
export interface PhononReadAlongCue {
  index: number;
  chunkIndex: number;
  paragraphIndex: number;
  text: string;
  startMs: number;
  endMs: number;
  words: PhononWordTiming[];
}

/**
 * Synthesized text chunk annotated with start/end timestamps and optional PCM waveform or word timing data.
 */
export interface PhononTimedChunk {
  index: number;
  paragraphIndex: number;
  text: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  /** Optional 16-bit signed little-endian mono PCM audio samples for exact waveform-aligned word timings. */
  pcmData?: Buffer;
  /** Sample rate of `pcmData` (default 24000). */
  sampleRate?: number;
  /** Playback/export speed multiplier applied to this chunk (default 1). */
  speed?: number;
  /** Pre-computed waveform-aligned word timings for this chunk (allows releasing `pcmData` immediately during large exports). */
  words?: PhononWordTiming[];
}

/**
 * Complete read-along synchronization timeline containing timed chunks, subtitle cues, and individual word timings.
 */
export interface PhononReadAlongTimeline {
  totalDurationMs: number;
  chunks: PhononTimedChunk[];
  cues: PhononReadAlongCue[];
  words: PhononWordTiming[];
}

const SPELLED_OUT_ACRONYMS = new Set([
  "ai",
  "ui",
  "ux",
  "os",
  "io",
  "ip",
  "id",
  "tv",
  "pc",
  "uk",
  "eu",
  "un",
  "us",
  "usa",
  "api",
  "url",
  "uri",
  "gui",
  "sdk",
  "ide",
  "dom",
  "css",
  "xml",
  "csv",
  "srt",
  "vtt",
  "ass",
  "wav",
  "aac",
  "ogg",
  "m4a",
  "mp3",
  "mp4",
  "mkv",
  "mov",
  "avi",
  "png",
  "svg",
  "bmp",
  "gif",
  "jpg",
  "pdf",
  "doc",
  "rtf",
  "zip",
  "tar",
  "ssh",
  "ssl",
  "tls",
  "tcp",
  "udp",
  "dns",
  "ftp",
  "vpn",
  "cpu",
  "gpu",
  "npu",
  "tpu",
  "llm",
  "tts",
  "stt",
  "ocr",
  "asr",
  "nlp",
  "rag",
  "mcp",
  "cli",
  "eof",
  "ios",
  "usb",
  "ssd",
  "hdd",
  "led",
  "lcd",
  "fps",
  "bpm",
  "rpm",
  "mph",
  "ceo",
  "cfo",
  "cto",
  "vip",
  "faq",
  "diy",
  "eta",
  "tba",
  "tbd",
  "fyi",
  "imo",
  "omg",
  "lol",
  "fbi",
  "cia",
  "nsa",
  "irs",
  "fda",
  "epa",
  "cdc",
  "nih",
  "dna",
  "rna",
  "pcr",
  "mri",
  "ecg",
  "ekg",
  "icu",
]);

const FAST_FUNCTION_WORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "of",
  "in",
  "on",
  "at",
  "by",
  "for",
  "as",
  "is",
  "be",
  "or",
  "and",
  "so",
  "if",
  "it",
  "us",
  "we",
]);

/**
 * Estimates the spoken syllable/phoneme weight and punctuation pause affinity of a word token.
 * Accurately accounts for uppercase/alphanumeric acronyms (`TTS`, `MLX`, `MP4`, `MKV`, `MP3`, `M4A`) that neural TTS
 * spells out letter-by-letter with distinct pitch inflections, spoken digits, hyphenated compounds, and fast function words.
 */
export function estimateSpokenWordWeight(rawWord: string): {
  weight: number;
  pauseAffinity: number;
  textOnlyWeight: number;
} {
  const stripped = rawWord.replace(/^['"“‘(\[]+|['"”’)\].!?,;:—–…]+$/g, "");
  let pauseAffinity = 0;
  if (/[.!?…]['"”’)\]]*$/.test(rawWord) || rawWord.endsWith("..."))
    pauseAffinity = 3.0;
  else if (/[;:—–]['"”’)\]]*$/.test(rawWord)) pauseAffinity = 2.2;
  else if (/,['"”’)\]]*$/.test(rawWord)) pauseAffinity = 1.8;

  if (!stripped) {
    return { weight: 1.0, pauseAffinity, textOnlyWeight: 1.0 + pauseAffinity };
  }

  const subParts = stripped.split(/[-/—–:]+/).filter(Boolean);
  let totalSyllables = 0;

  for (const part of subParts) {
    const symOne = (part.match(/[&@]/g) || []).length;
    const symTwo = (part.match(/[%$€£¥§]/g) || []).length;
    totalSyllables += symOne * 1.0 + symTwo * 1.8;
    const digits = (part.match(/\d/g) || []).length;
    const letters = part.replace(/[^A-Za-z\u00C0-\u024F]/g, "");
    const lower = letters.toLowerCase();
    const upperCount = (letters.match(/[A-Z]/g) || []).length;
    const vowelCount = (letters.match(/[AEIOUYaeiouy]/g) || []).length;
    const isMixedCaseAcronym =
      letters.length >= 2 && upperCount >= 2 && upperCount < letters.length;
    const isSpelledAcronym =
      digits > 0 ||
      (letters.length >= 2 && vowelCount === 0) ||
      isMixedCaseAcronym ||
      (upperCount === letters.length && SPELLED_OUT_ACRONYMS.has(lower));

    if (isSpelledAcronym) {
      totalSyllables += letters.length * 1.15 + digits * 1.35;
    } else {
      const vowelGroups = (lower.match(/[aeiouy\u00E0-\u00FC]+/g) || []).length;
      const silentE =
        lower.endsWith("e") && !lower.endsWith("le") && vowelGroups > 1 ? 1 : 0;
      const wordSyllables =
        letters.length > 0 ? Math.max(1, vowelGroups - silentE) : 0;
      totalSyllables += wordSyllables;
    }
  }

  const lowerClean = stripped.toLowerCase();
  if (FAST_FUNCTION_WORDS.has(lowerClean)) {
    const baseW = 0.64 + Math.min(0.25, pauseAffinity * 0.08);
    return {
      weight: baseW,
      pauseAffinity,
      textOnlyWeight: baseW + pauseAffinity,
    };
  }

  const charFactor = Math.pow(Math.max(1, stripped.length), 0.45) * 0.35;
  const weight = Math.max(
    0.95,
    totalSyllables * 0.95 + charFactor + Math.min(0.3, pauseAffinity * 0.08),
  );
  return {
    weight,
    pauseAffinity,
    textOnlyWeight: weight + pauseAffinity,
  };
}

/**
 * Exact fractional PCM boundary anchor for a short spoken clause (`[wordStartIdx..wordEndIdx]`)
 * emitted by clause-segmented neural TTS (`xn-ptts` or `edge-tts --write-subtitles`).
 */
export interface ClauseFractionAnchor {
  wordStartIdx: number;
  wordEndIdx: number;
  startFrac: number;
  endFrac: number;
}

const clauseAnchorsByNormalizedText = new Map<string, ClauseFractionAnchor[]>();

function normalizeTextForClauseAnchorKey(text: string): string {
  return stripNonSpeechChars(text).replace(/\s+/g, " ").trim();
}

export function registerClauseFractionAnchors(
  text: string,
  anchors: ClauseFractionAnchor[],
): void {
  const key = normalizeTextForClauseAnchorKey(text);
  if (!key || !anchors.length) return;
  if (clauseAnchorsByNormalizedText.size >= 512) {
    const oldest = clauseAnchorsByNormalizedText.keys().next().value;
    if (oldest) clauseAnchorsByNormalizedText.delete(oldest);
  }
  clauseAnchorsByNormalizedText.set(key, anchors);
}

/**
 * Computes natural phoneme/syllable-weighted, punctuation-aware, and (when `pcmOptions.pcmData` is provided)
 * pitch-invariant acoustic-waveform-aligned word timings within `[startOffsetMs, startOffsetMs + durationMs]`.
 *
 * When `pcmData` is supplied, this function:
 *   1. Trims leading pre-roll and trailing silence so Word 1 highlights at the exact speech onset (`speechStartMs`).
 *   2. Uses a pitch-invariant voiced-time curve so low-pitched or softer sentence-final words are never rushed past.
 *   3. Anchors punctuated clause breaks to real acoustic pause valleys via monotonic Dynamic Programming so the text
 *      selection waits during breath/pitch-change pauses instead of racing ahead of the voice.
 *   4. Snaps interior word boundaries to local energy minima while guaranteeing a minimum articulation span per word
 *      so short function words ("the", "in", "of", "to", "a") are never pinched or skipped.
 */
export function computeWordTimingsForText(
  text: string,
  durationMs: number,
  startOffsetMs = 0,
  chunkIndex = 0,
  pcmOptions?: {
    pcmData?: Buffer;
    sampleRate?: number;
    speed?: number;
    _skipClauseAnchors?: boolean;
  },
): PhononWordTiming[] {
  const safeDuration = Math.max(20, Math.round(durationMs));
  const cleanedInput = stripNonSpeechChars(text);
  const rawTokens: Array<{
    word: string;
    charStart: number;
    charEnd: number;
    weight: number;
    pauseAffinity: number;
    textOnlyWeight: number;
  }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let lastTokenEnd = 0;
  while ((match = regex.exec(cleanedInput)) !== null) {
    const gapBefore = cleanedInput.slice(lastTokenEnd, match.index);
    if (rawTokens.length > 0 && gapBefore.includes("\n")) {
      const prev = rawTokens[rawTokens.length - 1]!;
      prev.pauseAffinity = Math.max(prev.pauseAffinity, 2.6);
      prev.textOnlyWeight = prev.weight + prev.pauseAffinity;
    }
    lastTokenEnd = match.index + match[0].length;
    const rawMatch = match[0];
    const word = rawMatch
      .replace(
        /^[=*_#~+^|<>`\\─━═│┃┄┅┈┉┌┐└┘├┤┬┴┼╔╗╚╝╠╣╦╩╬▀▄█▌▐░▒▓]+|[=*_#~+^|<>`\\─━═│┃┄┅┈┉┌┐└┘├┤┬┴┼╔╗╚╝╠╣╦╩╬▀▄█▌▐░▒▓]+$/g,
        "",
      )
      .replace(/^-{2,}|-{2,}$/g, "");
    if (!word || !/[\p{L}\p{N}&%$€£¥@§]/u.test(word)) {
      // Non-lexical symbol token (e.g. "======", "------", "—", "...") is not a spoken word;
      // if it is a clause pause dash/ellipsis (not a single title hyphen "-"), transfer pause affinity to the previous word.
      if (
        rawTokens.length > 0 &&
        /^(?:--|[-—–….!?,;:]{2,}|[—–….!?,;:])$/.test(rawMatch)
      ) {
        const prev = rawTokens[rawTokens.length - 1]!;
        prev.pauseAffinity = Math.max(prev.pauseAffinity, 2.2);
        prev.textOnlyWeight = prev.weight + prev.pauseAffinity;
      }
      continue;
    }
    const trimLead = rawMatch.indexOf(word);
    const charStart = match.index + Math.max(0, trimLead);
    const charEnd = charStart + word.length;
    const { weight, pauseAffinity, textOnlyWeight } =
      estimateSpokenWordWeight(word);
    rawTokens.push({
      word,
      charStart,
      charEnd,
      weight,
      pauseAffinity,
      textOnlyWeight,
    });
  }

  if (rawTokens.length === 0) return [];

  const pcmData = pcmOptions?.pcmData;
  const sampleRate = Math.max(8000, pcmOptions?.sampleRate || 24000);
  const safeSpeed = Math.max(0.25, Math.min(4.0, pcmOptions?.speed || 1));
  const frameMs = 10;
  const samplesPerFrame = Math.max(
    1,
    Math.round((sampleRate * frameMs) / 1000),
  );
  const totalSamples = pcmData ? Math.floor(pcmData.length / 2) : 0;
  const numFrames =
    totalSamples > 0 ? Math.ceil(totalSamples / samplesPerFrame) : 0;

  // When ground-truth per-clause PCM anchors exist for this text chunk (from clause-segmented Bionic xn-ptts or edge-tts VTT),
  // align each short clause directly against its exact ground-truth PCM sample slice and millisecond window (zero cumulative drift).
  if (
    !pcmOptions?._skipClauseAnchors &&
    pcmData &&
    totalSamples >= rawTokens.length * 40
  ) {
    const clauseAnchors = clauseAnchorsByNormalizedText.get(
      normalizeTextForClauseAnchorKey(text),
    );
    if (
      clauseAnchors &&
      clauseAnchors.length >= 2 &&
      clauseAnchors[0]!.wordStartIdx === 0 &&
      clauseAnchors[clauseAnchors.length - 1]!.wordEndIdx ===
        rawTokens.length - 1
    ) {
      const clauseAlignedWords: PhononWordTiming[] = [];
      for (const anchor of clauseAnchors) {
        const subTokens = rawTokens.slice(
          anchor.wordStartIdx,
          anchor.wordEndIdx + 1,
        );
        if (!subTokens.length) continue;
        const subText = subTokens.map((t) => t.word).join(" ");
        const cStartMs =
          startOffsetMs + Math.round(anchor.startFrac * safeDuration);
        const cEndMs = Math.max(
          cStartMs + 20,
          startOffsetMs + Math.round(anchor.endFrac * safeDuration),
        );
        const cDurMs = Math.max(20, cEndMs - cStartMs);
        if (subTokens.length === 1) {
          const origTok = subTokens[0]!;
          const prevEnd =
            clauseAlignedWords.length > 0
              ? clauseAlignedWords[clauseAlignedWords.length - 1]!.endMs
              : startOffsetMs;
          const clampedStart = Math.max(
            prevEnd,
            Math.min(startOffsetMs + safeDuration - 1, cStartMs),
          );
          const clampedEnd = Math.max(
            clampedStart + 1,
            Math.min(startOffsetMs + safeDuration, cEndMs),
          );
          clauseAlignedWords.push({
            word: origTok.word,
            wordIndex: anchor.wordStartIdx,
            chunkIndex,
            cueIndex: 0,
            charStart: origTok.charStart,
            charEnd: origTok.charEnd,
            startMs: clampedStart,
            endMs: clampedEnd,
            durationMs: Math.max(1, clampedEnd - clampedStart),
          });
          continue;
        }
        const sStart = Math.max(
          0,
          Math.min(
            totalSamples - 1,
            Math.floor(anchor.startFrac * totalSamples),
          ),
        );
        const sEnd = Math.max(
          sStart + 1,
          Math.min(totalSamples, Math.ceil(anchor.endFrac * totalSamples)),
        );
        const subPcm = pcmData.subarray(sStart * 2, sEnd * 2);
        const subWords = computeWordTimingsForText(
          subText,
          cDurMs,
          cStartMs,
          chunkIndex,
          {
            pcmData: subPcm,
            sampleRate,
            speed: safeSpeed,
            _skipClauseAnchors: true,
          },
        );
        for (let k = 0; k < subWords.length && k < subTokens.length; k++) {
          const w = subWords[k]!;
          const origTok = subTokens[k]!;
          const prevEnd =
            clauseAlignedWords.length > 0
              ? clauseAlignedWords[clauseAlignedWords.length - 1]!.endMs
              : startOffsetMs;
          const clampedStart = Math.max(
            prevEnd,
            Math.min(startOffsetMs + safeDuration - 1, w.startMs),
          );
          const clampedEnd = Math.max(
            clampedStart + 1,
            Math.min(startOffsetMs + safeDuration, w.endMs),
          );
          clauseAlignedWords.push({
            word: origTok.word,
            wordIndex: anchor.wordStartIdx + k,
            chunkIndex,
            cueIndex: 0,
            charStart: origTok.charStart,
            charEnd: origTok.charEnd,
            startMs: clampedStart,
            endMs: clampedEnd,
            durationMs: Math.max(1, clampedEnd - clampedStart),
          });
        }
      }
      if (clauseAlignedWords.length === rawTokens.length) {
        return clauseAlignedWords;
      }
    }
  }

  // Use high-resolution PCM waveform alignment whenever we have real speech frames (>= 4 frames per word)
  if (pcmData && numFrames >= Math.max(16, rawTokens.length * 4)) {
    const rawRms = new Float32Array(numFrames);
    for (let f = 0; f < numFrames; f++) {
      let sum = 0;
      let cnt = 0;
      const base = f * samplesPerFrame;
      for (let i = 0; i < samplesPerFrame && base + i < totalSamples; i++) {
        const s = pcmData.readInt16LE((base + i) * 2) / 32768;
        sum += s * s;
        cnt++;
      }
      rawRms[f] = cnt > 0 ? Math.sqrt(sum / cnt) : 0;
    }

    const env = new Float32Array(numFrames);
    let maxEnv = 0;
    let minEnv = Infinity;
    for (let f = 0; f < numFrames; f++) {
      const prev = rawRms[Math.max(0, f - 1)]!;
      const cur = rawRms[f]!;
      const next = rawRms[Math.min(numFrames - 1, f + 1)]!;
      const v = 0.25 * prev + 0.5 * cur + 0.25 * next;
      env[f] = v;
      if (v > maxEnv) maxEnv = v;
      if (v < minEnv) minEnv = v;
    }

    // Check that the waveform has real speech envelope modulation (not a flat synthetic test tone)
    if (maxEnv >= 0.002 && minEnv < maxEnv * 0.75) {
      // 5.5% threshold ensures low-pitched / softer sentence-final pitch drops are still recognized as voiced speech
      const voiceThresh = Math.max(0.003, maxEnv * 0.055);
      let startF = 0;
      while (startF < numFrames && env[startF]! < voiceThresh) startF++;
      startF = Math.max(0, startF - 1);

      let endF = numFrames - 1;
      while (endF > startF && env[endF]! < voiceThresh) endF--;
      endF = Math.min(numFrames, endF + 2);

      if (endF - startF >= rawTokens.length * 2) {
        const frameToMs = (f: number) =>
          startOffsetMs +
          Math.round((f / Math.max(1, numFrames)) * safeDuration);

        // 1. Find acoustic pause valleys inside [startF, endF] (>= 150ms, or >= 120ms deep breath/clause closures)
        //    so 80-110ms intra-word voiceless stop closures ("t", "k", "p") are never mistaken for clause pauses.
        const valleys: Array<{ startF: number; endF: number; lenF: number }> =
          [];
        const inValleyMask = new Uint8Array(numFrames);
        let inVal = false;
        let vStart = 0;
        let vMinEnv = Infinity;
        for (let f = startF; f <= endF; f++) {
          const curEnv = f < endF ? env[f]! : voiceThresh + 1;
          const silent = f < endF ? curEnv < voiceThresh : false;
          if (silent) {
            if (!inVal) {
              inVal = true;
              vStart = f;
              vMinEnv = curEnv;
            } else if (curEnv < vMinEnv) {
              vMinEnv = curEnv;
            }
          } else if (inVal) {
            inVal = false;
            const lenF = f - vStart;
            if (lenF >= 15 || (lenF >= 12 && vMinEnv < voiceThresh * 0.55)) {
              valleys.push({ startF: vStart, endF: f, lenF });
              for (let k = vStart; k < f; k++) {
                inValleyMask[k] = 1;
              }
            }
          }
        }

        // 2. Pitch-invariant voiced-time cumulative curve:
        //    Inside active speech, vowels and voiced consonants contribute ~1.0, while brief intra-word voiceless
        //    consonants (t, k, p, s, f, th) retain a 0.22 floor so short function words ("the", "to", "in", "of")
        //    never collapse. Inter-clause pause valleys (inValleyMask) get 0.001 so silence never advances voicedCum.
        const voicedCum = new Float64Array(numFrames + 1);
        for (let f = 0; f < numFrames; f++) {
          const inSpeech = f >= startF && f < endF;
          const active = inSpeech && env[f]! >= voiceThresh;
          const step =
            !inSpeech || inValleyMask[f]
              ? 0.001
              : active
                ? 0.72 + 0.28 * Math.min(1, env[f]! / Math.max(0.001, maxEnv))
                : 0.22;
          voicedCum[f + 1] = voicedCum[f]! + step;
        }
        const totalVoiced = Math.max(
          0.001,
          voicedCum[endF]! - voicedCum[startF]!,
        );
        const totalWordWeight =
          rawTokens.reduce((s, t) => s + t.weight, 0) || 1;

        const wordCumFrac: number[] = [];
        let wCum = 0;
        for (let i = 0; i < rawTokens.length; i++) {
          wCum += rawTokens[i]!.weight;
          wordCumFrac.push(wCum / totalWordWeight);
        }

        // 3. Dynamic Programming monotonic sequence alignment between punctuated words and acoustic pause valleys
        const punctIndices = rawTokens
          .map((t, idx) => ({
            idx,
            frac: wordCumFrac[idx]!,
            affinity: t.pauseAffinity,
          }))
          .filter((p) => p.idx < rawTokens.length - 1 && p.affinity >= 1.5);

        const vFracs = valleys.map(
          (v) => (voicedCum[v.startF]! - voicedCum[startF]!) / totalVoiced,
        );
        const P = punctIndices.length;
        const V = valleys.length;

        const dp: number[][] = Array.from({ length: P }, () =>
          new Array(V).fill(-Infinity),
        );
        const parent: Array<Array<{ pi: number; vj: number } | null>> =
          Array.from({ length: P }, () => new Array(V).fill(null));
        let bestEndScore = 0;
        let bestEndPair: { pi: number; vj: number } | null = null;

        for (let i = 0; i < P; i++) {
          const p = punctIndices[i]!;
          for (let j = 0; j < V; j++) {
            const v = valleys[j]!;
            const vf = vFracs[j]!;
            const absDist = Math.abs(vf - p.frac);
            if (absDist > 0.16) continue;

            const baseReward =
              p.affinity * 0.12 +
              Math.min(0.18, v.lenF * 0.0035) -
              absDist * 1.2;

            if (
              i <= Math.min(2, P - 1) &&
              vf >= p.frac * 0.38 &&
              vf <= p.frac * 2.1 + 0.025
            ) {
              const initScore =
                baseReward - i * 0.25 - Math.abs(vf - p.frac) * 2.5;
              if (initScore > dp[i]![j]!) {
                dp[i]![j] = initScore;
                parent[i]![j] = null;
              }
            }

            for (let pi = Math.max(0, i - 4); pi < i; pi++) {
              const prevP = punctIndices[pi]!;
              const expectedDelta = p.frac - prevP.frac;
              let skipPenalty = 0;
              for (let si = pi + 1; si < i; si++) {
                skipPenalty += punctIndices[si]!.affinity >= 2.2 ? 0.28 : 0.16;
              }
              for (let vj = 0; vj < j; vj++) {
                const prevScore = dp[pi]![vj]!;
                if (prevScore === -Infinity) continue;
                if (v.startF <= valleys[vj]!.endF) continue;
                const actualDelta = vf - vFracs[vj]!;
                if (
                  actualDelta < expectedDelta * 0.35 - 0.006 ||
                  actualDelta > expectedDelta * 2.35 + 0.02
                ) {
                  continue;
                }
                const deltaDiff = Math.abs(actualDelta - expectedDelta);
                const relDiff = deltaDiff / Math.max(0.015, expectedDelta);
                const transScore =
                  prevScore +
                  baseReward -
                  deltaDiff * 2.4 -
                  relDiff * 0.14 -
                  skipPenalty;
                if (transScore > dp[i]![j]!) {
                  dp[i]![j] = transScore;
                  parent[i]![j] = { pi, vj };
                }
              }
            }

            const tailSkipped = P - 1 - i;
            if (tailSkipped <= Math.min(3, P - 1)) {
              const endScore = dp[i]![j]! - tailSkipped * 0.28;
              if (endScore > bestEndScore) {
                bestEndScore = endScore;
                bestEndPair = { pi: i, vj: j };
              }
            }
          }
        }

        const anchors: Array<{
          wordIdx: number;
          valleyStartF: number;
          valleyEndF: number;
        }> = [];
        let cur = bestEndPair;
        while (cur) {
          const p = punctIndices[cur.pi]!;
          const v = valleys[cur.vj]!;
          anchors.push({
            wordIdx: p.idx,
            valleyStartF: v.startF,
            valleyEndF: v.endF,
          });
          cur = parent[cur.pi]![cur.vj]!;
        }
        anchors.reverse();

        const segs: Array<{
          wStart: number;
          wEnd: number;
          fStart: number;
          fEnd: number;
        }> = [];
        let prevW = 0;
        let prevF = startF;
        for (const a of anchors) {
          segs.push({
            wStart: prevW,
            wEnd: a.wordIdx,
            fStart: prevF,
            fEnd: a.valleyStartF,
          });
          prevW = a.wordIdx + 1;
          prevF = a.valleyEndF;
        }
        segs.push({
          wStart: prevW,
          wEnd: rawTokens.length - 1,
          fStart: prevF,
          fEnd: endF,
        });

        const words: PhononWordTiming[] = [];
        for (const seg of segs) {
          const segTokens = rawTokens.slice(seg.wStart, seg.wEnd + 1);
          const segTokenWeights = segTokens.map((t, idx) => {
            const baseW = Math.max(0.58, t.weight);
            return idx < segTokens.length - 1 && t.pauseAffinity > 0
              ? baseW + t.pauseAffinity * 0.35
              : baseW;
          });
          const segWTotal = segTokenWeights.reduce((s, w) => s + w, 0) || 1;
          const segVoicedStart = voicedCum[seg.fStart]!;
          const segVoicedTotal = Math.max(
            0.001,
            voicedCum[seg.fEnd]! - segVoicedStart,
          );

          const segSpanF = Math.max(segTokens.length, seg.fEnd - seg.fStart);
          // Minimum frame span per word (~70ms at 1x speed when phrase duration permits) so short words are never skipped
          const minWordFrames = Math.max(
            1,
            Math.min(
              Math.floor(segSpanF / Math.max(1, segTokens.length * 1.45)),
              Math.max(4, Math.round(7 * safeSpeed)),
            ),
          );

          const boundaryFrames: number[] = [seg.fStart];
          let localCum = 0;
          for (let k = 0; k < segTokens.length - 1; k++) {
            localCum += segTokenWeights[k]!;
            const targetV =
              segVoicedStart + (localCum / segWTotal) * segVoicedTotal;
            let fB = seg.fStart;
            while (fB < seg.fEnd && voicedCum[fB]! < targetV) fB++;
            const minAllowed = boundaryFrames[k]! + minWordFrames;
            const maxAllowed =
              seg.fEnd - (segTokens.length - 1 - k) * minWordFrames;
            if (minAllowed <= maxAllowed) {
              fB = Math.max(minAllowed, Math.min(maxAllowed, fB));
            }
            boundaryFrames.push(fB);
          }
          boundaryFrames.push(seg.fEnd);

          // 4. Snap interior word boundaries to local energy minima (with spectral-flux tie-breaking on flat voiced glides)
          const specFlux = computeFrameSpectralFlux(
            pcmData,
            samplesPerFrame,
            numFrames,
          );
          const estBounds = [...boundaryFrames];
          for (let k = 1; k < boundaryFrames.length - 1; k++) {
            const estF = estBounds[k]!;
            const prevBound = boundaryFrames[k - 1]!;
            const nextBound = estBounds[k + 1]!;
            const leftSpan = Math.max(1, estF - prevBound);
            const rightSpan = Math.max(1, nextBound - estF);
            const maxLeftShift = Math.max(
              0,
              Math.min(
                7,
                leftSpan - minWordFrames,
                Math.floor(leftSpan * 0.32),
              ),
            );
            const maxRightShift = Math.max(
              0,
              Math.min(
                7,
                rightSpan - minWordFrames,
                Math.floor(rightSpan * 0.32),
              ),
            );
            const minSearch = Math.max(
              prevBound + minWordFrames,
              estF - maxLeftShift,
            );
            const maxSearch = Math.min(
              nextBound - minWordFrames,
              estF + maxRightShift,
            );
            if (minSearch <= maxSearch) {
              let winMinEnv = Infinity;
              let winMaxEnv = -Infinity;
              for (let f = minSearch; f <= maxSearch; f++) {
                const e = env[f]!;
                if (e < winMinEnv) winMinEnv = e;
                if (e > winMaxEnv) winMaxEnv = e;
              }
              // On continuous voiced vowel/liquid glides ("we were all away") where amplitude stays flat,
              // reward spectral-flux peaks (formant & ZCR transitions) so boundaries snap to phoneme shifts.
              const isFlatVoicedPlateau =
                winMaxEnv - winMinEnv < maxEnv * 0.18 &&
                winMinEnv > voiceThresh * 1.4;
              let bestF = estF;
              let bestCost = Infinity;
              for (let f = minSearch; f <= maxSearch; f++) {
                const isLocalMin =
                  env[f]! <= env[Math.max(0, f - 1)]! &&
                  env[f]! <= env[Math.min(numFrames - 1, f + 1)]!;
                const distPenalty = Math.abs(f - estF) * (maxEnv * 0.032);
                const minBonus = isLocalMin ? -maxEnv * 0.014 : 0;
                const fluxBonus = isFlatVoicedPlateau
                  ? -(specFlux[f] ?? 0) * (maxEnv * 0.045)
                  : 0;
                const cost = env[f]! + distPenalty + minBonus + fluxBonus;
                if (cost < bestCost) {
                  bestCost = cost;
                  bestF = f;
                }
              }
              boundaryFrames[k] = bestF;
            }
          }

          for (let k = 0; k < segTokens.length; k++) {
            const tok = segTokens[k]!;
            const globalIdx = seg.wStart + k;
            const fS = boundaryFrames[k]!;
            let fEndVoiced = Math.max(fS + 1, boundaryFrames[k + 1]!);

            // Only trim trailing silence at the very end of the segment if there is a long trailing pause (>= 140ms)
            if (
              k === segTokens.length - 1 &&
              fEndVoiced - fS > minWordFrames + 4
            ) {
              while (
                fEndVoiced > fS + minWordFrames &&
                env[fEndVoiced - 1]! < voiceThresh * 0.7
              ) {
                fEndVoiced--;
              }
            }

            const prevEnd =
              words.length > 0 ? words[words.length - 1]!.endMs : startOffsetMs;
            const rawStartMs = frameToMs(fS);
            const rawEndMs = frameToMs(fEndVoiced);
            const startMs = Math.max(
              prevEnd,
              Math.min(startOffsetMs + safeDuration - 1, rawStartMs),
            );
            const minDurMs = Math.max(
              20,
              Math.min(
                Math.floor(safeDuration / Math.max(1, rawTokens.length * 1.35)),
                Math.round(90 / safeSpeed),
              ),
            );
            const endMs = Math.max(
              startMs + 1,
              Math.min(
                startOffsetMs + safeDuration,
                Math.max(startMs + minDurMs, rawEndMs),
              ),
            );

            words.push({
              word: tok.word,
              wordIndex: globalIdx,
              chunkIndex,
              cueIndex: 0,
              charStart: tok.charStart,
              charEnd: tok.charEnd,
              startMs,
              endMs,
              durationMs: Math.max(1, endMs - startMs),
            });
          }
        }
        return words;
      }
    }
  }

  // Analytical fallback when raw PCM samples are not provided (or for synthetic short test buffers)
  const totalWeight =
    rawTokens.reduce((sum, t) => sum + t.textOnlyWeight, 0) || 1;
  const words: PhononWordTiming[] = [];
  let cumWeight = 0;

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i]!;
    const startMs =
      i === 0
        ? startOffsetMs
        : Math.max(
            words[i - 1]!.endMs,
            startOffsetMs +
              Math.round((cumWeight / totalWeight) * safeDuration),
          );
    cumWeight += tok.textOnlyWeight;
    const endMs =
      i === rawTokens.length - 1
        ? Math.max(startMs + 1, startOffsetMs + safeDuration)
        : Math.max(
            startMs + 1,
            startOffsetMs +
              Math.round((cumWeight / totalWeight) * safeDuration),
          );
    words.push({
      word: tok.word,
      wordIndex: i,
      chunkIndex,
      cueIndex: 0,
      charStart: tok.charStart,
      charEnd: tok.charEnd,
      startMs,
      endMs,
      durationMs: Math.max(1, endMs - startMs),
    });
  }
  return words;
}

/**
 * Builds a complete synchronized Read-Along Timeline across all synthesized chunks, grouping words into readable
 * caption lines (`cues`) while preserving exact millisecond start/end times for every word.
 */
export function computeReadAlongTimeline(
  timedChunks: PhononTimedChunk[],
  options: {
    aspectRatio?: PhononVideoAspect;
    maxLineChars?: number;
    maxWordsPerCue?: number;
  } = {},
): PhononReadAlongTimeline {
  const aspect =
    VIDEO_ASPECT_INFO[options.aspectRatio ?? "16:9"] ??
    VIDEO_ASPECT_INFO["16:9"];
  const maxLineChars = options.maxLineChars ?? aspect.maxLineChars;
  const maxWordsPerCue = options.maxWordsPerCue ?? aspect.maxWordsPerCue;

  const allWords: PhononWordTiming[] = [];
  const allCues: PhononReadAlongCue[] = [];
  let globalWordIdx = 0;

  for (const chunk of timedChunks) {
    const chunkWords = chunk.words
      ? chunk.words.map((w) => ({ ...w }))
      : computeWordTimingsForText(
          chunk.text,
          Math.max(20, chunk.endMs - chunk.startMs),
          chunk.startMs,
          chunk.index,
          chunk.pcmData
            ? {
                pcmData: chunk.pcmData,
                sampleRate: chunk.sampleRate,
                speed: chunk.speed,
              }
            : undefined,
        );
    if (!chunkWords.length) continue;

    let currentCueWords: PhononWordTiming[] = [];
    let currentCueChars = 0;

    const flushCue = () => {
      if (!currentCueWords.length) return;
      const cueIdx = allCues.length;
      for (const w of currentCueWords) {
        w.cueIndex = cueIdx;
      }
      allCues.push({
        index: cueIdx,
        chunkIndex: chunk.index,
        paragraphIndex: chunk.paragraphIndex,
        text: currentCueWords.map((w) => w.word).join(" "),
        startMs: currentCueWords[0]!.startMs,
        endMs: currentCueWords[currentCueWords.length - 1]!.endMs,
        words: currentCueWords,
      });
      currentCueWords = [];
      currentCueChars = 0;
    };

    const cleanedChunkText = stripNonSpeechChars(chunk.text);
    const endsWithSentenceStop = (wordStr: string) => {
      if (/(?:\.{3}|…)[ "'”’)\]]*$/.test(wordStr)) return false;
      return /[.!?]["'”’)\]]*$/.test(wordStr);
    };

    for (let k = 0; k < chunkWords.length; k++) {
      const w = chunkWords[k]!;
      w.wordIndex = globalWordIdx++;
      allWords.push(w);

      const prevInCue = currentCueWords[currentCueWords.length - 1];
      if (prevInCue) {
        const gapText =
          prevInCue.charEnd <= w.charStart
            ? cleanedChunkText.slice(prevInCue.charEnd, w.charStart)
            : "";
        const hasNewline = gapText.includes("\n");
        const pauseGap = w.startMs - prevInCue.endMs;
        // Check if w (or w + next word) is a 1-2 word sentence-ending resolution after an ellipsis/colon (e.g. "The world was... dead.", "No matter... the cost.")
        const nextWord = chunkWords[k + 1];
        const isOneWordTail =
          endsWithSentenceStop(w.word) &&
          currentCueWords.length + 1 <= maxWordsPerCue &&
          currentCueChars + 1 + w.word.length <= maxLineChars;
        const isTwoWordTail =
          !isOneWordTail &&
          nextWord !== undefined &&
          endsWithSentenceStop(nextWord.word) &&
          currentCueWords.length + 2 <= maxWordsPerCue &&
          currentCueChars + 2 + w.word.length + nextWord.word.length <=
            maxLineChars;
        const nextIsShortTail = isOneWordTail || isTwoWordTail;

        if (
          hasNewline ||
          (pauseGap >= 280 && currentCueWords.length >= 2 && !nextIsShortTail)
        ) {
          flushCue();
        } else if (
          pauseGap >= 240 &&
          currentCueWords.length === 1 &&
          endsWithSentenceStop(prevInCue.word)
        ) {
          flushCue();
        }
      }

      const nextLen =
        currentCueChars === 0
          ? w.word.length
          : currentCueChars + 1 + w.word.length;
      if (
        currentCueWords.length >= maxWordsPerCue ||
        (currentCueWords.length > 0 && nextLen > maxLineChars)
      ) {
        flushCue();
      }
      currentCueWords.push(w);
      currentCueChars =
        currentCueChars === 0
          ? w.word.length
          : currentCueChars + 1 + w.word.length;

      // Break naturally at sentence boundaries (. ! ?, excluding ellipses ...) once the sentence concludes
      if (
        endsWithSentenceStop(w.word) &&
        (currentCueWords.length >= 2 ||
          currentCueChars >= 10 ||
          (chunkWords[k + 1] !== undefined &&
            chunkWords[k + 1]!.startMs - w.endMs >= 220))
      ) {
        flushCue();
      }
    }
    flushCue();
  }

  const totalDurationMs =
    timedChunks.length > 0
      ? Math.max(
          ...timedChunks.map((c) => c.endMs),
          allWords[allWords.length - 1]?.endMs ?? 0,
        )
      : 0;

  return {
    totalDurationMs,
    chunks: timedChunks,
    cues: allCues,
    words: allWords,
  };
}

function formatSrtTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hrs = Math.floor(clamped / 3_600_000);
  const mins = Math.floor((clamped % 3_600_000) / 60_000);
  const secs = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function formatVttTime(ms: number): string {
  return formatSrtTime(ms).replace(",", ".");
}

function formatAssTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hrs = Math.floor(clamped / 3_600_000);
  const mins = Math.floor((clamped % 3_600_000) / 60_000);
  const secs = Math.floor((clamped % 60_000) / 1000);
  const cs = Math.floor((clamped % 1000) / 10);
  return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

/**
 * Formats a `PhononReadAlongTimeline` as a standard SubRip (`.srt`) subtitle file.
 */
export function formatSrtSubtitles(timeline: PhononReadAlongTimeline): string {
  if (!timeline.cues.length) return "";
  return timeline.cues
    .map((cue, idx) => {
      const startMs = Math.max(0, Math.round(cue.startMs));
      const endMs = Math.max(
        startMs + 20,
        Math.min(startMs + 60_000, Math.round(cue.endMs)),
      );
      return `${idx + 1}\n${formatSrtTime(startMs)} --> ${formatSrtTime(endMs)}\n${cue.text}\n`;
    })
    .join("\n");
}

/**
 * Formats a `PhononReadAlongTimeline` as a WebVTT (`.vtt`) subtitle file with word-level timestamps so HTML5 video
 * players and follow-along readers can track every word.
 */
export function formatVttSubtitles(timeline: PhononReadAlongTimeline): string {
  const lines = ["WEBVTT", ""];
  for (const cue of timeline.cues) {
    lines.push(`${cue.index + 1}`);
    lines.push(
      `${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)} line:50% position:50% align:center`,
    );
    lines.push(cue.text);
    lines.push("");
  }
  return lines.join("\n");
}

function escapeAssText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/\r?\n/g, "\\N");
}

/**
 * Formats a `PhononReadAlongTimeline` as an Advanced SubStation Alpha (`.ass`) karaoke script with smooth `{\kf<cs>}`
 * word-by-word highlighting, `{\k<gapCs>}` inter-word pause holds, previous/next line teleprompter context, voice/title header, and progress indicator.
 */
export function formatAssKaraokeSubtitles(
  timeline: PhononReadAlongTimeline,
  options: {
    voice?: string;
    title?: string;
    aspectRatio?: PhononVideoAspect;
    videoTheme?: PhononVideoTheme;
  } = {},
): string {
  const aspect =
    VIDEO_ASPECT_INFO[options.aspectRatio ?? "16:9"] ??
    VIDEO_ASPECT_INFO["16:9"];
  const theme =
    VIDEO_THEME_INFO[options.videoTheme ?? "midnight"] ??
    VIDEO_THEME_INFO.midnight;
  const voiceLabel = escapeAssText((options.voice || "Zoey").trim());
  const titleLabel = escapeAssText(
    (options.title || "Ollama Phonon Read-Along").trim().slice(0, 72),
  );
  const cx = Math.round(aspect.width / 2);
  const cy = Math.round(aspect.height * 0.5);
  const prevY = cy - aspect.lineSpacingPx;
  const nextY = cy + aspect.lineSpacingPx;
  const progressY = aspect.height - Math.round(aspect.height * 0.08);
  const totalSec = Math.max(1, Math.round(timeline.totalDurationMs / 1000));

  const endAss = formatAssTime(Math.max(1000, timeline.totalDurationMs + 250));

  const lines: string[] = [
    "[Script Info]",
    `; Generated by Codecaine File Manager — Ollama Phonon Read-Along Video Studio`,
    `Title: ${titleLabel}`,
    "ScriptType: v4.00+",
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    `PlayResX: ${aspect.width}`,
    `PlayResY: ${aspect.height}`,
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Header,Arial,${aspect.headerFontSize},${theme.assHeader},${theme.assHeader},${theme.assOutline},${theme.assBack},-1,0,0,0,100,100,0.5,0,3,10,0,8,60,60,48,1`,
    `Style: ActiveKaraoke,Arial,${aspect.fontSize},${theme.assPrimary},${theme.assSecondary},${theme.assOutline},${theme.assBack},-1,0,0,0,100,100,0,0,3,16,0,5,90,90,40,1`,
    `Style: ContextLine,Arial,${aspect.contextFontSize},${theme.assContext},${theme.assContext},${theme.assOutline},&HFF000000,0,0,0,0,100,100,0,0,1,2,0,5,110,110,40,1`,
    `Style: ProgressHud,Arial,${Math.max(22, aspect.headerFontSize - 2)},${theme.assSecondary},${theme.assSecondary},${theme.assOutline},${theme.assBack},0,0,0,0,100,100,0.5,0,3,8,0,2,60,60,36,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    `Dialogue: 0,0:00:00.00,${endAss},Header,,0,0,0,,${titleLabel}  •  Voice: ${voiceLabel}  •  Follow Along`,
  ];

  const totalCues = timeline.cues.length;
  for (let i = 0; i < totalCues; i++) {
    const cue = timeline.cues[i]!;
    const nextCue = i + 1 < totalCues ? timeline.cues[i + 1] : undefined;
    const displayEndMs =
      nextCue &&
      nextCue.startMs > cue.endMs &&
      nextCue.startMs - cue.endMs <= 600
        ? nextCue.startMs
        : cue.endMs;
    const startStr = formatAssTime(cue.startMs);
    const endStr = formatAssTime(displayEndMs);

    // 1. Previous line context (above active line)
    if (i > 0) {
      const prevText = escapeAssText(timeline.cues[i - 1]!.text);
      lines.push(
        `Dialogue: 1,${startStr},${endStr},ContextLine,,0,0,0,,{\\pos(${cx},${prevY})}${prevText}`,
      );
    }

    // 2. Active Karaoke Read-Along Line (center stage, word-by-word highlight via \kf + \k pause hold)
    const karaokeParts: string[] = [];
    let cursorCs = Math.floor(Math.max(0, cue.startMs) / 10);
    for (const w of cue.words) {
      const wordStartCs = Math.max(cursorCs, Math.round(w.startMs / 10));
      const wordEndCs = Math.max(wordStartCs + 2, Math.round(w.endMs / 10));
      const gapCs = Math.max(0, wordStartCs - cursorCs);
      const wordCs = Math.max(2, wordEndCs - wordStartCs);
      const prefix = gapCs > 0 ? `{\\k${gapCs}}` : "";
      karaokeParts.push(`${prefix}{\\kf${wordCs}}${escapeAssText(w.word)}`);
      cursorCs = wordEndCs;
    }
    lines.push(
      `Dialogue: 2,${startStr},${endStr},ActiveKaraoke,,0,0,0,,{\\pos(${cx},${cy})}${karaokeParts.join(" ")}`,
    );

    // 3. Next line preview (below active line)
    if (i + 1 < totalCues) {
      const nextText = escapeAssText(timeline.cues[i + 1]!.text);
      lines.push(
        `Dialogue: 1,${startStr},${endStr},ContextLine,,0,0,0,,{\\pos(${cx},${nextY})}${nextText}`,
      );
    }

    // 4. Bottom progress indicator
    const pct = Math.min(
      100,
      Math.round(((i + 1) / Math.max(1, totalCues)) * 100),
    );
    const filledBars = Math.round((pct / 100) * 16);
    const bar = `${"█".repeat(filledBars)}${"░".repeat(Math.max(0, 16 - filledBars))}`;
    const curSec = Math.round(cue.endMs / 1000);
    lines.push(
      `Dialogue: 1,${startStr},${endStr},ProgressHud,,0,0,0,,{\\pos(${cx},${progressY})}${bar}  ${pct}%   •   Line ${i + 1} of ${totalCues}   •   ${curSec}s / ${totalSec}s`,
    );
  }

  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------------------------------------------
// Smart Large-Text Chunker (Optimized for Phonon's 8,192-Token Context Window)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Phonon's `gradium_phonon_tts` architecture has an 8,192-token context window shared between input text tokens
 * and output audio codec frames (~12.5–25 codec frames per second of speech).
 * Keeping chunks around 450–600 characters for live streaming playback (and <= 1,100 characters for batch export)
 * guarantees that Phonon never hits its context limit, avoids voice drift, and keeps per-chunk latency low.
 */
export const PHONON_DEFAULT_CHUNK_CHARS = 520;
/**
 * Default target character limit per text chunk during batch audio and video exports.
 * Kept aligned with PHONON_DEFAULT_CHUNK_CHARS (520 chars, ~15-20s of audio) so batch exports
 * hard-lock PCM chunk boundaries every ~18s (zero cumulative drift) and share 100% of cached WAV chunks with Live Read-Out-Loud.
 */
export const PHONON_BATCH_CHUNK_CHARS = 520;
/**
 * Hard upper bound on characters per text chunk to prevent exceeding Phonon's 8,192-token context window.
 */
export const PHONON_HARD_MAX_CHUNK_CHARS = 1200;

/**
 * Segment of normalized plain text prepared for a single Phonon synthesis call.
 */
export interface PhononTextChunk {
  index: number;
  paragraphIndex: number;
  text: string;
  charCount: number;
  wordCount: number;
  /** Optional per-chunk voice override (from `[voice: ...]` or `--multi-voice` dialogue cast). */
  voiceOverride?: string;
  /** Optional character/host display label for subtitles or podcast turns. */
  speakerLabel?: string;
  /** Optional per-chunk tempo multiplier (from `[speed: ...]` or emotion profile). */
  speedMultiplier?: number;
  /** Optional per-chunk pitch delta in semitones (from `[pitch: ...]` or emotion profile). */
  pitchDelta?: number;
  /** Optional explicit silence before this chunk in ms (`[pause: ...]`). */
  pauseBeforeMs?: number;
  /** Optional explicit silence after this chunk in ms (`[pause: ...]`). */
  pauseAfterMs?: number;
  /** Optional original visual text when Dual-Track Pronunciation Lexicon respelled words for TTS. */
  displayText?: string;
  /** Optional word-index span mappings from Dual-Track Pronunciation Lexicon. */
  lexiconSpans?: DualTrackWordSpan[];
  /** Optional stereo pan (`-1.0..+1.0`) for 2-host podcast mode. */
  stereoPan?: number;
  /** Optional audiobook chapter number (`1..N`) for automatic `.m4b` chapter marker assembly. */
  chapterNumber?: number;
  /** Optional audiobook chapter title for automatic `.m4b` chapter marker assembly. */
  chapterTitle?: string;
}

/**
 * Configuration options for splitting long documents into Phonon synthesis chunks.
 */
export interface SplitTextOptions {
  /** Maximum characters per chunk (clamped to 120..1200, default 520). */
  maxChars?: number;
  /** Whether to merge very short consecutive paragraphs into one chunk up to `maxChars * 0.65`. */
  mergeShortParagraphs?: boolean;
}

export function countWords(s: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    const isSpace = code <= 32 || code === 160;
    if (!isSpace && !inWord) {
      inWord = true;
      count++;
    } else if (isSpace) {
      inWord = false;
    }
  }
  return count;
}

/**
 * Splits a single long string into pieces no longer than `maxChars`, preferring:
 *   1. Sentence endings (`.`, `!`, `?`, `…`, `;` followed by space/quote)
 *   2. Clause breaks (`,`, `:`, `—`, `–`, `-` followed by space)
 *   3. Word boundaries (spaces)
 *   4. Hard character slice (for unbroken tokens like long base64/URLs)
 * Runs in O(N) linear time with no backtracking regexes, so it safely handles multi-megabyte strings.
 */
function splitLongParagraph(para: string, maxChars: number): string[] {
  const trimmed = para.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const results: string[] = [];
  let pos = 0;
  const len = trimmed.length;

  while (pos < len) {
    while (pos < len && trimmed.charCodeAt(pos) <= 32) pos++;
    if (pos >= len) break;

    if (len - pos <= maxChars) {
      const tail = trimmed.slice(pos).trim();
      if (tail) results.push(tail);
      break;
    }

    const windowEnd = pos + maxChars;
    const minCut = pos + Math.max(40, Math.floor(maxChars * 0.35));

    // 1. Look backwards from windowEnd for a sentence-ending punctuation followed by whitespace
    let cut = -1;
    for (let i = windowEnd; i >= minCut; i--) {
      const ch = trimmed[i - 1];
      const next = trimmed[i] ?? " ";
      if (
        (ch === "." ||
          ch === "!" ||
          ch === "?" ||
          ch === "…" ||
          ch === ";" ||
          ch === "\n") &&
        /\s/.test(next)
      ) {
        if (ch === "." && isAbbreviationOrInitialBeforePeriod(trimmed, i - 1)) {
          continue;
        }
        cut = i;
        break;
      }
      if ((ch === '"' || ch === "'" || ch === ")" || ch === "]") && i >= 2) {
        const prev = trimmed[i - 2];
        if (
          (prev === "." || prev === "!" || prev === "?" || prev === "…") &&
          /\s/.test(next)
        ) {
          cut = i;
          break;
        }
      }
    }

    // 2. Look backwards for a clause break (, : — – -) followed by whitespace
    if (cut === -1) {
      for (let i = windowEnd; i >= minCut; i--) {
        const ch = trimmed[i - 1];
        const next = trimmed[i] ?? " ";
        if (
          (ch === "," ||
            ch === ":" ||
            ch === "—" ||
            ch === "–" ||
            ch === "-") &&
          /\s/.test(next)
        ) {
          cut = i;
          break;
        }
      }
    }

    // 3. Look backwards for any whitespace (word boundary)
    if (cut === -1) {
      for (let i = windowEnd; i > pos; i--) {
        if (trimmed.charCodeAt(i) <= 32) {
          cut = i;
          break;
        }
      }
    }

    // 4. Hard cut if a single token has no spaces at all
    if (cut === -1 || cut <= pos) {
      cut = windowEnd;
    }

    const piece = trimmed.slice(pos, cut).trim();
    if (piece) results.push(piece);
    pos = cut;
  }

  return results;
}

/**
 * Strips non-language decorative, separator, ASCII-art, and box-drawing characters
 * (such as `======`, `------`, `******`, `______`, `~~~~~~`, `######`, `+------+`, `──────`, `══════`)
 * that are not part of spoken human language so TTS models never attempt to pronounce them
 * and Read-Along subtitles never display them as words.
 */
export function stripNonSpeechChars(input: string): string {
  if (!input) return "";
  let s = cleanEpubAndPandocClutter(input)
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200D\u00AD]/g, "");

  // 1. Remove full lines consisting only of divider, rule, border, or box-drawing characters
  s = s.replace(
    /^[ \t]*(?:[=\-*_#~+^|<>/\\•·▪▫▬─━│┃┄┅┆┇┈┉┊┋┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬╭╮╯╰╱╲╳▀▄█▌▐░▒▓][ \t]*){2,}$/gm,
    "",
  );

  // 2. Strip Unicode box-drawing and block-element characters anywhere in lines
  s = s.replace(/[\u2500-\u259F▪▫▬]+/g, " ");
  s = s.replace(/[\u2012-\u2015\u2E3A\u2E3B]{2,}/g, " — ");

  // 3. Strip repeated non-language separator/decorator runs (e.g. "======", "------", "--", "******", "______", "~~~~~~", "######", "+---+", "<---", "--->")
  s = s.replace(/[=*_#~+^|<>`\\]{2,}/g, " ");
  s = s.replace(/[-]{2,}>?|<[-]{2,}|[=]{2,}>|<[=]{2,}/g, " ");
  s = s.replace(/(?:[=\-*_#~+^|][ \t]*){3,}/g, " ");
  s = s.replace(/(?<!:)\/{2,}/g, " ");
  // Strip 4+ leader dots (e.g. "Chapter 1 ............ 12") while keeping 3-dot ellipses ("...")
  s = s.replace(/\.{4,}/g, " ");
  s = s.replace(/[•·]{2,}/g, " ");

  // 4. Strip standalone non-speech symbol tokens surrounded by whitespace or line boundaries
  s = s.replace(/(?:^|(?<=\s))[=#*_~|^+\\<>`•]+(?=\s|$)/gm, " ");

  return s;
}

/**
 * Splits arbitrarily large text into Phonon-safe chunks with paragraph tracking and word/character counts.
 */
export function splitTextForPhonon(
  rawText: string,
  options: SplitTextOptions = {},
): PhononTextChunk[] {
  const maxChars = Math.min(
    PHONON_HARD_MAX_CHUNK_CHARS,
    Math.max(120, Math.round(options.maxChars ?? PHONON_DEFAULT_CHUNK_CHARS)),
  );
  const mergeShort = options.mergeShortParagraphs ?? false;
  const normalized = stripNonSpeechChars(rawText);
  if (!normalized.trim()) return [];

  const rawParagraphs = normalized.split(/\n{2,}/);
  const chunks: PhononTextChunk[] = [];
  let paragraphIndex = 0;

  let pendingText = "";
  let pendingParaIdx = 0;

  const flushPending = () => {
    if (!pendingText) return;
    chunks.push({
      index: chunks.length,
      paragraphIndex: pendingParaIdx,
      text: pendingText,
      charCount: pendingText.length,
      wordCount: countWords(pendingText),
    });
    pendingText = "";
  };

  for (const rawPara of rawParagraphs) {
    const cleanPara = rawPara.replace(/[ \t]+/g, " ").trim();
    if (!cleanPara || !/[\p{L}\p{N}&%$€£¥@§]/u.test(cleanPara)) continue;

    const pieces = splitLongParagraph(cleanPara, maxChars);
    for (const piece of pieces) {
      if (!/[\p{L}\p{N}&%$€£¥@§]/u.test(piece)) continue;
      // Do not merge unpunctuated heading/title lines (e.g. "BOOK ONE: WINTER'S RISING", "Chapter One - \"The Wasteland\"")
      // into the next paragraph, so TTS gives headings their own clean boundary pause instead of running them into body text.
      const isHeadingPiece =
        countWords(piece) <= 12 && !/[.?!…]["'”’)\]]*$/.test(piece);
      const isPendingHeading =
        pendingText.length > 0 &&
        countWords(pendingText) <= 12 &&
        !/[.?!…]["'”’)\]]*$/.test(pendingText);
      if (
        mergeShort &&
        pendingText &&
        !isHeadingPiece &&
        !isPendingHeading &&
        pendingText.length + 1 + piece.length <= Math.floor(maxChars * 0.75)
      ) {
        pendingText = `${pendingText}\n${piece}`;
      } else {
        flushPending();
        if (
          mergeShort &&
          !isHeadingPiece &&
          piece.length < Math.floor(maxChars * 0.4)
        ) {
          pendingText = piece;
          pendingParaIdx = paragraphIndex;
        } else {
          chunks.push({
            index: chunks.length,
            paragraphIndex,
            text: piece,
            charCount: piece.length,
            wordCount: countWords(piece),
          });
        }
      }
    }
    paragraphIndex++;
  }
  flushPending();
  return chunks;
}

// ---------------------------------------------------------------------------------------------------------------
// Speech Text Normalization & Markup/Format Cleanup
// ---------------------------------------------------------------------------------------------------------------

/**
 * Options controlling how markup, code blocks, URLs, and timestamps are stripped before speech synthesis.
 */
export interface CleanTextOptions {
  /** Strip Markdown formatting (# headings, **bold**, links, tables, etc.). Default true. */
  stripMarkdown?: boolean;
  /** Strip HTML/XML tags and decode entities. Default true. */
  stripHtml?: boolean;
  /** Omit fenced code blocks (``` ... ```) so Phonon doesn't read raw code syntax aloud. Default false. */
  stripCodeBlocks?: boolean;
  /** Simplify or strip raw HTTP/HTTPS URLs so Phonon doesn't spell out query strings. Default true. */
  simplifyUrls?: boolean;
  /** Strip SRT/VTT/LRC subtitle timestamps. Default true. */
  stripTimestamps?: boolean;
  /** Unwrap single line breaks inside paragraphs into flowing sentences. Default false. */
  unwrapLines?: boolean;
  /** Optional book or document title used to detect sequel sneak-peek / promo back-matter chapters. */
  bookTitle?: string;
}

/**
 * Cleans and normalizes text from Markdown, HTML, subtitles, logs, or documents so it reads naturally aloud.
 */
export function cleanTextForSpeech(
  input: string,
  opts: CleanTextOptions = {},
): string {
  const stripMarkdown = opts.stripMarkdown ?? true;
  const stripHtml = opts.stripHtml ?? true;
  const stripCodeBlocks = opts.stripCodeBlocks ?? false;
  const simplifyUrls = opts.simplifyUrls ?? true;
  const stripTimestamps = opts.stripTimestamps ?? true;
  const unwrapLines = opts.unwrapLines ?? false;

  let s = stripBackMatterPromoAndDuplicateChapters(
    input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"),
    opts.bookTitle,
  );

  // 1. Handle fenced code blocks first
  if (stripCodeBlocks) {
    s = s.replace(
      /^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1\s*$/gm,
      "\n[Code block omitted]\n",
    );
  } else if (stripMarkdown) {
    s = s.replace(
      /^ {0,3}(?:`{3,}|~{3,})[^\n]*\n([\s\S]*?)^ {0,3}(?:`{3,}|~{3,})\s*$/gm,
      "\n$1\n",
    );
  }

  // 2. Strip subtitle timestamps (SRT / VTT / LRC)
  if (stripTimestamps) {
    s = s.replace(/^WEBVTT[^\n]*\n+/i, "");
    s = s.replace(
      /^\d+\s*\n\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}[^\n]*\n/gm,
      "",
    );
    s = s.replace(
      /^\d{1,2}:\d{2}(?::\d{2})?[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}(?::\d{2})?[,.]\d{1,3}[^\n]*\n/gm,
      "",
    );
    s = s.replace(/^\[(\d{1,2}:\d{2}(?:\.\d{1,3})?)\]\s*/gm, "");
  }

  // 3. Strip HTML comments, script/style tags, and inline HTML tags if requested
  if (stripHtml) {
    s = s.replace(/<!--[\s\S]*?-->/g, "");
    s = s.replace(
      /<(script|style|head|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi,
      "",
    );
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(
      /<\/(p|div|h[1-6]|tr|li|blockquote|section|article)\s*>/gi,
      "\n\n",
    );
    s = s.replace(/<[^>]{1,200}>/g, " ");
    s = s
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&mdash;/gi, " — ")
      .replace(/&ndash;/gi, " – ")
      .replace(/&hellip;/gi, "…")
      .replace(/&#(\d{1,7});/g, (m, d) => {
        const n = Number(d);
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      });
  }

  // 4. Strip Markdown syntax
  if (stripMarkdown) {
    // Images: ![alt](url) -> alt
    s = s.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
    // Links: [text](url) -> text
    s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    // Reference links: [text][id] -> text (protecting inline TTS stage-direction tags like [voice: Russell][emotion: calm])
    s = s.replace(
      /\[(?!\s*(?:voice|speaker|pause|silence|break|speed|rate|pitch|emotion|style|tone)\s*:)([^\]]+)\]\[(?!\s*(?:voice|speaker|pause|silence|break|speed|rate|pitch|emotion|style|tone)\s*:)[^\]]*\]/gi,
      "$1",
    );
    // Link definitions: [id]: https://... (restricted to URL/anchor targets so [Speaker]: dialogue is preserved)
    s = s.replace(
      /^[ \t]*\[[^\]]+\]:[ \t]+(?:https?:\/\/|mailto:|ftp:\/\/|\/|#|<)\S+.*$/gim,
      "",
    );
    // Headings: ### Heading -> Heading (using [ \t]*$ so blank lines \n\n after headings are never consumed)
    s = s.replace(/^ {0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/gm, "$1");
    // Setext underlines and horizontal rules (===, ---, ***, ___)
    s = s.replace(/^ {0,3}(?:[-=_*][ \t]*){3,}$/gm, "");
    // Blockquotes: > text -> text
    s = s.replace(/^ {0,3}>[ \t]?/gm, "");
    // Task checkboxes: - [x] item -> item
    s = s.replace(/^([ \t]*[-+*]|[ \t]*\d+[.)])[ \t]+\[[ xX]\][ \t]+/gm, "$1 ");
    // Bullet points: - item -> item
    s = s.replace(/^ {0,3}[-+*][ \t]+/gm, "");
    // Bold/italic/strikethrough/inline code (preserving intra-word censored asterisks like "Cu*t")
    s = s.replace(/\*{3}([^*\n]+)\*{3}/g, "$1");
    s = s.replace(/_{3}([^_\n]+)_{3}/g, "$1");
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "$1");
    s = s.replace(/__([^_\n]+)__/g, "$1");
    s = s.replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, "$1");
    s = s.replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, "$1");
    s = s.replace(/~~([^~\n]+)~~/g, "$1");
    s = s.replace(/(?<!\w)~([^~\n]+)~(?!\w)/g, "$1");
    s = s.replace(/`([^`\n]+)`/g, "$1");
    // Markdown table separator rows
    s = s.replace(
      /^[ \t]*\|?(?:[ \t]*:?-+:?[ \t]*\|)+[ \t]*:?-+:?[ \t]*\|?[ \t]*$/gm,
      "",
    );
    // Markdown table pipes -> commas/spaces
    s = s.replace(/^[ \t]*\|[ \t]*(.*?)[ \t]*\|[ \t]*$/gm, (_m, row: string) =>
      row
        .split(/[ \t]*\|[ \t]*/)
        .filter(Boolean)
        .join(", "),
    );
  }

  // 5. Simplify URLs so Phonon doesn't read 100-character query strings character by character
  if (simplifyUrls) {
    s = s.replace(
      /https?:\/\/([^\s/$.?#].[^\s)>\]"']*)/gi,
      (_m, rest: string) => {
        const host = rest.split("/")[0]?.replace(/^www\./i, "") ?? "website";
        return host;
      },
    );
  }

  // 6. Strip non-speech decorative/divider characters (e.g. "========", "--------", "********", box drawing)
  s = stripNonSpeechChars(s);

  // 7. Unwrap single newlines inside paragraphs if requested (preserving explicit Speaker: dialogue turns)
  if (unwrapLines) {
    s = s
      .split(/\n{2,}/)
      .map((para) =>
        para
          .replace(
            /[ \t]*\n(?!(?:\*\*|__)?\[?[A-Z][A-Za-z0-9 _.-]{1,24}\]?(?:\*\*|__)?\s*:(?:\*\*|__)?\s)[ \t]*/g,
            " ",
          )
          .trim(),
      )
      .filter(Boolean)
      .join("\n\n");
  }

  // 8. Final whitespace normalization
  s = s
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Universal Format-to-Plain-Text Extractor (Any Document / Data / Subtitle / E-Book / Text File)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Result of extracting and normalizing spoken plain text from a document, e-book, subtitle, or data file.
 */
export interface ExtractedPlainText {
  text: string;
  rawText: string;
  formatLabel: string;
  method: string;
  charCount: number;
  wordCount: number;
  chunkCount: number;
  estimatedSeconds: number;
  title?: string;
}

export function docBlocksToPlainText(blocks: DocBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if ("rows" in b) {
      for (const row of b.rows) {
        const line = row
          .map((c) => c.trim())
          .filter(Boolean)
          .join(", ");
        if (line) parts.push(line);
      }
    } else if (b.text.trim()) {
      parts.push(b.text.trim());
    }
  }
  return normalizePlainTextDocument(parts.join("\n\n"));
}

function richPreviewToPlainText(
  rich: RichPreview,
): { text: string; formatLabel: string; title?: string } | null {
  switch (rich.kind) {
    case "document": {
      const text = rich.plainText?.trim() || docBlocksToPlainText(rich.blocks);
      if (!text) return null;
      return {
        text,
        formatLabel: rich.formatLabel,
        ...(rich.title ? { title: rich.title } : {}),
      };
    }
    case "pdf": {
      const text = rich.extractedText?.trim();
      if (!text) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "presentation": {
      const slidesText = rich.slides
        .map((s) => {
          const lines = [
            `Slide ${s.number}${s.title ? `: ${s.title}` : ""}.`,
            ...s.bullets,
          ];
          if (s.notes) lines.push(`Notes: ${s.notes}`);
          return lines.join("\n");
        })
        .join("\n\n");
      const text = slidesText.trim() || rich.plainText?.trim();
      if (!text) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "spreadsheet": {
      const parts: string[] = [];
      for (const sheet of rich.sheets) {
        parts.push(`Sheet: ${sheet.name}.`);
        for (const row of sheet.rows) {
          const pairs: string[] = [];
          for (let i = 0; i < row.length; i++) {
            const val = row[i]?.trim();
            if (!val) continue;
            const hdr = sheet.headers[i]?.trim();
            pairs.push(hdr ? `${hdr}: ${val}` : val);
          }
          if (pairs.length) parts.push(pairs.join(", "));
        }
      }
      const text = parts.join("\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "notebook": {
      const parts: string[] = [];
      for (const cell of rich.cells) {
        if (cell.cellType === "markdown" && cell.source.trim()) {
          parts.push(cell.source.trim());
        } else if (cell.cellType === "code" && cell.source.trim()) {
          parts.push(cell.source.trim());
          for (const out of cell.outputs ?? []) {
            if (out.text?.trim()) parts.push(`Output: ${out.text.trim()}`);
          }
        }
      }
      const text = parts.join("\n\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "subtitles": {
      const text = rich.cues
        .map((c) => (c.speaker ? `${c.speaker}: ${c.text}` : c.text))
        .filter(Boolean)
        .join("\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "calendar": {
      const text = rich.events
        .map((ev) =>
          [
            ev.summary,
            ev.start ? `When: ${ev.start}` : "",
            ev.location ? `Where: ${ev.location}` : "",
            ev.description || "",
          ]
            .filter(Boolean)
            .join(". "),
        )
        .join("\n\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "contact": {
      const text = rich.contacts
        .map((c) =>
          [
            c.fullName,
            c.org,
            c.title,
            ...(c.emails ?? []),
            ...(c.phones ?? []),
            c.note || "",
          ]
            .filter(Boolean)
            .join(", "),
        )
        .join("\n\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "playlist": {
      const text = rich.tracks
        .map((t) => `${t.index}. ${t.title || t.path}`)
        .join("\n");
      if (!text.trim()) return null;
      return { text, formatLabel: rich.formatLabel };
    }
    case "structured": {
      if (rich.table && rich.table.rows.length > 0) {
        const lines = rich.table.rows.map((r) =>
          r
            .map((v, i) =>
              v
                ? rich.table!.headers[i]
                  ? `${rich.table!.headers[i]}: ${v}`
                  : v
                : "",
            )
            .filter(Boolean)
            .join(", "),
        );
        return { text: lines.join("\n"), formatLabel: rich.formatLabel };
      }
      if (rich.formattedText)
        return { text: rich.formattedText, formatLabel: rich.formatLabel };
      if (rich.data !== undefined)
        return {
          text: structuredDataToProse(rich.data),
          formatLabel: rich.formatLabel,
        };
      return null;
    }
    case "archive": {
      if (rich.innerText?.trim()) {
        return {
          text: rich.innerText.trim(),
          formatLabel: rich.formatLabel,
          ...(rich.innerName ? { title: rich.innerName } : {}),
        };
      }
      return null;
    }
    default:
      return null;
  }
}

function structuredDataToProse(data: unknown, depth = 0): string {
  if (depth > 8 || data === null || data === undefined) return "";
  if (
    typeof data === "string" ||
    typeof data === "number" ||
    typeof data === "boolean"
  )
    return String(data);
  if (Array.isArray(data)) {
    return data
      .map((item) => structuredDataToProse(item, depth + 1))
      .filter(Boolean)
      .join(depth === 0 ? "\n\n" : ", ");
  }
  if (typeof data === "object") {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v === null || v === undefined || v === "") continue;
      const humanizedKey = k
        .replace(/[_-]+/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2");
      if (typeof v === "object") {
        const sub = structuredDataToProse(v, depth + 1);
        if (sub) lines.push(`${humanizedKey}: ${sub}`);
      } else {
        lines.push(`${humanizedKey}: ${String(v)}`);
      }
    }
    return lines.join(depth === 0 ? "\n" : "; ");
  }
  return "";
}

async function runExternalTextExtractor(
  ctx: FmContext,
  filePath: string,
  ext: string,
): Promise<{ text: string; method: string; formatLabel: string } | null> {
  // 1. PDF via poppler (pdftotext) or Ghostscript
  if (ext === "pdf") {
    const pdftotext = resolveTool(ctx, "poppler");
    if (pdftotext) {
      const res = await runAsyncSubprocess(
        [pdftotext, "-enc", "UTF-8", filePath, "-"],
        { timeoutMs: 60_000, windowsHide: true },
      );
      const out = res.stdout.trim();
      if (!res.timedOut && res.exitCode === 0 && out) {
        return {
          text: out,
          method: "Poppler (pdftotext)",
          formatLabel: "PDF Document",
        };
      }
    }
    const gs = resolveTool(ctx, "ghostscript");
    if (gs) {
      const res = await runAsyncSubprocess(
        [
          gs,
          "-dSAFER",
          "-dBATCH",
          "-dNOPAUSE",
          "-dQUIET",
          "-sDEVICE=txtwrite",
          "-sOutputFile=-",
          filePath,
        ],
        { timeoutMs: 60_000, windowsHide: true },
      );
      const out = res.stdout.trim();
      if (!res.timedOut && res.exitCode === 0 && out) {
        return {
          text: out,
          method: "Ghostscript (txtwrite)",
          formatLabel: "PDF Document",
        };
      }
    }
  }

  // 2. Images via Tesseract OCR
  if (
    ["png", "jpg", "jpeg", "webp", "tif", "tiff", "bmp", "gif"].includes(ext)
  ) {
    const tesseract = resolveTool(ctx, "tesseract");
    if (tesseract) {
      const res = await runAsyncSubprocess([tesseract, filePath, "stdout"], {
        timeoutMs: 60_000,
        windowsHide: true,
      });
      const out = res.stdout.trim();
      if (!res.timedOut && res.exitCode === 0 && out) {
        return {
          text: out,
          method: "Tesseract OCR",
          formatLabel: `Image OCR (${ext.toUpperCase()})`,
        };
      }
    }
  }

  // 3. Pandoc for markup / documents (.docx, .odt, .rtf, .epub, .tex, .rst, .org, .adoc, .wiki, .textile)
  if (
    [
      "docx",
      "odt",
      "rtf",
      "epub",
      "fb2",
      "tex",
      "rst",
      "org",
      "adoc",
      "asciidoc",
      "wiki",
      "mediawiki",
      "textile",
      "ipynb",
    ].includes(ext)
  ) {
    const pandoc = resolveTool(ctx, "pandoc");
    if (pandoc) {
      const res = await runAsyncSubprocess(
        [pandoc, "--wrap=none", "-t", "plain", "--", filePath],
        { timeoutMs: 60_000, windowsHide: true },
      );
      const out = res.stdout.trim();
      if (!res.timedOut && res.exitCode === 0 && out) {
        return {
          text: out,
          method: "Pandoc",
          formatLabel: `${ext.toUpperCase()} Document`,
        };
      }
    }
  }

  // 4. Calibre ebook-convert for MOBI / AZW3 / EPUB / FB2
  if (
    ["mobi", "azw", "azw3", "azw4", "epub", "fb2", "lit", "pdb"].includes(ext)
  ) {
    const calibre = resolveTool(ctx, "calibre");
    if (calibre) {
      const tmpTxt = nodePath.join(
        tmpdir(),
        `fm-phonon-eb-${process.pid}-${randomBytes(4).toString("hex")}.txt`,
      );
      try {
        const res = await runAsyncSubprocess([calibre, filePath, tmpTxt], {
          timeoutMs: 90_000,
          windowsHide: true,
        });
        if (!res.timedOut && res.exitCode === 0 && existsSync(tmpTxt)) {
          const out = (await fsp.readFile(tmpTxt, "utf8")).trim();
          if (out)
            return {
              text: out,
              method: "Calibre (ebook-convert)",
              formatLabel: `E-Book (${ext.toUpperCase()})`,
            };
        }
      } finally {
        await fsp.rm(tmpTxt, { force: true }).catch(() => {});
      }
    }
  }

  // 5. LibreOffice for legacy Office (.doc, .wps, .pages, .ppt)
  if (["doc", "dot", "wps", "wpd", "sxw", "pages"].includes(ext)) {
    const lo = resolveTool(ctx, "libreoffice");
    if (lo) {
      const tmpDir = nodePath.join(
        tmpdir(),
        `fm-phonon-lo-${process.pid}-${randomBytes(4).toString("hex")}`,
      );
      mkdirSync(tmpDir, { recursive: true });
      try {
        const res = await runAsyncSubprocess(
          [
            lo,
            "--headless",
            "--norestore",
            "--nolockcheck",
            "--convert-to",
            "txt:Text (encoded):UTF8",
            "--outdir",
            tmpDir,
            filePath,
          ],
          { timeoutMs: 90_000, windowsHide: true },
        );
        if (!res.timedOut && res.exitCode === 0) {
          const files = await fsp.readdir(tmpDir);
          const txtFile = files.find((f) => f.endsWith(".txt"));
          if (txtFile) {
            const out = (
              await fsp.readFile(nodePath.join(tmpDir, txtFile), "utf8")
            ).trim();
            if (out)
              return {
                text: out,
                method: "LibreOffice",
                formatLabel: `Office Document (${ext.toUpperCase()})`,
              };
          }
        }
      } finally {
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  return null;
}

/**
 * Extracts readable plain text from any supported file on disk, handling documents, PDFs, e-books, spreadsheets,
 * presentations, HTML, Markdown, subtitles, JSON/YAML/TOML/XML, and arbitrary character encodings.
 */
export async function extractPlainTextFromFile(
  ctx: FmContext,
  inputPath: unknown,
  cleanOpts: CleanTextOptions & { clean?: boolean; maxChars?: number } = {},
): Promise<ExtractedPlainText> {
  const filePath = absolutePath(ctx, inputPath);
  const st = await fsp.stat(filePath).catch(() => null);
  if (!st)
    throw new FmError(
      "NOT_A_FILE",
      "Choose a file (not a folder) to read or convert to plain text.",
    );

  const name = nodePath.basename(filePath);
  const ext = extensionOf(name);
  const lastExt = ext.includes(".") ? ext.slice(ext.lastIndexOf(".") + 1) : ext;

  let rawText = "";
  let formatLabel = lastExt ? `${lastExt.toUpperCase()} File` : "Text File";
  let method = "Built-in Text Decoder";
  let title: string | undefined;

  if (st.isDirectory()) {
    const pkgRich = await inspectPackageDirectoryRich(filePath, false, {
      maxChapters: 2000,
      maxBlocksPerChapter: 10_000,
      maxTotalBlocks: 200_000,
      maxPartBytes: 4 * 1024 * 1024,
    }).catch(() => null);
    const extracted = pkgRich ? richPreviewToPlainText(pkgRich) : null;
    if (!extracted || !extracted.text.trim()) {
      throw new FmError(
        "NOT_A_FILE",
        "Choose a file (not a folder) to read or convert to plain text.",
      );
    }
    rawText = extracted.text;
    formatLabel = extracted.formatLabel;
    method = "Built-in EPUB Package Extractor";
    title = extracted.title;
  } else {
    if (st.size === 0) throw new FmError("EMPTY_FILE", "This file is empty.");

    // 0. Full-Book EPUB / iBooks Extractor (reads all spine chapters without preview limits)
    if (lastExt === "epub" || lastExt === "ibooks") {
      const fullEpub = await extractFullEpubRich(filePath, false).catch(
        () => null,
      );
      if (fullEpub) {
        const extracted = richPreviewToPlainText(fullEpub);
        if (extracted && extracted.text.trim()) {
          rawText = extracted.text;
          formatLabel = extracted.formatLabel;
          method = "Built-in EPUB Full-Book Extractor";
          title = extracted.title;
        }
      }
    }
  }

  // 1. Spreadsheets (.xlsx, .xlsm, .ods, .csv, .tsv) via full built-in reader
  if (
    !rawText &&
    !st.isDirectory() &&
    ["xlsx", "xlsm", "ods", "csv", "tsv"].includes(lastExt) &&
    st.size <= 50 * 1024 * 1024
  ) {
    try {
      const kind =
        lastExt === "ods"
          ? "ods"
          : lastExt === "csv"
            ? "csv"
            : lastExt === "tsv"
              ? "tsv"
              : "xlsx";
      if (kind === "xlsx" || kind === "ods") {
        const sheets = await readSpreadsheet(filePath);
        const lines: string[] = [];
        for (const sheet of sheets) {
          if (sheets.length > 1 && sheet.name)
            lines.push(`Sheet: ${sheet.name}.`);
          const headerRow = sheet.rows[0] ?? [];
          const dataRows =
            sheet.rows.length > 1 ? sheet.rows.slice(1) : sheet.rows;
          for (const row of dataRows) {
            const line = row
              .map((v, i) => {
                const s = v === null || v === undefined ? "" : String(v).trim();
                if (!s) return "";
                const col =
                  sheet.rows.length > 1 &&
                  headerRow[i] !== null &&
                  headerRow[i] !== undefined
                    ? String(headerRow[i]).trim()
                    : "";
                return col ? `${col}: ${s}` : s;
              })
              .filter(Boolean)
              .join(", ");
            if (line) lines.push(line);
          }
        }
        rawText = lines.join("\n");
        formatLabel =
          kind === "ods"
            ? "OpenDocument Spreadsheet (ODS)"
            : "Excel Workbook (XLSX)";
        method = "Built-in Spreadsheet Reader";
      }
    } catch {
      // fall through to rich preview / plain text
    }
  }

  // 2. For PDFs or OCR images or legacy Office/E-Books, try external helper first if installed (gets all pages of huge PDFs)
  if (
    !rawText &&
    [
      "pdf",
      "png",
      "jpg",
      "jpeg",
      "webp",
      "tif",
      "tiff",
      "bmp",
      "gif",
      "mobi",
      "azw",
      "azw3",
      "doc",
      "pages",
    ].includes(lastExt)
  ) {
    const extRes = await runExternalTextExtractor(ctx, filePath, lastExt);
    if (extRes) {
      rawText = extRes.text;
      formatLabel = extRes.formatLabel;
      method = extRes.method;
    }
  }

  // 3. Built-in Universal Rich Preview Inspector (handles DOCX, ODT, RTF, EPUB, FB2, PPTX, ODP, PDF, IPYNB, SRT, VTT, LRC, ICS, VCF, JSON, YAML, TOML, XML, Plist, GZ, ZST)
  if (!rawText) {
    const handle = await fsp.open(filePath, "r");
    try {
      const headLen = Math.min(st.size, 256 * 1024);
      const headBuf = Buffer.alloc(headLen);
      const { bytesRead } = await handle.read(headBuf, 0, headLen, 0);
      const head = headBuf.subarray(0, bytesRead);
      const isBin = head.subarray(0, 8192).includes(0);
      const headText = !isBin ? decodeBytes(head, "auto", true).text : null;
      const rich = await inspectRichPreview(
        handle,
        filePath,
        st.size,
        head,
        headText,
        false,
      ).catch(() => null);
      if (rich) {
        if (isNonProseKindlePreview(rich)) {
          const fallbackMsg =
            ctx.platform === "darwin"
              ? `"${name}" uses Kindle DRM or unsupported compression. Open it in Amazon Kindle and use Voice Reader → 📖 Kindle Open-Book Reader.`
              : `"${name}" uses Kindle DRM or unsupported compression and cannot be extracted directly.`;
          let errMsg =
            rich.kind === "document" && rich.plainText
              ? rich.plainText
              : fallbackMsg;
          if (ctx.platform !== "darwin") {
            errMsg = errMsg
              .replace(
                /\n*\s*Open this book in Amazon Kindle and use Voice Reader[^\n]*/gi,
                "",
              )
              .replace(
                /,?\s*or open the book in Amazon Kindle and use Voice Reader[^\n.]*\.?/gi,
                ".",
              )
              .trim();
          }
          throw new FmError("DRM_PROTECTED", errMsg || fallbackMsg);
        }
        const extracted = richPreviewToPlainText(rich);
        if (extracted && extracted.text.trim()) {
          rawText = extracted.text;
          formatLabel = extracted.formatLabel;
          method = `Built-in ${rich.kind.toUpperCase()} Extractor`;
          title = extracted.title;
        }
      }
    } finally {
      await handle.close();
    }
  }

  // 4. Try external Pandoc / LibreOffice / Calibre if built-in inspector didn't extract text
  if (!rawText) {
    const extRes = await runExternalTextExtractor(ctx, filePath, lastExt);
    if (extRes) {
      rawText = extRes.text;
      formatLabel = extRes.formatLabel;
      method = extRes.method;
    }
  }

  // 5. HTML / XHTML / SVG files or general plain text / source code files (supports multi-megabyte files)
  if (!rawText) {
    const maxReadBytes = 25 * 1024 * 1024; // Up to 25 MB of text
    const handle = await fsp.open(filePath, "r");
    try {
      const readLen = Math.min(st.size, maxReadBytes);
      const buf = Buffer.alloc(readLen);
      const { bytesRead } = await handle.read(buf, 0, readLen, 0);
      const slice = buf.subarray(0, bytesRead);
      // Reject true binary files (e.g. MP4, ZIP, EXE) that could not be extracted
      if (slice.subarray(0, 4096).includes(0)) {
        const sniffed = decodeBytes(slice, "auto", true);
        if (
          sniffed.encoding !== "utf-16le" &&
          sniffed.encoding !== "utf-16be"
        ) {
          throw new FmError(
            "BINARY_FILE",
            `"${name}" is a binary file (${formatLabel}) that doesn't contain readable text.`,
          );
        }
      }
      const decoded = decodeBytes(slice, "auto", true);
      method = `Built-in Text Decoder (${decoded.encoding.toUpperCase()})`;
      if (["html", "htm", "xhtml", "svg"].includes(lastExt)) {
        formatLabel = "Web Page (HTML)";
        method = "Built-in HTML-to-Text Converter";
        try {
          rawText = htmlToText(decoded.text);
        } catch {
          rawText = decoded.text;
        }
      } else {
        if (["md", "markdown"].includes(lastExt))
          formatLabel = "Markdown Document";
        else if (lastExt === "txt") formatLabel = "Plain Text";
        rawText = decoded.text;
      }
    } finally {
      await handle.close();
    }
  }

  const shouldClean = cleanOpts.clean ?? true;
  const inferredTitle = title || splitName(name)[0];
  const rawCleaned = shouldClean
    ? cleanTextForSpeech(rawText, {
        ...cleanOpts,
        bookTitle: cleanOpts.bookTitle || inferredTitle,
      })
    : stripBackMatterPromoAndDuplicateChapters(
        rawText.replace(/\r\n?/g, "\n").trim(),
        cleanOpts.bookTitle || inferredTitle,
      );
  const text = normalizePlainTextDocument(rawCleaned);
  if (!text)
    throw new FmError(
      "EMPTY_TEXT",
      `No readable words were found in "${name}".`,
    );

  const chunks = splitTextForPhonon(text, {
    maxChars: cleanOpts.maxChars ?? PHONON_DEFAULT_CHUNK_CHARS,
  });
  const wordCount = chunks.reduce((acc, c) => acc + c.wordCount, 0);
  const estimatedSeconds = Math.max(1, Math.round((wordCount / 155) * 60));

  return {
    text,
    rawText,
    formatLabel,
    method,
    charCount: text.length,
    wordCount,
    chunkCount: chunks.length,
    estimatedSeconds,
    ...(title ? { title } : {}),
  };
}

/**
 * Builds ffmpeg `-af` filter arguments (`asetrate`, `aresample`, and chained `atempo` filters) for independent speed and pitch shifting.
 */
export function buildAtempoFilter(
  speed: number,
  pitchSemitones = 0,
  sampleRate = 24000,
): string[] {
  const s = Math.min(2.5, Math.max(0.5, speed || 1));
  const p = Math.min(6, Math.max(-6, pitchSemitones || 0));
  const hasSpeed = Math.abs(s - 1) >= 0.01;
  const hasPitch = Math.abs(p) >= 0.25;
  if (!hasSpeed && !hasPitch) return [];

  const parts: string[] = [];
  let targetTempo = s;

  if (hasPitch) {
    const pitchFactor = Math.pow(2, p / 12);
    const shiftedRate = Math.max(4000, Math.round(sampleRate * pitchFactor));
    parts.push(`asetrate=${shiftedRate}`, `aresample=${sampleRate}`);
    // Compensate tempo by 1 / pitchFactor so changing voice pitch NEVER slows down or speeds up the audio relative to the text!
    targetTempo = s / pitchFactor;
  }

  if (Math.abs(targetTempo - 1) >= 0.008) {
    let rem = targetTempo;
    while (rem > 2.0) {
      parts.push("atempo=2.0");
      rem /= 2.0;
    }
    while (rem < 0.5) {
      parts.push("atempo=0.5");
      rem /= 0.5;
    }
    parts.push(`atempo=${Math.round(rem * 1000) / 1000}`);
  }

  return parts.length ? ["-af", parts.join(",")] : [];
}

/**
 * Computes the exact effective playback speed multiplier applied by `buildAtempoFilter` (accounting for
 * integer `asetrate` rounding and 3-decimal `atempo` rounding) so word and cue timestamps never drift from the filtered audio.
 */
export function computeEffectiveAtempoSpeed(
  speed: number,
  pitchSemitones = 0,
  sampleRate = 24000,
): number {
  const s = Math.min(2.5, Math.max(0.5, speed || 1));
  const p = Math.min(6, Math.max(-6, pitchSemitones || 0));
  const hasSpeed = Math.abs(s - 1) >= 0.01;
  const hasPitch = Math.abs(p) >= 0.25;
  if (!hasSpeed && !hasPitch) return 1;

  let rateFactor = 1;
  let targetTempo = s;
  if (hasPitch) {
    const pitchFactor = Math.pow(2, p / 12);
    const shiftedRate = Math.max(4000, Math.round(sampleRate * pitchFactor));
    rateFactor = shiftedRate / Math.max(4000, sampleRate);
    targetTempo = s / pitchFactor;
  }

  let tempoProduct = 1;
  if (Math.abs(targetTempo - 1) >= 0.008) {
    let rem = targetTempo;
    while (rem > 2.0) {
      tempoProduct *= 2.0;
      rem /= 2.0;
    }
    while (rem < 0.5) {
      tempoProduct *= 0.5;
      rem /= 0.5;
    }
    tempoProduct *= Math.round(rem * 1000) / 1000;
  }
  return Math.max(0.25, Math.min(4.0, rateFactor * tempoProduct));
}

export function ffmpegEncoderArgsForFormat(
  format: PhononAudioFormat,
  speed: number,
  pitchSemitones = 0,
  sampleRate = 24000,
): string[] {
  const filter = buildAtempoFilter(speed, pitchSemitones, sampleRate);
  const aacBitrate = sampleRate <= 24000 ? "128k" : "192k";
  switch (format) {
    case "wav":
      return [...filter, "-c:a", "pcm_s16le"];
    case "mp3":
      return [...filter, "-vn", "-c:a", "libmp3lame", "-q:a", "2"];
    case "m4a":
    case "m4b":
      return [
        ...filter,
        "-vn",
        "-c:a",
        "aac",
        "-b:a",
        aacBitrate,
        "-f",
        "mp4",
        "-movflags",
        "+faststart",
      ];
    case "aac":
      return [
        ...filter,
        "-vn",
        "-c:a",
        "aac",
        "-b:a",
        aacBitrate,
        "-f",
        "adts",
      ];
    case "flac":
      return [...filter, "-vn", "-c:a", "flac"];
    case "ogg":
      return [...filter, "-vn", "-c:a", "libvorbis", "-q:a", "5"];
    case "opus":
      return [...filter, "-vn", "-c:a", "libopus", "-b:a", "96k"];
    case "aiff":
      return [...filter, "-vn", "-c:a", "pcm_s16be"];
    case "wma":
      return [...filter, "-vn", "-c:a", "wmav2", "-b:a", "160k"];
    case "mp4":
    case "mov":
      return [
        ...filter,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-tune",
        "stillimage",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        aacBitrate,
        "-movflags",
        "+faststart",
      ];
    case "webm":
      return [
        ...filter,
        "-c:v",
        "libvpx-vp9",
        "-b:v",
        "1200k",
        "-deadline",
        "realtime",
        "-cpu-used",
        "5",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "libopus",
        "-b:a",
        "128k",
      ];
    case "mkv":
      return [
        ...filter,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-tune",
        "stillimage",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        aacBitrate,
      ];
  }
}

export function formatSecClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return hrs > 0
    ? `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
    : `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export interface ReadAlongVisualSlide {
  slideIndex: number;
  startMs: number;
  endMs: number;
  cueIndex: number;
  activeWordInCue: number;
  spokenWordsInCue?: number;
}

function escapeXmlText(s: string): string {
  return s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function measureWordAdvancePx(word: string, fontSize: number): number {
  let units = 0;
  for (const ch of word) {
    const cp = ch.codePointAt(0) ?? 0;
    if ("ijlI!|.,:;'`‘’ ".includes(ch)) units += 0.26;
    else if ('frt1()[]{}"“”-–'.includes(ch)) units += 0.37;
    else if ("csvxyzJ".includes(ch)) units += 0.51;
    else if ("aceek".includes(ch)) units += 0.55;
    else if ("mw".includes(ch)) units += 0.83;
    else if ("MW@%&—…".includes(ch)) units += 0.91;
    else if ("QGODCHNU".includes(ch)) units += 0.72;
    else if (ch >= "A" && ch <= "Z") units += 0.63;
    else if (cp >= 0x2e80) units += 0.96;
    else units += 0.58;
  }
  return Math.max(fontSize * 0.38, units * fontSize);
}

const READ_ALONG_THEME_PALETTE: Record<
  PhononVideoTheme,
  {
    bgInner: string;
    bgOuter: string;
    cardBg: string;
    cardBorder: string;
    accent: string;
    spokenText: string;
    upcomingText: string;
    contextText: string;
    hudTrack: string;
  }
> = {
  midnight: {
    bgInner: "#152238",
    bgOuter: "#0b1020",
    cardBg: "#0f172a",
    cardBorder: "#334155",
    accent: "#38bdf8",
    spokenText: "#e2e8f0",
    upcomingText: "#f8fafc",
    contextText: "#94a3b8",
    hudTrack: "#1e293b",
  },
  parchment: {
    bgInner: "#292018",
    bgOuter: "#1c1611",
    cardBg: "#241c15",
    cardBorder: "#574636",
    accent: "#f59e0b",
    spokenText: "#fde68a",
    upcomingText: "#fef3c7",
    contextText: "#a89c8a",
    hudTrack: "#362b20",
  },
  cyber: {
    bgInner: "#160d29",
    bgOuter: "#070812",
    cardBg: "#120924",
    cardBorder: "#581c87",
    accent: "#22d3ee",
    spokenText: "#f0abfc",
    upcomingText: "#faecff",
    contextText: "#a872b5",
    hudTrack: "#24113d",
  },
  high_contrast: {
    bgInner: "#0a0a0a",
    bgOuter: "#000000",
    cardBg: "#050505",
    cardBorder: "#facc15",
    accent: "#facc15",
    spokenText: "#ffffff",
    upcomingText: "#ffffff",
    contextText: "#d4d4d4",
    hudTrack: "#262626",
  },
};

export function buildReadAlongSlideSvg(params: {
  timeline: PhononReadAlongTimeline;
  slide: ReadAlongVisualSlide;
  aspect: PhononVideoAspectInfo;
  videoTheme: PhononVideoTheme;
  voice: string;
  title: string;
  totalDurationMs: number;
}): string {
  const { timeline, slide, aspect, videoTheme, voice, title, totalDurationMs } =
    params;
  const pal =
    READ_ALONG_THEME_PALETTE[videoTheme] ?? READ_ALONG_THEME_PALETTE.midnight;
  const width = aspect.width;
  const height = aspect.height;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const prevY = cy - aspect.lineSpacingPx;
  const nextY = cy + aspect.lineSpacingPx;

  const totalCues = Math.max(1, timeline.cues.length);
  const cueIdx = Math.max(0, Math.min(totalCues - 1, slide.cueIndex));
  const cue = timeline.cues[cueIdx];
  const prevCue = cueIdx > 0 ? timeline.cues[cueIdx - 1] : undefined;
  const nextCue =
    cueIdx + 1 < timeline.cues.length ? timeline.cues[cueIdx + 1] : undefined;

  const cardMarginX = Math.round(width * 0.055);
  const cardW = width - cardMarginX * 2;
  const cardH = Math.round(aspect.lineSpacingPx * 3.35);
  const cardY = Math.round(cy - cardH / 2);

  const wordEls: string[] = [];
  let pillEl = "";

  if (cue && cue.words.length > 0) {
    const words = cue.words.map((w) => w.word);
    const baseFontSize = aspect.fontSize;
    const rawWidths = words.map((w) => measureWordAdvancePx(w, baseFontSize));
    const rawGap = baseFontSize * 0.34;
    const rawTotal =
      rawWidths.reduce((a, b) => a + b, 0) +
      rawGap * Math.max(0, words.length - 1);
    const maxLineW = cardW - Math.round(baseFontSize * 1.8);
    const scale = Math.min(1, maxLineW / Math.max(1, rawTotal));
    const fontSize = Math.max(24, Math.round(baseFontSize * scale));
    const wordWidths = rawWidths.map((w) => w * scale);
    const gap = rawGap * scale;
    const totalW =
      wordWidths.reduce((a, b) => a + b, 0) +
      gap * Math.max(0, words.length - 1);

    let curX = cx - totalW / 2;
    const activeIdx = slide.activeWordInCue;
    const spokenLimit =
      typeof slide.spokenWordsInCue === "number"
        ? slide.spokenWordsInCue
        : activeIdx >= 0
          ? activeIdx
          : words.length;
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      const ww = wordWidths[i]!;
      const wcx = Math.round(curX + ww / 2);
      if (i === activeIdx) {
        const padX = Math.round(fontSize * 0.23);
        const pillW = Math.round(ww + padX * 2);
        const pillH = Math.round(fontSize * 1.38);
        const pillRx = Math.round(pillH * 0.3);
        pillEl = `<rect x="${Math.round(wcx - pillW / 2)}" y="${Math.round(cy - pillH / 2)}" width="${pillW}" height="${pillH}" rx="${pillRx}" fill="${pal.accent}" fill-opacity="0.24" stroke="${pal.accent}" stroke-width="2.5"/>`;
      }
      const fill =
        i === activeIdx
          ? pal.accent
          : i < spokenLimit
            ? pal.spokenText
            : pal.upcomingText;
      wordEls.push(
        `<text x="${wcx}" y="${cy}" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${fontSize}" font-weight="800" fill="${fill}" text-anchor="middle" dominant-baseline="central">${escapeXmlText(w)}</text>`,
      );
      curX += ww + gap;
    }
  }

  const headerText = `${title.trim().slice(0, 56) || "Ollama Phonon Read-Along"}  •  Voice: ${voice.trim() || "Zoey"}  •  Follow Along`;
  const headerPillW = Math.min(
    width - 120,
    Math.max(480, Math.round(headerText.length * aspect.headerFontSize * 0.56)),
  );
  const headerPillH = Math.round(aspect.headerFontSize * 1.95);
  const headerY = Math.round(height * 0.058);

  const progressRatio = Math.min(
    1,
    Math.max(0, slide.endMs / Math.max(1, totalDurationMs)),
  );
  const pct = Math.round(progressRatio * 100);
  const barW = Math.round(width * 0.52);
  const barX = Math.round(cx - barW / 2);
  const barY = height - Math.round(height * 0.09);
  const fillW = Math.max(8, Math.round(barW * progressRatio));
  const curClock = formatSecClock(slide.endMs / 1000);
  const totClock = formatSecClock(totalDurationMs / 1000);
  const hudFontSize = Math.max(20, aspect.headerFontSize - 4);
  const hudLabel = `${pct}%   •   Line ${cueIdx + 1} of ${totalCues}   •   ${curClock} / ${totClock}`;

  const fitContextFont = (txt: string) => {
    const rawW = measureWordAdvancePx(txt, aspect.contextFontSize);
    const maxW = cardW - 100;
    const sc = Math.min(1, maxW / Math.max(1, rawW));
    return Math.max(20, Math.round(aspect.contextFontSize * sc));
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="72%">
      <stop offset="0%" stop-color="${pal.bgInner}"/>
      <stop offset="100%" stop-color="${pal.bgOuter}"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect x="${Math.round(cx - headerPillW / 2)}" y="${Math.round(headerY - headerPillH / 2)}" width="${headerPillW}" height="${headerPillH}" rx="${Math.round(headerPillH / 2)}" fill="${pal.cardBg}" fill-opacity="0.88" stroke="${pal.accent}" stroke-opacity="0.38" stroke-width="1.5"/>
  <text x="${cx}" y="${headerY}" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${aspect.headerFontSize}" font-weight="700" fill="${pal.accent}" text-anchor="middle" dominant-baseline="central">${escapeXmlText(headerText)}</text>
  <rect x="${cardMarginX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="32" fill="${pal.cardBg}" fill-opacity="0.74" stroke="${pal.cardBorder}" stroke-opacity="0.6" stroke-width="2"/>
  ${prevCue ? `<text x="${cx}" y="${prevY}" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${fitContextFont(prevCue.text)}" font-weight="500" fill="${pal.contextText}" fill-opacity="0.76" text-anchor="middle" dominant-baseline="central">${escapeXmlText(prevCue.text)}</text>` : ""}
  ${pillEl}
  ${wordEls.join("\n  ")}
  ${nextCue ? `<text x="${cx}" y="${nextY}" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${fitContextFont(nextCue.text)}" font-weight="500" fill="${pal.contextText}" fill-opacity="0.76" text-anchor="middle" dominant-baseline="central">${escapeXmlText(nextCue.text)}</text>` : ""}
  <rect x="${barX}" y="${barY}" width="${barW}" height="12" rx="6" fill="${pal.hudTrack}"/>
  <rect x="${barX}" y="${barY}" width="${fillW}" height="12" rx="6" fill="${pal.accent}"/>
  <text x="${cx}" y="${barY + 38}" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${hudFontSize}" font-weight="600" fill="${pal.spokenText}" fill-opacity="0.88" text-anchor="middle" dominant-baseline="central">${escapeXmlText(hudLabel)}</text>
</svg>`;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  const n = parseInt(clean, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Compact 5x7 ASCII bitmap font table (characters 32..126) for `buildReadAlongSlideBmpFallback`
 * so zero-dependency Windows and Linux machines without Cairo/Pango or `rsvg-convert` render crisp readable text.
 */
const BITMAP_FONT_5X7: Record<string, readonly number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  ",": [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04],
  ":": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  ";": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x04, 0x08],
  "-": [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  "'": [0x04, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00],
  '"': [0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x00],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "%": [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03],
};

/**
 * Pure-TypeScript zero-dependency 24-bit BMP centered Read-Along frame generator fallback when Cairo/Pango and `rsvg-convert` are unavailable.
 */
export function buildReadAlongSlideBmpFallback(params: {
  timeline: PhononReadAlongTimeline;
  slide: ReadAlongVisualSlide;
  aspect: PhononVideoAspectInfo;
  videoTheme: PhononVideoTheme;
}): Buffer {
  const { timeline, slide, aspect, videoTheme } = params;
  const pal =
    READ_ALONG_THEME_PALETTE[videoTheme] ?? READ_ALONG_THEME_PALETTE.midnight;
  const width = aspect.width;
  const height = aspect.height;
  const rowStride = (width * 3 + 3) & ~3;
  const pixelBytes = rowStride * height;
  const buf = Buffer.alloc(54 + pixelBytes);

  buf.write("BM", 0, "ascii");
  buf.writeUInt32LE(54 + pixelBytes, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(-height, 22); // top-down scanlines
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelBytes, 34);

  const [bgR, bgG, bgB] = parseHexRgb(pal.bgOuter);
  const [cardR, cardG, cardB] = parseHexRgb(pal.cardBg);
  const [accR, accG, accB] = parseHexRgb(pal.accent);
  const [spkR, spkG, spkB] = parseHexRgb(pal.spokenText);
  const [txtR, txtG, txtB] = parseHexRgb(pal.upcomingText);
  const [ctxR, ctxG, ctxB] = parseHexRgb(pal.contextText);
  const [hudR, hudG, hudB] = parseHexRgb(pal.hudTrack);

  const bgScanline = Buffer.alloc(rowStride);
  for (let x = 0; x < width; x++) {
    const p = x * 3;
    bgScanline[p] = bgB;
    bgScanline[p + 1] = bgG;
    bgScanline[p + 2] = bgR;
  }
  for (let y = 0; y < height; y++) {
    bgScanline.copy(buf, 54 + y * rowStride);
  }

  const fillRect = (
    x0: number,
    y0: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const xs = Math.max(0, Math.round(x0));
    const xe = Math.min(width, Math.round(x0 + w));
    const ys = Math.max(0, Math.round(y0));
    const ye = Math.min(height, Math.round(y0 + h));
    if (xs >= xe || ys >= ye) return;
    const firstRowOff = 54 + ys * rowStride;
    for (let x = xs; x < xe; x++) {
      const p = firstRowOff + x * 3;
      buf[p] = b;
      buf[p + 1] = g;
      buf[p + 2] = r;
    }
    const spanStart = firstRowOff + xs * 3;
    const spanEnd = firstRowOff + xe * 3;
    for (let y = ys + 1; y < ye; y++) {
      buf.copy(buf, 54 + y * rowStride + xs * 3, spanStart, spanEnd);
    }
  };

  const drawGlyphChar = (
    ch: string,
    x0: number,
    y0: number,
    scale: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const upper = ch.toUpperCase();
    const rows =
      BITMAP_FONT_5X7[upper] ??
      (ch === "—" || ch === "–" ? BITMAP_FONT_5X7["-"] : undefined);
    if (!rows) return;
    for (let ry = 0; ry < 7; ry++) {
      const mask = rows[ry]!;
      if (!mask) continue;
      for (let rx = 0; rx < 5; rx++) {
        if (mask & (1 << (4 - rx))) {
          fillRect(x0 + rx * scale, y0 + ry * scale, scale, scale, r, g, b);
        }
      }
    }
  };

  const drawCenteredString = (
    str: string,
    centerX: number,
    centerY: number,
    maxW: number,
    preferredScale: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const clean = str.trim();
    if (!clean) return;
    let scale = preferredScale;
    while (scale > 2 && clean.length * (6 * scale) > maxW) {
      scale--;
    }
    const charStep = 6 * scale;
    const charH = 7 * scale;
    const totalW = clean.length * charStep - scale;
    const startX = Math.round(centerX - totalW / 2);
    const startY = Math.round(centerY - charH / 2);
    for (let i = 0; i < clean.length; i++) {
      drawGlyphChar(clean[i]!, startX + i * charStep, startY, scale, r, g, b);
    }
  };

  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const cardW = Math.round(width * 0.88);
  const cardH = Math.round(aspect.lineSpacingPx * 3.2);
  fillRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, cardR, cardG, cardB);

  const totalCues = Math.max(1, timeline.cues.length);
  const cueIdx = Math.max(0, Math.min(totalCues - 1, slide.cueIndex));
  const cue = timeline.cues[cueIdx];
  const prevCue = cueIdx > 0 ? timeline.cues[cueIdx - 1] : undefined;
  const nextCue =
    cueIdx + 1 < timeline.cues.length ? timeline.cues[cueIdx + 1] : undefined;

  if (prevCue) {
    drawCenteredString(
      prevCue.text,
      cx,
      cy - aspect.lineSpacingPx,
      cardW - 80,
      4,
      ctxR,
      ctxG,
      ctxB,
    );
  }
  if (nextCue) {
    drawCenteredString(
      nextCue.text,
      cx,
      cy + aspect.lineSpacingPx,
      cardW - 80,
      4,
      ctxR,
      ctxG,
      ctxB,
    );
  }

  if (cue && cue.words.length > 0) {
    const maxLineW = cardW - 80;
    const totalChars =
      cue.words.reduce((s, w) => s + w.word.length, 0) +
      Math.max(0, cue.words.length - 1);
    let scale = Math.max(
      3,
      Math.min(7, Math.floor(maxLineW / Math.max(1, totalChars * 6))),
    );
    const charStep = 6 * scale;
    const charH = 7 * scale;
    const gap = Math.max(charStep, Math.round(scale * 7));
    let totalW =
      cue.words.reduce((s, w) => s + w.word.length * charStep, 0) +
      gap * Math.max(0, cue.words.length - 1);
    while (scale > 2 && totalW > maxLineW) {
      scale--;
      const cs = 6 * scale;
      const gp = Math.max(cs, Math.round(scale * 7));
      totalW =
        cue.words.reduce((s, w) => s + w.word.length * cs, 0) +
        gp * Math.max(0, cue.words.length - 1);
    }
    const finalCharStep = 6 * scale;
    const finalCharH = 7 * scale;
    const finalGap = Math.max(finalCharStep, Math.round(scale * 7));
    let curX = Math.round(cx - totalW / 2);
    const spokenLimit =
      typeof slide.spokenWordsInCue === "number"
        ? slide.spokenWordsInCue
        : slide.activeWordInCue >= 0
          ? slide.activeWordInCue
          : cue.words.length;

    for (let i = 0; i < cue.words.length; i++) {
      const w = cue.words[i]!.word;
      const ww = w.length * finalCharStep - scale;
      const isAct = i === slide.activeWordInCue;
      if (isAct) {
        fillRect(
          curX - 14,
          cy - finalCharH / 2 - 14,
          ww + 28,
          finalCharH + 28,
          accR,
          accG,
          accB,
        );
        fillRect(
          curX - 10,
          cy - finalCharH / 2 - 10,
          ww + 20,
          finalCharH + 20,
          cardR,
          cardG,
          cardB,
        );
      }
      const [wr, wg, wb] = isAct
        ? [accR, accG, accB]
        : i < spokenLimit
          ? [spkR, spkG, spkB]
          : [txtR, txtG, txtB];
      for (let c = 0; c < w.length; c++) {
        drawGlyphChar(
          w[c]!,
          curX + c * finalCharStep,
          Math.round(cy - finalCharH / 2),
          scale,
          wr,
          wg,
          wb,
        );
      }
      curX += w.length * finalCharStep + finalGap;
    }
  }

  // Bottom HUD Progress Bar
  const barW = Math.round(width * 0.64);
  const barX = Math.round(cx - barW / 2);
  const barY = Math.round(height - 96);
  const totalDur = Math.max(1, timeline.totalDurationMs || 1000);
  const progressRatio = Math.min(1, Math.max(0, slide.endMs / totalDur));
  fillRect(barX, barY, barW, 12, hudR, hudG, hudB);
  fillRect(
    barX,
    barY,
    Math.max(8, Math.round(barW * progressRatio)),
    12,
    accR,
    accG,
    accB,
  );

  return buf;
}

/**
 * Builds contiguous, gap-free Read-Along visual slides across `[0, totalDurationMs]`, centering each phrase at
 * `(cx, cy) = (width / 2, height / 2)` and stepping the active word highlight pill across every single word (`wIdx = 0..N-1`)
 * in lockstep with spoken audio so no word is ever skipped.
 */
export function buildReadAlongVisualSlides(
  timeline: PhononReadAlongTimeline,
  totalDurationMs: number,
  minSlideMs = 40,
): ReadAlongVisualSlide[] {
  const safeTotalMs = Math.max(
    100,
    Math.round(totalDurationMs || timeline.totalDurationMs || 1000),
  );
  if (!timeline.cues.length) {
    return [
      {
        slideIndex: 0,
        startMs: 0,
        endMs: safeTotalMs,
        cueIndex: 0,
        activeWordInCue: -1,
        spokenWordsInCue: 0,
      },
    ];
  }

  const rawSlides: Array<{
    startMs: number;
    endMs: number;
    cueIndex: number;
    activeWordInCue: number;
    spokenWordsInCue: number;
  }> = [];

  let cursorMs = 0;
  for (let cIdx = 0; cIdx < timeline.cues.length; cIdx++) {
    const cue = timeline.cues[cIdx]!;
    const nextCue =
      cIdx + 1 < timeline.cues.length ? timeline.cues[cIdx + 1] : undefined;

    for (let wIdx = 0; wIdx < cue.words.length; wIdx++) {
      const wStartObj = cue.words[wIdx]!;
      const wEndObj = wStartObj;
      const nextWordInCue =
        wIdx + 1 < cue.words.length ? cue.words[wIdx + 1] : undefined;

      // If this is the very first word of the video and there is leading pre-roll silence (>= 120ms),
      // display Cue 0 centered at frame 0 in upcoming state until speech actually begins at wStartObj.startMs.
      if (cIdx === 0 && wIdx === 0 && wStartObj.startMs >= 120) {
        rawSlides.push({
          startMs: 0,
          endMs: wStartObj.startMs,
          cueIndex: 0,
          activeWordInCue: -1,
          spokenWordsInCue: 0,
        });
        cursorMs = wStartObj.startMs;
      } else if (wStartObj.startMs > cursorMs) {
        const gapMs = wStartObj.startMs - cursorMs;
        if (gapMs >= 160) {
          // Hold the current cue steady in the center of the screen during acoustic breath/clause pauses
          const holdCueIdx = wIdx === 0 && cIdx > 0 ? cIdx - 1 : cIdx;
          const holdSpoken =
            wIdx === 0 && cIdx > 0
              ? timeline.cues[cIdx - 1]!.words.length
              : wIdx;
          rawSlides.push({
            startMs: cursorMs,
            endMs: wStartObj.startMs,
            cueIndex: holdCueIdx,
            activeWordInCue: -1,
            spokenWordsInCue: holdSpoken,
          });
          cursorMs = wStartObj.startMs;
        }
      }

      const startMs = cursorMs;
      let endMs = Math.max(startMs + minSlideMs, wEndObj.endMs);
      // Bridge small intra-cue consonant transitions (< 160ms) so the highlight pill moves smoothly from word to word without flickering
      if (
        nextWordInCue &&
        nextWordInCue.startMs > endMs &&
        nextWordInCue.startMs - endMs < 160
      ) {
        endMs = nextWordInCue.startMs;
      } else if (
        !nextWordInCue &&
        nextCue &&
        nextCue.startMs > endMs &&
        nextCue.startMs - endMs < 160
      ) {
        endMs = nextCue.startMs;
      }
      rawSlides.push({
        startMs,
        endMs,
        cueIndex: cIdx,
        activeWordInCue: wIdx,
        spokenWordsInCue: wIdx,
      });
      cursorMs = endMs;
    }
  }

  // Ensure every active word slide stays lit for at least 2 video frames (>= 80ms) whenever a neighboring slide in the same cue has surplus duration
  const minVisibleWordMs = Math.max(minSlideMs * 2, 80);
  for (let i = 0; i < rawSlides.length; i++) {
    const cur = rawSlides[i]!;
    if (cur.activeWordInCue < 0) continue;
    const dur = cur.endMs - cur.startMs;
    if (dur >= minVisibleWordMs) continue;
    const needed = minVisibleWordMs - dur;

    const next = i + 1 < rawSlides.length ? rawSlides[i + 1] : undefined;
    if (next && next.cueIndex === cur.cueIndex) {
      const nextDur = next.endMs - next.startMs;
      const takeNext = Math.min(
        needed,
        Math.max(0, nextDur - minVisibleWordMs),
      );
      if (takeNext > 0) {
        cur.endMs += takeNext;
        next.startMs += takeNext;
      }
    }
    const rem = minVisibleWordMs - (cur.endMs - cur.startMs);
    const prev = i > 0 ? rawSlides[i - 1] : undefined;
    if (rem > 0 && prev && prev.cueIndex === cur.cueIndex) {
      const prevDur = prev.endMs - prev.startMs;
      const takePrev = Math.min(rem, Math.max(0, prevDur - minVisibleWordMs));
      if (takePrev > 0) {
        prev.endMs -= takePrev;
        cur.startMs -= takePrev;
      }
    }
  }

  if (cursorMs < safeTotalMs) {
    const lastCueIdx = Math.max(0, timeline.cues.length - 1);
    const lastCueWords = timeline.cues[lastCueIdx]?.words.length ?? 0;
    if (
      rawSlides.length > 0 &&
      safeTotalMs - cursorMs < 160 &&
      rawSlides[rawSlides.length - 1]!.cueIndex === lastCueIdx
    ) {
      rawSlides[rawSlides.length - 1]!.endMs = safeTotalMs;
    } else {
      rawSlides.push({
        startMs: cursorMs,
        endMs: safeTotalMs,
        cueIndex: lastCueIdx,
        activeWordInCue: -1,
        spokenWordsInCue: lastCueWords,
      });
    }
  }

  return rawSlides.map((s, idx) => ({
    slideIndex: idx,
    startMs: s.startMs,
    endMs: Math.max(s.startMs + minSlideMs, s.endMs),
    cueIndex: s.cueIndex,
    activeWordInCue: s.activeWordInCue,
    spokenWordsInCue: s.spokenWordsInCue,
  }));
}

function videoOnlyEncoderArgsForFormat(
  format: "mp4" | "webm" | "mov" | "mkv",
): string[] {
  if (format === "webm") {
    return [
      "-c:v",
      "libvpx-vp9",
      "-b:v",
      "1400k",
      "-deadline",
      "realtime",
      "-cpu-used",
      "6",
      "-row-mt",
      "1",
      "-pix_fmt",
      "yuv420p",
    ];
  }
  return [
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-tune",
    "stillimage",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
  ];
}

function audioOnlyEncoderArgsForVideoFormat(
  format: "mp4" | "webm" | "mov" | "mkv",
  speed: number,
  pitchSemitones = 0,
  sampleRate = 24000,
): string[] {
  const filter = buildAtempoFilter(speed, pitchSemitones, sampleRate);
  const aacBitrate = sampleRate <= 24000 ? "128k" : "192k";
  if (format === "webm") {
    return [...filter, "-c:a", "libopus", "-b:a", "128k"];
  }
  return [...filter, "-c:a", "aac", "-b:a", aacBitrate];
}

const PANGO_SANS_FAMILY =
  "Helvetica Neue, Segoe UI, Noto Sans, DejaVu Sans, Liberation Sans, Arial, Sans";

function loadNativeCairoPangoLibs() {
  const pathDirs =
    process.platform === "win32" && (process.env.PATH ?? process.env.Path)
      ? (process.env.PATH ?? process.env.Path ?? "")
          .split(nodePath.delimiter)
          .filter(Boolean)
      : [];
  const ldLibraryDirs =
    process.platform !== "win32" && process.env.LD_LIBRARY_PATH
      ? process.env.LD_LIBRARY_PATH.split(nodePath.delimiter).filter(Boolean)
      : [];
  const libDirs =
    process.platform === "win32"
      ? [
          "C:\\msys64\\mingw64\\bin",
          "C:\\msys64\\ucrt64\\bin",
          "C:\\msys64\\clangarm64\\bin",
          "C:\\msys64\\clang64\\bin",
          "C:\\tools\\msys64\\mingw64\\bin",
          "C:\\Program Files\\GTK3-Runtime Win64\\bin",
          ...pathDirs,
        ]
      : [
          ...ldLibraryDirs,
          "/opt/homebrew/lib",
          "/usr/local/lib64",
          "/usr/local/lib",
          "/opt/local/lib",
          "/home/linuxbrew/.linuxbrew/lib",
          "/usr/lib/aarch64-linux-gnu",
          "/usr/lib/x86_64-linux-gnu",
          "/lib/aarch64-linux-gnu",
          "/lib/x86_64-linux-gnu",
          "/usr/lib64",
          "/usr/lib",
          "/lib64",
          "/lib",
        ];
  const findLib = (names: string[]): string | null => {
    for (const dir of libDirs) {
      for (const name of names) {
        const full = nodePath.join(dir, name);
        if (existsSync(full)) return full;
      }
    }
    return null;
  };
  try {
    const cairoPath = findLib([
      "libcairo.2.dylib",
      "libcairo.so.2",
      "libcairo-2.dll",
      "cairo-2.dll",
      "cairo.dll",
    ]);
    const pangoPath = findLib([
      "libpango-1.0.0.dylib",
      "libpango-1.0.so.0",
      "libpango-1.0-0.dll",
      "pango-1.0-0.dll",
      "pango-1.0.dll",
    ]);
    const pangocairoPath = findLib([
      "libpangocairo-1.0.0.dylib",
      "libpangocairo-1.0.so.0",
      "libpangocairo-1.0-0.dll",
      "pangocairo-1.0-0.dll",
      "pangocairo-1.0.dll",
    ]);
    const gobjPath = findLib([
      "libgobject-2.0.0.dylib",
      "libgobject-2.0.so.0",
      "libgobject-2.0-0.dll",
      "gobject-2.0-0.dll",
      "gobject-2.0.dll",
    ]);
    if (!cairoPath || !pangoPath || !pangocairoPath || !gobjPath) {
      return null;
    }
    if (process.platform === "win32") {
      const dllDir = nodePath.dirname(cairoPath);
      const curPath = process.env.PATH ?? process.env.Path ?? "";
      if (!curPath.toLowerCase().includes(dllDir.toLowerCase())) {
        const nextPath = `${dllDir}${nodePath.delimiter}${curPath}`;
        process.env.PATH = nextPath;
        process.env.Path = nextPath;
      }
    }
    const cairo = dlopen(cairoPath, {
      cairo_image_surface_create_for_data: {
        args: [FFIType.ptr, FFIType.i32, FFIType.i32, FFIType.i32, FFIType.i32],
        returns: FFIType.ptr,
      },
      cairo_surface_flush: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_surface_mark_dirty: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_surface_destroy: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_create: { args: [FFIType.ptr], returns: FFIType.ptr },
      cairo_destroy: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_pattern_create_radial: {
        args: [
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
        ],
        returns: FFIType.ptr,
      },
      cairo_pattern_add_color_stop_rgb: {
        args: [FFIType.ptr, FFIType.f64, FFIType.f64, FFIType.f64, FFIType.f64],
        returns: FFIType.void,
      },
      cairo_pattern_destroy: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_set_source: {
        args: [FFIType.ptr, FFIType.ptr],
        returns: FFIType.void,
      },
      cairo_set_source_rgba: {
        args: [FFIType.ptr, FFIType.f64, FFIType.f64, FFIType.f64, FFIType.f64],
        returns: FFIType.void,
      },
      cairo_set_line_width: {
        args: [FFIType.ptr, FFIType.f64],
        returns: FFIType.void,
      },
      cairo_move_to: {
        args: [FFIType.ptr, FFIType.f64, FFIType.f64],
        returns: FFIType.void,
      },
      cairo_rectangle: {
        args: [FFIType.ptr, FFIType.f64, FFIType.f64, FFIType.f64, FFIType.f64],
        returns: FFIType.void,
      },
      cairo_new_sub_path: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_arc: {
        args: [
          FFIType.ptr,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
          FFIType.f64,
        ],
        returns: FFIType.void,
      },
      cairo_close_path: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_fill: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_fill_preserve: { args: [FFIType.ptr], returns: FFIType.void },
      cairo_stroke: { args: [FFIType.ptr], returns: FFIType.void },
    });
    const pango = dlopen(pangoPath, {
      pango_font_description_from_string: {
        args: [FFIType.ptr],
        returns: FFIType.ptr,
      },
      pango_font_description_free: {
        args: [FFIType.ptr],
        returns: FFIType.void,
      },
      pango_layout_set_font_description: {
        args: [FFIType.ptr, FFIType.ptr],
        returns: FFIType.void,
      },
      pango_layout_set_text: {
        args: [FFIType.ptr, FFIType.ptr, FFIType.i32],
        returns: FFIType.void,
      },
      pango_layout_get_pixel_size: {
        args: [FFIType.ptr, FFIType.ptr, FFIType.ptr],
        returns: FFIType.void,
      },
    });
    const pangocairo = dlopen(pangocairoPath, {
      pango_cairo_create_layout: {
        args: [FFIType.ptr],
        returns: FFIType.ptr,
      },
      pango_cairo_show_layout: {
        args: [FFIType.ptr, FFIType.ptr],
        returns: FFIType.void,
      },
    });
    const gobj = dlopen(gobjPath, {
      g_object_unref: { args: [FFIType.ptr], returns: FFIType.void },
    });
    return { cairo, pango, pangocairo, gobj };
  } catch {
    return null;
  }
}

let cachedNativeCairoPango:
  ReturnType<typeof loadNativeCairoPangoLibs> | undefined;

function getNativeCairoPangoEngine() {
  if (cachedNativeCairoPango !== undefined) return cachedNativeCairoPango;
  cachedNativeCairoPango = loadNativeCairoPangoLibs();
  return cachedNativeCairoPango;
}

/**
 * Ultra-fast in-process native Cairo + Pango (`bun:ffi`) 3-level delta-band slide renderer (~0.35ms per 1080p slide,
 * ~30x faster than spawning `rsvg-convert` processes and compressing/decompressing PNG files):
 *   - Level 0 (`bgCopy`): Renders the radial gradient background, header pill, center card, and HUD track ONCE.
 *   - Level 1 (`cueCardCopy`): Renders `prevCue` and `nextCue` context lines and measures active cue word layouts ONCE per cue.
 *   - Level 2 (per-word slide): Restores only the ~110px middle active-word band and ~68px HUD band via memory copy,
 *     draws the active word highlight pill + word row + HUD progress bar directly into a reusable 32-bit BGRX `.bmp` buffer.
 */
async function tryRenderSlidesWithNativeCairoPango(params: {
  tmpDir: string;
  timeline: PhononReadAlongTimeline;
  slides: ReadAlongVisualSlide[];
  aspect: PhononVideoAspectInfo;
  videoTheme: PhononVideoTheme;
  voice: string;
  title: string;
  totalDurationMs: number;
  signal?: AbortSignal;
}): Promise<string[] | null> {
  const eng = getNativeCairoPangoEngine();
  if (!eng) return null;

  const {
    tmpDir,
    timeline,
    slides,
    aspect,
    videoTheme,
    voice,
    title,
    totalDurationMs,
    signal,
  } = params;
  const pal =
    READ_ALONG_THEME_PALETTE[videoTheme] ?? READ_ALONG_THEME_PALETTE.midnight;
  const width = aspect.width;
  const height = aspect.height;
  const stride = width * 4;
  const pixelBytes = stride * height;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const prevY = cy - aspect.lineSpacingPx;
  const nextY = cy + aspect.lineSpacingPx;
  const cardMarginX = Math.round(width * 0.055);
  const cardW = width - cardMarginX * 2;
  const cardH = Math.round(aspect.lineSpacingPx * 3.35);
  const cardY = Math.round(cy - cardH / 2);
  const barW = Math.round(width * 0.52);
  const barX = Math.round(cx - barW / 2);
  const barY = height - Math.round(height * 0.09);

  const hex01 = (hex: string): [number, number, number] => {
    const [r, g, b] = parseHexRgb(hex);
    return [r / 255, g / 255, b / 255];
  };
  const [bgInR, bgInG, bgInB] = hex01(pal.bgInner);
  const [bgOutR, bgOutG, bgOutB] = hex01(pal.bgOuter);
  const [cardBgR, cardBgG, cardBgB] = hex01(pal.cardBg);
  const [cardBdR, cardBdG, cardBdB] = hex01(pal.cardBorder);
  const [accR, accG, accB] = hex01(pal.accent);
  const [spkR, spkG, spkB] = hex01(pal.spokenText);
  const [upcR, upcG, upcB] = hex01(pal.upcomingText);
  const [ctxR, ctxG, ctxB] = hex01(pal.contextText);
  const [trkR, trkG, trkB] = hex01(pal.hudTrack);

  const bmpBuf = Buffer.allocUnsafe(54 + pixelBytes);
  bmpBuf.fill(0, 0, 54);
  bmpBuf.write("BM", 0, "ascii");
  bmpBuf.writeUInt32LE(54 + pixelBytes, 2);
  bmpBuf.writeUInt32LE(54, 10);
  bmpBuf.writeUInt32LE(40, 14);
  bmpBuf.writeInt32LE(width, 18);
  bmpBuf.writeInt32LE(-height, 22); // top-down scanlines
  bmpBuf.writeUInt16LE(1, 26);
  bmpBuf.writeUInt16LE(32, 28);
  bmpBuf.writeUInt32LE(pixelBytes, 34);
  const pixelSlice = bmpBuf.subarray(54);

  const { cairo, pango, pangocairo, gobj } = eng;
  const surf = cairo.symbols.cairo_image_surface_create_for_data(
    ptr(pixelSlice),
    1,
    width,
    height,
    stride,
  );
  if (!surf) return null;
  const cr = cairo.symbols.cairo_create(surf);
  if (!cr) {
    cairo.symbols.cairo_surface_destroy(surf);
    return null;
  }
  const layout = pangocairo.symbols.pango_cairo_create_layout(cr);
  if (!layout) {
    cairo.symbols.cairo_destroy(cr);
    cairo.symbols.cairo_surface_destroy(surf);
    return null;
  }
  const wOut = new Int32Array(1);
  const hOut = new Int32Array(1);
  type FontPtr = NonNullable<
    ReturnType<typeof pango.symbols.pango_font_description_from_string>
  >;
  const fontCache = new Map<string, FontPtr>();

  const getFont = (desc: string): FontPtr => {
    let f = fontCache.get(desc);
    if (!f) {
      const b = Buffer.from(`${desc}\0`);
      f = pango.symbols.pango_font_description_from_string(ptr(b))!;
      fontCache.set(desc, f);
    }
    return f;
  };

  const roundedRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) => {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    cairo.symbols.cairo_new_sub_path(cr);
    cairo.symbols.cairo_arc(cr, x + w - rad, y + rad, rad, -Math.PI / 2, 0);
    cairo.symbols.cairo_arc(cr, x + w - rad, y + h - rad, rad, 0, Math.PI / 2);
    cairo.symbols.cairo_arc(
      cr,
      x + rad,
      y + h - rad,
      rad,
      Math.PI / 2,
      Math.PI,
    );
    cairo.symbols.cairo_arc(cr, x + rad, y + rad, rad, Math.PI, 1.5 * Math.PI);
    cairo.symbols.cairo_close_path(cr);
  };

  const drawCenteredText = (
    txt: string,
    tx: number,
    ty: number,
    fontDesc: string,
    r: number,
    g: number,
    b: number,
    a: number,
  ) => {
    if (!txt) return;
    pango.symbols.pango_layout_set_font_description(layout, getFont(fontDesc));
    const tb = Buffer.from(txt);
    pango.symbols.pango_layout_set_text(layout, ptr(tb), tb.length);
    pango.symbols.pango_layout_get_pixel_size(layout, ptr(wOut), ptr(hOut));
    cairo.symbols.cairo_set_source_rgba(cr, r, g, b, a);
    cairo.symbols.cairo_move_to(
      cr,
      Math.round(tx - wOut[0]! / 2),
      Math.round(ty - hOut[0]! / 2),
    );
    pangocairo.symbols.pango_cairo_show_layout(cr, layout);
  };

  try {
    // Level 0: Render static background + header pill + center teleprompter card + HUD track ONCE
    const gradRadius = Math.max(width, height) * 0.72;
    const pat = cairo.symbols.cairo_pattern_create_radial(
      cx,
      cy,
      0,
      cx,
      cy,
      gradRadius,
    )!;
    cairo.symbols.cairo_pattern_add_color_stop_rgb(pat, 0, bgInR, bgInG, bgInB);
    cairo.symbols.cairo_pattern_add_color_stop_rgb(
      pat,
      1,
      bgOutR,
      bgOutG,
      bgOutB,
    );
    cairo.symbols.cairo_set_source(cr, pat);
    cairo.symbols.cairo_rectangle(cr, 0, 0, width, height);
    cairo.symbols.cairo_fill(cr);
    cairo.symbols.cairo_pattern_destroy(pat);

    const headerText = `${title.trim().slice(0, 56) || "Ollama Phonon Read-Along"}  •  Voice: ${voice.trim() || "Zoey"}  •  Follow Along`;
    const headerPillW = Math.min(
      width - 120,
      Math.max(
        480,
        Math.round(headerText.length * aspect.headerFontSize * 0.56),
      ),
    );
    const headerPillH = Math.round(aspect.headerFontSize * 1.95);
    const headerY = Math.round(height * 0.058);
    roundedRect(
      Math.round(cx - headerPillW / 2),
      Math.round(headerY - headerPillH / 2),
      headerPillW,
      headerPillH,
      Math.round(headerPillH / 2),
    );
    cairo.symbols.cairo_set_source_rgba(cr, cardBgR, cardBgG, cardBgB, 0.88);
    cairo.symbols.cairo_fill_preserve(cr);
    cairo.symbols.cairo_set_source_rgba(cr, accR, accG, accB, 0.38);
    cairo.symbols.cairo_set_line_width(cr, 1.5);
    cairo.symbols.cairo_stroke(cr);
    drawCenteredText(
      headerText,
      cx,
      headerY,
      `${PANGO_SANS_FAMILY} Bold ${Math.max(14, Math.round(aspect.headerFontSize * 0.74))}px`,
      accR,
      accG,
      accB,
      1.0,
    );

    roundedRect(cardMarginX, cardY, cardW, cardH, 32);
    cairo.symbols.cairo_set_source_rgba(cr, cardBgR, cardBgG, cardBgB, 0.74);
    cairo.symbols.cairo_fill_preserve(cr);
    cairo.symbols.cairo_set_source_rgba(cr, cardBdR, cardBdG, cardBdB, 0.6);
    cairo.symbols.cairo_set_line_width(cr, 2.0);
    cairo.symbols.cairo_stroke(cr);

    roundedRect(barX, barY, barW, 12, 6);
    cairo.symbols.cairo_set_source_rgba(cr, trkR, trkG, trkB, 1.0);
    cairo.symbols.cairo_fill(cr);

    cairo.symbols.cairo_surface_flush(surf);
    const bgCopy = Buffer.from(pixelSlice);
    const cueCardCopy = Buffer.from(pixelSlice);

    const cardBandY0 = Math.max(0, cardY - 4);
    const cardBandY1 = Math.min(height, cardY + cardH + 4);
    const midBandY0 = Math.max(0, cy - Math.round(aspect.fontSize * 0.95));
    const midBandY1 = Math.min(height, cy + Math.round(aspect.fontSize * 0.95));
    const hudBandY0 = Math.max(0, barY - 4);
    const hudBandY1 = Math.min(height, barY + 64);

    const totalCues = Math.max(1, timeline.cues.length);
    const totClock = formatSecClock(totalDurationMs / 1000);
    const hudFontDesc = `${PANGO_SANS_FAMILY} Bold ${Math.max(14, Math.round((aspect.headerFontSize - 4) * 0.74))}px`;

    let renderedCueIdx = -1;
    let cueFontDesc = "";
    let cueWordBuffers: Buffer[] = [];
    let cueWordWidths: number[] = [];
    let cueWordHeights: number[] = [];
    let cueWordXs: number[] = [];
    let cueFontPx = aspect.fontSize;

    const slideFiles = new Array<string>(slides.length);

    for (let idx = 0; idx < slides.length; idx++) {
      if (signal?.aborted) throw new Error("Cancelled");
      const slide = slides[idx]!;
      const cueIdx = Math.max(0, Math.min(totalCues - 1, slide.cueIndex));
      const cue = timeline.cues[cueIdx];

      // Level 1: Re-render context lines (`prevCue` & `nextCue`) and measure words ONLY when `cueIdx` changes
      if (cueIdx !== renderedCueIdx) {
        renderedCueIdx = cueIdx;
        bgCopy.copy(
          pixelSlice,
          cardBandY0 * stride,
          cardBandY0 * stride,
          cardBandY1 * stride,
        );
        cairo.symbols.cairo_surface_mark_dirty(surf);

        const prevCue = cueIdx > 0 ? timeline.cues[cueIdx - 1] : undefined;
        const nextCue =
          cueIdx + 1 < timeline.cues.length
            ? timeline.cues[cueIdx + 1]
            : undefined;
        const fitCtxFont = (txt: string) => {
          const rawW = measureWordAdvancePx(txt, aspect.contextFontSize);
          const sc = Math.min(1, (cardW - 100) / Math.max(1, rawW));
          const px = Math.max(
            15,
            Math.round(aspect.contextFontSize * sc * 0.75),
          );
          return `${PANGO_SANS_FAMILY} Medium ${px}px`;
        };
        if (prevCue) {
          drawCenteredText(
            prevCue.text,
            cx,
            prevY,
            fitCtxFont(prevCue.text),
            ctxR,
            ctxG,
            ctxB,
            0.78,
          );
        }
        if (nextCue) {
          drawCenteredText(
            nextCue.text,
            cx,
            nextY,
            fitCtxFont(nextCue.text),
            ctxR,
            ctxG,
            ctxB,
            0.78,
          );
        }
        cairo.symbols.cairo_surface_flush(surf);
        pixelSlice.copy(
          cueCardCopy,
          cardBandY0 * stride,
          cardBandY0 * stride,
          cardBandY1 * stride,
        );

        cueWordBuffers = [];
        cueWordWidths = [];
        cueWordHeights = [];
        cueWordXs = [];
        if (cue && cue.words.length > 0) {
          const rawWidths = cue.words.map((w) =>
            measureWordAdvancePx(w.word, aspect.fontSize),
          );
          const rawGap = aspect.fontSize * 0.34;
          const rawTotal =
            rawWidths.reduce((a, b) => a + b, 0) +
            rawGap * Math.max(0, cue.words.length - 1);
          const maxLineW = cardW - Math.round(aspect.fontSize * 1.8);
          const scale = Math.min(1, maxLineW / Math.max(1, rawTotal));
          cueFontPx = Math.max(20, Math.round(aspect.fontSize * scale * 0.76));
          cueFontDesc = `${PANGO_SANS_FAMILY} Bold ${cueFontPx}px`;
          pango.symbols.pango_layout_set_font_description(
            layout,
            getFont(cueFontDesc),
          );

          for (const wObj of cue.words) {
            const tb = Buffer.from(wObj.word);
            cueWordBuffers.push(tb);
            pango.symbols.pango_layout_set_text(layout, ptr(tb), tb.length);
            pango.symbols.pango_layout_get_pixel_size(
              layout,
              ptr(wOut),
              ptr(hOut),
            );
            cueWordWidths.push(wOut[0]!);
            cueWordHeights.push(hOut[0]!);
          }
          const gap = Math.max(10, Math.round(cueFontPx * 0.42));
          let totalW =
            cueWordWidths.reduce((a, b) => a + b, 0) +
            gap * Math.max(0, cue.words.length - 1);
          if (totalW > maxLineW) {
            const shrink = maxLineW / totalW;
            cueFontPx = Math.max(18, Math.floor(cueFontPx * shrink));
            cueFontDesc = `${PANGO_SANS_FAMILY} Bold ${cueFontPx}px`;
            pango.symbols.pango_layout_set_font_description(
              layout,
              getFont(cueFontDesc),
            );
            cueWordWidths = [];
            cueWordHeights = [];
            for (const tb of cueWordBuffers) {
              pango.symbols.pango_layout_set_text(layout, ptr(tb), tb.length);
              pango.symbols.pango_layout_get_pixel_size(
                layout,
                ptr(wOut),
                ptr(hOut),
              );
              cueWordWidths.push(wOut[0]!);
              cueWordHeights.push(hOut[0]!);
            }
            totalW =
              cueWordWidths.reduce((a, b) => a + b, 0) +
              gap * Math.max(0, cue.words.length - 1);
          }
          let curX = Math.round(cx - totalW / 2);
          for (let i = 0; i < cue.words.length; i++) {
            cueWordXs.push(curX);
            curX += cueWordWidths[i]! + gap;
          }
        }
      } else {
        // Level 2: Restore only the ~110px active word band from `cueCardCopy`
        cueCardCopy.copy(
          pixelSlice,
          midBandY0 * stride,
          midBandY0 * stride,
          midBandY1 * stride,
        );
      }

      // Restore the ~68px HUD band from `bgCopy`
      bgCopy.copy(
        pixelSlice,
        hudBandY0 * stride,
        hudBandY0 * stride,
        hudBandY1 * stride,
      );
      cairo.symbols.cairo_surface_mark_dirty(surf);

      if (cue && cueWordBuffers.length > 0) {
        const activeIdx = slide.activeWordInCue;
        const spokenLimit =
          typeof slide.spokenWordsInCue === "number"
            ? slide.spokenWordsInCue
            : activeIdx >= 0
              ? activeIdx
              : cueWordBuffers.length;

        if (activeIdx >= 0 && activeIdx < cueWordBuffers.length) {
          const wx = cueWordXs[activeIdx]!;
          const ww = cueWordWidths[activeIdx]!;
          const wh = cueWordHeights[activeIdx]!;
          const padX = Math.max(8, Math.round(cueFontPx * 0.28));
          const pillW = ww + padX * 2;
          const pillH = Math.round(wh * 1.28);
          roundedRect(
            wx - padX,
            Math.round(cy - pillH / 2),
            pillW,
            pillH,
            Math.round(pillH * 0.3),
          );
          cairo.symbols.cairo_set_source_rgba(cr, accR, accG, accB, 0.24);
          cairo.symbols.cairo_fill_preserve(cr);
          cairo.symbols.cairo_set_source_rgba(cr, accR, accG, accB, 1.0);
          cairo.symbols.cairo_set_line_width(cr, 2.5);
          cairo.symbols.cairo_stroke(cr);
        }

        pango.symbols.pango_layout_set_font_description(
          layout,
          getFont(cueFontDesc),
        );
        for (let i = 0; i < cueWordBuffers.length; i++) {
          const tb = cueWordBuffers[i]!;
          const wx = cueWordXs[i]!;
          const wh = cueWordHeights[i]!;
          pango.symbols.pango_layout_set_text(layout, ptr(tb), tb.length);
          if (i === activeIdx) {
            cairo.symbols.cairo_set_source_rgba(cr, accR, accG, accB, 1.0);
          } else if (i < spokenLimit) {
            cairo.symbols.cairo_set_source_rgba(cr, spkR, spkG, spkB, 1.0);
          } else {
            cairo.symbols.cairo_set_source_rgba(cr, upcR, upcG, upcB, 1.0);
          }
          cairo.symbols.cairo_move_to(cr, wx, Math.round(cy - wh / 2));
          pangocairo.symbols.pango_cairo_show_layout(cr, layout);
        }
      }

      const progressRatio = Math.min(
        1,
        Math.max(0, slide.endMs / Math.max(1, totalDurationMs)),
      );
      const pct = Math.round(progressRatio * 100);
      const fillW = Math.max(8, Math.round(barW * progressRatio));
      roundedRect(barX, barY, fillW, 12, 6);
      cairo.symbols.cairo_set_source_rgba(cr, accR, accG, accB, 1.0);
      cairo.symbols.cairo_fill(cr);

      const curClock = formatSecClock(slide.endMs / 1000);
      const hudLabel = `${pct}%   •   Line ${cueIdx + 1} of ${totalCues}   •   ${curClock} / ${totClock}`;
      drawCenteredText(
        hudLabel,
        cx,
        barY + 38,
        hudFontDesc,
        spkR,
        spkG,
        spkB,
        0.88,
      );

      cairo.symbols.cairo_surface_flush(surf);

      const outImgName = `slide_${String(idx).padStart(4, "0")}.bmp`;
      await fsp.writeFile(nodePath.join(tmpDir, outImgName), bmpBuf);
      slideFiles[idx] = outImgName;
    }

    return slideFiles;
  } finally {
    for (const f of fontCache.values()) {
      pango.symbols.pango_font_description_free(f);
    }
    gobj.symbols.g_object_unref(layout);
    cairo.symbols.cairo_destroy(cr);
    cairo.symbols.cairo_surface_destroy(surf);
  }
}

/**
 * Renders a centered Read-Along Video (`.mp4`, `.webm`, `.mov`, `.mkv`) with burned-in middle-of-screen text and
 * word-by-word highlight pills across all CPU cores, even when the system `ffmpeg` lacks `libass` or `libfreetype`:
 *   1. Uses the in-process native Cairo + Pango (`bun:ffi`) 3-level delta-band renderer (~0.35ms per slide, zero
 *      subprocess spawning and zero PNG compression overhead), falling back to multi-core `rsvg-convert` or the
 *      pure-TypeScript 24-bit `.bmp` generator if Cairo/Pango shared libraries are unavailable.
 *   2. Encodes video segments concurrently across multiple parallel `ffmpeg` worker processes locked to the exact
 *      frame grid (`-vf fps=<fps> -frames:v <shardFrames>`), cleans up each shard's slide files immediately,
 *      concatenates losslessly (`-c:v copy`), and muxes with `stitched.wav`.
 */
export async function renderBurnedInReadAlongVideoParallel(params: {
  ctx: FmContext;
  ffmpegExe: string;
  tmpDir: string;
  timeline: PhononReadAlongTimeline;
  format: "mp4" | "webm" | "mov" | "mkv";
  aspectRatio: PhononVideoAspect;
  videoTheme: PhononVideoTheme;
  voice: string;
  title: string;
  speed: number;
  pitch: number;
  sampleRate: number;
  expectedDurationSec: number;
  hasSrtFile: boolean;
  signal?: AbortSignal;
  onStageLog?: (line: string) => void;
  runFfmpegWithAbort: (
    ffArgs: string[],
    cwd?: string,
  ) => Promise<{ outText: string; errText: string; exitCode: number | null }>;
}): Promise<{ outText: string; errText: string; exitCode: number | null }> {
  const {
    ctx,
    tmpDir,
    timeline,
    format,
    aspectRatio,
    videoTheme,
    voice,
    title,
    speed,
    pitch,
    sampleRate,
    expectedDurationSec,
    hasSrtFile,
    signal,
    onStageLog,
    runFfmpegWithAbort,
  } = params;

  const aspect = VIDEO_ASPECT_INFO[aspectRatio] ?? VIDEO_ASPECT_INFO["16:9"];
  const fps = expectedDurationSec > 300 ? 20 : 25;
  const minSlideMs = Math.round(1000 / fps);
  const totalDurationMs = Math.max(
    200,
    Math.round(expectedDurationSec * 1000),
    timeline.totalDurationMs,
  );
  const slides = buildReadAlongVisualSlides(
    timeline,
    totalDurationMs,
    minSlideMs,
  );
  const cpuCount = Math.max(
    2,
    typeof availableParallelism === "function"
      ? availableParallelism()
      : cpus().length || 4,
  );

  // 1. Fast path: In-process native Cairo + Pango (`bun:ffi`) 3-level delta-band rasterizer (~30x faster than spawning rsvg-convert)
  const nativeSlideFiles = await tryRenderSlidesWithNativeCairoPango({
    tmpDir,
    timeline,
    slides,
    aspect,
    videoTheme,
    voice,
    title,
    totalDurationMs,
    signal,
  });

  const rsvgExe = nativeSlideFiles
    ? null
    : findExecutable(
        ctx.platform,
        ["rsvg-convert"],
        [...searchDirs(ctx), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"],
      );
  const env = buildExecEnv(ctx);
  const fallbackSlideExt = rsvgExe ? "png" : "bmp";

  const rasterizeSlideRange = async (
    startIdx: number,
    endIdx: number,
  ): Promise<string[]> => {
    if (nativeSlideFiles) {
      return nativeSlideFiles.slice(startIdx, endIdx);
    }
    const count = Math.max(0, endIdx - startIdx);
    if (count === 0) return [];
    const outNames = new Array<string>(count);
    let cursor = startIdx;
    const concurrency = Math.min(count, Math.max(2, cpuCount));
    const worker = async () => {
      while (true) {
        if (signal?.aborted) throw new Error("Cancelled");
        const idx = cursor++;
        if (idx >= endIdx) break;
        const slide = slides[idx]!;
        const baseName = `slide_${String(idx).padStart(4, "0")}`;
        const outImgName = `${baseName}.${fallbackSlideExt}`;
        const outImgPath = nodePath.join(tmpDir, outImgName);

        if (rsvgExe) {
          const svgPath = nodePath.join(tmpDir, `${baseName}.svg`);
          const svgContent = buildReadAlongSlideSvg({
            timeline,
            slide,
            aspect,
            videoTheme,
            voice,
            title,
            totalDurationMs,
          });
          await fsp.writeFile(svgPath, svgContent, "utf8");
          const proc = Bun.spawn([rsvgExe, "-o", outImgPath, svgPath], {
            stdout: "ignore",
            stderr: "ignore",
            stdin: "ignore",
            env,
          });
          const code = await proc.exited;
          await fsp.rm(svgPath, { force: true }).catch(() => {});
          if (code !== 0 || !existsSync(outImgPath)) {
            const bmpName = `${baseName}.bmp`;
            const bmpPath = nodePath.join(tmpDir, bmpName);
            await fsp.writeFile(
              bmpPath,
              buildReadAlongSlideBmpFallback({
                timeline,
                slide,
                aspect,
                videoTheme,
              }),
            );
            outNames[idx - startIdx] = bmpName;
            continue;
          }
        } else {
          await fsp.writeFile(
            outImgPath,
            buildReadAlongSlideBmpFallback({
              timeline,
              slide,
              aspect,
              videoTheme,
            }),
          );
        }
        outNames[idx - startIdx] = outImgName;
      }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return outNames;
  };

  const cleanupSlideFiles = async (names: string[], extra: string[] = []) => {
    await Promise.all(
      [...names, ...extra].map((name) =>
        fsp.rm(nodePath.join(tmpDir, name), { force: true }).catch(() => {}),
      ),
    );
  };

  // 2. Lock slide durations onto an integer constant-frame-rate grid (1/25 = 0.04s or 1/20 = 0.05s) so video and audio have zero drift
  const totalFrames = Math.max(
    slides.length,
    Math.round((totalDurationMs / 1000) * fps),
  );
  let curFrame = 0;
  const frameSlides: Array<{
    slideIdx: number;
    frames: number;
    durationSec: number;
  }> = [];

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i]!;
    const remainingAfter = slides.length - 1 - i;
    const maxEndFrame = Math.max(curFrame + 1, totalFrames - remainingAfter);
    const idealEndFrame =
      i === slides.length - 1
        ? totalFrames
        : Math.round((s.endMs / 1000) * fps);
    const targetEndFrame = Math.max(
      curFrame + 1,
      Math.min(maxEndFrame, idealEndFrame),
    );
    const frames = Math.max(1, targetEndFrame - curFrame);
    curFrame += frames;
    frameSlides.push({
      slideIdx: i,
      frames,
      durationSec: frames / fps,
    });
  }

  // 3. Multi-segment parallel video encoding with bounded temporary slide spooling (max ~24 slides per shard, unlinked immediately after encode)
  const MAX_SPOOL_SLIDES_PER_SHARD = 24;
  const baseShards =
    frameSlides.length >= 6
      ? Math.min(
          8,
          Math.max(
            2,
            Math.min(
              Math.floor(cpuCount / 2),
              Math.ceil(frameSlides.length / 3),
            ),
          ),
        )
      : 1;
  const numShards =
    frameSlides.length > MAX_SPOOL_SLIDES_PER_SHARD
      ? Math.max(
          baseShards,
          Math.ceil(frameSlides.length / MAX_SPOOL_SLIDES_PER_SHARD),
        )
      : baseShards;

  const canEmbedSoftSubs =
    hasSrtFile && (format === "mp4" || format === "mov" || format === "mkv");
  const subCodec = format === "mkv" ? "srt" : "mov_text";

  if (numShards === 1) {
    if (!nativeSlideFiles) {
      onStageLog?.(
        `Rendering ${slides.length} centered Read-Along slides across ${Math.min(slides.length, Math.max(2, cpuCount))} CPU cores…`,
      );
    }
    const renderedNames = await rasterizeSlideRange(0, frameSlides.length);
    try {
      const concatLines = ["ffconcat version 1.0"];
      for (let i = 0; i < frameSlides.length; i++) {
        const fs = frameSlides[i]!;
        const dur =
          i === frameSlides.length - 1
            ? fs.durationSec + 1 / fps
            : fs.durationSec;
        concatLines.push(`file '${renderedNames[i]!}'`);
        concatLines.push(`duration ${dur.toFixed(6)}`);
      }
      concatLines.push(
        `file '${renderedNames[renderedNames.length - 1]!}'`,
        "",
      );
      await fsp.writeFile(
        nodePath.join(tmpDir, "concat_0.txt"),
        concatLines.join("\n"),
        "utf8",
      );

      const singleArgs = [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        "concat_0.txt",
        "-i",
        "stitched.wav",
        ...(canEmbedSoftSubs
          ? [
              "-i",
              "subtitles.srt",
              "-map",
              "0:v:0",
              "-map",
              "1:a:0",
              "-map",
              "2:s:0",
            ]
          : ["-map", "0:v:0", "-map", "1:a:0"]),
        "-vf",
        `fps=${fps}`,
        "-frames:v",
        String(curFrame),
        "-threads",
        "0",
        ...videoOnlyEncoderArgsForFormat(format),
        ...audioOnlyEncoderArgsForVideoFormat(format, speed, pitch, sampleRate),
        ...(canEmbedSoftSubs
          ? [
              "-c:s",
              subCodec,
              "-metadata:s:s:0",
              "language=eng",
              "-disposition:s:0",
              "0",
            ]
          : []),
        ...(format === "mp4" || format === "mov"
          ? ["-movflags", "+faststart"]
          : []),
        `out.${format}`,
      ];
      return await runFfmpegWithAbort(singleArgs, tmpDir);
    } finally {
      await cleanupSlideFiles(renderedNames, ["concat_0.txt"]);
    }
  }

  onStageLog?.(
    `Encoding ${format.toUpperCase()} video across ${numShards} bounded encoder shards…`,
  );
  const shardSize = Math.ceil(frameSlides.length / numShards);
  const shardSpecs: Array<{
    shardIdx: number;
    startIdx: number;
    endIdx: number;
    segFileName: string;
    concatFileName: string;
    shardFrames: number;
  }> = [];

  for (let sIdx = 0; sIdx < numShards; sIdx++) {
    const startIdx = sIdx * shardSize;
    const endIdx = Math.min(frameSlides.length, (sIdx + 1) * shardSize);
    const slice = frameSlides.slice(startIdx, endIdx);
    if (!slice.length) continue;
    const shardFrames = slice.reduce((sum, item) => sum + item.frames, 0);
    shardSpecs.push({
      shardIdx: sIdx,
      startIdx,
      endIdx,
      segFileName: `seg_${sIdx}.${format}`,
      concatFileName: `concat_${sIdx}.txt`,
      shardFrames,
    });
  }

  const maxActiveShards = Math.min(
    shardSpecs.length,
    Math.max(2, Math.min(4, Math.floor(cpuCount / 2))),
  );
  const threadsPerShard = Math.max(
    1,
    Math.floor(cpuCount / Math.max(1, maxActiveShards)),
  );
  const shardResults = new Array<
    Awaited<ReturnType<typeof runFfmpegWithAbort>>
  >(shardSpecs.length);
  let nextShardCursor = 0;

  const shardWorker = async () => {
    while (true) {
      if (signal?.aborted) throw new Error("Cancelled");
      const idx = nextShardCursor++;
      if (idx >= shardSpecs.length) break;
      const spec = shardSpecs[idx]!;
      const renderedNames = await rasterizeSlideRange(
        spec.startIdx,
        spec.endIdx,
      );
      try {
        const slice = frameSlides.slice(spec.startIdx, spec.endIdx);
        const concatLines = ["ffconcat version 1.0"];
        for (let i = 0; i < slice.length; i++) {
          const fs = slice[i]!;
          const dur =
            i === slice.length - 1 ? fs.durationSec + 1 / fps : fs.durationSec;
          concatLines.push(`file '${renderedNames[i]!}'`);
          concatLines.push(`duration ${dur.toFixed(6)}`);
        }
        concatLines.push(
          `file '${renderedNames[renderedNames.length - 1]!}'`,
          "",
        );
        await fsp.writeFile(
          nodePath.join(tmpDir, spec.concatFileName),
          concatLines.join("\n"),
          "utf8",
        );
        shardResults[idx] = await runFfmpegWithAbort(
          [
            "-hide_banner",
            "-nostdin",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            spec.concatFileName,
            "-vf",
            `fps=${fps}`,
            "-frames:v",
            String(spec.shardFrames),
            "-threads",
            String(threadsPerShard),
            "-an",
            ...videoOnlyEncoderArgsForFormat(format),
            spec.segFileName,
          ],
          tmpDir,
        );
      } finally {
        await cleanupSlideFiles(renderedNames, [spec.concatFileName]);
      }
    }
  };

  await Promise.all(
    Array.from({ length: maxActiveShards }, () => shardWorker()),
  );

  for (let i = 0; i < shardResults.length; i++) {
    const r = shardResults[i]!;
    const segPath = nodePath.join(tmpDir, shardSpecs[i]!.segFileName);
    if (r.exitCode !== 0 || !existsSync(segPath)) {
      return r;
    }
  }

  const segListContent = `ffconcat version 1.0\n${shardSpecs.map((s) => `file '${s.segFileName}'`).join("\n")}\n`;
  await fsp.writeFile(
    nodePath.join(tmpDir, "seg_list.txt"),
    segListContent,
    "utf8",
  );

  const muxArgs = [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    "seg_list.txt",
    "-i",
    "stitched.wav",
    ...(canEmbedSoftSubs
      ? [
          "-i",
          "subtitles.srt",
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-map",
          "2:s:0",
        ]
      : ["-map", "0:v:0", "-map", "1:a:0"]),
    "-c:v",
    "copy",
    ...audioOnlyEncoderArgsForVideoFormat(format, speed, pitch, sampleRate),
    ...(canEmbedSoftSubs
      ? [
          "-c:s",
          subCodec,
          "-metadata:s:s:0",
          "language=eng",
          "-disposition:s:0",
          "0",
        ]
      : []),
    ...(format === "mp4" || format === "mov"
      ? ["-movflags", "+faststart"]
      : []),
    `out.${format}`,
  ];
  return runFfmpegWithAbort(muxArgs, tmpDir);
}
