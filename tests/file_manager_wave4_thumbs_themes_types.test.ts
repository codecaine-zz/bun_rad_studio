import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { createContext } from "../src/features/filemanager/fmCore";
import {
  isVideoThumbName,
  videoThumbnailFor,
} from "../src/features/filemanager/fmQuickLook";
import { startFileManagerServer } from "../src/features/filemanager/fmServer";

const ROOT = join(import.meta.dir, "..");
const UI = join(ROOT, "resources", "file_manager", "ui");
const ONE_PX_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("Track 5A: persistent video poster thumbnails", () => {
  const work = mkdtempSync(join(tmpdir(), "fm-wave4-vid-"));
  const home = join(work, "home");
  const dataDir = join(work, "data");
  const binDir = join(work, "bin");
  const videoFile = join(home, "clip.mp4");
  const countFile = join(work, "ffmpeg-count.txt");
  let server: ReturnType<typeof startFileManagerServer>;
  let baseUrl = "";

  beforeAll(() => {
    mkdirSync(home, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(videoFile, Buffer.alloc(1024, 0x11));
    writeFileSync(countFile, "");
    if (process.platform !== "win32") {
      const fakeFfmpeg = join(binDir, "ffmpeg");
      writeFileSync(
        fakeFfmpeg,
        `#!/bin/sh
echo x >> "${countFile}"
out=""
for arg in "$@"; do out="$arg"; done
printf '%s' '${ONE_PX_PNG.toString("base64")}' | base64 -d > "$out" 2>/dev/null || printf '%s' '${ONE_PX_PNG.toString("base64")}' | base64 -D > "$out"
exit 0
`,
      );
      chmodSync(fakeFfmpeg, 0o755);
    }
    const ctx = createContext({
      home,
      dataDir,
      toolDirs: [binDir],
    });
    server = startFileManagerServer({
      port: 0,
      token: "wave4-token",
      context: ctx,
    });
    baseUrl = `http://127.0.0.1:${server.port}`;
  });

  afterAll(() => {
    server?.stop(true);
    rmSync(work, { recursive: true, force: true });
  });

  test("recognizes video extensions and caches poster PNG in dataDir/thumb-cache", async () => {
    expect(isVideoThumbName("demo.mp4")).toBe(true);
    expect(isVideoThumbName("movie.MKV")).toBe(true);
    expect(isVideoThumbName("clip.webm")).toBe(true);
    expect(isVideoThumbName("notes.txt")).toBe(false);

    if (process.platform === "win32") return;
    const ctx = createContext({ home, dataDir, toolDirs: [binDir] });
    const first = await videoThumbnailFor(ctx, videoFile);
    expect(first).toBeTruthy();
    expect(first!.startsWith(join(dataDir, "thumb-cache"))).toBe(true);
    expect(existsSync(first!)).toBe(true);
    expect(
      readdirSync(join(dataDir, "thumb-cache")).filter((n) =>
        n.endsWith(".png"),
      ).length,
    ).toBe(1);

    const callsAfterFirst = readFileSync(countFile, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean).length;
    expect(callsAfterFirst).toBe(1);

    // Second call hits the persistent disk cache without spawning ffmpeg again.
    const second = await videoThumbnailFor(ctx, videoFile);
    expect(second).toBe(first);
    const callsAfterSecond = readFileSync(countFile, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean).length;
    expect(callsAfterSecond).toBe(1);

    // /api/raw?path=...&thumb=1 serves the cached video poster PNG.
    const res = await fetch(
      `${baseUrl}/api/raw?path=${encodeURIComponent(videoFile)}&thumb=1&token=wave4-token`,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });
});

describe("Track 5A: Icons view video badge & live font glyph previews + Quick Look glyph map", () => {
  const GLOBALS = [
    "document",
    "window",
    "Node",
    "Element",
    "Event",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLButtonElement",
    "FontFace",
    "IntersectionObserver",
    "location",
  ] as const;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  let dom: JSDOM;
  let win: any;
  let doc: any;
  let state: any;
  let right: any;
  let iconThumbs: any;
  let addedFaces: any[] = [];
  let deletedFaces: any[] = [];

  beforeAll(async () => {
    dom = new JSDOM(`<!doctype html><html><body></body></html>`, {
      url: "http://127.0.0.1:4321/",
    });
    win = dom.window;
    doc = win.document;
    addedFaces = [];
    deletedFaces = [];
    Object.defineProperty(doc, "fonts", {
      value: {
        add(face: any) {
          addedFaces.push(face);
        },
        delete(face: any) {
          deletedFaces.push(face);
        },
      },
      configurable: true,
    });
    const g = globalThis as any;
    for (const k of GLOBALS)
      saved.set(k, Object.getOwnPropertyDescriptor(g, k));
    for (const k of GLOBALS) {
      if (k === "FontFace" || k === "IntersectionObserver") continue;
      Object.defineProperty(g, k, {
        value: win[k],
        configurable: true,
        writable: true,
      });
    }
    delete g.IntersectionObserver;
    Object.defineProperty(g, "FontFace", {
      value: class {
        family: string;
        source: string;
        constructor(family: string, source: string) {
          this.family = family;
          this.source = source;
        }
        async load() {
          return this;
        }
      },
      configurable: true,
      writable: true,
    });

    state = (await import("../resources/file_manager/ui/state.js")).state;
    right = (await import("../resources/file_manager/ui/pane.js")).right;
    iconThumbs = await import("../resources/file_manager/ui/iconThumbs.js");
  });

  afterAll(() => {
    iconThumbs?.resetThumbCache();
    win?.close();
    const g = globalThis as any;
    for (const k of GLOBALS) {
      const desc = saved.get(k);
      if (desc) Object.defineProperty(g, k, desc);
      else delete g[k];
    }
  });

  test("marks video & font extensions eligible and mounts ▶ badge and Aa font tile with 48-entry LRU", async () => {
    iconThumbs.resetThumbCache();
    state.settings.view = "icons";
    const fakePane = {
      side: "right",
      location: { kind: "folder", path: "/tmp/demo" },
    };
    const vid = {
      name: "demo.mp4",
      path: "/tmp/demo/demo.mp4",
      isDir: false,
      size: 4096,
      mtimeMs: 1000,
    };
    const font = {
      name: "StudioSans.ttf",
      path: "/tmp/demo/StudioSans.ttf",
      isDir: false,
      size: 8192,
      mtimeMs: 2000,
    };
    expect(iconThumbs.isThumbEligible(vid, fakePane)).toBe(true);
    expect(iconThumbs.isThumbEligible(font, fakePane)).toBe(true);
    expect(iconThumbs.MAX_THUMB_FONTS).toBe(48);

    const wrap = doc.createElement("div");
    const container = doc.createElement("div");
    wrap.append(container);
    doc.body.append(wrap);

    for (const e of [vid, font]) {
      const row = doc.createElement("div");
      row.className = "row";
      row.dataset.key = e.path;
      const icon = doc.createElement("span");
      icon.className = "c-icon";
      row.append(icon);
      container.append(row);
    }

    iconThumbs.observeIconThumbs(fakePane, container, wrap, [vid, font], {
      reset: true,
    });
    await sleep(25);

    const vidImg = container.querySelector(
      '.row[data-key="/tmp/demo/demo.mp4"] img.fm-icon-thumb',
    );
    expect(vidImg).not.toBeNull();
    vidImg.dispatchEvent(new win.Event("load"));
    const badge = container.querySelector(
      '.row[data-key="/tmp/demo/demo.mp4"] .fm-video-thumb-badge',
    );
    expect(badge?.textContent).toBe("▶");

    const fontTile = container.querySelector(
      '.row[data-key="/tmp/demo/StudioSans.ttf"] .fm-font-thumb',
    );
    expect(fontTile).not.toBeNull();
    expect(fontTile.querySelector(".fm-font-thumb-glyph")?.textContent).toBe(
      "Aa",
    );
    expect(fontTile.querySelector(".fm-font-thumb-tag")?.textContent).toBe(
      "TTF",
    );
    expect(addedFaces.length).toBeGreaterThanOrEqual(1);

    // Load 50 more unique fonts to verify 48-entry LRU eviction deletes oldest faces.
    const extraFonts = Array.from({ length: 50 }, (_, i) => ({
      name: `Font${i}.woff2`,
      path: `/tmp/demo/Font${i}.woff2`,
      isDir: false,
      size: 1024 + i,
      mtimeMs: 3000 + i,
    }));
    for (const f of extraFonts) {
      const row = doc.createElement("div");
      row.className = "row";
      row.dataset.key = f.path;
      const icon = doc.createElement("span");
      icon.className = "c-icon";
      row.append(icon);
      container.append(row);
    }
    iconThumbs.observeIconThumbs(fakePane, container, wrap, extraFonts);
    await sleep(80);
    expect(deletedFaces.length).toBeGreaterThanOrEqual(3);

    // Quick Look font specimen renders interactive glyph map buttons & styles.
    const qlFmtSrc = readFileSync(join(UI, "quicklookFormat.js"), "utf8");
    expect(qlFmtSrc).toContain("ql-font-glyph-grid");
    expect(qlFmtSrc).toContain("ql-font-glyph-btn");
    expect(qlFmtSrc).toContain("Glyph map inspector");

    const viewsCss = readFileSync(join(UI, "views.css"), "utf8");
    expect(viewsCss).toContain(".fm-video-thumb-badge");
    expect(viewsCss).toContain(".fm-font-thumb");

    iconThumbs.clearIconThumbs(fakePane);
    wrap.remove();
  });
});

describe("Track 5B & Track 6: chunk sizes, zero-load cached named theme boot, and 0 checkJs baseline", () => {
  test("themes.js and atmosphereFx.js are chunked into lazy modules", () => {
    const lineCount = (name: string) =>
      readFileSync(join(UI, name), "utf8").split("\n").length;

    expect(lineCount("themes.js")).toBeLessThan(12_500);
    expect(lineCount("themeDialogsLazy.js")).toBeGreaterThan(5_000);
    expect(lineCount("atmosphereFx.js")).toBeLessThan(1_600);
    expect(lineCount("atmosphereShaders.js")).toBeGreaterThan(2_000);
    expect(lineCount("atmosphereDialog.js")).toBeGreaterThan(1_000);
  });

  test("themesBoot.js paints complete cached named theme + effects CSS without importing themes.js", async () => {
    const prevDoc = (globalThis as any).document;
    const prevStorage = (globalThis as any).localStorage;
    const attrs = new Map<string, string>();
    const styles: Record<string, string> = {};
    const headChildren: any[] = [];
    const root: any = {
      dataset: {},
      attributes: [],
      setAttribute(k: string, v: string) {
        attrs.set(k, v);
        if (k.startsWith("data-")) {
          const camel = k
            .slice(5)
            .replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          this.dataset[camel] = v;
        }
      },
      getAttribute(k: string) {
        return attrs.get(k) ?? null;
      },
      removeAttribute(k: string) {
        attrs.delete(k);
      },
      style: {
        setProperty(k: string, v: string) {
          styles[k] = v;
        },
        getPropertyValue(k: string) {
          return styles[k] ?? "";
        },
        removeProperty(k: string) {
          delete styles[k];
        },
      },
    };
    const store = new Map<string, string>();
    (globalThis as any).document = {
      documentElement: root,
      head: { append: (el: any) => headChildren.push(el) },
      createElement: (tag: string) => ({
        tagName: tag.toUpperCase(),
        id: "",
        textContent: "",
        attrs: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
      }),
      getElementById: () => null,
      querySelector: () => null,
    };
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };

    try {
      const bootUrl = new URL(
        "../resources/file_manager/ui/themesBoot.js?wave4cache=1",
        import.meta.url,
      ).href;
      const themesBoot = await import(bootUrl);
      const { state } = await import("../resources/file_manager/ui/state.js");
      const prevSettings = state.settings;
      state.settings = {
        palette: "ccfm_xdr_oled_slate",
        theme: "dark",
        themeFxOff: false,
      } as unknown as typeof state.settings;
      try {
        store.set(
          themesBoot.BOOT_PALETTE_CACHE_KEY,
          JSON.stringify({
            complete: true,
            key: "ccfm_xdr_oled_slate",
            name: "XDR OLED Carbon Slate",
            scheme: "dark",
            vars: { bg: "#000000", text: "#f4f8ff", accent: "#38bdf8" },
            effects: {
              css: "--fx-glow-color: #38bdf8;",
              customCss: "",
              attrs: { "data-fx-border": "rim" },
              tier: "ultra",
              fxMode: "on",
            },
            needsJsRuntime: false,
          }),
        );

        const appliedName = await themesBoot.applyPalette(
          "ccfm_xdr_oled_slate",
        );
        expect(appliedName).toBe("XDR OLED Carbon Slate");
        expect(themesBoot.isThemesLoaded()).toBe(false);
        expect(root.dataset.palette).toBe("ccfm_xdr_oled_slate");
        expect(styles["--bg"]).toBe("#000000");
        expect(attrs.get("data-fx-border")).toBe("rim");
        expect(attrs.get("data-fx-tier")).toBe("ultra");
        expect(headChildren.some((el) => el.id === "fm-theme-effects")).toBe(
          true,
        );
      } finally {
        state.settings = prevSettings;
      }
    } finally {
      (globalThis as any).document = prevDoc;
      (globalThis as any).localStorage = prevStorage;
    }
  });

  test("scripts/typecheck_ui_baseline.json is locked at 0 errors", () => {
    const baseline = JSON.parse(
      readFileSync(join(ROOT, "scripts", "typecheck_ui_baseline.json"), "utf8"),
    );
    expect(baseline).toEqual({ total: 0, files: {} });
  });
});
