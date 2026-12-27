/**
 * Hardware specification detection, 70% RAM safety ceiling, Mac Apple Silicon MLX exclusivity,
 * curated model catalog, and model classification helpers for Ollama & Bionic.
 *
 * Uses non-blocking {@link runAsyncSubprocess} (with TTL caching) for native system hardware probes
 * and a thin synchronous cached-or-`os.totalmem()`/`os.cpus()` fallback — no synchronous subprocess calls.
 */
import * as os from "os";
import { runAsyncSubprocess } from "./fmAsyncSpawn";
import type { FmContext } from "./fmCore";

// ---------------------------------------------------------------------------------------------------------------
// 1. Hardware Specs, Apple Silicon MLX Exclusivity & 70% RAM Safety Ceiling
// ---------------------------------------------------------------------------------------------------------------

/**
 * Host system memory classification tier used to enforce the 70% RAM safety ceiling for local models.
 */
export type RamSafetyTier =
  "under_8gb" | "8gb_to_16gb" | "17gb_to_32gb" | "33gb_plus";

/**
 * Detected host CPU, architecture, total RAM, 70% safe memory budget, and parameter ceiling specifications.
 */
export interface OllamaHardwareSpecs {
  platform: string;
  arch: string;
  isAppleSiliconMac: boolean;
  mlxExclusivityActive: boolean;
  cpuModel: string;
  cpuCores: number;
  totalRamBytes: number;
  totalRamGb: number;
  safeMemoryBudgetBytes: number;
  safeMemoryBudgetGb: number;
  ramTier: RamSafetyTier;
  tierLabel: string;
  maxParametersB: number;
  blockedAboveParametersB: number;
  policySummary: string;
}

/** TTL for cached native hardware probe results (5 minutes). */
export const HARDWARE_CACHE_TTL_MS = 5 * 60_000;

interface CachedHostHardware {
  at: number;
  totalRamBytes: number;
  cpuModel: string;
  cpuCores: number;
}

let cachedHostHardware: CachedHostHardware | null = null;
let inflightHostProbe: Promise<CachedHostHardware> | null = null;

/** Clears the cached host hardware probe (intended for tests). */
export function clearHardwareSpecsCache(): void {
  cachedHostHardware = null;
  inflightHostProbe = null;
}

/**
 * Detects the true native host CPU architecture, even when running an x64 Bun binary
 * under Windows 11 ARM64 emulation (e.g., Parallels Desktop on Apple Silicon Mac where
 * `process.arch` is `"x64"` but `PROCESSOR_ARCHITEW6432` / `PROCESSOR_ARCHITECTURE` is `"ARM64"`).
 */
export function detectNativeHostArch(
  platform: string,
  overrideArch?: string,
): string {
  if (overrideArch) return overrideArch;
  if (platform === "darwin" && process.platform !== "darwin") return "arm64";
  if (platform === "win32") {
    const winEnvArch =
      `${process.env.PROCESSOR_ARCHITEW6432 || ""} ${process.env.PROCESSOR_ARCHITECTURE || ""}`.toLowerCase();
    if (winEnvArch.includes("arm64") || winEnvArch.includes("aarch64")) {
      return "arm64";
    }
  }
  return (process.arch as string) === "aarch64" ? "arm64" : process.arch;
}

function readOsFallbackHardware(): CachedHostHardware {
  let totalRamBytes = 0;
  let cpuModel = "";
  let cpuCores = 0;
  try {
    const mem = os.totalmem();
    if (Number.isFinite(mem) && mem > 0) totalRamBytes = mem;
  } catch {}
  try {
    const list = os.cpus();
    if (Array.isArray(list) && list.length > 0) {
      cpuCores = list.length;
      cpuModel = String(list[0]?.model || "").trim();
    }
  } catch {}
  return { at: Date.now(), totalRamBytes, cpuModel, cpuCores };
}

async function probeHostHardwareAsync(): Promise<CachedHostHardware> {
  const base = readOsFallbackHardware();
  let totalRamBytes = base.totalRamBytes;
  let cpuModel = base.cpuModel;
  let cpuCores = base.cpuCores;
  const plat = process.platform;

  try {
    if (plat === "darwin") {
      const [memRes, modelRes, ncpuRes] = await Promise.all([
        runAsyncSubprocess(["sysctl", "-n", "hw.memsize"], {
          timeoutMs: 2500,
          maxOutputBytes: 4096,
        }).catch(() => null),
        runAsyncSubprocess(["sysctl", "-n", "machdep.cpu.brand_string"], {
          timeoutMs: 2500,
          maxOutputBytes: 4096,
        }).catch(() => null),
        runAsyncSubprocess(["sysctl", "-n", "hw.ncpu"], {
          timeoutMs: 2500,
          maxOutputBytes: 4096,
        }).catch(() => null),
      ]);
      const parsedMem =
        memRes?.exitCode === 0 ? Number(memRes.stdout.trim()) : NaN;
      if (Number.isFinite(parsedMem) && parsedMem > 0)
        totalRamBytes = parsedMem;
      const parsedModel =
        modelRes?.exitCode === 0 ? modelRes.stdout.trim() : "";
      if (parsedModel) cpuModel = parsedModel;
      const parsedCores =
        ncpuRes?.exitCode === 0 ? Number(ncpuRes.stdout.trim()) : NaN;
      if (Number.isFinite(parsedCores) && parsedCores > 0)
        cpuCores = parsedCores;
    } else if (plat === "linux") {
      const [memRes, nprocRes] = await Promise.all([
        runAsyncSubprocess(["grep", "MemTotal", "/proc/meminfo"], {
          timeoutMs: 2500,
          maxOutputBytes: 4096,
        }).catch(() => null),
        runAsyncSubprocess(["nproc"], {
          timeoutMs: 2500,
          maxOutputBytes: 4096,
        }).catch(() => null),
      ]);
      if (memRes?.exitCode === 0) {
        const m = /(\d+)\s*kB/i.exec(memRes.stdout.trim());
        if (m) totalRamBytes = Number(m[1]) * 1024;
      }
      const parsedCores =
        nprocRes?.exitCode === 0 ? Number(nprocRes.stdout.trim()) : NaN;
      if (Number.isFinite(parsedCores) && parsedCores > 0)
        cpuCores = parsedCores;
    } else if (plat === "win32") {
      const memRes = await runAsyncSubprocess(
        [
          "powershell",
          "-NoProfile",
          "-Command",
          "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory",
        ],
        {
          timeoutMs: 4000,
          maxOutputBytes: 4096,
          windowsHide: true,
        },
      ).catch(() => null);
      const parsedMem =
        memRes?.exitCode === 0 ? Number(memRes.stdout.trim()) : NaN;
      if (Number.isFinite(parsedMem) && parsedMem > 0)
        totalRamBytes = parsedMem;
    }
  } catch {}

  return {
    at: Date.now(),
    totalRamBytes,
    cpuModel,
    cpuCores,
  };
}

function buildHardwareSpecs(
  platform: string,
  arch: string,
  rawRamBytes: number,
  rawCpuModel: string,
  rawCpuCores: number,
): OllamaHardwareSpecs {
  const isAppleSiliconMac = platform === "darwin" && arch === "arm64";
  const totalRamBytes =
    rawRamBytes && rawRamBytes > 0 ? rawRamBytes : 16 * 1024 * 1024 * 1024;
  const cpuModel = rawCpuModel
    ? rawCpuModel
    : isAppleSiliconMac
      ? "Apple Silicon (ARM64)"
      : `${platform.toUpperCase()} ${arch}`;
  const cpuCores = rawCpuCores && rawCpuCores > 0 ? rawCpuCores : 8;

  const totalRamGb = Math.round((totalRamBytes / 1024 ** 3) * 100) / 100;
  // Rule B: Strict 70% RAM Safety Ceiling (keeping 30% free for the OS and Codecaine File Manager)
  const safeMemoryBudgetBytes = Math.floor(totalRamBytes * 0.7);
  const safeMemoryBudgetGb =
    Math.round((safeMemoryBudgetBytes / 1024 ** 3) * 100) / 100;

  let ramTier: RamSafetyTier;
  let tierLabel: string;
  let maxParametersB: number;
  let blockedAboveParametersB: number;
  let policySummary: string;

  if (totalRamGb < 8) {
    ramTier = "under_8gb";
    tierLabel = "Under 8 GB RAM (Tiny & Utility Tier)";
    maxParametersB = 4.2;
    blockedAboveParametersB = 7;
    policySummary = `Under 8 GB RAM (${totalRamGb} GB total · ${safeMemoryBudgetGb} GB 70% Safe Budget): Only compact models (1B–4B parameters like qwen3.5:4b, qwen3.5:2b, lfm3-omni) plus phonon, nimble, and clef-flash are allowed. 7B+ models are blocked.`;
  } else if (totalRamGb <= 16) {
    ramTier = "8gb_to_16gb";
    tierLabel = "8 GB – 16 GB RAM (Standard 7B–8B Tier)";
    maxParametersB = 9.5;
    blockedAboveParametersB = 13;
    policySummary = `8–16 GB RAM (${totalRamGb} GB total · ${safeMemoryBudgetGb} GB 70% Safe Budget): Models up to 7B–8B parameters are allowed. 13B+ models are blocked.`;
  } else if (totalRamGb <= 32) {
    ramTier = "17gb_to_32gb";
    tierLabel = "17 GB – 32 GB RAM (Pro 14B–32B Tier)";
    maxParametersB = 34;
    blockedAboveParametersB = 70;
    policySummary = `17–32 GB RAM (${totalRamGb} GB total · ${safeMemoryBudgetGb} GB 70% Safe Budget): Models up to 14B–32B parameters are allowed. 70B+ models are blocked.`;
  } else {
    ramTier = "33gb_plus";
    tierLabel = "33 GB – 64+ GB RAM (Workstation 70B+ Tier)";
    maxParametersB = 120;
    blockedAboveParametersB = 200;
    policySummary = `33–64+ GB RAM (${totalRamGb} GB total · ${safeMemoryBudgetGb} GB 70% Safe Budget): Large models up to 70B+ parameters are allowed within the ${safeMemoryBudgetGb} GB Safe Memory Budget.`;
  }

  return {
    platform,
    arch,
    isAppleSiliconMac,
    mlxExclusivityActive: isAppleSiliconMac,
    cpuModel,
    cpuCores,
    totalRamBytes,
    totalRamGb,
    safeMemoryBudgetBytes,
    safeMemoryBudgetGb,
    ramTier,
    tierLabel,
    ramTierLabel: tierLabel,
    maxParametersB,
    blockedAboveParametersB,
    policySummary,
  } as OllamaHardwareSpecs & { ramTierLabel: string };
}

/**
 * Non-blocking, TTL-cached hardware specification detector backed by {@link runAsyncSubprocess}.
 * Repeated calls within {@link HARDWARE_CACHE_TTL_MS} return immediately in O(1).
 */
export async function detectHardwareSpecsAsync(
  ctx?: FmContext,
  overrides?: {
    platform?: string;
    arch?: string;
    totalRamBytes?: number;
    cpuModel?: string;
    cpuCores?: number;
  },
): Promise<OllamaHardwareSpecs> {
  const platform =
    overrides?.platform ??
    ctx?.ollama?.platform ??
    ctx?.platform ??
    process.platform;
  const arch = detectNativeHostArch(
    platform,
    overrides?.arch ?? ctx?.ollama?.arch,
  );
  let totalRamBytes =
    overrides?.totalRamBytes ?? ctx?.ollama?.totalRamBytes ?? 0;
  let cpuModel = overrides?.cpuModel ?? ctx?.ollama?.cpuModel ?? "";
  let cpuCores = overrides?.cpuCores ?? ctx?.ollama?.cpuCores ?? 0;

  if (
    platform === process.platform &&
    (!totalRamBytes || totalRamBytes <= 0 || !cpuModel || !cpuCores)
  ) {
    const now = Date.now();
    let probed: CachedHostHardware;
    if (
      cachedHostHardware &&
      now - cachedHostHardware.at < HARDWARE_CACHE_TTL_MS
    ) {
      probed = cachedHostHardware;
    } else {
      if (!inflightHostProbe) {
        inflightHostProbe = probeHostHardwareAsync()
          .then((res) => {
            cachedHostHardware = res;
            return res;
          })
          .finally(() => {
            inflightHostProbe = null;
          });
      }
      probed = await inflightHostProbe;
    }
    if (!totalRamBytes || totalRamBytes <= 0)
      totalRamBytes = probed.totalRamBytes;
    if (!cpuModel) cpuModel = probed.cpuModel;
    if (!cpuCores || cpuCores <= 0) cpuCores = probed.cpuCores;
  }

  return buildHardwareSpecs(platform, arch, totalRamBytes, cpuModel, cpuCores);
}

/**
 * Synchronous hardware inspection using cached probe results or native `os.totalmem()` / `os.cpus()`
 * fallback (no synchronous subprocess calls). Prefer {@link detectHardwareSpecsAsync} on request paths.
 */
export function inspectOllamaHardware(
  ctx?: FmContext,
  overrides?: {
    platform?: string;
    arch?: string;
    totalRamBytes?: number;
    cpuModel?: string;
    cpuCores?: number;
  },
): OllamaHardwareSpecs {
  const platform =
    overrides?.platform ??
    ctx?.ollama?.platform ??
    ctx?.platform ??
    process.platform;
  const arch = detectNativeHostArch(
    platform,
    overrides?.arch ?? ctx?.ollama?.arch,
  );
  let totalRamBytes =
    overrides?.totalRamBytes ?? ctx?.ollama?.totalRamBytes ?? 0;
  let cpuModel = overrides?.cpuModel ?? ctx?.ollama?.cpuModel ?? "";
  let cpuCores = overrides?.cpuCores ?? ctx?.ollama?.cpuCores ?? 0;

  if (platform === process.platform) {
    if (!totalRamBytes || totalRamBytes <= 0 || !cpuModel || !cpuCores) {
      const source =
        cachedHostHardware &&
        Date.now() - cachedHostHardware.at < HARDWARE_CACHE_TTL_MS
          ? cachedHostHardware
          : readOsFallbackHardware();
      if (!totalRamBytes || totalRamBytes <= 0)
        totalRamBytes = source.totalRamBytes;
      if (!cpuModel) cpuModel = source.cpuModel;
      if (!cpuCores || cpuCores <= 0) cpuCores = source.cpuCores;
    }
  }

  return buildHardwareSpecs(platform, arch, totalRamBytes, cpuModel, cpuCores);
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Model Classification Helpers
// ---------------------------------------------------------------------------------------------------------------

/** Tiny specialized utility models that are always allowed on Apple Silicon and low-RAM tiers. */
export const UTILITY_MODEL_NAMES = new Set([
  "phonon",
  "nimble",
  "tev1",
  "clef",
  "clef-flash",
]);

/**
 * Cross-platform Text-to-Audio / Speech LLM models for Linux, Windows, and Intel macOS
 * (where Apple Silicon MLX `phonon` is not supported).
 */
export const CROSS_PLATFORM_SPEECH_MODEL_NAMES = new Set([
  "orpheus",
  "orpheus-tts",
  "kokoro",
  "oute-tts",
  "outetts",
  "parler-tts",
  "llasa",
  "lfm3-omni",
  "bark",
  "csm",
  "fish-speech",
]);

/**
 * Maps shorthand cross-platform speech model tags (`orpheus:latest`, `kokoro:latest`, `oute-tts:latest`)
 * to verified upstream `registry.ollama.ai` model tags (`legraphista/Orpheus:latest`, `lfm3-omni:latest`, `mannix/outetts:0.3`)
 * whenever a real Ollama daemon reports `pull model manifest: file does not exist` for the un-namespaced alias.
 */
export function resolveSpeechModelRegistryFallback(
  modelName: string,
): string | null {
  const base = baseModelName(modelName);
  const lower = String(modelName || "")
    .trim()
    .toLowerCase();
  if (lower.includes("/")) return null;
  if (base === "orpheus" || base === "orpheus-tts")
    return "legraphista/Orpheus:latest";
  if (base === "kokoro") return "lfm3-omni:latest";
  if (base === "oute-tts" || base === "outetts") return "mannix/outetts:0.3";
  if (base === "parler-tts" || base === "llasa")
    return "legraphista/Orpheus:latest";
  return null;
}

/**
 * Set of Ollama model names supporting the SystemOne (`/v1/systemone`) decision engine.
 */
export const DECISION_MODEL_NAMES = new Set([
  "nimble",
  "tev1",
  "clef",
  "clef-flash",
  "clef:cloud",
  "d3",
]);

/**
 * Set of SystemOne decision models that also support multimodal vision inputs.
 */
export const VISION_DECISION_MODEL_NAMES = new Set([
  "clef",
  "clef-flash",
  "clef:cloud",
  "d3",
]);

/**
 * Extracts the lowercase base model name without namespace prefix or tag suffix (e.g. `library/qwen3.5:4b` -> `qwen3.5`).
 */
export function baseModelName(model: string): string {
  const clean = String(model || "")
    .trim()
    .toLowerCase();
  const colon = clean.indexOf(":");
  const base = colon >= 0 ? clean.slice(0, colon) : clean;
  const slash = base.lastIndexOf("/");
  return slash >= 0 ? base.slice(slash + 1) : base;
}

/**
 * Checks whether a model tag refers to a cloud-hosted Ollama model (`:cloud` or `-cloud`).
 */
export function isCloudModelName(model: string): boolean {
  const clean = String(model || "")
    .trim()
    .toLowerCase();
  return clean.endsWith(":cloud") || clean.endsWith("-cloud");
}

/**
 * Checks whether a model name refers to the Apple Silicon `phonon` TTS model.
 */
export function isPhononModelName(model: string): boolean {
  return baseModelName(model) === "phonon";
}

/**
 * Checks whether a model name refers to one of the supported cross-platform speech synthesis models.
 */
export function isCrossPlatformSpeechModelName(model: string): boolean {
  return CROSS_PLATFORM_SPEECH_MODEL_NAMES.has(baseModelName(model));
}

/**
 * Checks whether a model name is a speech/TTS model (`phonon` or a cross-platform speech model).
 */
export function isSpeechModelName(model: string): boolean {
  return isPhononModelName(model) || isCrossPlatformSpeechModelName(model);
}

/**
 * Checks whether a model name is a lightweight specialized utility model (`phonon`, `nimble`, `tev1`, `clef`, `clef-flash`).
 */
export function isUtilityModelName(model: string): boolean {
  return UTILITY_MODEL_NAMES.has(baseModelName(model));
}

/**
 * Checks whether a model supports the SystemOne (`/v1/systemone`) decision capability.
 */
export function isDecisionModelName(
  model: string,
  capabilities: string[] = [],
): boolean {
  if (capabilities.includes("decision")) return true;
  const clean = String(model || "")
    .trim()
    .toLowerCase();
  if (DECISION_MODEL_NAMES.has(clean)) return true;
  return DECISION_MODEL_NAMES.has(baseModelName(model));
}

/**
 * Checks whether a model is a SystemOne decision model capable of evaluating images.
 */
export function isVisionDecisionModel(
  model: string,
  capabilities: string[] = [],
): boolean {
  const clean = String(model || "")
    .trim()
    .toLowerCase();
  const base = baseModelName(model);
  if (base === "clef" || base === "clef-flash" || clean === "clef:cloud")
    return true;
  return (
    isDecisionModelName(model, capabilities) && capabilities.includes("vision")
  );
}

/**
 * Alias for `isVisionDecisionModel` indicating whether a decision model can inspect image attachments.
 */
export const canJudgeImagesInDecision = isVisionDecisionModel;

// ---------------------------------------------------------------------------------------------------------------
// 3. MLX Detection, Memory Estimation, Model Catalog & Hardware Guard
// ---------------------------------------------------------------------------------------------------------------

/**
 * Checks whether a model is MLX-optimized (Apple Silicon native runner/safetensors/mlx tag)
 * or a specialized utility model (`phonon`, `nimble`, `tev1`, `clef`, `clef-flash`).
 */
export function isMlxOptimizedModel(model: {
  name: string;
  runner?: string;
  format?: string;
  quantization?: string;
  family?: string;
}): boolean {
  const nameLower = String(model.name || "").toLowerCase();
  const runnerLower = String(model.runner || "").toLowerCase();
  const formatLower = String(model.format || "").toLowerCase();
  const quantLower = String(model.quantization || "").toLowerCase();
  const familyLower = String(model.family || "").toLowerCase();

  if (nameLower.includes("non-mlx")) return false;
  if (runnerLower === "mlx") return true;
  if (
    nameLower.includes("mlx") ||
    nameLower.includes("mxfp") ||
    nameLower.includes("nvfp4") ||
    nameLower.startsWith("lfm3") ||
    nameLower.startsWith("d3:") ||
    nameLower.startsWith("qwen3.5") ||
    nameLower.startsWith("gpt-oss") ||
    nameLower.includes("openai/gpt-oss")
  ) {
    return true;
  }
  if (quantLower.includes("mxfp") || quantLower.includes("nvfp")) return true;
  if (formatLower === "safetensors") return true;
  if (
    familyLower.includes("phonon") ||
    familyLower.includes("lfm3") ||
    familyLower.includes("qwen35") ||
    familyLower.includes("qwen3.5") ||
    familyLower.includes("gpt-oss") ||
    familyLower.includes("gpt_oss")
  ) {
    return true;
  }
  if (isUtilityModelName(nameLower)) return true;
  return false;
}

/**
 * Parses parameter count in billions (B) and estimated memory requirement in bytes for any model.
 */
export function estimateModelMemoryAndParams(model: {
  name: string;
  sizeBytes?: number;
  parameterSize?: string;
  parameterCount?: number;
  quantization?: string;
}): {
  parameterBillions: number;
  estimatedRamBytes: number;
  estimatedRamGb: number;
} {
  const nameLower = String(model.name || "").toLowerCase();
  if (isCloudModelName(nameLower)) {
    return { parameterBillions: 0, estimatedRamBytes: 0, estimatedRamGb: 0 };
  }
  const base = baseModelName(nameLower);
  if (base === "phonon") {
    return {
      parameterBillions: 0.044,
      estimatedRamBytes: 220 * 1024 * 1024,
      estimatedRamGb: 0.22,
    };
  }
  if (base === "kokoro") {
    return {
      parameterBillions: 0.082,
      estimatedRamBytes: 340 * 1024 * 1024,
      estimatedRamGb: 0.34,
    };
  }
  if (
    base === "oute-tts" ||
    base === "outetts" ||
    base === "parler-tts" ||
    base === "llasa"
  ) {
    const sz =
      model.sizeBytes && model.sizeBytes > 0
        ? model.sizeBytes
        : 1100 * 1024 * 1024;
    return {
      parameterBillions: 1.0,
      estimatedRamBytes: sz,
      estimatedRamGb: Math.round((sz / 1024 ** 3) * 100) / 100,
    };
  }
  if (base === "orpheus" || base === "orpheus-tts" || base === "bark") {
    const sz =
      model.sizeBytes && model.sizeBytes > 0
        ? model.sizeBytes
        : Math.round(2.1 * 1024 ** 3);
    return {
      parameterBillions: 3.0,
      estimatedRamBytes: sz,
      estimatedRamGb: Math.round((sz / 1024 ** 3) * 100) / 100,
    };
  }
  if (base === "nimble" || base === "clef-flash" || base === "tev1") {
    const sz =
      model.sizeBytes && model.sizeBytes > 0
        ? model.sizeBytes
        : 900 * 1024 * 1024;
    return {
      parameterBillions: 1.2,
      estimatedRamBytes: sz,
      estimatedRamGb: Math.round((sz / 1024 ** 3) * 100) / 100,
    };
  }
  if (base === "clef") {
    const sz =
      model.sizeBytes && model.sizeBytes > 0
        ? model.sizeBytes
        : Math.round(2.4 * 1024 ** 3);
    return {
      parameterBillions: 2.5,
      estimatedRamBytes: sz,
      estimatedRamGb: Math.round((sz / 1024 ** 3) * 100) / 100,
    };
  }

  let paramsB = 0;
  if (typeof model.parameterCount === "number" && model.parameterCount > 0) {
    paramsB = model.parameterCount / 1e9;
  } else if (
    typeof model.parameterSize === "string" &&
    model.parameterSize.trim()
  ) {
    const m = /^([\d.]+)\s*([BMTK])/i.exec(model.parameterSize.trim());
    if (m) {
      const val = Number(m[1]);
      const unit = m[2]!.toUpperCase();
      if (unit === "B") paramsB = val;
      else if (unit === "M") paramsB = val / 1000;
      else if (unit === "T") paramsB = val * 1000;
    }
  }

  // Also check explicit `:70b`, `:32b`, `:14b`, `:13b`, `:9b`, `:8b`, `:7b`, `:4b`, `:3b`, `:2b`, `:1b` in model name
  const tagMatch = /(?:[:_-]|^)(\d+(?:\.\d+)?)b(?![a-z0-9])/i.exec(nameLower);
  if (tagMatch) {
    const fromTag = Number(tagMatch[1]);
    if (Number.isFinite(fromTag) && fromTag > 0) {
      // If parameterSize wasn't given, or tag explicitly states the nominal tier (e.g. 7b, 13b, 70b), use it
      if (!paramsB || Math.abs(fromTag - paramsB) < 2) {
        paramsB = fromTag;
      }
    }
  }

  if (!paramsB) {
    if (model.sizeBytes && model.sizeBytes > 0) {
      paramsB = Math.max(
        0.5,
        Math.round((model.sizeBytes / (0.75 * 1024 ** 3)) * 10) / 10,
      );
    } else {
      paramsB = 3.0;
    }
  }

  let estimatedRamBytes = 0;
  if (model.sizeBytes && model.sizeBytes > 0) {
    // Model weights + ~15% KV cache / runtime overhead
    estimatedRamBytes = Math.round(model.sizeBytes * 1.12);
  } else {
    const quant = String(model.quantization || nameLower).toLowerCase();
    const bytesPerParam =
      quant.includes("bf16") || quant.includes("fp16")
        ? 2.1
        : quant.includes("fp8") || quant.includes("q8")
          ? 1.15
          : 0.72;
    estimatedRamBytes = Math.round(
      paramsB * bytesPerParam * 1024 ** 3 + 350 * 1024 * 1024,
    );
  }

  const estimatedRamGb =
    Math.round((estimatedRamBytes / 1024 ** 3) * 100) / 100;
  return {
    parameterBillions: Math.round(paramsB * 100) / 100,
    estimatedRamBytes,
    estimatedRamGb,
  };
}

/**
 * Result of evaluating whether a model satisfies Apple Silicon MLX exclusivity and the 70% RAM safety ceiling.
 */
export interface HardwareGuardVerdict {
  allowed: boolean;
  code: "OK" | "HARDWARE_RAM_REFUSAL" | "HARDWARE_MLX_EXCLUSIVITY";
  model: string;
  isCloud: boolean;
  isMlx: boolean;
  isUtility: boolean;
  parameterBillions: number;
  estimatedRamBytes: number;
  estimatedRamGb: number;
  safeMemoryBudgetBytes: number;
  safeMemoryBudgetGb: number;
  totalRamGb: number;
  ramTier: RamSafetyTier;
  reason: string;
  suggestedLocalModel: string;
  suggestedCloudModel: string;
}

/**
 * Curated catalog of models across capabilities so the agent can always recommend a hardware-fitted
 * MLX / local model or `:cloud` alternative.
 */
export interface CatalogModelSpec {
  name: string;
  label: string;
  parameterSize: string;
  parameterBillions: number;
  estimatedRamGb: number;
  runner: "mlx" | "standard" | "cloud";
  capabilities: string[];
  description: string;
}

/**
 * Default general-purpose multimodal chat and vision model tag (`qwen3.5:latest`).
 */
export const DEFAULT_GENERAL_CHAT_MODEL = "qwen3.5:latest";
/**
 * Default compact multimodal chat and vision model tag for lower-RAM systems (`qwen3.5:4b`).
 */
export const DEFAULT_COMPACT_CHAT_MODEL = "qwen3.5:4b";

/**
 * Curated list of Ollama local, MLX, utility, and `:cloud` models with RAM and capability metadata.
 */
export const CURATED_MODEL_CATALOG: CatalogModelSpec[] = [
  {
    name: "qwen3.5:latest",
    label:
      "Qwen 3.5 (Default General-Purpose Multimodal Chat, Vision, Deep Thinking & Tools — macOS, Windows & Linux)",
    parameterSize: "4B",
    parameterBillions: 4.0,
    estimatedRamGb: 3.1,
    runner: "mlx",
    capabilities: ["completion", "vision", "tools", "thinking", "mlx"],
    description:
      "Default general-purpose LLM across macOS, Windows, and Linux supporting Chat, Vision, Code, Deep Thinking, and Tool Calling (`ollama run qwen3.5`).",
  },
  {
    name: "qwen3.5:4b",
    label:
      "Qwen 3.5 4B (Compact Multimodal Vision, Deep Thinking & Tools — Smaller Memory Computers)",
    parameterSize: "4B",
    parameterBillions: 4.0,
    estimatedRamGb: 3.1,
    runner: "mlx",
    capabilities: ["completion", "vision", "tools", "thinking", "mlx"],
    description:
      "Official Qwen 3.5 4B (`qwen3.5:4b`) multimodal Chat, Vision, Deep Thinking & Tool-Calling model tailored for smaller memory computers on macOS, Windows, and Linux.",
  },
  {
    name: "gpt-oss:20b",
    label:
      "OpenAI gpt-oss 20B (Multi-Level Reasoning: Low / Medium / High + Tools — MXFP4)",
    parameterSize: "20B",
    parameterBillions: 20.0,
    estimatedRamGb: 13.8,
    runner: "mlx",
    capabilities: ["completion", "tools", "thinking", "mlx"],
    description:
      'OpenAI gpt-oss 20B open-weight reasoning model with selectable Low, Medium, and High thinking effort levels (`think: "low" | "medium" | "high"`).',
  },
  {
    name: "gpt-oss:120b",
    label:
      "OpenAI gpt-oss 120B (Pro Multi-Level Reasoning: Low / Medium / High + Tools — MXFP4)",
    parameterSize: "120B",
    parameterBillions: 120.0,
    estimatedRamGb: 65.0,
    runner: "mlx",
    capabilities: ["completion", "tools", "thinking", "mlx"],
    description:
      'OpenAI gpt-oss 120B frontier open-weight reasoning model with selectable Low, Medium, and High thinking effort levels (`think: "low" | "medium" | "high"`).',
  },
  {
    name: "deepseek-r1:8b",
    label: "DeepSeek-R1 8B (Native Chain-of-Thought Reasoning & Code)",
    parameterSize: "8B",
    parameterBillions: 8.0,
    estimatedRamGb: 5.2,
    runner: "mlx",
    capabilities: ["completion", "thinking", "mlx"],
    description:
      "DeepSeek-R1 8B reasoning model with `<think>...</think>` chain-of-thought traces and configurable thinking budget.",
  },
  {
    name: "cogito:8b",
    label:
      "Cogito v1 8B (Hybrid Toggleable On/Off Deep Thinking & Tool Calling)",
    parameterSize: "8B",
    parameterBillions: 8.0,
    estimatedRamGb: 5.1,
    runner: "mlx",
    capabilities: ["completion", "tools", "thinking", "mlx"],
    description:
      "Hybrid reasoning model that lets you toggle thinking On (`think: true`) or Off (`think: false`) per message.",
  },
  {
    name: "lfm3:latest",
    label: "LFM3 1.7B MLX (Ultra-Fast Chat, Tools & Thinking)",
    parameterSize: "1.7B",
    parameterBillions: 1.7,
    estimatedRamGb: 1.8,
    runner: "mlx",
    capabilities: ["completion", "tools", "thinking", "mlx"],
    description:
      "Compact Apple Silicon MLX model with deep thinking and tool calling. Fits even under 8 GB RAM.",
  },
  {
    name: "lfm3-vl:2b-mlx-bf16",
    label: "LFM3-VL 2B MLX BF16 (Vision, Chat, Tools & Thinking)",
    parameterSize: "1.9B",
    parameterBillions: 1.9,
    estimatedRamGb: 3.9,
    runner: "mlx",
    capabilities: ["completion", "vision", "tools", "thinking", "mlx"],
    description:
      "Native Apple Silicon MLX vision-language model for inspecting screenshots, OCR, and multimodal chat.",
  },
  {
    name: "lfm3-omni:2b-mlx-bf16",
    label: "LFM3-Omni 2B MLX BF16 (Multimodal Vision, Audio & Chat)",
    parameterSize: "2.2B",
    parameterBillions: 2.2,
    estimatedRamGb: 4.5,
    runner: "mlx",
    capabilities: ["completion", "vision", "tools", "audio", "speech", "mlx"],
    description:
      "Native Apple Silicon MLX omni model supporting text, vision, tools, and audio.",
  },
  {
    name: "phonon",
    label: "Gradium Phonon TTS (Neural Speech Synthesizer)",
    parameterSize: "43.6M",
    parameterBillions: 0.044,
    estimatedRamGb: 0.22,
    runner: "mlx",
    capabilities: ["speech", "mlx"],
    description:
      "Dedicated real-time neural text-to-speech engine with 38+ voices (`/v1/audio/speech`).",
  },
  {
    name: "nimble",
    label: "Nimble (SystemOne Decision Engine — Text & JSON)",
    parameterSize: "1.2B",
    parameterBillions: 1.2,
    estimatedRamGb: 0.9,
    runner: "mlx",
    capabilities: ["decision"],
    description:
      "Ultra-fast SystemOne decision model for yes/no probability (`noul`), `choice`, and `score` rubrics.",
  },
  {
    name: "clef-flash",
    label: "Clef-Flash (Fast Multimodal Decision Engine — Text & Images)",
    parameterSize: "1.5B",
    parameterBillions: 1.5,
    estimatedRamGb: 1.2,
    runner: "mlx",
    capabilities: ["decision", "vision"],
    description:
      "Fast SystemOne decision & image classifier for receipts, screenshots, and documents.",
  },
  {
    name: "clef",
    label: "Clef (High-Accuracy Multimodal Decision Engine — Text & Images)",
    parameterSize: "2.5B",
    parameterBillions: 2.5,
    estimatedRamGb: 2.4,
    runner: "mlx",
    capabilities: ["decision", "vision"],
    description:
      "SystemOne decision engine that judges both text files and images (`PNG`, `JPEG`, `WebP`).",
  },
  {
    name: "tev1",
    label: "TEv1 (SystemOne Text Evaluation & Rubric Scorer)",
    parameterSize: "1.2B",
    parameterBillions: 1.2,
    estimatedRamGb: 0.9,
    runner: "mlx",
    capabilities: ["decision"],
    description:
      "Lightweight SystemOne decision and rubric scoring utility model.",
  },
  {
    name: "d3:9b-mxfp8",
    label: "D3 9B MXFP8 MLX (Pro Vision & Decision Engine)",
    parameterSize: "8.4B",
    parameterBillions: 8.4,
    estimatedRamGb: 10.1,
    runner: "mlx",
    capabilities: ["decision", "vision", "mlx"],
    description:
      "Apple Silicon MLX 8.4B multimodal decision & vision scorer (requires 16+ GB RAM).",
  },
  {
    name: "lfm3-omni:latest",
    label:
      "Liquid LFM3-Omni 2B (Official Omni Audio, Speech, Vision & Chat — Cross-Platform & MLX)",
    parameterSize: "2B",
    parameterBillions: 2.0,
    estimatedRamGb: 1.9,
    runner: "mlx",
    capabilities: ["completion", "speech", "audio", "vision", "tools", "mlx"],
    description:
      "Liquid AI LFM3-Omni 2B multimodal model supporting Audio/Speech, Vision, Chat, and Tool Calling (`ollama run lfm3-omni`).",
  },
  {
    name: "orpheus:latest",
    label:
      "Orpheus TTS 3B (Cross-Platform Text-to-Audio LLM — Linux, Windows & Mac)",
    parameterSize: "3B",
    parameterBillions: 3.0,
    estimatedRamGb: 2.1,
    runner: "standard",
    capabilities: ["speech", "audio", "completion"],
    description:
      "Expressive cross-platform Text-to-Audio LLM for Linux and Windows systems where Apple MLX Phonon is not available.",
  },
  {
    name: "kokoro:latest",
    label:
      "Kokoro 82M TTS (Ultra-Light Cross-Platform Text-to-Audio — Linux & Windows)",
    parameterSize: "82M",
    parameterBillions: 0.082,
    estimatedRamGb: 0.34,
    runner: "standard",
    capabilities: ["speech", "audio"],
    description:
      "Ultra-fast 82M cross-platform neural speech synthesizer for Linux and Windows (runs in under 350 MB RAM).",
  },
  {
    name: "oute-tts:latest",
    label:
      "OuteTTS 1B (Cross-Platform Audio & Voice Cloning LLM — Linux & Windows)",
    parameterSize: "1B",
    parameterBillions: 1.0,
    estimatedRamGb: 1.1,
    runner: "standard",
    capabilities: ["speech", "audio", "completion"],
    description:
      "Compact 1B cross-platform Text-to-Audio LLM for natural speech generation on Linux, Windows, and macOS.",
  },
  {
    name: "parler-tts:latest",
    label:
      "Parler-TTS Mini (Prompt-Controlled Text-to-Audio LLM — Linux & Windows)",
    parameterSize: "880M",
    parameterBillions: 0.88,
    estimatedRamGb: 1.0,
    runner: "standard",
    capabilities: ["speech", "audio"],
    description:
      "Cross-platform Text-to-Audio model that generates natural speech on Linux and Windows without Apple MLX.",
  },
  {
    name: "qwen3.5:2b",
    label: "Qwen 3.5 2B (Ultra-Fast Cross-Platform Multimodal — Ultra-Low RAM)",
    parameterSize: "2B",
    parameterBillions: 2.0,
    estimatedRamGb: 1.9,
    runner: "mlx",
    capabilities: ["completion", "vision", "tools", "thinking", "mlx"],
    description:
      "Ultra-compact Qwen 3.5 2B multimodal model for ultra-low memory machines across macOS, Windows, and Linux.",
  },
  {
    name: "qwen2.5:3b",
    label: "Qwen 2.5 3B (Cross-Platform Chat, Code & Tools — Linux & Windows)",
    parameterSize: "3B",
    parameterBillions: 3.0,
    estimatedRamGb: 2.2,
    runner: "standard",
    capabilities: ["completion", "tools", "thinking"],
    description:
      "Fast cross-platform Chat, Code & Tool-Calling model for Linux and Windows (fits under 8 GB RAM).",
  },
  {
    name: "moondream:latest",
    label: "Moondream 2B Vision (Cross-Platform Image & OCR — Linux & Windows)",
    parameterSize: "1.8B",
    parameterBillions: 1.8,
    estimatedRamGb: 1.7,
    runner: "standard",
    capabilities: ["completion", "vision"],
    description:
      "Compact cross-platform Vision & OCR model for inspecting images and screenshots on Linux and Windows.",
  },
  {
    name: "gemma4:cloud",
    label: "Gemma 4 Cloud (Zero Local RAM — Hybrid Cloud Execution)",
    parameterSize: "Cloud",
    parameterBillions: 0,
    estimatedRamGb: 0,
    runner: "cloud",
    capabilities: ["completion", "vision", "tools", "thinking", "cloud"],
    description:
      "Runs massive Gemma 4 in the cloud via Ollama Cloud with zero local RAM usage.",
  },
  {
    name: "clef:cloud",
    label: "Clef Cloud (Zero Local RAM — Cloud Decision & Vision Scorer)",
    parameterSize: "Cloud",
    parameterBillions: 0,
    estimatedRamGb: 0,
    runner: "cloud",
    capabilities: ["decision", "vision", "cloud"],
    description:
      "Runs Clef multimodal decision scoring in the cloud without using local memory.",
  },
];

/**
 * Enforces Rule A (Mac Apple Silicon MLX Exclusivity), Rule B (70% RAM Safety Ceiling),
 * and Rule C (Polite Hardware Refusal) before running or downloading any model.
 */
export function evaluateModelHardwareGuard(
  modelInput: {
    name: string;
    sizeBytes?: number;
    parameterSize?: string;
    parameterCount?: number;
    runner?: string;
    format?: string;
    quantization?: string;
    family?: string;
    capabilities?: string[];
  },
  hardware: OllamaHardwareSpecs,
  options?: {
    hasMlxAlternativeForTask?: boolean;
    allowNonMlxStandardOnMac?: boolean;
    installedModels?: Array<{
      name: string;
      isMlx?: boolean;
      fitsRam?: boolean;
      capabilities?: string[];
    }>;
    taskCapability?: "chat" | "vision" | "decision" | "speech" | "embed";
  },
): HardwareGuardVerdict {
  const modelName = String(modelInput.name || "").trim();
  const isCloud = isCloudModelName(modelName);
  const isUtility = isUtilityModelName(modelName);
  const isMlx = isCloud ? false : isMlxOptimizedModel(modelInput);
  const { parameterBillions, estimatedRamBytes, estimatedRamGb } =
    estimateModelMemoryAndParams(modelInput);

  // Pick best suggested local model that fits inside the 70% RAM budget
  const taskCap = options?.taskCapability ?? "chat";
  const installedFitting = (options?.installedModels ?? []).filter((m) => {
    if (m.fitsRam === false) return false;
    if (
      hardware.isAppleSiliconMac &&
      m.isMlx === false &&
      !isUtilityModelName(m.name)
    )
      return false;
    if (taskCap === "decision")
      return isDecisionModelName(m.name, m.capabilities);
    if (taskCap === "speech") return isSpeechModelName(m.name);
    if (taskCap === "vision") return m.capabilities?.includes("vision");
    return !isPhononModelName(m.name);
  });

  let suggestedLocalModel = installedFitting[0]?.name ?? "";
  if (!suggestedLocalModel) {
    if (taskCap === "decision") {
      suggestedLocalModel = "nimble";
    } else if (taskCap === "speech") {
      suggestedLocalModel = hardware.isAppleSiliconMac
        ? "phonon"
        : hardware.ramTier === "under_8gb"
          ? "kokoro:latest"
          : "orpheus:latest";
    } else if (taskCap === "vision" && hardware.safeMemoryBudgetGb >= 4.2) {
      suggestedLocalModel =
        hardware.ramTier === "under_8gb" || hardware.ramTier === "8gb_to_16gb"
          ? "qwen3.5:4b"
          : "qwen3.5:latest";
    } else {
      suggestedLocalModel =
        hardware.ramTier === "under_8gb" || hardware.ramTier === "8gb_to_16gb"
          ? "qwen3.5:4b"
          : "qwen3.5:latest";
    }
  }

  const base = baseModelName(modelName);
  const suggestedCloudModel =
    taskCap === "decision" || base === "clef" || base === "nimble"
      ? "clef:cloud"
      : base && !base.includes("mlx") && base !== "lfm3"
        ? `${base}:cloud`
        : "gemma4:cloud";

  // Cloud models always pass local hardware checks (0 local RAM required)
  if (isCloud) {
    return {
      allowed: true,
      code: "OK",
      model: modelName,
      isCloud: true,
      isMlx: false,
      isUtility: false,
      parameterBillions: 0,
      estimatedRamBytes: 0,
      estimatedRamGb: 0,
      safeMemoryBudgetBytes: hardware.safeMemoryBudgetBytes,
      safeMemoryBudgetGb: hardware.safeMemoryBudgetGb,
      totalRamGb: hardware.totalRamGb,
      ramTier: hardware.ramTier,
      reason: "Cloud model runs remotely and uses 0 GB of local RAM.",
      suggestedLocalModel,
      suggestedCloudModel,
    };
  }

  // Utility models (phonon, nimble, clef-flash, tev1) are explicitly permitted on all tiers (including <8 GB RAM and Apple Silicon)
  if (isUtility && estimatedRamBytes <= hardware.safeMemoryBudgetBytes) {
    return {
      allowed: true,
      code: "OK",
      model: modelName,
      isCloud: false,
      isMlx: true,
      isUtility: true,
      parameterBillions,
      estimatedRamBytes,
      estimatedRamGb,
      safeMemoryBudgetBytes: hardware.safeMemoryBudgetBytes,
      safeMemoryBudgetGb: hardware.safeMemoryBudgetGb,
      totalRamGb: hardware.totalRamGb,
      ramTier: hardware.ramTier,
      reason: `Specialized utility model (${modelName}) requires ~${estimatedRamGb} GB and fits safely within your ${hardware.safeMemoryBudgetGb} GB Safe Memory Budget.`,
      suggestedLocalModel,
      suggestedCloudModel,
    };
  }

  // Rule B & C: Check RAM tier parameter ceiling AND 70% Safe Memory Budget
  const exceedsTierParamLimit =
    (hardware.ramTier === "under_8gb" &&
      (parameterBillions >= 7 ||
        parameterBillions > hardware.maxParametersB)) ||
    (hardware.ramTier === "8gb_to_16gb" &&
      (parameterBillions >= 13 ||
        parameterBillions > hardware.maxParametersB)) ||
    (hardware.ramTier === "17gb_to_32gb" &&
      (parameterBillions >= 70 || parameterBillions > hardware.maxParametersB));

  const exceedsSafeRamBudget =
    estimatedRamBytes > hardware.safeMemoryBudgetBytes;

  if (exceedsTierParamLimit || exceedsSafeRamBudget) {
    const tierExplain =
      hardware.ramTier === "under_8gb"
        ? `Your computer has ${hardware.totalRamGb} GB of RAM (Safe 70% Budget: ${hardware.safeMemoryBudgetGb} GB), which only allows tiny models (1B–3B parameters, plus phonon, nimble, and clef-flash) and blocks 7B+ models.`
        : hardware.ramTier === "8gb_to_16gb"
          ? `Your computer has ${hardware.totalRamGb} GB of RAM (Safe 70% Budget: ${hardware.safeMemoryBudgetGb} GB), which allows models up to 7B–8B parameters and blocks 13B+ models.`
          : hardware.ramTier === "17gb_to_32gb"
            ? `Your computer has ${hardware.totalRamGb} GB of RAM (Safe 70% Budget: ${hardware.safeMemoryBudgetGb} GB), which allows models up to 14B–32B parameters and blocks 70B+ models.`
            : `Your computer has ${hardware.totalRamGb} GB of RAM with a strict 70% Safe Memory Budget of ${hardware.safeMemoryBudgetGb} GB (keeping 30% free for the OS and Codecaine File Manager).`;

    return {
      allowed: false,
      code: "HARDWARE_RAM_REFUSAL",
      model: modelName,
      isCloud: false,
      isMlx,
      isUtility,
      parameterBillions,
      estimatedRamBytes,
      estimatedRamGb,
      safeMemoryBudgetBytes: hardware.safeMemoryBudgetBytes,
      safeMemoryBudgetGb: hardware.safeMemoryBudgetGb,
      totalRamGb: hardware.totalRamGb,
      ramTier: hardware.ramTier,
      reason: `Polite Hardware Safety Refusal: Running or downloading "${modelName}" (~${parameterBillions}B parameters, ~${estimatedRamGb} GB memory) exceeds your Safe Memory Budget (${hardware.safeMemoryBudgetGb} GB of ${hardware.totalRamGb} GB RAM) and would freeze your computer. ${tierExplain} Try "${suggestedLocalModel}" (fits comfortably in your RAM) or run "${suggestedCloudModel}" in the cloud instead!`,
      suggestedLocalModel,
      suggestedCloudModel,
    };
  }

  // Rule A: Mac Apple Silicon MLX Exclusivity
  const mlxAltAvailable =
    (options?.hasMlxAlternativeForTask ?? true) &&
    !options?.allowNonMlxStandardOnMac;
  if (hardware.isAppleSiliconMac && mlxAltAvailable && !isMlx && !isUtility) {
    return {
      allowed: false,
      code: "HARDWARE_MLX_EXCLUSIVITY",
      model: modelName,
      isCloud: false,
      isMlx: false,
      isUtility: false,
      parameterBillions,
      estimatedRamBytes,
      estimatedRamGb,
      safeMemoryBudgetBytes: hardware.safeMemoryBudgetBytes,
      safeMemoryBudgetGb: hardware.safeMemoryBudgetGb,
      totalRamGb: hardware.totalRamGb,
      ramTier: hardware.ramTier,
      reason: `Apple Silicon MLX Exclusivity: Your Mac (${hardware.cpuModel}) uses Apple Silicon, and "${modelName}" is a standard non-MLX model. To guarantee native Apple Silicon speed, please use the MLX-optimized model "${suggestedLocalModel}" or run "${suggestedCloudModel}" in the cloud.`,
      suggestedLocalModel,
      suggestedCloudModel,
    };
  }

  return {
    allowed: true,
    code: "OK",
    model: modelName,
    isCloud: false,
    isMlx,
    isUtility,
    parameterBillions,
    estimatedRamBytes,
    estimatedRamGb,
    safeMemoryBudgetBytes: hardware.safeMemoryBudgetBytes,
    safeMemoryBudgetGb: hardware.safeMemoryBudgetGb,
    totalRamGb: hardware.totalRamGb,
    ramTier: hardware.ramTier,
    reason: `Approved: "${modelName}" (~${estimatedRamGb} GB) fits safely within your 70% RAM budget (${hardware.safeMemoryBudgetGb} GB of ${hardware.totalRamGb} GB).`,
    suggestedLocalModel,
    suggestedCloudModel,
  };
}
