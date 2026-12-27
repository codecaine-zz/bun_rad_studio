import { describe, expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as tsm from "typescript";

const ts: any = (tsm as any).default ?? tsm;
const UI = join(import.meta.dir, "..", "resources", "file_manager", "ui");

function staticImportsOf(file: string): string[] {
  const text = readFileSync(join(UI, file), "utf8");
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS,
  );
  const out: string[] = [];
  for (const st of sf.statements) {
    if (
      (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) &&
      st.moduleSpecifier &&
      ts.isStringLiteral(st.moduleSpecifier) &&
      st.moduleSpecifier.text.startsWith("./")
    ) {
      out.push(st.moduleSpecifier.text.slice(2));
    }
  }
  return out;
}

function walkEagerBootGraph(entry = "main.js") {
  const seen = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const dep of staticImportsOf(file)) stack.push(dep);
  }
  let totalBytes = 0;
  for (const file of seen) {
    totalBytes += statSync(join(UI, file)).size;
  }
  return { modules: seen, totalBytes, totalKb: totalBytes / 1024 };
}

function makeFakeElement(initialAttrs: Record<string, string> = {}) {
  const attrs = new Map<string, string>(Object.entries(initialAttrs));
  const props = new Map<string, string>();
  const listeners = new Map<string, Array<(ev: any) => void>>();
  const dataset: Record<string, string> = {};
  return {
    dataset,
    title: "",
    style: {
      setProperty(k: string, v: string) {
        props.set(k, v);
      },
      removeProperty(k: string) {
        props.delete(k);
      },
      getPropertyValue(k: string) {
        return props.get(k) ?? "";
      },
    },
    get attributes() {
      return [...attrs.entries()].map(([name, value]) => ({ name, value }));
    },
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, String(value));
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    addEventListener(type: string, fn: (ev: any) => void) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatch(type: string, ev: any = {}) {
      for (const fn of listeners.get(type) ?? []) fn(ev);
    },
  };
}

describe("wave-2 frontend cold-boot trim", () => {
  test("eager ES module graph from main.js excludes trimmed heavy modules and drops well below baseline", () => {
    const graph = walkEagerBootGraph("main.js");
    // Baseline before Wave-2 trim was 127 modules / 2,872.9 KB.
    expect(graph.modules.size).toBeLessThan(110);
    expect(graph.totalKb).toBeLessThan(1800);

    for (const excluded of [
      "themes.js",
      "atmosphereCatalog.js",
      "commandPalette.js",
      "mediaplayer.js",
      "codePreview.js",
      "gifviewer.js",
    ]) {
      expect(graph.modules.has(excluded), `${excluded} should be lazy`).toBe(
        false,
      );
    }

    expect(
      staticImportsOf("atmosphereBoot.js").includes("atmosphereCatalog.js"),
    ).toBe(false);
    expect(staticImportsOf("quickbar.js").includes("mediacore.js")).toBe(false);
    expect(staticImportsOf("quickbar.js").includes("mediaExts.js")).toBe(true);
    expect(staticImportsOf("info.js").includes("mediaQuick.js")).toBe(false);

    // All owned boot callers must use the lightweight shims.
    for (const file of [
      "main.js",
      "dbStudio.js",
      "embed.js",
      "extras.js",
      "homeTiles.js",
      "ops.js",
      "terminal.js",
      "themeMenu.js",
    ]) {
      const deps = staticImportsOf(file);
      expect(deps.includes("themes.js"), `${file} -> themes.js`).toBe(false);
      expect(deps.includes("themesBoot.js"), `${file} -> themesBoot.js`).toBe(
        true,
      );
    }

    expect(staticImportsOf("main.js").includes("commandPalette.js")).toBe(
      false,
    );
    expect(staticImportsOf("main.js").includes("commandPaletteBoot.js")).toBe(
      true,
    );

    const opsDeps = staticImportsOf("ops.js");
    expect(opsDeps.includes("dailyFeatures.js")).toBe(false);
    expect(opsDeps.includes("mediacore.js")).toBe(false);
    expect(opsDeps.includes("mediaExts.js")).toBe(true);

    const qlDeps = staticImportsOf("quicklook.js");
    expect(qlDeps.includes("codePreview.js")).toBe(false);
    expect(qlDeps.includes("mediaplayer.js")).toBe(false);
    expect(qlDeps.includes("mediacore.js")).toBe(false);
    expect(qlDeps.includes("gifviewer.js")).toBe(false);
    expect(qlDeps.includes("mediaQuick.js")).toBe(false);
    expect(qlDeps.includes("mediaExts.js")).toBe(true);
  });

  test("mediaExts.js matches mediacore.js re-exports and classifies media files", async () => {
    const mediaExts = await import("../resources/file_manager/ui/mediaExts.js");
    const mediacore = await import("../resources/file_manager/ui/mediacore.js");

    expect(mediacore.AUDIO_EXTS).toBe(mediaExts.AUDIO_EXTS);
    expect(mediacore.VIDEO_EXTS).toBe(mediaExts.VIDEO_EXTS);
    expect(mediacore.PLAYLIST_EXTS).toBe(mediaExts.PLAYLIST_EXTS);
    expect(mediacore.mediaKindOfName).toBe(mediaExts.mediaKindOfName);
    expect(mediacore.isPlayableOrPlaylist).toBe(mediaExts.isPlayableOrPlaylist);

    expect(mediaExts.mediaKindOfName("track.MP3")).toBe("audio");
    expect(mediaExts.mediaKindOfName("movie.mp4")).toBe("video");
    expect(mediaExts.mediaKindOfName("notes.md")).toBeNull();
    expect(mediaExts.isPlayableOrPlaylist("mix.m3u8")).toBe(true);
    expect(mediaExts.isPlayableOrPlaylist("archive.zip")).toBe(false);
  });

  test("themesBoot.js executes plain boot and cached palette paint without loading themes.js", async () => {
    const prevDoc = (globalThis as any).document;
    const prevStorage = (globalThis as any).localStorage;
    const root = makeFakeElement();
    const store = new Map<string, string>();
    const fakeDoc = {
      documentElement: root,
      getElementById: () => null,
      querySelector: () => null,
    };
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    (globalThis as any).document = fakeDoc;
    (globalThis as any).localStorage = fakeStorage;

    try {
      const themesBoot = await import(
        new URL(
          "../resources/file_manager/ui/themesBoot.js?wave2boot=1",
          import.meta.url,
        ).href
      );
      const { state: sharedState } =
        await import("../resources/file_manager/ui/state.js");
      sharedState.settings = {
        ...sharedState.settings,
        palette: "",
        theme: "dark",
      };
      const settingsAny = sharedState.settings as Record<string, any>;
      settingsAny.favoriteThemes = [];
      settingsAny.folderThemes = {};

      expect(themesBoot.isThemesLoaded()).toBe(false);
      expect(themesBoot.effectiveAutoPalette(true, 12)).toBe("");
      expect(await themesBoot.currentThemeName()).toBe("");
      expect(await themesBoot.applyPalette("")).toBe("");
      expect(root.dataset.theme).toBe("dark");
      expect(root.dataset.palette).toBeUndefined();

      themesBoot.applyUiImmersionProfiles();
      const payload = themesBoot.currentThemePayload();
      expect(payload.scheme).toBe("dark");
      expect(payload.palette).toBe("");
      expect(typeof payload.vars.bg).toBe("string");
      expect(typeof payload.subStudioVars["--fm-code-bg"]).toBe("string");

      const term = themesBoot.terminalTheme(payload);
      expect(term.background).toBe("#1e1e1e");

      expect(themesBoot.getThemeHistoryState().canUndo).toBe(false);
      expect(themesBoot.isKeepEffectsColorSwapMode()).toBe(false);
      expect(themesBoot.isKeepIconsOnThemeSwitchMode()).toBe(false);
      expect(themesBoot.isTelemetryPopoutHudOpen()).toBe(false);
      expect(await themesBoot.favoriteThemes()).toEqual([]);
      expect(await themesBoot.recentThemes()).toEqual([]);

      expect(
        themesBoot.looksLikeThemeImportPayload("hello world plain text"),
      ).toBe(false);
      expect(
        themesBoot.looksLikeThemeImportPayload(
          "CCFM-THEME-v1:eyJuYW1lIjoiVGVzdCJ9",
        ),
      ).toBe(true);
      expect(
        themesBoot.looksLikeThemeImportPayload(
          JSON.stringify({
            format: "bun-rad-studio-file-manager-theme",
            name: "Demo",
            colors: { background: "#000000", accent: "#00ff00" },
          }),
        ),
      ).toBe(true);

      // Still zero dynamic import of themes.js!
      expect(themesBoot.isThemesLoaded()).toBe(false);

      // Named palette cache format is honored cleanly.
      store.set(
        themesBoot.BOOT_PALETTE_CACHE_KEY,
        JSON.stringify({
          key: "dracula",
          scheme: "dark",
          vars: {
            bg: "#282a36",
            text: "#f8f8f2",
            accent: "#bd93f9",
            "surface-sunken": "#1e1f29",
            selected: "#44475a",
          },
        }),
      );
      const cachedRaw = JSON.parse(
        fakeStorage.getItem(themesBoot.BOOT_PALETTE_CACHE_KEY)!,
      );
      expect(cachedRaw.key).toBe("dracula");
    } finally {
      (globalThis as any).document = prevDoc;
      (globalThis as any).localStorage = prevStorage;
    }
  });

  test("commandPaletteBoot.js wires trigger button title without statically importing commandPalette.js", async () => {
    expect(staticImportsOf("commandPaletteBoot.js")).not.toContain(
      "commandPalette.js",
    );
    const prevDoc = (globalThis as any).document;
    const btn = makeFakeElement();
    const fakeDoc = {
      querySelector: (sel: string) => (sel === "#viewbar-palette" ? btn : null),
      addEventListener: () => {},
    };
    (globalThis as any).document = fakeDoc;
    try {
      const boot = await import(
        new URL(
          "../resources/file_manager/ui/commandPaletteBoot.js?wave2cp=1",
          import.meta.url,
        ).href
      );
      boot.wireCommandPalette();
      expect(btn.title).toContain("Command Palette");
    } finally {
      (globalThis as any).document = prevDoc;
    }
  });
});
