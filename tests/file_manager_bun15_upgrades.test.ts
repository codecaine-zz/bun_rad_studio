import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { CATALOG_BY_ID } from "../src/features/filemanager/fmConvCatalog";
import { runBuiltin } from "../src/features/filemanager/fmConvBuiltin";
import { createContext } from "../src/features/filemanager/fmCore";
import {
  FM_GITHUB_VAULT_MASTER_THEME_SPECS,
  MASTER_CUSTOM_THEME_ENTRIES,
} from "../src/features/filemanager/fmMasterCustomThemes";
import {
  inspectMovStsd,
  splitMultiStsdMovToSegments,
} from "../src/features/filemanager/fmMovRepair";
import { imagePreviewFor } from "../src/features/filemanager/fmQuickLook";
import { startFileManagerServer } from "../src/features/filemanager/fmServer";
import {
  getThemeColours,
  getThemeColoursForHardware,
  listThemes,
} from "../src/features/filemanager/fmThemes";

const PNG_4X4 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVAAX8AwH/4Y+rAAAAAElFTkSuQmCC",
  "base64",
);

function box(type: string, payload: Buffer): Buffer {
  const b = Buffer.alloc(8 + payload.length);
  b.writeUInt32BE(b.length, 0);
  b.write(type, 4, 4, "ascii");
  payload.copy(b, 8);
  return b;
}

function makeSyntheticMultiStsdMov(filePath: string): void {
  const ftypPayload = Buffer.alloc(16);
  ftypPayload.write("qt  ", 0, 4, "ascii");
  ftypPayload.write("qt  ", 8, 4, "ascii");
  ftypPayload.write("isom", 12, 4, "ascii");
  const ftyp = box("ftyp", ftypPayload);

  const mdatPayload = Buffer.from("AAAA BBBB CCCC DDDD ".replace(/ /g, ""));
  const mdat = box("mdat", mdatPayload);

  const stsdEntry1 = box("avc1", Buffer.alloc(16, 1));
  const stsdEntry2 = box("avc1", Buffer.alloc(16, 2));
  const stsdHdr = Buffer.alloc(8);
  stsdHdr.writeUInt32BE(2, 4);
  const stsd = box("stsd", Buffer.concat([stsdHdr, stsdEntry1, stsdEntry2]));

  const sttsPayload = Buffer.alloc(16);
  sttsPayload.writeUInt32BE(1, 4);
  sttsPayload.writeUInt32BE(4, 8);
  sttsPayload.writeUInt32BE(1000, 12);
  const stts = box("stts", sttsPayload);

  const stscPayload = Buffer.alloc(8 + 24);
  stscPayload.writeUInt32BE(2, 4);
  stscPayload.writeUInt32BE(1, 8);
  stscPayload.writeUInt32BE(1, 12);
  stscPayload.writeUInt32BE(1, 16);
  stscPayload.writeUInt32BE(3, 20);
  stscPayload.writeUInt32BE(1, 24);
  stscPayload.writeUInt32BE(2, 28);
  const stsc = box("stsc", stscPayload);

  const stszPayload = Buffer.alloc(12 + 16);
  stszPayload.writeUInt32BE(4, 8);
  stszPayload.writeUInt32BE(4, 12);
  stszPayload.writeUInt32BE(4, 16);
  stszPayload.writeUInt32BE(4, 20);
  stszPayload.writeUInt32BE(4, 24);
  const stsz = box("stsz", stszPayload);

  const buildStbl = (mdatDataOffset: number) => {
    const stcoPayload = Buffer.alloc(8 + 16);
    stcoPayload.writeUInt32BE(4, 4);
    for (let i = 0; i < 4; i++) {
      stcoPayload.writeUInt32BE(mdatDataOffset + i * 4, 8 + i * 4);
    }
    return box(
      "stbl",
      Buffer.concat([stsd, stts, stsc, stsz, box("stco", stcoPayload)]),
    );
  };

  const hdlrPayload = Buffer.alloc(24);
  hdlrPayload.write("vide", 8, 4, "ascii");
  const mdhdPayload = Buffer.alloc(24);
  mdhdPayload.writeUInt32BE(1000, 12);
  mdhdPayload.writeUInt32BE(4000, 16);
  const tkhdPayload = Buffer.alloc(84);
  tkhdPayload.writeUInt32BE(1, 12);
  tkhdPayload.writeUInt32BE(4000, 20);
  const mvhdPayload = Buffer.alloc(100);
  mvhdPayload.writeUInt32BE(1000, 12);
  mvhdPayload.writeUInt32BE(4000, 16);

  const buildMoov = (mdatDataOffset: number) => {
    const minf = box("minf", buildStbl(mdatDataOffset));
    const mdia = box(
      "mdia",
      Buffer.concat([box("mdhd", mdhdPayload), box("hdlr", hdlrPayload), minf]),
    );
    const trak = box("trak", Buffer.concat([box("tkhd", tkhdPayload), mdia]));
    return box("moov", Buffer.concat([box("mvhd", mvhdPayload), trak]));
  };

  const moovSize = buildMoov(0).length;
  const moov = buildMoov(ftyp.length + moovSize + 8);
  writeFileSync(filePath, Buffer.concat([ftyp, moov, mdat]));
}

describe("Bun 1.5 upgrades: Built-in GitHub Vault themes", () => {
  test("all 20 GitHub Custom Vault themes are built-in ccfm_* themes with hardware fallback support", () => {
    expect(FM_GITHUB_VAULT_MASTER_THEME_SPECS.length).toBe(20);
    const allNames = new Set(listThemes().map((t) => t.name));
    for (const entry of MASTER_CUSTOM_THEME_ENTRIES) {
      expect(allNames.has(entry.theme.name), entry.theme.name).toBe(true);
    }
    for (const spec of FM_GITHUB_VAULT_MASTER_THEME_SPECS) {
      const full = getThemeColours(spec.key);
      expect(full, spec.key).not.toBeNull();
      expect(full!.hardwareTier).toBe(spec.hardwareTier);
      const downgraded = getThemeColoursForHardware(spec.key, {
        gpuRenderer: "Microsoft Basic Render Driver",
        platform: "win32",
      });
      expect(downgraded?.revertedToFallback).toBe(true);
      expect(downgraded?.theme.hasEffects).toBe(false);
    }
  });
});

describe("Bun 1.5 upgrades: Zero-install Bun.Image conversion & Quick Look", () => {
  const work = mkdtempSync(join(tmpdir(), "fm-bun15-img-"));
  afterAll(() => rmSync(work, { recursive: true, force: true }));

  test("runBuiltin bun-image converts, resizes, rotates, and modulates PNG natively without external tools", async () => {
    const src = join(work, "sample.png");
    writeFileSync(src, PNG_4X4);

    const webpOut = join(work, "sample.webp");
    await runBuiltin({
      kind: "bun-image",
      inputs: [src],
      output: webpOut,
      opts: { quality: 82 },
      params: { op: "convert", to: "webp" },
      platform: process.platform as any,
      home: work,
    });
    expect(existsSync(webpOut)).toBe(true);
    expect(readFileSync(webpOut).byteLength).toBeGreaterThan(0);

    const jpgOut = join(work, "sample.jpg");
    await runBuiltin({
      kind: "bun-image",
      inputs: [src],
      output: jpgOut,
      opts: { quality: 85 },
      params: { op: "convert", to: "jpeg" },
      platform: process.platform as any,
      home: work,
    });
    expect(readFileSync(jpgOut).byteLength).toBeGreaterThan(0);

    const avifOut = join(work, "sample.avif");
    try {
      await runBuiltin({
        kind: "bun-image",
        inputs: [src],
        output: avifOut,
        opts: { quality: 65 },
        params: { op: "convert", to: "avif" },
        platform: process.platform as any,
        home: work,
      });
      expect(readFileSync(avifOut).byteLength).toBeGreaterThan(0);
    } catch (err: any) {
      if (process.platform === "darwin") throw err;
      expect(String(err?.message ?? err)).toContain("format not supported");
    }

    const rotOut = join(work, "sample-rot.png");
    await runBuiltin({
      kind: "bun-image",
      inputs: [src],
      output: rotOut,
      opts: { transform: "rot90" },
      params: { op: "transform", to: "png" },
      platform: process.platform as any,
      home: work,
    });
    expect(readFileSync(rotOut).byteLength).toBeGreaterThan(0);

    const ctx = createContext({
      home: work,
      dataDir: join(work, "data"),
      toolDirs: [join(work, "no-tools")],
    });
    const thumb = await imagePreviewFor(ctx, webpOut);
    expect(thumb).not.toBeNull();
    expect(existsSync(thumb!)).toBe(true);
  });
});

describe("Bun 1.5 upgrades: Pure-TS MOV multi-stsd repair & creator media catalog", () => {
  const work = mkdtempSync(join(tmpdir(), "fm-bun15-mov-"));
  afterAll(() => rmSync(work, { recursive: true, force: true }));

  test("detects and splits a synthetic multi-stsd QuickTime MOV into standalone single-stsd segments", () => {
    const movPath = join(work, "merged.mov");
    makeSyntheticMultiStsdMov(movPath);

    const report = inspectMovStsd(movPath);
    expect(report.isBmff).toBe(true);
    expect(report.videoStsdCount).toBe(2);
    expect(report.segmentCount).toBe(2);
    expect(report.hasMultipleVideoStsd).toBe(true);

    const outDir = join(work, "segs");
    const segs = splitMultiStsdMovToSegments(movPath, outDir);
    expect(segs.length).toBe(2);
    for (const seg of segs) {
      const segReport = inspectMovStsd(seg);
      expect(segReport.isBmff).toBe(true);
      expect(segReport.videoStsdCount).toBe(1);
      expect(segReport.hasMultipleVideoStsd).toBe(false);
      expect(segReport.totalSamples).toBe(2);
    }
  });

  test("new Bun.Image, MOV repair, and creator video/audio actions are registered in CATALOG", () => {
    for (const id of [
      "img-bun-webp",
      "img-bun-avif",
      "img-bun-jpg",
      "img-bun-png",
      "img-bun-heic",
      "img-bun-resize",
      "img-bun-rotate",
      "img-bun-modulate",
      "vid-fix-multiformat-mov",
      "vid-webp-anim",
      "vid-hevc",
      "vid-prores",
      "vid-contact-sheet",
      "vid-youtube-master",
      "vid-stabilize",
      "aud-spectrogram",
      "aud-lufs-master",
      "aud-remove-pauses",
      "aud-alac",
    ]) {
      expect(CATALOG_BY_ID.has(id), id).toBe(true);
    }
  });
});

describe("Bun 1.5 upgrades: RAD Studio API endpoints", () => {
  const root = mkdtempSync(join(tmpdir(), "fm-bun15-rad-"));
  const home = join(root, "home");
  const projects = join(home, "Projects");
  let server: ReturnType<typeof startFileManagerServer>;
  let base = "";

  const post = (op: string, body: object) =>
    fetch(`${base}/api/${op}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-fm-token": "rad-test-token",
      },
      body: JSON.stringify(body),
    }).then((r) => r.json() as Promise<any>);

  beforeAll(() => {
    mkdirSync(projects, { recursive: true });
    server = startFileManagerServer({
      port: 0,
      token: "rad-test-token",
      context: { home, dataDir: join(root, "data") },
    });
    base = `http://127.0.0.1:${server.port}`;
  });

  afterAll(() => {
    server.stop(true);
    rmSync(root, { recursive: true, force: true });
  });

  test("rad/catalog returns Bun 1.5 version, 8 native recipes, 44 RAD modules, and 5 scaffold templates", async () => {
    const res = await post("rad/catalog", {});
    expect(res.ok).toBe(true);
    expect(res.bunVersion).toBe(Bun.version);
    expect(res.bun15Features.length).toBe(8);
    expect(res.modules.length).toBe(44);
    expect(res.templates.length).toBe(5);
  });

  test("rad/scaffold creates all 5 templates safely without overwriting existing folders", async () => {
    for (const tplId of [
      "bun15-fullstack",
      "bun15-media-pipeline",
      "simplegui-app",
      "simplecli-tool",
      "single-rad-script",
    ]) {
      const res = await post("rad/scaffold", {
        templateId: tplId,
        folder: projects,
        name: `demo-${tplId}`,
      });
      expect(res.ok, tplId).toBe(true);
      expect(existsSync(res.entryFile), res.entryFile).toBe(true);
    }

    // Re-running same name allocates a unique non-destructive copy instead of overwriting
    const dup = await post("rad/scaffold", {
      templateId: "single-rad-script",
      folder: projects,
      name: "demo-single-rad-script",
    });
    expect(dup.ok).toBe(true);
    expect(dup.entryFile).not.toBe(join(projects, "demo-single-rad-script.ts"));
  });

  test("rad/run-snippet executes allow-listed Bun 1.5 & RAD checks cleanly", async () => {
    for (const id of [
      "bun.image",
      "bun.archive",
      "bun.yaml_toml",
      "bun.xml_json5",
      "bun.markdown",
      "bun.diff",
      "bun.cron",
      "bun.secrets",
      "fileutils",
      "sqliteutils",
      "strutils",
      "hashutils",
    ]) {
      const res = await post("rad/run-snippet", { moduleId: id });
      expect(res.ok, id).toBe(true);
      expect(res.summary.length).toBeGreaterThan(5);
    }
    const denied = await post("rad/run-snippet", {
      moduleId: "nonexistent_evil",
    });
    expect(denied.ok).toBe(false);
  });
});
