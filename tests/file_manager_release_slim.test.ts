import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  CLI_CATALOG_MANIFEST_FILE,
  CLI_UTILS_MANIFEST_FILE,
  buildCliManifest,
  cliUtilsDir,
  ensureCliUtilsFolder,
  listCliUtils,
  resetCliUtilsCache,
} from "../src/features/filemanager/fmCliUtils";
import { createContext } from "../src/features/filemanager/fmCore";
import { EMBEDDED_APPS } from "../src/features/filemanager/fmServer";
import {
  ALLOWED_RESOURCE_DIRS,
  shouldCopyFileManagerResource,
  writeBundledCliManifest,
} from "../scripts/release/build_file_manager";
import { ROOT } from "../scripts/release/common";
import { buildWindowsManifestXml } from "../scripts/release/desktop";

const tempDirs: string[] = [];
const originalCodeCaineRoot = process.env.CODECAINE_ROOT;

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  if (originalCodeCaineRoot === undefined) delete process.env.CODECAINE_ROOT;
  else process.env.CODECAINE_ROOT = originalCodeCaineRoot;
  resetCliUtilsCache();
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("File Manager release slimming", () => {
  test("ensureCliUtilsFolder stamps .cli_utils_manifest.json and skips rewriting when stamp matches", () => {
    const root = makeTempDir("fm-manifest-skip-");
    const home = join(root, "home");
    const dataDir = join(root, "data");
    mkdirSync(home, { recursive: true });
    mkdirSync(dataDir, { recursive: true });

    const ctx = createContext({ home, dataDir });
    resetCliUtilsCache();
    const dir = ensureCliUtilsFolder(ctx);
    const stampPath = join(dir, CLI_UTILS_MANIFEST_FILE);
    expect(existsSync(stampPath)).toBe(true);

    const stamp = JSON.parse(readFileSync(stampPath, "utf8"));
    expect(typeof stamp.version).toBe("string");
    expect(stamp.execPath).toBe(process.execPath);
    expect(stamp.platform).toBe(ctx.platform);
    expect(stamp.count).toBeGreaterThanOrEqual(70);

    // Put a sentinel inside an existing wrapper and drop only in-memory cache.
    const calcWrapper = join(dir, "calc");
    const sentinel = "#!/bin/sh\n# SENTINEL_UNCHANGED\n";
    writeFileSync(calcWrapper, sentinel, "utf8");
    resetCliUtilsCache();

    ensureCliUtilsFolder(ctx);
    expect(readFileSync(calcWrapper, "utf8")).toBe(sentinel);

    // Stale manifest triggers a rewrite and refreshes the stamp.
    writeFileSync(
      stampPath,
      JSON.stringify({ ...stamp, version: "0.0.0-stale" }),
      "utf8",
    );
    resetCliUtilsCache();

    ensureCliUtilsFolder(ctx);
    expect(readFileSync(calcWrapper, "utf8")).not.toBe(sentinel);
    const updatedStamp = JSON.parse(readFileSync(stampPath, "utf8"));
    expect(updatedStamp.version).toBe(stamp.version);
  });

  test("discoverCatalog loads cli/cli-manifest.json so minified bundles retain metadata past byte 8192", () => {
    const pkgRoot = makeTempDir("fm-cli-manifest-");
    const srcCliDir = join(pkgRoot, "cli_apps");
    const distRoot = join(pkgRoot, "dist");
    const distCliDir = join(distRoot, "cli");
    const home = join(pkgRoot, "home");
    const dataDir = join(pkgRoot, "data");
    mkdirSync(srcCliDir, { recursive: true });
    mkdirSync(distCliDir, { recursive: true });
    mkdirSync(home, { recursive: true });
    mkdirSync(dataDir, { recursive: true });

    const padding = `// ${"x".repeat(9500)}\n`;
    writeFileSync(
      join(srcCliDir, "deep_tool_cli.ts"),
      `#!/usr/bin/env bun\nimport { SimpleCLI } from "../src/simplecli/index.ts";\nconst app = new SimpleCLI("deep_tool", "1.0.0").setDescription("Deep metadata tool");\n${padding}app.addFlagString("deep-opt", "d", "ok", "Flag defined past 8192 bytes");\n`,
      "utf8",
    );
    // Simulate a minified bundle where flags are absent from the first 8 KB.
    writeFileSync(
      join(distCliDir, "deep-tool-cli.js"),
      `/*${"m".repeat(9500)}*/console.log("ok");\n`,
      "utf8",
    );

    const manifestPath = writeBundledCliManifest(
      distCliDir,
      srcCliDir,
      "2.3.4",
    );
    expect(manifestPath).toBe(join(distCliDir, CLI_CATALOG_MANIFEST_FILE));
    const built = buildCliManifest(srcCliDir, "2.3.4");
    expect(built.version).toBe("2.3.4");
    expect(built.count).toBe(1);
    expect(built.tools[0]!.flags.some((f) => f.name === "deep-opt")).toBe(true);

    process.env.CODECAINE_ROOT = distRoot;
    resetCliUtilsCache();

    const ctx = createContext({ home, dataDir });
    const catalog = listCliUtils(ctx);
    expect(catalog.count).toBe(1);
    const tool = catalog.tools[0]!;
    expect(tool.id).toBe("deep_tool");
    expect(tool.description).toBe("Deep metadata tool");
    expect(tool.flags.some((f) => f.name === "deep-opt")).toBe(true);
    expect(tool.scriptPath).toBe(join(distCliDir, "deep-tool-cli.js"));

    const stamp = JSON.parse(
      readFileSync(join(cliUtilsDir(ctx), CLI_UTILS_MANIFEST_FILE), "utf8"),
    );
    expect(stamp.version).toBe("2.3.4");
    expect(stamp.count).toBe(1);
  });

  test("standalone File Manager resource filter keeps file_manager and all EMBEDDED_APPS dirs while excluding unreferenced entries", () => {
    const resourcesRoot = join(ROOT, "resources");
    expect(ALLOWED_RESOURCE_DIRS.has("file_manager")).toBe(true);
    for (const app of Object.values(EMBEDDED_APPS)) {
      expect(ALLOWED_RESOURCE_DIRS.has(app.dir)).toBe(true);
      expect(
        shouldCopyFileManagerResource(
          resourcesRoot,
          join(resourcesRoot, app.dir, "index.html"),
        ),
      ).toBe(true);
    }
    expect(
      shouldCopyFileManagerResource(
        resourcesRoot,
        join(resourcesRoot, "file_manager", "index.html"),
      ),
    ).toBe(true);
    expect(
      shouldCopyFileManagerResource(
        resourcesRoot,
        join(resourcesRoot, "all_controls_showcase.html"),
      ),
    ).toBe(false);
    expect(
      shouldCopyFileManagerResource(
        resourcesRoot,
        join(resourcesRoot, "world_time_zones", "index.html"),
      ),
    ).toBe(false);
    expect(
      shouldCopyFileManagerResource(
        resourcesRoot,
        join(resourcesRoot, "code_editor", "index.html"),
      ),
    ).toBe(false);
  });

  test("buildWindowsManifestXml declares longPathAware and PerMonitorV2 DPI awareness", () => {
    const xml = buildWindowsManifestXml({
      version: "1.6.17",
      description: 'Codecaine "File Manager" & Tools',
    });
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"');
    expect(xml).toContain(
      '<longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>',
    );
    expect(xml).toContain(
      '<dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>',
    );
    expect(xml).toContain('version="1.6.17.0"');
    expect(xml).toContain("Codecaine &quot;File Manager&quot; &amp; Tools");
  });

  test("cli_apps/*.ts do not pull simplegui.ts through the ../src/index.ts barrel", () => {
    const cliAppsDir = join(ROOT, "cli_apps");
    const files = readdirSync(cliAppsDir)
      .filter((f) => f.endsWith(".ts"))
      .sort();
    const barrelUsers: string[] = [];
    let slimUsers = 0;

    for (const file of files) {
      const text = readFileSync(join(cliAppsDir, file), "utf8");
      if (/from\s+["']\.\.\/src\/index(?:\.ts)?["']/.test(text)) {
        barrelUsers.push(file);
      }
      if (/from\s+["']\.\.\/src\/simplecli\/index\.ts["']/.test(text)) {
        slimUsers++;
      }
    }

    expect(barrelUsers).toEqual([]);
    expect(slimUsers).toBeGreaterThanOrEqual(69);
    const simplecliBarrel = readFileSync(
      join(ROOT, "src", "simplecli", "index.ts"),
      "utf8",
    );
    expect(simplecliBarrel).not.toContain("simplegui");
  });
});
