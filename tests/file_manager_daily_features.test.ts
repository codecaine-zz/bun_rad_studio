import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import * as zlib from "zlib";
import { createContext } from "../src/features/filemanager/fmCore";
import {
  bulkSpecUsesMeta,
  expandRenameTokens,
  planBulkRename,
} from "../src/features/filemanager/fmOps";
import {
  dailyOperations,
  resolveRenameMeta,
} from "../src/features/filemanager/fmDailyOps";
import { workspaceOperations } from "../src/features/filemanager/fmWorkspaces";
import {
  extractArchiveEntries,
  isBrowsableArchiveName,
  listArchiveEntries,
  parseTarVerboseLine,
  previewArchiveEntry,
} from "../src/features/filemanager/fmArchiveBrowse";
import {
  createLink,
  inspectLink,
  repairLink,
} from "../src/features/filemanager/fmLinks";
import {
  fuzzyScore,
  quickJumpSearch,
  syncNativeTags,
} from "../src/features/filemanager/fmQuickJump";
import {
  deleteRemoteProfile,
  downloadRemoteFile,
  listRemoteEntries,
  listRemoteProfiles,
  parseSftpListing,
  parseWebDavPropfind,
  remoteProfilesFile,
  saveRemoteProfile,
  uploadRemoteFile,
} from "../src/features/filemanager/fmRemote";
import {
  loadSettings,
  updateSettings,
} from "../src/features/filemanager/fmSettings";
import { createZip } from "../src/features/filemanager/fmZip";

const roots: string[] = [];
const posix = process.platform !== "win32";

function sandbox(platformOverride?: "win32" | "darwin" | "linux") {
  const root = mkdtempSync(join(tmpdir(), "fm-daily-"));
  roots.push(root);
  const home = join(root, "home");
  const work = join(root, "work");
  const dataDir = join(root, "data");
  mkdirSync(home, { recursive: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  const ctx = createContext({
    home,
    dataDir,
    ...(platformOverride ? { platform: platformOverride } : {}),
  });
  return { root, home, work, dataDir, ctx };
}

/** Builds a minimal valid `.zip` buffer allowing crafted entry names (e.g. `../evil.txt`) and Unix symlink modes. */
function craftZip(
  entries: Array<{ name: string; content: Buffer | string; mode?: number }>,
): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const data = Buffer.isBuffer(e.content)
      ? e.content
      : Buffer.from(e.content, "utf8");
    const nameBuf = Buffer.from(e.name, "utf8");
    const crc = zlib.crc32(data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE((3 << 8) | 20, 4); // Unix
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    const unixMode = e.mode ?? 0o100644;
    cd.writeUInt32LE((unixMode << 16) >>> 0, 38);
    cd.writeUInt32LE(offset, 42);
    centrals.push(cd, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, end]);
}

afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

describe("dailyOperations wiring", () => {
  test("all dailyOperations routes are spread into workspaceOperations", () => {
    const expected = [
      "ops/bulk-rename-meta",
      "archive/list",
      "archive/preview-entry",
      "archive/extract-entries",
      "links/create",
      "links/inspect",
      "links/repair",
      "quickjump/search",
      "tags/sync-native",
      "remote/profiles-list",
      "remote/profiles-save",
      "remote/profiles-delete",
      "remote/list",
      "remote/download",
      "remote/upload",
    ];
    for (const op of expected) {
      expect(typeof dailyOperations[op]).toBe("function");
      expect(workspaceOperations[op]).toBe(dailyOperations[op]);
    }
  });
});

describe("Metadata-Aware Bulk Rename", () => {
  test("expandRenameTokens supports mtime, exif, parent, sha256, and crc32 gracefully", () => {
    const mtime = new Date(2024, 4, 12, 9, 5, 3).getTime();
    const out = expandRenameTokens(
      "{parent}_{mtime}_{mtime:YYYY-MM-DD_HHmmss}_{exif:date}_{exif:camera}_{sha256:8}_{crc32}_{n}",
      "IMG_001",
      ".jpg",
      "01",
      0,
      {
        mtimeMs: mtime,
        parent: "Vacation",
        exifDate: "2024:05:11 18:45:10",
        exifCamera: "Canon EOS/R5",
        sha256: "abcdef0123456789deadbeef",
        crc32: "1234abcd",
      },
    );
    expect(out).toBe(
      "Vacation_2024-05-12_2024-05-12_090503_2024-05-11_184510_Canon EOS_R5_abcdef01_1234abcd_01",
    );

    // Gracefully empty when metadata is absent
    expect(
      expandRenameTokens(
        "{name}{exif:date}{exif:camera}{mtime}{sha256:8}{crc32}",
        "plain",
        ".txt",
        "01",
        0,
      ),
    ).toBe("plain");
  });

  test("planBulkRename remains 100% backwards-compatible with 4-arg callers and detects meta specs", () => {
    expect(bulkSpecUsesMeta({ mode: "number", pattern: "Item {n}" })).toBe(
      false,
    );
    expect(
      bulkSpecUsesMeta({ mode: "number", pattern: "{sha256:8}_{name}" }),
    ).toBe(true);
    expect(
      bulkSpecUsesMeta({ mode: "affix", prefix: "{parent}_", suffix: "" }),
    ).toBe(true);

    const rows = planBulkRename(
      ["a.txt", "b.txt"],
      { mode: "number", pattern: "doc_{n}", start: 1, padding: 2 },
      new Set(),
      "darwin",
    );
    expect(rows.map((r) => r.to)).toEqual(["doc_01.txt", "doc_02.txt"]);
  });

  test("ops/bulk-rename-meta resolves real mtime, parent, sha256, and crc32 and renames atomically", async () => {
    const { ctx, work } = sandbox();
    const album = join(work, "SummerTrip");
    mkdirSync(album);
    const f1 = join(album, "one.txt");
    const content = Buffer.from("hello metadata world", "utf8");
    writeFileSync(f1, content);
    const dt = new Date(2023, 7, 15, 14, 30, 0);
    utimesSync(f1, dt, dt);

    const expectedSha = createHash("sha256")
      .update(content)
      .digest("hex")
      .slice(0, 8);
    const expectedCrc = (zlib.crc32(content) >>> 0)
      .toString(16)
      .padStart(8, "0");
    const meta = await resolveRenameMeta(ctx, album, ["one.txt"], {
      mode: "number",
      pattern: "{parent}_{mtime}_{sha256:8}_{crc32}",
    });
    expect(meta["one.txt"]?.parent).toBe("SummerTrip");
    expect(meta["one.txt"]?.sha256?.startsWith(expectedSha)).toBe(true);
    expect(meta["one.txt"]?.crc32).toBe(expectedCrc);

    const preview = (await dailyOperations["ops/bulk-rename-meta"]!(ctx, {
      folder: album,
      names: ["one.txt"],
      spec: { mode: "number", pattern: "{parent}_{mtime}_{sha256:8}_{crc32}" },
      apply: false,
    })) as any;
    const expectedName = `SummerTrip_2023-08-15_${expectedSha}_${expectedCrc}.txt`;
    expect(preview.rows[0].to).toBe(expectedName);
    expect(existsSync(f1)).toBe(true);

    const applied = (await dailyOperations["ops/bulk-rename-meta"]!(ctx, {
      folder: album,
      names: ["one.txt"],
      spec: { mode: "number", pattern: "{parent}_{mtime}_{sha256:8}_{crc32}" },
      apply: true,
    })) as any;
    expect(applied.applied).toBe(true);
    expect(existsSync(join(album, expectedName))).toBe(true);
  });
});

describe("Virtual Archive Browser & Selective Extraction", () => {
  test("lists, previews, and selectively extracts zip entries without overwriting", async () => {
    const { ctx, work } = sandbox();
    const src = join(work, "src");
    mkdirSync(join(src, "sub"), { recursive: true });
    writeFileSync(join(src, "readme.txt"), "hello archive preview");
    writeFileSync(join(src, "sub", "data.json"), '{"ok":true}');
    const created = await createZip(ctx, [src], "bundle");
    expect(isBrowsableArchiveName(created.zipPath)).toBe(true);
    expect(isBrowsableArchiveName("notes.pdf")).toBe(false);

    const list = await listArchiveEntries(ctx, created.zipPath);
    expect(list.format).toBe("zip");
    const readmeEntry = list.entries.find((e) =>
      e.name.endsWith("readme.txt"),
    )!;
    expect(readmeEntry.safe).toBe(true);

    const prev = await previewArchiveEntry(
      ctx,
      created.zipPath,
      readmeEntry.name,
    );
    expect(prev.isText).toBe(true);
    expect(prev.content).toBe("hello archive preview");

    const dest = join(work, "out");
    mkdirSync(dest);
    // Pre-create a file to ensure O_EXCL / uniqueName never overwrites.
    writeFileSync(join(dest, "readme.txt"), "existing");
    const extRes = await extractArchiveEntries(
      ctx,
      created.zipPath,
      [readmeEntry.name],
      dest,
    );
    expect(extRes.extracted.length).toBe(1);
    expect(readFileSync(join(dest, "readme.txt"), "utf8")).toBe("existing");
    expect(readFileSync(extRes.extracted[0]!.target, "utf8")).toBe(
      "hello archive preview",
    );
  });

  test("rejects zip-slip traversal, absolute paths, and symlink entries", async () => {
    const { ctx, work } = sandbox();
    const evilZip = join(work, "evil.zip");
    writeFileSync(
      evilZip,
      craftZip([
        { name: "../escape.txt", content: "pwn" },
        { name: "/etc/passwd", content: "pwn" },
        { name: "evil_link", content: "/etc/passwd", mode: 0o120777 },
        { name: "safe.txt", content: "ok" },
      ]),
    );

    const list = await listArchiveEntries(ctx, evilZip);
    expect(list.entries.find((e) => e.name === "../escape.txt")?.safe).toBe(
      false,
    );
    expect(list.entries.find((e) => e.name === "/etc/passwd")?.safe).toBe(
      false,
    );
    expect(list.entries.find((e) => e.name === "evil_link")?.isSymlink).toBe(
      true,
    );
    expect(list.entries.find((e) => e.name === "safe.txt")?.safe).toBe(true);

    await expect(
      previewArchiveEntry(ctx, evilZip, "../escape.txt"),
    ).rejects.toMatchObject({ code: "UNSAFE_ENTRY" });
    await expect(
      previewArchiveEntry(ctx, evilZip, "evil_link"),
    ).rejects.toMatchObject({ code: "UNSAFE_ENTRY" });

    const dest = join(work, "safe_out");
    mkdirSync(dest);
    const res = await extractArchiveEntries(
      ctx,
      evilZip,
      ["../escape.txt", "/etc/passwd", "evil_link", "safe.txt"],
      dest,
    );
    expect(res.extracted.map((x) => x.entry)).toEqual(["safe.txt"]);
    expect(res.skipped.length).toBe(3);
    expect(existsSync(join(work, "escape.txt"))).toBe(false);
  });

  test("lists and selectively extracts tar.gz archives via argv arrays", async () => {
    const tarBin = Bun.which("tar") ?? Bun.which("bsdtar");
    if (!tarBin) return;
    const { ctx, work } = sandbox();
    const src = join(work, "tarsrc");
    mkdirSync(src);
    writeFileSync(join(src, "alpha.txt"), "tar content 123");
    const tgz = join(work, "archive.tar.gz");
    const proc = Bun.spawn([tarBin, "-czf", tgz, "-C", src, "alpha.txt"], {
      stdout: "ignore",
      stderr: "ignore",
    });
    expect(await proc.exited).toBe(0);

    const list = await listArchiveEntries(ctx, tgz);
    expect(list.format).toBe("tar");
    expect(list.entries.some((e) => e.name === "alpha.txt")).toBe(true);

    const prev = await previewArchiveEntry(ctx, tgz, "alpha.txt");
    expect(prev.content).toBe("tar content 123");

    const dest = join(work, "tarout");
    mkdirSync(dest);
    const res = await extractArchiveEntries(ctx, tgz, ["alpha.txt"], dest);
    expect(res.extracted.length).toBe(1);
    expect(readFileSync(res.extracted[0]!.target, "utf8")).toBe(
      "tar content 123",
    );

    // Verify both GNU tar (owner/group) and BSD tar (links owner group) -tvf formats parse identically
    const gnuFile = parseTarVerboseLine(
      "-rw-r--r-- runner/runner 15 2026-12-27 22:36 alpha.txt",
      "linux",
    );
    expect(gnuFile?.name).toBe("alpha.txt");
    expect(gnuFile?.size).toBe(15);
    expect(gnuFile?.safe).toBe(true);

    const gnuNum = parseTarVerboseLine(
      "-rw-r--r-- 0/0 123 2026-12-27 22:36:10 sub/beta.txt",
      "linux",
    );
    expect(gnuNum?.name).toBe("sub/beta.txt");
    expect(gnuNum?.size).toBe(123);

    const bsdFile = parseTarVerboseLine(
      "-rw-r--r--  0 501  20  42 Dec 27 16:30 gamma.txt",
      "darwin",
    );
    expect(bsdFile?.name).toBe("gamma.txt");
    expect(bsdFile?.size).toBe(42);

    const gnuHardlink = parseTarVerboseLine(
      "hrw-r--r-- runner/runner 0 2026-12-27 22:36 hard.txt link to alpha.txt",
      "linux",
    );
    expect(gnuHardlink?.name).toBe("hard.txt");
    expect(gnuHardlink?.isSymlink).toBe(true);
    expect(gnuHardlink?.safe).toBe(false);
  });
});

describe("Symlink, Hardlink & Junction Manager", () => {
  test.skipIf(!posix)(
    "creates relative/absolute symlinks, hardlinks, inspects broken links, and repairs atomically",
    async () => {
      const { ctx, work } = sandbox();
      const target = join(work, "target.txt");
      const target2 = join(work, "target2.txt");
      writeFileSync(target, "one");
      writeFileSync(target2, "two");

      const symPath = join(work, "rel-sym");
      const created = await createLink(ctx, {
        sourcePath: target,
        linkPath: symPath,
        kind: "symlink",
        relative: true,
      });
      expect(created.relative).toBe(true);
      expect(readlinkSync(symPath)).toBe("target.txt");

      const info = await inspectLink(ctx, symPath);
      expect(info.isSymlink).toBe(true);
      expect(info.broken).toBe(false);
      expect(info.isRelative).toBe(true);

      // Hardlink
      const hardPath = join(work, "hard.txt");
      await createLink(ctx, {
        sourcePath: target,
        linkPath: hardPath,
        kind: "hardlink",
      });
      const hardInfo = await inspectLink(ctx, hardPath);
      expect(hardInfo.isHardlink).toBe(true);
      expect(hardInfo.nlink).toBeGreaterThanOrEqual(2);
      expect(statSync(hardPath).ino).toBe(statSync(target).ino);

      // Broken symlink + atomic repair
      const brokenPath = join(work, "broken-sym");
      symlinkSync(join(work, "does-not-exist"), brokenPath);
      expect((await inspectLink(ctx, brokenPath)).broken).toBe(true);
      const repaired = await repairLink(ctx, {
        linkPath: brokenPath,
        newTarget: target2,
        relative: true,
      });
      expect(repaired.broken).toBe(false);
      expect(repaired.rawTarget).toBe("target2.txt");
      expect(readFileSync(brokenPath, "utf8")).toBe("two");

      // Junction rejected cleanly on POSIX
      await expect(
        createLink(ctx, {
          sourcePath: work,
          linkPath: join(work, "junc"),
          kind: "junction",
        }),
      ).rejects.toMatchObject({ code: "UNSUPPORTED" });
    },
  );
});

describe("Fuzzy Deep-Tree Quick Jump & Native macOS Tag Sync", () => {
  test("fuzzy scoring ranks exact/prefix matches above deep subsequences and skips noisy dirs", async () => {
    expect(fuzzyScore("cfg", "cfg", "a/cfg")).toBeGreaterThan(
      fuzzyScore("cfg", "config.ts", "a/config.ts"),
    );
    const { ctx, work } = sandbox();
    mkdirSync(join(work, ".git"), { recursive: true });
    mkdirSync(join(work, "node_modules", "pkg"), { recursive: true });
    mkdirSync(join(work, "src", "features"), { recursive: true });
    writeFileSync(join(work, ".git", "HEAD"), "ref");
    writeFileSync(join(work, "node_modules", "pkg", "index.js"), "x");
    writeFileSync(join(work, "src", "features", "quickJump.ts"), "export {}");
    writeFileSync(join(work, "src", "app.ts"), "export {}");

    const res = await quickJumpSearch(ctx, { root: work, query: "qjump" });
    expect(res.matches.length).toBe(1);
    expect(res.matches[0]!.relPath).toBe("src/features/quickJump.ts");

    const all = await quickJumpSearch(ctx, { root: work, query: "" });
    expect(all.matches.some((m) => m.relPath.includes(".git"))).toBe(false);
    expect(all.matches.some((m) => m.relPath.includes("node_modules"))).toBe(
      false,
    );
  });

  test("caps scanned entries cleanly", async () => {
    const { ctx, work } = sandbox();
    for (let i = 0; i < 25; i++) {
      writeFileSync(join(work, `file_${i}.txt`), "x");
    }
    const res = await quickJumpSearch(ctx, {
      root: work,
      query: "file",
      maxScanned: 10,
      maxResults: 5,
    });
    expect(res.scanned).toBeLessThanOrEqual(10);
    expect(res.matches.length).toBeLessThanOrEqual(5);
    expect(res.truncated).toBe(true);
  });

  test("syncNativeTags returns supported:false on non-macOS and performs two-way sync via backend", async () => {
    const { ctx: linuxCtx } = sandbox("linux");
    const nonMac = await syncNativeTags(linuxCtx, {});
    expect(nonMac.supported).toBe(false);

    const { ctx: macCtx, work } = sandbox("darwin");
    const fWrite = join(work, "a.txt");
    const fRead = join(work, "b.txt");
    writeFileSync(fWrite, "a");
    writeFileSync(fRead, "b");
    await updateSettings(macCtx, { tags: { [fWrite]: "blue" } });

    const xattrStore = new Map<string, string[]>();
    xattrStore.set(fRead, ["Green\n2"]);

    const synced = await syncNativeTags(macCtx, {
      paths: [fWrite, fRead],
      direction: "both",
      backend: {
        async readTags(p) {
          return xattrStore.get(p) ?? [];
        },
        async writeTags(p, tags) {
          xattrStore.set(p, tags);
        },
      },
    });
    expect(synced.supported).toBe(true);
    expect(xattrStore.get(fWrite)).toEqual(["Blue\n4"]);
    expect((await loadSettings(macCtx)).tags[fRead]).toBe("green");
  });
});

describe("Remote SFTP & WebDAV Profiles, Browser & Transfer", () => {
  test("profile CRUD writes 0o600 JSON and never leaks plaintext passwords", async () => {
    const { ctx } = sandbox();
    const saved = await saveRemoteProfile(ctx, {
      name: "My WebDAV",
      protocol: "webdav",
      host: "https://dav.example.com",
      username: "alice",
      password: "super-secret-password",
      basePath: "/files",
    });
    expect(saved.profile.hasPassword).toBe(true);
    expect((saved.profile as any).password).toBeUndefined();

    const list = await listRemoteProfiles(ctx);
    expect(list.profiles.length).toBe(1);
    expect(list.profiles[0]!.hasPassword).toBe(true);
    expect((list.profiles[0] as any).password).toBeUndefined();

    if (posix) {
      const mode = lstatSync(remoteProfilesFile(ctx)).mode & 0o777;
      expect(mode).toBe(0o600);
    }

    // Rejects option-injection SFTP host
    await expect(
      saveRemoteProfile(ctx, {
        name: "Evil",
        protocol: "sftp",
        host: "-oProxyCommand=evil",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await deleteRemoteProfile(ctx, saved.profile.id);
    expect((await listRemoteProfiles(ctx)).profiles).toEqual([]);
  });

  test("parses WebDAV PROPFIND XML and SFTP listings accurately", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <D:multistatus xmlns:D="DAV:">
        <D:response>
          <D:href>/dav/</D:href>
          <D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat>
        </D:response>
        <D:response>
          <D:href>/dav/docs/</D:href>
          <D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat>
        </D:response>
        <D:response>
          <D:href>/dav/hello%20world.txt</D:href>
          <D:propstat><D:prop><D:resourcetype/><D:getcontentlength>42</D:getcontentlength><D:getlastmodified>Mon, 01 Jan 2024 00:00:00 GMT</D:getlastmodified></D:prop></D:propstat>
        </D:response>
      </D:multistatus>`;
    const davEntries = parseWebDavPropfind(xml, "/dav");
    expect(davEntries.map((e) => [e.name, e.isDir, e.size])).toEqual([
      ["docs", true, 0],
      ["hello world.txt", false, 42],
    ]);

    const sftpOut = [
      "sftp> ls -la /home/alice",
      "drwxr-xr-x 2 alice alice 4096 Jan 10 12:00 .",
      "drwxr-xr-x 5 alice alice 4096 Jan 10 12:00 ..",
      "drwxr-xr-x 2 alice alice 4096 Jan 10 12:00 backups",
      "-rw-r--r-- 1 alice alice 1024 Jan 10 12:01 report.pdf",
    ].join("\n");
    const sftpEntries = parseSftpListing(sftpOut, "/home/alice");
    expect(sftpEntries.map((e) => [e.name, e.isDir, e.size])).toEqual([
      ["backups", true, 0],
      ["report.pdf", false, 1024],
    ]);
  });

  test("WebDAV list, download (O_EXCL non-overwrite), and upload work via mocked fetch", async () => {
    const { ctx, work } = sandbox();
    const { profile } = await saveRemoteProfile(ctx, {
      name: "Mock DAV",
      protocol: "webdav",
      host: "https://dav.example.test",
      username: "u",
      password: "p",
      basePath: "/root",
    });

    const uploaded: { method?: string; body?: any } = {};
    const mockFetch = (async (_url: any, init: any) => {
      if (init?.method === "PROPFIND") {
        return new Response(
          `<D:multistatus xmlns:D="DAV:">
            <D:response><D:href>/root/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response>
            <D:response><D:href>/root/note.txt</D:href><D:propstat><D:prop><D:getcontentlength>5</D:getcontentlength></D:prop></D:propstat></D:response>
          </D:multistatus>`,
          { status: 207 },
        );
      }
      if (init?.method === "GET") {
        return new Response("hello", {
          status: 200,
          headers: { "content-length": "5" },
        });
      }
      if (init?.method === "PUT") {
        uploaded.method = "PUT";
        uploaded.body = Buffer.from(init.body).toString("utf8");
        return new Response("", { status: 201 });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;

    const listing = await listRemoteEntries(ctx, {
      profileId: profile.id,
      fetchFn: mockFetch,
    });
    expect(listing.entries.map((e) => e.name)).toEqual(["note.txt"]);

    const dest = join(work, "dl");
    mkdirSync(dest);
    writeFileSync(join(dest, "note.txt"), "keep-me");
    const dl = await downloadRemoteFile(ctx, {
      profileId: profile.id,
      remotePath: "/root/note.txt",
      destDir: dest,
      fetchFn: mockFetch,
    });
    expect(readFileSync(join(dest, "note.txt"), "utf8")).toBe("keep-me");
    expect(readFileSync(dl.localPath, "utf8")).toBe("hello");

    const upFile = join(work, "up.txt");
    writeFileSync(upFile, "upload-data");
    const up = await uploadRemoteFile(ctx, {
      profileId: profile.id,
      localPath: upFile,
      remoteDir: "/root",
      fetchFn: mockFetch,
    });
    expect(up.remotePath).toBe("/root/up.txt");
    expect(uploaded.method).toBe("PUT");
    expect(uploaded.body).toBe("upload-data");
  });
});
