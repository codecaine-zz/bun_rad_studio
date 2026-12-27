/**
 * Bionic Agent Skills (`@skill`), project registry helpers, JSON Schema presets,
 * cloud model catalog, and synthesis prompt/report templates split out from `fmBionic.ts`.
 */
import { homedir } from "os";
import { assertCreatable, type FmContext } from "./fmCore";
import { FmError } from "./fmPaths";
import {
  ensureDirectoryPure,
  joinPath,
  listDirectoryEntriesPure,
  readTextFileSyncPure,
  resolveSandboxPath,
} from "./fmOllama";

// ---------------------------------------------------------------------------------------------------------------
// 1. Skill & Project Types
// ---------------------------------------------------------------------------------------------------------------

/** Metadata and invocation settings for a Bionic Agent Skill discovered on disk. */
export interface BionicSkillSpec {
  id: string;
  name: string;
  displayName: string;
  description: string;
  scope:
    "bionic-builtin" | "lmstudio-global" | "project-local" | "external-harness";
  folderPath: string;
  skillMdPath: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
  triggerToken: string;
}

/** Summary of a registered Bionic project and its workspace directory. */
export interface BionicProjectSpec {
  id: string;
  name: string;
  projectType: string;
  projectDir: string;
  workspaceDir: string;
  exists: boolean;
  fileCount: number;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. LM Studio / Bionic Home Directory & Default Cloud Model Catalog
// ---------------------------------------------------------------------------------------------------------------

/** Resolves the LM Studio / Bionic home directory (`~/.lmstudio` or `LMSTUDIO_HOME`). */
export function getLmStudioHomeDir(ctx?: FmContext): string {
  if (process.env.LMSTUDIO_HOME) return process.env.LMSTUDIO_HOME;
  const home =
    ctx?.home || process.env.HOME || process.env.USERPROFILE || homedir();
  return joinPath([home, ".lmstudio"], ctx?.platform || process.platform);
}

/** Default catalog of cloud-hosted models available through Bionic when cloud routing is enabled. */
export const DEFAULT_BIONIC_CLOUD_MODELS: Array<{
  modelIdentifier: string;
  label: string;
  maxContextLength: number;
  vision: boolean;
}> = [
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4.1-Flash",
    label: "DeepSeek V4.1 Flash",
    maxContextLength: 1_000_000,
    vision: true,
  },
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4-Flash-0731",
    label: "DeepSeek V4 Flash",
    maxContextLength: 500_000,
    vision: false,
  },
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4-Pro",
    label: "DeepSeek V4 Pro",
    maxContextLength: 262_144,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.2",
    label: "GLM-5.2",
    maxContextLength: 256_000,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.3",
    label: "GLM-5.3",
    maxContextLength: 500_000,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.3-Flash",
    label: "GLM-5.3-Flash",
    maxContextLength: 1_000_000,
    vision: true,
  },
  {
    modelIdentifier: "moonshotai/Kimi-K3",
    label: "Kimi K3",
    maxContextLength: 250_000,
    vision: true,
  },
  {
    modelIdentifier: "meta-models/muse-spark-open",
    label: "Muse Spark Open",
    maxContextLength: 1_048_576,
    vision: true,
  },
  {
    modelIdentifier: "reflection/Beam-1.0",
    label: "Reflection Beam",
    maxContextLength: 200_000,
    vision: false,
  },
];

// ---------------------------------------------------------------------------------------------------------------
// 3. Default Prompt Templates & Synthesis Modes
// ---------------------------------------------------------------------------------------------------------------

/** Default system prompt injected for LM Studio Bionic chat turns when no custom prompt is specified. */
export const DEFAULT_BIONIC_SYSTEM_PROMPT =
  "You are LM Studio Bionic running inside Codecaine File Manager on Apple Silicon Metal.\nBe concise, accurate, and directly helpful with files, code, architecture, and workspace tasks.";

/** Prompt templates used by multi-document synthesis modes. */
export const BIONIC_SYNTHESIS_PROMPTS: Record<
  "compare" | "summarize" | "study-guide" | "action-items",
  string
> = {
  compare:
    "Compare and synthesize the following files/documents into a structured Markdown report with an overview table, key similarities, key differences, and a per-document summary.",
  summarize:
    "Create a comprehensive executive summary in Markdown across all of the following files/documents, highlighting core themes and takeaways.",
  "study-guide":
    "Build a structured Markdown study guide across the following documents/books with key concepts, definitions, chapter/section highlights, and review questions.",
  "action-items":
    "Extract and organize all actionable items, next steps, risks, and decisions across the following files into a clean Markdown checklist.",
};

// ---------------------------------------------------------------------------------------------------------------
// 8. Bionic Agent Skills & Workspace Projects Hub
// ---------------------------------------------------------------------------------------------------------------

/** Parses YAML frontmatter from a `SKILL.md` file to extract skill name, display name, description, and invocation flags. */
export function parseSkillFrontmatter(
  markdown: string,
  fallbackName: string,
): {
  name: string;
  displayName: string;
  description: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
} {
  let name = fallbackName;
  let displayName = fallbackName;
  let description = "Bionic Agent Skill";
  let userInvocable = true;
  let disableModelInvocation = false;

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown.trim());
  if (fmMatch) {
    const lines = fmMatch[1]!.split(/\r?\n/);
    for (const line of lines) {
      const m = /^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/.exec(line.trim());
      if (!m) continue;
      const key = m[1]!.toLowerCase();
      const val = m[2]!.trim().replace(/^["']|["']$/g, "");
      if (key === "name") name = val;
      else if (key === "display-name" || key === "display_name")
        displayName = val;
      else if (key === "description") description = val;
      else if (key === "user-invocable") userInvocable = val !== "false";
      else if (key === "disable-model-invocation")
        disableModelInvocation = val === "true";
    }
  }
  return {
    name,
    displayName,
    description,
    userInvocable,
    disableModelInvocation,
  };
}

/** Discovers and lists built-in, global, project-local, and external-harness Bionic agent skills. */
export function listBionicSkills(
  ctx: FmContext,
  dirPath?: string,
): {
  skills: BionicSkillSpec[];
  counts: {
    builtin: number;
    global: number;
    project: number;
    harness: number;
  };
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx.platform;
  const skills: BionicSkillSpec[] = [];

  const scanSkillsDir = (
    rootDir: string,
    scope: BionicSkillSpec["scope"],
    maxItems = 40,
  ) => {
    const entries = listDirectoryEntriesPure(rootDir, platform);
    let count = 0;
    for (const entry of entries) {
      if (!entry.isDir || entry.name.startsWith(".")) continue;
      if (count >= maxItems) break;
      const skillMdPath = joinPath([entry.path, "SKILL.md"], platform);
      const raw = readTextFileSyncPure(skillMdPath);
      if (!raw) continue;
      const meta = parseSkillFrontmatter(raw, entry.name);
      skills.push({
        id: `${scope}:${meta.name}`,
        name: meta.name,
        displayName: meta.displayName,
        description: meta.description,
        scope,
        folderPath: entry.path,
        skillMdPath,
        userInvocable: meta.userInvocable,
        disableModelInvocation: meta.disableModelInvocation,
        triggerToken: `@${meta.name}`,
      });
      count++;
    }
  };

  // 1. Bionic Built-in Skills (~/.lmstudio/apps/bionic/.internal/skills)
  scanSkillsDir(
    joinPath([lmHome, "apps", "bionic", ".internal", "skills"], platform),
    "bionic-builtin",
  );

  // 2. LM Studio Global Skills (~/.lmstudio/skills & ~/.lmstudio/apps/bionic/hub/skills)
  scanSkillsDir(joinPath([lmHome, "skills"], platform), "lmstudio-global");
  scanSkillsDir(
    joinPath([lmHome, "apps", "bionic", "hub", "skills"], platform),
    "lmstudio-global",
  );

  // 3. Active Project Skills (<activeFolder>/.agents/skills)
  if (dirPath) {
    try {
      const folderAbs = resolveSandboxPath(ctx, dirPath);
      scanSkillsDir(
        joinPath([folderAbs, ".agents", "skills"], platform),
        "project-local",
      );
    } catch {}
  }

  // 4. External Harness Skills configured in Bionic settings.json (e.g. ~/.gemini/config/skills)
  const settingsPath = joinPath(
    [lmHome, "apps", "bionic", ".internal", "settings.json"],
    platform,
  );
  const rawSettings = readTextFileSyncPure(settingsPath);
  if (rawSettings) {
    try {
      const parsed = JSON.parse(rawSettings);
      const harnessDirs = parsed?.skills?.enabledOtherHarnessDirectories;
      if (Array.isArray(harnessDirs)) {
        for (const hDir of harnessDirs) {
          if (typeof hDir === "string" && hDir.trim()) {
            scanSkillsDir(hDir.trim(), "external-harness", 12);
          }
        }
      }
    } catch {}
  }

  return {
    skills,
    counts: {
      builtin: skills.filter((s) => s.scope === "bionic-builtin").length,
      global: skills.filter((s) => s.scope === "lmstudio-global").length,
      project: skills.filter((s) => s.scope === "project-local").length,
      harness: skills.filter((s) => s.scope === "external-harness").length,
    },
  };
}

/** Reads the full markdown content and companion file list for a specific Bionic agent skill. */
export async function readBionicSkillDetail(
  ctx: FmContext,
  payload: { nameOrPath: string; dirPath?: string },
): Promise<{
  skill: BionicSkillSpec;
  content: string;
  companionFiles: string[];
}> {
  const query = String(payload.nameOrPath || "")
    .trim()
    .replace(/^@/, "");
  if (!query)
    throw new FmError(
      "INVALID_INPUT",
      "Specify a Bionic skill name to inspect.",
    );

  const { skills } = listBionicSkills(ctx, payload.dirPath);
  const found = skills.find(
    (s) =>
      s.name === query ||
      s.id === query ||
      s.skillMdPath === query ||
      s.folderPath === query,
  );
  if (!found) {
    throw new FmError(
      "SKILL_NOT_FOUND",
      `Bionic skill "${query}" was not found.`,
    );
  }

  const content = readTextFileSyncPure(found.skillMdPath);
  const entries = listDirectoryEntriesPure(found.folderPath, ctx.platform);
  const companionFiles = entries.map((e) => (e.isDir ? `${e.name}/` : e.name));

  return {
    skill: found,
    content,
    companionFiles,
  };
}

/** Creates a new project-local or global Bionic agent skill directory and `SKILL.md` file. */
export async function createBionicSkill(
  ctx: FmContext,
  payload: {
    name: string;
    displayName?: string;
    description: string;
    instructions: string;
    scope?: "project-local" | "lmstudio-global";
    dirPath?: string;
  },
): Promise<{ ok: boolean; skill: BionicSkillSpec; skillMdPath: string }> {
  const rawName = String(payload.name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!rawName || rawName.length > 63) {
    throw new FmError(
      "INVALID_SKILL_NAME",
      "Bionic skill names must be kebab-case strings (1–63 characters, lowercase letters, numbers, and single hyphens).",
    );
  }

  const displayName = String(payload.displayName || rawName).trim();
  const description = String(
    payload.description || `Reusable Bionic skill for ${displayName}`,
  ).trim();
  const instructions = String(
    payload.instructions || "Follow these steps when this skill is triggered.",
  ).trim();
  const scope =
    payload.scope === "lmstudio-global" ? "lmstudio-global" : "project-local";

  let skillFolder = "";
  if (scope === "lmstudio-global" && !ctx.sandboxRoot) {
    const lmHome = getLmStudioHomeDir(ctx);
    skillFolder = joinPath([lmHome, "skills", rawName], ctx.platform);
  } else {
    const baseFolder = resolveSandboxPath(ctx, payload.dirPath || ".");
    skillFolder = joinPath(
      [baseFolder, ".agents", "skills", rawName],
      ctx.platform,
    );
  }

  const skillMdPath = joinPath([skillFolder, "SKILL.md"], ctx.platform);
  if (scope === "project-local") {
    await assertCreatable(ctx, skillMdPath);
  }
  ensureDirectoryPure(skillFolder, ctx.platform);

  const markdown = [
    "---",
    `name: ${rawName}`,
    `display-name: ${displayName}`,
    `description: ${description}`,
    "---",
    "",
    `# ${displayName}`,
    "",
    instructions,
    "",
  ].join("\n");

  await Bun.write(skillMdPath, markdown);

  const skill: BionicSkillSpec = {
    id: `${scope}:${rawName}`,
    name: rawName,
    displayName,
    description,
    scope,
    folderPath: skillFolder,
    skillMdPath,
    userInvocable: true,
    disableModelInvocation: false,
    triggerToken: `@${rawName}`,
  };

  return { ok: true, skill, skillMdPath };
}

/** Reads the Bionic projects registry and returns metadata and file counts for each project. */
export function listBionicProjects(ctx: FmContext): {
  projects: BionicProjectSpec[];
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx.platform;
  const registryPath = joinPath(
    [lmHome, "apps", "bionic", ".internal", "projects-registry.json"],
    platform,
  );
  const raw = readTextFileSyncPure(registryPath);
  const projects: BionicProjectSpec[] = [];

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const entries = parsed?.json?.projects;
      if (Array.isArray(entries)) {
        for (const pair of entries) {
          if (!Array.isArray(pair) || pair.length < 2) continue;
          const id = String(pair[0] || "");
          const info = pair[1] || {};
          const projectDir = String(info.path || "");
          const workspaceDir = String(
            info.projectWorkingDirectoryPath ||
              joinPath([projectDir, "workspace"], platform),
          );
          let name =
            id === "default-project-identifier"
              ? "Bionic Default Workspace"
              : id.slice(0, 8);
          let projectType = "regular";
          const projJsonRaw = readTextFileSyncPure(
            joinPath([projectDir, "project.json"], platform),
          );
          if (projJsonRaw) {
            try {
              const pj = JSON.parse(projJsonRaw);
              if (pj.name) name = String(pj.name);
              if (pj.projectType) projectType = String(pj.projectType);
            } catch {}
          }
          const wsEntries = listDirectoryEntriesPure(workspaceDir, platform);
          projects.push({
            id,
            name,
            projectType,
            projectDir,
            workspaceDir,
            exists: wsEntries.length > 0 || Boolean(projJsonRaw),
            fileCount: wsEntries.length,
          });
        }
      }
    } catch {}
  }

  return { projects };
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Structured Output JSON Schema Presets
// ---------------------------------------------------------------------------------------------------------------

/** Built-in JSON Schema presets for structured output generation in Bionic chat. */
export const BIONIC_SCHEMA_PRESETS: Record<
  string,
  { name: string; schema: Record<string, any> }
> = {
  batch_rename_plan: {
    name: "batch_rename_plan",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        renames: {
          type: "array",
          items: {
            type: "object",
            properties: {
              originalName: { type: "string" },
              newName: { type: "string" },
              reason: { type: "string" },
            },
            required: ["originalName", "newName", "reason"],
          },
        },
      },
      required: ["summary", "renames"],
    },
  },
  folder_organization_plan: {
    name: "folder_organization_plan",
    schema: {
      type: "object",
      properties: {
        strategy: { type: "string" },
        folders: {
          type: "array",
          items: {
            type: "object",
            properties: {
              folderName: { type: "string" },
              files: { type: "array", items: { type: "string" } },
              purpose: { type: "string" },
            },
            required: ["folderName", "files", "purpose"],
          },
        },
      },
      required: ["strategy", "folders"],
    },
  },
  table_extraction: {
    name: "table_extraction",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        columns: { type: "array", items: { type: "string" } },
        rows: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
      },
      required: ["title", "columns", "rows"],
    },
  },
  code_review_report: {
    name: "code_review_report",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        overallRisk: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        findings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              file: { type: "string" },
              line: { type: "number" },
              severity: {
                type: "string",
                enum: ["info", "warning", "error", "critical"],
              },
              issue: { type: "string" },
              fixSuggestion: { type: "string" },
            },
            required: ["file", "severity", "issue", "fixSuggestion"],
          },
        },
      },
      required: ["summary", "overallRisk", "findings"],
    },
  },
  security_audit_report: {
    name: "security_audit_report",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        status: {
          type: "string",
          enum: ["safe", "attention_needed", "vulnerable"],
        },
        vulnerabilities: {
          type: "array",
          items: {
            type: "object",
            properties: {
              category: { type: "string" },
              severity: {
                type: "string",
                enum: ["low", "medium", "high", "critical"],
              },
              description: { type: "string" },
              remediation: { type: "string" },
            },
            required: ["category", "severity", "description", "remediation"],
          },
        },
      },
      required: ["summary", "status", "vulnerabilities"],
    },
  },
};

// ---------------------------------------------------------------------------------------------------------------
// 5. Multi-Document Synthesis Text Analysis & Report Templates
// ---------------------------------------------------------------------------------------------------------------

export const SYNTHESIS_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "have",
  "are",
  "was",
  "were",
  "will",
  "would",
  "could",
  "should",
  "into",
  "about",
  "there",
  "their",
  "they",
  "them",
  "then",
  "than",
  "when",
  "where",
  "which",
  "while",
  "what",
  "your",
  "more",
  "some",
  "such",
  "only",
  "other",
  "also",
  "been",
  "being",
  "each",
  "over",
  "under",
  "after",
  "before",
  "between",
  "through",
  "during",
  "file",
  "package",
  "chapter",
]);

export function extractTopKeywordsFromText(text: string, limit = 8): string[] {
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(/[a-z][a-z0-9_-]{3,24}/g) || [];
  for (const w of words) {
    if (SYNTHESIS_STOP_WORDS.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

export function extractHeadingsFromSnippet(text: string, limit = 6): string[] {
  const headings: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const mdMatch = /^#{1,4}\s+(.+)$/.exec(line);
    const secMatch = /^===\s*(.+?)\s*===$/.exec(line);
    const candidate = mdMatch?.[1] || secMatch?.[1] || "";
    if (candidate && candidate.length <= 90 && !headings.includes(candidate)) {
      headings.push(candidate);
      if (headings.length >= limit) break;
    }
  }
  return headings;
}

/** Extracted metadata, statistics, headings, keywords, and excerpt for a document included in multi-document synthesis. */
export interface BionicSynthesizeDocItem {
  name: string;
  path: string;
  ext: string;
  wordCount: number;
  lineCount: number;
  charCount: number;
  headings: string[];
  keywords: string[];
  excerpt: string;
}

export function buildDeterministicSynthesisReport(
  docs: BionicSynthesizeDocItem[],
  mode: "compare" | "summarize" | "study-guide" | "action-items",
): string {
  const modeTitle =
    mode === "compare"
      ? "Multi-Document Comparison & Synthesis"
      : mode === "study-guide"
        ? "Multi-Document Study Guide & Key Concepts"
        : mode === "action-items"
          ? "Consolidated Action Items & Takeaways"
          : "Multi-File Executive Summary";

  const totalWords = docs.reduce((acc, d) => acc + d.wordCount, 0);
  const totalLines = docs.reduce((acc, d) => acc + d.lineCount, 0);

  // Compute shared keywords across 2+ documents
  const kwFreq = new Map<string, number>();
  for (const d of docs) {
    for (const kw of new Set(d.keywords)) {
      kwFreq.set(kw, (kwFreq.get(kw) || 0) + 1);
    }
  }
  const sharedThemes = [...kwFreq.entries()]
    .filter(([, count]) => count >= Math.min(2, docs.length))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([kw, count]) => `\`${kw}\` (${count}/${docs.length} files)`);

  const lines: string[] = [
    `# 🧬 ${modeTitle}`,
    "",
    `Synthesized **${docs.length} ${docs.length === 1 ? "document" : "documents"}** totaling **${totalWords.toLocaleString("en-US")} words** (${totalLines.toLocaleString("en-US")} lines).`,
    "",
    "## 📊 Document Comparison Matrix",
    "",
    "| Document | Format | Words | Lines | Primary Keywords |",
    "| --- | --- | ---: | ---: | --- |",
    ...docs.map(
      (d) =>
        `| **${d.name.replace(/\|/g, "\\|")}** | \`.${d.ext || "txt"}\` | ${d.wordCount.toLocaleString("en-US")} | ${d.lineCount.toLocaleString("en-US")} | ${
          d.keywords
            .slice(0, 5)
            .map((k) => `\`${k}\``)
            .join(", ") || "—"
        } |`,
    ),
    "",
    "## 🔗 Shared Themes & Cross-File Overlap",
    "",
    sharedThemes.length
      ? `- **Cross-Document Vocabulary:** ${sharedThemes.join(", ")}`
      : "- **Distinct Topics:** Each selected file focuses on distinct terminology with minimal direct keyword overlap.",
    "",
    "## 📑 Per-Document Breakdown",
    "",
  ];

  for (let i = 0; i < docs.length; i++) {
    const d = docs[i]!;
    lines.push(`### ${i + 1}. ${d.name} (\`${d.path}\`)`);
    lines.push(
      `- **Metrics:** ${d.wordCount.toLocaleString("en-US")} words · ${d.lineCount.toLocaleString("en-US")} lines · ${d.charCount.toLocaleString("en-US")} chars`,
    );
    if (d.headings.length) {
      lines.push(
        `- **Sections / Headings:** ${d.headings.map((h) => `*${h}*`).join(" · ")}`,
      );
    }
    if (d.keywords.length) {
      lines.push(
        `- **Key Terms:** ${d.keywords.map((k) => `\`${k}\``).join(", ")}`,
      );
    }
    const cleanExcerpt = d.excerpt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("==="))
      .slice(0, 4)
      .join(" ")
      .slice(0, 360);
    if (cleanExcerpt) {
      lines.push(`> ${cleanExcerpt}${cleanExcerpt.length >= 360 ? "…" : ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
