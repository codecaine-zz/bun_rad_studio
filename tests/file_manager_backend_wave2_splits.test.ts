import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import * as path from "path";
import * as fmBionic from "../src/features/filemanager/fmBionic";
import * as fmBionicSkills from "../src/features/filemanager/fmBionicSkills";
import * as fmConvDocs from "../src/features/filemanager/fmConvDocs";
import * as fmConvMediaMore from "../src/features/filemanager/fmConvMediaMore";
import { createContext } from "../src/features/filemanager/fmCore";
import {
  listPlacesAsync,
  readNoBrowseAsync,
} from "../src/features/filemanager/fmList";
import * as fmOllama from "../src/features/filemanager/fmOllama";
import * as fmOllamaHardware from "../src/features/filemanager/fmOllamaHardware";
import * as fmPhonon from "../src/features/filemanager/fmPhonon";
import * as fmPhononExport from "../src/features/filemanager/fmPhononExport";
import * as fmPreview from "../src/features/filemanager/fmPreview";
import * as fmPreviewArchivesDocs from "../src/features/filemanager/fmPreviewArchivesDocs";
import { killProcessTreeAsync } from "../src/features/filemanager/fmServePhp";

function readSource(rel: string): string {
  return require("fs").readFileSync(
    path.resolve(import.meta.dir, "..", rel),
    "utf8",
  );
}

function lineCount(rel: string): number {
  return readSource(rel).split("\n").length;
}

describe("Track 4: Zero Bun.spawnSync on target request paths", () => {
  test("zero Bun.spawnSync remains in fmOllamaHardware, fmOllama, fmConvDocs, and fmConvMediaMore", () => {
    for (const file of [
      "src/features/filemanager/fmOllamaHardware.ts",
      "src/features/filemanager/fmOllama.ts",
      "src/features/filemanager/fmConvDocs.ts",
      "src/features/filemanager/fmConvMediaMore.ts",
    ]) {
      const src = readSource(file);
      expect(src, `${file} must not contain Bun.spawnSync`).not.toContain(
        "Bun.spawnSync",
      );
    }
  });

  test("extracted submodules exceed requested line-count thresholds", () => {
    expect(
      lineCount("src/features/filemanager/fmPhononExport.ts"),
    ).toBeGreaterThanOrEqual(1500);
    expect(
      lineCount("src/features/filemanager/fmOllamaHardware.ts"),
    ).toBeGreaterThanOrEqual(600);
    expect(
      lineCount("src/features/filemanager/fmBionicSkills.ts"),
    ).toBeGreaterThanOrEqual(700);
    expect(
      lineCount("src/features/filemanager/fmPreviewArchivesDocs.ts"),
    ).toBeGreaterThanOrEqual(800);
  });
});

describe("Track 4: Async subprocess replacements", () => {
  test("detectHardwareSpecsAsync probes hardware non-blockingly and TTL-caches repeat calls", async () => {
    fmOllamaHardware.clearHardwareSpecsCache();
    const first = await fmOllamaHardware.detectHardwareSpecsAsync();
    expect(first.totalRamBytes).toBeGreaterThan(0);
    expect(first.cpuCores).toBeGreaterThan(0);
    expect(first.safeMemoryBudgetBytes).toBe(
      Math.floor(first.totalRamBytes * 0.7),
    );

    const t0 = performance.now();
    const second = await fmOllamaHardware.detectHardwareSpecsAsync();
    const elapsedMs = performance.now() - t0;
    expect(second.totalRamBytes).toBe(first.totalRamBytes);
    expect(second.cpuModel).toBe(first.cpuModel);
    expect(elapsedMs).toBeLessThan(50);

    // Sync fallback matches cached async probe
    const syncSpecs = fmOllama.inspectOllamaHardware();
    expect(syncSpecs.totalRamBytes).toBe(first.totalRamBytes);
    expect(syncSpecs.safeMemoryBudgetBytes).toBe(first.safeMemoryBudgetBytes);
  });

  test("readNoBrowseAsync and listPlacesAsync run non-blockingly and cache /sbin/mount", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fm-wave2-places-"));
    try {
      const first = await readNoBrowseAsync();
      expect(first).toBeInstanceOf(Set);
      const t0 = performance.now();
      const second = await readNoBrowseAsync();
      const elapsedMs = performance.now() - t0;
      expect(second).toBe(first);
      expect(elapsedMs).toBeLessThan(50);

      const ctx = createContext({
        home: dir,
        platform: (process.platform === "win32" || process.platform === "linux"
          ? process.platform
          : "darwin") as "darwin" | "linux" | "win32",
      });
      const res = await listPlacesAsync(ctx);
      expect(Array.isArray(res.places)).toBe(true);
      expect(Array.isArray(res.drives)).toBe(true);
      expect(res.home).toBe(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("ghostscriptProfileAsync caches probe results for sync ghostscriptProfile", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fm-wave2-gs-"));
    try {
      const share = path.join(dir, "gs-share");
      mkdirSync(path.join(share, "lib"), { recursive: true });
      mkdirSync(path.join(share, "iccprofiles"), { recursive: true });
      const iccPath = path.join(share, "iccprofiles", "default_rgb.icc");
      writeFileSync(iccPath, "icc");

      const isWin = process.platform === "win32";
      const fakeGs = path.join(dir, isWin ? "fake-gs.cmd" : "fake-gs");
      if (isWin) {
        writeFileSync(
          fakeGs,
          `@echo off\r\necho Search path:\r\necho    ${path.join(share, "lib")} :\r\n`,
        );
      } else {
        writeFileSync(
          fakeGs,
          `#!/bin/sh\necho "Search path:"\necho "   ${share}/lib :"\n`,
        );
        chmodSync(fakeGs, 0o755);
      }

      const expected = path.join(
        share,
        "lib",
        "..",
        "iccprofiles",
        "default_rgb.icc",
      );
      expect(await fmConvDocs.ghostscriptProfileAsync(fakeGs)).toBe(expected);
      // Cache hit via synchronous ghostscriptProfile
      expect(fmConvDocs.ghostscriptProfile(fakeGs)).toBe(expected);
      // Re-run async returns cached result even if script changes
      writeFileSync(fakeGs, "#!/bin/sh\necho nothing\n");
      chmodSync(fakeGs, 0o755);
      expect(await fmConvDocs.ghostscriptProfileAsync(fakeGs)).toBe(expected);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("probeSecondsAsync populates the cache consumed by sync probeSeconds", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fm-wave2-ffprobe-"));
    try {
      const isWin = process.platform === "win32";
      const fakeProbe = path.join(
        dir,
        isWin ? "fake-ffprobe.cmd" : "fake-ffprobe",
      );
      if (isWin) {
        writeFileSync(fakeProbe, "@echo off\r\necho 12.75\r\n");
      } else {
        writeFileSync(fakeProbe, "#!/bin/sh\necho 12.75\n");
        chmodSync(fakeProbe, 0o755);
      }

      const fakeMedia = path.join(dir, "clip.mp4");
      writeFileSync(fakeMedia, "data");

      const probed = await fmConvMediaMore.probeSecondsAsync(
        fakeProbe,
        fakeMedia,
      );
      expect(probed).toBeCloseTo(12.75, 2);

      const syncVal = fmConvMediaMore.probeSeconds(
        {
          exe: fakeProbe,
          inputs: [fakeMedia],
          originals: [fakeMedia],
          output: path.join(dir, "out.mp4"),
          opts: {},
          title: "clip",
          platform: isWin ? "win32" : "darwin",
          caps: [],
          program: () => fakeProbe,
          tmpFile: (n) => path.join(dir, n),
          tmpDir: (n) => path.join(dir, n),
          tmpCopy: (_s, n) => path.join(dir, n),
        },
        fakeMedia,
      );
      expect(syncVal).toBeCloseTo(12.75, 2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("killProcessTreeAsync ignores invalid PIDs and terminates a live subprocess", async () => {
    await expect(killProcessTreeAsync(0, "SIGKILL")).resolves.toBeUndefined();
    await expect(killProcessTreeAsync(-5, "SIGTERM")).resolves.toBeUndefined();

    const proc = Bun.spawn(["sleep", "30"], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    });
    await killProcessTreeAsync(proc.pid, "SIGKILL");
    const code = await Promise.race([
      proc.exited,
      Bun.sleep(3000).then(() => "timeout"),
    ]);
    expect(code).not.toBe("timeout");
  });
});

describe("Track 4: Parent module re-exports preserve identity & behavior", () => {
  test("fmOllama re-exports fmOllamaHardware symbols", () => {
    expect(fmOllama.detectHardwareSpecsAsync).toBe(
      fmOllamaHardware.detectHardwareSpecsAsync,
    );
    expect(fmOllama.inspectOllamaHardware).toBe(
      fmOllamaHardware.inspectOllamaHardware,
    );
    expect(fmOllama.detectNativeHostArch).toBe(
      fmOllamaHardware.detectNativeHostArch,
    );
    expect(fmOllama.evaluateModelHardwareGuard).toBe(
      fmOllamaHardware.evaluateModelHardwareGuard,
    );
    expect(fmOllama.CURATED_MODEL_CATALOG).toBe(
      fmOllamaHardware.CURATED_MODEL_CATALOG,
    );
    expect(fmOllama.DEFAULT_GENERAL_CHAT_MODEL).toBe(
      fmOllamaHardware.DEFAULT_GENERAL_CHAT_MODEL,
    );
    expect(fmOllama.isMlxOptimizedModel).toBe(
      fmOllamaHardware.isMlxOptimizedModel,
    );
    expect(fmOllama.estimateModelMemoryAndParams).toBe(
      fmOllamaHardware.estimateModelMemoryAndParams,
    );
  });

  test("fmPhonon re-exports fmPhononExport symbols and helpers work", () => {
    expect(fmPhonon.splitTextForPhonon).toBe(fmPhononExport.splitTextForPhonon);
    expect(fmPhonon.cleanTextForSpeech).toBe(fmPhononExport.cleanTextForSpeech);
    expect(fmPhonon.computeWordTimingsForText).toBe(
      fmPhononExport.computeWordTimingsForText,
    );
    expect(fmPhonon.computeReadAlongTimeline).toBe(
      fmPhononExport.computeReadAlongTimeline,
    );
    expect(fmPhonon.formatSrtSubtitles).toBe(fmPhononExport.formatSrtSubtitles);
    expect(fmPhonon.formatVttSubtitles).toBe(fmPhononExport.formatVttSubtitles);
    expect(fmPhonon.formatAssKaraokeSubtitles).toBe(
      fmPhononExport.formatAssKaraokeSubtitles,
    );
    expect(fmPhonon.buildReadAlongSlideSvg).toBe(
      fmPhononExport.buildReadAlongSlideSvg,
    );
    expect(fmPhonon.buildReadAlongVisualSlides).toBe(
      fmPhononExport.buildReadAlongVisualSlides,
    );
    expect(fmPhonon.renderBurnedInReadAlongVideoParallel).toBe(
      fmPhononExport.renderBurnedInReadAlongVideoParallel,
    );
    expect(fmPhonon.extractPlainTextFromFile).toBe(
      fmPhononExport.extractPlainTextFromFile,
    );

    const chunks = fmPhonon.splitTextForPhonon(
      "Hello world. This is a clean split check.",
    );
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0]!.text).toContain("Hello world.");
  });

  test("fmBionic re-exports fmBionicSkills symbols and helpers work", () => {
    expect(fmBionic.parseSkillFrontmatter).toBe(
      fmBionicSkills.parseSkillFrontmatter,
    );
    expect(fmBionic.listBionicSkills).toBe(fmBionicSkills.listBionicSkills);
    expect(fmBionic.readBionicSkillDetail).toBe(
      fmBionicSkills.readBionicSkillDetail,
    );
    expect(fmBionic.createBionicSkill).toBe(fmBionicSkills.createBionicSkill);
    expect(fmBionic.listBionicProjects).toBe(fmBionicSkills.listBionicProjects);
    expect(fmBionic.getLmStudioHomeDir).toBe(fmBionicSkills.getLmStudioHomeDir);
    expect(fmBionic.DEFAULT_BIONIC_CLOUD_MODELS).toBe(
      fmBionicSkills.DEFAULT_BIONIC_CLOUD_MODELS,
    );
    expect(fmBionic.BIONIC_SCHEMA_PRESETS).toBe(
      fmBionicSkills.BIONIC_SCHEMA_PRESETS,
    );
    expect(fmBionic.BIONIC_SYNTHESIS_PROMPTS).toBe(
      fmBionicSkills.BIONIC_SYNTHESIS_PROMPTS,
    );

    const meta = fmBionic.parseSkillFrontmatter(
      "---\nname: test-skill\ndisplay-name: Test Skill\ndescription: Checks parsing\n---\nBody",
      "fallback",
    );
    expect(meta.name).toBe("test-skill");
    expect(meta.displayName).toBe("Test Skill");
    expect(meta.description).toBe("Checks parsing");
  });

  test("fmPreview re-exports fmPreviewArchivesDocs symbols and helpers work", () => {
    expect(fmPreview.parseRtfDocument).toBe(
      fmPreviewArchivesDocs.parseRtfDocument,
    );
    expect(fmPreview.cleanEpubAndPandocClutter).toBe(
      fmPreviewArchivesDocs.cleanEpubAndPandocClutter,
    );
    expect(fmPreview.filterEpubBackMatterAndDuplicates).toBe(
      fmPreviewArchivesDocs.filterEpubBackMatterAndDuplicates,
    );
    expect(fmPreview.stripBackMatterPromoAndDuplicateChapters).toBe(
      fmPreviewArchivesDocs.stripBackMatterPromoAndDuplicateChapters,
    );
    expect(fmPreview.inspectPackageDirectoryRich).toBe(
      fmPreviewArchivesDocs.inspectPackageDirectoryRich,
    );
    expect(fmPreview.extractFullEpubRich).toBe(
      fmPreviewArchivesDocs.extractFullEpubRich,
    );
    expect(fmPreview.inspectKindleMobiRich).toBe(
      fmPreviewArchivesDocs.inspectKindleMobiRich,
    );
    expect(fmPreview.decompressPalmDocLz77).toBe(
      fmPreviewArchivesDocs.decompressPalmDocLz77,
    );
    expect(fmPreview.isNonProseKindlePreview).toBe(
      fmPreviewArchivesDocs.isNonProseKindlePreview,
    );

    const rtf = fmPreview.parseRtfDocument("{\\rtf1\\ansi Hello RTF world!}");
    expect(rtf.plainText).toContain("Hello RTF world!");
  });
});
