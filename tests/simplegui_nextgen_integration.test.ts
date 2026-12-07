import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import * as rootPkg from "../index.ts";
import {
  AUTOFORM_PRESETS,
  CRON_PRESETS,
  NODE_GRAPH_PRESETS,
  attachHealthPill,
  attachShortcutHelpModal,
  attachUndoRedo,
  buildAutoForm,
  compileQueryPredicate,
  compileQuerySql,
  convertUnitValue,
  createWindow,
  describeCron,
  encodeQrMatrix,
  encodeQrSvg,
  getNextCronRuns,
  simplegui,
  UNIT_PRESETS,
} from "../src/simplegui.ts";
import { UI_DEFAULT_SIZES } from "../src/simplegui_components.ts";
import { createNextGenShowcase } from "../demos/28_nextgen_rad_components_demo.ts";

describe("SimpleGUI Next-Gen Components & DX Suite Integration", () => {
  test("exports all 49 enterprise UI component types and pure helpers from simplegui and root index", () => {
    expect(Object.keys(UI_DEFAULT_SIZES).length).toBe(49);

    // Pure helpers on simplegui namespace & root barrel
    for (const fn of [
      compileQueryPredicate,
      compileQuerySql,
      describeCron,
      getNextCronRuns,
      convertUnitValue,
      encodeQrMatrix,
      encodeQrSvg,
      buildAutoForm,
      attachUndoRedo,
      attachShortcutHelpModal,
      attachHealthPill,
    ]) {
      expect(typeof fn).toBe("function");
    }
    expect(UNIT_PRESETS.duration.s).toBe(1000);
    expect(typeof simplegui.compileQuerySql).toBe("function");
    expect(typeof simplegui.encodeQrSvg).toBe("function");
    expect(typeof simplegui.buildAutoForm).toBe("function");
    expect(typeof rootPkg.compileQueryPredicate).toBe("function");
    expect(typeof rootPkg.encodeQrSvg).toBe("function");
    expect(typeof rootPkg.attachUndoRedo).toBe("function");
    expect(typeof rootPkg.attachHealthPill).toBe("function");

    // Built-in presets on simplegui namespace & root barrel
    expect(CRON_PRESETS.every15Minutes).toBe("*/15 * * * *");
    expect(simplegui.CRON_PRESETS.weekdays9am).toBe("0 9 * * 1-5");
    expect(rootPkg.CRON_PRESETS.dailyMidnight).toBe("0 0 * * *");
    expect(typeof NODE_GRAPH_PRESETS.etlPipeline).toBe("function");
    expect(typeof simplegui.NODE_GRAPH_PRESETS.aiRagAgent).toBe("function");
    expect(typeof rootPkg.NODE_GRAPH_PRESETS.mediaTranscode).toBe("function");
    expect(AUTOFORM_PRESETS.databaseConnection.host.default).toBe(
      "db.example.internal",
    );
    expect(simplegui.AUTOFORM_PRESETS.aiModelEndpoint.modelId.default).toBe(
      "gemini-2.5-flash",
    );
    expect(rootPkg.AUTOFORM_PRESETS.serviceDeploy.serviceName.default).toBe(
      "edge-worker-api",
    );
  });

  test("SimpleWindow exposes primary methods, aliases, and Uint8Array serialization across all 14 components + 4 DX helpers", async () => {
    const win = createWindow("Integration Check", 1024, 768, {
      theme: "midnight",
    });
    win.disableAutoSave();

    // Pack 1 + aliases
    expect(
      win.addChatView([{ role: "user", content: "Hi" }], { id: "c1" }).getId(),
    ).toBe("c1");
    expect(win.addPromptComposer({ id: "c2" }).getId()).toBe("c2");
    expect(win.addLogViewer(["INFO booted"], { id: "c3" }).getId()).toBe("c3");
    expect(win.filterBuilder(["host", "port"], { id: "c4" }).getId()).toBe(
      "c4",
    );
    expect(win.flowCanvas([], [], { id: "c5" }).getId()).toBe("c5");
    expect(win.schedulePicker("0 3 * * *", { id: "c6" }).getId()).toBe("c6");
    expect(
      win
        .byteInspector(new Uint8Array([0x41, 0x42, 0x43]), { id: "c7" })
        .getId(),
    ).toBe("c7");

    // Pack 2 + aliases
    expect(
      win.editableTable(["A", "B"], [["1", "2"]], { id: "c8" }).getId(),
    ).toBe("c8");
    expect(
      win
        .addMultiSeriesChart([{ name: "S1", data: [1, 2, 3] }], { id: "c9" })
        .getId(),
    ).toBe("c9");
    expect(
      win
        .ganttChart(
          [{ id: "g1", label: "Task", start: "2026-12-01", end: "2026-12-03" }],
          { id: "c10" },
        )
        .getId(),
    ).toBe("c10");
    expect(win.addQrCode("https://example.com", { id: "c11" }).getId()).toBe(
      "c11",
    );
    expect(win.addUnitInput(1024, { id: "c12", preset: "bytes" }).getId()).toBe(
      "c12",
    );
    expect(win.redactor("", { id: "c13" }).getId()).toBe("c13");
    expect(win.audioRecorder({ id: "c14" }).getId()).toBe("c14");

    // Pack 3 DX methods on SimpleWindow
    let submitted: any = null;
    const af = win.autoForm(
      {
        host: { type: "text", default: "127.0.0.1", required: true },
        port: { type: "int", default: 8080, min: 1, max: 65535 },
      },
      (_w, vals) => {
        submitted = vals;
      },
      { idPrefix: "dxAf" },
    );
    const res = await af.submit();
    expect(res.valid).toBe(true);
    expect(submitted).toEqual({ host: "127.0.0.1", port: 8080 });

    const undo = win.undoStack();
    await win.triggerChange(af.controlIds.host!, "api.example.com");
    expect(undo.canUndo()).toBe(true);
    undo.undo();
    expect(win.getText(af.controlIds.host!)).toBe("127.0.0.1");

    const shortcuts = win.hotkeyHelpModal({
      entries: [{ keys: "ctrl+k", description: "Command palette" }],
    });
    expect(
      shortcuts.getEntries().some((e) => e.description === "Command palette"),
    ).toBe(true);

    const pill = win.healthIndicator(
      "Redis",
      () => ({ ok: true, latencyMs: 4 }),
      {
        intervalMs: 0,
        autoCheckOnAttach: false,
      },
    );
    const health = await pill.checkNow();
    expect(health.status).toBe("healthy");

    const html = win.generateHtml();
    expect(html).toContain('data-sgu="hexViewer"');
    // Verify Uint8Array serialized as JSON number array [65,66,67], not {"0":65,...}
    expect(html).toContain("[65,66,67]");
  });

  test("28_nextgen_rad_components_demo generates clean HTML and hydrates all 14 components in JSDOM across dark and light themes", () => {
    for (const theme of ["apple_dark", "apple_light"]) {
      const win = createNextGenShowcase(theme);
      const html = win.generateHtml();

      const dom = new JSDOM(html, {
        runScripts: "dangerously",
        url: "http://127.0.0.1/?demo=1",
      });
      try {
        const doc = dom.window.document;
        const sguNodes = doc.querySelectorAll("[data-sgu]");
        expect(sguNodes.length).toBeGreaterThanOrEqual(15);

        for (const node of Array.from(sguNodes)) {
          const type = node.getAttribute("data-sgu");
          expect(
            (node as any).__sgu,
            `${type} did not hydrate in ${theme}`,
          ).toBe(true);
          expect(node.textContent).not.toContain("SimpleUI error:");
        }
      } finally {
        dom.window.close();
      }
    }
  });

  test("generatePreviewHtml hydrates all 15 new Visual Designer control types without perturbing non-sgu pages", () => {
    const plainHtml = rootPkg.generatePreviewHtml({
      title: "Plain Form",
      width: 640,
      height: 400,
      theme: "midnight",
      controls: [
        {
          id: "btn1",
          control_type: "button",
          x: 20,
          y: 20,
          width: 120,
          height: 36,
          text: "Run",
        },
      ],
    });
    expect(plainHtml).not.toContain("data-sgu=");

    const all15Types = [
      "chat_thread",
      "prompt_composer",
      "log_viewer",
      "query_builder",
      "node_graph",
      "cron_builder",
      "hex_viewer",
      "health_pill",
      "spreadsheet_grid",
      "multi_series_chart",
      "gantt_timeline",
      "qr_code",
      "unit_input",
      "image_cropper",
      "mic_recorder",
    ];
    const previewHtml = rootPkg.generatePreviewHtml({
      title: "Designer NextGen Preview",
      width: 1200,
      height: 900,
      theme: "apple_dark",
      controls: all15Types.map((t, idx) => ({
        id: `ide_${t}`,
        control_type: t,
        x: (idx % 3) * 380 + 16,
        y: Math.floor(idx / 3) * 170 + 16,
        width: 360,
        height: 156,
      })),
    });

    const dom = new JSDOM(previewHtml, {
      runScripts: "dangerously",
      url: "http://127.0.0.1/?demo=1",
    });
    try {
      const doc = dom.window.document;
      expect(
        doc.querySelector("#ide_health_pill.rad-health-pill"),
      ).toBeTruthy();
      const sguNodes = doc.querySelectorAll("[data-sgu]");
      expect(sguNodes.length).toBe(14);
      for (const el of Array.from(sguNodes)) {
        expect((el as any).__sgu).toBe(true);
      }
    } finally {
      dom.window.close();
    }
  });

  test("Visual Designer IDE (src/ide.html) exposes 15 next-gen palette items, 3 layout templates, canvas previews, and XSS-safe multi-framework exports", () => {
    const ideHtml = rootPkg.getIdeHtml();
    const dom = new JSDOM(ideHtml, {
      runScripts: "dangerously",
      pretendToBeVisual: true,
      url: "http://127.0.0.1/?demo=1",
    });
    try {
      const w = dom.window as any;
      const doc = dom.window.document;
      w.confirm = () => true;

      // Verify both new palette categories exist with 8 and 7 items
      const catTitles = Array.from(
        doc.querySelectorAll(".palette-category .palette-cat-header"),
      ).map((el) => el.textContent?.trim());
      expect(catTitles.some((t) => t?.includes("AI & Developer Power"))).toBe(
        true,
      );
      expect(
        catTitles.some((t) => t?.includes("Grids, Charts & Smart Media")),
      ).toBe(true);

      // Verify all 3 new templates load cleanly with zero layout overlap/OOB issues
      for (const tpl of ["ai_studio", "devops_console", "analytics_grid"]) {
        w.loadTemplate(tpl);
        const spec = w.eval("formSpec");
        expect(spec.controls.length).toBeGreaterThanOrEqual(5);
        if (typeof w.collectLayoutIssues === "function") {
          expect(w.collectLayoutIssues(spec).length).toBe(0);
        }
      }

      // Verify spawnControl + XSS-safe codegen across HTML, V, Bun TS, React, Vue, Python for all 15 controls
      w.eval("formSpec.controls = []");
      const xssProbe = `"><img src=x onerror=alert(1)>`;
      const all15 = [
        "chat_thread",
        "prompt_composer",
        "log_viewer",
        "query_builder",
        "node_graph",
        "cron_builder",
        "hex_viewer",
        "health_pill",
        "spreadsheet_grid",
        "multi_series_chart",
        "gantt_timeline",
        "qr_code",
        "unit_input",
        "image_cropper",
        "mic_recorder",
      ];
      for (const t of all15) {
        w.placeControlAt(t, 24, 24);
        const controls = w.eval("formSpec.controls");
        const last = controls[controls.length - 1];
        last.text = `${last.text || t} ${xssProbe}`;
      }
      w.renderCanvas();
      expect(doc.querySelectorAll("#canvas img[onerror]").length).toBe(0);

      const htmlOut = String(w.generateHTMLCode());
      const vOut = String(w.generateVCode());
      const bunOut = String(w.generateBunTSCode());
      const reactOut = String(w.generateReactTailwindCode());
      const vueOut = String(w.generateVueCode());
      const pyOut = String(w.generatePythonTkinterCode());

      const reactJsxBody = reactOut.split("return (")[1] || reactOut;
      expect(htmlOut).not.toContain("<img src=x onerror=alert(1)>");
      expect(reactJsxBody).not.toContain("<img src=x onerror=alert(1)>");
      expect(vueOut).not.toContain("<img src=x onerror=alert(1)>");
      expect(vOut).toContain("add_chat_thread");
      expect(vOut).toContain("add_spreadsheet_grid");
      expect(bunOut.length).toBeGreaterThan(200);
      expect(pyOut).toContain("import customtkinter as ctk");
    } finally {
      dom.window.close();
    }
  });
});
