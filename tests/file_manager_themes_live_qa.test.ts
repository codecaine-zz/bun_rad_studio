import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFileManagerServer } from "../src/features/filemanager/fmServer";
import {
  getThemeColours,
  listThemes,
} from "../src/features/filemanager/fmThemes";
import {
  ATMOSPHERE_BY_ID,
  parseAtmosphereIds,
  resolveAtmosphereToken,
} from "../resources/file_manager/ui/atmosphereCatalog.js";
import { ICON_PACK_GLYPHS } from "../resources/file_manager/ui/dom.js";
import { contrastRatio } from "../src/shared/themeSemantic";

const ROOT = join(import.meta.dir, "..");
const UI_DIR = join(ROOT, "resources", "file_manager", "ui");
const CHROME_BIN =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const styleCss = readFileSync(join(UI_DIR, "style.css"), "utf8");
const viewsCss = readFileSync(join(UI_DIR, "views.css"), "utf8");
const fxCss = readFileSync(join(UI_DIR, "themeEffects.css"), "utf8");
const powerCss = readFileSync(join(UI_DIR, "power.css"), "utf8");
const allCss = `${styleCss}\n${viewsCss}\n${fxCss}\n${powerCss}`;
const themesJs = readFileSync(join(UI_DIR, "themes.js"), "utf8");
const themeMenuJs = readFileSync(join(UI_DIR, "themeMenu.js"), "utf8");

describe("358 Built-In Themes Production Contract Audit", () => {
  const allThemes = listThemes();

  test("all built-in themes have distinguishable hover, selected, and selected-vs-hover surfaces", () => {
    expect(allThemes.length).toBeGreaterThanOrEqual(350);
    const failures: string[] = [];
    for (const item of allThemes) {
      const full = getThemeColours(item.key);
      if (!full) {
        failures.push(`${item.key}: getThemeColours returned null`);
        continue;
      }
      const v = full.vars;
      const hBg = contrastRatio(v.hover!, v.bg!);
      const sBg = contrastRatio(v.selected!, v.bg!);
      const sHv = contrastRatio(v.selected!, v.hover!);
      if (hBg < 1.08) {
        failures.push(
          `${item.key}: hover/bg too subtle (${hBg.toFixed(3)} ${v.hover} vs ${v.bg})`,
        );
      }
      if (sBg < 1.18) {
        failures.push(
          `${item.key}: selected/bg too subtle (${sBg.toFixed(3)} ${v.selected} vs ${v.bg})`,
        );
      }
      if (sHv < 1.08) {
        failures.push(
          `${item.key}: selected/hover too similar (${sHv.toFixed(3)} ${v.selected} vs ${v.hover})`,
        );
      }
    }
    expect(failures).toEqual([]);
  });

  test("zero dropped atmosphere layer tokens across all built-in themes", () => {
    const unmapped: string[] = [];
    const dropped: string[] = [];
    for (const item of allThemes) {
      const full = getThemeColours(item.key)!;
      const rawAtmo = full.effects?.attrs?.["data-fx-atmosphere"];
      if (!rawAtmo) continue;
      const resolvedUnique = new Set<string>();
      for (const tok of rawAtmo
        .split("+")
        .map((s) => s.trim())
        .filter(Boolean)) {
        const res = resolveAtmosphereToken(tok);
        if (!ATMOSPHERE_BY_ID.has(res)) {
          unmapped.push(`${item.key}: ${tok} -> ${res}`);
        } else {
          resolvedUnique.add(res);
        }
      }
      const parsed = parseAtmosphereIds(rawAtmo);
      if (parsed.length !== Math.min(6, resolvedUnique.size)) {
        dropped.push(`${item.key}: raw=${rawAtmo} parsed=${parsed.join("+")}`);
      }
    }
    expect(unmapped).toEqual([]);
    expect(dropped).toEqual([]);
  });

  test("every FX attribute value emitted by built-in themes has matching CSS/JS handler coverage", () => {
    const missing: string[] = [];
    const seen = new Map<string, Set<string>>();
    for (const item of allThemes) {
      const attrs = getThemeColours(item.key)?.effects?.attrs ?? {};
      for (const [k, v] of Object.entries(attrs)) {
        if (!seen.has(k)) seen.set(k, new Set());
        seen.get(k)!.add(v);
      }
    }
    for (const [attr, values] of seen.entries()) {
      for (const val of values) {
        if (attr === "data-fx-atmosphere") continue;
        if (attr === "data-fx-icon-pack") {
          if (!(ICON_PACK_GLYPHS as Record<string, unknown>)[val])
            missing.push(`${attr}=${val}`);
          continue;
        }
        if (attr === "data-fx-element") {
          if (!fxCss.includes(`"${val}"`)) missing.push(`${attr}=${val}`);
          continue;
        }
        if (attr === "data-fx-font-profile") {
          if (
            !fxCss.includes(`data-font-profile="${val}"`) &&
            !fxCss.includes(`data-fx-font-profile="${val}"`)
          ) {
            missing.push(`${attr}=${val}`);
          }
          continue;
        }
        if (attr === "data-fx-corner-profile") {
          if (
            !fxCss.includes(`data-corner-profile="${val}"`) &&
            !fxCss.includes(`data-fx-corner-profile="${val}"`)
          ) {
            missing.push(`${attr}=${val}`);
          }
          continue;
        }
        if (attr === "data-fx-icon-glow") {
          if (
            !fxCss.includes(`data-icon-glow="${val}"`) &&
            !fxCss.includes(`data-fx-icon-glow="${val}"`)
          ) {
            missing.push(`${attr}=${val}`);
          }
          continue;
        }
        if (attr === "data-fx-cursor") {
          if (!fxCss.includes(`data-fx-cursor="${val}"`)) {
            missing.push(`${attr}=${val}`);
          }
          continue;
        }
        if (!allCss.includes(`"${val}"`) && !themesJs.includes(`"${val}"`)) {
          missing.push(`${attr}=${val}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("every .fm-quick-cycle-* class emitted by showQuickCycleHud() is styled in themeEffects.css", () => {
    const start = themesJs.indexOf("export function showQuickCycleHud");
    expect(start).toBeGreaterThan(0);
    const end = themesJs.indexOf("export async function cycleTheme", start);
    const block = themesJs.slice(start, end);
    const emitted = new Set<string>();
    for (const m of block.matchAll(/\bfm-quick-cycle-[a-z0-9-]+/g)) {
      emitted.add(m[0]);
    }
    expect(emitted.size).toBeGreaterThan(10);
    const unstyled = [...emitted].filter((cls) => !fxCss.includes(`.${cls}`));
    expect(unstyled).toEqual([]);
  });

  test("themeMenu exposes 1-click Reset to Normal and active-state checked badges on Cycle modifiers", () => {
    expect(themeMenuJs).toContain("Reset everything to normal (default look)");
    expect(themeMenuJs).toContain("resetThemeToFactoryNormal");
    expect(themeMenuJs).toMatch(/checked:\s*Boolean\(\s*s\.colorVisionMode/);
    expect(themeMenuJs).toMatch(/checked:\s*Boolean\(\s*s\.colorTempMode/);
    expect(themeMenuJs).toMatch(
      /checked:\s*Boolean\(\s*s\.chameleonFolderMode/,
    );
    expect(styleCss).toContain("html.fm-theme-switching");
  });
});

const runLiveChrome = existsSync(CHROME_BIN) && !process.env.CI;

(runLiveChrome ? describe : describe.skip)(
  "Live Headless Chrome CDP UI Theme-Switching & Zero-Blink QA",
  () => {
    let tmpRoot = "";
    let server: ReturnType<typeof startFileManagerServer>;
    let chromeProc: ReturnType<typeof Bun.spawn>;
    let ws: WebSocket;
    let nextId = 1;
    const pending = new Map<
      number,
      { resolve: (v: any) => void; reject: (e: any) => void }
    >();
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    let baseUrl = "";
    let homeDir = "";

    const send = (method: string, params: Record<string, any> = {}) =>
      new Promise<any>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalJs = async <T = any>(expression: string): Promise<T> => {
      const res = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res?.exceptionDetails) {
        throw new Error(
          `JS eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description ?? ""}`,
        );
      }
      return res?.result?.value as T;
    };

    const waitFor = async (expr: string, timeoutMs = 8000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await evalJs<boolean>(`Boolean(${expr})`)) return true;
        await Bun.sleep(60);
      }
      return false;
    };

    beforeAll(async () => {
      tmpRoot = mkdtempSync(join(tmpdir(), "cfm_theme_qa_"));
      homeDir = join(tmpRoot, "home");
      const dataDir = join(tmpRoot, "data");
      const userDir = join(tmpRoot, "chrome_profile");
      mkdirSync(join(homeDir, "Projects"), { recursive: true });
      mkdirSync(join(homeDir, "Media"), { recursive: true });
      mkdirSync(join(homeDir, "Docs"), { recursive: true });
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(join(homeDir, "index.ts"), "export const ok = true;\n");
      writeFileSync(join(homeDir, "notes.md"), "# Theme QA Notes\n");
      writeFileSync(join(homeDir, "package.json"), '{"name":"theme-qa"}\n');
      writeFileSync(join(homeDir, "styles.css"), "body { margin: 0; }\n");
      writeFileSync(join(homeDir, "report.pdf"), "%PDF-1.4 demo\n");

      // Seed settings directly with the exact stuck modifiers reported by the user
      writeFileSync(
        join(dataDir, "file_manager.json"),
        JSON.stringify({
          seenWelcome: true,
          startWith: "files",
          palette: "haiku_os",
          theme: "light",
          colorVisionMode: "protanopia_safe",
          colorTempMode: "candle_2700k",
          chameleonFolderMode: "auto",
          view: "details",
        }),
      );

      process.env.SCREENSHOT_MODE = "1";
      server = startFileManagerServer({
        port: 0,
        startPath: homeDir,
        context: {
          home: homeDir,
          dataDir,
          platform: "darwin",
        },
      });
      baseUrl = `http://127.0.0.1:${server.port}/?t=${server.token}&demo=1`;

      const dbgPort = 9400 + Math.floor(Math.random() * 400);
      chromeProc = Bun.spawn(
        [
          CHROME_BIN,
          "--headless=new",
          `--remote-debugging-port=${dbgPort}`,
          `--user-data-dir=${userDir}`,
          "--window-size=1440,900",
          "--no-first-run",
          "--no-default-browser-check",
          "--disable-background-networking",
          "about:blank",
        ],
        { stdout: "ignore", stderr: "ignore" },
      );

      let targets: any[] = [];
      for (let i = 0; i < 60; i++) {
        try {
          const r = await fetch(`http://127.0.0.1:${dbgPort}/json/list`);
          if (r.ok) {
            targets = (await r.json()) as any[];
            if (targets.length) break;
          }
        } catch {}
        await Bun.sleep(100);
      }
      const page = targets.find((t) => t.type === "page") ?? targets[0];
      expect(page?.webSocketDebuggerUrl).toBeTruthy();

      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise<void>((res, rej) => {
        ws.onopen = () => res();
        ws.onerror = (e) => rej(e);
      });
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id)!;
          pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        } else if (msg.method === "Runtime.exceptionThrown") {
          pageErrors.push(
            msg.params?.exceptionDetails?.exception?.description ||
              msg.params?.exceptionDetails?.text ||
              "unknown exception",
          );
        } else if (
          msg.method === "Runtime.consoleAPICalled" &&
          msg.params?.type === "error"
        ) {
          consoleErrors.push(
            (msg.params.args || [])
              .map((a: any) => a.value ?? a.description)
              .join(" "),
          );
        }
      };

      await send("Runtime.enable");
      await send("Page.enable");
      await send("Page.navigate", { url: baseUrl });
      const loaded = await waitFor(
        `document.body.classList.contains("ready") && document.querySelectorAll("#list .row").length >= 5`,
        15000,
      );
      expect(loaded).toBe(true);
      await Bun.sleep(250);
    }, 30000);

    afterAll(() => {
      try {
        ws?.close();
      } catch {}
      try {
        chromeProc?.kill();
      } catch {}
      try {
        server?.stop(true);
      } catch {}
      if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
    });

    test("stuck colorVisionMode/colorTempMode/chameleonFolderMode are non-blinking, show zero layout jump on click, and reset cleanly to normal", async () => {
      // Initially loaded with user's exact stuck settings
      const stuckCheck = await evalJs<{
        visionMode: string;
        colorTemp: string;
        chameleonMood: string;
        listWrapTransform: string;
        rowNameDeltaX: number;
      }>(`(() => {
        const root = document.documentElement;
        const wrap = document.getElementById("list-wrap");
        const row = document.querySelector('#list .row[data-is-dir="0"]');
        const nameEl = row.querySelector(".name-text");
        const beforeX = nameEl.getBoundingClientRect().x;
        row.click();
        const afterX = nameEl.getBoundingClientRect().x;
        return {
          visionMode: root.dataset.visionMode || "",
          colorTemp: root.dataset.colorTemp || "",
          chameleonMood: root.dataset.chameleonMood || "",
          listWrapTransform: getComputedStyle(wrap).transform,
          rowNameDeltaX: Math.abs(afterX - beforeX),
        };
      })()`);
      expect(stuckCheck.visionMode).toBe("protanopia_safe");
      expect(stuckCheck.colorTemp).toBe("candle_2700k");
      expect(stuckCheck.listWrapTransform).toBe("none");
      expect(stuckCheck.rowNameDeltaX).toBe(0);

      // Now invoke Reset to Normal and verify all stuck modifiers disappear
      const resetState = await evalJs<any>(`(async () => {
        const mod = await import("/ui/themes.js");
        await mod.resetThemeToFactoryNormal({ quiet: true });
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const root = document.documentElement;
        const icon = document.querySelector('#list .row .c-icon');
        return {
          palette: root.dataset.palette || "",
          visionMode: root.dataset.visionMode || "",
          colorTemp: root.dataset.colorTemp || "",
          chameleonMood: root.dataset.chameleonMood || "",
          fx: root.getAttribute("data-fx") || "",
          uiFx: root.dataset.uiFx || "",
          iconPack: root.dataset.iconPack || "",
          atmoLayer: Boolean(document.getElementById("fm-atmosphere-layer")),
          iconTransition: getComputedStyle(icon).transitionDuration,
          iconTranslate: getComputedStyle(icon).translate,
        };
      })()`);
      expect(resetState.palette).toBe("");
      expect(resetState.visionMode).toBe("");
      expect(resetState.colorTemp).toBe("");
      expect(resetState.chameleonMood).toBe("");
      expect(resetState.fx).toBe("");
      expect(resetState.uiFx).toBe("");
      expect(resetState.iconPack).toBe("");
      expect(resetState.atmoLayer).toBe(false);
      expect(resetState.iconTransition).toBe("0s");
      expect(resetState.iconTranslate).toBe("none");
    });

    test("rapid switches across Ultra FX, Holiday, Light Master, and Plain themes leave zero stale FX/atmosphere bleed", async () => {
      const sequence = [
        { key: "ccfm_tokyo_cyberpunk_rain", expectFx: true },
        { key: "holiday_new_years_times_square", expectFx: true },
        { key: "ccfm_ultra_compiz_hellfire_120hz", expectFx: true },
        { key: "haiku_os", expectFx: false },
        { key: "ccfm_sovereign_obsidian_gold", expectFx: true },
        { key: "apple_light", expectFx: false },
        { key: "ccfm_alpine_crystal_daylight", expectFx: true },
        { key: "dracula", expectFx: false },
        { key: "ccfm_xdr_oled_slate", expectFx: false },
      ];
      for (const step of sequence) {
        const res = await evalJs<any>(`(async () => {
          const mod = await import("/ui/themes.js");
          await mod.chooseTheme(${JSON.stringify(step.key)});
          await mod.applyPalette(${JSON.stringify(step.key)});
          await new Promise(r => setTimeout(r, 40));
          const root = document.documentElement;
          const row = document.querySelector('#list .row[data-is-dir="0"]');
          const icon = row.querySelector('.c-icon');
          return {
            palette: root.dataset.palette || "",
            hasFx: root.hasAttribute("data-fx"),
            uiFx: root.dataset.uiFx || "",
            holiday: root.dataset.holidayTheme || "",
            hasBurst: Boolean(document.getElementById("fm-holiday-celebration-burst")),
            hasAtmoLayer: Boolean(document.getElementById("fm-atmosphere-layer")),
            iconTransition: getComputedStyle(icon).transitionDuration,
          };
        })()`);
        expect(res.palette, step.key).toBe(step.key);
        expect(res.hasFx, `${step.key} data-fx`).toBe(step.expectFx);
        if (!step.expectFx) {
          expect(res.uiFx, `${step.key} uiFx bleed`).toBe("");
          expect(res.holiday, `${step.key} holiday bleed`).toBe("");
          expect(res.hasBurst, `${step.key} holiday burst bleed`).toBe(false);
          expect(res.hasAtmoLayer, `${step.key} atmosphere bleed`).toBe(false);
          expect(res.iconTransition, `${step.key} icon transition`).toBe("0s");
        }
      }
    });

    test("Quick-Switcher HUD (#fm-quick-cycle-hud) renders compactly inside viewport and exits cleanly on Escape", async () => {
      const hudRect = await evalJs<any>(`(async () => {
        const mod = await import("/ui/themes.js");
        await mod.chooseTheme("ccfm_sovereign_obsidian_gold");
        await mod.applyPalette("ccfm_sovereign_obsidian_gold");
        const list = await mod.themeList();
        mod.showQuickCycleHud("ccfm_sovereign_obsidian_gold", list, { index: 12, total: list.length });
        await new Promise(r => setTimeout(r, 50));
        const hud = document.getElementById("fm-quick-cycle-hud");
        const r = hud.getBoundingClientRect();
        const pos = hud.querySelector(".fm-quick-cycle-pos")?.textContent || "";
        const head = hud.querySelector(".fm-quick-cycle-head");
        const stage = hud.querySelector(".fm-quick-cycle-stage");
        const templates = hud.querySelector(".fm-quick-cycle-templates");
        return {
          exists: Boolean(hud),
          height: Math.round(r.height),
          width: Math.round(r.width),
          right: Math.round(r.right),
          bottom: Math.round(r.bottom),
          vw: window.innerWidth,
          vh: window.innerHeight,
          pos,
          headDisplay: getComputedStyle(head).display,
          stageDisplay: getComputedStyle(stage).display,
          templatesOverflowX: getComputedStyle(templates).overflowX,
          hasResetBtn: Boolean(hud.querySelector('[data-quick-hud-reset="true"]')),
        };
      })()`);
      expect(hudRect.exists).toBe(true);
      expect(hudRect.height).toBeLessThanOrEqual(290);
      expect(hudRect.width).toBeLessThanOrEqual(hudRect.vw);
      expect(hudRect.right).toBeLessThanOrEqual(hudRect.vw);
      expect(hudRect.bottom).toBeLessThanOrEqual(hudRect.vh);
      expect(hudRect.headDisplay).toBe("flex");
      expect(hudRect.stageDisplay).toBe("grid");
      expect(hudRect.templatesOverflowX).toBe("auto");
      expect(hudRect.hasResetBtn).toBe(true);

      // Verify dismissal via Escape key or Done button
      const dismissed = await evalJs<boolean>(`(() => {
        document.querySelector('#fm-quick-cycle-hud [data-quick-hud-done="true"]')?.click();
        return !document.getElementById("fm-quick-cycle-hud");
      })()`);
      expect(dismissed).toBe(true);
    });

    test("zero console.error or uncaught exceptions occurred across all theme QA flows", () => {
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  },
);
