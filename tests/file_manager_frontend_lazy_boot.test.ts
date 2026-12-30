import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { JSDOM } from "jsdom";
import * as tsm from "typescript";

const ts: any = (tsm as any).default ?? tsm;
const FM_DIR = join(import.meta.dir, "..", "resources", "file_manager");
const UI_DIR = join(FM_DIR, "ui");

function staticImportSpecifiers(file: string): string[] {
  const text = readFileSync(join(UI_DIR, file), "utf8");
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS,
  );
  const out: string[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      out.push(st.moduleSpecifier.text);
    }
  }
  return out;
}

describe("frontend lazy boot trim", () => {
  test("index.html does not eagerly load /vendor/xterm.css and keeps 3 blocking + 1 deferred boot stylesheet", () => {
    const html = readFileSync(join(FM_DIR, "index.html"), "utf8");
    const linkTags = [
      ...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/gi),
    ].map((m) => m[0]);
    const links = linkTags.map(
      (tag) => tag.match(/href="([^"]+)"/i)?.[1] ?? "",
    );
    expect(links).not.toContain("/vendor/xterm.css");
    expect(links).toEqual([
      "/ui/style.css",
      "/ui/views.css",
      "/ui/copysection.css",
      "/ui/themeEffects.css",
    ]);
    expect(linkTags[linkTags.length - 1]).toMatch(/media="not all"/i);
  });

  test("boot modules have zero static top-level imports of xterm.mjs, addon-fit.mjs, atmosphereFx.js, or quicklookFormat.js", () => {
    const banned = new Set([
      "/vendor/xterm.mjs",
      "/vendor/addon-fit.mjs",
      "./atmosphereFx.js",
      "./quicklookFormat.js",
    ]);
    for (const file of [
      "terminal.js",
      "main.js",
      "themes.js",
      "quicklook.js",
      "info.js",
    ]) {
      const specs = staticImportSpecifiers(file);
      const offenders = specs.filter((s) => banned.has(s));
      expect(offenders, file).toEqual([]);
    }
  });

  test("terminalXterm.js re-exports FitAddon and Terminal from /vendor/", () => {
    const text = readFileSync(join(UI_DIR, "terminalXterm.js"), "utf8");
    expect(staticImportSpecifiers("terminalXterm.js").sort()).toEqual([
      "/vendor/addon-fit.mjs",
      "/vendor/xterm.mjs",
    ]);
    expect(text).toMatch(/export\s*\{\s*FitAddon\s*,\s*Terminal\s*\}/);
  });

  describe("atmosphereBoot.js lazy loading", () => {
    const GLOBALS = [
      "document",
      "window",
      "navigator",
      "Node",
      "HTMLElement",
    ] as const;
    const saved = new Map<string, PropertyDescriptor | undefined>();
    let dom: JSDOM;
    let boot: any;
    let stateMod: any;
    let prevSettings: Record<string, any> = {};

    beforeAll(async () => {
      for (const k of GLOBALS) {
        saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
      }
      dom = new JSDOM(
        "<!doctype html><html><head></head><body></body></html>",
        {
          url: "http://127.0.0.1/",
        },
      );
      const g = globalThis as any;
      g.window = dom.window;
      g.document = dom.window.document;
      g.navigator = dom.window.navigator;
      g.Node = dom.window.Node;
      g.HTMLElement = dom.window.HTMLElement;
      stateMod = await import("../resources/file_manager/ui/state.js");
      prevSettings = {
        atmosphere: stateMod.state.settings.atmosphere,
        themeFxOff: stateMod.state.settings.themeFxOff,
        folderFxOnly: stateMod.state.settings.folderFxOnly,
        atmospherePresets: stateMod.state.settings.atmospherePresets,
      };
      // Query string ensures an isolated module instance even when other test files ran earlier in the same process.
      const freshUrl = new URL(
        "../resources/file_manager/ui/atmosphereBoot.js?lazy-boot-isolated=1",
        import.meta.url,
      ).href;
      boot = await import(freshUrl);
    });

    afterAll(() => {
      Object.assign(stateMod.state.settings, prevSettings);
      for (const k of GLOBALS) {
        const desc = saved.get(k);
        if (desc) Object.defineProperty(globalThis, k, desc);
        else delete (globalThis as any)[k];
      }
    });

    test("skips loading atmosphereFx.js on empty/Plain tokens and handles governor/presets locally", () => {
      stateMod.state.settings.atmosphere = "none";
      stateMod.state.settings.themeFxOff = false;
      stateMod.state.settings.folderFxOnly = false;
      stateMod.state.settings.atmospherePresets = [
        { name: "Snowfall", effect: "snow", intensity: 70, tier: "medium" },
      ];
      dom.window.document.documentElement.removeAttribute("data-fx-atmosphere");

      expect(boot.isAtmosphereLoaded()).toBe(false);
      expect(boot.effectiveAtmosphere()).toBe("none");

      boot.applyAtmosphere();
      boot.applyAtmosphere("");
      boot.applyAtmosphere("none");
      expect(boot.triggerReactiveImpulse(1.5)).toBe(0);
      expect(boot.setAtmosphereZeroWattPaused(true)).toBe(true);
      expect(boot.isAtmosphereZeroWattPaused()).toBe(true);
      expect(dom.window.document.documentElement.dataset.zeroWattPaused).toBe(
        "true",
      );
      expect(boot.setAtmosphereZeroWattPaused(false)).toBe(false);
      expect(boot.savedAtmospherePresets()).toEqual([
        {
          name: "Snowfall",
          effect: "snow",
          intensity: 70,
          tier: "medium",
          reactive: "off",
        },
      ]);
      expect(boot.isAtmosphereLoaded()).toBe(false);
      expect(
        dom.window.document.getElementById("fm-atmosphere-layer"),
      ).toBeNull();
    });

    test("dynamically imports atmosphereFx.js on non-empty atmosphere token and clears on none", async () => {
      await boot.applyAtmosphere("snow", 55, "low", "off");
      expect(boot.isAtmosphereLoaded()).toBe(true);
      expect(dom.window.document.documentElement.dataset.atmosphere).toBe(
        "snow",
      );
      expect(
        dom.window.document.getElementById("fm-atmosphere-layer"),
      ).not.toBeNull();

      boot.applyAtmosphere("none");
      expect(
        dom.window.document.documentElement.dataset.atmosphere,
      ).toBeUndefined();
      expect(
        dom.window.document.getElementById("fm-atmosphere-layer"),
      ).toBeNull();
    });
  });
});
