import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { countErrorsByFile } from "../scripts/typecheck_ratchet";

const ROOT = join(import.meta.dir, "..");
const TYPES_JS = join(ROOT, "resources", "file_manager", "ui", "types.js");
const TARGET_FILES = [
  "resources/file_manager/ui/themes.js",
  "resources/file_manager/ui/playerDeck.js",
  "resources/file_manager/ui/phonon.js",
  "resources/file_manager/ui/mediaplayer.js",
  "resources/file_manager/ui/themeEditor.js",
  "resources/file_manager/ui/dom.js",
] as const;

describe("File Manager UI checkJs types burndown", () => {
  test("types.js exists with clean JSDoc typedefs and zero runtime side effects", () => {
    expect(existsSync(TYPES_JS)).toBe(true);
    const src = readFileSync(TYPES_JS, "utf8");

    for (const typedefName of [
      "FmEntry",
      "FmPane",
      "FmThemePayload",
      "FmMediaTrack",
      "FmPlayerDeckState",
      "FmTypedTagMap",
    ]) {
      expect(src).toContain(`@typedef`);
      expect(src).toContain(typedefName);
    }

    // Pure type declarations only: no imports, only `export {};`
    expect(src).not.toMatch(/^\s*import\s+/m);
    expect(src.trim().endsWith("export {};")).toBe(true);
    const codeLines = src
      .split("\n")
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 0 &&
          !l.startsWith("//") &&
          !l.startsWith("/*") &&
          !l.startsWith("*"),
      );
    expect(codeLines).toEqual(["export {};"]);
  });

  test("top 6 UI hotspot files have strictly fewer than 100 checkJs errors total", () => {
    const tsc = join(ROOT, "node_modules", "typescript", "bin", "tsc");
    expect(existsSync(tsc)).toBe(true);

    const proc = Bun.spawnSync(
      [process.execPath, tsc, "--noEmit", "-p", "tsconfig.ui.json"],
      { cwd: ROOT, stdout: "pipe", stderr: "pipe" },
    );
    const output = proc.stdout.toString() + proc.stderr.toString();
    const counts = countErrorsByFile(output, ROOT);

    // Ensure tsc didn't crash silently without checking
    if (proc.exitCode !== 0) {
      expect(output).toMatch(/error TS\d+:/);
    }

    let total = 0;
    for (const file of TARGET_FILES) {
      total += counts[file] ?? 0;
    }
    expect(total).toBeLessThan(100);
    expect(total).toBe(0);
  });
});
