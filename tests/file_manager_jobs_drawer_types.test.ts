import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { JSDOM } from "jsdom";
import * as tsm from "typescript";

const ts: any = (tsm as any).default ?? tsm;
const ROOT = join(import.meta.dir, "..");
const UI = join(ROOT, "resources", "file_manager", "ui");

const OWNED_UI_FILES = [
  "types.js",
  "power.js",
  "toolbar.js",
  "quickbar.js",
  "atmosphereFx.js",
  "textInputs.js",
  "mediaMerge.js",
  "chrome.js",
  "mediacore.js",
  "terminal.js",
  "workspace.js",
  "findForm.js",
  "findRename.js",
  "codeCommands.js",
  "mediaStudio.js",
  "findUi.js",
  "imageStudio.js",
  "codeRun.js",
  "dialogs.js",
  "tabs.js",
  "codePreview.js",
  "findActions.js",
  "codeExplorer.js",
  "findAnalyze.js",
  "findInspector.js",
  "home.js",
  "sdview.js",
  "codeRunUi.js",
  "recents.js",
  "windowState.js",
  "code.js",
  "codeActions.js",
  "codePresetForm.js",
  "devDisk.js",
  "findResults.js",
  "keys.js",
  "marquee.js",
  "actions.js",
  "qr.js",
  "quicklookFormat.js",
  "subs.js",
  "typecheck.js",
  "vaultEncrypt.js",
  "jobsDrawer.js",
];

describe("Transfers / Jobs drawer (jobsDrawer.js)", () => {
  let prevWindow: any;
  let prevDocument: any;
  let prevNode: any;
  let prevHTMLElement: any;
  let prevHTMLInputElement: any;
  let prevHTMLTextAreaElement: any;
  let prevElement: any;
  let dom: JSDOM;
  let jobsMod: any;

  beforeEach(async () => {
    prevWindow = (globalThis as any).window;
    prevDocument = (globalThis as any).document;
    prevNode = (globalThis as any).Node;
    prevHTMLElement = (globalThis as any).HTMLElement;
    prevHTMLInputElement = (globalThis as any).HTMLInputElement;
    prevHTMLTextAreaElement = (globalThis as any).HTMLTextAreaElement;
    prevElement = (globalThis as any).Element;

    dom = new JSDOM(
      `<!doctype html><html><body>
        <footer id="status">
          <span id="status-left"></span>
          <span id="status-right">
            <button id="status-terminal" type="button" class="status-terminal">Terminal</button>
            <span id="status-views" role="group"></span>
          </span>
        </footer>
        <div id="live" class="sr-only" aria-live="polite"></div>
      </body></html>`,
      { url: "http://127.0.0.1:4321/" },
    );
    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    (globalThis as any).Node = dom.window.Node;
    (globalThis as any).HTMLElement = dom.window.HTMLElement;
    (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
    (globalThis as any).HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
    (globalThis as any).Element = dom.window.Element;

    jobsMod = await import("../resources/file_manager/ui/jobsDrawer.js");
  });

  afterEach(() => {
    dom?.window?.close();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).Node = prevNode;
    (globalThis as any).HTMLElement = prevHTMLElement;
    (globalThis as any).HTMLInputElement = prevHTMLInputElement;
    (globalThis as any).HTMLTextAreaElement = prevHTMLTextAreaElement;
    (globalThis as any).Element = prevElement;
  });

  test("formats throughput and ETA accurately", () => {
    expect(jobsMod.formatThroughput(0)).toBe("");
    expect(jobsMod.formatThroughput(-10)).toBe("");
    expect(jobsMod.formatThroughput(512)).toBe("512 B/s");
    expect(jobsMod.formatThroughput(1024 * 50)).toBe("50 KB/s");
    expect(jobsMod.formatThroughput(1024 * 1024 * 142)).toBe("142 MB/s");
    expect(jobsMod.formatThroughput(1024 * 1024 * 4.24)).toBe("4.2 MB/s");

    expect(jobsMod.formatEta(null)).toBe("");
    expect(jobsMod.formatEta(0)).toBe("");
    expect(jobsMod.formatEta(11.2)).toBe("12s");
    expect(jobsMod.formatEta(85)).toBe("1m 25s");
    expect(jobsMod.formatEta(3600 * 2 + 60 * 4)).toBe("2h 4m");
  });

  test("computes aggregate pill badge for idle and active transfers", () => {
    expect(jobsMod.formatAggregateBadge([], new Map(), 10_000).text).toBe(
      "⇅ Transfers",
    );

    const samples = new Map();
    const now = 20_000;
    const jobs = [
      {
        id: "j1",
        kind: "copy",
        title: "Copy photos",
        state: "running",
        total: 10,
        done: 5,
        startedAt: 10_000,
        progress: {
          measuring: false,
          bytesDone: 48 * 1024 * 1024,
          bytesTotal: 100 * 1024 * 1024,
          filesDone: 5,
          filesTotal: 10,
        },
      },
      {
        id: "j2",
        kind: "move",
        title: "Move archives",
        state: "running",
        total: 2,
        done: 1,
        startedAt: 10_000,
        progress: {
          measuring: false,
          bytesDone: 48 * 1024 * 1024,
          bytesTotal: 100 * 1024 * 1024,
          filesDone: 1,
          filesTotal: 2,
        },
      },
    ];
    const agg = jobsMod.formatAggregateBadge(jobs, samples, now);
    expect(agg.activeCount).toBe(2);
    expect(agg.pct).toBe(48);
    expect(agg.text).toContain("⇅ 2 running · 48%");
    expect(agg.text).toContain("MB/s");
  });

  test("mounts pill in #status-right, toggles non-blocking dialog, and dispatches cancel/retry/clear RPCs", async () => {
    const rpcCalls: Array<{ op: string; body: any }> = [];
    const announced: string[] = [];
    let jobsState: any[] = [
      {
        id: "active-1",
        kind: "copy",
        title: "Copy backup.zip",
        state: "running",
        current: "backup.zip",
        total: 1,
        done: 0,
        startedAt: Date.now() - 2000,
        retryable: true,
        progress: {
          measuring: false,
          bytesDone: 50 * 1024 * 1024,
          bytesTotal: 100 * 1024 * 1024,
          filesDone: 0,
          filesTotal: 1,
        },
      },
      {
        id: "indet-1",
        kind: "copy",
        title: "Measuring assets",
        state: "running",
        current: "Scanning…",
        total: 0,
        done: 0,
        startedAt: Date.now() - 1000,
        retryable: false,
        progress: {
          measuring: true,
          bytesDone: 0,
          bytesTotal: null,
          filesDone: 0,
          filesTotal: null,
        },
      },
      {
        id: "fail-1",
        kind: "move",
        title: "Move videos",
        state: "failed",
        current: "clip.mp4",
        total: 2,
        done: 1,
        startedAt: Date.now() - 5000,
        retryable: true,
        progress: {
          measuring: false,
          bytesDone: 10 * 1024 * 1024,
          bytesTotal: 20 * 1024 * 1024,
          filesDone: 1,
          filesTotal: 2,
        },
      },
    ];

    const ctrl = jobsMod.mountJobsDrawer({
      autoStart: false,
      pollMs: 60_000,
      idlePollMs: 60_000,
      announceFn: (msg: string) => announced.push(msg),
      callFn: async (op: string, body: any) => {
        rpcCalls.push({ op, body });
        if (op === "jobs/list") return { jobs: jobsState };
        if (op === "jobs/cancel") {
          jobsState = jobsState.map((j) =>
            j.id === body.id ? { ...j, state: "cancelled" } : j,
          );
          return { cancelled: true };
        }
        if (op === "jobs/retry") {
          return { job: { id: "retry-1" } };
        }
        if (op === "jobs/clear") {
          jobsState = jobsState.filter(
            (j) => j.state === "running" || j.state === "waiting",
          );
          return { removed: 1 };
        }
        return {};
      },
    });

    expect(ctrl).not.toBeNull();
    const pill = document.querySelector(".status-jobs-pill") as HTMLElement;
    const drawer = document.querySelector(".fm-jobs-drawer") as HTMLElement;
    expect(pill).toBeTruthy();
    expect(pill.classList.contains("status-terminal")).toBe(true);
    expect(pill.getAttribute("aria-haspopup")).toBe("dialog");
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    expect(drawer.getAttribute("role")).toBe("dialog");
    expect(drawer.getAttribute("aria-label")).toBe(
      "Transfers and background jobs",
    );
    expect(drawer.hidden).toBe(true);

    // Keep #status-right.firstElementChild free for serve-pill
    expect(document.getElementById("status-right")?.firstElementChild?.id).toBe(
      "status-terminal",
    );

    ctrl.open();
    await ctrl.refresh();
    expect(drawer.hidden).toBe(false);
    expect(pill.getAttribute("aria-expanded")).toBe("true");

    const activeProgress = drawer.querySelector(
      '[data-job-id="active-1"] progress.fm-job-progress',
    ) as HTMLProgressElement;
    const indetProgress = drawer.querySelector(
      '[data-job-id="indet-1"] progress.fm-job-progress',
    ) as HTMLProgressElement;
    expect(activeProgress).toBeTruthy();
    expect(indetProgress).toBeTruthy();
    expect(activeProgress.getAttribute("value")).not.toBeNull();
    expect(indetProgress.hasAttribute("value")).toBe(false); // indeterminate

    const cancelBtn = drawer.querySelector(
      '[data-job-id="active-1"] .fm-job-cancel',
    ) as HTMLButtonElement;
    expect(cancelBtn).toBeTruthy();
    cancelBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(
      rpcCalls.some((c) => c.op === "jobs/cancel" && c.body.id === "active-1"),
    ).toBe(true);
    expect(announced.some((m) => m.includes("Copy backup.zip"))).toBe(true);

    const retryBtn = drawer.querySelector(
      '[data-job-id="fail-1"] .fm-job-retry',
    ) as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();
    retryBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(
      rpcCalls.some((c) => c.op === "jobs/retry" && c.body.id === "fail-1"),
    ).toBe(true);

    const clearBtn = drawer.querySelector(
      ".fm-jobs-clear",
    ) as HTMLButtonElement;
    clearBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(rpcCalls.some((c) => c.op === "jobs/clear")).toBe(true);

    // Escape closes drawer when focused inside it
    drawer.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(drawer.hidden).toBe(true);
    expect(pill.getAttribute("aria-expanded")).toBe("false");

    ctrl.destroy();
  });

  test("CSS keeps webkit and moz progress pseudo-elements in separate rules with indeterminate animation", () => {
    const css = readFileSync(join(UI, "style.css"), "utf8");
    expect(css).toMatch(/\.fm-job-progress\s*\{[^}]*appearance:\s*none;/s);
    expect(css).toMatch(/\.fm-job-progress\s*\{[^}]*overflow:\s*clip;/s);
    expect(css).not.toMatch(/::-webkit-progress-value[^{]*::-moz-progress-bar/);
    expect(css).not.toMatch(/::-moz-progress-bar[^{]*::-webkit-progress-value/);
    expect(css).toContain(".fm-job-progress::-webkit-progress-value");
    expect(css).toContain(".fm-job-progress::-moz-progress-bar");
    expect(css).toContain(".fm-job-progress:indeterminate");
    expect(css).toContain("@keyframes fm-job-indeterminate");
  });
});

describe("Wave-3 UI checkJs zero-error burn-down", () => {
  test("all 43 owned modules plus jobsDrawer.js have 0 checkJs errors", () => {
    const configPath = join(ROOT, "tsconfig.ui.json");
    const cfg = ts.readConfigFile(configPath, ts.sys.readFile);
    expect(cfg.error).toBeUndefined();
    const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, ROOT);
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    const diags = ts.getPreEmitDiagnostics(program);
    const ownedSet = new Set(OWNED_UI_FILES);
    const ownedErrors: string[] = [];
    for (const d of diags) {
      if (!d.file) continue;
      const base = d.file.fileName.split(/[/\\]/).pop() ?? "";
      if (!ownedSet.has(base)) continue;
      const msg = ts.flattenDiagnosticMessageText(d.messageText, "\n");
      ownedErrors.push(`${base}: TS${d.code} ${msg}`);
    }
    expect(ownedErrors).toEqual([]);
  });
});
