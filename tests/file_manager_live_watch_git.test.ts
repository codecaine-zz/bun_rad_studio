import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { createContext } from "../src/features/filemanager/fmCore";
import {
  MAX_WATCH_DIRS_PER_CLIENT,
  WATCH_DEBOUNCE_MS,
  createWatchHub,
  isIgnoredWatchFilename,
} from "../src/features/filemanager/fmFolderWatch";
import {
  clearPaneGitCache,
  paneGitStatus,
  parseGitPorcelain,
} from "../src/features/filemanager/fmPaneGit";
import {
  API_OPERATIONS,
  startFileManagerServer,
} from "../src/features/filemanager/fmServer";

const TOKEN = "test-watch-git-token";
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function runGit(cwd: string, args: string[]): void {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Demo User",
      GIT_AUTHOR_EMAIL: "demo@example.com",
      GIT_COMMITTER_NAME: "Demo User",
      GIT_COMMITTER_EMAIL: "demo@example.com",
    },
  });
  if (res.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed (${res.status}): ${res.stderr || res.stdout}`,
    );
  }
}

async function apiCall(
  base: string,
  op: string,
  body: Record<string, unknown> = {},
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${base}/api/${op}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-fm-token": TOKEN,
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

interface WatchTestClient {
  ws: WebSocket;
  messages: any[];
  waitFor(predicate: (msg: any) => boolean, timeoutMs?: number): Promise<any>;
  close(): Promise<void>;
}

function connectWatch(
  port: number,
  token = TOKEN,
  origin = `http://127.0.0.1:${port}`,
): Promise<WatchTestClient> {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ token }).toString();
    const ws = new (WebSocket as any)(`ws://127.0.0.1:${port}/ws/watch?${q}`, {
      headers: { Origin: origin },
    }) as WebSocket;
    const messages: any[] = [];
    let closedResolve: () => void = () => {};
    const closed = new Promise<void>((r) => {
      closedResolve = r;
    });
    ws.onmessage = (event) => {
      try {
        messages.push(JSON.parse(String(event.data)));
      } catch {
        // Ignore non-JSON frames.
      }
    };
    ws.onclose = () => closedResolve();
    ws.onerror = () => reject(new Error("WebSocket connection refused"));
    ws.onopen = () =>
      resolve({
        ws,
        messages,
        waitFor: async (predicate, timeoutMs = 4000) => {
          const deadline = Date.now() + timeoutMs;
          while (Date.now() < deadline) {
            const match = messages.find(predicate);
            if (match) return match;
            await Bun.sleep(20);
          }
          throw new Error(
            `Timed out waiting for message. Got: ${JSON.stringify(messages)}`,
          );
        },
        close: async () => {
          if (ws.readyState < WebSocket.CLOSING) ws.close();
          await Promise.race([closed, Bun.sleep(1000)]);
        },
      });
  });
}

afterEach(() => {
  clearPaneGitCache();
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("fmFolderWatch", () => {
  test("isIgnoredWatchFilename filters temp noise and OS metadata", () => {
    expect(isIgnoredWatchFilename(".fm-drop-1234.tmp")).toBe(true);
    expect(isIgnoredWatchFilename("sub/.fm-write.tmp")).toBe(true);
    expect(isIgnoredWatchFilename(".DS_Store")).toBe(true);
    expect(isIgnoredWatchFilename("Thumbs.db")).toBe(true);
    expect(isIgnoredWatchFilename("desktop.ini")).toBe(true);
    expect(isIgnoredWatchFilename("notes.md")).toBe(false);
    expect(isIgnoredWatchFilename(".gitignore")).toBe(false);
    expect(isIgnoredWatchFilename(null)).toBe(false);
    expect(isIgnoredWatchFilename(undefined)).toBe(false);
  });

  test("API_OPERATIONS includes watch/status and pane/git-status", () => {
    expect(API_OPERATIONS).toContain("watch/status");
    expect(API_OPERATIONS).toContain("pane/git-status");
  });

  test("/ws/watch enforces token and Origin validation identically to /api/terminal", async () => {
    const home = makeTempDir("fm-watch-auth-");
    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;
    try {
      const noToken = await fetch(`${base}/ws/watch`, {
        headers: { Origin: base },
      });
      expect(noToken.status).toBe(401);

      const badToken = await fetch(`${base}/ws/watch?token=wrong`, {
        headers: { Origin: base },
      });
      expect(badToken.status).toBe(401);

      const badOrigin = await fetch(`${base}/ws/watch?token=${TOKEN}`, {
        headers: { Origin: "http://evil.example" },
      });
      expect(badOrigin.status).toBe(403);

      const status = await apiCall(base, "watch/status");
      expect(status.status).toBe(200);
      expect(status.data.activeWatchers).toBe(0);
    } finally {
      server.stop(true);
    }
  });

  test("/ws/watch subscribes, shares OS watchers, coalesces bursts, ignores .fm-* noise, and cleans up on stop", async () => {
    const home = makeTempDir("fm-watch-live-");
    const watchDir = path.join(home, "watched");
    fs.mkdirSync(watchDir);

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;
    let c1: WatchTestClient | null = null;
    let c2: WatchTestClient | null = null;
    try {
      c1 = await connectWatch(server.port!);
      c2 = await connectWatch(server.port!);

      c1.ws.send(JSON.stringify({ type: "subscribe", paths: [watchDir] }));
      await c1.waitFor((m) => m.type === "subscribed");
      c2.ws.send(JSON.stringify({ type: "subscribe", paths: [watchDir] }));
      await c2.waitFor((m) => m.type === "subscribed");

      const shared = await apiCall(base, "watch/status");
      expect(shared.data.activeWatchers).toBe(1);

      // Noise writes should be ignored.
      fs.writeFileSync(path.join(watchDir, ".fm-drop-test.tmp"), "temp");
      fs.writeFileSync(path.join(watchDir, ".DS_Store"), "meta");
      await Bun.sleep(WATCH_DEBOUNCE_MS + 180);
      expect(c1.messages.filter((m) => m.type === "changed").length).toBe(0);

      // Rapid real edits should coalesce into a single changed event per dir.
      for (let i = 0; i < 5; i++) {
        fs.writeFileSync(path.join(watchDir, `file-${i}.txt`), `v${i}`);
      }
      const changed1 = await c1.waitFor((m) => m.type === "changed");
      const changed2 = await c2.waitFor((m) => m.type === "changed");
      expect(changed1.path).toBe(watchDir);
      expect(typeof changed1.ts).toBe("number");
      expect(changed2.path).toBe(watchDir);

      await Bun.sleep(WATCH_DEBOUNCE_MS + 150);
      expect(c1.messages.filter((m) => m.type === "changed").length).toBe(1);

      // Disconnecting one client keeps the shared watcher active.
      await c1.close();
      c1 = null;
      await Bun.sleep(60);
      expect((await apiCall(base, "watch/status")).data.activeWatchers).toBe(1);

      // Disconnecting the last client tears down the OS watcher.
      await c2.close();
      c2 = null;
      await Bun.sleep(60);
      expect((await apiCall(base, "watch/status")).data.activeWatchers).toBe(0);
    } finally {
      if (c1) await c1.close();
      if (c2) await c2.close();
      server.stop(true);
    }
  });

  test("caps watched directories per client at MAX_WATCH_DIRS_PER_CLIENT and disposes cleanly", async () => {
    const home = makeTempDir("fm-watch-cap-");
    const dirs: string[] = [];
    for (let i = 0; i < MAX_WATCH_DIRS_PER_CLIENT + 2; i++) {
      const d = path.join(home, `dir-${i}`);
      fs.mkdirSync(d);
      dirs.push(d);
    }
    const ctx = createContext({ home, dataDir: path.join(home, ".data") });
    const hub = createWatchHub(ctx);
    const sent: any[] = [];
    const client = hub.attach({ send: (t) => sent.push(JSON.parse(t)) });

    await hub.handleMessage(
      client,
      JSON.stringify({ type: "subscribe", paths: dirs }),
    );
    expect(hub.activeWatchers()).toBe(MAX_WATCH_DIRS_PER_CLIENT);
    expect(sent.at(-1)?.paths.length).toBe(MAX_WATCH_DIRS_PER_CLIENT);

    for (const dispose of ctx.disposers.splice(0)) dispose();
    expect(hub.activeWatchers()).toBe(0);
  });
});

describe("fmPaneGit", () => {
  test("parseGitPorcelain parses branch ahead/behind, renames, badges, and dirtyDirs", () => {
    const ctx = createContext({
      platform: "darwin",
      home: "/tmp/demo",
      dataDir: "/tmp/demo/.data",
    });
    const out = [
      "## feat/live-watch...origin/feat/live-watch [ahead 2, behind 1]",
      " M src/app.ts",
      "A  src/new/added.ts",
      " D obsolete.txt",
      "R  old.md -> docs/renamed.md",
      "?? untracked/note.txt",
      "!! ignored.log",
    ].join("\n");
    const parsed = parseGitPorcelain(ctx, "/tmp/repo", out);
    expect(parsed.branch).toBe("feat/live-watch");
    expect(parsed.ahead).toBe(2);
    expect(parsed.behind).toBe(1);
    expect(parsed.fileStatuses).toEqual({
      "/tmp/repo/src/app.ts": "M",
      "/tmp/repo/src/new/added.ts": "A",
      "/tmp/repo/obsolete.txt": "D",
      "/tmp/repo/docs/renamed.md": "R",
      "/tmp/repo/untracked/note.txt": "?",
    });
    expect(parsed.dirtyDirs).toEqual([
      "/tmp/repo/docs",
      "/tmp/repo/src",
      "/tmp/repo/src/new",
      "/tmp/repo/untracked",
    ]);

    const detached = parseGitPorcelain(
      ctx,
      "/tmp/repo",
      "## HEAD (no branch)\n",
    );
    expect(detached.branch).toBe("HEAD");
    expect(detached.ahead).toBe(0);
    expect(detached.behind).toBe(0);

    const unborn = parseGitPorcelain(
      ctx,
      "/tmp/repo",
      "## No commits yet on main\n",
    );
    expect(unborn.branch).toBe("main");
  });

  test("pane/git-status handles non-git folders, real repos, nested dirty dirs, and TTL cache", async () => {
    const home = makeTempDir("fm-git-home-");
    const plain = path.join(home, "plain");
    const repo = path.join(home, "repo");
    fs.mkdirSync(plain);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;

    try {
      const bad = await apiCall(base, "pane/git-status", {});
      expect(bad.status).toBe(400);

      const nonRepo = await apiCall(base, "pane/git-status", { path: plain });
      expect(nonRepo.status).toBe(200);
      expect(nonRepo.data).toMatchObject({
        ok: true,
        inRepo: false,
        root: null,
        branch: null,
        ahead: 0,
        behind: 0,
        fileStatuses: {},
        dirtyDirs: [],
      });

      // Initialize real temp git repo.
      runGit(repo, ["init", "-b", "main"]);
      fs.writeFileSync(path.join(repo, "README.md"), "# Demo\n");
      fs.writeFileSync(
        path.join(repo, "src", "index.ts"),
        "export const a = 1;\n",
      );
      fs.writeFileSync(path.join(repo, "remove.txt"), "bye\n");
      runGit(repo, ["add", "."]);
      runGit(repo, ["commit", "-m", "initial"]);

      // Create mixed statuses.
      fs.writeFileSync(
        path.join(repo, "src", "index.ts"),
        "export const a = 222; // modified\n",
      );
      fs.writeFileSync(path.join(repo, "added.ts"), "export const b = 1;\n");
      runGit(repo, ["add", "added.ts"]);
      fs.unlinkSync(path.join(repo, "remove.txt"));
      fs.writeFileSync(path.join(repo, "notes.txt"), "untracked\n");

      const first = await apiCall(base, "pane/git-status", { path: repo });
      expect(first.status).toBe(200);
      expect(first.data.inRepo).toBe(true);
      expect(first.data.branch).toBe("main");
      expect(first.data.fileStatuses[path.join(repo, "src", "index.ts")]).toBe(
        "M",
      );
      expect(first.data.fileStatuses[path.join(repo, "added.ts")]).toBe("A");
      expect(first.data.fileStatuses[path.join(repo, "remove.txt")]).toBe("D");
      expect(first.data.fileStatuses[path.join(repo, "notes.txt")]).toBe("?");
      expect(
        first.data.fileStatuses[path.join(repo, "README.md")],
      ).toBeUndefined();
      expect(first.data.dirtyDirs).toContain(path.join(repo, "src"));

      // Within the 2s TTL window, a newly created file should not appear until force/expiry.
      fs.writeFileSync(path.join(repo, "later.txt"), "wait");
      const cached = await apiCall(base, "pane/git-status", { path: repo });
      expect(
        cached.data.fileStatuses[path.join(repo, "later.txt")],
      ).toBeUndefined();

      // force: true bypasses the cache.
      const fresh = await apiCall(base, "pane/git-status", {
        path: repo,
        force: true,
      });
      expect(fresh.data.fileStatuses[path.join(repo, "later.txt")]).toBe("?");

      // Direct handler call works on subdirectory too.
      const sub = await paneGitStatus(server.context, {
        path: path.join(repo, "src"),
      });
      expect(sub.inRepo).toBe(true);
      expect(sub.branch).toBe("main");
    } finally {
      server.stop(true);
    }
  });
});

describe("liveWatchGit UI module", () => {
  test("formats branch pills, builds watch URL, checks idle guard, and decorates rows", async () => {
    const { JSDOM } = await import("jsdom");
    const dom = new JSDOM(
      `<!doctype html><html><body><div id="list"><div class="row" data-key="/r/a.ts" data-is-dir="0"><span class="c-name"><span class="name-text">a.ts</span></span></div><div class="row is-folder" data-key="/r/src" data-is-dir="1"><span class="c-name"><span class="name-text">src</span></span></div><div class="row" data-key="/r/clean.ts" data-is-dir="0"><span class="c-name"><span class="name-text">clean.ts</span></span></div></div></body></html>`,
      { url: "http://127.0.0.1:4321/" },
    );
    const prevDoc = (globalThis as any).document;
    const prevWin = (globalThis as any).window;
    const prevLoc = (globalThis as any).location;
    const prevEl = (globalThis as any).Element;
    const prevNode = (globalThis as any).Node;
    (globalThis as any).document = dom.window.document;
    (globalThis as any).window = dom.window;
    (globalThis as any).location = dom.window.location;
    (globalThis as any).Element = dom.window.Element;
    (globalThis as any).Node = dom.window.Node;

    try {
      const uiMod =
        await import("../resources/file_manager/ui/liveWatchGit.js");
      const { state } = await import("../resources/file_manager/ui/state.js");

      expect(uiMod.watchUrl("127.0.0.1:4321", "abc")).toBe(
        "ws://127.0.0.1:4321/ws/watch?token=abc",
      );
      expect(
        uiMod.formatBranchPill({
          inRepo: false,
          branch: null,
          ahead: 0,
          behind: 0,
        }),
      ).toBe("");
      expect(
        uiMod.formatBranchPill({
          inRepo: true,
          branch: "main",
          ahead: 0,
          behind: 0,
        }),
      ).toBe("⎇ main");
      expect(
        uiMod.formatBranchPill({
          inRepo: true,
          branch: "dev",
          ahead: 2,
          behind: 1,
        }),
      ).toBe("⎇ dev ↑2 ↓1");

      state.busy = 0;
      expect(uiMod.isSafeToRefresh()).toBe(true);
      state.busy = 1;
      expect(uiMod.isSafeToRefresh()).toBe(false);
      state.busy = 0;

      const rename = dom.window.document.createElement("input");
      rename.className = "rename-input";
      dom.window.document.body.append(rename);
      expect(uiMod.isSafeToRefresh()).toBe(false);
      rename.remove();
      expect(uiMod.isSafeToRefresh()).toBe(true);

      const modal = dom.window.document.createElement("div");
      modal.className = "modal-backdrop";
      dom.window.document.body.append(modal);
      expect(uiMod.isSafeToRefresh()).toBe(false);
      modal.remove();

      const listEl = dom.window.document.getElementById("list")!;
      uiMod.decorateRows(listEl, {
        inRepo: true,
        fileStatuses: { "/r/a.ts": "M" },
        dirtyDirs: ["/r/src"],
      });
      expect(
        listEl.querySelector('[data-key="/r/a.ts"] .fm-git-badge')?.textContent,
      ).toBe("M");
      expect(
        listEl.querySelector('[data-key="/r/src"] .fm-git-dirty-dot'),
      ).not.toBeNull();
      expect(
        listEl.querySelector('[data-key="/r/clean.ts"] .fm-git-badge'),
      ).toBeNull();

      // Re-decorating with clean status removes stale badges.
      uiMod.decorateRows(listEl, {
        inRepo: true,
        fileStatuses: {},
        dirtyDirs: [],
      });
      expect(listEl.querySelector(".fm-git-badge")).toBeNull();
      expect(listEl.querySelector(".fm-git-dirty-dot")).toBeNull();
    } finally {
      (globalThis as any).document = prevDoc;
      (globalThis as any).window = prevWin;
      (globalThis as any).location = prevLoc;
      (globalThis as any).Element = prevEl;
      (globalThis as any).Node = prevNode;
      dom.window.close();
    }
  });

  test("toolbar.js imports and invokes initLiveWatchGit()", () => {
    const toolbarSrc = fs.readFileSync(
      path.join(
        import.meta.dir,
        "..",
        "resources",
        "file_manager",
        "ui",
        "toolbar.js",
      ),
      "utf8",
    );
    expect(toolbarSrc).toContain(
      'import { initLiveWatchGit } from "./liveWatchGit.js";',
    );
    expect(toolbarSrc).toContain("initLiveWatchGit();");
  });
});
