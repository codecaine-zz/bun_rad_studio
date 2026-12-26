/**
 * Codecaine File Manager v1.6.15 — macOS Visual Master Class Production Engine
 *
 * ZERO reused video clips or cached assets from previous tutorials.
 * Every audio segment is freshly synthesized locally by AI Russell (`ollama run phonon --voice Russell`),
 * and every live scene is freshly recorded against Codecaine File Manager v1.6.15 inside an isolated
 * `/private/tmp/cfm_mc_v1615_w<W>` macOS sandbox with `SCREENSHOT_MODE=1`.
 *
 * Phases:
 *   list                       Show all chapters and step counts
 *   audio [ids...]             Synthesize 100% fresh AI Russell narration WAVs (cached within THIS project)
 *   record [ids...] [--workers N]  Record live macOS UI chapters (parallel isolated workers)
 *   build                      Render cards + 108px bottom HUD, composite MP4, chapters, SRT/VTT, thumbnail & docs
 *   verify                     Run ffprobe stream/chapter audit + extract composite inspection frames
 *   all [--workers N]          Run audio, record, build, and verify end-to-end
 */
import { createHash } from "crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { Cdp, sleep } from "./cdp_recorder";
import { seedDemoWorkspace } from "./demo_workspace";
import { FFMPEG, FFPROBE, fmtTime } from "./video_pipeline";
import {
  createWavHeader,
  parseWavPcm,
  splitTextForPhonon,
} from "../../src/features/filemanager/fmPhonon";
import {
  MASTER_CUSTOM_THEMES,
  getMasterCustomThemeExports,
  getMasterCustomThemesPackJson,
  getMasterCustomThemesPackShareCode,
} from "../../src/features/filemanager/fmMasterCustomThemes";

export const APP_VER = "v1.6.16";
export const VIEW_W = 1920;
export const VIEW_H = 972;
export const HUD_H = 108;

export const ROOT = process.cwd();
export const PROD_DIR = join(ROOT, "youtube_production");
export const PROJ_DIR = join(PROD_DIR, "cfm_masterclass_v1616");
export const AUDIO_DIR = join(PROJ_DIR, "audio");
export const LIVE_DIR = join(PROJ_DIR, "live");
export const TIMELINE_DIR = join(PROJ_DIR, "timelines");
export const SEG_DIR = join(PROJ_DIR, "segments");
export const ASSETS_DIR = join(PROJ_DIR, "assets");
export const QA_DIR = join(PROJ_DIR, "qa_frames");

export const FINAL_MP4 = join(
  PROD_DIR,
  "codecaine_file_manager_v1616_macos_masterclass_1080p.mp4",
);
export const FINAL_THUMB = join(
  PROD_DIR,
  "codecaine_file_manager_v1616_macos_masterclass_thumbnail.png",
);
export const FINAL_SRT = join(
  PROD_DIR,
  "codecaine_file_manager_v1616_macos_masterclass.srt",
);
export const FINAL_VTT = join(
  PROD_DIR,
  "codecaine_file_manager_v1616_macos_masterclass.vtt",
);
export const NOTES_MD = join(
  PROD_DIR,
  "CODECAINE_FILE_MANAGER_V1616_MACOS_MASTERCLASS_YOUTUBE_NOTES.md",
);
export const GUIDE_MD = join(
  PROD_DIR,
  "CODECAINE_FILE_MANAGER_V1616_MACOS_VISUAL_GUIDE.md",
);

export const HOME_PLACEHOLDER = "<HOME>";

export interface MasterWorld {
  workerId: number;
  rootDir: string;
  home: string;
  data: string;
  grave: string;
  zdot: string;
  put: (rel: string, body: string) => void;
}

export interface MasterDo {
  c: Cdp;
  world: MasterWorld;
  baseUrl: string;
  click: (
    selector: string,
    opts?: { ms?: number; pause?: number; dx?: number; dy?: number },
  ) => Promise<boolean>;
  dblclick: (
    selector: string,
    opts?: { ms?: number; pause?: number },
  ) => Promise<boolean>;
  rclick: (
    selector: string,
    opts?: { ms?: number; pause?: number },
  ) => Promise<boolean>;
  hover: (selector: string, ms?: number) => Promise<void>;
  type: (text: string, perChar?: number) => Promise<void>;
  key: (combo: string, label?: string) => Promise<void>;
  scroll: (selector: string, dy: number, steps?: number) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  waitFor: (selector: string, ms?: number) => Promise<boolean>;
  menu: (text: string, opts?: { pause?: number }) => Promise<boolean>;
  row: (
    name: string,
    how?: "click" | "dblclick" | "rclick" | "hover",
    opts?: { pause?: number; extend?: "ctrl" | "shift" },
  ) => Promise<void>;
  dialog: (text: string, opts?: { pause?: number }) => Promise<boolean>;
  clickToolbar: (toolId: string, overflowLabel: string) => Promise<boolean>;
  openPowerTab: (tabId: string, opts?: Record<string, any>) => Promise<void>;
  spotlight: (selector: string, label?: string) => Promise<void>;
  clearSpotlight: () => Promise<void>;
  showShortcut: (keys: string[]) => Promise<void>;
  closeModals: () => Promise<void>;
  scrubPrivacyDom: () => Promise<void>;
  qa: (filename: string) => Promise<void>;
  eval: <T = any>(expr: string) => Promise<T>;
  stepStartMs?: number;
  stepIntroMs?: number;
}

export interface DemoSpeechSpec {
  voice: string;
  text: string;
  pauseBeforeSec?: number;
}

export interface MasterStep {
  id: string;
  title: string;
  detail: string;
  keycaps?: string[];
  say: string;
  demoSpeech?: DemoSpeechSpec;
  leadMs?: number;
  holdMs?: number;
  qaShot?: string;
  act?: (d: MasterDo) => Promise<void>;
}

export interface MasterChapter {
  id: string;
  num: number;
  badge: string;
  title: string;
  subtitle: string;
  pills: string[];
  keycaps: string[];
  kind: "title_card" | "live" | "outro_card";
  startPath?: string;
  startView?: string;
  urlQuery?: string;
  welcome?: boolean;
  themePalette?: string;
  setup?: (w: MasterWorld) => void;
  before?: (d: MasterDo) => Promise<void>;
  steps: MasterStep[];
}

export interface StepTiming {
  id: string;
  title: string;
  detail: string;
  keycaps: string[];
  say: string;
  start: number;
  end: number;
  qaShot?: string;
}

export interface ChapterTimeline {
  id: string;
  num: number;
  badge: string;
  title: string;
  subtitle: string;
  kind: MasterChapter["kind"];
  clip: string;
  seconds: number;
  steps: StepTiming[];
}

const esc = (s: string): string =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function runCmd(args: string[], opts: { cwd?: string } = {}): string {
  const res = Bun.spawnSync(args, {
    cwd: opts.cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (res.exitCode !== 0) {
    throw new Error(
      `${args[0]} failed (${res.exitCode}):\n${res.stderr.toString().slice(-3000)}`,
    );
  }
  return res.stdout.toString();
}

export function mediaDuration(file: string): number {
  const v = Number(
    runCmd([
      FFPROBE,
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      file,
    ]).trim(),
  );
  if (!Number.isFinite(v) || v <= 0) {
    throw new Error(`Invalid media duration for ${file}`);
  }
  return v;
}

// ---------------------------------------------------------------------------
// 1. Phonetic Normalization + 100% Fresh AI Russell Synthesis
// ---------------------------------------------------------------------------
export function cleanForSpeech(text: string): string {
  return text
    .replace(/\bv1\.6\.16\b/gi, "version 1 point 6 point 16")
    .replace(/\bv1\.6\.15\b/gi, "version 1 point 6 point 15")
    .replace(/\bv1\.6\.14\b/gi, "version 1 point 6 point 14")
    .replace(/\bv1\.6\.12\b/gi, "version 1 point 6 point 12")
    .replace(/\bv1\.6\.10\b/gi, "version 1 point 6 point 10")
    .replace(/\bv6\.3\.2\b/gi, "version 6 point 3 point 2")
    .replace(/\bBun\.Image\b/g, "Bun dot Image")
    .replace(/\bBun\.TOML\b/g, "Bun dot TOML")
    .replace(/\bBun 1\.5\b/g, "Bun 1 point 5")
    .replace(/\bmacOS\b/g, "mac O S")
    .replace(/\bCodecaine\b/g, "Code caine")
    .replace(/\bstsd\b/g, "S T S D")
    .replace(/\bOKLab\b/g, "O K Lab")
    .replace(/\bLUFS\b/g, "L U F S")
    .replace(/\bSQLite\b/g, "sequel-lite")
    .replace(/\bMySQL\b/g, "my S Q L")
    .replace(/\bPostgreSQL\b/g, "Postgres Q L")
    .replace(/\bSQL\b/g, "sequel")
    .replace(/\bAES-256-GCM\b/g, "A E S 256 G C M")
    .replace(/\bSHA-256\b/g, "SHA 256")
    .replace(/\bSHA-512\b/g, "SHA 512")
    .replace(/\bSHA-1\b/g, "SHA 1")
    .replace(/\bMD5\b/g, "M D 5")
    .replace(/\bCLI\b/g, "C L I")
    .replace(/\bAPI\b/g, "A P I")
    .replace(/\bAPIs\b/g, "A P Is")
    .replace(/\bJSON\b/g, "jason")
    .replace(/\bJSONL\b/g, "jason L")
    .replace(/\bYAML\b/g, "yammel")
    .replace(/\bTOML\b/g, "tommel")
    .replace(/\bCSV\b/g, "C S V")
    .replace(/\bTSV\b/g, "T S V")
    .replace(/\bWebP\b/g, "Web P")
    .replace(/\bAVIF\b/g, "A V I F")
    .replace(/\bHEIC\b/g, "H E I C")
    .replace(/\bM4B\b/g, "M 4 B")
    .replace(/\bM4A\b/g, "M 4 A")
    .replace(/\bMP4\b/g, "M P 4")
    .replace(/\bMP3\b/g, "M P 3")
    .replace(/\bMOV\b/g, "M O V")
    .replace(/\bEPUB\b/g, "E pub")
    .replace(/\bPDF\b/g, "P D F")
    .replace(/\bGIF\b/g, "gif")
    .replace(/\bPNG\b/g, "P N G")
    .replace(/\bJPEG\b/g, "J peg")
    .replace(/\bSVG\b/g, "S V G")
    .replace(/\bURL\b/g, "U R L")
    .replace(/\bURI\b/g, "U R I")
    .replace(/\bDNS\b/g, "D N S")
    .replace(/\bTCP\b/g, "T C P")
    .replace(/\bSSL\b/g, "S S L")
    .replace(/\bTLS\b/g, "T L S")
    .replace(/\bHTTP\b/g, "H T T P")
    .replace(/\bREST\b/g, "rest")
    .replace(/\bcURL\b/g, "curl")
    .replace(/\bCIDR\b/g, "C I D R")
    .replace(/\bUUID\b/g, "U U I D")
    .replace(/\bHDMI\b/g, "H D M I")
    .replace(/\bHUD\b/g, "H U D")
    .replace(/\bGUI\b/g, "G U I")
    .replace(/\bUI\b/g, "U I")
    .replace(/\bOCR\b/g, "O C R")
    .replace(/\bASR\b/g, "A S R")
    .replace(/\bSTT\b/g, "S T T")
    .replace(/\bTTS\b/g, "T T S")
    .replace(/\bLLM\b/g, "L L M")
    .replace(/\bLLMs\b/g, "L L Ms")
    .replace(/\bMLX\b/g, "M L X")
    .replace(/\bVLM\b/g, "V L M")
    .replace(/\bVLMs\b/g, "V L Ms")
    .replace(/\bRAD\b/g, "rad")
    .replace(/\bPOSIX\b/g, "poz-ix")
    .replace(/\bACX\b/g, "A C X")
    .replace(/\bSRT\b/g, "S R T")
    .replace(/\bVTT\b/g, "V T T")
    .replace(/\bLRC\b/g, "L R C")
    .replace(/\bWCAG\b/g, "W C A G")
    .replace(/\bXDR\b/g, "X D R")
    .replace(/\bOLED\b/g, "O led")
    .replace(/\bPiP\b/g, "picture in picture")
    .replace(/\bEBU R128\b/g, "E B U R 128")
    .replace(/\bER\b/g, "E R")
    .replace(/\bDDL\b/g, "D D L")
    .replace(/\bCRUD\b/g, "crud")
    .replace(/\bWAL\b/g, "wall")
    .replace(/\bEHR\b/g, "E H R")
    .replace(/\b.env\b/g, "dot env")
    .replace(/\b.radenc\b/g, "dot rad-enc")
    .replace(/\b.sqlite\b/g, "dot sequel-lite");
}

const HOST_HOME = process.env.HOME || "/Users/developer";
const OLLAMA_ENV = {
  PATH: process.env.PATH ?? "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin",
  HOME: HOST_HOME,
  OLLAMA_MODELS: process.env.OLLAMA_MODELS || `${HOST_HOME}/.ollama/models`,
};

function synthesizePhononVoice(
  text: string,
  outWav: string,
  voice = "Russell",
  preserveWords = false,
): void {
  const spoken = preserveWords
    ? text
        .replace(/\bMP4\b/g, "M P 4")
        .replace(/\bSRT\b/g, "S R T")
        .replace(/\bVTT\b/g, "V T T")
        .replace(/\bmacOS\b/g, "mac O S")
    : cleanForSpeech(text);
  const chunks = splitTextForPhonon(spoken, { maxChars: 400 });
  if (!chunks.length) throw new Error(`Empty narration text for ${voice}`);
  const pcmParts: Buffer[] = [];
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;

  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i]!;
    let ok = false;
    let lastErr = "";
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      const res = Bun.spawnSync(["ollama", "run", "phonon", "--voice", voice], {
        stdin: new TextEncoder().encode(c.text + "\n"),
        stdout: "pipe",
        stderr: "pipe",
        timeout: 90_000,
        env: OLLAMA_ENV,
      });
      if (res.exitCode === 0 && res.stdout.byteLength > 200) {
        try {
          const parsed = parseWavPcm(Buffer.from(res.stdout));
          sampleRate = parsed.sampleRate;
          numChannels = parsed.numChannels;
          bitsPerSample = parsed.bitsPerSample;
          pcmParts.push(parsed.pcmData);
          ok = true;
        } catch (e) {
          lastErr = String(e);
        }
      } else {
        lastErr = `exit=${res.exitCode} stderr=${res.stderr.toString().slice(-300)}`;
      }
    }
    if (!ok) {
      throw new Error(
        `ollama run phonon --voice ${voice} failed on chunk ${i + 1}/${chunks.length}: ${lastErr}`,
      );
    }
    if (i + 1 < chunks.length) {
      const gapSamples = Math.round(sampleRate * 0.14);
      pcmParts.push(
        Buffer.alloc(gapSamples * numChannels * (bitsPerSample >> 3)),
      );
    }
  }

  const totalPcm = Buffer.concat(pcmParts);
  const header = createWavHeader(
    totalPcm.length,
    sampleRate,
    numChannels,
    bitsPerSample,
  );
  writeFileSync(outWav, Buffer.concat([header, totalPcm]));
}

export function stepAudioKey(chId: string, stepId: string): string {
  return `${chId}__${stepId}`;
}

export function ensureStepAudio(
  chId: string,
  step: MasterStep,
): { masterWav: string; seconds: number; introSeconds: number } {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const key = stepAudioKey(chId, step.id);
  const rawWav = join(AUDIO_DIR, `raw_${key}.wav`);
  const masterWav = join(AUDIO_DIR, `master_${key}.wav`);
  const hashFile = join(AUDIO_DIR, `${key}.sha1`);
  const metaFile = join(AUDIO_DIR, `${key}.meta.json`);
  const demoSig = step.demoSpeech
    ? `|demo:${step.demoSpeech.voice}|${step.demoSpeech.pauseBeforeSec ?? 0.3}|${step.demoSpeech.text}`
    : "";
  const sig = createHash("sha1")
    .update(`Russell|mc_v1616|${step.say}${demoSig}`)
    .digest("hex");

  const cached =
    existsSync(masterWav) &&
    existsSync(hashFile) &&
    readFileSync(hashFile, "utf8").trim() === sig;

  if (!cached) {
    process.stdout.write(`🎙️  [AI Russell] ${key} ... `);
    const t0 = Date.now();
    synthesizePhononVoice(step.say, rawWav, "Russell", false);
    if (!step.demoSpeech) {
      runCmd([
        FFMPEG,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        rawWav,
        "-af",
        "highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=20:release=250,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,adelay=160|160,apad=pad_dur=0.35",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-c:a",
        "pcm_s16le",
        masterWav,
      ]);
      const sec = mediaDuration(masterWav);
      writeFileSync(metaFile, JSON.stringify({ introSeconds: sec }));
      writeFileSync(hashFile, sig);
      console.log(
        `${sec.toFixed(1)}s (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
      );
      return { masterWav, seconds: sec, introSeconds: sec };
    }

    // Composite step audio: Russell intro + pause + live Phonon Read-Along demo voice
    const introWav = join(AUDIO_DIR, `intro_${key}.wav`);
    const demoRawWav = join(AUDIO_DIR, `demo_raw_${key}.wav`);
    const demoNormWav = join(AUDIO_DIR, `demo_norm_${key}.wav`);
    const gapWav = join(AUDIO_DIR, `gap_${key}.wav`);
    const listTxt = join(AUDIO_DIR, `concat_${key}.txt`);
    const pauseSec = Math.max(0.15, step.demoSpeech.pauseBeforeSec ?? 0.3);

    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      rawWav,
      "-af",
      "highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=20:release=250,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,adelay=160|160,apad=pad_dur=0.25",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      introWav,
    ]);
    const introDur = mediaDuration(introWav);

    process.stdout.write(`+ [${step.demoSpeech.voice} Read-Along] ... `);
    synthesizePhononVoice(
      step.demoSpeech.text,
      demoRawWav,
      step.demoSpeech.voice,
      true,
    );
    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      demoRawWav,
      "-af",
      "highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=20:release=250,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad=pad_dur=0.55",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      demoNormWav,
    ]);
    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=48000:cl=stereo",
      "-t",
      pauseSec.toFixed(3),
      "-c:a",
      "pcm_s16le",
      gapWav,
    ]);
    writeFileSync(
      listTxt,
      `file '${introWav}'\nfile '${gapWav}'\nfile '${demoNormWav}'\n`,
    );
    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      listTxt,
      "-c:a",
      "pcm_s16le",
      masterWav,
    ]);
    const introSeconds = introDur + pauseSec;
    const sec = mediaDuration(masterWav);
    writeFileSync(metaFile, JSON.stringify({ introSeconds }));
    writeFileSync(hashFile, sig);
    console.log(
      `${sec.toFixed(1)}s (intro ${introSeconds.toFixed(1)}s, built in ${((Date.now() - t0) / 1000).toFixed(1)}s)`,
    );
    return { masterWav, seconds: sec, introSeconds };
  }
  const sec = mediaDuration(masterWav);
  let introSeconds = sec;
  if (existsSync(metaFile)) {
    try {
      const m = JSON.parse(readFileSync(metaFile, "utf8")) as {
        introSeconds?: number;
      };
      if (typeof m.introSeconds === "number" && m.introSeconds > 0) {
        introSeconds = m.introSeconds;
      }
    } catch {}
  }
  return { masterWav, seconds: sec, introSeconds };
}

// ---------------------------------------------------------------------------
// 2. Strictly Isolated macOS Demo Workspace Seeder (SCREENSHOT_MODE=1)
// ---------------------------------------------------------------------------
export function seedMasterWorld(
  workerId: number,
  ch?: MasterChapter,
): MasterWorld {
  const rootDir =
    process.platform === "darwin"
      ? `/private/tmp/cfm_mc_v1616_w${workerId}`
      : `/tmp/cfm_mc_v1616_w${workerId}`;
  const home = `${rootDir}/home`;
  const data = `${rootDir}/data`;
  const grave = `${rootDir}/grave`;
  const zdot = `${rootDir}/zdot`;
  const framesDir = `${rootDir}/frames`;

  rmSync(rootDir, { recursive: true, force: true });
  mkdirSync(rootDir, { recursive: true });
  mkdirSync(data, { recursive: true });
  mkdirSync(grave, { recursive: true });
  mkdirSync(zdot, { recursive: true });
  mkdirSync(framesDir, { recursive: true });

  seedDemoWorkspace(home, framesDir);

  const put = (rel: string, body: string) => {
    const full = join(home, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, body);
  };

  // Enrich Projects/shop-app for v1.6.15 demos
  put(
    "Projects/shop-app/.env",
    [
      "# Shop App Demo Config (Synthetic Values Only)",
      "APP_NAME=ShopAppDemo",
      "APP_ENV=development",
      "PORT=3000",
      "PUBLIC_BASE_URL=https://shop.example.com",
      "OPENAI_API_KEY=sk-demo-0000000000000000000000000000fake",
      "STRIPE_SECRET_KEY=sk_test_demo_00000000000000000000fake",
      "DATABASE_URL=postgres://demo_user:demo_pass_0000@db.example.local:5432/shop",
      "JWT_SIGNING_SECRET=demo-jwt-secret-0000-not-a-real-key",
      "LOG_LEVEL=info",
      "",
    ].join("\n"),
  );
  put(
    "Projects/shop-app/.env.example",
    [
      "APP_NAME=ShopAppDemo",
      "APP_ENV=development",
      "PORT=3000",
      "PUBLIC_BASE_URL=https://example.com",
      "OPENAI_API_KEY=your-openai-key",
      "STRIPE_SECRET_KEY=your-stripe-key",
      "DATABASE_URL=postgres://user:pass@localhost:5432/shop",
      "JWT_SIGNING_SECRET=replace-me",
      "LOG_LEVEL=info",
      "REDIS_URL=redis://localhost:6379",
      "",
    ].join("\n"),
  );
  put(
    "Projects/shop-app/bunfig.toml",
    [
      "telemetry = false",
      "",
      "[test]",
      "coverage = true",
      "timeout = 15000",
      "",
      "[install]",
      "exact = true",
      "peer = false",
      "",
    ].join("\n"),
  );
  put(
    "Projects/shop-app/metrics.csv",
    [
      "release,feature,category,impact,status",
      "v1.6.15,RAD Studio Hub,Productivity,44 Modules + 8 Bun 1.5 APIs,Shipped",
      "v1.6.15,GitHub Vault Built-In Themes,Design,34 Master / 358 Total,Shipped",
      "v1.6.15,Bun.Image Zero-Install Convert,Media,8 Native Presets,Shipped",
      "v1.6.15,QuickTime Multi-stsd MOV Repair,Creator,Zero Green Blocks,Shipped",
      "v1.6.15,systeminformation v6.3.2,Telemetry,80 Verified APIs + Inodes,Shipped",
      "v1.6.14,Virtual File List + Lazy Tools,Speed,10 Initial Stylesheets,Shipped",
      "v1.6.12,500% Web Audio Volume Boost,Media,Deck + Quick Look,Shipped",
      "v1.6.10,macOS/Linux Terminal Clipboard,Terminal,Smart Ctrl+C + Cmd+C/V,Shipped",
      "v1.6.8,Media Merge Studio,Creator,6 Modes + Auto-Ducking,Shipped",
      "v1.6.4,Kindle macOS Open-Book Reader,Books,Apple Vision OCR + MP4,Shipped",
      "",
    ].join("\n"),
  );
  put(
    "Projects/shop-app/config.min.json",
    JSON.stringify({
      app: "Codecaine File Manager",
      version: "1.6.15",
      platform: "macOS",
      runtime: "Bun 1.5.0",
      powerTools: 36,
      themes: { total: 358, masterBuiltin: 34, githubVaultPromoted: 20 },
      systemInfo: { engine: "systeminformation", version: "6.3.2", apis: 80 },
      media: { maxVolumePct: 500, mergeModes: 6, movStsdRepair: true },
    }),
  );
  put(
    "Projects/shop-app/data/new-customers.csv",
    "name,email,country\nElena Vance,elena@example.com,US\nMarco Bellini,marco@example.com,IT\nSora Takahashi,sora@example.com,JP\n",
  );
  put(
    "Projects/shop-app/docs/meeting notes (final).md",
    "# macOS Launch Checklist\n\n- Verify Homebrew Cask install\n- Check Apple Vision Kindle OCR\n- Test Bun 1.5 native WebP export\n",
  );
  put(
    "Projects/shop-app/old-draft-to-bury.txt",
    "Temporary draft ready for the Rip Graveyard demo.\n",
  );

  // Real ZIP archive for Archive Quick Look & Unpack
  runCmd(
    [
      "zip",
      "-q",
      "-r",
      join(home, "Projects", "shop-app", "release-bundle.zip"),
      "README.md",
      "package.json",
      "metrics.csv",
      "bunfig.toml",
      "src/server.ts",
      "src/products.ts",
    ],
    { cwd: join(home, "Projects", "shop-app") },
  );

  // Documents/Trip photos + animated GIF + disguised PDF
  mkdirSync(join(home, "Documents", "Trip"), { recursive: true });
  for (let i = 1; i <= 6; i++) {
    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1280x800:rate=1",
      "-frames:v",
      "1",
      "-vf",
      `hue=h=${i * 52}`,
      join(home, "Documents", "Trip", `IMG_${String(i).padStart(4, "0")}.jpg`),
    ]);
  }
  // Small animated GIF for Quick Look GIF frame stepper
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=480x270:rate=6:duration=1",
    "-vf",
    "split[s0][s1];[s0]palettegen=max_colors=64[p];[s1][p]paletteuse",
    join(home, "Documents", "Trip", "animated-demo.gif"),
  ]);
  put(
    "Documents/Trip/itinerary.txt",
    "Day 1  Arrive & coffee\nDay 2  Coastal drive\nDay 3  Redwood trail\nDay 4  Flight home\n",
  );
  put(
    "Documents/Trip/packing-list.md",
    "# Packing List\n\n- MacBook\n- Camera\n- Charger\n- Jacket\n",
  );
  put("Documents/Trip/receipt.pdf", '#!/bin/sh\necho "disguised script"\n');

  // Desktop fixtures for conflict, compare & semantic diff
  put("Desktop/Backup/budget.csv", "month,income,expenses\nJan,1,1\n");
  mkdirSync(join(home, "Desktop", "Archive"), { recursive: true });
  mkdirSync(join(home, "Desktop", "Copies"), { recursive: true });
  put("Desktop/Site-v1/index.html", "<h1>Home v1</h1>\n");
  put("Desktop/Site-v1/about.html", "<h1>About</h1>\n");
  put("Desktop/Site-v1/old-notes.txt", "legacy notes\n");
  put("Desktop/Site-v2/index.html", "<h1>Home v2</h1>\n");
  put("Desktop/Site-v2/about.html", "<h1>About</h1>\n");
  put("Desktop/Site-v2/contact.html", "<h1>Contact</h1>\n");
  put(
    "Desktop/config-dev.json",
    JSON.stringify(
      { port: 3000, debug: true, db: { host: "localhost", pool: 5 } },
      null,
      2,
    ) + "\n",
  );
  put(
    "Desktop/config-prod.json",
    JSON.stringify(
      { db: { pool: 32, host: "db.example.local" }, port: 8080, tls: true },
      null,
      2,
    ) + "\n",
  );

  // Media folder (photos, audio, video, silent b-roll, quicktime .mov)
  const media = join(home, "Media");
  mkdirSync(media, { recursive: true });
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "gradients=s=1600x1000:c0=0x0ea5e9:c1=0x6366f1:c2=0xf59e0b:n=3:type=radial:x0=800:y0=700:x1=1600:y1=0",
    "-frames:v",
    "1",
    join(media, "sunset.jpg"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "gradients=s=1280x720:c0=0x06b6d4:c1=0x0f172a:c2=0x34d399:n=3:type=linear",
    "-frames:v",
    "1",
    join(media, "coastline.png"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.16*sin(2*PI*220*t)+0.1*sin(2*PI*277.2*t)+0.08*sin(2*PI*329.6*t):d=14",
    "-af",
    "afade=t=in:d=0.6,afade=t=out:st=12.5:d=1.5",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "160k",
    join(media, "morning-song.mp3"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.14*sin(2*PI*196*t)+0.08*sin(2*PI*293.6*t):d=8",
    "-ar",
    "48000",
    "-ac",
    "1",
    join(media, "voiceover-intro.wav"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "mandelbrot=size=1280x720:rate=25",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.14*sin(2*PI*220*t)+0.09*sin(2*PI*330*t):d=8",
    "-t",
    "8",
    "-c:v",
    "libx264",
    "-crf",
    "28",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    join(media, "city-clip.mp4"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1280x720:rate=30:duration=4",
    "-c:v",
    "libx264",
    "-crf",
    "28",
    "-pix_fmt",
    "yuv420p",
    "-an",
    join(media, "broll-silent.mp4"),
  ]);
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=0x1e293b:s=1280x720:r=30:d=3",
    "-c:v",
    "libx264",
    "-crf",
    "26",
    "-pix_fmt",
    "yuv420p",
    join(media, "merged-quicktime-clips.mov"),
  ]);

  // Books folder for Phonon + Kindle demo
  put(
    "Books/Local-First-Mac-Guide.md",
    [
      "# The Art of Local-First Computing",
      "",
      "## Chapter 1: Own Your Files",
      "Local-first software keeps every document, audio file, database, and AI workflow fast, private, and durable offline right on your Mac.",
      "",
      "## Chapter 2: Studio Power Without Cloud Lock-In",
      "With Codecaine File Manager version 1.6.15 on Bun 1.5, every converter, transcriber, voice studio, and database engine stays right at your fingertips.",
      "",
    ].join("\n"),
  );

  // custom_themes folder populated for bulk import demonstration
  const customExports = getMasterCustomThemeExports();
  for (const base of [
    join(home, "custom_themes"),
    join(home, "Projects", "shop-app", "custom_themes"),
  ]) {
    mkdirSync(base, { recursive: true });
    for (const item of customExports) {
      writeFileSync(
        join(base, `${item.slug}.json`),
        JSON.stringify(item.jsonPayload, null, 2) + "\n",
      );
    }
    writeFileSync(
      join(base, "master_all_systems_20_themes_pack.json"),
      JSON.stringify(getMasterCustomThemesPackJson(), null, 2) + "\n",
    );
    writeFileSync(
      join(base, "master_all_systems_20_themes_pack.ccfm.txt"),
      getMasterCustomThemesPackShareCode() + "\n",
    );
  }

  // Clean isolated zsh profile
  writeFileSync(
    join(zdot, ".zshrc"),
    `HISTFILE=${zdot}/.history\nPROMPT='%F{cyan}%1~%f %F{yellow}❯%f '\nRPROMPT=''\n`,
  );

  // Seed custom themes store & initial settings
  writeFileSync(
    join(data, "file_manager_themes.json"),
    JSON.stringify({ version: 1, themes: MASTER_CUSTOM_THEMES }, null, 2),
  );
  const palette = ch?.themePalette || "holiday_christmas_nutcracker_hearth";
  writeFileSync(
    join(data, "file_manager.json"),
    JSON.stringify(
      {
        theme: "dark",
        palette,
        preferredLightPalette: "holiday_easter_pastel_egg_hunt",
        preferredDarkPalette: palette,
        folderFxOnly: false,
        atmosphere: "none",
        atmosphereTier: "ultra",
        themeIconAnimation: "folder_3d_spin_turntable",
        seenWelcome: !ch?.welcome,
      },
      null,
      2,
    ),
  );

  const world: MasterWorld = {
    workerId,
    rootDir,
    home,
    data,
    grave,
    zdot,
    put,
  };
  ch?.setup?.(world);
  return world;
}

// ---------------------------------------------------------------------------
// 3. Studio 1080p Graphics (Title, Chapter, Outro & 108px Bottom HUD)
// ---------------------------------------------------------------------------
const CARD_BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Inter","Segoe UI",sans-serif;color:#f8fafc;background:#050811;}
.bg{
  position:relative;width:1920px;height:1080px;overflow:hidden;
  background:
    radial-gradient(1250px 760px at 12% 10%, rgba(56,189,248,0.24), transparent 64%),
    radial-gradient(1080px 720px at 88% 90%, rgba(245,158,11,0.19), transparent 64%),
    radial-gradient(880px 620px at 78% 12%, rgba(129,140,248,0.16), transparent 60%),
    linear-gradient(160deg,#050811 0%,#0b1224 52%,#060a14 100%);
  display:flex;flex-direction:column;justify-content:space-between;padding:70px 98px 58px;
}
.grid-bg{
  position:absolute;inset:0;pointer-events:none;opacity:0.07;
  background-image:linear-gradient(rgba(148,163,184,0.45) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,0.45) 1px,transparent 1px);
  background-size:64px 64px;
}
.topbar{display:flex;align-items:center;justify-content:space-between;position:relative;z-index:2}
.badge{
  display:inline-flex;align-items:center;gap:10px;
  background:linear-gradient(135deg,rgba(56,189,248,0.2),rgba(245,158,11,0.16));
  border:1.5px solid rgba(56,189,248,0.6);color:#e0f2fe;
  font-size:20px;font-weight:800;letter-spacing:0.11em;text-transform:uppercase;
  padding:10px 24px;border-radius:999px;
}
.rig{
  display:inline-flex;align-items:center;gap:10px;
  background:rgba(15,23,42,0.88);border:1.5px solid rgba(245,158,11,0.58);
  color:#fef3c7;font-size:19px;font-weight:700;padding:10px 22px;border-radius:999px;
}
.center{position:relative;z-index:2;display:flex;flex-direction:column;gap:24px}
.kicker{font-size:25px;font-weight:800;letter-spacing:0.15em;color:#38bdf8;text-transform:uppercase}
.title{
  font-size:88px;font-weight:900;line-height:1.05;letter-spacing:-0.03em;max-width:1580px;
  background:linear-gradient(95deg,#ffffff 0%,#e0f2fe 50%,#fde68a 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.sub{font-size:33px;font-weight:500;line-height:1.36;color:#cbd5e1;max-width:1540px}
.pills{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px}
.pill{
  background:rgba(15,23,42,0.85);border:1.5px solid rgba(148,163,184,0.28);
  border-left:5px solid #38bdf8;border-radius:16px;padding:14px 24px;
  font-size:23px;font-weight:700;color:#f1f5f9;
}
.pill.gold{border-left-color:#f59e0b}
.pill.violet{border-left-color:#818cf8}
.keycaps{display:flex;gap:12px;flex-wrap:wrap;margin-top:4px}
.kbd{
  background:linear-gradient(180deg,#1e293b,#0f172a);border:1.5px solid rgba(56,189,248,0.6);
  border-bottom:4px solid rgba(56,189,248,0.8);border-radius:12px;
  padding:8px 20px;font-size:23px;font-weight:800;color:#7dd3fc;
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
}
.watermark{
  position:absolute;right:84px;top:140px;font-size:340px;font-weight:900;line-height:1;
  color:rgba(56,189,248,0.075);letter-spacing:-0.05em;pointer-events:none;z-index:1;
}
.footer{
  position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;
  border-top:1px solid rgba(148,163,184,0.22);padding-top:20px;font-size:19px;color:#94a3b8;font-weight:600;
}
.bar-wrap{display:flex;align-items:center;gap:6px}
.seg{width:20px;height:6px;border-radius:999px;background:rgba(148,163,184,0.22)}
.seg.done{background:rgba(56,189,248,0.58)}
.seg.cur{background:linear-gradient(90deg,#38bdf8,#f59e0b);width:44px}
.term-box{
  background:rgba(8,13,26,0.95);border:1.5px solid rgba(56,189,248,0.55);border-radius:20px;
  padding:24px 32px;display:flex;flex-direction:column;gap:10px;max-width:1280px;
}
.term-cmd{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:29px;font-weight:800;color:#38bdf8}
.term-sub{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;color:#fde68a}
`;

function progressBar(cur: number, total: number): string {
  const dots: string[] = [];
  for (let i = 1; i <= total; i++) {
    const cls = i === cur ? "seg cur" : i < cur ? "seg done" : "seg";
    dots.push(`<span class="${cls}"></span>`);
  }
  return dots.join("");
}

function cardHtmlFor(
  ch: MasterChapter,
  totalLive: number,
  isDivider = false,
): string {
  const titleSize = ch.title.length > 64 ? 68 : ch.title.length > 44 ? 78 : 92;
  const pillsHtml = ch.pills
    .map(
      (p, i) =>
        `<div class="pill ${i % 3 === 1 ? "gold" : i % 3 === 2 ? "violet" : ""}">${esc(p)}</div>`,
    )
    .join("");
  const kbdHtml = ch.keycaps.length
    ? `<div class="keycaps">${ch.keycaps.map((k) => `<span class="kbd">${esc(k)}</span>`).join("")}</div>`
    : "";

  if (ch.kind === "outro_card") {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}.title{font-size:${titleSize}px}</style></head><body><div class="bg"><div class="grid-bg"></div>
<div class="topbar">
  <div class="badge">${esc(ch.badge)}</div>
  <div class="rig">🎙️ Narrated by AI Russell · macOS · ${APP_VER}</div>
</div>
<div class="center">
  <div class="kicker">COMPLETE VISUAL MASTER CLASS · OPEN SOURCE (MIT)</div>
  <div class="title">${esc(ch.title)}</div>
  <div class="sub">${esc(ch.subtitle)}</div>
  <div class="term-box">
    <div class="term-cmd">$ brew install --cask codecaine-file-manager</div>
    <div class="term-cmd">$ codecaine-file-manager doctor</div>
    <div class="term-sub">https://github.com/codecaine-zz/bun_rad_studio/releases/latest</div>
  </div>
  <div class="pills">${pillsHtml}</div>
</div>
<div class="footer">
  <span>Codecaine File Manager ${APP_VER} · Bun 1.5.0 · Complete macOS Visual Guide</span>
  <div class="bar-wrap">${progressBar(totalLive, totalLive)}</div>
</div>
</div></body></html>`;
  }

  const wm =
    isDivider || ch.num > 0
      ? `<div class="watermark">${String(ch.num).padStart(2, "0")}</div>`
      : "";
  const kicker =
    ch.kind === "title_card"
      ? `100% BRAND-NEW RECORDINGS · MACOS EDITION · BUN 1.5.0 · ${APP_VER}`
      : `CHAPTER ${String(ch.num).padStart(2, "0")} OF ${String(totalLive).padStart(2, "0")} · LIVE MACOS WALKTHROUGH`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}.title{font-size:${titleSize}px}</style></head><body><div class="bg"><div class="grid-bg"></div>${wm}
<div class="topbar">
  <div class="badge">${esc(ch.badge)}</div>
  <div class="rig">🎙️ AI Russell · Ollama Phonon · macOS ${APP_VER}</div>
</div>
<div class="center">
  <div class="kicker">${esc(kicker)}</div>
  <div class="title">${esc(ch.title)}</div>
  <div class="sub">${esc(ch.subtitle)}</div>
  <div class="pills">${pillsHtml}</div>
  ${kbdHtml}
</div>
<div class="footer">
  <span>Codecaine File Manager ${APP_VER} · Complete Visual Document Guide (macOS)</span>
  <div class="bar-wrap">${progressBar(Math.max(0, ch.num), totalLive)}</div>
</div>
</div></body></html>`;
}

function hudHtmlFor(
  ch: MasterChapter,
  step: MasterStep,
  stepIdx: number,
  stepTotal: number,
): string {
  const keys = (step.keycaps ?? []).slice(0, 4);
  const kbdHtml = keys.length
    ? keys.map((k) => `<span class="kbd">${esc(k)}</span>`).join("")
    : `<span class="demo-chip">SCREENSHOT_MODE=1</span>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1920px;height:1080px;background:transparent;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",sans-serif;position:relative;overflow:hidden}
.strip{
  position:absolute;left:0;right:0;bottom:0;height:${HUD_H}px;
  background:linear-gradient(180deg,rgba(9,14,28,0.98),rgba(4,7,15,0.99));
  border-top:2.5px solid #38bdf8;
  display:flex;align-items:center;justify-content:space-between;gap:20px;padding:0 32px;
}
.left{display:flex;align-items:center;gap:18px;min-width:0;flex:1}
.badge{
  flex:none;background:linear-gradient(135deg,#38bdf8,#818cf8);color:#040814;
  font-weight:900;font-size:13px;letter-spacing:0.08em;padding:9px 15px;border-radius:10px;text-transform:uppercase;white-space:nowrap;
}
.col{display:flex;flex-direction:column;gap:4px;min-width:0}
.title{color:#ffffff;font-size:21px;font-weight:800;letter-spacing:-0.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.detail{color:#cbd5e1;font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.right{flex:none;display:flex;align-items:center;gap:10px}
.kbd{
  background:rgba(56,189,248,0.16);border:1.5px solid rgba(56,189,248,0.62);color:#7dd3fc;
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;font-weight:800;padding:6px 12px;border-radius:8px;white-space:nowrap;
}
.demo-chip{
  background:rgba(52,211,153,0.14);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;
  font-size:12.5px;font-weight:800;padding:6px 11px;border-radius:8px;white-space:nowrap;
}
.voice{
  background:rgba(245,158,11,0.15);border:1.5px solid rgba(245,158,11,0.55);color:#fef3c7;
  font-size:13px;font-weight:800;padding:7px 13px;border-radius:9px;white-space:nowrap;
}
.count{
  background:rgba(15,23,42,0.92);border:1px solid rgba(148,163,184,0.38);color:#e2e8f0;
  font-size:13.5px;font-weight:800;padding:7px 13px;border-radius:9px;white-space:nowrap;
}
</style></head><body><div class="strip">
  <div class="left">
    <div class="badge">${esc(ch.badge)}</div>
    <div class="col">
      <div class="title">${esc(step.title)}</div>
      <div class="detail">${esc(step.detail)}</div>
    </div>
  </div>
  <div class="right">
    ${kbdHtml}
    <div class="voice">🎙️ AI Russell · macOS ${APP_VER}</div>
    <div class="count">Step ${stepIdx + 1} / ${stepTotal}</div>
  </div>
</div></body></html>`;
}

async function renderHtmlPng(
  gfx: Cdp,
  html: string,
  outPng: string,
  transparent = false,
): Promise<void> {
  const htmlPath = outPng.replace(/\.png$/, ".html");
  writeFileSync(htmlPath, html);
  await gfx.goto(`file://${htmlPath}`, null);
  await gfx.eval(`(() => {
    document.querySelectorAll('div, svg').forEach((el) => {
      if (el instanceof HTMLElement && el.style.zIndex === '2147483647') el.remove();
    });
  })()`);
  await gfx.send("Emulation.setDefaultBackgroundColorOverride", {
    color: transparent
      ? { r: 0, g: 0, b: 0, a: 0 }
      : { r: 5, g: 8, b: 17, a: 1 },
  });
  const shot = await gfx.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  writeFileSync(outPng, Buffer.from(shot.data, "base64"));
}

// ---------------------------------------------------------------------------
// 4. Privacy Scrubber & Resilient MasterDo Helpers
// ---------------------------------------------------------------------------
const AUTO_SCRUB_INIT = `(() => {
  if (window.__mcPrivacyObserver) return;
  const clean = (s) => s
    .replace(/\\/private\\/tmp\\/cfm_mc_v161[56]_w\\d+\\/home/g, "~")
    .replace(/\\/tmp\\/cfm_mc_v161[56]_w\\d+\\/home/g, "~")
    .replace(/\\/private\\/tmp\\/cfm_mc_v161[56]_w\\d+/g, "/tmp/demo")
    .replace(/\\/tmp\\/cfm_mc_v161[56]_w\\d+/g, "/tmp/demo")
    .replace(/\\/Users\\/(?!developer\\b)[^\\/\\s"'<>]+/g, "/Users/developer")
    .replace(/\\bcodecaine\\b(?!\\s+(?:File|Games|RAD|Bros|Suite|TetroGrid|Arcade|Dr\\.|Music|Studio|Anthem))/g, "developer")
    .replace(/:522\\d{2}\\b/g, ":3000")
    .replace(/:96\\d{2}\\b/g, ":3000")
    .replace(/:97\\d{2}\\b/g, ":3000")
    .replace(/Antigravity/gi, "StudioApp");
  const scrub = () => {
    if (!document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const v = n.nodeValue;
      if (v && (/cfm_mc_v161[56]|\\bcodecaine\\b|\\/(?:Users|private\\/tmp)\\/|522\\d\\d|9[67]\\d\\d|Antigravity/i.test(v))) {
        const next = clean(v);
        if (next !== v) n.nodeValue = next;
      }
    }
  };
  let queued = false;
  const obs = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scrub(); });
  });
  window.__mcPrivacyObserver = obs;
  const start = () => {
    if (document.body) { scrub(); obs.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  setInterval(scrub, 180);
})();`;

const SCRUB_EXPR = `(() => {
  const clean = (s) => s
    .replace(/\\/private\\/tmp\\/cfm_mc_v161[56]_w\\d+\\/home/g, "~")
    .replace(/\\/tmp\\/cfm_mc_v161[56]_w\\d+\\/home/g, "~")
    .replace(/\\/private\\/tmp\\/cfm_mc_v161[56]_w\\d+/g, "/tmp/demo")
    .replace(/\\/tmp\\/cfm_mc_v161[56]_w\\d+/g, "/tmp/demo")
    .replace(/\\/Users\\/(?!developer\\b)[^\\/\\s"'<>]+/g, "/Users/developer")
    .replace(/\\bcodecaine\\b(?!\\s+(?:File|Games|RAD|Bros|Suite|TetroGrid|Arcade|Dr\\.|Music|Studio|Anthem))/g, "developer")
    .replace(/:522\\d{2}\\b/g, ":3000")
    .replace(/:96\\d{2}\\b/g, ":3000")
    .replace(/:97\\d{2}\\b/g, ":3000")
    .replace(/Antigravity/gi, "StudioApp");
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const v = n.nodeValue;
    if (v && (/cfm_mc_v161[56]|\\bcodecaine\\b|\\/(?:Users|private\\/tmp)\\/|522\\d\\d|96\\d\\d|Antigravity/i.test(v))) {
      const next = clean(v);
      if (next !== v) n.nodeValue = next;
    }
  }
  document.querySelectorAll("input, textarea").forEach((el) => {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    if (document.activeElement === el) return;
    if (el.value && /cfm_mc_v161[56]|\\/Users\\/(?!developer\\b)/.test(el.value)) {
      el.value = clean(el.value);
    }
  });
})()`;

async function assertNoUiErrors(
  d: MasterDo,
  chId: string,
  stepId: string,
): Promise<void> {
  const errs = await d.eval<string[]>(`(() => {
    const found = [];
    const vis = (el) => {
      if (!el || el.hidden) return false;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const badTextRe = /isn't a full path|not a full path|copy error|keychain isn't available|could not synthesize|failed to render/i;
    document.querySelectorAll('.toast, [role="alert"]').forEach((el) => {
      if (!vis(el)) return;
      const txt = (el.textContent || "").trim();
      const isErrToast = el.classList.contains("error") || el.classList.contains("toast-error") || el.getAttribute("data-kind") === "error";
      if (txt && (isErrToast || badTextRe.test(txt))) {
        found.push("toast/alert: " + txt.slice(0, 180));
      }
    });
    document.querySelectorAll('.pw-bad, .dialog-error').forEach((el) => {
      if (!vis(el)) return;
      const txt = (el.textContent || "").trim();
      if (txt) found.push("validation: " + txt.slice(0, 180));
    });
    return found;
  })()`);
  if (Array.isArray(errs) && errs.length > 0) {
    throw new Error(
      `UI error detected in ${chId}/${stepId}:\n  - ${errs.join("\n  - ")}`,
    );
  }
}

function makeDo(c: Cdp, world: MasterWorld, baseUrl: string): MasterDo {
  const safeClick = async (
    selector: string,
    opts?: { ms?: number; pause?: number; dx?: number; dy?: number },
  ): Promise<boolean> => {
    try {
      return await c.click(selector, {
        ms: opts?.ms ?? 450,
        pause: opts?.pause ?? 420,
        dx: opts?.dx,
        dy: opts?.dy,
      });
    } catch {
      return false;
    }
  };

  const self: MasterDo = {
    c,
    world,
    baseUrl,
    click: safeClick,
    dblclick: async (s, o) => {
      try {
        return await c.dblclick(s, {
          ms: o?.ms ?? 450,
          pause: o?.pause ?? 550,
        });
      } catch {
        return false;
      }
    },
    rclick: async (s, o) => {
      try {
        return await c.rclick(s, { ms: o?.ms ?? 450, pause: o?.pause ?? 520 });
      } catch {
        return false;
      }
    },
    hover: async (s, ms = 500) => {
      try {
        if (await c.exists(s)) await c.hover(s, ms);
      } catch {}
    },
    type: (t, per = 48) => c.type(t, per),
    key: (k, l) => c.key(k, l),
    scroll: async (s, dy, steps = 6) => {
      try {
        await c.scroll(s, dy, steps);
      } catch {}
    },
    wait: (ms) => sleep(ms),
    waitFor: (s, ms = 8000) => c.waitFor(s, ms),
    menu: (t, o) =>
      safeClick(`.menu [role^=menuitem] >> ${t}`, {
        ms: 350,
        pause: o?.pause ?? 550,
      }),
    row: async (name, how = "click", o) => {
      const sel = `#list .row >> ${name}`;
      const ok = await c.waitFor(sel, 4000);
      if (!ok) {
        console.warn(`    ⚠ row "${name}" not visible`);
        return;
      }
      if (o?.extend) {
        const r = await c.rect(sel);
        if (!r) return;
        await c.moveTo(r.x, r.y, 400);
        await c.eval(`window.__cc.ripple(${r.x}, ${r.y})`);
        const mod = o.extend === "ctrl" ? 4 : 8;
        await c.send("Input.dispatchMouseEvent", {
          type: "mousePressed",
          x: r.x,
          y: r.y,
          button: "left",
          buttons: 1,
          clickCount: 1,
          modifiers: mod,
        });
        await sleep(60);
        await c.send("Input.dispatchMouseEvent", {
          type: "mouseReleased",
          x: r.x,
          y: r.y,
          button: "left",
          buttons: 0,
          clickCount: 1,
          modifiers: mod,
        });
        await sleep(o?.pause ?? 420);
        return;
      }
      if (how === "hover") {
        await c.hover(sel, 500);
        return;
      }
      await self[how](sel, { pause: o?.pause });
    },
    dialog: (t, o) =>
      safeClick(`.dialog button >> ${t}`, {
        ms: 380,
        pause: o?.pause ?? 600,
      }),
    clickToolbar: async (toolId, overflowLabel) => {
      const state = await c.eval<{ visible: boolean; overflowed: boolean }>(
        `(() => {
          const el = document.getElementById("tool-${toolId}");
          if (!el) return { visible: false, overflowed: false };
          const r = el.getBoundingClientRect();
          return { visible: r.width > 0 && r.height > 0 && !el.hidden, overflowed: el.classList.contains("overflowed") };
        })()`,
      );
      if (state.visible && !state.overflowed) {
        return await safeClick(`#tool-${toolId}`, { pause: 550 });
      }
      const moreOk = await safeClick("#tool-more", { pause: 450 });
      if (!moreOk) return false;
      return await self.menu(overflowLabel, { pause: 550 });
    },
    openPowerTab: async (tabId, opts) => {
      await c.eval(
        `(() => {
          const pf = document.getElementById("power-filter");
          if (pf && pf.value) { pf.value = ""; pf.dispatchEvent(new Event("input", { bubbles: true })); }
        })()`,
      );
      if (opts) {
        await c.eval(
          `(async () => { const m = await import('/ui/power.js'); m.openPower(${JSON.stringify(tabId)}, ${JSON.stringify(opts)}); })()`,
        );
        await sleep(800);
        return;
      }
      const isPowerVisible = await c.eval<boolean>(
        `(() => { const p = document.getElementById("power-panel"); return !!p && !p.hidden; })()`,
      );
      if (!isPowerVisible) {
        await safeClick("#view-tools", { pause: 550 });
      }
      await c.eval(
        `(() => {
          const el = document.getElementById("power-tab-${tabId}");
          if (el) el.scrollIntoView({ behavior: "instant", inline: "center", block: "nearest" });
        })()`,
      );
      await sleep(180);
      const clicked = await safeClick(`#power-tab-${tabId}`, {
        ms: 350,
        pause: 650,
      });
      if (!clicked) {
        await c.eval(
          `(async () => { const m = await import('/ui/power.js'); m.openPower(${JSON.stringify(tabId)}); })()`,
        );
        await sleep(800);
      }
    },
    spotlight: async (selector, label) => {
      await c.eval(`(() => {
        let ring = document.getElementById("mc-v1615-spot");
        if (!ring) {
          ring = document.createElement("div");
          ring.id = "mc-v1615-spot";
          ring.style.position = "fixed";
          ring.style.zIndex = "2147483645";
          ring.style.pointerEvents = "none";
          ring.style.border = "3px solid #38bdf8";
          ring.style.borderRadius = "11px";
          ring.style.boxShadow = "0 0 0 4px rgba(56,189,248,0.22), 0 0 24px rgba(56,189,248,0.65)";
          ring.style.transition = "all 0.22s ease";
          document.documentElement.appendChild(ring);
        }
        const raw = ${JSON.stringify(selector)};
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const [css, f] = raw.split(" >> ");
        let els = [...document.querySelectorAll(css)].filter(vis);
        if (f !== undefined) els = els.filter((e) => (e.textContent || "").includes(f));
        const target = els[0];
        if (!target) { ring.style.opacity = "0"; return; }
        const r = target.getBoundingClientRect();
        const left = Math.max(4, r.left - 5);
        const top = Math.max(4, r.top - 5);
        ring.style.opacity = "1";
        ring.style.left = left + "px";
        ring.style.top = top + "px";
        ring.style.width = Math.min(r.width + 10, 1912 - left) + "px";
        ring.style.height = Math.min(r.height + 10, 960 - top) + "px";
        ring.innerHTML = "";
        const txt = ${JSON.stringify(label ?? "")};
        if (txt) {
          const tag = document.createElement("div");
          tag.style.position = "absolute";
          if (r.top < 38) tag.style.bottom = "-28px";
          else tag.style.top = "-28px";
          if (r.left < 260) tag.style.left = "0px";
          else tag.style.right = "4px";
          tag.style.background = "linear-gradient(135deg,#38bdf8,#818cf8)";
          tag.style.color = "#040814";
          tag.style.fontWeight = "900";
          tag.style.fontSize = "12px";
          tag.style.padding = "3px 10px";
          tag.style.borderRadius = "6px";
          tag.style.whiteSpace = "nowrap";
          tag.style.boxShadow = "0 6px 16px rgba(0,0,0,0.5)";
          tag.style.fontFamily = "-apple-system,BlinkMacSystemFont,sans-serif";
          tag.textContent = txt;
          ring.appendChild(tag);
        }
      })()`);
    },
    clearSpotlight: async () => {
      await c.eval(`(() => {
        const ring = document.getElementById("mc-v1615-spot");
        if (ring) ring.style.opacity = "0";
      })()`);
    },
    showShortcut: async (keys) => {
      await c.eval(`window.__cc?.keys(${JSON.stringify(keys)})`);
    },
    closeModals: async () => {
      for (let i = 0; i < 4; i++) {
        const has = await c.eval<boolean>(
          `!!document.querySelector(".modal-backdrop, .menu")`,
        );
        if (!has) break;
        await c.key("Escape", "Esc");
        await sleep(320);
      }
      await self.clearSpotlight();
    },
    scrubPrivacyDom: async () => {
      try {
        await c.eval(SCRUB_EXPR);
      } catch {}
    },
    qa: async (filename) => {
      mkdirSync(QA_DIR, { recursive: true });
      await self.scrubPrivacyDom();
      await c.screenshot(join(QA_DIR, filename));
    },
    eval: (expr) => c.eval(expr),
  };

  return self;
}

// ---------------------------------------------------------------------------
// 5. Parallel Live macOS Chapter Recording
// ---------------------------------------------------------------------------
async function recordSingleChapter(
  ch: MasterChapter,
  workerId: number,
  fmProcHolder: { proc: ReturnType<typeof Bun.spawn> | null },
  browser: Cdp,
): Promise<ChapterTimeline> {
  mkdirSync(LIVE_DIR, { recursive: true });
  mkdirSync(TIMELINE_DIR, { recursive: true });
  mkdirSync(QA_DIR, { recursive: true });

  console.log(`\n🎬 [W${workerId}] Recording ${ch.id} — ${ch.title}`);

  if (ch.kind !== "live") {
    const steps: StepTiming[] = [];
    let cursor = 0;
    for (const s of ch.steps) {
      const { seconds } = ensureStepAudio(ch.id, s);
      steps.push({
        id: s.id,
        title: s.title,
        detail: s.detail,
        keycaps: s.keycaps ?? [],
        say: s.say,
        start: cursor,
        end: cursor + seconds,
        qaShot: s.qaShot,
      });
      cursor += seconds;
    }
    const tl: ChapterTimeline = {
      id: ch.id,
      num: ch.num,
      badge: ch.badge,
      title: ch.title,
      subtitle: ch.subtitle,
      kind: ch.kind,
      clip: "",
      seconds: cursor,
      steps,
    };
    writeFileSync(
      join(TIMELINE_DIR, `${ch.id}.json`),
      JSON.stringify(tl, null, 2),
    );
    return tl;
  }

  // Stop previous FM server cleanly
  try {
    fmProcHolder.proc?.kill(9);
  } catch {}
  fmProcHolder.proc = null;
  await sleep(300);

  const world = seedMasterWorld(workerId, ch);
  const fmPort = 52200 + workerId * 20;
  const startPath = (
    ch.startPath ?? `${HOME_PLACEHOLDER}/Projects/shop-app`
  ).replace(HOME_PLACEHOLDER, world.home);

  const fm = Bun.spawn(
    [
      process.execPath,
      join(ROOT, "applications", "file_manager_studio.ts"),
      "--server",
      "--port",
      String(fmPort),
      "--home",
      world.home,
      "--data-dir",
      world.data,
      "--path",
      startPath,
    ],
    {
      cwd: "/tmp",
      stdout: "ignore",
      stderr: "ignore",
      env: {
        PATH:
          process.env.PATH ?? "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin",
        HOME: world.home,
        USER: "developer",
        LOGNAME: "developer",
        SCREENSHOT_MODE: "1",
        GRAVEYARD: world.grave,
        SHELL: "/bin/zsh",
        ZDOTDIR: world.zdot,
        OLLAMA_MODELS: OLLAMA_ENV.OLLAMA_MODELS,
        OLLAMA_HOST: process.env.OLLAMA_HOST || "127.0.0.1:11434",
      },
    },
  );
  fmProcHolder.proc = fm;

  const baseUrl = `http://127.0.0.1:${fmPort}`;
  let up = false;
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`${baseUrl}/`)).ok) {
        up = true;
        break;
      }
    } catch {}
    await sleep(200);
  }
  if (!up)
    throw new Error(`[W${workerId}] FM server did not start on :${fmPort}`);

  const url = ch.urlQuery ? `${baseUrl}/${ch.urlQuery}` : `${baseUrl}/`;
  await browser.send("Page.addScriptToEvaluateOnNewDocument", {
    source: AUTO_SCRUB_INIT,
  });
  await browser.goto(url, ch.urlQuery ? "#power-panel" : "#view-tools");
  await browser.eval(AUTO_SCRUB_INIT);
  const d = makeDo(browser, world, baseUrl);

  // Clean toasts so transient hints never obscure menus
  await d.eval(`(() => {
    const t = document.getElementById("toasts");
    if (t) t.style.opacity = "0.94";
  })()`);

  if (!ch.welcome) {
    await d.eval(
      `[...document.querySelectorAll('.dialog button')].find(b => b.textContent.trim() === 'Start')?.click()`,
    );
    await sleep(400);
  }
  if (ch.startView) {
    await d.click(ch.startView, { pause: 600 });
  }
  if (ch.before) await ch.before(d);
  await d.scrubPrivacyDom();
  await sleep(300);

  await browser.startRecording();
  const t0 = browser.getRecordStartTime() || performance.now();
  const steps: StepTiming[] = [];

  for (let i = 0; i < ch.steps.length; i++) {
    const s = ch.steps[i]!;
    const { seconds, introSeconds } = ensureStepAudio(ch.id, s);
    const stepStartPerf = performance.now();
    const start = (stepStartPerf - t0) / 1000;
    d.stepStartMs = stepStartPerf;
    d.stepIntroMs = Math.round(introSeconds * 1000);
    console.log(
      `  [W${workerId}] ${ch.id} ${i + 1}/${ch.steps.length} (${seconds.toFixed(1)}s): ${s.title}`,
    );

    const talk = sleep(seconds * 1000);
    const action = (async () => {
      if (s.act) {
        await sleep(s.leadMs ?? 450);
        try {
          await s.act(d);
        } catch (err) {
          console.warn(
            `    ⚠ [W${workerId}] ${ch.id}/${s.id} action warning: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      await d.scrubPrivacyDom();
      await assertNoUiErrors(d, ch.id, s.id);
      if (s.qaShot) {
        await d.qa(s.qaShot);
      }
    })();

    await Promise.all([talk, action]);
    await sleep(s.holdMs ?? 250);
    await d.clearSpotlight();

    const end = (performance.now() - t0) / 1000;
    steps.push({
      id: s.id,
      title: s.title,
      detail: s.detail,
      keycaps: s.keycaps ?? [],
      say: s.say,
      start,
      end,
      qaShot: s.qaShot,
    });
  }

  const totalSec = steps.at(-1)!.end;
  const clipPath = join(LIVE_DIR, `${ch.id}.mp4`);
  const recInfo = await browser.stopRecording(
    clipPath,
    join(PROJ_DIR, `tmp_frames_${ch.id}`),
    totalSec,
  );
  console.log(
    `  ✅ [W${workerId}] ${ch.id}: ${totalSec.toFixed(1)}s, ${recInfo.frames} frames`,
  );

  const tl: ChapterTimeline = {
    id: ch.id,
    num: ch.num,
    badge: ch.badge,
    title: ch.title,
    subtitle: ch.subtitle,
    kind: ch.kind,
    clip: clipPath,
    seconds: totalSec,
    steps,
  };
  writeFileSync(
    join(TIMELINE_DIR, `${ch.id}.json`),
    JSON.stringify(tl, null, 2),
  );
  return tl;
}

async function runRecordWorker(
  chapters: MasterChapter[],
  workerId: number,
  targetIds: string[],
) {
  const cdpPort = 9620 + workerId * 20;
  const profileDir = `/tmp/cfm_mc_chrome_w${workerId}`;
  const fmHolder: { proc: ReturnType<typeof Bun.spawn> | null } = {
    proc: null,
  };
  const browser = await Cdp.launch(cdpPort, profileDir, VIEW_W, VIEW_H);
  try {
    const picked = chapters.filter((c) => targetIds.includes(c.id));
    for (const ch of picked) {
      await recordSingleChapter(ch, workerId, fmHolder, browser);
    }
  } finally {
    browser.close();
    try {
      fmHolder.proc?.kill(9);
    } catch {}
    rmSync(profileDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// 6. Final Build: Cards + Per-Step HUD + Chapters + SRT/VTT + Thumbnail + Docs
// ---------------------------------------------------------------------------
function fmtSrtTime(sec: number): string {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3_600_000);
  const m = Math.floor((msTotal % 3_600_000) / 60_000);
  const s = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function fmtVttTime(sec: number): string {
  return fmtSrtTime(sec).replace(",", ".");
}

function buildSubtitleChunks(text: string, start: number, end: number) {
  const sentences = (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text])
    .map((s) => s.trim())
    .filter(Boolean);
  const totalChars = Math.max(
    1,
    sentences.reduce((a, s) => a + s.length, 0),
  );
  const dur = Math.max(0.5, end - start);
  const cues: Array<{ start: number; end: number; text: string }> = [];
  let cursor = start;
  for (const s of sentences) {
    const share = (s.length / totalChars) * dur;
    cues.push({ start: cursor, end: Math.min(end, cursor + share), text: s });
    cursor += share;
  }
  return cues;
}

async function generateMasterThumbnail(gfx: Cdp): Promise<void> {
  const toUrl = (name: string) => {
    const p = join(QA_DIR, name);
    return existsSync(p)
      ? `data:image/png;base64,${readFileSync(p).toString("base64")}`
      : "";
  };
  const s1 =
    toUrl("ch19_holiday_christmas.png") || toUrl("ch01_main_window.png");
  const s2 =
    toUrl("ch17_tts_read_along_live.png") || toUrl("ch19_themes_icons_3d.png");
  const s3 =
    toUrl("ch19_holiday_halloween.png") ||
    toUrl("ch17_tts_read_along_mp4.png") ||
    toUrl("ch20_databases_hub.png");

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1280px;height:720px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Inter",sans-serif;color:#fff;background:#04120c}
.wrap{
  position:relative;width:1280px;height:720px;overflow:hidden;
  background:
    radial-gradient(760px 540px at 14% 12%, rgba(22,163,74,0.34), transparent 65%),
    radial-gradient(660px 480px at 88% 88%, rgba(220,38,38,0.28), transparent 65%),
    radial-gradient(500px 400px at 50% 0%, rgba(245,158,11,0.22), transparent 65%),
    linear-gradient(135deg,#04120c 0%,#0b1e16 55%,#07110d 100%);
  padding:42px 48px;display:flex;align-items:center;
}
.left{width:630px;position:relative;z-index:5;display:flex;flex-direction:column;gap:16px}
.badges{display:flex;gap:10px;align-items:center}
.b-ver{
  background:linear-gradient(135deg,#22c55e,#fde68a);color:#04120c;
  font-size:19px;font-weight:900;letter-spacing:0.08em;padding:7px 16px;border-radius:11px;
}
.b-mac{
  background:rgba(220,38,38,0.28);border:2px solid #f59e0b;color:#fef3c7;
  font-size:18px;font-weight:900;padding:6px 15px;border-radius:11px;
}
.headline{
  font-size:74px;font-weight:900;line-height:0.98;letter-spacing:-0.03em;
  text-shadow:0 12px 34px rgba(0,0,0,0.85);
}
.hl{
  background:linear-gradient(92deg,#fde68a 0%,#4ade80 55%,#f87171 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.sub{font-size:24px;font-weight:700;color:#e2e8f0;line-height:1.25}
.pills{display:flex;flex-wrap:wrap;gap:9px;margin-top:4px}
.pill{
  background:rgba(6,24,18,0.92);border:1.5px solid rgba(74,222,128,0.55);
  color:#dcfce7;font-size:17px;font-weight:800;padding:7px 13px;border-radius:10px;
}
.pill.gold{border-color:rgba(245,158,11,0.75);color:#fef3c7}
.collage{position:absolute;right:-20px;top:30px;width:650px;height:660px;z-index:2}
.shot{
  position:absolute;border-radius:16px;overflow:hidden;
  border:2.5px solid rgba(74,222,128,0.72);box-shadow:0 24px 58px rgba(0,0,0,0.86);
}
.shot img{display:block;width:100%;height:100%;object-fit:cover}
.s1{width:540px;height:282px;right:38px;top:16px;transform:rotate(-2.4deg);z-index:2}
.s2{width:560px;height:292px;right:64px;top:212px;transform:rotate(1.6deg);z-index:3;border-color:rgba(245,158,11,0.86)}
.s3{width:500px;height:260px;right:22px;top:418px;transform:rotate(-1.5deg);z-index:4;border-color:rgba(248,113,113,0.82)}
</style></head><body><div class="wrap">
  <div class="left">
    <div class="badges">
      <div class="b-ver">${APP_VER} · HOLIDAY</div>
      <div class="b-mac">🍎 macOS</div>
    </div>
    <div class="headline">HOLIDAY<br><span class="hl">MASTER CLASS</span><br>GUIDE</div>
    <div class="sub">Codecaine File Manager · Pure Voice · Zero Music</div>
    <div class="pills">
      <div class="pill">🎄 18 Holiday Themes</div>
      <div class="pill gold">🗣️ TTS Read-Along</div>
      <div class="pill">🎨 358 Themes</div>
      <div class="pill gold">🗄️ 4 DB Studios</div>
    </div>
  </div>
  <div class="collage">
    ${s1 ? `<div class="shot s1"><img src="${s1}"></div>` : ""}
    ${s2 ? `<div class="shot s2"><img src="${s2}"></div>` : ""}
    ${s3 ? `<div class="shot s3"><img src="${s3}"></div>` : ""}
  </div>
</div></body></html>`;

  const htmlFile = join(ASSETS_DIR, "thumbnail.html");
  writeFileSync(htmlFile, html);
  await gfx.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await gfx.goto(`file://${htmlFile}`, null);
  await gfx.eval(`(() => {
    document.querySelectorAll('div, svg').forEach((el) => {
      if (el instanceof HTMLElement && el.style.zIndex === '2147483647') el.remove();
    });
  })()`);
  const shot = await gfx.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  writeFileSync(FINAL_THUMB, Buffer.from(shot.data, "base64"));
}

async function buildMasterVideo(chapters: MasterChapter[]): Promise<void> {
  mkdirSync(SEG_DIR, { recursive: true });
  mkdirSync(ASSETS_DIR, { recursive: true });

  const totalLive = chapters.filter((c) => c.kind === "live").length;
  const gfx = await Cdp.launch(9615, "/tmp/cfm_mc_chrome_gfx", 1920, 1080);

  const concatFiles: string[] = [];
  const chapterMarks: Array<{
    start: number;
    end: number;
    title: string;
    ch: MasterChapter;
    tl: ChapterTimeline;
  }> = [];
  const allCues: Array<{ start: number; end: number; text: string }> = [];
  let cursor = 0;

  try {
    for (const ch of chapters) {
      const tlPath = join(TIMELINE_DIR, `${ch.id}.json`);
      if (!existsSync(tlPath)) {
        throw new Error(`Missing timeline for ${ch.id}. Run "record" first.`);
      }
      const tl = JSON.parse(readFileSync(tlPath, "utf8")) as ChapterTimeline;

      // For live chapters, render a crisp 3.0s Chapter Divider Card first
      if (ch.kind === "live") {
        const divPng = join(ASSETS_DIR, `divider_${ch.id}.png`);
        const divMp4 = join(SEG_DIR, `${ch.id}_divider.mp4`);
        await renderHtmlPng(
          gfx,
          cardHtmlFor(ch, totalLive, true),
          divPng,
          false,
        );
        runCmd([
          FFMPEG,
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-loop",
          "1",
          "-framerate",
          "30",
          "-i",
          divPng,
          "-f",
          "lavfi",
          "-i",
          "anullsrc=r=48000:cl=stereo",
          "-vf",
          "fade=t=in:st=0:d=0.25,fade=t=out:st=2.75:d=0.25,format=yuv420p",
          "-t",
          "3.0",
          "-c:v",
          "libx264",
          "-profile:v",
          "high",
          "-preset",
          "medium",
          "-crf",
          "14",
          "-r",
          "30",
          "-c:a",
          "aac",
          "-b:a",
          "320k",
          "-ar",
          "48000",
          "-ac",
          "2",
          divMp4,
        ]);
        const chStart = cursor;
        concatFiles.push(divMp4);
        cursor += mediaDuration(divMp4);

        // Assemble step-aligned narration WAV
        const work = join(SEG_DIR, `_a_${ch.id}`);
        rmSync(work, { recursive: true, force: true });
        mkdirSync(work, { recursive: true });
        const aLines: string[] = [];
        for (let i = 0; i < ch.steps.length; i++) {
          const st = tl.steps[i]!;
          const { masterWav, seconds } = ensureStepAudio(ch.id, ch.steps[i]!);
          const slot = Math.max(0.4, st.end - st.start);
          const tempo =
            seconds > slot - 0.05 ? Math.min(1.6, (seconds + 0.05) / slot) : 1;
          const piece = join(work, `a_${i}.wav`);
          const af =
            tempo > 1.003
              ? `atempo=${tempo.toFixed(4)},apad=pad_dur=${(slot + 1).toFixed(3)}`
              : `apad=pad_dur=${(slot + 1).toFixed(3)}`;
          runCmd([
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            masterWav,
            "-af",
            af,
            "-t",
            slot.toFixed(3),
            "-ar",
            "48000",
            "-ac",
            "2",
            piece,
          ]);
          aLines.push(`file '${piece}'`);
          const cueText = ch.steps[i]!.demoSpeech
            ? `${ch.steps[i]!.say} ${ch.steps[i]!.demoSpeech!.text}`
            : ch.steps[i]!.say;
          allCues.push(
            ...buildSubtitleChunks(cueText, cursor + st.start, cursor + st.end),
          );
        }
        writeFileSync(join(work, "list.txt"), aLines.join("\n"));
        const chAudio = join(work, "audio.m4a");
        runCmd([
          FFMPEG,
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          join(work, "list.txt"),
          "-c:a",
          "aac",
          "-b:a",
          "320k",
          chAudio,
        ]);

        // Render per-step 108px bottom HUD overlays & composite onto 1920x972 live clip
        const hudPngs: string[] = [];
        for (let i = 0; i < ch.steps.length; i++) {
          const p = join(ASSETS_DIR, `hud_${ch.id}_${i}.png`);
          await renderHtmlPng(
            gfx,
            hudHtmlFor(ch, ch.steps[i]!, i, ch.steps.length),
            p,
            true,
          );
          hudPngs.push(p);
        }

        const segMp4 = join(SEG_DIR, `${ch.id}.mp4`);
        const inputs = [
          "-i",
          tl.clip,
          ...hudPngs.flatMap((p) => ["-i", p]),
          "-i",
          chAudio,
        ];
        const totalDur = tl.steps.at(-1)!.end;
        let graph = `[0:v]fps=30,scale=1920:${VIEW_H}:flags=lanczos,pad=1920:1080:0:0:color=0x050811[b0]`;
        tl.steps.forEach((st, i) => {
          const t1 = i === 0 ? 0 : st.start;
          const t2 = i === tl.steps.length - 1 ? totalDur + 1 : st.end;
          graph += `;[b${i}][${i + 1}:v]overlay=0:0:enable='between(t,${t1.toFixed(3)},${t2.toFixed(3)})'[b${i + 1}]`;
        });
        graph += `;[b${tl.steps.length}]format=yuv420p[vout]`;

        runCmd([
          FFMPEG,
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          ...inputs,
          "-filter_complex",
          graph,
          "-map",
          "[vout]",
          "-map",
          `${hudPngs.length + 1}:a`,
          "-t",
          totalDur.toFixed(3),
          "-c:v",
          "libx264",
          "-profile:v",
          "high",
          "-preset",
          "medium",
          "-crf",
          "14",
          "-r",
          "30",
          "-c:a",
          "aac",
          "-b:a",
          "320k",
          "-ar",
          "48000",
          "-ac",
          "2",
          segMp4,
        ]);
        rmSync(work, { recursive: true, force: true });

        concatFiles.push(segMp4);
        cursor += mediaDuration(segMp4);
        chapterMarks.push({
          start: chStart,
          end: cursor,
          title: `${String(ch.num).padStart(2, "0")}. ${ch.title}`,
          ch,
          tl,
        });
        console.log(`  📦 Built ${ch.id} (total ${fmtTime(cursor)})`);
        continue;
      }

      // Intro or Outro full-screen spoken card
      const cardPng = join(ASSETS_DIR, `card_${ch.id}.png`);
      await renderHtmlPng(
        gfx,
        cardHtmlFor(ch, totalLive, false),
        cardPng,
        false,
      );
      copyFileSync(cardPng, join(QA_DIR, `${ch.id}.png`));
      const { masterWav, seconds } = ensureStepAudio(ch.id, ch.steps[0]!);
      const segMp4 = join(SEG_DIR, `${ch.id}.mp4`);
      const fadeOut = Math.max(0.3, seconds - 0.35).toFixed(2);
      runCmd([
        FFMPEG,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-loop",
        "1",
        "-framerate",
        "30",
        "-i",
        cardPng,
        "-i",
        masterWav,
        "-vf",
        `fps=30,fade=t=in:st=0:d=0.3,fade=t=out:st=${fadeOut}:d=0.35,format=yuv420p`,
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-t",
        seconds.toFixed(3),
        "-c:v",
        "libx264",
        "-profile:v",
        "high",
        "-preset",
        "medium",
        "-crf",
        "14",
        "-r",
        "30",
        "-c:a",
        "aac",
        "-b:a",
        "320k",
        "-ar",
        "48000",
        "-ac",
        "2",
        segMp4,
      ]);
      const chStart = cursor;
      concatFiles.push(segMp4);
      allCues.push(
        ...buildSubtitleChunks(ch.steps[0]!.say, cursor, cursor + seconds),
      );
      cursor += mediaDuration(segMp4);
      chapterMarks.push({
        start: chStart,
        end: cursor,
        title: ch.kind === "title_card" ? `Welcome - ${ch.title}` : ch.title,
        ch,
        tl,
      });
      console.log(`  📦 Built ${ch.id} (total ${fmtTime(cursor)})`);
    }

    console.log("🖼️  Generating 1280x720 YouTube thumbnail...");
    await generateMasterThumbnail(gfx);
  } finally {
    gfx.close();
    rmSync("/tmp/cfm_mc_chrome_gfx", { recursive: true, force: true });
  }

  // Write FFMETADATA1 chapter markers
  const metaPath = join(ASSETS_DIR, "ffmetadata.txt");
  const metaLines = [
    ";FFMETADATA1",
    `title=Codecaine File Manager ${APP_VER} Complete macOS Master Class`,
    `artist=AI Russell (Ollama Phonon)`,
    `comment=100% brand-new live macOS recordings with SCREENSHOT_MODE=1`,
    "",
  ];
  for (const m of chapterMarks) {
    metaLines.push(
      "[CHAPTER]",
      "TIMEBASE=1/1000",
      `START=${Math.round(m.start * 1000)}`,
      `END=${Math.round(m.end * 1000)}`,
      `title=${m.title.replace(/[\r\n=;#\\]/g, " ")}`,
      "",
    );
  }
  writeFileSync(metaPath, metaLines.join("\n"));

  // Concatenate segments
  const listPath = join(SEG_DIR, "concat_master.txt");
  writeFileSync(
    listPath,
    concatFiles.map((p) => `file '${p}'`).join("\n") + "\n",
  );
  const voiceOnlyMp4 = join(SEG_DIR, "voice_only_master.mp4");
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-c",
    "copy",
    voiceOnlyMp4,
  ]);

  const totalDur = mediaDuration(voiceOnlyMp4);

  console.log(
    "🎙️  Muxing pure voice + live TTS audio (no background music) & embedding chapters...",
  );
  runCmd([
    FFMPEG,
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    voiceOnlyMp4,
    "-i",
    metaPath,
    "-map_metadata",
    "1",
    "-map_chapters",
    "1",
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    FINAL_MP4,
  ]);
  rmSync(voiceOnlyMp4, { force: true });

  // Subtitles (.srt + .vtt)
  const srt = allCues
    .map(
      (c, i) =>
        `${i + 1}\n${fmtSrtTime(c.start)} --> ${fmtSrtTime(c.end)}\n${c.text}\n`,
    )
    .join("\n");
  writeFileSync(FINAL_SRT, srt);

  const vtt =
    "WEBVTT\n\n" +
    allCues
      .map(
        (c, i) =>
          `${i + 1}\n${fmtVttTime(c.start)} --> ${fmtVttTime(c.end)}\n${c.text}\n`,
      )
      .join("\n");
  writeFileSync(FINAL_VTT, vtt);

  // Sync over v1615 filenames too so existing Finder bookmarks/links get the rebuilt Holiday edition
  for (const [src, dstName] of [
    [FINAL_MP4, "codecaine_file_manager_v1615_macos_masterclass_1080p.mp4"],
    [
      FINAL_THUMB,
      "codecaine_file_manager_v1615_macos_masterclass_thumbnail.png",
    ],
    [FINAL_SRT, "codecaine_file_manager_v1615_macos_masterclass.srt"],
    [FINAL_VTT, "codecaine_file_manager_v1615_macos_masterclass.vtt"],
  ] as const) {
    if (existsSync(src)) copyFileSync(src, join(PROD_DIR, dstName));
  }

  // YouTube Upload Kit + Complete Visual Documentation Guide
  writeDocs(chapters, chapterMarks, totalDur);
}

function writeDocs(
  chapters: MasterChapter[],
  marks: Array<{
    start: number;
    end: number;
    title: string;
    ch: MasterChapter;
    tl: ChapterTimeline;
  }>,
  totalDur: number,
): void {
  const finalSec = mediaDuration(FINAL_MP4);
  const sizeMb = (Bun.file(FINAL_MP4).size / 1_048_576).toFixed(1);
  const ytChapters = marks
    .map((m, i) => `${fmtTime(i === 0 ? 0 : m.start)} ${m.title}`)
    .join("\n");

  const ytTitle = `Codecaine File Manager ${APP_VER} Full macOS Master Class - Holiday Edition (Every Feature & AI TTS)`;
  const ytDescription = `Complete, brand-new visual master class & documentation guide for Codecaine File Manager ${APP_VER} (Bun 1.5.0) on macOS - showcased in the Christmas Eve Nutcracker Holiday theme with pure voice narration (no background music), a live tour of Holiday themes, and real Text-to-Speech Read-Along demos!

Install on macOS:
brew install --cask codecaine-file-manager

Releases & Source (MIT):
https://github.com/codecaine-zz/bun_rad_studio/releases/latest

HIGHLIGHTS
- Showcased in the Christmas Eve Nutcracker Pine & Evergreen Holiday theme (zero-blink 358-theme engine)
- Pure, crystal-clear voice narration with zero background music
- Live Holiday Themes Variety Tour (Christmas, New Year's, Halloween, Thanksgiving, 4th of July, Valentine's, St. Patrick's, Easter & Hanukkah)
- Real Text-to-Speech Read-Along examples: word-by-word Teleprompter, Book View & 1080p Read-Along MP4 export
- Every window region, macOS shortcut, Quickbar predicate, Command Palette (Cmd+Shift+P) & 12 templates
- Dual-Pane (F5/F6), Rip Graveyard, AES-256-GCM lock, magic-byte sniffing & Quick Look Pro
- Bun 1.5 Pack: Native Bun.Image (8 presets), Bun.TOML, QuickTime MOV repair & RAD Studio
- Media Merge (6 modes), 500% Audio Boost, 60 Games, Phonon TTS Master & macOS Kindle Reader
- Audio-to-Text AI, Ollama AI, LM Studio Bionic AI, 358 Themes (34 Master) & 4 Database Studios

CHAPTERS
${ytChapters}

#CodecaineFileManager #macOS #BunJS #FileManager #LocalAI #Ollama #PhononTTS #SQLite #OpenSource #Christmas`;

  const ytTags =
    "Codecaine File Manager,macOS File Manager,Bun 1.5,File Manager Tutorial,Master Class,Holiday Themes,Text to Speech Read Along,RAD Studio,Ollama AI,Phonon TTS,Kindle Reader macOS,Audio to Text Whisper,Media Merge Studio,SQLite Studio,MySQL Studio,PostgreSQL Studio,Redis Studio,Open Source macOS App";

  writeFileSync(
    NOTES_MD,
    `# Codecaine File Manager ${APP_VER} - macOS Visual Master Class YouTube Upload Kit

## Technical Specs
- **File:** \`youtube_production/codecaine_file_manager_v1616_macos_masterclass_1080p.mp4\`
- **Resolution & FPS:** \`1920x1080\` @ \`30 fps\` (H.264 High, \`yuv420p\`, CRF 14, \`+faststart\`)
- **Audio:** \`48 kHz\` stereo AAC \`320 kbps\` (\`-16 LUFS\` pure AI Russell narration + live Phonon TTS Read-Along audio, NO background music)
- **Theme:** \`holiday_christmas_nutcracker_hearth\` (Christmas Eve Nutcracker Pine & Evergreen) + Holiday Themes Variety Tour
- **Duration:** \`${fmtTime(finalSec)}\` (\`${totalDur.toFixed(1)}s\`)
- **Size:** \`${sizeMb} MB\`
- **Chapters:** \`${marks.length}\` embedded \`FFMETADATA1\` chapters
- **Subtitles:** \`codecaine_file_manager_v1616_macos_masterclass.srt\` & \`.vtt\`
- **Thumbnail:** \`codecaine_file_manager_v1616_macos_masterclass_thumbnail.png\` (\`1280x720\`)
- **Privacy:** 100% isolated \`/private/tmp/cfm_mc_v1616_w*\` sandbox with \`SCREENSHOT_MODE=1\` & DOM scrubbing

## YouTube Title (${ytTitle.length} chars - limit 100)
\`\`\`text
${ytTitle}
\`\`\`

## YouTube Description (${ytDescription.length} chars - limit 5,000)
\`\`\`text
${ytDescription}
\`\`\`

## YouTube Tags (${ytTags.length} chars - limit 500)
\`\`\`text
${ytTags}
\`\`\`
`,
  );

  const guideSections = marks
    .map((m) => {
      const stepRows = m.ch.steps
        .map((s, idx) => {
          const t = m.tl.steps[idx];
          const ts =
            m.ch.kind === "live" && t
              ? fmtTime(m.start + 3.0 + t.start)
              : fmtTime(m.start);
          const keys = (s.keycaps ?? []).length
            ? `\`${s.keycaps!.join("` `")}\``
            : "-";
          return `| \`${ts}\` | **${s.title}** | ${s.detail} | ${keys} |`;
        })
        .join("\n");
      const anchorId = `ch-${String(m.ch.num).padStart(2, "0")}`;
      return `<a id="${anchorId}"></a>

## ${m.title} (\`${fmtTime(m.start)}\`)

${m.ch.subtitle}

| Timestamp | Step | Visual Walkthrough | macOS Shortcuts |
| :--- | :--- | :--- | :--- |
${stepRows}
`;
    })
    .join("\n---\n\n");

  writeFileSync(
    GUIDE_MD,
    `# Codecaine File Manager ${APP_VER} - Complete macOS Visual Documentation Guide (Holiday Edition)

> **Video Companion:** \`youtube_production/codecaine_file_manager_v1616_macos_masterclass_1080p.mp4\` (\`${fmtTime(finalSec)}\`, \`${sizeMb} MB\`)  
> **Quick Install (macOS):** \`brew install --cask codecaine-file-manager\`  
> **CLI Health Check:** \`codecaine-file-manager doctor\`

Every single frame and narration clip in this guide was freshly recorded against **Codecaine File Manager ${APP_VER}** on **Bun 1.5.0** using isolated macOS demo workspaces (\`SCREENSHOT_MODE=1\`) in the **Christmas Eve Nutcracker Pine & Evergreen** holiday theme, with pure voice narration and live TTS Read-Along demos (no background music).

## Table of Contents

${marks.map((m, i) => `${i + 1}. [${m.title} (\`${fmtTime(i === 0 ? 0 : m.start)}\`)](#ch-${String(m.ch.num).padStart(2, "0")})`).join("\n")}

---

${guideSections}
---

## Quick macOS Command & Shortcut Reference

- **Views:** \`⌥1\` Files · \`⌥2\` Home · \`⌥3\` Tools · \`⌥4\` Split · \`⌥5\` Dual · \`⌥6\` Focus · \`⌥7\` Sidebar
- **Command Palette & Templates:** \`⌘⇧P\` / \`⌘P\` Command Palette · \`⌘⌥F\` Quick-Filter · \`⌘⌥K\` New from Template
- **Preview & File Ops:** \`Space\` Quick Look · \`⌘⌫\` Recycle Bin · \`⇧Delete\` Permanent Delete (2-step Review) · \`⌘⇧Z\` Zip · \`⌘⇧E\` Extract
- **Terminal & Clipboard:** \`⌘J\` Toggle Terminal · \`⌘⌥T\` Open Terminal Here · \`⌘C\`/\`⌘V\` & Smart \`Ctrl+C\`
- **Themes & Settings:** \`⌥U\` Random Ultra Theme · \`⌘,\` Settings · \`⌘⇧/\` Custom Shortcuts · \`F1\` Help
- **CLI Subcommands:** \`codecaine-file-manager ls | info | find | hash | trash | restore | doctor | tts | transcribe | kindle\`

Total chapters: ${chapters.length} · Rendered size: ${sizeMb} MB · Subtitles: \`.srt\` / \`.vtt\`
`,
  );
}

// ---------------------------------------------------------------------------
// 7. Stream & Chapter Audit (`verify`)
// ---------------------------------------------------------------------------
function verifyOutput(): void {
  if (!existsSync(FINAL_MP4)) throw new Error(`Missing ${FINAL_MP4}`);
  const probe = JSON.parse(
    runCmd([
      FFPROBE,
      "-v",
      "error",
      "-show_format",
      "-show_streams",
      "-show_chapters",
      "-of",
      "json",
      FINAL_MP4,
    ]),
  );
  const v = probe.streams.find((s: any) => s.codec_type === "video");
  const a = probe.streams.find((s: any) => s.codec_type === "audio");
  const dur = Number(probe.format.duration);
  const sizeMb = (Number(probe.format.size) / 1_048_576).toFixed(1);
  console.log(`\n=== MP4 AUDIT ===`);
  console.log(`File:     ${FINAL_MP4} (${sizeMb} MB)`);
  console.log(`Duration: ${fmtTime(dur)} (${dur.toFixed(2)}s)`);
  console.log(
    `Video:    ${v?.codec_name} ${v?.profile} ${v?.width}x${v?.height} ${v?.pix_fmt} ${v?.r_frame_rate}`,
  );
  console.log(
    `Audio:    ${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch ${Math.round(Number(a?.bit_rate || 0) / 1000)}kbps`,
  );
  console.log(`Chapters: ${(probe.chapters || []).length}`);

  const extractDir = "/tmp/cfm_mc_verify_frames";
  rmSync(extractDir, { recursive: true, force: true });
  mkdirSync(extractDir, { recursive: true });
  const chList = probe.chapters || [];
  const sampleIdx = [0, 1, 5, 8, 12, 14, 15, 17, 18, 19, 20].filter(
    (i) => i < chList.length,
  );
  for (const idx of sampleIdx) {
    const ch = chList[idx];
    const start = Number(ch.start_time);
    const end = Number(ch.end_time);
    const ts = Math.min(end - 0.5, start + (idx === 0 ? 2 : 8));
    const out = join(extractDir, `ch${String(idx).padStart(2, "0")}.png`);
    runCmd([
      FFMPEG,
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      Math.max(0, ts).toFixed(2),
      "-i",
      FINAL_MP4,
      "-frames:v",
      "1",
      out,
    ]);
  }
  console.log(
    `Extracted ${sampleIdx.length} verification frames -> ${extractDir}`,
  );
}

// ---------------------------------------------------------------------------
// 8. CLI Runner
// ---------------------------------------------------------------------------
export async function runMasterClassCli(
  chapters: MasterChapter[],
  argv: string[],
): Promise<void> {
  const phase = argv[0] || "all";
  const workerFlagIdx = argv.indexOf("--workers");
  const workers =
    workerFlagIdx >= 0 ? Math.max(1, Number(argv[workerFlagIdx + 1]) || 4) : 4;
  const workerExecIdx = argv.indexOf("--worker-id");
  const workerId =
    workerExecIdx >= 0 ? Math.max(1, Number(argv[workerExecIdx + 1]) || 1) : 0;

  const targetIds = argv.filter((a, i) => {
    if (i === 0) return false;
    if (a.startsWith("--")) return false;
    if (workerFlagIdx >= 0 && i === workerFlagIdx + 1) return false;
    if (workerExecIdx >= 0 && i === workerExecIdx + 1) return false;
    return true;
  });

  const selected = targetIds.length
    ? chapters.filter((c) => targetIds.includes(c.id))
    : chapters;

  if (phase === "list") {
    let totalSteps = 0;
    for (const ch of chapters) {
      totalSteps += ch.steps.length;
      console.log(
        `${String(ch.num).padStart(2, "0")}  ${ch.id.padEnd(34)} ${ch.kind.padEnd(10)} ${String(ch.steps.length).padStart(2)} steps  ${ch.title}`,
      );
    }
    console.log(`\nTotal: ${chapters.length} chapters, ${totalSteps} steps`);
    return;
  }

  if (workerId > 0 && phase === "record") {
    await runRecordWorker(
      chapters,
      workerId,
      selected.map((c) => c.id),
    );
    return;
  }

  if (phase === "audio" || phase === "all") {
    console.log(
      `\n=== PHASE: AUDIO (AI Russell · ${selected.length} chapters) ===`,
    );
    let totalSec = 0;
    for (const ch of selected) {
      for (const s of ch.steps) {
        totalSec += ensureStepAudio(ch.id, s).seconds;
      }
    }
    console.log(
      `✅ Total fresh narration audio: ${fmtTime(totalSec)} (${totalSec.toFixed(1)}s)`,
    );
  }

  if (phase === "record" || phase === "all") {
    console.log(
      `\n=== PHASE: RECORD (${selected.length} chapters, ${workers} workers) ===`,
    );
    // Card-only chapters write timelines immediately
    for (const ch of selected.filter((c) => c.kind !== "live")) {
      const dummy = { proc: null };
      await recordSingleChapter(ch, 0, dummy, null as unknown as Cdp);
    }
    const liveIds = selected.filter((c) => c.kind === "live").map((c) => c.id);
    if (liveIds.length > 0) {
      const n = Math.min(workers, liveIds.length);
      const buckets: string[][] = Array.from({ length: n }, () => []);
      liveIds.forEach((id, i) => buckets[i % n]!.push(id));

      const scriptPath = process.argv[1]!;
      const procs = buckets.map((ids, idx) =>
        Bun.spawn(
          [
            process.execPath,
            scriptPath,
            "record",
            "--worker-id",
            String(idx + 1),
            ...ids,
          ],
          { stdout: "inherit", stderr: "inherit" },
        ),
      );
      const codes = await Promise.all(procs.map((p) => p.exited));
      const bad = codes.find((c) => c !== 0);
      if (bad !== undefined) {
        throw new Error(
          `One or more recording workers failed: codes=${codes.join(",")}`,
        );
      }
    }
  }

  if (phase === "build" || phase === "all") {
    console.log(`\n=== PHASE: BUILD MASTER 1080p MP4 ===`);
    await buildMasterVideo(chapters);
  }

  if (phase === "verify" || phase === "all") {
    verifyOutput();
  }
}
