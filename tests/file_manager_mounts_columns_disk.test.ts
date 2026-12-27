import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createContext } from "../src/features/filemanager/fmCore";
import { dailyOperations } from "../src/features/filemanager/fmDailyOps";
import {
  dedupeHardlink,
  scanDiskTreemap,
  scanDuplicates,
} from "../src/features/filemanager/fmDiskIntel";
import {
  mountArchiveDir,
  mountRemoteDir,
  mountTransfer,
} from "../src/features/filemanager/fmPaneMounts";
import { saveRemoteProfile } from "../src/features/filemanager/fmRemote";
import { sanitizeSettings } from "../src/features/filemanager/fmSettings";
import { createZip } from "../src/features/filemanager/fmZip";

const roots: string[] = [];

function sandbox() {
  const root = mkdtempSync(join(tmpdir(), "fm-mcd-"));
  roots.push(root);
  const home = join(root, "home");
  const work = join(root, "work");
  const dataDir = join(root, "data");
  mkdirSync(home, { recursive: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  const ctx = createContext({ home, dataDir });
  return { root, home, work, dataDir, ctx };
}

afterAll(() => {
  for (const r of roots) {
    rmSync(r, { recursive: true, force: true });
  }
});

describe("Disk Intelligence backend (fmDiskIntel)", () => {
  test("scanDiskTreemap aggregates nested sizes largest-first and skips symlinks", async () => {
    const { work, ctx } = sandbox();
    const bigDir = join(work, "big");
    const smallDir = join(work, "small");
    mkdirSync(join(bigDir, "nested"), { recursive: true });
    mkdirSync(smallDir, { recursive: true });
    writeFileSync(join(bigDir, "video.bin"), Buffer.alloc(4096, 1));
    writeFileSync(join(bigDir, "nested", "data.bin"), Buffer.alloc(2048, 2));
    writeFileSync(join(smallDir, "tiny.txt"), "hello");
    writeFileSync(join(work, "root.bin"), Buffer.alloc(1024, 3));
    if (process.platform !== "win32") {
      symlinkSync(join(bigDir, "video.bin"), join(work, "sym-video.bin"));
      symlinkSync(bigDir, join(work, "sym-big"));
    }

    const res = await scanDiskTreemap(ctx, { path: work });
    expect(res.root).toBe(work);
    expect(res.truncated).toBe(false);
    expect(res.scannedFiles).toBe(4);
    expect(res.totalBytes).toBe(4096 + 2048 + 5 + 1024);
    expect(res.children[0]!.name).toBe("big");
    expect(res.children[0]!.bytes).toBe(4096 + 2048);
    expect(res.children[0]!.count).toBe(2);
    expect(res.children[1]!.name).toBe("root.bin");
    expect(res.children[2]!.name).toBe("small");

    // Respects maxEntries truncation
    const capped = await scanDiskTreemap(ctx, { path: work, maxEntries: 2 });
    expect(capped.truncated).toBe(true);
  });

  test("scanDuplicates distinguishes same-size files differing only in the middle", async () => {
    const { work, ctx } = sandbox();
    const head = Buffer.alloc(4096, 0x41);
    const tail = Buffer.alloc(4096, 0x42);
    const midA = Buffer.alloc(4096, 0x11);
    const midB = Buffer.alloc(4096, 0x22);

    const a1 = join(work, "a1.bin");
    const a2 = join(work, "a2.bin");
    const b1 = join(work, "b1.bin");
    const unique = join(work, "unique.txt");

    writeFileSync(a1, Buffer.concat([head, midA, tail]));
    writeFileSync(a2, Buffer.concat([head, midA, tail]));
    writeFileSync(b1, Buffer.concat([head, midB, tail])); // same size + same 4KB head/tail!
    writeFileSync(unique, "only one copy");

    const now = Date.now() / 1000;
    utimesSync(a1, now - 100, now - 100);
    utimesSync(a2, now, now);

    const res = await scanDuplicates(ctx, { path: work, minBytes: 1 });
    expect(res.scannedFiles).toBe(4);
    expect(res.truncated).toBe(false);
    expect(res.groups.length).toBe(1);
    const g = res.groups[0]!;
    expect(g.files.map((f) => f.name)).toEqual(["a2.bin", "a1.bin"]); // newest first
    expect(g.bytes).toBe(12288);
    expect(g.wastedBytes).toBe(12288);
    expect(res.totalWastedBytes).toBe(12288);
    const expectedSha = createHash("sha256")
      .update(Buffer.concat([head, midA, tail]))
      .digest("hex");
    expect(g.sha256).toBe(expectedSha);
  });

  test("dedupeHardlink verifies SHA-256 and atomically hardlinks identical files", async () => {
    const { work, ctx } = sandbox();
    const keep = join(work, "keep.txt");
    const dup = join(work, "dup.txt");
    const different = join(work, "different.txt");
    writeFileSync(keep, "identical payload 12345");
    writeFileSync(dup, "identical payload 12345");
    writeFileSync(different, "DIFFERENT payload 12345");

    const res = await dedupeHardlink(ctx, {
      keepPath: keep,
      replacePaths: [dup, different],
    });
    expect(res.linked).toEqual([dup]);
    expect(res.savedBytes).toBe(Buffer.byteLength("identical payload 12345"));
    expect(res.skipped.length).toBe(1);
    expect(res.skipped[0]!.path).toBe(different);
    expect(res.skipped[0]!.reason).toMatch(/SHA-256/i);

    const keepSt = statSync(keep);
    const dupSt = statSync(dup);
    expect(dupSt.ino).toBe(keepSt.ino);
    expect(keepSt.nlink).toBe(2);
    expect(readFileSync(different, "utf8")).toBe("DIFFERENT payload 12345");

    // Re-running skips already-hardlinked file cleanly
    const again = await dedupeHardlink(ctx, {
      keepPath: keep,
      replacePaths: [dup],
    });
    expect(again.linked).toEqual([]);
    expect(again.skipped[0]!.reason).toMatch(/already hardlinked/i);
  });

  test("dailyOperations exposes all 6 new disk/* and mount/* handlers", async () => {
    for (const op of [
      "disk/treemap",
      "disk/duplicates",
      "disk/dedupe-hardlink",
      "mount/archive-dir",
      "mount/remote-dir",
      "mount/transfer",
    ]) {
      expect(typeof dailyOperations[op]).toBe("function");
    }
  });
});

describe("First-Class Pane Mounts (fmPaneMounts)", () => {
  test("mountArchiveDir returns immediate virtual children and breadcrumbs", async () => {
    const { work, ctx } = sandbox();
    const src = join(work, "src");
    mkdirSync(join(src, "docs", "sub"), { recursive: true });
    writeFileSync(join(src, "readme.md"), "# Hello");
    writeFileSync(join(src, "docs", "guide.txt"), "Guide text");
    writeFileSync(join(src, "docs", "sub", "deep.txt"), "Deep content");

    const zipInfo = await createZip(
      ctx,
      [join(src, "readme.md"), join(src, "docs")],
      "bundle.zip",
    );
    const archive = zipInfo.zipPath;

    const top = await mountArchiveDir(ctx, { archivePath: archive, dir: "" });
    expect(top.format).toBe("zip");
    expect(top.parent).toBeNull();
    expect(top.breadcrumbs).toEqual([{ name: "bundle.zip", dir: "" }]);
    expect(top.entries.map((e) => `${e.isDir ? "D" : "F"}:${e.name}`)).toEqual([
      "D:docs",
      "F:readme.md",
    ]);

    const docs = await mountArchiveDir(ctx, {
      archivePath: archive,
      dir: "docs",
    });
    expect(docs.parent).toBe("");
    expect(docs.breadcrumbs.map((b) => b.dir)).toEqual(["", "docs"]);
    expect(docs.entries.map((e) => `${e.isDir ? "D" : "F"}:${e.name}`)).toEqual(
      ["D:sub", "F:guide.txt"],
    );

    await expect(
      mountArchiveDir(ctx, { archivePath: archive, dir: "../escape" }),
    ).rejects.toThrow();
  });

  test("mountRemoteDir wraps WebDAV listing with breadcrumbs and mountUri", async () => {
    const { ctx } = sandbox();
    const { profile } = await saveRemoteProfile(ctx, {
      name: "Demo WebDAV",
      protocol: "webdav",
      host: "https://dav.example.test",
      basePath: "/files",
    });
    const fakeFetch = (async () =>
      new Response(
        `<?xml version="1.0" encoding="utf-8"?>
        <d:multistatus xmlns:d="DAV:">
          <d:response><d:href>/files/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>
          <d:response><d:href>/files/notes/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>
          <d:response><d:href>/files/hello.txt</d:href><d:propstat><d:prop><d:getcontentlength>42</d:getcontentlength></d:prop></d:propstat></d:response>
        </d:multistatus>`,
        { status: 207 },
      )) as unknown as typeof fetch;

    const res = await mountRemoteDir(ctx, {
      profileId: profile.id,
      remotePath: "/files",
      fetchFn: fakeFetch,
    });
    expect(res.mountUri).toBe(`remote://${profile.id}/files`);
    expect(res.breadcrumbs.map((b) => b.dir)).toEqual(["/", "/files"]);
    expect(res.entries.map((e) => e.name)).toEqual(["notes", "hello.txt"]);
  });

  test("mountTransfer queues archive-to-local extraction job via ctx.jobs", async () => {
    const { work, ctx } = sandbox();
    const src = join(work, "src");
    const dest = join(work, "out");
    mkdirSync(src, { recursive: true });
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(src, "alpha.txt"), "alpha content");
    const zipInfo = await createZip(ctx, [join(src, "alpha.txt")], "pack.zip");
    const archive = zipInfo.zipPath;

    const queued = await mountTransfer(ctx, {
      direction: "archive-to-local",
      archivePath: archive,
      entries: ["alpha.txt"],
      destDir: dest,
    });
    expect(typeof queued.jobId).toBe("string");
    const done = await ctx.jobs.whenDone(queued.jobId);
    expect(done.state).toBe("done");
    expect(existsSync(join(dest, "alpha.txt"))).toBe(true);
    expect(readFileSync(join(dest, "alpha.txt"), "utf8")).toBe("alpha content");
  });
});

describe("Settings, Miller Columns, Archive Polish & Context Menu Import Trimming", () => {
  test("fmSettings accepts view: 'columns'", () => {
    const { ctx } = sandbox();
    expect(sanitizeSettings({ view: "columns" }, ctx).view).toBe("columns");
    expect(sanitizeSettings({ view: "details" }, ctx).view).toBe("details");
  });

  test("contextmenu.js has no eager static imports of mediacore.js, dbMacros.js, mediaQuick.js, or dailyFeatures.js", () => {
    const src = readFileSync(
      join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "contextmenu.js",
      ),
      "utf8",
    );
    expect(src).not.toMatch(/^import\b[^;]*from\s+["']\.\/mediacore\.js["']/m);
    expect(src).not.toMatch(/^import\b[^;]*from\s+["']\.\/dbMacros\.js["']/m);
    expect(src).not.toMatch(/^import\b[^;]*from\s+["']\.\/mediaQuick\.js["']/m);
    expect(src).not.toMatch(
      /^import\b[^;]*from\s+["']\.\/dailyFeatures\.js["']/m,
    );
    expect(src).toContain('view("columns", "Columns")');
  });

  test("dailyFeatures.js polishes Archive Browser footer wrapping and adds Mount in Pane + breadcrumbs", () => {
    const src = readFileSync(
      join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "dailyFeatures.js",
      ),
      "utf8",
    );
    expect(src).toContain('whiteSpace: "nowrap"');
    expect(src).toContain('flexShrink: "0"');
    expect(src).toContain("Mount in Pane");
    expect(src).toContain("fm-archive-crumbs");
    expect(src).toContain("immediateChildren");
  });

  test("millerColumns.js enforces spatial-navigation roles, roving tabindex, and boundary safety", () => {
    const src = readFileSync(
      join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "millerColumns.js",
      ),
      "utf8",
    );
    expect(src).toContain('role: "tree"');
    expect(src).toContain('role: "treeitem"');
    expect(src).toContain('tabindex: isRoving ? "0" : "-1"');
    expect(src).toContain(
      'scrollIntoView?.({ block: "nearest", inline: "nearest" })',
    );
    expect(src).toContain("if (curIdx + 1 >= col.entries.length) return;");
    expect(src).toContain("if (curIdx - 1 < 0) return;");
    expect(src).toContain("if (activeColIdx <= 0) return;");
    expect(src).toContain("export async function mountArchiveInPane");
    expect(src).toContain("export async function mountRemoteInPane");
  });

  test("chrome.js and commandPalette.js register Columns view and Disk Intel actions", () => {
    const chrome = readFileSync(
      join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "chrome.js",
      ),
      "utf8",
    );
    const palette = readFileSync(
      join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "commandPalette.js",
      ),
      "utf8",
    );
    expect(chrome).toContain('"columns"');
    expect(chrome).toContain("wireMillerColumns()");
    expect(palette).toContain("view.layout.columns");
    expect(palette).toContain("act.diskTreemap");
    expect(palette).toContain("act.diskDuplicates");
    expect(palette).not.toMatch(
      /^import\b[^;]*from\s+["']\.\/dailyFeatures\.js["']/m,
    );
  });
});
