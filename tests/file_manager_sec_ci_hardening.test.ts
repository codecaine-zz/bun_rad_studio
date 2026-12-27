import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifyDownloadedArchiveIntegrity } from "../src/features/filemanager/fmNativeFs";
import type { ResolveChromeOptions } from "./file_manager_crossos_qa.test";

// Load resolveChromeBinary via a distinct query URL so Bun's test runner does not
// cache-poison tests/file_manager_crossos_qa.test.ts when both files run in one invocation.
const { resolveChromeBinary } = (await import(
  new URL("./file_manager_crossos_qa.test.ts?helper=1", import.meta.url).href
)) as {
  resolveChromeBinary: (opts?: ResolveChromeOptions) => string | null;
};

const ROOT = resolve(import.meta.dir, "..");

function sha256Hex(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

describe("verifyDownloadedArchiveIntegrity fail-closed SHA-256 enforcement", () => {
  test("fails closed on missing SHA-256 for installer/executable extensions even when magic bytes pass", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fm-sec-sha-"));
    try {
      const peBytes = Buffer.concat([
        Buffer.from("MZ"),
        Buffer.alloc(64, 0x90),
      ]);
      const pePath = join(dir, "installer.exe");
      writeFileSync(pePath, peBytes);
      const peHash = sha256Hex(peBytes);

      for (const assetName of [
        "setup.exe",
        "Setup.EXE",
        "install.msi",
        "app.pkg",
        "app.dmg",
        "app.deb",
        "app.rpm",
        "app.AppImage",
        "install.sh",
      ]) {
        await expect(
          verifyDownloadedArchiveIntegrity({
            downloadUrl: `https://example.invalid/${assetName}`,
            assetName,
            actualSha256: peHash,
            bytesWritten: peBytes.length,
            magicCheckPath: assetName.toLowerCase().endsWith(".exe")
              ? pePath
              : undefined,
            expectedMagic: assetName.toLowerCase().endsWith(".exe")
              ? "pe"
              : undefined,
            checkRemoteManifest: false,
          }),
        ).rejects.toMatchObject({ code: "INTEGRITY_FAILED" });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("honors explicit requireSha256: true on non-installers and requireSha256: false on installers", async () => {
    const payload = Buffer.from("MZ" + "x".repeat(40));
    const hash = sha256Hex(payload);

    await expect(
      verifyDownloadedArchiveIntegrity({
        downloadUrl: "https://example.invalid/archive.bin",
        assetName: "archive.bin",
        actualSha256: hash,
        bytesWritten: payload.length,
        requireSha256: true,
        checkRemoteManifest: false,
      }),
    ).rejects.toMatchObject({ code: "INTEGRITY_FAILED" });

    for (const assetName of ["setup.exe", "install.sh", "pkg.deb"]) {
      await expect(
        verifyDownloadedArchiveIntegrity({
          downloadUrl: `https://example.invalid/${assetName}`,
          assetName,
          actualSha256: hash,
          bytesWritten: payload.length,
          requireSha256: false,
          checkRemoteManifest: false,
        }),
      ).resolves.toBeUndefined();
    }
  });

  test("accepts installer when matching expectedSha256 or remote manifest is present, and rejects mismatch", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fm-sec-sha-ok-"));
    const peBytes = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(64, 0x41)]);
    const pePath = join(dir, "app.exe");
    writeFileSync(pePath, peBytes);
    const peHash = sha256Hex(peBytes);
    const origFetch = globalThis.fetch;

    try {
      await expect(
        verifyDownloadedArchiveIntegrity({
          downloadUrl: "https://example.invalid/app.exe",
          assetName: "app.exe",
          actualSha256: peHash,
          expectedSha256: peHash.toUpperCase(),
          bytesWritten: peBytes.length,
          magicCheckPath: pePath,
          expectedMagic: "pe",
          checkRemoteManifest: false,
        }),
      ).resolves.toBeUndefined();

      await expect(
        verifyDownloadedArchiveIntegrity({
          downloadUrl: "https://example.invalid/app.exe",
          assetName: "app.exe",
          actualSha256: peHash,
          expectedSha256: "0".repeat(64),
          bytesWritten: peBytes.length,
          checkRemoteManifest: false,
        }),
      ).rejects.toMatchObject({ code: "INTEGRITY_FAILED" });

      globalThis.fetch = (async () =>
        new Response(`${peHash}  app.exe\n`, {
          status: 200,
          headers: { "content-type": "text/plain" },
        })) as unknown as typeof fetch;

      await expect(
        verifyDownloadedArchiveIntegrity({
          downloadUrl: "https://example.invalid/releases/app.exe",
          assetName: "app.exe",
          actualSha256: peHash,
          bytesWritten: peBytes.length,
          checkRemoteManifest: true,
        }),
      ).resolves.toBeUndefined();

      await expect(
        verifyDownloadedArchiveIntegrity({
          downloadUrl: "https://example.invalid/releases/app.exe",
          assetName: "app.exe",
          actualSha256: "f".repeat(64),
          bytesWritten: peBytes.length,
          checkRemoteManifest: true,
        }),
      ).rejects.toMatchObject({ code: "INTEGRITY_FAILED" });
    } finally {
      globalThis.fetch = origFetch;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("resolveChromeBinary cross-OS resolution", () => {
  test("honors CHROME_BIN override when present and returns null if override path is missing", () => {
    expect(
      resolveChromeBinary({
        platform: "linux",
        env: { CHROME_BIN: "/custom/chrome" },
        exists: (p) => p === "/custom/chrome",
        which: () => "/usr/bin/google-chrome",
      }),
    ).toBe("/custom/chrome");

    expect(
      resolveChromeBinary({
        platform: "linux",
        env: { CHROME_BIN: "/missing/chrome" },
        exists: (p) => p === "/usr/bin/google-chrome",
        which: () => "/usr/bin/google-chrome",
      }),
    ).toBeNull();
  });

  test("resolves macOS Chrome/Chromium paths", () => {
    expect(
      resolveChromeBinary({
        platform: "darwin",
        env: {},
        exists: (p) =>
          p === "/Applications/Chromium.app/Contents/MacOS/Chromium",
        which: () => null,
      }),
    ).toBe("/Applications/Chromium.app/Contents/MacOS/Chromium");

    expect(
      resolveChromeBinary({
        platform: "darwin",
        env: {},
        exists: () => false,
        which: () => null,
      }),
    ).toBeNull();
  });

  test("resolves Linux browsers via PATH first and falls back to /usr/bin/*", () => {
    expect(
      resolveChromeBinary({
        platform: "linux",
        env: {},
        exists: () => false,
        which: (cmd) =>
          cmd === "chromium-browser" ? "/snap/bin/chromium-browser" : null,
      }),
    ).toBe("/snap/bin/chromium-browser");

    expect(
      resolveChromeBinary({
        platform: "linux",
        env: {},
        exists: (p) => p === "/usr/bin/google-chrome-stable",
        which: () => null,
      }),
    ).toBe("/usr/bin/google-chrome-stable");
  });

  test("resolves Windows Chrome and Edge under Program Files, Program Files (x86), and LOCALAPPDATA", () => {
    expect(
      resolveChromeBinary({
        platform: "win32",
        env: {
          ProgramFiles: "C:\\Program Files\\",
          "ProgramFiles(x86)": "C:\\Program Files (x86)",
          LOCALAPPDATA: "C:\\Users\\Demo\\AppData\\Local",
        },
        exists: (p) =>
          p ===
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        which: () => null,
      }),
    ).toBe("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe");

    expect(
      resolveChromeBinary({
        platform: "win32",
        env: {
          ProgramFiles: "D:\\Apps",
          LOCALAPPDATA: "C:\\Users\\Demo\\AppData\\Local",
        },
        exists: (p) =>
          p ===
          "C:\\Users\\Demo\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
        which: () => null,
      }),
    ).toBe(
      "C:\\Users\\Demo\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
    );
  });
});

describe("tsconfig.ui.json, UI baseline, package.json pins, and CI gating", () => {
  test("tsconfig.ui.json enables checkJs on resources/file_manager/ui/**/*.js with noEmit", () => {
    const path = join(ROOT, "tsconfig.ui.json");
    expect(existsSync(path)).toBe(true);
    const cfg = JSON.parse(readFileSync(path, "utf8"));
    expect(cfg.compilerOptions.allowJs).toBe(true);
    expect(cfg.compilerOptions.checkJs).toBe(true);
    expect(cfg.compilerOptions.noEmit).toBe(true);
    expect(cfg.compilerOptions.skipLibCheck).toBe(true);
    expect(cfg.include).toContain("resources/file_manager/ui/**/*.js");
  });

  test("scripts/typecheck_ui_baseline.json is structurally valid and sums match total", () => {
    const path = join(ROOT, "scripts", "typecheck_ui_baseline.json");
    expect(existsSync(path)).toBe(true);
    const baseline = JSON.parse(readFileSync(path, "utf8"));
    expect(typeof baseline.total).toBe("number");
    expect(baseline.files && typeof baseline.files === "object").toBe(true);

    let sum = 0;
    for (const [file, count] of Object.entries(baseline.files)) {
      expect(file.startsWith("resources/file_manager/ui/")).toBe(true);
      expect(file.endsWith(".js")).toBe(true);
      expect(typeof count).toBe("number");
      expect(Number.isInteger(count)).toBe(true);
      expect(count as number).toBeGreaterThan(0);
      sum += count as number;
    }
    expect(baseline.total).toBe(sum);
  });

  test("package.json pins @types/bun and wires typecheck:ui", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect(pkg.devDependencies["@types/bun"]).not.toBe("latest");
    expect(pkg.devDependencies["@types/bun"]).toMatch(/^\^?\d+\.\d+\.\d+/);
    expect(pkg.scripts["typecheck:ui"]).toContain("tsconfig.ui.json");
    expect(pkg.scripts["typecheck:ui"]).toContain(
      "scripts/typecheck_ui_baseline.json",
    );
  });

  test("ci.yml gates typecheck:ui and adds a required file-manager-crossos job without continue-on-error", () => {
    const ci = readFileSync(
      join(ROOT, ".github", "workflows", "ci.yml"),
      "utf8",
    );
    expect(ci).toContain("bun run typecheck:ui");
    expect(ci).toContain("other-platforms:");

    const start = ci.indexOf("\n  file-manager-crossos:");
    expect(start).toBeGreaterThan(-1);
    const after = ci.slice(start + 1);
    const nextJob = after.indexOf("\n  other-platforms:");
    expect(nextJob).toBeGreaterThan(-1);
    const block = after.slice(0, nextJob);
    expect(block).toContain("ubuntu-latest");
    expect(block).toContain("windows-latest");
    expect(block).not.toContain("continue-on-error: true");
  });
});
