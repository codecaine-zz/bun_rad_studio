import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { JSDOM } from "jsdom";

const UI = join(import.meta.dir, "..", "resources", "file_manager", "ui");

const GLOBALS = [
  "document",
  "window",
  "Node",
  "Element",
  "Event",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLButtonElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
  "MouseEvent",
  "KeyboardEvent",
  "IntersectionObserver",
  "ResizeObserver",
  "getComputedStyle",
  "location",
  "fetch",
] as const;

const saved = new Map<string, PropertyDescriptor | undefined>();
let win: any;
let doc: any;
let state: any;
let left: any;
let right: any;
let iconThumbs: any;
let dualTabs: any;
let dualMod: any;
let listMod: any;
let dndMod: any;
let menusMod: any;
let originalIO: any;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeEntry(name: string, overrides: Record<string, any> = {}) {
  return {
    name,
    path: `/tmp/demo/${name}`,
    isDir: false,
    size: 1024,
    mtimeMs: 1_700_000_000_000,
    label: "File",
    ...overrides,
  };
}

beforeAll(async () => {
  const html = readFileSync(join(UI, "..", "index.html"), "utf8")
    .replace(/__FM_TOKEN__/g, "test-token")
    .replace(/__FM_PLATFORM__/g, "darwin")
    .replace(/__FM_START__/g, "")
    .replace(/__FM_NONCE__/g, "n");
  const dom = new JSDOM(html, {
    url: "http://127.0.0.1:4321/",
    pretendToBeVisual: true,
  });
  win = dom.window;
  doc = win.document;

  const g = globalThis as any;
  for (const k of GLOBALS) saved.set(k, Object.getOwnPropertyDescriptor(g, k));
  for (const k of GLOBALS) {
    if (k === "IntersectionObserver" || k === "ResizeObserver" || k === "fetch")
      continue;
    const val = win[k];
    if (val === undefined) continue;
    Object.defineProperty(g, k, {
      value:
        typeof val === "function" && !/^[A-Z]/.test(k) ? val.bind(win) : val,
      configurable: true,
      writable: true,
    });
  }
  Object.defineProperty(g, "ResizeObserver", {
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(g, "fetch", {
    value: (url: string, init?: any) => {
      if (url === "/api/settings") {
        const body = init?.body ? JSON.parse(init.body) : {};
        return Promise.resolve(
          Response.json({
            ok: true,
            settings: { ...state.settings, ...(body.set ?? {}) },
          }),
        );
      }
      if (url === "/api/list") {
        const body = init?.body ? JSON.parse(init.body) : {};
        return Promise.resolve(
          Response.json({
            ok: true,
            path: body.path || "/tmp/demo",
            entries: [],
            total: 0,
            truncated: false,
          }),
        );
      }
      return Promise.resolve(Response.json({ ok: true }));
    },
    configurable: true,
    writable: true,
  });
  originalIO = g.IntersectionObserver;
  delete g.IntersectionObserver;

  state = (await import("../resources/file_manager/ui/state.js")).state;
  const paneMod = await import("../resources/file_manager/ui/pane.js");
  left = paneMod.left;
  right = paneMod.right;
  iconThumbs = await import("../resources/file_manager/ui/iconThumbs.js");
  dualTabs = await import("../resources/file_manager/ui/dualTabs.js");
  dualMod = await import("../resources/file_manager/ui/dual.js");
  listMod = await import("../resources/file_manager/ui/list.js");
  dndMod = await import("../resources/file_manager/ui/dnd.js");
  menusMod = await import("../resources/file_manager/ui/menus.js");

  state.home = "/tmp/demo";
  state.sep = "/";
  state.platform = "darwin";
  state.settings.view = "icons";
});

beforeEach(() => {
  const g = globalThis as any;
  delete g.IntersectionObserver;
  menusMod.closeMenu();
  iconThumbs.clearIconThumbs(left);
  iconThumbs.clearIconThumbs(right);
  iconThumbs.resetThumbCache();
  dualTabs.resetDualTabs();
  dndMod.endDrag();
  state.settings.view = "icons";
  state.settings.dualPath = "/tmp/demo";
  delete state.settings.dualSessionTabs;
  delete state.settings.dualActiveTabIndex;
  state.location = { kind: "folder", path: "/tmp/demo" };
  state.entries = [];
  state.search = null;
  right.location = { kind: "folder", path: "/tmp/demo" };
  right.entries = [];
  right.search = null;
  right.selection = new Set();
});

afterAll(() => {
  menusMod.closeMenu();
  dualTabs.resetDualTabs();
  iconThumbs.clearIconThumbs(left);
  iconThumbs.clearIconThumbs(right);
  iconThumbs.resetThumbCache();
  dndMod.endDrag();
  right.location = { kind: "folder", path: "" };
  right.entries = [];
  right.total = 0;
  right.search = null;
  right.selection = new Set();
  state.workspace = "files";
  state.location = { kind: "folder", path: "" };
  state.entries = [];
  state.search = null;
  delete state.settings.dualSessionTabs;
  delete state.settings.dualActiveTabIndex;
  delete state.settings.dualPath;
  win?.close?.();
  const g = globalThis as any;
  if (originalIO !== undefined) g.IntersectionObserver = originalIO;
  else delete g.IntersectionObserver;
  for (const k of GLOBALS) {
    const desc = saved.get(k);
    if (desc) Object.defineProperty(g, k, desc);
    else delete g[k];
  }
});

describe("Part A: live visual thumbnails in Icons view", () => {
  test("eligibility covers image extensions and pdf only in local Icons view", () => {
    const exts = [
      "png",
      "jpg",
      "jpeg",
      "gif",
      "webp",
      "bmp",
      "svg",
      "ico",
      "avif",
      "heic",
      "heif",
      "tif",
      "tiff",
      "pdf",
    ];
    for (const ext of exts) {
      expect(
        iconThumbs.isThumbEligible(makeEntry(`sample.${ext}`), right),
        ext,
      ).toBe(true);
      expect(
        iconThumbs.isThumbEligible(
          makeEntry(`UPPER.${ext.toUpperCase()}`),
          right,
        ),
        ext.toUpperCase(),
      ).toBe(true);
    }

    expect(iconThumbs.isThumbEligible(makeEntry("notes.txt"), right)).toBe(
      false,
    );
    expect(
      iconThumbs.isThumbEligible(
        makeEntry("folder.png", { isDir: true }),
        right,
      ),
    ).toBe(false);
    expect(
      iconThumbs.isThumbEligible(
        makeEntry("broken.png", { broken: true }),
        right,
      ),
    ).toBe(false);
    expect(
      iconThumbs.isThumbEligible(
        makeEntry("pic.png", { path: "archive:///tmp/a.zip!/pic.png" }),
        right,
      ),
    ).toBe(false);
    expect(
      iconThumbs.isThumbEligible(
        makeEntry("pic.png", { path: "remote://host/pic.png" }),
        right,
      ),
    ).toBe(false);

    // Not eligible outside icons view
    state.settings.view = "details";
    expect(iconThumbs.isThumbEligible(makeEntry("pic.png"), right)).toBe(false);

    // Not eligible in trash
    state.settings.view = "icons";
    const trashPane = { location: { kind: "trash" } };
    expect(iconThumbs.isThumbEligible(makeEntry("pic.png"), trashPane)).toBe(
      false,
    );
  });

  test("falls back gracefully without IntersectionObserver and creates lazy img without fetchpriority=low", () => {
    const entries = [
      makeEntry("cat.png"),
      makeEntry("doc.pdf"),
      makeEntry("readme.txt"),
    ];
    state.entries = entries;
    state.total = entries.length;
    listMod.renderList(left);

    const imgs = [...doc.querySelectorAll("#list img.fm-icon-thumb")];
    expect(imgs.length).toBe(2);
    for (const img of imgs) {
      expect(img.getAttribute("alt")).toBe("");
      expect(img.getAttribute("decoding")).toBe("async");
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.getAttribute("fetchpriority")).toBeNull();
      expect(img.getAttribute("src")).toContain("/api/raw?path=");
      expect(img.getAttribute("src")).toContain("&thumb=1");
    }

    // Switching away from icons view does not attach thumbnails
    state.settings.view = "details";
    listMod.renderList(left);
    expect(doc.querySelectorAll("#list img.fm-icon-thumb").length).toBe(0);
  });

  test("uses IntersectionObserver rooted at scroll wrapper with rootMargin 160px and enforces max-4 concurrency", () => {
    let ioCallback: ((records: any[]) => void) | null = null;
    let ioOpts: any = null;
    const observed: Element[] = [];
    (globalThis as any).IntersectionObserver = class {
      constructor(cb: any, opts: any) {
        ioCallback = cb;
        ioOpts = opts;
      }
      observe(el: Element) {
        observed.push(el);
      }
      unobserve() {}
      disconnect() {}
    };

    const wrap = doc.createElement("div");
    const container = doc.createElement("div");
    wrap.append(container);
    doc.body.append(wrap);

    const entries = Array.from({ length: 7 }, (_, i) =>
      makeEntry(`img-${i}.png`, { mtimeMs: 1000 + i, size: 100 + i }),
    );
    for (const e of entries) {
      const row = doc.createElement("div");
      row.className = "row";
      row.dataset.key = e.path;
      const icon = doc.createElement("span");
      icon.className = "c-icon";
      icon.textContent = "🖼️";
      row.append(icon);
      container.append(row);
    }

    const fakePane = {
      side: "right",
      location: { kind: "folder", path: "/tmp/demo" },
    };
    iconThumbs.observeIconThumbs(fakePane, container, wrap, entries, {
      reset: true,
    });

    expect(ioOpts?.root).toBe(wrap);
    expect(ioOpts?.rootMargin).toBe("160px");
    expect(observed.length).toBe(7);
    expect(container.querySelectorAll("img.fm-icon-thumb").length).toBe(0);

    // Trigger all 7 intersecting -> strictly 4 start concurrently
    ioCallback!(observed.map((target) => ({ isIntersecting: true, target })));
    const initialImgs = [...container.querySelectorAll("img.fm-icon-thumb")];
    expect(initialImgs.length).toBe(4);

    // Complete first image -> .has-thumb added, cache records "ok", 5th image starts (1 loaded + 4 in-flight = 5)
    initialImgs[0].dispatchEvent(new win.Event("load"));
    expect(initialImgs[0].parentElement.classList.contains("has-thumb")).toBe(
      true,
    );
    expect(iconThumbs.getThumbCacheState(entries[0])).toBe("ok");
    expect(container.querySelectorAll("img.fm-icon-thumb").length).toBe(5);
    expect(container.querySelectorAll(".has-thumb").length).toBe(1);

    // Error second image -> broken img removed, cache records "err", fallback kept, 6th starts (1 loaded + 4 in-flight = 5)
    const secondIcon = initialImgs[1].parentElement;
    initialImgs[1].dispatchEvent(new win.Event("error"));
    expect(secondIcon.querySelector("img.fm-icon-thumb")).toBeNull();
    expect(secondIcon.classList.contains("has-thumb")).toBe(false);
    expect(secondIcon.textContent).toBe("🖼️");
    expect(iconThumbs.getThumbCacheState(entries[1])).toBe("err");
    expect(container.querySelectorAll("img.fm-icon-thumb").length).toBe(5);

    // Re-observing the failed entry skips creating another <img>
    const failedIcon = container.querySelectorAll(".c-icon")[1];
    delete failedIcon.dataset.thumbKey;
    delete failedIcon.dataset.thumbQueued;
    iconThumbs.observeIconThumbs(fakePane, container, wrap, [entries[1]]);
    expect(failedIcon.querySelector("img.fm-icon-thumb")).toBeNull();

    // Cleanup
    iconThumbs.clearIconThumbs(fakePane);
    wrap.remove();
  });

  test("bounds LRU cache to 250 entries and evicts least-recently-used entry", () => {
    const wrap = doc.createElement("div");
    const container = doc.createElement("div");
    wrap.append(container);
    doc.body.append(wrap);
    const fakePane = {
      side: "right",
      location: { kind: "folder", path: "/tmp/demo" },
    };

    // Insert 255 entries and fire load on each so all enter LRU cache
    const entries = Array.from({ length: 255 }, (_, i) =>
      makeEntry(`lru-${i}.png`, { mtimeMs: 2000 + i, size: 500 + i }),
    );
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!;
      const row = doc.createElement("div");
      row.className = "row";
      row.dataset.key = e.path;
      const icon = doc.createElement("span");
      icon.className = "c-icon";
      row.append(icon);
      container.append(row);
      iconThumbs.observeIconThumbs(fakePane, container, wrap, [e], {
        reset: true,
      });
      const img = icon.querySelector("img.fm-icon-thumb");
      expect(img).not.toBeNull();
      img.dispatchEvent(new win.Event("load"));
      // Refresh entry 0 right before inserting entry 250 so entry 1 is evicted instead of 0
      if (i === 249) {
        expect(iconThumbs.getThumbCacheState(entries[0])).toBe("ok");
      }
    }

    // Entry 0 was refreshed, so it must still be cached
    expect(iconThumbs.getThumbCacheState(entries[0])).toBe("ok");
    // Entries 1..5 were the oldest unrefreshed entries and must have been evicted
    for (let i = 1; i <= 5; i++) {
      expect(iconThumbs.getThumbCacheState(entries[i])).toBeUndefined();
    }
    // Latest entry is cached
    expect(iconThumbs.getThumbCacheState(entries[254])).toBe("ok");

    iconThumbs.clearIconThumbs(fakePane);
    wrap.remove();
  });
});

describe("Part B: independent right-pane folder tabs in Dual view", () => {
  test("renders #dual-tabbar with ARIA tablist, + button outside tablist, and active underline CSS", async () => {
    const dualSrc = readFileSync(join(UI, "dual.js"), "utf8");
    const dualTabsSrc = readFileSync(join(UI, "dualTabs.js"), "utf8");
    const css = readFileSync(join(UI, "views.css"), "utf8");

    expect(dualSrc).not.toMatch(/\$\(\s*["']#dual-tabbar["']\s*\)/);
    expect(dualTabsSrc).not.toMatch(/\$\(\s*["']#dual-tabbar["']\s*\)/);
    expect(dualSrc).toMatch(/export\s*\{\s*openNewRightTab\s*\}/);
    expect(css).toMatch(/\.dual-tab-select\[aria-selected="true"\]::after/);
    expect(css).toMatch(/border-block-end:\s*3px\s+solid\s+var\(--accent\)/);

    state.workspace = "dual";
    dualMod.enterDual();
    await sleep(30);

    const dualPane = doc.getElementById("dual-pane");
    const tabbar = doc.getElementById("dual-tabbar");
    expect(tabbar).not.toBeNull();
    expect(dualPane.firstElementChild).toBe(tabbar);

    const tablist = tabbar.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();
    expect(tablist.getAttribute("aria-label")).toBe("Right pane folder tabs");

    const addBtn = tabbar.querySelector(".dual-tab-add");
    expect(addBtn).not.toBeNull();
    expect(tablist.contains(addBtn)).toBe(false);

    const tabBtns = [...tablist.querySelectorAll('button[role="tab"]')];
    expect(tabBtns.length).toBe(1);
    expect(tabBtns[0].getAttribute("aria-selected")).toBe("true");
  });

  test("supports open, switch, scrollIntoView, close via x and middle-click, and keeps >= 1 tab", async () => {
    const scrolled: any[] = [];
    win.HTMLElement.prototype.scrollIntoView = function (opts: any) {
      scrolled.push({ text: this.textContent, opts });
    };

    state.workspace = "dual";
    dualMod.enterDual();
    await sleep(20);

    const id2 = await dualMod.openNewRightTab("/tmp/demo/Projects");
    const id3 = await dualTabs.openNewRightTab("/tmp/demo/Photos");
    await sleep(20);

    let list = dualTabs.getRightTabs();
    expect(list.length).toBe(3);
    expect(list.find((t: any) => t.id === id3).active).toBe(true);
    expect(
      scrolled.some(
        (s) => s.opts?.block === "nearest" && s.opts?.inline === "nearest",
      ),
    ).toBe(true);

    // Switch back to second tab
    await dualTabs.switchRightTab(id2);
    list = dualTabs.getRightTabs();
    expect(list.find((t: any) => t.id === id2).active).toBe(true);

    // Close third tab via × button
    const close3 = doc.querySelector(
      `#dual-tabbar .dual-tab[data-tab-id="${id3}"] .dual-tab-close`,
    );
    expect(close3).not.toBeNull();
    close3.click();
    await sleep(20);
    expect(dualTabs.getRightTabs().length).toBe(2);

    // Close second tab via middle-click auxclick
    const btn2 = doc.querySelector(
      `#dual-tabbar .dual-tab[data-tab-id="${id2}"] .dual-tab-select`,
    );
    btn2.dispatchEvent(
      new win.MouseEvent("auxclick", {
        button: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    await sleep(20);
    expect(dualTabs.getRightTabs().length).toBe(1);

    // Last tab cannot be closed
    const lastId = dualTabs.getRightTabs()[0].id;
    expect(await dualTabs.closeRightTab(lastId)).toBe(false);
    expect(dualTabs.getRightTabs().length).toBe(1);
    expect(doc.querySelector("#dual-tabbar .dual-tab-close")).toBeNull();
  });

  test("right-click menu exposes required actions, supports drag-drop hover, arrow keys, and debounced persistence", async () => {
    state.workspace = "dual";
    dualMod.enterDual();
    await sleep(20);

    await dualTabs.openNewRightTab("/tmp/demo/Alpha");
    await dualTabs.openNewRightTab("/tmp/demo/Beta");
    await sleep(20);

    // Right-click menu
    const tabItem = doc.querySelector("#dual-tabbar .dual-tab");
    tabItem.dispatchEvent(
      new win.MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 40,
        clientY: 40,
      }),
    );
    const menuLabels = [...doc.querySelectorAll(".menu .menu-label")].map(
      (el: any) => el.textContent,
    );
    expect(menuLabels).toEqual([
      "New tab",
      "Duplicate tab",
      "Open in left pane",
      "Close tab",
      "Close other tabs",
    ]);
    menusMod.closeMenu();

    // Drag-drop target hover support
    dndMod.drag.paths = ["/tmp/demo/file.txt"];
    const dragOver = new win.Event("dragover", {
      bubbles: true,
      cancelable: true,
    }) as any;
    dragOver.dataTransfer = { dropEffect: "" };
    tabItem.dispatchEvent(dragOver);
    expect(tabItem.classList.contains("drop-target")).toBe(true);
    dndMod.endDrag();

    // Arrow key navigation
    const tabsBefore = dualTabs.getRightTabs();
    const activeBtn = doc.querySelector(
      '#dual-tabbar .dual-tab-select[aria-selected="true"]',
    );
    activeBtn.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      }),
    );
    await sleep(20);
    const tabsAfter = dualTabs.getRightTabs();
    const oldIdx = tabsBefore.findIndex((t: any) => t.active);
    const newIdx = tabsAfter.findIndex((t: any) => t.active);
    expect(newIdx).toBe((oldIdx + 1) % tabsBefore.length);

    // Debounced persistence into state.settings.dualSessionTabs / dualActiveTabIndex
    await sleep(450);
    expect(Array.isArray(state.settings.dualSessionTabs)).toBe(true);
    expect(state.settings.dualSessionTabs.length).toBe(tabsAfter.length);
    expect(state.settings.dualActiveTabIndex).toBe(newIdx);

    // Restoration from state.settings.dualSessionTabs
    dualTabs.resetDualTabs();
    const restoredPath = dualTabs.initDualTabs("/tmp/demo");
    expect(restoredPath).toBe(tabsAfter[newIdx].path);
    expect(dualTabs.getRightTabs().length).toBe(tabsAfter.length);
  });
});
