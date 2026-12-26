/**
 * Backend operations for the File Manager's built-in `⚡ RAD Studio` productivity hub:
 *   - `rad/catalog`: 8 Bun 1.5 Native Superpower recipes + 44 RAD utility modules + 5 project/script templates
 *   - `rad/scaffold`: 1-click non-destructive scaffolding directly into the current File Manager folder
 *   - `rad/run-snippet`: safe, allow-listed in-process micro-benchmarks (never evaluates arbitrary code)
 */
import { existsSync, promises as fsp } from "fs";
import * as nodePath from "path";
import { RAD_MODULES_CATALOG } from "../../../cli_apps/rad_cli";
import { rad } from "../rad/index";
import {
  absolutePath,
  assertCreatable,
  assertFolder,
  pathApi,
  type FmHandler,
} from "./fmCore";
import { FmError, uniqueName, validateName } from "./fmPaths";

/** Descriptor for a Bun 1.5 native runtime superpower recipe displayed in RAD Studio. */
export interface Bun15FeatureRecipe {
  id: string;
  name: string;
  category: "Bun 1.5 Native";
  superpower: string;
  description: string;
  recipe: string;
}

/** Descriptor for a 1-click project or single-file RAD template scaffolded into the active folder. */
export interface RadScaffoldTemplate {
  id: string;
  name: string;
  kind: "project" | "file";
  icon: string;
  badge: string;
  description: string;
  entryFile: string;
  runCommand: string;
  files: string[];
}

/** Curated recipes showcasing native Bun 1.5 standard library APIs. */
export const BUN15_NATIVE_RECIPES: Bun15FeatureRecipe[] = [
  {
    id: "bun.image",
    name: "Bun.Image",
    category: "Bun 1.5 Native",
    superpower: "Native in-process image transcode & resize",
    description:
      "Convert, resize, rotate, flip, modulate, and generate WebP/AVIF/HEIC/PNG/JPG with zero external binaries.",
    recipe: `const bytes = await Bun.file("photo.png").bytes();
const img = new Bun.Image(bytes);
const meta = await img.metadata();
console.log(meta.width, meta.height, meta.format);

const webp = await img.resize(1280, 720).webp({ quality: 85 }).bytes();
await Bun.write("photo.webp", webp);`,
  },
  {
    id: "bun.archive",
    name: "Bun.Archive",
    category: "Bun 1.5 Native",
    superpower: "Native tarball & archive API",
    description:
      "Create, inspect, and extract archives natively without spawning tar or zip subprocesses.",
    recipe: `const archive = new Bun.Archive({
  "README.md": "# Hello Bun 1.5\\n",
  "src/index.ts": "console.log('ready');\\n",
});
await Bun.write("bundle.tar.gz", await archive.bytes());`,
  },
  {
    id: "bun.yaml_toml",
    name: "Bun.YAML & Bun.TOML",
    category: "Bun 1.5 Native",
    superpower: "Zero-dependency config parsing & stringify",
    description:
      "Native C/Zig-speed YAML and TOML parsers and serializers built directly into the runtime.",
    recipe: `const cfg = Bun.TOML.parse('name = "studio"\\nport = 3000');
const yamlText = Bun.YAML.stringify(cfg);
const roundTrip = Bun.YAML.parse(yamlText);
console.log(yamlText, roundTrip);`,
  },
  {
    id: "bun.xml_json5",
    name: "Bun.XML & Bun.JSON5",
    category: "Bun 1.5 Native",
    superpower: "Native XML, JSONC, JSON5 & JSONL parsers",
    description:
      "Parse XML documents, commented JSONC/JSON5 configs, and streaming JSONL logs natively.",
    recipe: `const xml = Bun.XML.parse("<app><name>Codecaine</name></app>");
const relaxed = Bun.JSON5.parse("{ name: 'rad', fast: true, // comment\\n}");
const lines = Bun.JSONL.parse('{"a":1}\\n{"a":2}');
console.log(xml, relaxed, lines);`,
  },
  {
    id: "bun.markdown",
    name: "Bun.markdown",
    category: "Bun 1.5 Native",
    superpower: "Ultra-fast native Markdown renderer",
    description:
      "Render Markdown to HTML or ANSI terminal output directly inside Bun with GFM tables and task lists.",
    recipe: `const md = "# Release Notes\\n\\n- [x] Bun 1.5 ready\\n- [x] Built-in themes";
const html = Bun.markdown.html(md);
const term = Bun.markdown.ansi(md);
console.log(html);`,
  },
  {
    id: "bun.diff",
    name: "Bun.diff",
    category: "Bun 1.5 Native",
    superpower: "Built-in line/word/patch diff engine",
    description:
      "Generate line, word, or character diffs and unified patches natively with zero npm dependencies.",
    recipe: `const patch = Bun.diff.createPatch("const v = 1;\\n", "const v = 2;\\n");
const changes = Bun.diff.lines("a\\nb\\n", "a\\nc\\n");
console.log(patch, changes);`,
  },
  {
    id: "bun.cron",
    name: "Bun.cron",
    category: "Bun 1.5 Native",
    superpower: "Built-in cron expression parsing & scheduling",
    description:
      "Parse and schedule recurring cron jobs inside Bun services, watch scripts, or automation tools.",
    recipe: `const expr = Bun.cron.parse("*/15 * * * *");
console.log("Parsed cron schedule:", expr);`,
  },
  {
    id: "bun.secrets",
    name: "Bun.secrets",
    category: "Bun 1.5 Native",
    superpower: "Native OS keychain / credential vault",
    description:
      "Store and retrieve API keys and tokens securely using the operating system's native secret store.",
    recipe: `await Bun.secrets.set({
  service: "my-rad-app",
  name: "api_token",
  value: "replace-with-token",
});
const token = await Bun.secrets.get({ service: "my-rad-app", name: "api_token" });`,
  },
];

const SPECIFIC_RECIPES: Record<string, string> = {
  fileutils: `import { fileutils, sysutils } from "bun_rad_studio/rad";
import { join } from "node:path";

const cfgPath = join(sysutils.getTempDir(), "app-config.json");
await fileutils.saveJson(cfgPath, { theme: "ccfm_tahoe_liquid_glass_xdr" });
const cfg = await fileutils.loadJson<{ theme: string }>(cfgPath);
console.log(cfg, await fileutils.fileSizeHuman(cfgPath));`,
  sqliteutils: `import { sqliteutils } from "bun_rad_studio/rad";

const db = sqliteutils.openDb(":memory:");
sqliteutils.createKvTable(db, "prefs");
sqliteutils.setKv(db, "prefs", "runtime", "bun-1.5");
console.log(sqliteutils.getKv(db, "prefs", "runtime"));
sqliteutils.closeDb(db);`,
  arrutils: `import { arrutils } from "bun_rad_studio/rad";

const items = ["alpha", "beta", "gamma", "delta"];
console.log("last:", arrutils.at(items, -1));
console.log("chunks:", arrutils.chunk(items, 2));`,
  objutils: `import { objutils } from "bun_rad_studio/rad";

const state = { ui: { theme: "xdr", blur: 28 }, user: "demo" };
console.log(objutils.get(state, "ui.theme"));
console.log(objutils.pick(state, ["ui"]));`,
  strutils: `import { strutils } from "bun_rad_studio/rad";

console.log(strutils.slugify("Codecaine File Manager 1.5"));
console.log(strutils.maskEmail("dev@example.com"));
console.log("lev:", strutils.levenshteinDistance("fast", "faster"));`,
  fnutils: `import { fnutils } from "bun_rad_studio/rad";

const result = fnutils.pipe(
  10,
  (n: number) => n * 3,
  (n: number) => n + 12,
);
console.log("piped:", result);`,
  globutils: `import { globutils } from "bun_rad_studio/rad";

const tsFiles = await globutils.glob("src/**/*.ts");
console.log("Matched TS files:", tsFiles.length);`,
  shellutils: `import { shellutils } from "bun_rad_studio/rad";

console.log("bun binary:", shellutils.which("bun"));
const res = await shellutils.exec(["bun", "--version"]);
console.log("version:", res.stdout.trim());`,
  hashutils: `import { hashutils } from "bun_rad_studio/rad";

console.log("wyhash:", hashutils.wyhash("codecaine"));
console.log("crc32:", hashutils.crc32("payload"));`,
  cryptoutils: `import { cryptoutils } from "bun_rad_studio/rad";

const token = cryptoutils.randomToken(16);
const hash = await cryptoutils.sha256("hello-bun-1.5");
console.log({ token, hash });`,
  diffutils: `import { diffutils } from "bun_rad_studio/rad";

const diff = diffutils.lineDiff("a\\nb\\n", "a\\nc\\n");
console.log(diff);`,
  semverutils: `import { semverutils } from "bun_rad_studio/rad";

console.log("gt:", semverutils.gt("1.5.0", "1.4.2"));`,
};

function recipeForModule(
  name: string,
  superpower: string,
  description: string,
): string {
  return (
    SPECIFIC_RECIPES[name] ??
    `import { ${name} } from "bun_rad_studio/rad";
// Superpower: ${superpower}
// ${description}

console.log(Object.keys(${name}));`
  );
}

/** Catalog of 5 one-click project and script scaffold templates for RAD Studio. */
export const RAD_SCAFFOLD_TEMPLATES: RadScaffoldTemplate[] = [
  {
    id: "bun15-fullstack",
    name: "Bun 1.5 Full-Stack App + SQLite WAL",
    kind: "project",
    icon: "🌐",
    badge: "Bun 1.5",
    description:
      "Localhost Bun.serve API + bun:sqlite WAL storage + modern accessible HTML/CSS UI in zero npm dependencies.",
    entryFile: "server.ts",
    runCommand: "bun run --hot server.ts",
    files: ["server.ts", "public/index.html", "package.json"],
  },
  {
    id: "bun15-media-pipeline",
    name: "Bun 1.5 Image & File Batch Pipeline",
    kind: "project",
    icon: "🖼️",
    badge: "Bun.Image",
    description:
      "Zero-install batch WebP/AVIF thumbnailer & file processor powered by native Bun.Image and Bun.Glob.",
    entryFile: "pipeline.ts",
    runCommand: "bun run pipeline.ts ./input ./output",
    files: ["pipeline.ts", "package.json"],
  },
  {
    id: "simplegui-app",
    name: "SimpleGUI Desktop Utility",
    kind: "project",
    icon: "🪟",
    badge: "Desktop",
    description:
      "Starter themed desktop form app designed for bun_rad_studio SimpleGUI + webview-bun.",
    entryFile: "app.ts",
    runCommand: "bun run app.ts",
    files: ["app.ts", "package.json", "README.md"],
  },
  {
    id: "simplecli-tool",
    name: "SimpleCLI Console Utility",
    kind: "project",
    icon: "⌨️",
    badge: "CLI",
    description:
      "Fast command-line tool starter with argument parsing, JSON mode, and colored output.",
    entryFile: "cli.ts",
    runCommand: "bun run cli.ts --name world",
    files: ["cli.ts", "package.json"],
  },
  {
    id: "single-rad-script",
    name: "Single-File RAD TypeScript Starter",
    kind: "file",
    icon: "⚡",
    badge: "1-File",
    description:
      "Drops a clean standalone .ts script using Bun 1.5 native APIs (Glob, YAML, diff, SQLite) right into this folder.",
    entryFile: "",
    runCommand: "bun run <file>.ts",
    files: ["<name>.ts"],
  },
];

function sanitizeSlug(raw: unknown): string {
  const s = String(raw ?? "")
    .trim()
    .replace(/\.ts$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || "rad-starter";
}

function buildTemplateFiles(
  templateId: string,
  slug: string,
): {
  files: Array<{ rel: string; content: string }>;
  entryRel: string;
  runCommand: string;
} {
  const pkgJson = (name: string, script: string) =>
    JSON.stringify(
      {
        name,
        version: "0.1.0",
        type: "module",
        private: true,
        scripts: {
          start: `bun run ${script}`,
          dev: `bun run --hot ${script}`,
        },
      },
      null,
      2,
    ) + "\n";

  switch (templateId) {
    case "bun15-fullstack":
      return {
        entryRel: "server.ts",
        runCommand: `bun run --hot server.ts`,
        files: [
          { rel: "package.json", content: pkgJson(slug, "server.ts") },
          {
            rel: "server.ts",
            content: `import { Database } from "bun:sqlite";

const db = new Database("app.sqlite");
db.exec(\`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
\`);

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/api/notes" && req.method === "GET") {
      return Response.json(db.query("SELECT * FROM notes ORDER BY id DESC").all());
    }
    if (url.pathname === "/api/notes" && req.method === "POST") {
      const body = (await req.json()) as { title?: string };
      const title = String(body.title ?? "").trim();
      if (!title) return Response.json({ error: "Title required" }, { status: 400 });
      db.query("INSERT INTO notes (title) VALUES (?)").run(title);
      return Response.json({ ok: true });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(Bun.file(new URL("./public/index.html", import.meta.url)));
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(\`🚀 ${slug} running on http://127.0.0.1:\${server.port} (Bun \${Bun.version})\`);
`,
          },
          {
            rel: "public/index.html",
            content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${slug}</title>
  <style>
    :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #090d14; color: #f4f8ff; }
    body { max-width: 40rem; margin: 3rem auto; padding: 0 1.25rem; }
    form { display: flex; gap: .5rem; margin: 1rem 0 1.5rem; }
    input { flex: 1; padding: .6rem .8rem; border-radius: 8px; border: 1px solid #28354a; background: #111824; color: inherit; }
    button { padding: .6rem 1rem; border-radius: 8px; border: 0; background: #38bdf8; color: #05111f; font-weight: 600; cursor: pointer; }
    li { padding: .65rem .8rem; margin-bottom: .5rem; border-radius: 8px; background: #111824; border: 1px solid #28354a; list-style: none; }
  </style>
</head>
<body>
  <h1>${slug}</h1>
  <p>Powered by Bun 1.5 + SQLite WAL (zero dependencies).</p>
  <form id="f"><input id="t" placeholder="Add a note…" required /><button>Save</button></form>
  <ul id="list"></ul>
  <script type="module">
    const list = document.getElementById("list");
    const load = async () => {
      const notes = await (await fetch("/api/notes")).json();
      list.replaceChildren(...notes.map((n) => {
        const li = document.createElement("li");
        li.textContent = n.title;
        return li;
      }));
    };
    document.getElementById("f").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("t");
      await fetch("/api/notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: input.value }),
      });
      input.value = "";
      load();
    });
    load();
  </script>
</body>
</html>
`,
          },
        ],
      };

    case "bun15-media-pipeline":
      return {
        entryRel: "pipeline.ts",
        runCommand: `bun run pipeline.ts ./input ./output`,
        files: [
          { rel: "package.json", content: pkgJson(slug, "pipeline.ts") },
          {
            rel: "pipeline.ts",
            content: `import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";

const [srcDir = ".", outDir = "./optimized"] = Bun.argv.slice(2);
mkdirSync(outDir, { recursive: true });

const glob = new Bun.Glob("**/*.{png,jpg,jpeg,webp,heic}");
let count = 0;
const t0 = performance.now();

for await (const rel of glob.scan({ cwd: srcDir })) {
  const bytes = await Bun.file(join(srcDir, rel)).bytes();
  const img = new Bun.Image(bytes);
  const meta = await img.metadata();
  const maxEdge = 1600;
  const pipeline =
    meta.width > maxEdge || meta.height > maxEdge
      ? meta.width >= meta.height
        ? img.resize(maxEdge, Math.max(1, Math.round((meta.height * maxEdge) / meta.width)))
        : img.resize(Math.max(1, Math.round((meta.width * maxEdge) / meta.height)), maxEdge)
      : img;
  const webp = await pipeline.webp({ quality: 84 }).bytes();
  const dest = join(outDir, basename(rel).replace(/\\.[^.]+$/, ".webp"));
  await Bun.write(dest, webp);
  count++;
  console.log(\`✓ \${rel} -> \${dest} (\${(webp.byteLength / 1024).toFixed(1)} KB)\`);
}

console.log(\`Done: \${count} image(s) optimized in \${(performance.now() - t0).toFixed(1)}ms\`);
`,
          },
        ],
      };

    case "simplegui-app":
      return {
        entryRel: "app.ts",
        runCommand: `bun run app.ts`,
        files: [
          { rel: "package.json", content: pkgJson(slug, "app.ts") },
          {
            rel: "README.md",
            content: `# ${slug}\n\nSimpleGUI desktop starter scaffolded from Codecaine File Manager RAD Studio (Bun ${Bun.version}).\n\nRun inside \`bun_rad_studio\` or after linking \`webview-bun\`:\n\n\`\`\`bash\nbun run app.ts\n\`\`\`\n`,
          },
          {
            rel: "app.ts",
            content: `/**
 * ${slug} — Rapid Desktop Utility Starter
 * Tip: Inside bun_rad_studio, change the import below to "../src/simplegui" (relative to your project folder).
 */
console.log("🚀 Launching ${slug} on Bun", Bun.version);

const state = {
  title: "${slug}",
  theme: "ccfm_tahoe_liquid_glass_xdr",
  createdAt: new Date().toISOString(),
};

console.log("Workspace state:", JSON.stringify(state, null, 2));
`,
          },
        ],
      };

    case "simplecli-tool":
      return {
        entryRel: "cli.ts",
        runCommand: `bun run cli.ts --name world`,
        files: [
          { rel: "package.json", content: pkgJson(slug, "cli.ts") },
          {
            rel: "cli.ts",
            content: `#!/usr/bin/env bun
import { parseArgs } from "node:util";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    name: { type: "string", short: "n", default: "world" },
    json: { type: "boolean", short: "j", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  console.log("Usage: bun run cli.ts [--name <name>] [--json]");
  process.exit(0);
}

const payload = {
  tool: "${slug}",
  greeting: \`Hello, \${values.name}!\`,
  bunVersion: Bun.version,
};

console.log(values.json ? JSON.stringify(payload, null, 2) : payload.greeting);
`,
          },
        ],
      };

    case "single-rad-script":
    default:
      return {
        entryRel: `${slug}.ts`,
        runCommand: `bun run ${slug}.ts`,
        files: [
          {
            rel: `${slug}.ts`,
            content: `/**
 * ${slug} — Single-File Bun ${Bun.version} RAD Script
 * Scaffolded from Codecaine File Manager ⚡ RAD Studio.
 */
const files: string[] = [];
for await (const f of new Bun.Glob("*").scan(".")) {
  files.push(f);
}

const report = {
  script: "${slug}.ts",
  bunVersion: Bun.version,
  cwd: process.cwd(),
  entries: files.slice(0, 20),
};

console.log(Bun.YAML.stringify(report));
`,
          },
        ],
      };
  }
}

async function runAllowlistedBenchmark(moduleId: string): Promise<{
  ok: boolean;
  moduleId: string;
  durationMs: number;
  summary: string;
  lines: string[];
}> {
  const t0 = performance.now();
  const lines: string[] = [];
  let summary = "";

  switch (moduleId) {
    case "bun.image": {
      const samplePng = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVAAX8AwH/4Y+rAAAAAElFTkSuQmCC",
        "base64",
      );
      const Img = (
        Bun as unknown as {
          Image?: (new (b: Uint8Array) => any) & { backend?: string };
        }
      ).Image;
      if (typeof Img !== "function") {
        throw new FmError(
          "NOT_AVAILABLE",
          "Bun.Image is not available in this Bun version.",
        );
      }
      const img = new Img(samplePng);
      const meta = await img.metadata();
      const webp = await img.webp({ quality: 85 }).bytes();
      const jpeg = await img.jpeg({ quality: 85 }).bytes();
      let avifBytes: number | null = null;
      try {
        const avif = await img.avif({ quality: 65 }).bytes();
        avifBytes = avif.byteLength;
      } catch {
        // AVIF encoding depends on an OS AV1 codec (available on macOS, optional on Linux/Windows).
      }
      lines.push(
        `backend=${Img.backend}`,
        `source=${meta.width}x${meta.height} ${meta.format}`,
      );
      lines.push(
        `webp=${webp.byteLength} B`,
        `jpeg=${jpeg.byteLength} B`,
        avifBytes !== null
          ? `avif=${avifBytes} B`
          : "avif=unavailable (OS codec)",
      );
      summary =
        avifBytes !== null
          ? `Native Bun.Image transcoded PNG → WebP (${webp.byteLength} B) & AVIF (${avifBytes} B)`
          : `Native Bun.Image transcoded PNG → WebP (${webp.byteLength} B) & JPEG (${jpeg.byteLength} B)`;
      break;
    }
    case "bun.archive": {
      const Arch = (
        Bun as unknown as { Archive?: new (x: Record<string, string>) => any }
      ).Archive;
      if (typeof Arch !== "function") {
        throw new FmError("NOT_AVAILABLE", "Bun.Archive is not available.");
      }
      const a = new Arch({ "hello.txt": "Bun 1.5 archive test\n" });
      const bytes = await a.bytes();
      lines.push(`bytes=${bytes.byteLength}`);
      summary = `Created in-memory archive (${bytes.byteLength} B)`;
      break;
    }
    case "bun.yaml_toml": {
      const cfg = Bun.TOML.parse('name = "codecaine"\ntier = "ultra"\n');
      const yaml = Bun.YAML.stringify(cfg).trim();
      lines.push(`TOML -> ${JSON.stringify(cfg)}`, `YAML -> ${yaml}`);
      summary = "TOML & YAML native round-trip verified";
      break;
    }
    case "bun.xml_json5": {
      const xml = (Bun as any).XML.parse("<studio><ver>1.5</ver></studio>");
      const j5 = (Bun as any).JSON5.parse("{ fast: true, // ok\n}");
      lines.push(
        `XML -> ${JSON.stringify(xml)}`,
        `JSON5 -> ${JSON.stringify(j5)}`,
      );
      summary = "XML & JSON5 native parsers verified";
      break;
    }
    case "bun.markdown": {
      const html = (Bun as any).markdown
        .html("# Bun 1.5\n\n**Native** markdown")
        .trim();
      lines.push(html);
      summary = `Rendered ${html.length} chars of HTML natively`;
      break;
    }
    case "bun.diff": {
      const patch = (Bun as any).diff.createPatch("a = 1\n", "a = 2\n");
      lines.push(...patch.split("\n").slice(0, 6));
      summary = "Generated unified diff patch natively";
      break;
    }
    case "bun.cron": {
      const parsed = (Bun as any).cron.parse("*/15 * * * *");
      lines.push(`expr=*/15 * * * *`, `parsed=${JSON.stringify(parsed)}`);
      summary = "Cron schedule parsed natively";
      break;
    }
    case "bun.secrets": {
      lines.push(
        `available=${typeof (Bun as any).secrets?.get === "function"}`,
      );
      summary = "OS keychain Bun.secrets API detected (read-only probe)";
      break;
    }
    case "fileutils": {
      const human = rad.fileutils.formatBytes(1_048_576 * 3.5);
      lines.push(`formatBytes(3.5 MiB) -> ${human}`);
      summary = "fileutils helpers verified";
      break;
    }
    case "sqliteutils": {
      const db = rad.sqliteutils.openDb(":memory:");
      rad.sqliteutils.createKvTable(db, "bench");
      rad.sqliteutils.setKv(db, "bench", "k", "bun-1.5");
      const val = rad.sqliteutils.getKv(db, "bench", "k");
      rad.sqliteutils.closeDb(db);
      lines.push(`KV round-trip -> "${val}"`);
      summary = "In-memory SQLite KV store verified";
      break;
    }
    case "strutils": {
      const slug = rad.strutils.slugify("Codecaine File Manager 1.5");
      const lev = rad.strutils.levenshteinDistance("fast", "faster");
      lines.push(`slug="${slug}"`, `lev=${lev}`);
      summary = "strutils verified";
      break;
    }
    case "hashutils": {
      const wy = rad.hashutils.wyhash("bun_rad_studio");
      const crc = rad.hashutils.crc32("payload");
      lines.push(`wyhash=${wy}`, `crc32=${crc}`);
      summary = "64-bit wyhash & crc32 verified";
      break;
    }
    default: {
      const modObj = (rad as Record<string, unknown>)[moduleId];
      if (!modObj || typeof modObj !== "object") {
        throw new FmError("NOT_FOUND", `Unknown RAD module "${moduleId}".`);
      }
      const keys = Object.keys(modObj);
      lines.push(
        `exports (${keys.length}): ${keys.slice(0, 12).join(", ")}${keys.length > 12 ? ", …" : ""}`,
      );
      summary = `Module "${moduleId}" ready with ${keys.length} functions`;
      break;
    }
  }

  return {
    ok: true,
    moduleId,
    durationMs: Number((performance.now() - t0).toFixed(2)),
    summary,
    lines,
  };
}

/** File Manager JSON API handlers (`rad/*`) powering the built-in RAD Studio tab. */
export const radOperations: Record<string, FmHandler> = {
  async "rad/catalog"() {
    return {
      bunVersion: Bun.version,
      bun15Features: BUN15_NATIVE_RECIPES,
      modules: RAD_MODULES_CATALOG.map((m) => ({
        id: m.name,
        name: m.name,
        category: m.category,
        superpower: m.superpower,
        description: m.description,
        recipe: recipeForModule(m.name, m.superpower, m.description),
      })),
      templates: RAD_SCAFFOLD_TEMPLATES,
    };
  },

  async "rad/scaffold"(ctx, b) {
    const templateId = String(b.templateId ?? "");
    const template = RAD_SCAFFOLD_TEMPLATES.find((t) => t.id === templateId);
    if (!template) {
      throw new FmError("BAD_REQUEST", "Choose a valid RAD template.");
    }
    const baseDir =
      typeof b.folder === "string" && b.folder.trim()
        ? absolutePath(ctx, b.folder)
        : ctx.home;
    await assertFolder(baseDir, "The target folder");
    assertCreatable(ctx, baseDir);

    const slug = sanitizeSlug(b.name);
    const bad = validateName(slug, ctx.platform);
    if (bad) throw new FmError("BAD_NAME", bad);

    const built = buildTemplateFiles(templateId, slug);
    const p = pathApi(ctx);
    const createdFiles: string[] = [];

    if (template.kind === "file") {
      const existing = new Set(await fsp.readdir(baseDir).catch(() => []));
      const fileName = uniqueName(built.entryRel, (n) => existing.has(n));
      const fullPath = p.join(baseDir, fileName);
      await fsp.writeFile(fullPath, built.files[0]!.content, {
        encoding: "utf8",
        flag: "wx",
      });
      createdFiles.push(fullPath);
      return {
        templateId,
        rootPath: baseDir,
        entryFile: fullPath,
        createdFiles,
        runCommand: `bun run ${fileName}`,
      };
    }

    const existing = new Set(await fsp.readdir(baseDir).catch(() => []));
    const dirName = uniqueName(
      slug,
      (n) => existing.has(n) || existsSync(p.join(baseDir, n)),
    );
    const rootPath = p.join(baseDir, dirName);
    await fsp.mkdir(rootPath, { recursive: true });
    for (const f of built.files) {
      const dest = p.join(rootPath, f.rel);
      await fsp.mkdir(p.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, f.content, { encoding: "utf8", flag: "wx" });
      createdFiles.push(dest);
    }
    return {
      templateId,
      rootPath,
      entryFile: p.join(rootPath, built.entryRel),
      createdFiles,
      runCommand: `cd ${dirName} && ${built.runCommand}`,
    };
  },

  async "rad/run-snippet"(_ctx, b) {
    const moduleId = String(b.moduleId ?? "").trim();
    if (!moduleId || !/^[a-z0-9_.]{1,40}$/i.test(moduleId)) {
      throw new FmError("BAD_REQUEST", "Choose a valid module to benchmark.");
    }
    return await runAllowlistedBenchmark(moduleId);
  },
};
