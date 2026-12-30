// Built-In Ollama AI Assistant & Full Capability Router UI for Codecaine File Manager.
import { call, getToken } from "./api.js";
import { buildBionicMarkdownDom } from "./bionic.js";
import { confirmBox } from "./dialogs.js";
import { clear, h } from "./dom.js";
import { toast } from "./menus.js";
import { goTo, refresh } from "./nav.js";
import { currentPath } from "./pane.js";
import { closePower, registerPowerTab } from "./power.js";
import { selectedEntries } from "./selection.js";
import { on, state } from "./state.js";
import { isAbsolutePath, isWindowsPath, parentOf } from "./util.js";

const uiState = {
  subTab: "assistant", // "assistant" | "decision" | "speech" | "meaning" | "models"
  statusData: null,
  loading: false,
  selectedModel: "qwen3.5:latest",
  selectedVoice: "Zoey",
  thinkEnabled: false,
  thinkingLevel: "auto", // "auto" | "off" | "on" | "low" | "medium" | "high"
  thinkingBudget: 0,
  showAdvancedSampling: false,
  numCtx: 8192,
  temperature: 0.4,
  topP: 0.9,
  topK: 40,
  minP: 0.0,
  repeatPenalty: 1.1,
  numPredict: 16384,
  seed: "",
  stopSequences: "",
  keepAlive: "5m",
  customSystemPrompt: "",
  speakReply: false,
  useWebSearch: false,
  schemaPreset: "",
  promptText: "",
  lastSubmittedPrompt: "",
  routeBanner: "",
  thinkingOutput: "",
  answerOutput: "",
  structuredOutput: null,
  outputExpanded: false,
  outputFullscreen: false,
  compactControls: false,
  mdFontScale: 14,
  showOutline: true,
  markdownView: true,
  abortController: null,
  refusalBanner: null,
  lastAudioUrl: "",
  autoPlayedAudioUrl: "",
  lastSavedAudioPath: "",
  pendingActions: [],
  // Decision / SystemOne builder state
  decisionModel: "",
  decisionQuestions: [
    {
      id: "q_noul",
      type: "noul",
      instructions:
        "Does this file or image contain an error, crash, or urgent issue?",
      criteriaText: "",
    },
    {
      id: "q_choice",
      type: "choice",
      instructions: "Which category best fits this file?",
      criteriaText:
        "billing: Invoices, receipts, payments\nbug_report: Crash logs and bug reports\nsource_code: Code and scripts\npersonal: Personal notes and documents",
    },
    {
      id: "q_score",
      type: "score",
      instructions: "Rate the review urgency of this item:",
      criteriaText: "Routine, Soon, Immediate",
    },
  ],
  decisionResult: null,
  // Speech state
  speechModel: "",
  speechText: "",
  speechMode: "speaker", // "speaker" | "file"
  speechFormat: "wav", // "wav" | "pcm"
  speechFilename: "",
  speechResult: null,
  // Live long-task / auto-install progress state
  installing: false,
  longTaskTitle: "",
  longTaskStep: "",
  longTaskPercent: 0,
  longTaskStartedAt: 0,
  longTaskElapsedSec: 0,
  longTaskStepsLog: [],
  lastInstallSummary: null,
  // Meaning search & Web state
  meaningQuery: "",
  meaningMatches: [],
  webQuery: "",
  webResult: null,
  // Model lifecycle state
  pullModelName: "",
  pullResult: null,
  customModelName: "",
  customModelFrom: "qwen3.5:latest",
  customModelSystem:
    "You are a helpful coding and file organization assistant.",
  apiKeyInput: "",
  inspectedModelInfo: null,
};

let rootContainer = null;
let assistantTextareaEl = null;
let speechTextareaEl = null;
let liveTickerInterval = null;

function formatElapsedTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}s`;
}

export function getClientModelThinkingCapabilities(
  modelName,
  statusModels = [],
) {
  const clean = String(modelName || "qwen3.5:latest").trim();
  const found = (statusModels || []).find(
    (m) => (m.name || m.id || "").toLowerCase() === clean.toLowerCase(),
  );
  if (found?.thinkingCapabilities) {
    return found.thinkingCapabilities;
  }
  const lower = clean.toLowerCase();
  if (
    lower.includes("phonon") ||
    lower.includes("embed") ||
    lower.includes("bge-") ||
    lower.startsWith("d3:") ||
    lower === "d3"
  ) {
    return {
      supportsThinking: false,
      thinkingMode: "none",
      canToggle: false,
      supportedLevels: [],
      defaultLevel: "off",
      supportsThinkingBudget: false,
      badgeLabel: "No Thinking (Direct Output)",
      description: "Direct output model without chain-of-thought reasoning.",
    };
  }
  if (
    lower.includes("gpt-oss") ||
    lower.includes("gpt_oss") ||
    /^o[134](?:[-:_]|$)/.test(lower)
  ) {
    return {
      supportsThinking: true,
      thinkingMode: "levels",
      canToggle: false,
      supportedLevels: ["low", "medium", "high"],
      defaultLevel: "medium",
      supportsThinkingBudget: false,
      badgeLabel: "Thinking Levels: Low / Med / High",
      description:
        'Multi-level reasoning model (gpt-oss): choose Low, Medium, or High thinking effort (passes think: "low" | "medium" | "high").',
    };
  }
  if (
    lower.includes("deepseek-r1") ||
    lower.includes("qwq") ||
    lower.includes("phi4-reasoning") ||
    lower.includes("magistral")
  ) {
    return {
      supportsThinking: true,
      thinkingMode: "always_on",
      canToggle: false,
      supportedLevels: ["on"],
      defaultLevel: "on",
      supportsThinkingBudget: true,
      badgeLabel: "Always-On Chain-of-Thought",
      description:
        "Native reasoning model with <think>...</think> traces always active by default.",
    };
  }
  if (
    lower.includes("qwen3") ||
    lower.includes("lfm3") ||
    lower.includes("glm-4.5") ||
    lower.includes("glm-z1") ||
    lower.includes("glm4") ||
    lower.includes("cogito") ||
    lower.includes("granite3.2") ||
    lower.includes("granite3.3") ||
    lower.includes("smollm3") ||
    lower.includes("deepseek-v3") ||
    lower.includes("deepseek-v4") ||
    lower.includes("glm-5") ||
    lower.includes("kimi-k") ||
    lower.includes("reflection/beam") ||
    lower.includes("nemotron") ||
    lower.includes("seed-oss") ||
    lower.includes("hunyuan") ||
    lower.includes("mimo") ||
    lower.includes("gemma4") ||
    lower.includes("gemma-4") ||
    lower.includes("muse")
  ) {
    return {
      supportsThinking: true,
      thinkingMode: "toggle",
      canToggle: true,
      supportedLevels: ["off", "on"],
      defaultLevel: "off",
      supportsThinkingBudget: true,
      badgeLabel: "Thinking Toggle: On / Off",
      description:
        "Hybrid thinking model: toggle Deep Thinking On (think: true) or Off (think: false).",
    };
  }
  return {
    supportsThinking: false,
    thinkingMode: "none",
    canToggle: false,
    supportedLevels: [],
    defaultLevel: "off",
    supportsThinkingBudget: false,
    badgeLabel: "Standard Direct Response (No Thinking)",
    description:
      "Standard direct response model without chain-of-thought thinking overhead.",
  };
}

export function getClientModelFeatureProfile(modelName, statusModels = []) {
  const clean = String(modelName || "qwen3.5:latest").trim();
  const found = (statusModels || []).find(
    (m) => (m.name || m.id || "").toLowerCase() === clean.toLowerCase(),
  );
  if (found?.featureProfile) {
    return found.featureProfile;
  }
  const lower = clean.toLowerCase();
  const thinkingCaps = getClientModelThinkingCapabilities(clean, statusModels);
  const badges = new Set(
    (found?.badges || []).map((b) => String(b).toLowerCase()),
  );

  const isPhonon = lower.includes("phonon");
  const isAudioSpeech =
    isPhonon ||
    badges.has("speech") ||
    lower.includes("omni") ||
    lower.includes("tts");
  const isDecision =
    badges.has("decision") || lower.startsWith("d3:") || lower === "d3";
  const isEmbedding =
    badges.has("embeddings") ||
    lower.includes("embed") ||
    lower.includes("bge-");
  const isChat =
    !isPhonon && !isEmbedding && (!isDecision || badges.has("chat"));
  const isVision =
    Boolean(found?.vision) ||
    badges.has("vision") ||
    badges.has("vision vlm") ||
    lower.includes("-vl") ||
    lower.includes("_vl") ||
    lower.includes("omni") ||
    lower.includes("qwen3.5") ||
    lower.includes("gemma3") ||
    lower.includes("gemma4") ||
    lower.includes("llava") ||
    lower.includes("pixtral") ||
    lower.includes("minicpm-v") ||
    lower.includes("deepseek-v4.1") ||
    lower.includes("glm-5.3-flash") ||
    lower.includes("kimi-k3") ||
    lower.includes("muse-spark");
  const isTools =
    Boolean(found?.trainedForToolUse) ||
    badges.has("tools") ||
    (isChat &&
      !lower.includes("deepseek-r1") &&
      !lower.includes("qwq") &&
      !lower.includes("-vl:") &&
      (lower.includes("qwen") ||
        lower.includes("gpt-oss") ||
        lower.includes("lfm3") ||
        lower.includes("cogito") ||
        lower.includes("llama3") ||
        lower.includes("mistral") ||
        lower.includes("gemma4") ||
        lower.includes("glm") ||
        lower.includes("deepseek-v4") ||
        lower.includes("kimi") ||
        lower.includes("muse") ||
        lower.includes("reflection/beam")));
  const isCode = isChat;
  const isStructuredJson = isChat;
  const isWebSearch = isChat;
  const isCloud =
    Boolean(found?.isCloud) ||
    found?.type === "cloud" ||
    badges.has("cloud") ||
    badges.has("bionic cloud") ||
    lower.endsWith(":cloud") ||
    lower.includes("-cloud");
  const isMlx =
    badges.has("mlx") || lower.includes("mlx") || lower.includes("mxfp");

  const indicators = [];
  const useCases = [];

  if (thinkingCaps.thinkingMode === "levels") {
    indicators.push({
      id: "thinking_levels",
      icon: "🧠",
      label: "Thinking Levels (Low / Med / High)",
      description:
        "Choose Low, Medium, or High reasoning effort before generating.",
    });
    useCases.push(
      "Select Low, Medium, or High reasoning effort for complex tasks",
    );
  } else if (thinkingCaps.thinkingMode === "toggle") {
    indicators.push({
      id: "thinking_toggle",
      icon: "🔀",
      label: "Thinking Toggle (On / Off)",
      description:
        "Turn Deep Thinking On for step-by-step reasoning or Off for instant direct replies.",
    });
    useCases.push(
      "Toggle Thinking On for deep analysis or Off for fast replies",
    );
  } else if (thinkingCaps.thinkingMode === "always_on") {
    indicators.push({
      id: "thinking_always_on",
      icon: "🧠",
      label: "Always-On Reasoning (<think>)",
      description:
        "Always performs multi-step chain-of-thought verification before answering.",
    });
    useCases.push(
      "Step-by-step math proofs, logic verification & root-cause bug hunting",
    );
  } else if (isChat) {
    indicators.push({
      id: "direct_fast",
      icon: "⚡",
      label: "Fast Direct Output (No Thinking Overhead)",
      description: "Answers immediately without chain-of-thought latency.",
    });
    useCases.push("Instant low-latency answers, summarization & code drafting");
  }

  if (isVision) {
    indicators.push({
      id: "vision",
      icon: "👁",
      label: "Vision (Images & Screenshots)",
      description:
        "Inspects PNG/JPG/WebP images, receipts, diagrams, and UI screenshots.",
    });
    useCases.push("Inspect images, receipts, diagrams, and UI screenshots");
  }

  if (isAudioSpeech) {
    indicators.push({
      id: "speech",
      icon: "🔊",
      label: "Speech & Audio Synthesis",
      description:
        "Reads files and answers aloud with natural voice synthesis.",
    });
    useCases.push("Read documents aloud and export spoken WAV/PCM audio");
  }

  if (isDecision) {
    indicators.push({
      id: "decision",
      icon: "⚖️",
      label: "SystemOne Decision (noul / choice / score)",
      description:
        "Scores Yes/No probabilities, multi-choice buckets (A-Z), and 1-10 ratings.",
    });
    useCases.push(
      "Triage files with Yes/No (noul), A-Z categories, and 1-10 urgency scores",
    );
  }

  if (isEmbedding) {
    indicators.push({
      id: "embeddings",
      icon: "🧭",
      label: "Semantic Embeddings (/api/embed)",
      description:
        "Generates dense vector embeddings for meaning-based file search.",
    });
    useCases.push("Search files by meaning and cluster related documents");
  }

  if (isCode) {
    indicators.push({
      id: "code",
      icon: "💻",
      label: "Chat & Code Analysis",
      description:
        "Summarizes files, writes/refactors code, and explains logs.",
    });
    useCases.push(
      "Summarize files, refactor code, and explain logs in plain English",
    );
  }

  if (isTools) {
    indicators.push({
      id: "tools",
      icon: "🛠",
      label: "Tool Calling",
      description:
        "Can propose safe file creation/rename actions with visual confirmation.",
    });
    useCases.push(
      "Run safe file creation & organization tools with confirmation",
    );
  }

  if (isStructuredJson) {
    indicators.push({
      id: "structured_json",
      icon: "📐",
      label: "Structured JSON",
      description:
        "Outputs schema-validated JSON for batch renames, audits, and tables.",
    });
    useCases.push(
      "Generate schema-validated JSON plans (batch rename, code review, tables)",
    );
  }

  if (isCloud) {
    indicators.push({
      id: "cloud",
      icon: "☁️",
      label: "Zero-RAM Cloud Host",
      description: "Runs on remote cloud GPUs using 0 GB of local system RAM.",
    });
  } else if (isMlx) {
    indicators.push({
      id: "mlx",
      icon: "🍎",
      label: "Apple Silicon MLX",
      description: "Accelerated with native Apple Silicon unified memory.",
    });
  }

  const summary =
    useCases.length > 0
      ? `Best for: ${useCases.slice(0, 3).join(" • ")}.`
      : "General-purpose local AI model.";

  return {
    modelName: clean,
    summary,
    useCases,
    indicators,
    features: {
      chat: isChat,
      code: isCode,
      thinking: thinkingCaps.supportsThinking,
      thinkingMode: thinkingCaps.thinkingMode,
      thinkingLevels: thinkingCaps.thinkingMode === "levels",
      thinkingToggle: thinkingCaps.thinkingMode === "toggle",
      thinkingAlwaysOn: thinkingCaps.thinkingMode === "always_on",
      thinkingBudget: thinkingCaps.supportsThinkingBudget,
      vision: isVision,
      tools: isTools,
      structuredJson: isStructuredJson,
      decisionSystemOne: isDecision,
      audioSpeech: isAudioSpeech,
      embeddings: isEmbedding,
      webSearch: isWebSearch,
      cloud: isCloud,
      mlx: isMlx,
    },
    thinkingCapabilities: thinkingCaps,
  };
}

function buildSamplingPayload() {
  const out = {
    numCtx: Number(uiState.numCtx) || 8192,
    temperature: Number(uiState.temperature),
    topP: Number(uiState.topP),
    topK: Number(uiState.topK),
    minP: Number(uiState.minP),
    repeatPenalty: Number(uiState.repeatPenalty),
    numPredict: Number(uiState.numPredict) || 16384,
    keepAlive: uiState.keepAlive || undefined,
    systemPrompt: String(uiState.customSystemPrompt || "").trim() || undefined,
  };
  if (uiState.seed !== "" && Number.isFinite(Number(uiState.seed))) {
    out.seed = Number(uiState.seed);
  }
  if (String(uiState.stopSequences || "").trim()) {
    out.stop = String(uiState.stopSequences)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Number(uiState.thinkingBudget) > 0) {
    out.thinkingBudget = Number(uiState.thinkingBudget);
  }
  return out;
}

function resolveEffectiveThinkArgs() {
  const caps = getClientModelThinkingCapabilities(
    uiState.selectedModel,
    uiState.statusData?.models,
  );
  if (caps.thinkingMode === "none" || !caps.supportsThinking) {
    return { think: false, thinkingLevel: "off" };
  }
  let level = uiState.thinkingLevel || "auto";
  if (caps.thinkingMode === "levels") {
    if (level !== "low" && level !== "medium" && level !== "high") {
      level = caps.defaultLevel || "medium";
    }
    return { think: level, thinkingLevel: level };
  }
  if (caps.thinkingMode === "always_on") {
    return { think: true, thinkingLevel: "on" };
  }
  if (level === "auto") {
    return {
      think: uiState.thinkEnabled,
      thinkingLevel: uiState.thinkEnabled ? "on" : "off",
    };
  }
  if (level === "off") {
    return { think: false, thinkingLevel: "off" };
  }
  return { think: true, thinkingLevel: "on" };
}

function startLiveTaskTicker(
  title,
  initialStep,
  initialPercent = 8,
  pollBackend = false,
) {
  stopLiveTaskTicker();
  uiState.longTaskTitle = title || "Working...";
  uiState.longTaskStep = initialStep || "Processing request...";
  uiState.longTaskPercent = initialPercent;
  uiState.longTaskStartedAt = Date.now();
  uiState.longTaskElapsedSec = 0;
  uiState.longTaskStepsLog = [
    { step: uiState.longTaskStep, percent: initialPercent },
  ];

  liveTickerInterval = setInterval(async () => {
    uiState.longTaskElapsedSec = Math.max(
      0,
      Math.floor((Date.now() - uiState.longTaskStartedAt) / 1000),
    );
    if (pollBackend) {
      try {
        const st = await call("ollama/installStatus", {});
        if (st?.longTask?.active) {
          uiState.longTaskTitle = st.longTask.title || uiState.longTaskTitle;
          uiState.longTaskStep = st.longTask.step || uiState.longTaskStep;
          uiState.longTaskPercent =
            typeof st.longTask.percent === "number"
              ? st.longTask.percent
              : uiState.longTaskPercent;
          if (
            Array.isArray(st.longTask.stepsLog) &&
            st.longTask.stepsLog.length > 0
          ) {
            uiState.longTaskStepsLog = st.longTask.stepsLog;
          }
        }
      } catch {
        // ignore transient poll errors while daemon starts
      }
    } else if (uiState.longTaskPercent < 90) {
      uiState.longTaskPercent = Math.min(90, uiState.longTaskPercent + 3);
    }

    const elapsedEl = rootContainer?.querySelector(".ollama-live-elapsed");
    const stepEl = rootContainer?.querySelector(".ollama-live-step");
    const pctEl = rootContainer?.querySelector(".ollama-live-pct");
    const fillEl = rootContainer?.querySelector(".ollama-progress-fill");
    if (elapsedEl)
      elapsedEl.textContent = `Elapsed: ${formatElapsedTime(uiState.longTaskElapsedSec)}`;
    if (stepEl) stepEl.textContent = uiState.longTaskStep;
    if (pctEl) pctEl.textContent = `${uiState.longTaskPercent}%`;
    if (fillEl) fillEl.style.width = `${Math.max(6, uiState.longTaskPercent)}%`;
  }, 500);
}

function stopLiveTaskTicker() {
  if (liveTickerInterval) {
    clearInterval(liveTickerInterval);
    liveTickerInterval = null;
  }
}

async function copyOllamaOutput(text, label = "Ollama output", btnEl = null) {
  const clean = String(text ?? "");
  if (!clean.trim()) {
    toast("No output to copy yet.");
    return false;
  }
  let copiedOk = false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(clean);
      copiedOk = true;
    } catch {
      // fallback to server clipboard below
    }
  }
  if (!copiedOk) {
    try {
      await call("copytext", { text: clean });
      copiedOk = true;
    } catch {
      copiedOk = false;
    }
  }
  if (btnEl && btnEl instanceof HTMLElement) {
    const origText = btnEl.dataset.origLabel || btnEl.textContent || "📋 Copy";
    btnEl.dataset.origLabel = origText;
    btnEl.textContent = "✓ Copied!";
    btnEl.classList.add("is-copied");
    setTimeout(() => {
      btnEl.textContent = origText;
      btnEl.classList.remove("is-copied");
    }, 1800);
  }
  toast(
    `Copied ${label} to clipboard (${clean.length.toLocaleString()} chars)`,
  );
  return true;
}

function clearOllamaOutput(scope = "assistant") {
  if (scope === "assistant" || scope === "all") {
    uiState.answerOutput = "";
    uiState.thinkingOutput = "";
    uiState.structuredOutput = null;
    uiState.routeBanner = "";
    uiState.refusalBanner = null;
    uiState.lastAudioUrl = "";
    uiState.autoPlayedAudioUrl = "";
  }
  if (scope === "decision" || scope === "all") {
    uiState.decisionResult = null;
  }
  if (scope === "speech" || scope === "all") {
    uiState.speechResult = null;
    uiState.lastAudioUrl = "";
    uiState.autoPlayedAudioUrl = "";
  }
  if (scope === "meaning" || scope === "all") {
    uiState.meaningMatches = [];
  }
  if (scope === "web" || scope === "all") {
    uiState.webResult = null;
  }
  if (scope === "inspector" || scope === "all") {
    uiState.inspectedModelInfo = null;
  }
  if (scope === "all") {
    uiState.promptText = "";
    uiState.speechText = "";
    if (assistantTextareaEl) assistantTextareaEl.value = "";
    if (speechTextareaEl) speechTextareaEl.value = "";
  }
  toast(
    scope === "all"
      ? "Cleared all prompts and Ollama outputs."
      : "Cleared Ollama output.",
  );
  renderOllamaPanel();
}

async function saveOllamaOutputToFolder(text, baseName = "ollama-output") {
  const clean = String(text ?? "").trim();
  if (!clean) {
    toast("No output to save yet.");
    return;
  }
  try {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const res = await call("phonon/savetxt", {
      text: clean,
      outputDir: currentFolderRel(),
      outputName: `${baseName}-${stamp}`,
    });
    toast(`Saved output to ${res.path}`);
    refresh();
  } catch (err) {
    toast(err.message || "Could not save output to folder", { kind: "error" });
  }
}

async function speakTextWithOllama(text) {
  const clean = String(text ?? "").trim();
  if (!clean) {
    toast("No output text to read aloud.");
    return;
  }
  uiState.loading = true;
  startLiveTaskTicker(
    "Reading Output Aloud",
    "Synthesizing speech audio for AI output...",
    25,
    false,
  );
  renderOllamaPanel();
  try {
    const res = await call("ollama/speech", {
      model: uiState.speechModel || undefined,
      input: clean,
      voice: uiState.selectedVoice,
      mode: "speaker",
    });
    if (res.audioUrl) {
      uiState.lastAudioUrl = `${res.audioUrl}&token=${encodeURIComponent(getToken())}`;
    }
    toast(
      `Speaking output aloud with ${res.model || "speech engine"} (${res.voice})`,
    );
  } catch (err) {
    toast(err.message || "Could not speak output", { kind: "error" });
  } finally {
    stopLiveTaskTicker();
    uiState.loading = false;
    renderOllamaPanel();
  }
}

function computeTextTelemetry(text) {
  const s = String(text ?? "");
  if (!s.trim()) return { chars: 0, words: 0, lines: 0 };
  const chars = s.length;
  const words = s.trim().split(/\s+/).filter(Boolean).length;
  const lines = s.split(/\r?\n/).length;
  return { chars, words, lines };
}

function renderFormattedOutputBody(
  rawText,
  title = "Ollama AI Output",
  clearScope = "assistant",
) {
  const text = String(rawText ?? "");
  if (uiState.markdownView) {
    const mdBuilt = buildBionicMarkdownDom(text, clearScope);
    return h(
      "div",
      {
        class: "bionic-md-viewer",
        tabindex: "0",
        role: "region",
        "aria-label": title,
      },
      [mdBuilt.fmEl, ...mdBuilt.renderedBlocks],
    );
  }
  if (!text.includes("```")) {
    return h(
      "div",
      {
        class: "ollama-output-box ollama-prose",
        tabindex: "0",
        role: "region",
        "aria-label": title,
      },
      text,
    );
  }
  const parts = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const proseChunk = text.slice(lastIndex, match.index).trim();
      if (proseChunk) {
        parts.push(h("div", { class: "ollama-prose-segment" }, proseChunk));
      }
    }
    const lang = (match[1] || "code").trim();
    const codeBody = match[2] || "";
    parts.push(
      h("div", { class: "ollama-code-block" }, [
        h("div", { class: "ollama-code-header" }, [
          h("span", { class: "ollama-code-lang" }, lang.toUpperCase()),
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-mini",
              title: `Copy ${lang} snippet to clipboard`,
              onclick: (e) =>
                void copyOllamaOutput(
                  codeBody,
                  `${lang} code snippet`,
                  e.currentTarget,
                ),
            },
            "📋 Copy Code",
          ),
        ]),
        h("pre", { class: "ollama-code-pre", tabindex: "0" }, codeBody),
      ]),
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).trim();
    if (tail) {
      parts.push(h("div", { class: "ollama-prose-segment" }, tail));
    }
  }
  return h(
    "div",
    {
      class: "ollama-output-box is-structured",
      tabindex: "0",
      role: "region",
      "aria-label": title,
    },
    parts,
  );
}

function scrollConsoleOutput(btnEl, direction) {
  const consoleEl =
    btnEl?.closest?.(".ollama-output-console") ||
    rootContainer?.querySelector(".ollama-output-console");
  if (!consoleEl) return;
  const boxes = consoleEl.querySelectorAll(
    ".bionic-md-viewer, .ollama-output-box, .ollama-thinking-box",
  );
  for (const box of boxes) {
    if (direction === "top") {
      box.scrollTo?.({ top: 0, behavior: "smooth" });
      box.scrollTop = 0;
    } else {
      box.scrollTo?.({ top: box.scrollHeight, behavior: "smooth" });
      box.scrollTop = box.scrollHeight;
    }
  }
}

export function stopOllamaGeneration() {
  if (uiState.abortController) {
    try {
      uiState.abortController.abort();
    } catch {}
    uiState.abortController = null;
  }
  stopLiveTaskTicker();
  uiState.loading = false;
  uiState.routeBanner = uiState.routeBanner
    ? `${uiState.routeBanner.replace(/\s*•\s*\[⏹ Stopped by user\]$/, "")} • [⏹ Stopped by user]`
    : "⏹ Generation stopped by user.";
  toast("⏹ Stopped LLM generation.");
  renderOllamaPanel();
}

function renderStudioOutputConsole({
  title = "Ollama AI Output Console",
  badge = "",
  content = "",
  thinking = "",
  audioUrl = "",
  clearScope = "assistant",
  saveName = "ollama-output",
  showWhenEmpty = false,
  emptyHint = "Output will appear here — use ⤢ Expand, ⛶ Fullscreen, A−/A+, Copy Output, Save to Folder, Speak Output, or Clear Output anytime.",
}) {
  const hasContent = Boolean(String(content || "").trim());
  const hasThinking = Boolean(String(thinking || "").trim());
  if (!hasContent && !hasThinking && !audioUrl && !showWhenEmpty) return null;

  const stats = computeTextTelemetry(content || thinking);
  const combinedCopyText =
    hasThinking && hasContent
      ? `[Step-by-Step Thinking]\n${thinking}\n\n[Final Answer]\n${content}`
      : hasContent
        ? content
        : thinking;

  const mdBuilt =
    hasContent && uiState.markdownView
      ? buildBionicMarkdownDom(content, clearScope)
      : null;
  const headingList = mdBuilt?.headings || [];
  const isExpanded = Boolean(uiState.outputExpanded);
  const isFullscreen = Boolean(uiState.outputFullscreen);

  return h(
    "div",
    {
      class: `ollama-output-console${isExpanded ? " is-expanded" : ""}${isFullscreen ? " is-fullscreen" : ""}`,
      "data-ollama-output-console": clearScope,
      style: `--bionic-md-font-size: ${uiState.mdFontScale}px;`,
    },
    [
      h("div", { class: "ollama-output-header" }, [
        h("div", { class: "ollama-output-title-group" }, [
          h("span", { class: "ollama-status-pulse" }),
          h("strong", { class: "ollama-output-title" }, title),
          badge ? h("span", { class: "ollama-pill is-mlx" }, badge) : null,
          hasContent || hasThinking
            ? h(
                "span",
                { class: "ollama-pill is-ram" },
                `${stats.words.toLocaleString()} words • ${stats.chars.toLocaleString()} chars • ${stats.lines} line${stats.lines === 1 ? "" : "s"}`,
              )
            : h("span", { class: "ollama-pill" }, "Ready"),
        ]),
        h("div", { class: "ollama-output-toolbar" }, [
          uiState.loading && !uiState.installing
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-danger is-mini",
                  "data-ollama-action": "stop-generation",
                  title: "Stop LLM response generation immediately",
                  onclick: () => stopOllamaGeneration(),
                },
                "⏹ Stop",
              )
            : null,
          h(
            "button",
            {
              type: "button",
              class: `ollama-btn is-mini${isExpanded ? " is-primary" : ""}`,
              "data-ollama-action": "toggle-expand-output",
              "aria-pressed": isExpanded ? "true" : "false",
              title: isExpanded
                ? "Restore prompt controls and default output height"
                : "Expand output to fill the panel and collapse controls above",
              onclick: () => {
                uiState.outputExpanded = !uiState.outputExpanded;
                if (!uiState.outputExpanded) uiState.outputFullscreen = false;
                renderOllamaPanel();
              },
            },
            isExpanded ? "⤡ Collapse Output" : "⤢ Expand Output",
          ),
          h(
            "button",
            {
              type: "button",
              class: `ollama-btn is-mini${isFullscreen ? " is-primary" : ""}`,
              "data-ollama-action": "toggle-fullscreen-output",
              "aria-pressed": isFullscreen ? "true" : "false",
              title: isFullscreen
                ? "Exit fullscreen output reader (Esc)"
                : "Open output console in fullscreen window reader mode",
              onclick: () => {
                uiState.outputFullscreen = !uiState.outputFullscreen;
                if (uiState.outputFullscreen) uiState.outputExpanded = true;
                renderOllamaPanel();
              },
            },
            isFullscreen ? "✕ Exit Fullscreen" : "⛶ Fullscreen",
          ),
          h(
            "button",
            {
              type: "button",
              class: `ollama-btn is-mini${uiState.markdownView ? " is-primary" : ""}`,
              "aria-pressed": uiState.markdownView ? "true" : "false",
              title:
                "Toggle between formatted Markdown reader view and raw source text",
              onclick: () => {
                uiState.markdownView = !uiState.markdownView;
                renderOllamaPanel();
              },
            },
            uiState.markdownView ? "📖 Markdown View" : "{ } Raw Text",
          ),
          headingList.length >= 2 && uiState.markdownView
            ? h(
                "button",
                {
                  type: "button",
                  class: `ollama-btn is-mini${uiState.showOutline ? " is-primary" : ""}`,
                  "aria-pressed": uiState.showOutline ? "true" : "false",
                  title: "Show or hide clickable Markdown section outline",
                  onclick: () => {
                    uiState.showOutline = !uiState.showOutline;
                    renderOllamaPanel();
                  },
                },
                `☰ Outline (${headingList.length})`,
              )
            : null,
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-mini",
              "data-ollama-action": "font-smaller",
              title: "Decrease output reader font size",
              onclick: () => {
                uiState.mdFontScale = Math.max(11.5, uiState.mdFontScale - 1);
                renderOllamaPanel();
              },
            },
            "A−",
          ),
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-mini",
              "data-ollama-action": "font-larger",
              title: "Increase output reader font size",
              onclick: () => {
                uiState.mdFontScale = Math.min(20, uiState.mdFontScale + 1);
                renderOllamaPanel();
              },
            },
            "A+",
          ),
          hasContent || hasThinking
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "scroll-top",
                  title: "Scroll output to top",
                  onclick: (e) => scrollConsoleOutput(e.currentTarget, "top"),
                },
                "⬆ Top",
              )
            : null,
          hasContent || hasThinking
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "scroll-bottom",
                  title: "Scroll output to bottom",
                  onclick: (e) =>
                    scrollConsoleOutput(e.currentTarget, "bottom"),
                },
                "⬇ Bottom",
              )
            : null,
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-copy-btn",
              "data-ollama-action": "copy-output",
              disabled: !hasContent && !hasThinking ? "disabled" : null,
              title: "Copy Ollama output to clipboard",
              onclick: (e) =>
                void copyOllamaOutput(
                  hasContent ? content : thinking,
                  title,
                  e.currentTarget,
                ),
            },
            "📋 Copy Output",
          ),
          hasThinking
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "copy-thinking",
                  title: "Copy only the step-by-step thinking trace",
                  onclick: (e) =>
                    void copyOllamaOutput(
                      thinking,
                      "Thinking trace",
                      e.currentTarget,
                    ),
                },
                "🧠 Copy Thinking",
              )
            : null,
          hasThinking && hasContent
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "copy-both",
                  title: "Copy both Thinking trace and Final Answer",
                  onclick: (e) =>
                    void copyOllamaOutput(
                      combinedCopyText,
                      "Thinking + Answer",
                      e.currentTarget,
                    ),
                },
                "📋 Copy Both",
              )
            : null,
          hasContent
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "speak-output",
                  title: "Read this output out loud",
                  onclick: () => void speakTextWithOllama(content),
                },
                "🔊 Read Aloud",
              )
            : null,
          hasContent || hasThinking
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-mini",
                  "data-ollama-action": "save-output",
                  title:
                    "Save this output as a .txt file in the active folder pane",
                  onclick: () =>
                    void saveOllamaOutputToFolder(combinedCopyText, saveName),
                },
                "💾 Save to Folder",
              )
            : null,
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-danger is-clear-btn",
              "data-ollama-action": "clear-output",
              disabled:
                !hasContent && !hasThinking && !audioUrl ? "disabled" : null,
              title: "Clear this Ollama output console",
              onclick: () => clearOllamaOutput(clearScope),
            },
            "🧹 Clear Output",
          ),
        ]),
      ]),
      hasThinking
        ? h("details", { class: "ollama-thinking-details", open: "open" }, [
            h("summary", { class: "ollama-thinking-summary" }, [
              h(
                "span",
                {},
                `🧠 Step-by-Step Deep Reasoning Trace (${thinking.length.toLocaleString()} chars)`,
              ),
            ]),
            h(
              "div",
              {
                class: "ollama-thinking-box",
                tabindex: "0",
                role: "region",
                "aria-label": "Step-by-step deep reasoning trace",
              },
              thinking,
            ),
          ])
        : null,
      headingList.length >= 2 && uiState.markdownView && uiState.showOutline
        ? h(
            "div",
            {
              class: "bionic-md-outline-bar",
              role: "navigation",
              "aria-label": "Markdown section outline",
            },
            [
              h("strong", {}, "Jump to Section:"),
              ...headingList.map((hd) =>
                h(
                  "button",
                  {
                    type: "button",
                    class: "bionic-md-outline-chip",
                    onclick: () => {
                      hd.el?.scrollIntoView?.({
                        behavior: "smooth",
                        block: "start",
                      });
                    },
                  },
                  `${"#".repeat(Math.min(hd.level, 3))} ${hd.text}`,
                ),
              ),
            ],
          )
        : null,
      hasContent
        ? uiState.markdownView && mdBuilt
          ? h(
              "div",
              {
                class: "bionic-md-viewer",
                tabindex: "0",
                role: "region",
                "aria-label": title,
              },
              [mdBuilt.fmEl, ...mdBuilt.renderedBlocks],
            )
          : renderFormattedOutputBody(content, title, clearScope)
        : !hasThinking
          ? h("div", { class: "ollama-output-empty" }, emptyHint)
          : null,
      audioUrl
        ? h("div", { class: "ollama-audio-bar" }, [
            h(
              "span",
              { class: "ollama-pill is-mlx" },
              "🔊 Synthesized 24kHz Audio Ready",
            ),
            createAudioPlayerEl(audioUrl),
          ])
        : null,
    ],
  );
}

async function runOneClickAutoInstall() {
  if (uiState.installing) return;
  const hw = uiState.statusData?.hardware;
  const osLabel =
    hw?.platform === "win32"
      ? "Windows"
      : hw?.platform === "linux"
        ? "Linux"
        : "macOS";
  uiState.installing = true;
  uiState.loading = true;
  uiState.lastInstallSummary = null;
  startLiveTaskTicker(
    `1-Click Auto-Installing Ollama & Starter AI Models (${osLabel})`,
    `Preparing ${osLabel} user-space installer, starting daemon, and pulling hardware-matched starter models...`,
    6,
    true,
  );
  renderOllamaPanel();

  try {
    const res = await call("ollama/install", {
      speechModel: uiState.speechModel || undefined,
    });
    uiState.lastInstallSummary = res;
    toast(
      `Ollama AI installed & ready on ${osLabel}! Configured models: ${(res.pulledModels || []).join(", ") || res.speechModelConfigured}`,
    );
    await refreshOllamaStatus(true);
  } catch (err) {
    toast(err.message || "Auto-install failed", { kind: "error" });
  } finally {
    stopLiveTaskTicker();
    uiState.installing = false;
    uiState.loading = false;
    renderOllamaPanel();
  }
}

function createAudioPlayerEl(audioUrl) {
  if (!audioUrl) return null;
  const shouldAutoplay = uiState.autoPlayedAudioUrl !== audioUrl;
  if (shouldAutoplay) {
    uiState.autoPlayedAudioUrl = audioUrl;
  }
  return h("audio", {
    controls: "controls",
    autoplay: shouldAutoplay ? "autoplay" : null,
    src: audioUrl,
  });
}

function currentFolderRel() {
  return (
    currentPath() ||
    state.location?.path ||
    state.home ||
    (state.sep === "\\" ? "C:\\" : "/")
  );
}

function resolveMatchTargetPaths(m) {
  const sep = state.sep || "/";
  const baseDir = currentFolderRel();
  const basePrefix =
    baseDir.length > 1 && !/^[A-Za-z]:\\$/.test(baseDir)
      ? baseDir.replace(/[\\/]+$/, "")
      : baseDir;
  const rawFile = String(m.absPath || m.path || "").trim();
  const fullFilePath = isAbsolutePath(rawFile)
    ? rawFile
    : rawFile
      ? `${basePrefix.endsWith(sep) ? basePrefix : `${basePrefix}${sep}`}${rawFile.replace(/^[.][\\/]/, "")}`
      : baseDir;

  const rawFolder = String(m.folderPath || "").trim();
  if (isAbsolutePath(rawFolder)) {
    return { folderPath: rawFolder, filePath: fullFilePath };
  }
  const folderPath =
    parentOf(fullFilePath, isWindowsPath(fullFilePath) ? "\\" : "/") || baseDir;
  return { folderPath, filePath: fullFilePath };
}

function selectedFilePaths() {
  const activeSel = selectedEntries().map((e) => e.path);
  if (activeSel.length > 0) return activeSel;
  for (const pane of [state.left, state.right]) {
    if (pane?.selection?.size > 0) return [...pane.selection];
  }
  if (Array.isArray(uiState.contextPaths) && uiState.contextPaths.length > 0) {
    return uiState.contextPaths;
  }
  for (const pane of [state.left, state.right]) {
    if (pane?.focusKey) return [pane.focusKey];
  }
  return [];
}

function createBadgeEl(badge) {
  const bLower = String(badge || "").toLowerCase();
  const extraClass =
    bLower === "mlx"
      ? " badge-mlx"
      : bLower === "decision"
        ? " badge-decision"
        : bLower === "speech"
          ? " badge-speech"
          : bLower === "vision"
            ? " badge-vision"
            : "";
  return h("span", { class: `ollama-cap-badge${extraClass}` }, badge);
}

function syncSelectedModelCapabilitiesState() {
  const caps = getClientModelThinkingCapabilities(
    uiState.selectedModel,
    uiState.statusData?.models,
  );
  const profile = getClientModelFeatureProfile(
    uiState.selectedModel,
    uiState.statusData?.models,
  );
  const feat = profile.features || {};
  if (caps.thinkingMode === "levels") {
    if (
      uiState.thinkingLevel !== "low" &&
      uiState.thinkingLevel !== "medium" &&
      uiState.thinkingLevel !== "high"
    ) {
      uiState.thinkingLevel = caps.defaultLevel || "medium";
    }
    uiState.thinkEnabled = true;
  } else if (caps.thinkingMode === "always_on") {
    uiState.thinkingLevel = "on";
    uiState.thinkEnabled = true;
  } else if (caps.thinkingMode === "none") {
    uiState.thinkingLevel = "off";
    uiState.thinkEnabled = false;
  } else if (caps.thinkingMode === "toggle") {
    if (uiState.thinkingLevel !== "on" && uiState.thinkingLevel !== "off") {
      uiState.thinkingLevel = caps.defaultLevel === "on" ? "on" : "off";
    }
    uiState.thinkEnabled = uiState.thinkingLevel === "on";
  }
  if (!feat.structuredJson) {
    uiState.schemaPreset = "";
  }
  if (!feat.webSearch) {
    uiState.useWebSearch = false;
  }
  if (!feat.thinkingBudget) {
    uiState.thinkingBudget = 0;
  }
}

export async function refreshOllamaStatus(silent = false) {
  if (!silent) uiState.loading = true;
  renderOllamaPanel();
  try {
    const res = await call("ollama/status", {});
    uiState.statusData = res;
    uiState.pendingActions = Array.isArray(res.pendingActions)
      ? res.pendingActions
      : [];
    if (
      !uiState.selectedModel &&
      Array.isArray(res.models) &&
      res.models.length > 0
    ) {
      const chatModel =
        res.models.find(
          (m) => m.badges?.includes("Chat") && !m.badges?.includes("Speech"),
        ) || res.models.find((m) => m.badges?.includes("Chat"));
      if (chatModel) uiState.selectedModel = chatModel.name;
    }
    syncSelectedModelCapabilitiesState();
    if (!uiState.decisionModel && Array.isArray(res.models)) {
      const decModel = res.models.find((m) => m.badges?.includes("Decision"));
      if (decModel) uiState.decisionModel = decModel.name;
    }
    if (!uiState.speechModel && res.speechCapabilities?.defaultSpeechModel) {
      uiState.speechModel = res.speechCapabilities.defaultSpeechModel;
    }
  } catch (err) {
    if (!silent)
      toast(err.message || "Could not load Ollama status", { kind: "error" });
  } finally {
    uiState.loading = false;
    renderOllamaPanel();
  }
}

async function runSmartAutoRouter(customPrompt) {
  const paths = selectedFilePaths();
  const livePrompt =
    customPrompt !== undefined
      ? String(customPrompt).trim()
      : String(
          assistantTextareaEl
            ? assistantTextareaEl.value
            : uiState.promptText || "",
        ).trim();
  if (customPrompt === undefined) {
    uiState.promptText = livePrompt;
  }
  if (livePrompt) {
    uiState.lastSubmittedPrompt = livePrompt;
  }
  if (!livePrompt && paths.length === 0) {
    toast("Type a plain-English request or select a file to analyze.");
    return;
  }
  if (uiState.abortController) {
    try {
      uiState.abortController.abort();
    } catch {
      // ignore
    }
  }
  const abortController = new AbortController();
  uiState.abortController = abortController;
  const hasImageSel = paths.some((p) =>
    /\.(png|jpe?g|webp|gif|bmp|heic|tiff?|avif)$/i.test(String(p || "")),
  );
  const prompt =
    livePrompt ||
    (!uiState.speakReply && paths.length > 0
      ? hasImageSel
        ? "Describe and analyze the selected image in detail."
        : "Summarize and explain the selected file."
      : "");
  uiState.loading = true;
  uiState.refusalBanner = null;
  uiState.lastAudioUrl = "";
  uiState.autoPlayedAudioUrl = "";
  uiState.routeBanner = !prompt
    ? `Reading selected file (${paths[0]}) aloud with Speech Engine (${uiState.speechModel || "auto"})...`
    : hasImageSel && !livePrompt
      ? `Analyzing selected image (${paths[0]}) with Multimodal Vision...`
      : "Routing your request to the optimal Ollama capability...";
  startLiveTaskTicker(
    !prompt
      ? "Synthesizing Speech for Selected File"
      : "Running Ollama AI Capability Router",
    uiState.routeBanner,
    18,
    false,
  );
  renderOllamaPanel();

  try {
    const thinkArgs = resolveEffectiveThinkArgs();
    const samplingArgs = buildSamplingPayload();
    const hasExplicitThink = Boolean(thinkArgs.think);

    if (
      prompt &&
      (uiState.schemaPreset || uiState.useWebSearch || hasExplicitThink)
    ) {
      const chatRes = await call(
        "ollama/chat",
        {
          model: uiState.selectedModel || undefined,
          prompt,
          paths,
          think: thinkArgs.think,
          thinkingLevel: thinkArgs.thinkingLevel,
          speakReply: uiState.speakReply,
          voice: uiState.selectedVoice,
          schemaPreset: uiState.schemaPreset || undefined,
          useWebSearch: uiState.useWebSearch,
          enableTools: true,
          ...samplingArgs,
        },
        { signal: abortController.signal },
      );
      uiState.routeBanner = `Executed via /api/chat (${chatRes.model}, num_ctx=${chatRes.enforcedNumCtx}, think=${JSON.stringify(chatRes.thinkParam ?? chatRes.thinkEnabled)}, level=${chatRes.thinkingLevel || thinkArgs.thinkingLevel})`;
      uiState.thinkingOutput = chatRes.thinkingText || "";
      uiState.answerOutput = chatRes.content || "";
      uiState.structuredOutput = chatRes.structuredJson || null;
      if (
        Array.isArray(chatRes.pendingActions) &&
        chatRes.pendingActions.length > 0
      ) {
        uiState.pendingActions = chatRes.pendingActions;
      }
      if (chatRes.speechResult?.audioUrl) {
        uiState.lastAudioUrl = `${chatRes.speechResult.audioUrl}&token=${encodeURIComponent(getToken())}`;
      }
    } else {
      const routed = await call(
        "ollama/route",
        {
          prompt,
          paths,
          dirPath: currentFolderRel(),
          model: uiState.selectedModel || undefined,
          speechModel: uiState.speechModel || undefined,
          voice: uiState.selectedVoice,
          speakReply: uiState.speakReply,
          think: thinkArgs.think,
          thinkingLevel: thinkArgs.thinkingLevel,
          ...samplingArgs,
        },
        { signal: abortController.signal },
      );
      uiState.routeBanner =
        routed.routeExplanation || `Routed to ${routed.routedCapability}`;
      const r = routed.result || {};
      if (routed.routedCapability === "speech") {
        uiState.thinkingOutput = "";
        uiState.answerOutput = `Speech Read-Aloud (${r.model || "speech"}, voice: ${r.voice}, ${r.chunksCount} chunk(s), ~${r.durationSecondsEstimate}s):\n\n${r.cleanedText}`;
        uiState.lastAudioUrl = r.audioUrl
          ? `${r.audioUrl}&token=${encodeURIComponent(getToken())}`
          : "";
        uiState.lastSavedAudioPath = r.savedRelativePath || "";
        if (r.savedRelativePath) refresh();
      } else if (routed.routedCapability === "decision") {
        uiState.decisionResult = r;
        uiState.answerOutput = JSON.stringify(r.answers, null, 2);
      } else if (routed.routedCapability === "semantic_search") {
        uiState.meaningMatches = r.matches || [];
        uiState.answerOutput = (r.matches || [])
          .map(
            (m, idx) =>
              `${idx + 1}. ${m.path} (similarity: ${(m.similarity * 100).toFixed(1)}%)\n   ${m.preview}`,
          )
          .join("\n\n");
      } else {
        uiState.thinkingOutput = r.thinkingText || "";
        uiState.answerOutput = r.content || JSON.stringify(r, null, 2);
        uiState.structuredOutput = r.structuredJson || null;
        if (Array.isArray(r.pendingActions) && r.pendingActions.length > 0) {
          uiState.pendingActions = r.pendingActions;
        }
        if (r.speechResult?.audioUrl) {
          uiState.lastAudioUrl = `${r.speechResult.audioUrl}&token=${encodeURIComponent(getToken())}`;
        }
      }
    }
  } catch (err) {
    if (
      err?.name === "AbortError" ||
      err?.code === "ABORTED" ||
      abortController.signal.aborted
    ) {
      uiState.routeBanner = "⏹ Generation stopped by user.";
      if (!uiState.answerOutput) {
        uiState.answerOutput = "[Generation stopped by user]";
      }
    } else if (
      err.code === "HARDWARE_RAM_REFUSAL" ||
      err.code === "HARDWARE_MLX_EXCLUSIVITY"
    ) {
      uiState.refusalBanner = {
        code: err.code,
        message: err.message,
      };
    } else {
      toast(err.message || "Request failed", { kind: "error" });
      uiState.answerOutput = `Error (${err.code || "ERR"}): ${err.message}`;
    }
  } finally {
    if (uiState.abortController === abortController) {
      uiState.abortController = null;
    }
    stopLiveTaskTicker();
    uiState.loading = false;
    renderOllamaPanel();
  }
}

async function runLiveStreamChat() {
  const paths = selectedFilePaths();
  const hasImageSel = paths.some((p) =>
    /\.(png|jpe?g|webp|gif|bmp|heic|tiff?|avif)$/i.test(String(p || "")),
  );
  let prompt = String(
    assistantTextareaEl ? assistantTextareaEl.value : uiState.promptText || "",
  ).trim();
  uiState.promptText = prompt;
  if (prompt) {
    uiState.lastSubmittedPrompt = prompt;
  }
  if (!prompt) {
    if (paths.length > 0) {
      if (uiState.speakReply && !hasImageSel) {
        await runSmartAutoRouter("");
        return;
      }
      prompt = hasImageSel
        ? "Describe and analyze the selected image in detail."
        : "Summarize and explain the selected file.";
    } else {
      toast("Enter a message to stream or select a file to analyze.");
      return;
    }
  }
  if (uiState.abortController) {
    try {
      uiState.abortController.abort();
    } catch {
      // ignore
    }
  }
  const abortController = new AbortController();
  uiState.abortController = abortController;
  uiState.loading = true;
  uiState.refusalBanner = null;
  uiState.lastAudioUrl = "";
  uiState.autoPlayedAudioUrl = "";
  uiState.thinkingOutput = "";
  uiState.answerOutput = "";
  uiState.routeBanner = "Streaming live tokens from /api/chat...";
  renderOllamaPanel();

  try {
    const thinkArgs = resolveEffectiveThinkArgs();
    const samplingArgs = buildSamplingPayload();
    const res = await fetch("/api/ollama/stream", {
      method: "POST",
      signal: abortController.signal,
      headers: {
        "Content-Type": "application/json",
        "x-fm-token": getToken(),
      },
      body: JSON.stringify({
        model: uiState.selectedModel || undefined,
        prompt,
        paths: selectedFilePaths(),
        think: thinkArgs.think,
        thinkingLevel: thinkArgs.thinkingLevel,
        speakReply: uiState.speakReply,
        useWebSearch: uiState.useWebSearch,
        ...samplingArgs,
      }),
    });

    if (!res.ok || !res.body) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTP ${res.status}`;
      const code = errData?.error?.code || "STREAM_ERR";
      if (
        code === "HARDWARE_RAM_REFUSAL" ||
        code === "HARDWARE_MLX_EXCLUSIVITY"
      ) {
        uiState.refusalBanner = { code, message: msg };
      } else {
        uiState.answerOutput = `Stream Error: ${msg}`;
      }
      uiState.loading = false;
      renderOllamaPanel();
      return;
    }

    const usedModel =
      res.headers.get("X-Ollama-Model") || uiState.selectedModel || "mlx";
    const usedCtx = res.headers.get("X-Ollama-Num-Ctx") || "8192";
    uiState.routeBanner = `Live Streaming via /api/chat (Model: ${usedModel}, Context: ${usedCtx} tokens)`;
    renderOllamaPanel();

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let pendingThinking = false;
    let pendingAnswer = false;
    /** @type {ReturnType<typeof setTimeout> | number} */
    let streamFrameId = 0;
    const scheduleFrame =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : (cb) => setTimeout(cb, 16);
    const cancelFrame =
      typeof cancelAnimationFrame === "function"
        ? cancelAnimationFrame
        : clearTimeout;
    const flushStreamUi = () => {
      if (streamFrameId) {
        cancelFrame(streamFrameId);
        streamFrameId = 0;
      }
      if (!pendingThinking && !pendingAnswer) return;
      const didThink = pendingThinking;
      const didAnswer = pendingAnswer;
      pendingThinking = false;
      pendingAnswer = false;
      const thinkingBox = rootContainer?.querySelector(".ollama-thinking-box");
      const outputBox = rootContainer?.querySelector(".ollama-output-box");
      if (
        uiState.markdownView ||
        (didThink && !thinkingBox) ||
        (didAnswer && !outputBox)
      ) {
        renderOllamaPanel();
      } else {
        if (didThink && thinkingBox) {
          const stickBottom =
            thinkingBox.scrollHeight -
              thinkingBox.scrollTop -
              thinkingBox.clientHeight <=
            80;
          thinkingBox.textContent = uiState.thinkingOutput;
          if (stickBottom) thinkingBox.scrollTop = thinkingBox.scrollHeight;
        }
        if (didAnswer && outputBox) {
          const stickBottom =
            outputBox.scrollHeight -
              outputBox.scrollTop -
              outputBox.clientHeight <=
            80;
          outputBox.textContent = uiState.answerOutput;
          if (stickBottom) outputBox.scrollTop = outputBox.scrollHeight;
        }
      }
    };
    const scheduleStreamUi = () => {
      if (streamFrameId) return;
      streamFrameId = scheduleFrame(() => {
        streamFrameId = 0;
        flushStreamUi();
      });
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const line of buffer.split("\n")) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const pkt = JSON.parse(trimmed);
                if (pkt.message?.thinking) {
                  uiState.thinkingOutput += pkt.message.thinking;
                  pendingThinking = true;
                }
                if (pkt.message?.content) {
                  uiState.answerOutput += pkt.message.content;
                  pendingAnswer = true;
                }
              } catch {}
            }
          }
          flushStreamUi();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const pkt = JSON.parse(trimmed);
            if (pkt.message?.thinking) {
              uiState.thinkingOutput += pkt.message.thinking;
              pendingThinking = true;
            }
            if (pkt.message?.content) {
              uiState.answerOutput += pkt.message.content;
              pendingAnswer = true;
            }
          } catch {
            // ignore partial JSON line
          }
        }
        if (pendingThinking || pendingAnswer) {
          scheduleStreamUi();
        }
      }
    } finally {
      if (streamFrameId) {
        cancelFrame(streamFrameId);
        streamFrameId = 0;
      }
    }

    if (
      uiState.speakReply &&
      uiState.answerOutput.trim() &&
      !abortController.signal.aborted
    ) {
      const spk = await call(
        "ollama/speech",
        {
          input: uiState.answerOutput,
          voice: uiState.selectedVoice,
          mode: "speaker",
          playOnServer: false,
        },
        { signal: abortController.signal },
      );
      if (spk.audioUrl) {
        uiState.lastAudioUrl = `${spk.audioUrl}&token=${encodeURIComponent(getToken())}`;
      }
    }
  } catch (err) {
    if (
      err?.name === "AbortError" ||
      err?.code === "ABORTED" ||
      abortController.signal.aborted
    ) {
      uiState.routeBanner =
        "⏹ Live stream stopped by user (partial output preserved).";
      if (!uiState.answerOutput && !uiState.thinkingOutput) {
        uiState.answerOutput = "[Live stream stopped by user]";
      }
    } else {
      uiState.answerOutput = `Stream failed: ${err.message}`;
    }
  } finally {
    if (uiState.abortController === abortController) {
      uiState.abortController = null;
    }
    uiState.loading = false;
    renderOllamaPanel();
  }
}

function renderHeroBanner() {
  const hw = uiState.statusData?.hardware;
  const ver = uiState.statusData?.version;
  const running = uiState.statusData?.running;
  const speechCaps = uiState.statusData?.speechCapabilities;
  const lifecycle = uiState.statusData?.lifecycle;
  const activeExitPolicy = lifecycle?.exitPolicy || "smart";

  const pills = [];
  if (hw) {
    if (hw.isAppleSiliconMac) {
      pills.push(
        h(
          "span",
          { class: "ollama-pill is-mlx" },
          `Apple Silicon MLX Exclusive (${hw.cpuModel})`,
        ),
      );
    } else {
      const osTag =
        hw.platform === "win32"
          ? "Windows"
          : hw.platform === "linux"
            ? "Linux"
            : hw.platform;
      pills.push(
        h(
          "span",
          { class: "ollama-pill" },
          `${osTag}/${hw.arch} (${hw.cpuCores} cores)`,
        ),
      );
    }
    pills.push(
      h(
        "span",
        { class: "ollama-pill is-ram" },
        `70% Safe RAM Ceiling: ${hw.safeMemoryBudgetGb} GB / ${hw.totalRamGb} GB (${hw.tierLabel || hw.ramTier})`,
      ),
    );
  }
  if (ver) {
    pills.push(
      h(
        "span",
        { class: `ollama-pill${ver.reachable ? "" : " is-warn"}` },
        ver.reachable
          ? `Ollama v${ver.version}`
          : "Ollama Offline — 1-Click Auto-Install Ready",
      ),
    );
  }
  if (lifecycle?.summaryLabel) {
    pills.push(
      h(
        "span",
        {
          class: `ollama-pill ${lifecycle.wasRunningBeforeFileManager ? "is-ram" : "is-mlx"}`,
          title:
            "Session-aware lifecycle tracker: knows whether Ollama was already running before you opened File Manager vs. started by File Manager.",
        },
        lifecycle.summaryLabel,
      ),
    );
  }
  if (speechCaps) {
    pills.push(
      h(
        "span",
        { class: "ollama-pill is-mlx" },
        speechCaps.phononSupported
          ? "TTS: Phonon MLX + Text-to-Audio LLMs"
          : `TTS: Cross-Platform Text-to-Audio LLM (${speechCaps.defaultSpeechModel})`,
      ),
    );
  }
  if (running && running.models?.length > 0) {
    pills.push(
      h(
        "span",
        { class: "ollama-pill is-cloud" },
        `In RAM: ${running.models.length} model(s) (${running.totalMemoryUsedGb} GB)`,
      ),
    );
  }

  return h("div", { class: "ollama-hero-banner" }, [
    h("div", { class: "ollama-hero-left" }, [
      h("div", { class: "ollama-hero-title-row" }, [
        uiState.loading || uiState.installing
          ? h("span", {
              class: "ollama-spinner",
              title: "Live AI / Install Activity in Progress",
            })
          : h("span", {
              class: "ollama-status-pulse",
              title: "Ollama AI Router Active",
            }),
        h(
          "span",
          { class: "ollama-hero-title" },
          "Ollama AI Assistant & Full Capability Router",
        ),
        ...pills,
      ]),
      h(
        "div",
        { class: "ollama-hero-sub" },
        "Click any file or type plain English — routes automatically across Chat, Thinking, Vision, SystemOne Decision, Cross-Platform Speech / Text-to-Audio LLMs, Meaning Search, Web & Cloud.",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h(
        "label",
        {
          class: "ollama-row",
          title:
            "Choose how Ollama and loaded models are handled when you close Codecaine File Manager",
        },
        [
          h("span", { class: "ollama-close-label" }, "On Close:"),
          h(
            "select",
            {
              class: "ollama-select",
              "data-ollama-select": "exit-policy",
              onchange: async (e) => {
                const nextPolicy = e.target.value;
                try {
                  const updated = await call("ollama/lifecycle", {
                    exitPolicy: nextPolicy,
                  });
                  if (uiState.statusData)
                    uiState.statusData.lifecycle = updated;
                  toast(
                    `Updated Ollama close behavior: ${updated.summaryLabel}`,
                  );
                  renderOllamaPanel();
                } catch (err) {
                  toast(err.message || "Could not update exit policy", {
                    kind: "error",
                  });
                }
              },
            },
            [
              h(
                "option",
                {
                  value: "smart",
                  selected: activeExitPolicy === "smart" ? "selected" : null,
                },
                "Smart (Keep Pre-Existing Ollama / Auto-Stop If Started Here)",
              ),
              h(
                "option",
                {
                  value: "unload_all",
                  selected:
                    activeExitPolicy === "unload_all" ? "selected" : null,
                },
                "Unload All Models on Close (Keep Ollama Open)",
              ),
              h(
                "option",
                {
                  value: "stop_all",
                  selected: activeExitPolicy === "stop_all" ? "selected" : null,
                },
                "Unload All Models & Stop Ollama on Close",
              ),
              h(
                "option",
                {
                  value: "keep_open",
                  selected:
                    activeExitPolicy === "keep_open" ? "selected" : null,
                },
                "Keep Ollama & Loaded Models Open on Close",
              ),
            ],
          ),
        ],
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          title:
            "1-Click Auto-Install Ollama & OS-Matched Starter Models (Linux ~/.local/bin, Windows winget/OllamaSetup, macOS Homebrew/Bundle)",
          onclick: () => void runOneClickAutoInstall(),
        },
        uiState.installing
          ? [h("span", { class: "ollama-spinner" }), " Auto-Installing..."]
          : "⚡ 1-Click Install Ollama & Starter Models",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-danger",
          title:
            "Unload running models from RAM immediately with keep_alive: 0",
          onclick: async () => {
            try {
              const res = await call("ollama/freeRam", {});
              toast(
                res.unloaded?.length
                  ? `Freed ${res.freedGb} GB RAM (unloaded ${res.unloaded.join(", ")})`
                  : "No models were sitting in RAM.",
              );
              void refreshOllamaStatus(true);
            } catch (e) {
              toast(e.message, { kind: "error" });
            }
          },
        },
        "Free Up RAM (keep_alive: 0)",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => void refreshOllamaStatus(false),
        },
        uiState.loading
          ? [h("span", { class: "ollama-spinner" }), " Working..."]
          : "Refresh Status",
      ),
    ]),
  ]);
}

function renderLiveActivityBanner() {
  const backendTask = uiState.statusData?.longTask;
  const isActive =
    uiState.loading || uiState.installing || Boolean(backendTask?.active);
  if (!isActive) return null;

  const title =
    uiState.longTaskTitle ||
    backendTask?.title ||
    "Ollama AI Operation in Progress";
  const step =
    uiState.longTaskStep ||
    backendTask?.step ||
    uiState.routeBanner ||
    "Processing request...";
  const pct = Math.max(
    6,
    Math.min(
      100,
      Number(uiState.longTaskPercent || backendTask?.percent || 15),
    ),
  );
  const elapsedSec =
    uiState.longTaskElapsedSec ||
    (backendTask?.elapsedMs ? Math.floor(backendTask.elapsedMs / 1000) : 0);
  const stepsLog =
    Array.isArray(uiState.longTaskStepsLog) &&
    uiState.longTaskStepsLog.length > 0
      ? uiState.longTaskStepsLog
      : Array.isArray(backendTask?.stepsLog)
        ? backendTask.stepsLog
        : [];

  return h(
    "div",
    {
      class: "ollama-live-progress-banner",
      role: "status",
      "aria-live": "polite",
    },
    [
      h("div", { class: "ollama-row" }, [
        h("span", { class: "ollama-spinner" }),
        h("strong", {}, title),
        h("span", { class: "ollama-pill is-mlx ollama-live-pct" }, `${pct}%`),
        h(
          "span",
          { class: "ollama-pill is-ram ollama-live-elapsed" },
          `Elapsed: ${formatElapsedTime(elapsedSec)}`,
        ),
        h(
          "span",
          { class: "ollama-pill" },
          "Live Activity — App is NOT Frozen",
        ),
        uiState.loading
          ? h(
              "button",
              {
                type: "button",
                class: "ollama-btn is-danger is-mini",
                "data-ollama-action": "stop-generation",
                title: "Stop LLM generation immediately",
                onclick: () => stopOllamaGeneration(),
              },
              "⏹ Stop Generation",
            )
          : null,
      ]),
      h("div", { class: "ollama-live-step" }, step),
      h("div", { class: "ollama-progress-track" }, [
        h("div", { class: "ollama-progress-fill", style: `width: ${pct}%;` }),
      ]),
      stepsLog.length > 1
        ? h(
            "div",
            { class: "ollama-step-log" },
            stepsLog
              .slice(-5)
              .map((entry) =>
                h("div", {}, `• [${entry.percent ?? pct}%] ${entry.step}`),
              ),
          )
        : null,
    ],
  );
}

function renderCrossPlatformSetupBanner() {
  const inst = uiState.statusData?.installStatus;
  const ver = uiState.statusData?.version;
  const models = uiState.statusData?.models || [];
  const installedNames = new Set(
    models.map((m) => String(m.name || "").toLowerCase()),
  );
  const hasQwen =
    installedNames.has("qwen3.5:latest") ||
    installedNames.has("qwen3.5:4b") ||
    [...installedNames].some((n) => n.startsWith("qwen3.5"));
  const hasOmni =
    installedNames.has("lfm3-omni:latest") ||
    [...installedNames].some((n) => n.startsWith("lfm3-omni"));
  const needsSetup =
    !inst ||
    !inst.binaryInstalled ||
    !ver?.reachable ||
    models.length === 0 ||
    !hasQwen ||
    !hasOmni;

  const osName =
    inst?.platform === "win32"
      ? "Windows"
      : inst?.platform === "linux"
        ? "Linux"
        : "macOS";
  const starterList = inst?.recommendedStarterModels?.length
    ? inst.recommendedStarterModels
    : ["qwen3.5:latest", "qwen3.5:4b", "lfm3-omni:latest"];
  return h("div", { class: "ollama-autoinstall-card" }, [
    h("div", { class: "ollama-row" }, [
      h("span", { class: "ollama-status-pulse" }),
      h(
        "strong",
        {},
        needsSetup
          ? `1-Click ${osName} Auto-Install & Starter Model Setup`
          : `1-Click ${osName} Ollama & Starter Models Ready (${starterList.slice(0, 3).join(", ")})`,
      ),
      h(
        "span",
        { class: "ollama-pill is-mlx" },
        inst?.installMethodLabel ||
          `${osName} User-Space Auto-Installer (Zero Sudo)`,
      ),
    ]),
    h(
      "div",
      {},
      inst?.platformSpeechNote ||
        `Automatically installs Ollama in user space, starts ollama serve, and pulls hardware-matched starter models (${starterList.join(", ")}).`,
    ),
    h("div", { class: "ollama-row" }, [
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          disabled: uiState.installing ? "disabled" : null,
          onclick: () => void runOneClickAutoInstall(),
        },
        uiState.installing
          ? [
              h("span", { class: "ollama-spinner" }),
              ` Installing on ${osName}...`,
            ]
          : `⚡ 1-Click Auto-Install Ollama & Starter Models on ${osName}`,
      ),
      h(
        "span",
        { class: "ollama-pill" },
        `Starter Models: ${starterList.join(", ")}`,
      ),
    ]),
  ]);
}

function renderModeTabs() {
  const tabs = [
    { id: "assistant", label: "1. Ask Anything (Auto-Router & Chat)" },
    { id: "decision", label: "2. Decision / SystemOne (/v1/systemone)" },
    { id: "speech", label: "3. Speech & Text-to-Audio LLMs" },
    { id: "meaning", label: "4. Meaning Search & Web (/api/embed)" },
    { id: "models", label: "5. Models, Auto-Install & Hardware Guard" },
  ];
  return h(
    "div",
    {
      class: "ollama-mode-nav",
      role: "tablist",
      "aria-label": "Ollama AI Modes",
    },
    tabs.map((t, idx) =>
      h(
        "button",
        {
          type: "button",
          role: "tab",
          "data-ollama-subtab": t.id,
          "aria-selected": String(uiState.subTab === t.id),
          tabindex: uiState.subTab === t.id ? "0" : "-1",
          class: `ollama-mode-btn${uiState.subTab === t.id ? " is-active" : ""}`,
          onclick: () => {
            uiState.subTab = t.id;
            renderOllamaPanel();
          },
          onkeydown: (e) => {
            if (
              e.key === "ArrowRight" ||
              e.key === "ArrowLeft" ||
              e.key === "Home" ||
              e.key === "End"
            ) {
              e.preventDefault();
              const nextIdx =
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? tabs.length - 1
                    : (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                      tabs.length;
              uiState.subTab = tabs[nextIdx].id;
              renderOllamaPanel();
              const btns = rootContainer?.querySelectorAll(
                ".ollama-mode-nav [role='tab']",
              );
              btns?.[nextIdx]?.focus?.();
            }
          },
        },
        t.label,
      ),
    ),
  );
}

function renderSelectedFilesStrip() {
  const sel = selectedFilePaths();
  const folder = currentFolderRel();
  return h("div", { class: "ollama-context-strip" }, [
    h("div", { class: "ollama-chip-list" }, [
      h("strong", {}, `Active Folder: ${folder}`),
      h("span", {}, " | Selected Files:"),
      ...(sel.length > 0
        ? sel
            .slice(0, 6)
            .map((p) =>
              h(
                "span",
                { class: "ollama-file-chip" },
                p.split(/[\\/]/).pop() || p,
              ),
            )
        : [
            h(
              "span",
              {},
              "None (click any file or image in the file list to inspect it)",
            ),
          ]),
    ]),
  ]);
}

function renderRefusalBanner() {
  if (!uiState.refusalBanner) return null;
  const hw = uiState.statusData?.hardware;
  const suggestedLocal =
    hw?.safeMemoryBudgetGb >= 12 ? "qwen3.5:latest" : "qwen3.5:4b";
  return h("div", { class: "ollama-refusal-banner" }, [
    h("strong", {}, "Polite Hardware Safety Protection Triggered"),
    h("div", {}, uiState.refusalBanner.message),
    h("div", { class: "ollama-row" }, [
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          onclick: () => {
            uiState.selectedModel = suggestedLocal;
            uiState.refusalBanner = null;
            toast(`Switched to hardware-approved model: ${suggestedLocal}`);
            renderOllamaPanel();
          },
        },
        `Use Best Fitting Local Model (${suggestedLocal})`,
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => {
            uiState.selectedModel = "gemma4:cloud";
            uiState.refusalBanner = null;
            toast("Switched to gemma4:cloud (0 GB local RAM)");
            renderOllamaPanel();
          },
        },
        "Run gemma4:cloud Instead (0 Local RAM)",
      ),
    ]),
  ]);
}

function renderPendingConfirmations() {
  const pending = (uiState.pendingActions || []).filter(
    (a) => a.status === "pending",
  );
  if (pending.length === 0) return null;
  return h(
    "div",
    { class: "ollama-card" },
    pending.map((act) =>
      h("div", { class: "ollama-confirm-card" }, [
        h("strong", {}, `Visual Confirmation Required: ${act.title}`),
        h("div", {}, act.description),
        h("div", { class: "ollama-row" }, [
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-primary",
              onclick: async () => {
                try {
                  await call("ollama/tool/confirm", {
                    actionId: act.actionId,
                    decision: "confirm",
                  });
                  toast(`Executed: ${act.title}`);
                  refresh();
                  void refreshOllamaStatus(true);
                } catch (e) {
                  toast(e.message, { kind: "error" });
                }
              },
            },
            "Confirm & Execute Action",
          ),
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-danger",
              onclick: async () => {
                await call("ollama/tool/confirm", {
                  actionId: act.actionId,
                  decision: "cancel",
                });
                toast("Cancelled tool action.");
                void refreshOllamaStatus(true);
              },
            },
            "Cancel",
          ),
        ]),
      ]),
    ),
  );
}

function renderSelectedModelCapabilitiesCard(profile) {
  if (!profile) return null;
  const f = profile.features || {};
  return h(
    "div",
    {
      class: "ollama-model-capabilities-card",
      role: "region",
      "aria-label": `Selected Model Capabilities (${profile.modelName || "Auto"})`,
      "data-model-capabilities-card": profile.modelName,
      "data-thinking-mode": f.thinkingMode || "none",
    },
    [
      h(
        "div",
        {
          class: "ollama-row",
          style: "flex-wrap:wrap;gap:6px;align-items:center;",
        },
        [
          h(
            "strong",
            { style: "font-size:12px;" },
            `Selected Model Capabilities (${profile.modelName || "Auto: qwen3.5:latest"}):`,
          ),
          ...(profile.indicators || []).map((ind) =>
            h(
              "span",
              {
                class: "ollama-pill is-mlx",
                "data-model-indicator": ind.id,
                title: ind.description,
                style: "font-size:11px;padding:2px 8px;",
              },
              `${ind.icon} ${ind.label}`,
            ),
          ),
        ],
      ),
      h(
        "div",
        { class: "ollama-model-use-cases" },
        `What you can use this model for: ${(profile.useCases || []).join(" • ")}`,
      ),
    ],
  );
}

function renderThinkingControlBar() {
  const caps = getClientModelThinkingCapabilities(
    uiState.selectedModel,
    uiState.statusData?.models,
  );
  const thinkArgs = resolveEffectiveThinkArgs();
  const activeLevel = thinkArgs.thinkingLevel;

  const samplingBtn = h(
    "button",
    {
      type: "button",
      class: `ollama-btn${uiState.showAdvancedSampling ? " is-primary" : ""}`,
      "data-ollama-action": "toggle-sampling",
      "aria-expanded": String(Boolean(uiState.showAdvancedSampling)),
      "aria-pressed": String(Boolean(uiState.showAdvancedSampling)),
      style: "margin-left:auto;padding:3px 10px;font-size:12px;",
      onclick: () => {
        uiState.showAdvancedSampling = !uiState.showAdvancedSampling;
        renderOllamaPanel();
      },
    },
    uiState.showAdvancedSampling
      ? "⚙️ Hide Sampling & Engine Options"
      : "⚙️ Sampling, Context & Engine Options",
  );

  // If the selected model does NOT support thinking, do NOT show any thinking controls in the UI!
  if (!caps.supportsThinking || caps.thinkingMode === "none") {
    return h(
      "div",
      {
        class: "ollama-thinking-control-bar",
        role: "toolbar",
        "aria-label": "Reasoning and Sampling Controls",
        "data-thinking-mode": "none",
      },
      [
        h(
          "span",
          { class: "ollama-pill", title: caps.description },
          "⚡ Direct Output Model (Thinking Controls Hidden — Not Used by This Model)",
        ),
        samplingBtn,
      ],
    );
  }

  // Only show the buttons that this specific model mode actually supports:
  // - "levels" (gpt-oss, o1/o3/o4-mini): ONLY Low / Medium / High
  // - "toggle" (qwen3.5, cogito, lfm3, gemma4): ONLY Off (Fast) / On (Think)
  // - "always_on" (deepseek-r1, qwq): Native Always-On badge (no Off button, no Low/Med/High buttons)
  const pillDefs =
    caps.thinkingMode === "levels"
      ? [
          {
            id: "low",
            label: "Low Effort",
            hint: 'think: "low" — Fast reasoning pass (gpt-oss)',
          },
          {
            id: "medium",
            label: "Medium Effort",
            hint: 'think: "medium" — Balanced chain-of-thought (gpt-oss)',
          },
          {
            id: "high",
            label: "High Effort",
            hint: 'think: "high" — Deep multi-step reasoning (gpt-oss)',
          },
        ]
      : caps.thinkingMode === "toggle"
        ? [
            {
              id: "off",
              label: "Off (Fast)",
              hint: "think: false — Skip chain-of-thought for instant reply",
            },
            {
              id: "on",
              label: "On (Think)",
              hint: "think: true — Enable step-by-step chain-of-thought reasoning",
            },
          ]
        : [];

  const showBudgetControl =
    caps.supportsThinkingBudget &&
    (caps.thinkingMode === "always_on" ||
      (caps.thinkingMode === "toggle" && activeLevel !== "off"));

  return h(
    "div",
    {
      class: "ollama-thinking-control-bar",
      role: "toolbar",
      "aria-label": "Reasoning and Sampling Controls",
      "data-thinking-mode": caps.thinkingMode,
    },
    [
      h(
        "span",
        {
          class: "ollama-pill is-mlx",
          title: caps.description,
        },
        `🧠 ${caps.badgeLabel}`,
      ),
      pillDefs.length > 0
        ? h(
            "div",
            { class: "ollama-row", style: "gap:4px;" },
            pillDefs.map((p) => {
              const isSelected = activeLevel === p.id;
              return h(
                "button",
                {
                  type: "button",
                  class: `ollama-btn${isSelected ? " is-primary" : ""}`,
                  "data-thinking-level": p.id,
                  "aria-pressed": String(isSelected),
                  title: p.hint,
                  style: "padding:3px 9px;font-size:12px;",
                  onclick: () => {
                    uiState.thinkingLevel = p.id;
                    uiState.thinkEnabled = p.id !== "off";
                    renderOllamaPanel();
                  },
                },
                p.label,
              );
            }),
          )
        : null,
      showBudgetControl
        ? h(
            "label",
            { class: "ollama-row", style: "font-size:12px;gap:4px;" },
            [
              h("span", {}, "Thinking Budget:"),
              h(
                "select",
                {
                  class: "ollama-select",
                  "data-ollama-select": "thinking-budget",
                  style: "padding:2px 6px;font-size:12px;",
                  onchange: (e) => {
                    uiState.thinkingBudget = Number(e.target.value) || 0;
                  },
                },
                [
                  { val: 0, label: "Auto (Unlimited)" },
                  { val: 1024, label: "1,024 tokens" },
                  { val: 4096, label: "4,096 tokens" },
                  { val: 8192, label: "8,192 tokens" },
                  { val: 16384, label: "16,384 tokens" },
                  { val: 32768, label: "32,768 tokens" },
                ].map((opt) =>
                  h(
                    "option",
                    {
                      value: String(opt.val),
                      selected:
                        Number(uiState.thinkingBudget) === opt.val
                          ? "selected"
                          : null,
                    },
                    opt.label,
                  ),
                ),
              ),
            ],
          )
        : null,
      samplingBtn,
    ],
  );
}

function renderAdvancedSamplingPanel() {
  if (!uiState.showAdvancedSampling) return null;
  return h(
    "div",
    {
      class: "ollama-advanced-sampling-panel",
      role: "region",
      "aria-label": "Ollama Runtime and Sampling Parameters",
    },
    [
      h(
        "div",
        { class: "ollama-row", style: "justify-content:space-between;" },
        [
          h(
            "strong",
            { style: "font-size:12px;" },
            "⚙️ Ollama Runtime, Context & Sampling Parameters (/api/chat options)",
          ),
          h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              style: "padding:2px 8px;font-size:11px;",
              onclick: () => {
                uiState.numCtx = 8192;
                uiState.temperature = 0.4;
                uiState.topP = 0.9;
                uiState.topK = 40;
                uiState.minP = 0.0;
                uiState.repeatPenalty = 1.1;
                uiState.numPredict = 16384;
                uiState.seed = "";
                uiState.stopSequences = "";
                uiState.keepAlive = "5m";
                uiState.customSystemPrompt = "";
                renderOllamaPanel();
              },
            },
            "Reset Defaults",
          ),
        ],
      ),
      h(
        "div",
        {
          class: "ollama-row",
          style: "flex-wrap:wrap;gap:10px;font-size:12px;",
        },
        [
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Context (num_ctx):"),
            h(
              "select",
              {
                class: "ollama-select",
                onchange: (e) => {
                  uiState.numCtx = Number(e.target.value) || 8192;
                },
              },
              [2048, 4096, 8192, 16384, 32768, 65536, 131072].map((ctxVal) =>
                h(
                  "option",
                  {
                    value: String(ctxVal),
                    selected:
                      Number(uiState.numCtx) === ctxVal ? "selected" : null,
                  },
                  `${ctxVal.toLocaleString()} tokens`,
                ),
              ),
            ),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Temperature:"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:68px;",
              step: "0.05",
              min: "0",
              max: "2",
              value: String(uiState.temperature),
              oninput: (e) => {
                uiState.temperature = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Top-P:"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:68px;",
              step: "0.05",
              min: "0",
              max: "1",
              value: String(uiState.topP),
              oninput: (e) => {
                uiState.topP = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Top-K:"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:68px;",
              step: "1",
              min: "1",
              max: "200",
              value: String(uiState.topK),
              oninput: (e) => {
                uiState.topK = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Min-P:"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:68px;",
              step: "0.01",
              min: "0",
              max: "1",
              value: String(uiState.minP),
              oninput: (e) => {
                uiState.minP = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Repeat Penalty:"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:68px;",
              step: "0.05",
              min: "0.5",
              max: "2.0",
              value: String(uiState.repeatPenalty),
              oninput: (e) => {
                uiState.repeatPenalty = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Max Tokens (num_predict):"),
            h("input", {
              type: "number",
              class: "ollama-input",
              style: "width:82px;",
              step: "256",
              min: "64",
              max: "131072",
              value: String(uiState.numPredict),
              oninput: (e) => {
                uiState.numPredict = Number(e.target.value);
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Seed:"),
            h("input", {
              type: "text",
              class: "ollama-input",
              style: "width:76px;",
              placeholder: "Random",
              value: String(uiState.seed),
              oninput: (e) => {
                uiState.seed = e.target.value;
              },
            }),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Keep Alive:"),
            h(
              "select",
              {
                class: "ollama-select",
                onchange: (e) => {
                  uiState.keepAlive = e.target.value;
                },
              },
              ["5m", "15m", "30m", "60m", "-1", "0"].map((ka) =>
                h(
                  "option",
                  {
                    value: ka,
                    selected:
                      String(uiState.keepAlive) === ka ? "selected" : null,
                  },
                  ka === "-1"
                    ? "Keep Loaded (-1)"
                    : ka === "0"
                      ? "Unload Immediately (0)"
                      : ka,
                ),
              ),
            ),
          ]),
          h("label", { class: "ollama-row", style: "gap:4px;" }, [
            h("span", {}, "Stop Sequences:"),
            h("input", {
              type: "text",
              class: "ollama-input",
              style: "width:130px;",
              placeholder: "e.g. <|eot_id|>, STOP",
              value: String(uiState.stopSequences),
              oninput: (e) => {
                uiState.stopSequences = e.target.value;
              },
            }),
          ]),
        ],
      ),
      h("input", {
        type: "text",
        class: "ollama-input",
        placeholder:
          "Optional Custom System Prompt override (e.g., 'Always answer in TypeScript with strict types')...",
        value: uiState.customSystemPrompt,
        oninput: (e) => {
          uiState.customSystemPrompt = e.target.value;
        },
      }),
    ],
  );
}

function renderAssistantTab() {
  const models = (uiState.statusData?.models || []).filter(
    (m) =>
      (!m.badges?.includes("Speech") &&
        !m.badges?.includes("Embeddings") &&
        !m.badges?.includes("Decision")) ||
      m.badges?.includes("Chat"),
  );
  const voices = uiState.statusData?.phononVoices || [
    "default",
    "Zoey",
    "Easton",
    "Freya",
  ];
  const installedModelNames = new Set(models.map((m) => m.name));

  const modelOptions = [
    h(
      "option",
      {
        value: "",
        selected: uiState.selectedModel === "" ? "selected" : null,
      },
      "Auto-Select Best Model (Default: qwen3.5)",
    ),
    !installedModelNames.has("qwen3.5:latest")
      ? h(
          "option",
          {
            value: "qwen3.5:latest",
            selected:
              uiState.selectedModel === "qwen3.5:latest" ? "selected" : null,
          },
          "qwen3.5:latest (Default General-Purpose Chat, Vision, Toggleable Thinking On/Off & Tools)",
        )
      : null,
    !installedModelNames.has("qwen3.5:4b")
      ? h(
          "option",
          {
            value: "qwen3.5:4b",
            selected:
              uiState.selectedModel === "qwen3.5:4b" ? "selected" : null,
          },
          "qwen3.5:4b (Qwen 3.5 4B — Compact Multimodal + Toggleable Thinking)",
        )
      : null,
    !installedModelNames.has("gpt-oss:20b")
      ? h(
          "option",
          {
            value: "gpt-oss:20b",
            selected:
              uiState.selectedModel === "gpt-oss:20b" ? "selected" : null,
          },
          "gpt-oss:20b (OpenAI gpt-oss 20B — Multi-Level Thinking: Low / Medium / High)",
        )
      : null,
    !installedModelNames.has("gpt-oss:120b")
      ? h(
          "option",
          {
            value: "gpt-oss:120b",
            selected:
              uiState.selectedModel === "gpt-oss:120b" ? "selected" : null,
          },
          "gpt-oss:120b (OpenAI gpt-oss 120B — Multi-Level Thinking: Low / Medium / High)",
        )
      : null,
    !installedModelNames.has("deepseek-r1:8b")
      ? h(
          "option",
          {
            value: "deepseek-r1:8b",
            selected:
              uiState.selectedModel === "deepseek-r1:8b" ? "selected" : null,
          },
          "deepseek-r1:8b (DeepSeek-R1 8B — Native Chain-of-Thought Reasoning)",
        )
      : null,
    !installedModelNames.has("cogito:8b")
      ? h(
          "option",
          {
            value: "cogito:8b",
            selected: uiState.selectedModel === "cogito:8b" ? "selected" : null,
          },
          "cogito:8b (Cogito v1 8B — Hybrid On/Off Deep Thinking Toggle)",
        )
      : null,
    !installedModelNames.has("lfm3-omni:latest")
      ? h(
          "option",
          {
            value: "lfm3-omni:latest",
            selected:
              uiState.selectedModel === "lfm3-omni:latest" ? "selected" : null,
          },
          "lfm3-omni:latest (Liquid LFM3-Omni 2B — Omni Audio, Speech, Vision & Chat)",
        )
      : null,
    !installedModelNames.has("qwen2.5-coder:7b")
      ? h(
          "option",
          {
            value: "qwen2.5-coder:7b",
            selected:
              uiState.selectedModel === "qwen2.5-coder:7b" ? "selected" : null,
          },
          "qwen2.5-coder:7b (Fast Direct Code & Chat — No Thinking Overhead)",
        )
      : null,
    ...models.map((m) =>
      h(
        "option",
        {
          value: m.name,
          selected: uiState.selectedModel === m.name ? "selected" : null,
        },
        `${m.name} (${m.parameterSize}, ~${m.estimatedRamGb} GB) [${(m.badges || []).join(", ")}]`,
      ),
    ),
    h(
      "option",
      {
        value: "gemma4:cloud",
        selected: uiState.selectedModel === "gemma4:cloud" ? "selected" : null,
      },
      "gemma4:cloud (Hybrid Cloud — 0 GB Local RAM)",
    ),
  ].filter(Boolean);

  const selectedProfile = getClientModelFeatureProfile(
    uiState.selectedModel,
    uiState.statusData?.models,
  );
  const feat = selectedProfile.features || {};

  // Filter quick prompts so only capabilities that apply to the selected model are displayed
  const quickPrompts = [
    feat.chat
      ? {
          label: "Summarize Selected File",
          text: "Summarize the selected file in plain English and highlight key takeaways.",
        }
      : null,
    feat.vision
      ? {
          label: "👁 Inspect Selected Image / Screenshot",
          text: "Inspect the selected image or screenshot and describe its contents, text, and layout.",
        }
      : null,
    feat.thinkingLevels
      ? {
          label: "🧠 Multi-Level Architecture Audit (gpt-oss)",
          text: "Perform a deep architectural and security audit of the selected code.",
        }
      : null,
    feat.thinking
      ? {
          label: "🧠 Deep-Think Code Debug",
          text: "Debug this code step-by-step and explain how to fix any edge cases.",
        }
      : null,
    feat.structuredJson
      ? {
          label: "📐 Batch Rename Plan (JSON)",
          text: "Create a clean batch-rename JSON plan for the selected files.",
        }
      : null,
    {
      label: "🔊 Read Out Loud (Phonon)",
      text: "Read this out loud with natural date pronunciation.",
    },
    {
      label: "⚖️ Crash Check (SystemOne noul)",
      text: "Does this file contain a crash, bug, or error? Return probability.",
    },
    {
      label: "⚖️ Auto-Sort Category (SystemOne choice)",
      text: "Classify into billing, bug_report, source_code, or personal.",
    },
    {
      label: "⚖️ Score Urgency (SystemOne score)",
      text: "Score urgency across Routine, Soon, or Immediate.",
    },
  ].filter(Boolean);

  const sel = selectedFilePaths();
  const hasImageSel = sel.some((p) =>
    /\.(png|jpe?g|webp|gif|bmp|heic|tiff?|avif)$/i.test(String(p || "")),
  );
  assistantTextareaEl = h(
    "textarea",
    {
      class: "ollama-textarea",
      "aria-label": "Ollama AI Prompt Input",
      placeholder:
        sel.length > 0
          ? hasImageSel
            ? `Leave blank to analyze selected image (${sel[0]}), or ask anything supported by ${selectedProfile.modelName} (${selectedProfile.summary})...`
            : uiState.speakReply
              ? `Leave blank to read selected file (${sel[0]}) aloud, or ask anything supported by ${selectedProfile.modelName} (${selectedProfile.summary})...`
              : `Leave blank to summarize selected file (${sel[0]}), or ask anything supported by ${selectedProfile.modelName} (${selectedProfile.summary})...`
          : `Ask anything supported by ${selectedProfile.modelName} (${selectedProfile.summary})...`,
      oninput: (e) => {
        uiState.promptText = e.target.value;
      },
      onchange: (e) => {
        uiState.promptText = e.target.value;
      },
      onkeydown: (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter" && (!e.shiftKey || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          void runSmartAutoRouter();
          return;
        }
        if (
          e.key === "ArrowUp" &&
          !String(e.target?.value || "").trim() &&
          uiState.lastSubmittedPrompt
        ) {
          e.preventDefault();
          uiState.promptText = uiState.lastSubmittedPrompt;
          if (e.target) e.target.value = uiState.lastSubmittedPrompt;
          return;
        }
        if (
          e.key === "Escape" &&
          (uiState.outputFullscreen || uiState.outputExpanded)
        ) {
          e.preventDefault();
          uiState.outputFullscreen = false;
          uiState.outputExpanded = false;
          renderOllamaPanel();
        }
      },
    },
    uiState.promptText,
  );

  return h("div", { class: "ollama-card" }, [
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Conversational AI Assistant & Automatic Capability Router",
      ),
      h(
        "span",
        { class: "ollama-pill is-mlx" },
        "Zero-JSON Plain English Mode",
      ),
      h(
        "span",
        {
          class: "ollama-pill",
          "data-ollama-kbd-hint": "true",
          title:
            "Press Enter (or Cmd/Ctrl+Enter) to submit, Shift+Enter for a newline, Up Arrow in an empty prompt to recall your last prompt, or Esc to exit fullscreen",
        },
        "⌨️ Enter to send • Shift+Enter newline • ↑ recall",
      ),
      h(
        "button",
        {
          type: "button",
          class: `ollama-btn is-mini${uiState.compactControls ? " is-primary" : ""}`,
          "data-ollama-action": "toggle-compact-controls",
          "aria-pressed": String(Boolean(uiState.compactControls)),
          title:
            "Collapse or restore prompt banners and model cards so the LLM Output Console gets maximum vertical space",
          onclick: () => {
            uiState.compactControls = !uiState.compactControls;
            renderOllamaPanel();
          },
        },
        uiState.compactControls
          ? "🔽 Show Prompt Controls"
          : "🔼 Compact Controls",
      ),
    ]),
    renderSelectedModelCapabilitiesCard(selectedProfile),
    h(
      "div",
      { class: "ollama-quick-prompts" },
      quickPrompts.map((qp) =>
        h(
          "button",
          {
            type: "button",
            class: "ollama-quick-chip",
            onclick: () => {
              void runSmartAutoRouter(qp.text);
            },
          },
          qp.label,
        ),
      ),
    ),
    assistantTextareaEl,
    renderThinkingControlBar(),
    renderAdvancedSamplingPanel(),
    h("div", { class: "ollama-row ollama-assistant-options-row" }, [
      h(
        "select",
        {
          class: "ollama-select",
          "aria-label": "Select Ollama Model",
          "data-ollama-select": "assistant-model",
          onchange: (e) => {
            uiState.selectedModel = e.target.value;
            syncSelectedModelCapabilitiesState();
            renderOllamaPanel();
          },
        },
        modelOptions,
      ),
      // Only show the On/Off Deep Thinking checkbox if the selected model supports boolean On/Off thinking toggle
      feat.thinkingToggle
        ? h("label", { class: "ollama-row" }, [
            h("input", {
              type: "checkbox",
              checked: uiState.thinkEnabled ? "checked" : null,
              onchange: (e) => {
                uiState.thinkEnabled = e.target.checked;
                uiState.thinkingLevel = e.target.checked ? "on" : "off";
                renderOllamaPanel();
              },
            }),
            h("span", {}, "Deep Thinking (think: true / false)"),
          ])
        : null,
      h("label", { class: "ollama-row" }, [
        h("input", {
          type: "checkbox",
          checked: uiState.speakReply ? "checked" : null,
          onchange: (e) => {
            uiState.speakReply = e.target.checked;
          },
        }),
        h("span", {}, "Speak Reply (Phonon TTS)"),
      ]),
      h(
        "select",
        {
          class: "ollama-select",
          title: "Phonon Voice",
          onchange: (e) => {
            uiState.selectedVoice = e.target.value;
          },
        },
        voices.slice(0, 16).map((v) =>
          h(
            "option",
            {
              value: v,
              selected: uiState.selectedVoice === v ? "selected" : null,
            },
            `Voice: ${v}`,
          ),
        ),
      ),
      feat.webSearch
        ? h("label", { class: "ollama-row" }, [
            h("input", {
              type: "checkbox",
              checked: uiState.useWebSearch ? "checked" : null,
              onchange: (e) => {
                uiState.useWebSearch = e.target.checked;
              },
            }),
            h("span", {}, "Web Search (Enforces 32,000+ num_ctx)"),
          ])
        : null,
      feat.structuredJson
        ? h(
            "select",
            {
              class: "ollama-select",
              onchange: (e) => {
                uiState.schemaPreset = e.target.value;
              },
            },
            [
              h("option", { value: "" }, "Output: Natural Text / Auto"),
              h(
                "option",
                {
                  value: "batch_rename_plan",
                  selected:
                    uiState.schemaPreset === "batch_rename_plan"
                      ? "selected"
                      : null,
                },
                "Structured JSON: Batch Rename Plan",
              ),
              h(
                "option",
                {
                  value: "folder_organization_plan",
                  selected:
                    uiState.schemaPreset === "folder_organization_plan"
                      ? "selected"
                      : null,
                },
                "Structured JSON: Folder Organization Plan",
              ),
              h(
                "option",
                {
                  value: "table_extraction",
                  selected:
                    uiState.schemaPreset === "table_extraction"
                      ? "selected"
                      : null,
                },
                "Structured JSON: Table Extraction",
              ),
              h(
                "option",
                {
                  value: "code_review_report",
                  selected:
                    uiState.schemaPreset === "code_review_report"
                      ? "selected"
                      : null,
                },
                "Structured JSON: Code Review Report",
              ),
              h(
                "option",
                {
                  value: "security_audit_report",
                  selected:
                    uiState.schemaPreset === "security_audit_report"
                      ? "selected"
                      : null,
                },
                "Structured JSON: Security Audit Report",
              ),
            ],
          )
        : null,
    ]),
    h("div", { class: "ollama-row ollama-assistant-actions-row" }, [
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          "data-ollama-action": "send-auto-route",
          disabled: uiState.loading ? "disabled" : null,
          title:
            "Send prompt and automatically route to the best Ollama capability",
          onclick: () => void runSmartAutoRouter(),
        },
        uiState.loading
          ? [h("span", { class: "ollama-spinner" }), " Running..."]
          : "Send & Auto-Route Request",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          "data-ollama-action": "stream-live-tokens",
          disabled: uiState.loading ? "disabled" : null,
          title: "Stream live tokens from /api/chat",
          onclick: () => void runLiveStreamChat(),
        },
        "Stream Live Tokens (/api/chat)",
      ),
      uiState.loading
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn is-danger",
              "data-ollama-action": "stop-generation",
              title:
                "Stop LLM generation immediately (preserves tokens generated so far)",
              onclick: () => stopOllamaGeneration(),
            },
            "⏹ Stop Generation",
          )
        : null,
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          title: "Clear the prompt box without deleting AI output",
          onclick: () => {
            uiState.promptText = "";
            if (assistantTextareaEl) assistantTextareaEl.value = "";
            renderOllamaPanel();
            assistantTextareaEl?.focus();
          },
        },
        "Clear Prompt",
      ),
      sel.length > 0
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              title:
                "Read the selected file aloud using the speech synthesizer",
              onclick: () => {
                void runSmartAutoRouter("");
              },
            },
            "🔊 Read Selected File Aloud",
          )
        : null,
      h(
        "button",
        {
          type: "button",
          class: `ollama-btn${uiState.outputExpanded ? " is-primary" : ""}`,
          "data-ollama-action": "toggle-expand-output",
          "aria-pressed": String(Boolean(uiState.outputExpanded)),
          title:
            "Expand Output Console and collapse prompt banners above so the LLM response fills the viewport",
          onclick: () => {
            uiState.outputExpanded = !uiState.outputExpanded;
            if (!uiState.outputExpanded) uiState.outputFullscreen = false;
            renderOllamaPanel();
          },
        },
        uiState.outputExpanded ? "⤡ Collapse Output" : "⤢ Expand Output",
      ),
      h(
        "button",
        {
          type: "button",
          class: `ollama-btn${uiState.outputFullscreen ? " is-primary" : ""}`,
          "data-ollama-action": "toggle-fullscreen-output",
          "aria-pressed": String(Boolean(uiState.outputFullscreen)),
          title: "Toggle Fullscreen Reader Mode across the entire window",
          onclick: () => {
            uiState.outputFullscreen = !uiState.outputFullscreen;
            if (uiState.outputFullscreen) uiState.outputExpanded = true;
            renderOllamaPanel();
          },
        },
        uiState.outputFullscreen ? "✕ Exit Fullscreen" : "⛶ Fullscreen",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          title: "Copy AI output to system clipboard",
          onclick: (e) =>
            void copyOllamaOutput(
              uiState.answerOutput || uiState.thinkingOutput,
              "AI response",
              e.currentTarget,
            ),
        },
        "📋 Copy Output",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          title: "Clear AI output console",
          onclick: () => clearOllamaOutput("assistant"),
        },
        "🧹 Clear Output",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          title: "Clear prompt, thinking, and all output panels",
          onclick: () => clearOllamaOutput("all"),
        },
        "🧹 Clear All",
      ),
    ]),
    renderStudioOutputConsole({
      title: "AI Assistant & Capability Router Output",
      badge: uiState.routeBanner || "Ready",
      content: uiState.answerOutput,
      thinking: uiState.thinkingOutput,
      audioUrl: uiState.lastAudioUrl,
      clearScope: "assistant",
      saveName: "ollama-assistant-output",
      showWhenEmpty: true,
    }),
  ]);
}

function parseDecisionQuestionsFromUi() {
  return uiState.decisionQuestions.map((q, idx) => {
    const id = q.id || `q_${idx + 1}`;
    if (q.type === "noul") {
      return { id, type: "noul", instructions: q.instructions };
    }
    if (q.type === "choice") {
      const criteria = {};
      for (const line of String(q.criteriaText || "").split("\n")) {
        const clean = line.trim();
        if (!clean) continue;
        const colonIdx = clean.indexOf(":");
        if (colonIdx > 0) {
          const label = clean.slice(0, colonIdx).trim();
          const desc = clean.slice(colonIdx + 1).trim();
          criteria[label] = desc || label;
        } else {
          criteria[clean] = `Category ${clean}`;
        }
      }
      return { id, type: "choice", instructions: q.instructions, criteria };
    }
    const levels = String(q.criteriaText || "")
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      id,
      type: "score",
      instructions: q.instructions,
      criteria: levels,
    };
  });
}

function renderDecisionTab() {
  const decisionModels = [
    "d3:9b-mxfp8",
    "nimble",
    "clef-flash",
    "clef",
    "tev1",
    "clef:cloud",
  ];

  return h("div", { class: "ollama-card" }, [
    h("div", { class: "ollama-card-title" }, [
      h("span", {}, "Decision / SystemOne Engine (POST /v1/systemone)"),
      h(
        "span",
        { class: "ollama-pill is-mlx" },
        "Multi-Question noul (0..1) + choice (2..26 labels) + score (2..10 rubric levels)",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h("span", {}, "Decision Model:"),
      h(
        "select",
        {
          class: "ollama-select",
          onchange: (e) => {
            uiState.decisionModel = e.target.value;
          },
        },
        [
          h(
            "option",
            { value: "" },
            "Auto-Select Best Installed Decision Model",
          ),
          ...decisionModels.map((m) =>
            h(
              "option",
              {
                value: m,
                selected: uiState.decisionModel === m ? "selected" : null,
              },
              m,
            ),
          ),
        ],
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => {
            uiState.decisionQuestions.push({
              id: `q_${uiState.decisionQuestions.length + 1}`,
              type: "noul",
              instructions: "Is this file safe to archive?",
              criteriaText: "",
            });
            renderOllamaPanel();
          },
        },
        "+ Add Question",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          onclick: async () => {
            uiState.loading = true;
            renderOllamaPanel();
            try {
              const questions = parseDecisionQuestionsFromUi();
              const res = await call("ollama/decision", {
                model: uiState.decisionModel || undefined,
                paths: selectedFilePaths(),
                state:
                  uiState.promptText ||
                  "Evaluate the selected workspace files or text.",
                questions,
              });
              uiState.decisionResult = res;
              toast(
                `SystemOne scored ${Object.keys(res.answers || {}).length} question(s) via ${res.model}`,
              );
            } catch (e) {
              toast(e.message, { kind: "error" });
            } finally {
              uiState.loading = false;
              renderOllamaPanel();
            }
          },
        },
        uiState.loading ? "Scoring..." : "Run Multi-Question SystemOne Check",
      ),
      uiState.decisionResult
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              onclick: () => clearOllamaOutput("decision"),
            },
            "🧹 Clear Decision Output",
          )
        : null,
    ]),
    ...uiState.decisionQuestions.map((q, idx) =>
      h("div", { class: "ollama-model-card" }, [
        h("div", { class: "ollama-row" }, [
          h("strong", {}, `Question #${idx + 1} (${q.id})`),
          h(
            "select",
            {
              class: "ollama-select",
              onchange: (e) => {
                q.type = e.target.value;
                if (q.type === "choice" && !q.criteriaText) {
                  q.criteriaText =
                    "billing: Invoices & receipts\nbug_report: Crash logs\nsource_code: Code files\npersonal: Notes";
                } else if (q.type === "score" && !q.criteriaText) {
                  q.criteriaText = "Routine, Soon, Immediate";
                }
                renderOllamaPanel();
              },
            },
            [
              h(
                "option",
                {
                  value: "noul",
                  selected: q.type === "noul" ? "selected" : null,
                },
                "noul (Yes/No Probability 0..1)",
              ),
              h(
                "option",
                {
                  value: "choice",
                  selected: q.type === "choice" ? "selected" : null,
                },
                "choice (2..26 Named Labels)",
              ),
              h(
                "option",
                {
                  value: "score",
                  selected: q.type === "score" ? "selected" : null,
                },
                "score (2..10 Ordered Rubric Levels)",
              ),
            ],
          ),
          uiState.decisionQuestions.length > 1
            ? h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-danger",
                  onclick: () => {
                    uiState.decisionQuestions.splice(idx, 1);
                    renderOllamaPanel();
                  },
                },
                "Remove",
              )
            : null,
        ]),
        h("input", {
          class: "ollama-input",
          value: q.instructions,
          placeholder: "Question instructions...",
          oninput: (e) => {
            q.instructions = e.target.value;
          },
        }),
        q.type !== "noul"
          ? h(
              "textarea",
              {
                class: "ollama-textarea",
                placeholder:
                  q.type === "choice"
                    ? "One label: description per line (2 to 26 labels)"
                    : "Comma-separated ordered rubric levels from lowest to highest (2 to 10 levels)",
                oninput: (e) => {
                  q.criteriaText = e.target.value;
                },
              },
              q.criteriaText,
            )
          : null,
      ]),
    ),
    uiState.decisionResult
      ? renderStudioOutputConsole({
          title: "SystemOne Decision Engine Output",
          badge: `Model: ${uiState.decisionResult.model}`,
          content: JSON.stringify(uiState.decisionResult.answers, null, 2),
          clearScope: "decision",
          saveName: "systemone-decision-output",
        })
      : null,
  ]);
}

function renderSpeechTab() {
  const voices = uiState.statusData?.phononVoices || [
    "default",
    "Zoey",
    "Easton",
    "Freya",
  ];
  const speechCaps = uiState.statusData?.speechCapabilities;
  const availableSpeechModels = speechCaps?.availableSpeechModels || [
    { name: "phonon", label: "Gradium Phonon TTS (Apple Silicon MLX)" },
    {
      name: "lfm3-omni:latest",
      label:
        "Liquid LFM3-Omni 2B (Cross-Platform Omni Audio, Speech, Vision & Chat LLM)",
    },
    {
      name: "orpheus:latest",
      label: "Orpheus TTS 3B (Cross-Platform Text-to-Audio LLM)",
    },
    {
      name: "kokoro:latest",
      label: "Kokoro 82M TTS (Ultra-Light Cross-Platform Speech)",
    },
    {
      name: "oute-tts:latest",
      label: "OuteTTS 1B (Cross-Platform Voice & Audio LLM)",
    },
    {
      name: "parler-tts:latest",
      label: "Parler-TTS Mini (Prompt-Controlled Text-to-Audio)",
    },
  ];
  const activeSpeechModel =
    uiState.speechModel || speechCaps?.defaultSpeechModel || "phonon";
  const sel = selectedFilePaths();

  speechTextareaEl = h(
    "textarea",
    {
      class: "ollama-textarea",
      "aria-label":
        "Text to synthesize with Ollama speech or text-to-audio LLM",
      placeholder:
        sel.length > 0
          ? `Leave blank to read selected file (${sel[0]}) aloud, or type custom text with dates like 10/28 and **markdown**...`
          : `Type text to synthesize with ${activeSpeechModel} (e.g., 'Meeting on 10/28: review **README.md** and \`fmOllama.ts\`')...`,
      oninput: (e) => {
        uiState.speechText = e.target.value;
      },
      onchange: (e) => {
        uiState.speechText = e.target.value;
      },
      onkeydown: (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          if (!uiState.loading) void runSpeechRequest(false);
        }
      },
    },
    uiState.speechText,
  );

  const runSpeechRequest = async (overrideBlankForFile = false) => {
    const currentSel = selectedFilePaths();
    const liveSpeechText = overrideBlankForFile
      ? ""
      : String(
          speechTextareaEl ? speechTextareaEl.value : uiState.speechText || "",
        ).trim();
    uiState.speechText = liveSpeechText;
    if (overrideBlankForFile && speechTextareaEl) {
      speechTextareaEl.value = "";
    }
    uiState.loading = true;
    uiState.lastAudioUrl = "";
    uiState.autoPlayedAudioUrl = "";
    startLiveTaskTicker(
      `Synthesizing Speech Audio (${activeSpeechModel})`,
      `Converting dates & stripping markdown, then generating 24kHz audio via ${activeSpeechModel}...`,
      22,
      false,
    );
    renderOllamaPanel();
    try {
      const res = await call("ollama/speech", {
        model: activeSpeechModel,
        input: liveSpeechText || undefined,
        path:
          !liveSpeechText && currentSel.length > 0 ? currentSel[0] : undefined,
        voice: uiState.selectedVoice,
        mode: uiState.speechMode,
        responseFormat: uiState.speechFormat,
        saveDir: currentFolderRel(),
        saveFilename: uiState.speechFilename || undefined,
      });
      uiState.speechResult = res;
      uiState.lastAudioUrl = `${res.audioUrl}&token=${encodeURIComponent(getToken())}`;
      if (res.savedRelativePath) {
        toast(
          `Saved ${res.responseFormat.toUpperCase()} file: ${res.savedRelativePath}`,
        );
        refresh();
      } else {
        toast(
          `Playing ${res.model} voice "${res.voice}" (~${res.durationSecondsEstimate}s)`,
        );
      }
    } catch (e) {
      toast(e.message, { kind: "error" });
    } finally {
      stopLiveTaskTicker();
      uiState.loading = false;
      renderOllamaPanel();
    }
  };

  return h("div", { class: "ollama-card" }, [
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Speech & Cross-Platform Text-to-Audio LLMs (/v1/audio/speech + OS/LLM Synthesis)",
      ),
      h(
        "span",
        { class: "ollama-pill is-mlx" },
        "Auto Date Words (10/28 -> October 28) + Markdown Strip + 4,096-Char Chunking",
      ),
    ]),
    speechCaps?.platformSpeechNote
      ? h("div", { class: "ollama-pill is-ram" }, speechCaps.platformSpeechNote)
      : null,
    speechTextareaEl,
    h("div", { class: "ollama-row" }, [
      h("span", {}, "Text-to-Audio Model:"),
      h(
        "select",
        {
          class: "ollama-select",
          title:
            "Choose Phonon (Apple Silicon MLX) or a Cross-Platform Text-to-Audio LLM for Linux & Windows",
          onchange: (e) => {
            uiState.speechModel = e.target.value;
            renderOllamaPanel();
          },
        },
        availableSpeechModels.map((m) =>
          h(
            "option",
            {
              value: m.name,
              selected: activeSpeechModel === m.name ? "selected" : null,
            },
            m.label || m.name,
          ),
        ),
      ),
      h("span", {}, "Voice:"),
      h(
        "select",
        {
          class: "ollama-select",
          onchange: (e) => {
            uiState.selectedVoice = e.target.value;
          },
        },
        voices.map((v) =>
          h(
            "option",
            {
              value: v,
              selected: uiState.selectedVoice === v ? "selected" : null,
            },
            v,
          ),
        ),
      ),
      h("span", {}, "Mode:"),
      h(
        "select",
        {
          class: "ollama-select",
          onchange: (e) => {
            uiState.speechMode = e.target.value;
            renderOllamaPanel();
          },
        },
        [
          h(
            "option",
            {
              value: "speaker",
              selected: uiState.speechMode === "speaker" ? "selected" : null,
            },
            "Speaker Mode (Stream & Play Now)",
          ),
          h(
            "option",
            {
              value: "file",
              selected: uiState.speechMode === "file" ? "selected" : null,
            },
            "File Mode (Save 24kHz Mono WAV/PCM to Active Pane)",
          ),
        ],
      ),
      h(
        "select",
        {
          class: "ollama-select",
          onchange: (e) => {
            uiState.speechFormat = e.target.value;
          },
        },
        [
          h(
            "option",
            {
              value: "wav",
              selected: uiState.speechFormat === "wav" ? "selected" : null,
            },
            "Format: 24kHz Mono WAV",
          ),
          h(
            "option",
            {
              value: "pcm",
              selected: uiState.speechFormat === "pcm" ? "selected" : null,
            },
            "Format: Raw 24kHz PCM",
          ),
        ],
      ),
      uiState.speechMode === "file"
        ? h("input", {
            class: "ollama-input",
            placeholder: "Optional filename (e.g. summary.wav)",
            value: uiState.speechFilename,
            oninput: (e) => {
              uiState.speechFilename = e.target.value;
            },
          })
        : null,
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          onclick: () => void runSpeechRequest(false),
        },
        uiState.loading
          ? [h("span", { class: "ollama-spinner" }), " Synthesizing..."]
          : uiState.speechMode === "file"
            ? "Save Speech Audio to Folder"
            : "Speak Out Loud Now",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => {
            if (selectedFilePaths().length > 0) {
              void runSpeechRequest(true);
            } else {
              uiState.speechText = "";
              if (speechTextareaEl) speechTextareaEl.value = "";
              renderOllamaPanel();
            }
          },
        },
        sel.length > 0 ? "Clear & Read Selected File" : "Clear Text",
      ),
      uiState.speechResult
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              onclick: (e) =>
                void copyOllamaOutput(
                  uiState.speechResult.cleanedText || "",
                  "Cleaned speech text",
                  e.currentTarget,
                ),
            },
            "📋 Copy Cleaned Text",
          )
        : null,
      uiState.speechResult
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              onclick: () => clearOllamaOutput("speech"),
            },
            "🧹 Clear Speech Output",
          )
        : null,
    ]),
    uiState.speechResult
      ? renderStudioOutputConsole({
          title: "Speech Synthesis Output & Cleaned Text",
          badge: `${uiState.speechResult.model || activeSpeechModel} • Voice: ${uiState.speechResult.voice} • ~${uiState.speechResult.durationSecondsEstimate}s`,
          content: `${uiState.speechResult.engineNote ? `[Engine Note: ${uiState.speechResult.engineNote}]\n\n` : ""}${uiState.speechResult.cleanedText || ""}`,
          audioUrl: uiState.lastAudioUrl,
          clearScope: "speech",
          saveName: "speech-transcript",
        })
      : null,
  ]);
}

function renderMeaningAndWebTab() {
  const runMeaningSearch = async () => {
    if (!uiState.meaningQuery.trim()) return;
    uiState.loading = true;
    renderOllamaPanel();
    try {
      const res = await call("ollama/semanticSearch", {
        query: uiState.meaningQuery,
        dirPath: currentFolderRel(),
      });
      uiState.meaningMatches = res.matches || [];
    } catch (e) {
      toast(e.message, { kind: "error" });
    } finally {
      uiState.loading = false;
      renderOllamaPanel();
    }
  };
  const runWebQuery = async () => {
    if (!uiState.webQuery.trim()) return;
    uiState.loading = true;
    renderOllamaPanel();
    try {
      const isUrl = /^https?:\/\//i.test(uiState.webQuery.trim());
      uiState.webResult = isUrl
        ? await call("ollama/webFetch", { url: uiState.webQuery.trim() })
        : await call("ollama/webSearch", { query: uiState.webQuery.trim() });
    } catch (e) {
      toast(e.message, { kind: "error" });
    } finally {
      uiState.loading = false;
      renderOllamaPanel();
    }
  };
  return h("div", { class: "ollama-card" }, [
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Semantic Meaning Search (POST /api/embed) & Live Web Search (32,000+ num_ctx)",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h("input", {
        class: "ollama-input",
        "aria-label": "Semantic meaning search query",
        placeholder:
          "Search active folder by meaning (e.g., 'where is the database login or token verification logic')...",
        value: uiState.meaningQuery,
        oninput: (e) => {
          uiState.meaningQuery = e.target.value;
        },
        onkeydown: (e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !uiState.loading) {
            e.preventDefault();
            void runMeaningSearch();
          }
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          onclick: () => void runMeaningSearch(),
        },
        "Search Folder by Meaning (/api/embed)",
      ),
      uiState.meaningMatches.length > 0
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              onclick: () => clearOllamaOutput("meaning"),
            },
            "🧹 Clear Meaning Results",
          )
        : null,
    ]),
    uiState.meaningMatches.length > 0
      ? h(
          "div",
          { class: "ollama-model-grid" },
          uiState.meaningMatches.map((m) =>
            h("div", { class: "ollama-model-card" }, [
              h("div", { class: "ollama-row" }, [
                h("strong", {}, m.name),
                h(
                  "span",
                  { class: "ollama-pill is-mlx" },
                  `${(m.similarity * 100).toFixed(1)}% match`,
                ),
              ]),
              h("div", {}, m.path),
              h("div", {}, m.preview),
              h("div", { class: "ollama-row" }, [
                h(
                  "button",
                  {
                    type: "button",
                    class: "ollama-btn",
                    onclick: async () => {
                      const { folderPath, filePath } =
                        resolveMatchTargetPaths(m);
                      const ok = await goTo(folderPath, { select: filePath });
                      if (ok) {
                        if (state.workspace !== "split") closePower();
                        toast(`Opened folder and selected ${m.name}`);
                      }
                    },
                  },
                  "Open Containing Folder",
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: "ollama-btn is-mini",
                    onclick: (e) =>
                      void copyOllamaOutput(
                        m.preview || m.path,
                        `${m.name} preview`,
                        e.currentTarget,
                      ),
                  },
                  "📋 Copy Snippet",
                ),
              ]),
            ]),
          ),
        )
      : null,
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Ollama Cloud Web Search & Web Fetch (https://ollama.com/api/web_search)",
      ),
      h(
        "span",
        { class: "ollama-pill is-ram" },
        "Auto-Enforces num_ctx >= 32,000 Tokens",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h("input", {
        class: "ollama-input",
        "aria-label": "Web search query or URL to fetch",
        placeholder: "Web search query or URL to fetch...",
        value: uiState.webQuery,
        oninput: (e) => {
          uiState.webQuery = e.target.value;
        },
        onkeydown: (e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !uiState.loading) {
            e.preventDefault();
            void runWebQuery();
          }
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => void runWebQuery(),
        },
        "Run Web Search / Fetch",
      ),
      uiState.webResult
        ? h(
            "button",
            {
              type: "button",
              class: "ollama-btn",
              onclick: () => clearOllamaOutput("web"),
            },
            "🧹 Clear Web Output",
          )
        : null,
    ]),
    uiState.webResult
      ? renderStudioOutputConsole({
          title: "Web Search & Fetch Output",
          badge: "32,000+ num_ctx Grounded",
          content: JSON.stringify(uiState.webResult, null, 2),
          clearScope: "web",
          saveName: "web-search-output",
        })
      : null,
  ]);
}

function renderModelsAndAccountTab() {
  const st = uiState.statusData;
  const hw = st?.hardware;
  const models = st?.models || [];
  const catalog = st?.recommendedCatalog || [];
  const running = st?.running?.models || [];
  const cloud = st?.cloudAccount;

  return h("div", { class: "ollama-card" }, [
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Hardware Guard, Installed Models (/api/tags, /api/show, /api/ps) & Cloud Account",
      ),
      hw
        ? h(
            "span",
            { class: "ollama-pill is-ram" },
            `70% Safe Memory Budget: ${hw.safeMemoryBudgetGb} GB of ${hw.totalRamGb} GB Total RAM`,
          )
        : null,
    ]),
    h("div", { class: "ollama-row" }, [
      h("input", {
        class: "ollama-input",
        "aria-label": "Model name to pull with Hardware Guard",
        placeholder:
          "Pull model (e.g. qwen3.5:4b, lfm3-omni:latest, qwen3.5:latest, lfm3:latest, nimble, llama3:70b)...",
        value: uiState.pullModelName,
        oninput: (e) => {
          uiState.pullModelName = e.target.value;
        },
        onkeydown: (e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !uiState.loading) {
            e.preventDefault();
            e.currentTarget.parentElement
              ?.querySelector("button.ollama-btn.is-primary")
              ?.click();
          }
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn is-primary",
          onclick: async () => {
            if (!uiState.pullModelName.trim()) return;
            uiState.loading = true;
            uiState.refusalBanner = null;
            startLiveTaskTicker(
              `Pulling Model: ${uiState.pullModelName.trim()}`,
              `Validating hardware guard & downloading ${uiState.pullModelName.trim()} via POST /api/pull...`,
              8,
              true,
            );
            renderOllamaPanel();
            try {
              const res = await call("ollama/pull", {
                model: uiState.pullModelName.trim(),
              });
              uiState.pullResult = res;
              if (!res.ok) {
                uiState.refusalBanner = {
                  code: res.verdict?.code || "HARDWARE_RAM_REFUSAL",
                  message: res.status,
                };
              } else {
                toast(`Pulled ${uiState.pullModelName} (${res.status})`);
                void refreshOllamaStatus(true);
              }
            } catch (e) {
              toast(e.message, { kind: "error" });
            } finally {
              stopLiveTaskTicker();
              uiState.loading = false;
              renderOllamaPanel();
            }
          },
        },
        uiState.loading
          ? [h("span", { class: "ollama-spinner" }), " Pulling Model..."]
          : "Hardware-Checked Pull (/api/pull)",
      ),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: () => void runOneClickAutoInstall(),
        },
        uiState.installing
          ? [h("span", { class: "ollama-spinner" }), " Auto-Installing..."]
          : "⚡ 1-Click Auto-Install Ollama & Starter Models",
      ),
    ]),
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        `Installed Hardware-Approved Models (${models.length}) — ${hw?.isAppleSiliconMac ? "Non-MLX Standard Models Hidden automatically (Rule A)" : "Filtered by 70% RAM Ceiling"}`,
      ),
    ]),
    h(
      "div",
      { class: "ollama-model-grid" },
      models.map((m) => {
        const mProfile =
          m.featureProfile || getClientModelFeatureProfile(m.name, models);
        return h(
          "div",
          { class: "ollama-model-card", "data-ollama-model-card": m.name },
          [
            h("div", { class: "ollama-row" }, [
              h("strong", {}, m.name),
              h(
                "span",
                { class: "ollama-pill" },
                `${m.parameterSize} • ${m.sizeGb} GB`,
              ),
            ]),
            h(
              "div",
              { class: "ollama-badge-row" },
              (m.badges || []).map(createBadgeEl),
            ),
            mProfile?.indicators?.length
              ? h(
                  "div",
                  { class: "ollama-badge-row" },
                  mProfile.indicators.map((ind) =>
                    h(
                      "span",
                      {
                        class: "ollama-pill",
                        title: ind.tip || ind.label,
                        "data-model-indicator": ind.id,
                      },
                      `${ind.icon ? `${ind.icon} ` : ""}${ind.label}`,
                    ),
                  ),
                )
              : null,
            mProfile?.useCases?.length
              ? h(
                  "div",
                  { style: "font-size: 11px; color: var(--fg-muted);" },
                  `Use for: ${mProfile.useCases.slice(0, 3).join(" • ")}`,
                )
              : null,
            h(
              "div",
              {},
              `Runner: ${m.runner} | Quant: ${m.quantization || "native"} | Ctx: ${m.contextLength}${m.voices?.length ? ` | Voices: ${m.voices.length}` : ""}`,
            ),
            h("div", { class: "ollama-row" }, [
              h(
                "button",
                {
                  type: "button",
                  class: `ollama-btn is-mini${uiState.selectedModel === m.name ? " is-primary" : ""}`,
                  onclick: () => {
                    uiState.selectedModel = m.name;
                    syncSelectedModelCapabilitiesState();
                    uiState.subTab = "assistant";
                    renderOllamaPanel();
                  },
                },
                uiState.selectedModel === m.name
                  ? "✓ Selected Model"
                  : "Select Model",
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn",
                  onclick: async () => {
                    const info = await call("ollama/show", {
                      model: m.name,
                      forceRefresh: true,
                    });
                    uiState.inspectedModelInfo = { name: m.name, info };
                    renderOllamaPanel();
                  },
                },
                "Inspect (/api/show)",
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn",
                  onclick: async () => {
                    await call("ollama/freeRam", { model: m.name });
                    toast(`Unloaded ${m.name} from RAM (keep_alive: 0)`);
                    void refreshOllamaStatus(true);
                  },
                },
                "Unload RAM",
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "ollama-btn is-danger",
                  title: `Permanently delete local model ${m.name}`,
                  onclick: async () => {
                    const ok = await confirmBox({
                      title: `Delete model "${m.name}"?`,
                      message: `This removes "${m.name}" from your local Ollama storage. You would need to re-download it to use it again.`,
                      confirmLabel: "Delete model",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await call("ollama/delete", { model: m.name });
                      toast(`Deleted ${m.name}`);
                      void refreshOllamaStatus(true);
                    } catch (e) {
                      toast(e.message, { kind: "error" });
                    }
                  },
                },
                "Delete",
              ),
            ]),
          ],
        );
      }),
    ),
    uiState.inspectedModelInfo
      ? renderStudioOutputConsole({
          title: `Model Inspector (/api/show: ${uiState.inspectedModelInfo.name})`,
          badge: "Manifest & Tensor Metadata",
          content: JSON.stringify(
            uiState.inspectedModelInfo.info?.details ||
              uiState.inspectedModelInfo.info,
            null,
            2,
          ),
          clearScope: "inspector",
          saveName: `model-inspect-${String(uiState.inspectedModelInfo.name || "model").replace(/[^a-z0-9_-]/gi, "-")}`,
        })
      : null,
    h("div", { class: "ollama-card-title" }, [
      h(
        "span",
        {},
        "Custom Modelfile Preset (/api/create, /api/copy, /api/push) & Cloud API Key (/api/usage, /api/balance)",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h("input", {
        class: "ollama-input",
        placeholder: "New custom model name (e.g. codecaine-helper)",
        value: uiState.customModelName,
        oninput: (e) => {
          uiState.customModelName = e.target.value;
        },
      }),
      h("input", {
        class: "ollama-input",
        placeholder:
          "Base model (e.g. lfm3-omni:latest, qwen3.5:latest, lfm3:latest)",
        value: uiState.customModelFrom,
        oninput: (e) => {
          uiState.customModelFrom = e.target.value;
        },
      }),
      h("input", {
        class: "ollama-input",
        placeholder: "System prompt...",
        value: uiState.customModelSystem,
        oninput: (e) => {
          uiState.customModelSystem = e.target.value;
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: async () => {
            try {
              await call("ollama/create", {
                model: uiState.customModelName,
                from: uiState.customModelFrom,
                system: uiState.customModelSystem,
              });
              toast(`Created custom model ${uiState.customModelName}`);
              void refreshOllamaStatus(true);
            } catch (e) {
              toast(e.message, { kind: "error" });
            }
          },
        },
        "Save Preset (/api/create)",
      ),
    ]),
    h("div", { class: "ollama-row" }, [
      h("input", {
        class: "ollama-input",
        type: "password",
        placeholder: "OLLAMA_API_KEY (for Web Search & :cloud models)",
        value: uiState.apiKeyInput,
        oninput: (e) => {
          uiState.apiKeyInput = e.target.value;
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "ollama-btn",
          onclick: async () => {
            await call("ollama/account", { apiKey: uiState.apiKeyInput });
            toast("Updated OLLAMA_API_KEY");
            void refreshOllamaStatus(true);
          },
        },
        "Save OLLAMA_API_KEY & Check Balance",
      ),
      cloud
        ? h(
            "span",
            { class: "ollama-pill is-cloud" },
            `Cloud Key: ${cloud.hasApiKey ? "Configured" : "Local Mode"} | Balance: ${JSON.stringify(cloud.balance)}`,
          )
        : null,
    ]),
    running.length > 0
      ? h(
          "div",
          { class: "ollama-output-box" },
          `Currently Sitting in RAM (/api/ps):\n${running.map((r) => `• ${r.name} — ${r.sizeGb} GB (${r.processor})`).join("\n")}`,
        )
      : null,
    catalog.length > 0
      ? h("div", { class: "ollama-card-title" }, [
          h("span", {}, "Hardware-Evaluated Model Catalog"),
        ])
      : null,
    h(
      "div",
      { class: "ollama-model-grid" },
      catalog.map((c) => {
        const cProfile =
          c.featureProfile || getClientModelFeatureProfile(c.name, models);
        return h(
          "div",
          { class: "ollama-model-card", "data-ollama-catalog-card": c.name },
          [
            h("div", { class: "ollama-row" }, [
              h("strong", {}, c.label),
              h(
                "span",
                {
                  class: `ollama-pill ${c.hardwareVerdict?.allowed ? "is-mlx" : "is-warn"}`,
                },
                c.hardwareVerdict?.allowed
                  ? `Fits RAM (~${c.estimatedRamGb} GB)`
                  : "Blocked by RAM Guard",
              ),
            ]),
            h(
              "div",
              { class: "ollama-badge-row" },
              (c.badges || []).map(createBadgeEl),
            ),
            cProfile?.indicators?.length
              ? h(
                  "div",
                  { class: "ollama-badge-row" },
                  cProfile.indicators.map((ind) =>
                    h(
                      "span",
                      {
                        class: "ollama-pill",
                        title: ind.tip || ind.label,
                        "data-model-indicator": ind.id,
                      },
                      `${ind.icon ? `${ind.icon} ` : ""}${ind.label}`,
                    ),
                  ),
                )
              : null,
            cProfile?.useCases?.length
              ? h(
                  "div",
                  { style: "font-size: 11px; color: var(--fg-muted);" },
                  `Use for: ${cProfile.useCases.slice(0, 3).join(" • ")}`,
                )
              : null,
            h("div", {}, c.description),
            c.hardwareVerdict?.allowed && !c.name.endsWith(":cloud")
              ? h("div", { class: "ollama-row" }, [
                  h(
                    "button",
                    {
                      type: "button",
                      class: `ollama-btn is-mini${uiState.selectedModel === c.name ? " is-primary" : ""}`,
                      onclick: () => {
                        uiState.selectedModel = c.name;
                        syncSelectedModelCapabilitiesState();
                        uiState.subTab = "assistant";
                        renderOllamaPanel();
                      },
                    },
                    uiState.selectedModel === c.name
                      ? "✓ Selected Model"
                      : "Select Model",
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ollama-btn is-mini",
                      onclick: async () => {
                        uiState.pullModelName = c.name;
                        uiState.loading = true;
                        startLiveTaskTicker(
                          `Pulling ${c.name}`,
                          `Downloading ${c.label} (${c.name}) via POST /api/pull...`,
                          8,
                          true,
                        );
                        renderOllamaPanel();
                        try {
                          const res = await call("ollama/pull", {
                            model: c.name,
                          });
                          if (res.ok) {
                            toast(`Pulled ${c.name}`);
                            void refreshOllamaStatus(true);
                          } else {
                            toast(res.status || `Failed to pull ${c.name}`, {
                              kind: "error",
                            });
                          }
                        } catch (e) {
                          toast(e.message, { kind: "error" });
                        } finally {
                          stopLiveTaskTicker();
                          uiState.loading = false;
                          renderOllamaPanel();
                        }
                      },
                    },
                    `⬇ Pull ${c.name}`,
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ollama-btn is-mini",
                      onclick: (e) =>
                        void copyOllamaOutput(
                          `ollama run ${c.name}`,
                          `ollama run ${c.name}`,
                          e.currentTarget,
                        ),
                    },
                    `📋 Copy CLI: ollama run ${c.name}`,
                  ),
                ])
              : null,
          ],
        );
      }),
    ),
  ]);
}

export function renderOllamaPanel() {
  if (!rootContainer) return;

  const prevRootScrollTop = rootContainer.scrollTop || 0;
  const prevSuiteEl = rootContainer.querySelector?.(".ollama-suite");
  const prevSuiteScrollTop = prevSuiteEl ? prevSuiteEl.scrollTop || 0 : 0;
  const savedBoxScrolls = new Map();
  if (rootContainer.querySelectorAll) {
    for (const consoleEl of rootContainer.querySelectorAll(
      "[data-ollama-output-console]",
    )) {
      const scope =
        consoleEl.getAttribute("data-ollama-output-console") || "default";
      const outBox = consoleEl.querySelector(
        ".bionic-md-viewer, .ollama-output-box",
      );
      const thinkBox = consoleEl.querySelector(".ollama-thinking-box");
      savedBoxScrolls.set(scope, {
        outTop: outBox ? outBox.scrollTop || 0 : 0,
        outLeft: outBox ? outBox.scrollLeft || 0 : 0,
        thinkTop: thinkBox ? thinkBox.scrollTop || 0 : 0,
      });
    }
  }

  clear(rootContainer);

  const rootDataset =
    typeof document !== "undefined" && document.documentElement?.dataset
      ? document.documentElement.dataset
      : {};
  const suiteClasses = [
    "ollama-suite",
    uiState.outputExpanded ? "is-output-expanded" : "",
    uiState.outputFullscreen ? "is-output-fullscreen" : "",
    uiState.compactControls ? "is-compact-controls" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const suite = h(
    "div",
    {
      class: suiteClasses,
      "data-theme-scheme": rootDataset.theme || "auto",
      "data-theme-palette": rootDataset.palette || "standard",
    },
    [
      renderHeroBanner(),
      renderLiveActivityBanner(),
      renderCrossPlatformSetupBanner(),
      renderModeTabs(),
      renderSelectedFilesStrip(),
      renderRefusalBanner(),
      renderPendingConfirmations(),
      uiState.subTab === "assistant"
        ? renderAssistantTab()
        : uiState.subTab === "decision"
          ? renderDecisionTab()
          : uiState.subTab === "speech"
            ? renderSpeechTab()
            : uiState.subTab === "meaning"
              ? renderMeaningAndWebTab()
              : renderModelsAndAccountTab(),
    ],
  );

  rootContainer.appendChild(suite);

  if (prevRootScrollTop > 0) rootContainer.scrollTop = prevRootScrollTop;
  if (prevSuiteScrollTop > 0) suite.scrollTop = prevSuiteScrollTop;
  if (savedBoxScrolls.size > 0 && rootContainer.querySelectorAll) {
    for (const consoleEl of rootContainer.querySelectorAll(
      "[data-ollama-output-console]",
    )) {
      const scope =
        consoleEl.getAttribute("data-ollama-output-console") || "default";
      const saved = savedBoxScrolls.get(scope);
      if (!saved) continue;
      const outBox = consoleEl.querySelector(
        ".bionic-md-viewer, .ollama-output-box",
      );
      const thinkBox = consoleEl.querySelector(".ollama-thinking-box");
      if (outBox) {
        if (saved.outTop > 0) outBox.scrollTop = saved.outTop;
        if (saved.outLeft > 0) outBox.scrollLeft = saved.outLeft;
      }
      if (thinkBox && saved.thinkTop > 0) {
        thinkBox.scrollTop = saved.thinkTop;
      }
    }
  }
}

export function mountOllamaTool(container) {
  rootContainer = container;
  if (typeof window !== "undefined" && window.location?.search) {
    const params = new URLSearchParams(window.location.search);
    const sub = params.get("subTab");
    if (sub) uiState.subTab = sub;
    const modelParam = params.get("model");
    if (modelParam) {
      uiState.selectedModel = modelParam;
      syncSelectedModelCapabilitiesState();
    }
    if (params.get("adv") === "1") uiState.showAdvancedSampling = true;
    if (params.get("expand") === "1") uiState.outputExpanded = true;
    if (params.get("fullscreen") === "1") {
      uiState.outputFullscreen = true;
      uiState.outputExpanded = true;
    }
    if (params.get("compact") === "1") uiState.compactControls = true;
    if (params.get("demo") === "1" && !uiState.answerOutput) {
      uiState.thinkingOutput =
        "1. Checking model capabilities and reasoning effort level.\n2. Generating syntax-highlighted TypeScript implementation and Markdown summary table.";
      uiState.answerOutput =
        '## Architecture & Performance Audit\n\n> [!TIP] Expanded Output Mode Active\n> All bulky headers, banners, and prompt cards above the console are collapsed so you can read long LLM responses and code blocks across the full viewport.\n\n```typescript\nexport async function streamWithStopSignal(prompt: string, signal: AbortSignal): Promise<string> {\n  const res = await fetch("/api/ollama/stream", { method: "POST", body: JSON.stringify({ prompt }), signal });\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return await res.text();\n}\n```\n\n| Feature | Control | Shortcut / Action |\n| :--- | :--- | :--- |\n| **Expand Output** | `⤢ Expand Output` / `⤡ Compact View` | Collapses top chrome & fills viewport |\n| **Fullscreen Reader** | `⛶ Fullscreen` / `✕ Exit Fullscreen` | Pins Output Console across entire window |\n| **Stop LLM Anytime** | `⏹ Stop Generation` | Aborts both Smart Auto-Router & Live Stream |';
    }
  }
  renderOllamaPanel();
  if (!uiState.statusData && !uiState.loading) {
    void refreshOllamaStatus(false);
  }
  const offSelection = on("selection", () => {
    if (rootContainer && !rootContainer.hidden) renderOllamaPanel();
  });
  const offTheme = on("theme-changed", (payload) => {
    if (!rootContainer) return;
    const suiteEl = rootContainer.querySelector?.(".ollama-suite");
    if (suiteEl) {
      const ds =
        typeof document !== "undefined" && document.documentElement?.dataset
          ? document.documentElement.dataset
          : {};
      const nextScheme = payload?.scheme || ds.theme || "auto";
      const nextPalette = payload?.palette || ds.palette || "standard";
      suiteEl.setAttribute("data-theme-scheme", nextScheme);
      suiteEl.setAttribute("data-theme-palette", nextPalette);
    }
  });
  const onEscapeFullscreen = (e) => {
    if (
      e.key === "Escape" &&
      rootContainer &&
      !rootContainer.hidden &&
      uiState.outputFullscreen
    ) {
      e.preventDefault();
      e.stopPropagation();
      uiState.outputFullscreen = false;
      renderOllamaPanel();
    }
  };
  if (
    typeof document !== "undefined" &&
    typeof document.addEventListener === "function"
  ) {
    document.addEventListener("keydown", onEscapeFullscreen);
  }
  return {
    show(opts) {
      if (opts?.subTab) uiState.subTab = opts.subTab;
      if (Array.isArray(opts?.paths) && opts.paths.length > 0) {
        uiState.contextPaths = opts.paths;
      }
      if (opts?.prompt) {
        uiState.promptText = opts.prompt;
        void runSmartAutoRouter(opts.prompt);
      } else {
        void refreshOllamaStatus(true);
      }
    },
    dispose() {
      offSelection?.();
      offTheme?.();
      if (
        typeof document !== "undefined" &&
        typeof document.removeEventListener === "function"
      ) {
        document.removeEventListener("keydown", onEscapeFullscreen);
      }
    },
  };
}

if (
  typeof window !== "undefined" &&
  typeof window.addEventListener === "function"
) {
  window.addEventListener("pagehide", () => {
    try {
      const token = getToken();
      if (!token) return;
      void fetch("/api/ollama/shutdown", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-fm-token": token,
        },
        body: "{}",
        keepalive: true,
      }).catch(() => {});
    } catch {}
  });
}

registerPowerTab({
  id: "ollama",
  label: "Ollama AI",
  icon: "🤖",
  tip: "Conversational Ollama AI assistant and full capability router for chat, deep thinking, vision, SystemOne decision scoring, Phonon speech, meaning search, web search, and Apple Silicon MLX model management.",
  group: "automate",
  mount: mountOllamaTool,
});
