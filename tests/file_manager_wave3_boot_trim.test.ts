import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync, statSync } from "fs";
import { join } from "path";
import { JSDOM } from "jsdom";
import * as tsm from "typescript";

const ts: any = (tsm as any).default ?? tsm;
const FM_DIR = join(import.meta.dir, "..", "resources", "file_manager");
const UI_DIR = join(FM_DIR, "ui");

function staticRelativeDeps(file: string): string[] {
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
    if (
      (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) &&
      st.moduleSpecifier &&
      ts.isStringLiteral(st.moduleSpecifier)
    ) {
      const spec = st.moduleSpecifier.text;
      if (spec.startsWith("./")) out.push(spec.slice(2));
    }
  }
  return out;
}

function walkBootGraph(entry: string): Map<string, number> {
  const sizes = new Map<string, number>();
  const visit = (file: string) => {
    if (sizes.has(file)) return;
    sizes.set(file, statSync(join(UI_DIR, file)).size);
    for (const dep of staticRelativeDeps(file)) visit(dep);
  };
  visit(entry);
  return sizes;
}

describe("Wave-3 cold-boot CSS and JS trim", () => {
  test("index.html has exactly 3 render-blocking stylesheets (< 190 KiB) and deferred themeEffects.css", () => {
    const html = readFileSync(join(FM_DIR, "index.html"), "utf8");
    expect(html).not.toMatch(/\son[a-z]+=/i);
    const tags = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/gi)].map(
      (m) => m[0],
    );
    expect(tags.length).toBe(4);
    const blocking = tags.filter((t) => !/media="not all"/i.test(t));
    const deferred = tags.filter((t) => /media="not all"/i.test(t));
    expect(blocking.map((t) => t.match(/href="([^"]+)"/i)?.[1])).toEqual([
      "/ui/style.css",
      "/ui/views.css",
      "/ui/copysection.css",
    ]);
    expect(deferred.map((t) => t.match(/href="([^"]+)"/i)?.[1])).toEqual([
      "/ui/themeEffects.css",
    ]);
    expect(tags[tags.length - 1]).toContain('href="/ui/themeEffects.css"');
    const blockingBytes = blocking.reduce((sum, tag) => {
      const href = tag.match(/href="([^"]+)"/i)?.[1] ?? "";
      return sum + statSync(join(FM_DIR, href.replace(/^\//, ""))).size;
    }, 0);
    // style.css + views.css + copysection.css = 186,390 bytes (182.0 KiB), down from 564.1 KiB.
    expect(blockingBytes).toBeLessThan(190 * 1024);
  });

  test("static JS boot graph excludes *Full.js, dbDetect.js, and fileurl->codeRun", () => {
    const graph = walkBootGraph("main.js");
    const files = [...graph.keys()];
    expect(files.filter((f) => f.endsWith("Full.js"))).toEqual([]);
    expect(files).not.toContain("dbDetect.js");
    expect(staticRelativeDeps("fileurl.js")).not.toContain("codeRun.js");
    expect(staticRelativeDeps("main.js")).not.toContain("dbDetect.js");

    const totalBytes = [...graph.values()].reduce((a, b) => a + b, 0);
    const catalogsBytes = graph.get("domCatalogs.js") ?? 0;
    expect(catalogsBytes).toBeGreaterThan(100 * 1024);
    // Wave-3 merged graph (including iconThumbs, dualTabs, gitActionsUi, smartSearchUi, jobsDrawer)
    // is ~1,197.6 KiB with domCatalogs.js (~1,061.7 KiB without), down > 328 KiB from Wave-2's 1,526.1 KiB.
    expect(totalBytes).toBeLessThan(1240 * 1024);
    expect(totalBytes - catalogsBytes).toBeLessThan(1100 * 1024);
  });

  test("dom.js delegates icon catalogs to domCatalogs.js and stays compact", () => {
    const domText = readFileSync(join(UI_DIR, "dom.js"), "utf8");
    expect(domText.split("\n").length).toBeLessThan(1200);
    expect(staticRelativeDeps("dom.js")).toContain("domCatalogs.js");
    expect(domText).toContain("SYSTEM_ICON_CATALOG");
    expect(domText).toContain("BUTTON_ICON_CATALOG");
    expect(domText).toContain("ICON_PACK_GLYPHS");
    expect(domText).toContain("HOLIDAY_THEME_CRESTS");
  });

  test("shim synchronous exports work without importing *Full.js", async () => {
    const clock = await import("../resources/file_manager/ui/clockTools.js");
    const metrics = clock.dateMetrics(new Date("2026-06-15T12:00:00Z"));
    expect(metrics.localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(metrics.quarter).toBe(2);

    const dc = await import("../resources/file_manager/ui/datacompare.js");
    expect(
      dc.canCompareData([
        { name: "a.json", isDir: false },
        { name: "b.json", isDir: false },
      ]),
    ).toBe(true);
    expect(
      dc.canCompareText([
        { name: "a.txt", isDir: false },
        { name: "b.md", isDir: false },
      ]),
    ).toBe(true);

    const dbFiles = await import("../resources/file_manager/ui/dbFiles.js");
    expect(
      dbFiles.isSqliteFile({ path: "/tmp/nope.db", size: 0, mtimeMs: 0 }),
    ).toBe(false);
    expect(
      dbFiles.envFileMenuItems([
        { name: ".env", path: "/tmp/.env", isDir: false },
      ]).length,
    ).toBe(1);

    const dbStaging = await import("../resources/file_manager/ui/dbStaging.js");
    expect(
      dbStaging.importFileMenuItems([
        { name: "data.csv", path: "/tmp/data.csv", isDir: false },
      ]).length,
    ).toBe(1);
  });

  describe("cssLoader.js runtime activation", () => {
    const GLOBALS = ["document", "window"] as const;
    const saved = new Map<string, PropertyDescriptor | undefined>();
    let dom: JSDOM;
    let cssLoader: any;

    beforeAll(async () => {
      for (const k of GLOBALS) {
        saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
      }
      dom = new JSDOM(
        '<!doctype html><html><head><link rel="stylesheet" href="/ui/themeEffects.css" media="not all" /></head><body></body></html>',
        { url: "http://127.0.0.1/" },
      );
      (globalThis as any).window = dom.window;
      (globalThis as any).document = dom.window.document;
      const cssLoaderUrl = new URL(
        "../resources/file_manager/ui/cssLoader.js?wave3-css-test=1",
        import.meta.url,
      ).href;
      cssLoader = await import(cssLoaderUrl);
    });

    afterAll(() => {
      for (const k of GLOBALS) {
        const desc = saved.get(k);
        if (desc) Object.defineProperty(globalThis, k, desc);
        else delete (globalThis as any)[k];
      }
    });

    test("enableThemeEffectsCss flips deferred themeEffects.css to media=all", () => {
      const link = dom.window.document.querySelector(
        'link[href="/ui/themeEffects.css"]',
      ) as HTMLLinkElement;
      expect(link.media).toBe("not all");
      cssLoader.enableThemeEffectsCss();
      expect(link.media).toBe("all");
    });

    test("ensureStylesheet injects once and deduplicates repeat calls", () => {
      const p1 = cssLoader.ensureStylesheet("/ui/fileinfo.css");
      const p2 = cssLoader.ensureStylesheet("/ui/fileinfo.css");
      expect(p1).toBe(p2);
      const links = dom.window.document.querySelectorAll(
        'link[href="/ui/fileinfo.css"]',
      );
      expect(links.length).toBe(1);
    });
  });
});
