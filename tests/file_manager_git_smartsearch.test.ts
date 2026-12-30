import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { clearPaneGitCache } from "../src/features/filemanager/fmPaneGit";
import { isValidBranchRef } from "../src/features/filemanager/fmGitActions";
import {
  API_OPERATIONS,
  startFileManagerServer,
} from "../src/features/filemanager/fmServer";

const TOKEN = "test-git-smartsearch-token";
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

function initRepo(dir: string, branch = "main"): void {
  fs.mkdirSync(dir, { recursive: true });
  runGit(dir, ["init", "-b", branch]);
  runGit(dir, ["config", "user.name", "Demo User"]);
  runGit(dir, ["config", "user.email", "demo@example.com"]);
}

afterEach(() => {
  clearPaneGitCache();
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Git actions & Smart Search backend RPCs", () => {
  test("API_OPERATIONS registers all new endpoints", () => {
    expect(API_OPERATIONS).toContain("pane/git-diff");
    expect(API_OPERATIONS).toContain("pane/git-branches");
    expect(API_OPERATIONS).toContain("pane/git-action");
    expect(API_OPERATIONS).toContain("search/contents");
    expect(API_OPERATIONS).toContain("smartfolder/run");
  });

  test("isValidBranchRef rejects flag-like, empty, whitespace, and malformed refs", () => {
    expect(isValidBranchRef("main")).toBe(true);
    expect(isValidBranchRef("feat/git-actions")).toBe(true);
    expect(isValidBranchRef("release_1.2")).toBe(true);
    expect(isValidBranchRef("")).toBe(false);
    expect(isValidBranchRef("-b")).toBe(false);
    expect(isValidBranchRef("--force")).toBe(false);
    expect(isValidBranchRef("bad branch")).toBe(false);
    expect(isValidBranchRef("bad\nbranch")).toBe(false);
    expect(isValidBranchRef("bad\x00branch")).toBe(false);
    expect(isValidBranchRef("a..b")).toBe(false);
    expect(isValidBranchRef("main.lock")).toBe(false);
    expect(isValidBranchRef(null)).toBe(false);
  });

  test("pane/git-diff handles non-repo, modified, untracked text, untracked binary, and 256 KB cap", async () => {
    const home = makeTempDir("fm-git-diff-");
    const plain = path.join(home, "plain");
    const repo = path.join(home, "repo");
    fs.mkdirSync(plain, { recursive: true });
    initRepo(repo, "main");

    const tracked = path.join(repo, "notes.txt");
    fs.writeFileSync(tracked, "line1\nline2\nline3\n");
    const flagFile = path.join(repo, "-dash.txt");
    fs.writeFileSync(flagFile, "safe\n");
    runGit(repo, ["add", "--", "notes.txt", "-dash.txt"]);
    runGit(repo, ["commit", "-m", "init"]);

    fs.writeFileSync(tracked, "line1\nchanged\nline3\nextra\n");
    fs.writeFileSync(flagFile, "safe-edited\n");
    const untracked = path.join(repo, "new.txt");
    fs.writeFileSync(untracked, "alpha\nbeta\n");
    const binFile = path.join(repo, "blob.bin");
    fs.writeFileSync(binFile, Buffer.from([0x89, 0x50, 0x00, 0x4e, 0x47]));
    const huge = path.join(repo, "huge.txt");
    fs.writeFileSync(huge, "0123456789abcdef\n".repeat(20_000));

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;

    try {
      const nonRepo = await apiCall(base, "pane/git-diff", { path: plain });
      expect(nonRepo.status).toBe(200);
      expect(nonRepo.data).toMatchObject({
        ok: true,
        inRepo: false,
        root: null,
        branch: null,
        status: "",
        diff: "",
        additions: 0,
        deletions: 0,
      });

      const mod = await apiCall(base, "pane/git-diff", { path: tracked });
      expect(mod.status).toBe(200);
      expect(mod.data.inRepo).toBe(true);
      expect(mod.data.branch).toBe("main");
      expect(mod.data.status).toBe("M");
      expect(mod.data.additions).toBe(2);
      expect(mod.data.deletions).toBe(1);
      expect(mod.data.diff).toContain("-line2");
      expect(mod.data.diff).toContain("+changed");
      expect(mod.data.diff).toContain("+extra");

      const dash = await apiCall(base, "pane/git-diff", { path: flagFile });
      expect(dash.status).toBe(200);
      expect(dash.data.status).toBe("M");
      expect(dash.data.diff).toContain("+safe-edited");

      const unt = await apiCall(base, "pane/git-diff", { path: untracked });
      expect(unt.status).toBe(200);
      expect(unt.data.status).toBe("?");
      expect(unt.data.diff).toContain("--- /dev/null");
      expect(unt.data.diff).toContain("+alpha");
      expect(unt.data.diff).toContain("+beta");
      expect(unt.data.additions).toBe(2);
      expect(unt.data.deletions).toBe(0);

      const bin = await apiCall(base, "pane/git-diff", { path: binFile });
      expect(bin.status).toBe(200);
      expect(bin.data.diff).toContain("Binary file");

      const capped = await apiCall(base, "pane/git-diff", { path: huge });
      expect(capped.status).toBe(200);
      expect(Buffer.byteLength(capped.data.diff, "utf8")).toBeLessThanOrEqual(
        256 * 1024,
      );
      expect(capped.data.diff).toContain("truncated");
    } finally {
      server.stop(true);
    }
  });

  test("pane/git-branches and pane/git-action stage, unstage, discard (confirmed), and checkout-branch", async () => {
    const home = makeTempDir("fm-git-action-");
    const repo = path.join(home, "repo");
    const unborn = path.join(home, "unborn");
    initRepo(repo, "main");
    initRepo(unborn, "main");

    const fileA = path.join(repo, "a.txt");
    fs.writeFileSync(fileA, "original\n");
    runGit(repo, ["add", "a.txt"]);
    runGit(repo, ["commit", "-m", "initial"]);
    runGit(repo, ["branch", "feature/demo"]);

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;

    try {
      const branches = await apiCall(base, "pane/git-branches", { path: repo });
      expect(branches.status).toBe(200);
      expect(branches.data.inRepo).toBe(true);
      expect(branches.data.current).toBe("main");
      expect(branches.data.branches).toContain("main");
      expect(branches.data.branches).toContain("feature/demo");

      // Edit fileA and test discard confirmation guard.
      fs.writeFileSync(fileA, "edited\n");
      const unconfirmed = await apiCall(base, "pane/git-action", {
        path: repo,
        paths: [fileA],
        action: "discard",
      });
      expect(unconfirmed.status).toBe(400);
      expect(fs.readFileSync(fileA, "utf8")).toBe("edited\n");

      // Stage then unstage.
      const staged = await apiCall(base, "pane/git-action", {
        path: repo,
        paths: [fileA],
        action: "stage",
      });
      expect(staged.status).toBe(200);
      const afterStage = await apiCall(base, "pane/git-status", {
        path: repo,
        force: true,
      });
      expect(afterStage.data.fileStatuses[fileA]).toBe("M");

      const unstaged = await apiCall(base, "pane/git-action", {
        path: repo,
        paths: [fileA],
        action: "unstage",
      });
      expect(unstaged.status).toBe(200);

      // Unborn repo unstage fallback (`git rm --cached`).
      const unbornFile = path.join(unborn, "first.txt");
      fs.writeFileSync(unbornFile, "hello\n");
      expect(
        (
          await apiCall(base, "pane/git-action", {
            path: unborn,
            paths: [unbornFile],
            action: "stage",
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await apiCall(base, "pane/git-action", {
            path: unborn,
            paths: [unbornFile],
            action: "unstage",
          })
        ).status,
      ).toBe(200);
      const unbornStatus = await apiCall(base, "pane/git-status", {
        path: unborn,
        force: true,
      });
      expect(unbornStatus.data.fileStatuses[unbornFile]).toBe("?");

      // Confirmed discard restores tracked content.
      const discarded = await apiCall(base, "pane/git-action", {
        path: repo,
        paths: [fileA],
        action: "discard",
        confirmed: true,
      });
      expect(discarded.status).toBe(200);
      expect(fs.readFileSync(fileA, "utf8")).toBe("original\n");

      // Branch checkout validation & success.
      const badRef = await apiCall(base, "pane/git-action", {
        path: repo,
        action: "checkout-branch",
        branch: "--detach",
      });
      expect(badRef.status).toBe(400);

      const switched = await apiCall(base, "pane/git-action", {
        path: repo,
        action: "checkout-branch",
        branch: "feature/demo",
      });
      expect(switched.status).toBe(200);
      const afterSwitch = await apiCall(base, "pane/git-branches", {
        path: repo,
      });
      expect(afterSwitch.data.current).toBe("feature/demo");
    } finally {
      server.stop(true);
    }
  });

  test("search/contents matches text, skips .git/node_modules/hidden/binary/>4MB, and caps at 200", async () => {
    const home = makeTempDir("fm-content-search-");
    const root = path.join(home, "proj");
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.mkdirSync(path.join(root, ".git"), { recursive: true });
    fs.mkdirSync(path.join(root, "node_modules", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(root, ".secret"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "src", "app.ts"),
      "line one\nconst target = 'MAGIC_TOKEN';\nline three\n",
    );
    fs.writeFileSync(path.join(root, ".git", "config"), "MAGIC_TOKEN\n");
    fs.writeFileSync(
      path.join(root, "node_modules", "pkg", "index.js"),
      "MAGIC_TOKEN\n",
    );
    fs.writeFileSync(path.join(root, ".secret", "hidden.txt"), "MAGIC_TOKEN\n");
    fs.writeFileSync(
      path.join(root, "bin.dat"),
      Buffer.concat([Buffer.from("MAGIC_TOKEN"), Buffer.from([0x00, 0x01])]),
    );
    fs.writeFileSync(
      path.join(root, "big.txt"),
      "MAGIC_TOKEN\n" + "x".repeat(4 * 1024 * 1024 + 1024),
    );

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;

    try {
      const res = await apiCall(base, "search/contents", {
        path: root,
        query: "magic_token",
      });
      expect(res.status).toBe(200);
      expect(res.data.mode).toBe("contents");
      expect(res.data.entries.length).toBe(1);
      expect(res.data.entries[0]).toMatchObject({
        name: "app.ts",
        isDir: false,
        folder: path.join(root, "src"),
        matchLine: 2,
      });
      expect(res.data.entries[0].matchSnippet).toContain("MAGIC_TOKEN");

      // showHidden includes .secret/hidden.txt, still skips .git and node_modules.
      const withHidden = await apiCall(base, "search/contents", {
        path: root,
        query: "MAGIC_TOKEN",
        showHidden: true,
      });
      expect(withHidden.data.entries.map((e: any) => e.name).sort()).toEqual([
        "app.ts",
        "hidden.txt",
      ]);

      // Max 200 cap test.
      const manyDir = path.join(home, "many");
      fs.mkdirSync(manyDir, { recursive: true });
      for (let i = 0; i < 205; i++) {
        fs.writeFileSync(path.join(manyDir, `f-${i}.txt`), "CAP_HIT\n");
      }
      const capped = await apiCall(base, "search/contents", {
        path: manyDir,
        query: "CAP_HIT",
        maxResults: 999,
      });
      expect(capped.status).toBe(200);
      expect(capped.data.entries.length).toBe(200);
      expect(capped.data.truncated).toBe(true);
    } finally {
      server.stop(true);
    }
  });

  test("smartfolder/run executes modified-today, large-files (minBytes override), git-dirty, and custom queries", async () => {
    const home = makeTempDir("fm-smartfolder-");
    const repo = path.join(home, "workspace");
    initRepo(repo, "main");

    const clean = path.join(repo, "clean.md");
    const oldFile = path.join(repo, "old.txt");
    const recentFile = path.join(repo, "recent.ts");
    const bigFile = path.join(repo, "big.bin");
    fs.writeFileSync(clean, "clean\n");
    fs.writeFileSync(oldFile, "old content\n");
    runGit(repo, ["add", "--", "clean.md", "old.txt"]);
    runGit(repo, ["commit", "-m", "init"]);

    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
    fs.utimesSync(oldFile, threeDaysAgo, threeDaysAgo);

    fs.writeFileSync(recentFile, "export const needle = 'FOUND_IT';\n");
    fs.writeFileSync(bigFile, "z".repeat(4096));

    const server = startFileManagerServer({
      token: TOKEN,
      context: { home, dataDir: path.join(home, ".data") },
    });
    const base = `http://127.0.0.1:${server.port}`;

    try {
      const today = await apiCall(base, "smartfolder/run", {
        path: repo,
        preset: "modified-today",
      });
      expect(today.status).toBe(200);
      expect(today.data.label).toBe("Modified Today");
      const todayNames = today.data.entries.map((e: any) => e.name);
      expect(todayNames).toContain("recent.ts");
      expect(todayNames).toContain("big.bin");
      expect(todayNames).not.toContain("old.txt");

      const large = await apiCall(base, "smartfolder/run", {
        path: repo,
        preset: "large-files",
        minBytes: 1024,
      });
      expect(large.status).toBe(200);
      expect(large.data.entries.map((e: any) => e.name)).toEqual(["big.bin"]);

      const dirty = await apiCall(base, "smartfolder/run", {
        path: repo,
        preset: "git-dirty",
      });
      expect(dirty.status).toBe(200);
      expect(dirty.data.label).toBe("Git Dirty Files");
      const dirtyNames = dirty.data.entries.map((e: any) => e.name).sort();
      expect(dirtyNames).toEqual(["big.bin", "recent.ts"]);
      expect(dirty.data.entries.every((e: any) => e.gitStatus === "?")).toBe(
        true,
      );

      const custom = await apiCall(base, "smartfolder/run", {
        path: repo,
        label: "TS Needles",
        query: "FOUND_IT",
        mode: "contents",
        ext: "ts",
      });
      expect(custom.status).toBe(200);
      expect(custom.data.label).toBe("TS Needles");
      expect(custom.data.entries.map((e: any) => e.name)).toEqual([
        "recent.ts",
      ]);
    } finally {
      server.stop(true);
    }
  });
});

describe("Git actions & Smart Search UI modules", () => {
  test("renderDiffView builds colored h() nodes, smartSearchUi mounts toggle and renders Smart Folders", async () => {
    const { JSDOM } = await import("jsdom");
    const dom = new JSDOM(
      `<!doctype html><html><body>
        <div id="addressbar">
          <div class="address-main"></div>
          <div class="search" role="search">
            <input id="search" type="search" />
            <button id="search-go" type="button">🔍</button>
          </div>
        </div>
        <nav id="sidebar"></nav>
        <div id="overlay"></div>
        <div id="live"></div>
        <div id="toasts"></div>
      </body></html>`,
      { url: "http://127.0.0.1:4321/" },
    );

    const prev = {
      document: (globalThis as any).document,
      window: (globalThis as any).window,
      location: (globalThis as any).location,
      Element: (globalThis as any).Element,
      HTMLElement: (globalThis as any).HTMLElement,
      HTMLInputElement: (globalThis as any).HTMLInputElement,
      Node: (globalThis as any).Node,
    };
    (globalThis as any).document = dom.window.document;
    (globalThis as any).window = dom.window;
    (globalThis as any).location = dom.window.location;
    (globalThis as any).Element = dom.window.Element;
    (globalThis as any).HTMLElement = dom.window.HTMLElement;
    (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
    (globalThis as any).Node = dom.window.Node;

    let prevLocation: any;
    let prevSmartFolders: any;
    let sharedState: any;
    try {
      const stateMod = await import("../resources/file_manager/ui/state.js");
      sharedState = stateMod.state;
      prevLocation = sharedState.location;
      prevSmartFolders = (sharedState.settings as any).smartFolders;
      sharedState.location = { kind: "folder", path: "/repo" };

      const { renderDiffView, gitMenuItemsForEntries } =
        await import("../resources/file_manager/ui/gitActionsUi.js");
      const diffEl = renderDiffView(
        {
          inRepo: true,
          branch: "main",
          additions: 1,
          deletions: 1,
          diff: "@@ -1,1 +1,1 @@\n-old\n+new\n",
        },
        { title: "app.ts" },
      );
      expect(diffEl.querySelector(".ql-diff-hunk")?.textContent).toContain(
        "@@ -1,1 +1,1 @@",
      );
      expect(diffEl.querySelector(".ql-diff-del")?.textContent).toBe("-old");
      expect(diffEl.querySelector(".ql-diff-add")?.textContent).toBe("+new");

      const menuItems = gitMenuItemsForEntries(
        [{ path: "/repo/a.ts", name: "a.ts" }],
        { gitStatus: { inRepo: true, root: "/repo" } },
      );
      const labels = menuItems.map((i: any) => i.label).filter(Boolean);
      expect(labels).toContain("Git: Stage");
      expect(labels).toContain("Git: Unstage");
      expect(labels).toContain("Git: Discard Changes…");

      const nonRepoItems = gitMenuItemsForEntries(
        [{ path: "/other/a.ts", name: "a.ts" }],
        { gitStatus: { inRepo: true, root: "/repo" } },
      );
      expect(nonRepoItems).toEqual([]);

      const liveMod =
        await import("../resources/file_manager/ui/liveWatchGit.js");
      expect(typeof liveMod.getPaneGitStatus).toBe("function");
      expect(typeof liveMod.refreshPaneGitStatus).toBe("function");

      const smartMod =
        await import("../resources/file_manager/ui/smartSearchUi.js");
      const { state } = await import("../resources/file_manager/ui/state.js");
      smartMod.wireSmartSearch();
      const modeBtn = dom.window.document.querySelector(
        "#addressbar .search .fm-search-mode-btn",
      ) as HTMLButtonElement;
      expect(modeBtn).not.toBeNull();
      expect(modeBtn.textContent).toBe("Name");
      modeBtn.click();
      expect(smartMod.getSearchMode()).toBe("contents");
      expect(modeBtn.textContent).toBe("Contents");
      smartMod.setSearchMode("name");

      (state.settings as any).smartFolders = [
        { id: "sf-1", label: "TODOs", query: "TODO", mode: "contents" },
      ];
      const section = smartMod.smartFoldersSection((opts: any) => {
        const b = dom.window.document.createElement("button");
        b.className = "side-item";
        b.textContent = opts.label;
        return b;
      });
      const sectionText = section.textContent || "";
      expect(sectionText).toContain("Smart Folders");
      expect(sectionText).toContain("Modified Today");
      expect(sectionText).toContain("Large Files (> 100 MB)");
      expect(sectionText).toContain("Git Dirty Files");
      expect(sectionText).toContain("TODOs");
    } finally {
      if (sharedState) {
        sharedState.location = prevLocation;
        if (prevSmartFolders === undefined) {
          delete (sharedState.settings as any).smartFolders;
        } else {
          (sharedState.settings as any).smartFolders = prevSmartFolders;
        }
      }
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
      dom.window.close();
    }
  });
});
