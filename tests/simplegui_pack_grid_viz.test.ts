import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { UI_CLIENT_HTML } from "../src/simplegui_components.ts";
import {
  PACK_GRID_VIZ_CSS,
  PACK_GRID_VIZ_JS,
  PACK_GRID_VIZ_SIZES,
  UNIT_PRESETS,
  convertUnitValue,
  encodeQrMatrix,
  encodeQrSvg,
  type ChartClickPayload,
  type ChartSeries,
  type GanttChangePayload,
  type GanttTask,
  type GridVizComponentType,
  type ImageCropperState,
  type MicRecorderPayload,
  type QrCodeClickPayload,
  type SpreadsheetChangePayload,
  type SpreadsheetClickPayload,
  type UnitValuePayload,
} from "../src/simplegui_pack_grid_viz.ts";

function extractBaseSimpleUIScript(): string {
  const m = UI_CLIENT_HTML.match(
    /<script id="sgu-script">([\s\S]*?)<\/script>/,
  );
  if (!m?.[1])
    throw new Error("Failed to extract sgu-script from UI_CLIENT_HTML");
  return m[1];
}

function escapeJsonAttr(obj: Record<string, any>): string {
  return JSON.stringify(obj)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function createHydratedDom(
  bodyHtml: string,
  beforeBoot?: (win: any) => void,
): { dom: JSDOM; win: any; doc: Document; SimpleUI: any } {
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body>${bodyHtml}</body></html>`,
    {
      runScripts: "outside-only",
      url: "http://127.0.0.1:4321/",
    },
  );
  const win = dom.window as any;
  if (!win.PointerEvent) {
    win.PointerEvent = class PointerEvent extends win.MouseEvent {
      pointerId: number;
      constructor(type: string, init: any = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    };
  }
  if (beforeBoot) beforeBoot(win);
  win.eval(extractBaseSimpleUIScript());
  win.eval(PACK_GRID_VIZ_JS);
  return {
    dom,
    win,
    doc: win.document as Document,
    SimpleUI: win.SimpleUI,
  };
}

describe("Pack 2: Bundle & String.raw invariants", () => {
  test("PACK_GRID_VIZ_JS parses cleanly via new Function and obeys String.raw safety rules", () => {
    expect(() => new Function(PACK_GRID_VIZ_JS)).not.toThrow();

    for (const [name, blob] of [
      ["PACK_GRID_VIZ_CSS", PACK_GRID_VIZ_CSS],
      ["PACK_GRID_VIZ_JS", PACK_GRID_VIZ_JS],
    ] as const) {
      expect(blob.includes("`"), `${name} contains backtick`).toBe(false);
      expect(
        blob.includes("${"),
        `${name} contains template interpolation`,
      ).toBe(false);
      expect(
        blob.toLowerCase().includes("</script>"),
        `${name} contains </script>`,
      ).toBe(false);
      expect(
        blob.toLowerCase().includes("</style>"),
        `${name} contains </style>`,
      ).toBe(false);
    }

    // Combined sgu-script concatenation simulation
    const combinedJs = extractBaseSimpleUIScript() + "\n" + PACK_GRID_VIZ_JS;
    expect(() => new Function(combinedJs)).not.toThrow();
  });

  test("PACK_GRID_VIZ_SIZES & PACK_GRID_VIZ_CSS cover all 7 component types and theme/a11y rules", () => {
    const expectedSizes: Record<GridVizComponentType, [number, number]> = {
      spreadsheetGrid: [640, 320],
      multiSeriesChart: [580, 280],
      ganttTimeline: [640, 300],
      qrCode: [220, 260],
      unitInput: [260, 42],
      imageCropper: [480, 320],
      micRecorder: [360, 96],
    };
    expect(PACK_GRID_VIZ_SIZES).toEqual(expectedSizes);

    expect(PACK_GRID_VIZ_CSS).toContain("--card-bg");
    expect(PACK_GRID_VIZ_CSS).toContain("--input-bg");
    expect(PACK_GRID_VIZ_CSS).toContain("--theme-fg");
    expect(PACK_GRID_VIZ_CSS).toContain("--theme-muted");
    expect(PACK_GRID_VIZ_CSS).toContain("--accent");
    expect(PACK_GRID_VIZ_CSS).toContain("--sg-hairline");
    expect(PACK_GRID_VIZ_CSS).toContain("color-mix(in srgb");
    expect(PACK_GRID_VIZ_CSS).toContain(":focus-visible");
    expect(PACK_GRID_VIZ_CSS).toContain("prefers-reduced-motion:reduce");
  });
});

describe("Pack 2 Pure Helpers: ISO/IEC 18004 QR Code Encoder", () => {
  function assertFinderAt(matrix: boolean[][], topR: number, leftC: number) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const onOuterRing = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        expect(matrix[topR + r]?.[leftC + c]).toBe(onOuterRing || inCore);
      }
    }
  }

  test("encodes Version 1..10 matrices with valid finder, separator, timing, alignment, and dark modules", () => {
    // Empty & short payload -> Version 1 (21x21)
    const mEmpty = encodeQrMatrix("", "L");
    expect(mEmpty.length).toBe(21);
    expect(mEmpty[0]?.length).toBe(21);

    const mV1 = encodeQrMatrix("https://bun.sh", "M");
    expect(mV1.length).toBe(21);
    assertFinderAt(mV1, 0, 0);
    assertFinderAt(mV1, 0, 21 - 7);
    assertFinderAt(mV1, 21 - 7, 0);

    // 1-module white separator around top-left finder
    for (let i = 0; i < 8; i++) {
      expect(mV1[7]?.[i]).toBe(false);
      expect(mV1[i]?.[7]).toBe(false);
    }

    // Timing patterns along row 6 and col 6 between separators
    for (let i = 8; i < 21 - 8; i++) {
      expect(mV1[6]?.[i]).toBe(i % 2 === 0);
      expect(mV1[i]?.[6]).toBe(i % 2 === 0);
    }

    // Dark module at (size - 8, 8)
    expect(mV1[21 - 8]?.[8]).toBe(true);

    // Multi-byte UTF-8 payload -> Version 2+ with alignment pattern
    const mUtf8 = encodeQrMatrix("Studio QR 🚀 日本語テスト 12345", "Q");
    expect(mUtf8.length).toBeGreaterThanOrEqual(25);
    expect((mUtf8.length - 17) % 4).toBe(0);
    assertFinderAt(mUtf8, 0, 0);
    assertFinderAt(mUtf8, 0, mUtf8.length - 7);
    assertFinderAt(mUtf8, mUtf8.length - 7, 0);
    expect(mUtf8[mUtf8.length - 8]?.[8]).toBe(true);

    // Version 2 specifically (25x25) has 5x5 alignment pattern centered at (18, 18)
    const mV2 = encodeQrMatrix("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "L");
    expect(mV2.length).toBe(25);
    expect(mV2[18]?.[18]).toBe(true);
    expect(mV2[17]?.[18]).toBe(false);
    expect(mV2[16]?.[16]).toBe(true);

    // Version 10 payload (220 ASCII bytes at EC Level L -> Version 10 = 57x57)
    const longPayload = "X".repeat(240);
    const mV10 = encodeQrMatrix(longPayload, "L");
    expect(mV10.length).toBe(57);
    assertFinderAt(mV10, 0, 0);
    expect(mV10[57 - 8]?.[8]).toBe(true);

    // Exceeding Version 10 throws cleanly
    expect(() => encodeQrMatrix("Z".repeat(400), "H")).toThrow();
  });

  test("verifies BCH(15,5) format bits & BCH(18,6) version-info bits on generated matrices", () => {
    for (const level of ["L", "M", "Q", "H"] as const) {
      const mat = encodeQrMatrix("ISO-18004 Format Check", level);
      const sz = mat.length;

      // Read copy 1 of 15-bit format info around top-left finder
      let fmt1 = 0;
      const bitAt = (r: number, c: number) => (mat[r]?.[c] ? 1 : 0);
      for (let i = 0; i <= 5; i++) fmt1 |= bitAt(i, 8) << i;
      fmt1 |= bitAt(7, 8) << 6;
      fmt1 |= bitAt(8, 8) << 7;
      fmt1 |= bitAt(8, 7) << 8;
      for (let i = 9; i < 15; i++) fmt1 |= bitAt(8, 14 - i) << i;

      // Read copy 2 split across top-right and bottom-left
      let fmt2 = 0;
      for (let i = 0; i < 8; i++) fmt2 |= bitAt(8, sz - 1 - i) << i;
      for (let i = 8; i < 15; i++) fmt2 |= bitAt(sz - 15 + i, 8) << i;

      expect(fmt1).toBe(fmt2);
      const unmasked = fmt1 ^ 0x5412;
      // Remainder mod 0x537 must be 0
      let rem = unmasked;
      for (let b = 14; b >= 10; b--) {
        if ((rem >>> b) & 1) rem ^= 0x537 << (b - 10);
      }
      expect(rem).toBe(0);
    }

    // Version 7 payload (e.g. 130 bytes at EC Level L -> Version 7 = 45x45)
    const matV7 = encodeQrMatrix("V".repeat(140), "L");
    expect(matV7.length).toBe(45);
    let vInfoBL = 0;
    let vInfoTR = 0;
    for (let i = 0; i < 18; i++) {
      const a = 45 - 11 + (i % 3);
      const b = Math.floor(i / 3);
      if (matV7[a]?.[b]) vInfoBL |= 1 << i;
      if (matV7[b]?.[a]) vInfoTR |= 1 << i;
    }
    expect(vInfoBL).toBe(vInfoTR);
    expect(vInfoBL >>> 12).toBe(7);
    let vRem = vInfoBL;
    for (let b = 17; b >= 12; b--) {
      if ((vRem >>> b) & 1) vRem ^= 0x1f25 << (b - 12);
    }
    expect(vRem).toBe(0);
  });

  test("encodeQrSvg enforces quiet-zone margin, crisp path runs, and safe attribute escaping", () => {
    const svg = encodeQrSvg("RAD Studio", {
      size: 240,
      margin: 4,
      fg: '#112233" onclick="alert(1)',
      bg: "#ffffff",
      ecLevel: "H",
    });
    // Version 2 at H (capacity 16 bytes, "RAD Studio" = 10 bytes) -> 21 or 25 modules + 8 quiet zone
    const mat = encodeQrMatrix("RAD Studio", "H");
    const expectedView = mat.length + 8;
    expect(svg).toContain(`width="240"`);
    expect(svg).toContain(`viewBox="0 0 ${expectedView} ${expectedView}"`);
    expect(svg).toContain(`shape-rendering="crispEdges"`);
    expect(svg).not.toContain(`onclick="alert(1)"`);
    expect(svg).toContain(`&quot;`);
    // Quiet zone means no dark path starts at coordinate 0..3 when margin=4
    expect(svg).not.toContain("M0 ");
    expect(svg).not.toContain("M1 ");
  });
});

describe("Pack 2 Pure Helpers: UNIT_PRESETS & convertUnitValue", () => {
  test("converts all built-in presets (duration, bytes, length, temperature, frequency) and custom maps", () => {
    expect(Object.keys(UNIT_PRESETS)).toEqual([
      "duration",
      "bytes",
      "length",
      "temperature",
      "frequency",
    ]);

    // Duration
    expect(convertUnitValue(1500, "ms", "s")).toBe(1.5);
    expect(convertUnitValue(2, "h", "min")).toBe(120);
    expect(convertUnitValue(0.5, "min", "ms")).toBe(30_000);

    // Bytes
    expect(convertUnitValue(2048, "B", "KB")).toBe(2);
    expect(convertUnitValue(1.5, "GB", "MB")).toBe(1536);
    expect(convertUnitValue(1, "TB", "GB")).toBe(1024);

    // Length
    expect(convertUnitValue(32, "px", "rem")).toBe(2);
    expect(convertUnitValue(1.5, "em", "px")).toBe(24);
    expect(convertUnitValue(16, "px", "%")).toBe(100);
    expect(convertUnitValue(50, "%", "rem")).toBe(0.5);

    // Temperature (affine C / F / K)
    expect(convertUnitValue(0, "C", "F")).toBeCloseTo(32, 8);
    expect(convertUnitValue(100, "C", "F")).toBeCloseTo(212, 8);
    expect(convertUnitValue(212, "F", "C")).toBeCloseTo(100, 8);
    expect(convertUnitValue(-40, "C", "F")).toBeCloseTo(-40, 8);
    expect(convertUnitValue(0, "C", "K")).toBeCloseTo(273.15, 8);
    expect(convertUnitValue(373.15, "K", "F")).toBeCloseTo(212, 8);

    // Frequency
    expect(convertUnitValue(2.4, "GHz", "MHz")).toBeCloseTo(2400, 8);
    expect(convertUnitValue(500, "Hz", "kHz")).toBeCloseTo(0.5, 8);

    // Custom multiplicative map
    const custom = { pt: 4 / 3, px: 1, pc: 16 };
    expect(convertUnitValue(12, "pt", "px", custom)).toBeCloseTo(16, 8);
    expect(convertUnitValue(1, "pc", "pt", custom)).toBeCloseTo(12, 8);

    // Edge cases
    expect(Number.isNaN(convertUnitValue(Number.NaN, "ms", "s"))).toBe(true);
    expect(() => convertUnitValue(10, "ms", "GHz")).toThrow();
  });
});

describe("Pack 2 JSDOM Hydration & Component Suite", () => {
  test("1. spreadsheetGrid: virtualization, pinned cols, sorting, inline edit, keyboard nav, TSV paste & SimpleUI.call", () => {
    const initialRows = Array.from({ length: 500 }, (_, i) => ({
      id: `R-${i + 1}`,
      service: i % 2 === 0 ? "Auth" : "Billing",
      latency: (i + 1) * 10,
      tier: i % 2 === 0 ? "prod" : "stage",
      enabled: i % 2 === 0,
    }));

    const cfg = {
      columns: [
        { key: "id", label: "ID", type: "readonly", width: 80, pinned: true },
        {
          key: "service",
          label: "Service",
          type: "text",
          width: 120,
          pinned: true,
        },
        { key: "latency", label: "Latency (ms)", type: "number", width: 110 },
        {
          key: "tier",
          label: "Tier",
          type: "select",
          options: ["prod", "stage", "dev"],
          width: 100,
        },
        { key: "enabled", label: "Active", type: "checkbox", width: 80 },
      ],
      rows: initialRows,
      rowHeight: 30,
    };

    const changes: SpreadsheetChangePayload[] = [];
    const clicks: SpreadsheetClickPayload[] = [];
    const { win, doc, SimpleUI } = createHydratedDom(
      `<div id="grid1"><div data-sgu="spreadsheetGrid" data-cfg="${escapeJsonAttr(cfg)}"></div></div>`,
      (w) => {
        w.on_grid1_change = (p: SpreadsheetChangePayload) => changes.push(p);
        w.on_grid1_click = (p: SpreadsheetClickPayload) => clicks.push(p);
      },
    );

    // Virtualized: 500 rows total, but only ~15 visible + overscan rows mounted in DOM
    const renderedRows = doc.querySelectorAll("#grid1 .sgu-sg-row");
    expect(renderedRows.length).toBeGreaterThan(5);
    expect(renderedRows.length).toBeLessThan(40);

    // Pinned columns have sticky class and cumulative left offsets (44px gutter + 80px ID)
    const headerCells = doc.querySelectorAll("#grid1 .sgu-sg-th");
    expect((headerCells[1] as HTMLElement).style.left).toBe("44px");
    expect((headerCells[2] as HTMLElement).style.left).toBe("124px");

    // Click a cell -> emits click & sets active cell
    const cell01 = doc.querySelector(
      '#grid1 .sgu-sg-cell[data-row="0"][data-col="1"]',
    ) as HTMLElement;
    cell01.click();
    expect(clicks.length).toBe(1);
    expect(clicks[0]).toEqual({ row: 0, col: 1, value: "Auth" });

    // Double-click inline edit + Enter commit
    cell01.dispatchEvent(new win.MouseEvent("dblclick", { bubbles: true }));
    const editor = doc.querySelector("#grid1 .sgu-sg-ed") as HTMLInputElement;
    expect(editor).not.toBeNull();
    editor.value = "Gateway";
    editor.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );

    expect(changes.length).toBe(1);
    expect(changes[0]?.key).toBe("service");
    expect(changes[0]?.oldValue).toBe("Auth");
    expect(changes[0]?.newValue).toBe("Gateway");
    expect(changes[0]?.dirtyCount).toBe(1);

    // Dirty indicator class is present on edited cell
    const editedCell = doc.querySelector(
      '#grid1 .sgu-sg-cell[data-row="0"][data-col="1"]',
    ) as HTMLElement;
    expect(editedCell.classList.contains("sgu-dirty")).toBe(true);

    // Keyboard navigation on viewport + Escape cancel during edit
    const vp = doc.querySelector("#grid1 .sgu-sg-vp") as HTMLElement;
    vp.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    vp.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    const numEd = doc.querySelector("#grid1 .sgu-sg-ed") as HTMLInputElement;
    expect(numEd.type).toBe("number");
    numEd.value = "9999";
    numEd.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(SimpleUI.call("grid1", "getCell", [1, "latency"])).toBe(20);

    // TSV paste event + pasteTsv API
    SimpleUI.call("grid1", "pasteTsv", [
      "Search\t42\tdev\tfalse\nEdge\t88\tprod\ttrue\n",
      1,
      1,
    ]);
    expect(SimpleUI.call("grid1", "getCell", [1, "service"])).toBe("Search");
    expect(SimpleUI.call("grid1", "getCell", [1, "latency"])).toBe(42);
    expect(SimpleUI.call("grid1", "getCell", [1, "tier"])).toBe("dev");
    expect(SimpleUI.call("grid1", "getCell", [1, "enabled"])).toBe(false);
    expect(SimpleUI.call("grid1", "getCell", [2, "service"])).toBe("Edge");
    expect(
      SimpleUI.call("grid1", "getDirtyCells").length,
    ).toBeGreaterThanOrEqual(5);

    // Header click sorting (Latency asc -> desc)
    const latencyTh = doc.querySelector(
      '#grid1 .sgu-sg-th[data-col="2"]',
    ) as HTMLElement;
    latencyTh.click(); // asc
    expect(SimpleUI.call("grid1", "getCell", [0, "latency"])).toBe(10);
    latencyTh.click(); // desc -> max latency 5000 at row 0
    expect(SimpleUI.call("grid1", "getCell", [0, "latency"])).toBe(5000);
    latencyTh.click(); // back to original order

    // setCell, clearDirty, and Reset Edits button
    SimpleUI.call("grid1", "setCell", [0, "latency", 77]);
    expect(SimpleUI.call("grid1", "getCell", [0, 2])).toBe(77);

    const resetBtn = doc.querySelector(
      '#grid1 button[data-action="reset"]',
    ) as HTMLButtonElement;
    resetBtn.click();
    expect(SimpleUI.call("grid1", "getDirtyCells")).toEqual([]);
    expect(SimpleUI.call("grid1", "getCell", [0, "service"])).toBe("Auth");

    // setRows + clearDirty (note: SimpleUI.call takes args array, so [rows])
    SimpleUI.call("grid1", "setRows", [[[1, "Alpha", 5, "prod", true]]]);
    SimpleUI.call("grid1", "setCell", [0, 1, "Beta"]);
    expect(SimpleUI.call("grid1", "getDirtyCells").length).toBe(1);
    SimpleUI.call("grid1", "clearDirty");
    expect(SimpleUI.call("grid1", "getDirtyCells").length).toBe(0);
    expect(SimpleUI.call("grid1", "getRows")).toEqual([
      [1, "Beta", 5, "prod", true],
    ]);

    // Inline <select> edit + checkbox toggle + DOM paste event
    const selectCell = doc.querySelector(
      '#grid1 .sgu-sg-cell[data-row="0"][data-col="3"]',
    ) as HTMLElement;
    selectCell.dispatchEvent(new win.MouseEvent("dblclick", { bubbles: true }));
    const selEd = doc.querySelector(
      "#grid1 select.sgu-sg-ed",
    ) as HTMLSelectElement;
    expect(selEd).not.toBeNull();
    selEd.value = "stage";
    selEd.dispatchEvent(new win.Event("change", { bubbles: true }));
    expect(SimpleUI.call("grid1", "getCell", [0, "tier"])).toBe("stage");

    const chk = doc.querySelector(
      '#grid1 .sgu-sg-cell[data-row="0"][data-col="4"] input[type="checkbox"]',
    ) as HTMLInputElement;
    chk.checked = false;
    chk.dispatchEvent(new win.Event("change", { bubbles: true }));
    expect(SimpleUI.call("grid1", "getCell", [0, "enabled"])).toBe(false);

    const cell01Again = doc.querySelector(
      '#grid1 .sgu-sg-cell[data-row="0"][data-col="1"]',
    ) as HTMLElement;
    cell01Again.click();
    const pasteEv = new win.Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as any;
    pasteEv.clipboardData = { getData: () => "Gamma\t99" };
    vp.dispatchEvent(pasteEv);
    expect(SimpleUI.call("grid1", "getCell", [0, "service"])).toBe("Gamma");
    expect(SimpleUI.call("grid1", "getCell", [0, "latency"])).toBe(99);
  });

  test("2. multiSeriesChart: line/area/bar/stackedBar variants, legend toggle, thresholds, crosshair tooltip & click", () => {
    const cfg = {
      variant: "area",
      title: "Throughput",
      labels: ["10:00", "10:05", "10:10", "10:15"],
      series: [
        { name: "Ingress", data: [120, 180, 150, 240], color: "#38bdf8" },
        { name: "Egress", data: [80, 95, 110, 130], color: "#a78bfa" },
      ],
      thresholds: [{ value: 200, label: "SLA Cap", color: "#ef4444" }],
      unit: " req/s",
    };

    const clicks: ChartClickPayload[] = [];
    const { win, doc, SimpleUI } = createHydratedDom(
      `<div id="chart1"><div data-sgu="multiSeriesChart" data-cfg="${escapeJsonAttr(cfg)}"></div></div>`,
      (w) => {
        w.on_chart1_click = (p: ChartClickPayload) => clicks.push(p);
      },
    );

    expect(doc.querySelector("#chart1 .sgu-msc-thresh")).not.toBeNull();
    const threshRect = doc.querySelector(
      "#chart1 rect.sgu-msc-thresh-pill",
    ) as SVGRectElement;
    const threshText = doc.querySelector(
      "#chart1 text.sgu-msc-thresh-lbl",
    ) as SVGTextElement;
    expect(threshRect).not.toBeNull();
    expect(threshText).not.toBeNull();
    expect(threshRect.getAttribute("rx")).toBe("4");
    expect(threshRect.getAttribute("height")).toBe("13");
    expect(threshRect.getAttribute("stroke")).toBe("#ef4444");
    expect(Number(threshRect.getAttribute("x"))).toBe(54); // padL (46) + 8
    expect(threshText.getAttribute("text-anchor")).toBe("start");
    expect(threshText.textContent).toBe("SLA Cap");
    expect(doc.querySelectorAll("#chart1 .sgu-msc-pill").length).toBe(2);
    expect(doc.querySelectorAll("#chart1 .sgu-msc-pt").length).toBe(8);

    // Pointer hover displays crosshair + tooltip
    const svg = doc.querySelector("#chart1 svg")!;
    svg.dispatchEvent(
      new win.PointerEvent("pointermove", { clientX: 250, bubbles: true }),
    );
    const tip = doc.querySelector("#chart1 .sgu-msc-tip") as HTMLElement;
    expect(tip.style.display).toBe("block");
    expect(tip.textContent).toContain("Ingress");
    expect(tip.textContent).toContain("Egress");

    svg.dispatchEvent(new win.PointerEvent("pointerleave", { bubbles: true }));
    expect(tip.style.display).toBe("none");

    // Click data point
    const firstPt = doc.querySelector(
      '#chart1 .sgu-msc-pt[data-series="Ingress"][data-index="2"]',
    ) as SVGElement;
    firstPt.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
    expect(clicks[0]).toEqual({
      series: "Ingress",
      seriesIndex: 0,
      index: 2,
      label: "10:10",
      value: 150,
    });

    // Toggle series visibility via legend pill and via API
    const egressPill = doc.querySelector(
      '#chart1 .sgu-msc-pill[data-series="Egress"]',
    ) as HTMLButtonElement;
    egressPill.click();
    expect(SimpleUI.call("chart1", "getSeries")[1].hidden).toBe(true);
    expect(doc.querySelectorAll("#chart1 .sgu-msc-pt").length).toBe(4);

    SimpleUI.call("chart1", "toggleSeries", ["Egress"]);
    expect(SimpleUI.call("chart1", "getSeries")[1].hidden).toBe(false);

    // Switch data & check bar + stackedBar rendering
    const { doc: barDoc } = createHydratedDom(
      `<div id="chartBar"><div data-sgu="multiSeriesChart" data-cfg="${escapeJsonAttr(
        {
          ...cfg,
          variant: "stackedBar",
        },
      )}"></div></div>`,
    );
    expect(barDoc.querySelectorAll("#chartBar .sgu-msc-bar").length).toBe(8);

    SimpleUI.call("chart1", "setSeries", [
      [{ name: "CPU", data: [10, 20, 30] }],
      ["T1", "T2", "T3"],
    ]);
    expect(SimpleUI.call("chart1", "getSeries").length).toBe(1);
  });

  test("3. ganttTimeline: task rows, Today marker, dependency SVG paths, pointer drag shift/resize & API", () => {
    const tasks: GanttTask[] = [
      {
        id: "spec",
        label: "Write Spec",
        group: "Plan",
        start: "2026-05-04",
        end: "2026-05-06",
        progress: 100,
      },
      {
        id: "impl",
        label: "Build Pack",
        group: "Dev",
        start: "2026-05-07",
        end: "2026-05-11",
        progress: 60,
        dependsOn: ["spec"],
      },
    ];

    const changes: GanttChangePayload[] = [];
    const clicks: GanttTask[] = [];
    const { win, doc, SimpleUI } = createHydratedDom(
      `<div id="gantt1"><div data-sgu="ganttTimeline" data-cfg="${escapeJsonAttr(
        {
          title: "Q2 Roadmap",
          today: "2026-05-08",
          dayWidth: 30,
          tasks,
        },
      )}"></div></div>`,
      (w) => {
        w.on_gantt1_change = (p: GanttChangePayload) => changes.push(p);
        w.on_gantt1_click = (t: GanttTask) => clicks.push(t);
      },
    );

    expect(doc.querySelector("#gantt1 .sgu-gt-today")).not.toBeNull();
    expect(doc.querySelectorAll("#gantt1 .sgu-gt-dep").length).toBe(1);
    expect(doc.querySelectorAll("#gantt1 .sgu-gt-bar").length).toBe(2);

    // Drag-shift "spec" bar right by 2 days (+60px at dayWidth=30)
    const specBar = doc.querySelector(
      '#gantt1 .sgu-gt-bar[data-task-id="spec"]',
    ) as HTMLElement;
    specBar.dispatchEvent(
      new win.PointerEvent("pointerdown", {
        clientX: 100,
        pointerId: 1,
        bubbles: true,
      }),
    );
    specBar.dispatchEvent(
      new win.PointerEvent("pointermove", {
        clientX: 160,
        pointerId: 1,
        bubbles: true,
      }),
    );
    specBar.dispatchEvent(
      new win.PointerEvent("pointerup", {
        clientX: 160,
        pointerId: 1,
        bubbles: true,
      }),
    );

    expect(changes.length).toBe(1);
    expect(changes[0]?.task.start).toBe("2026-05-06");
    expect(changes[0]?.task.end).toBe("2026-05-08");

    // Resize end grip of "impl" by +1 day (+30px)
    const implEndGrip = doc.querySelector(
      '#gantt1 .sgu-gt-bar[data-task-id="impl"] [data-grip="end"]',
    ) as HTMLElement;
    implEndGrip.dispatchEvent(
      new win.PointerEvent("pointerdown", {
        clientX: 200,
        pointerId: 2,
        bubbles: true,
      }),
    );
    implEndGrip.dispatchEvent(
      new win.PointerEvent("pointermove", {
        clientX: 230,
        pointerId: 2,
        bubbles: true,
      }),
    );
    implEndGrip.dispatchEvent(
      new win.PointerEvent("pointerup", {
        clientX: 230,
        pointerId: 2,
        bubbles: true,
      }),
    );
    expect(changes.length).toBe(2);
    expect(changes[1]?.task.end).toBe("2026-05-12");

    // Click without dragging emits click
    const implBar = doc.querySelector(
      '#gantt1 .sgu-gt-bar[data-task-id="impl"]',
    ) as HTMLElement;
    implBar.dispatchEvent(
      new win.PointerEvent("pointerdown", {
        clientX: 150,
        pointerId: 3,
        bubbles: true,
      }),
    );
    implBar.dispatchEvent(
      new win.PointerEvent("pointerup", {
        clientX: 150,
        pointerId: 3,
        bubbles: true,
      }),
    );
    expect(clicks.length).toBe(1);
    expect(clicks[0]?.id).toBe("impl");

    // Instance API: updateTask, setTasks, getTasks
    const updated = SimpleUI.call("gantt1", "updateTask", [
      "impl",
      { progress: 90 },
    ]);
    expect(updated.progress).toBe(90);
    expect(SimpleUI.call("gantt1", "getTasks").length).toBe(2);
    SimpleUI.call("gantt1", "setTasks", [
      [{ id: "ship", label: "Ship", start: "2026-05-15", end: "2026-05-16" }],
    ]);
    expect(SimpleUI.call("gantt1", "getTasks").length).toBe(1);
  });

  test("4. qrCode: client SVG matches server ISO/IEC 18004 encoder, Copy/SVG events & SimpleUI.call", () => {
    const clicks: QrCodeClickPayload[] = [];
    const { doc, SimpleUI } = createHydratedDom(
      `<div id="qr1"><div data-sgu="qrCode" data-cfg="${escapeJsonAttr({
        text: "https://example.org/studio",
        title: "Scan Link",
        ecLevel: "M",
        size: 160,
      })}"></div></div>`,
      (w) => {
        w.on_qr1_click = (p: QrCodeClickPayload) => clicks.push(p);
      },
    );

    const clientSvg = SimpleUI.call("qr1", "getSvg") as string;
    const serverSvg = encodeQrSvg("https://example.org/studio", {
      size: 160,
      ecLevel: "M",
    });
    expect(clientSvg).toBe(serverSvg);
    expect(doc.querySelector("#qr1 svg")).not.toBeNull();

    (
      doc.querySelector('#qr1 button[data-action="copy"]') as HTMLButtonElement
    ).click();
    (
      doc.querySelector('#qr1 button[data-action="svg"]') as HTMLButtonElement
    ).click();
    expect(clicks.map((c) => c.action)).toEqual(["copy", "svg"]);

    SimpleUI.call("qr1", "setValue", ["Updated QR Payload"]);
    expect(SimpleUI.call("qr1", "getValue")).toBe("Updated QR Payload");
    expect(SimpleUI.call("qr1", "getSvg")).toBe(
      encodeQrSvg("Updated QR Payload", { size: 160, ecLevel: "M" }),
    );
  });

  test("5. unitInput: converts displayed value on unit switch while emitting normalized base value", () => {
    const changes: UnitValuePayload[] = [];
    const { win, doc, SimpleUI } = createHydratedDom(
      `<div id="unit1"><div data-sgu="unitInput" data-cfg="${escapeJsonAttr({
        preset: "duration",
        baseUnit: "ms",
        unit: "ms",
        value: 1500,
        label: "Timeout",
      })}"></div></div>`,
      (w) => {
        w.on_unit1_change = (p: UnitValuePayload) => changes.push(p);
      },
    );

    const inp = doc.querySelector(
      "#unit1 input.sgu-ui-inp",
    ) as HTMLInputElement;
    const sel = doc.querySelector(
      "#unit1 select.sgu-ui-sel",
    ) as HTMLSelectElement;
    expect(inp.value).toBe("1500");

    // Switch unit from ms -> s: display converts cleanly to 1.5, normalized base value stays 1500
    sel.value = "s";
    sel.dispatchEvent(new win.Event("change", { bubbles: true }));
    expect(inp.value).toBe("1.5");
    expect(changes[0]).toEqual({
      value: 1500,
      displayValue: 1.5,
      unit: "s",
      baseUnit: "ms",
      formatted: "1.5 s",
    });

    // Type "3" in s -> emits normalized base value 3000 ms
    inp.value = "3";
    inp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(changes[1]?.value).toBe(3000);
    expect(changes[1]?.displayValue).toBe(3);

    // Instance API: setValue & setUnit
    SimpleUI.call("unit1", "setValue", [120_000, "min"]);
    expect(SimpleUI.call("unit1", "getValue")).toEqual({
      value: 120_000,
      displayValue: 2,
      unit: "min",
      baseUnit: "ms",
      formatted: "2 min",
    });
    SimpleUI.call("unit1", "setUnit", ["s"]);
    expect(inp.value).toBe("120");

    // Temperature affine C -> F & convertOnSwitch: false + custom units
    const {
      win: w2,
      doc: d2,
      SimpleUI: U2,
    } = createHydratedDom(
      `<div id="temp1"><div data-sgu="unitInput" data-cfg="${escapeJsonAttr({
        preset: "temperature",
        baseUnit: "C",
        unit: "C",
        value: 100,
      })}"></div></div>` +
        `<div id="cust1"><div data-sgu="unitInput" data-cfg="${escapeJsonAttr({
          units: { ea: 1, doz: 12 },
          baseUnit: "ea",
          unit: "ea",
          value: 2,
          convertOnSwitch: false,
        })}"></div></div>`,
    );
    const tempSel = d2.querySelector("#temp1 select") as HTMLSelectElement;
    tempSel.value = "F";
    tempSel.dispatchEvent(new w2.Event("change", { bubbles: true }));
    expect(U2.call("temp1", "getValue")).toEqual({
      value: 100,
      displayValue: 212,
      unit: "F",
      baseUnit: "C",
      formatted: "212 F",
    });

    const custSel = d2.querySelector("#cust1 select") as HTMLSelectElement;
    custSel.value = "doz";
    custSel.dispatchEvent(new w2.Event("change", { bubbles: true }));
    // With convertOnSwitch: false, display stays 2 ("2 doz") so base value becomes 24 ea!
    expect(U2.call("cust1", "getValue")).toEqual({
      value: 24,
      displayValue: 2,
      unit: "doz",
      baseUnit: "ea",
      formatted: "2 doz",
    });
  });

  test("6. imageCropper: headless fallback + mocked 2D context, redaction tools, aspect presets, undo/reset & Apply", () => {
    const changes: ImageCropperState[] = [];
    const clicks: ImageCropperState[] = [];
    const drawCalls: string[] = [];

    const { win, doc, SimpleUI } = createHydratedDom(
      `<div id="crop1"><div data-sgu="imageCropper" data-cfg="${escapeJsonAttr({
        canvasWidth: 400,
        canvasHeight: 240,
      })}"></div></div>`,
      (w) => {
        w.on_crop1_change = (s: ImageCropperState) => changes.push(s);
        w.on_crop1_click = (s: ImageCropperState) => clicks.push(s);
      },
    );

    // Works cleanly in minimal JSDOM even when canvas.getContext("2d") is null
    const initState = SimpleUI.call("crop1", "getState") as ImageCropperState;
    expect(initState.tool).toBe("crop");
    expect(initState.canUndo).toBe(false);
    expect(SimpleUI.call("crop1", "exportDataUrl")).toStartWith("data:image/");

    // Aspect lock 1:1 adjusts crop w === h
    (
      doc.querySelector('#crop1 button[data-aspect="1:1"]') as HTMLButtonElement
    ).click();
    const sqState = SimpleUI.call("crop1", "getState") as ImageCropperState;
    expect(sqState.crop.w).toBe(sqState.crop.h);

    // Add blackout & pixelate annotations, drag on canvas, undo, and reset
    SimpleUI.call("crop1", "setTool", ["blackout"]);
    const cv = doc.querySelector(
      "#crop1 canvas.sgu-ic-cv",
    ) as HTMLCanvasElement;
    cv.dispatchEvent(
      new win.PointerEvent("pointerdown", {
        clientX: 20,
        clientY: 20,
        pointerId: 1,
        bubbles: true,
      }),
    );
    cv.dispatchEvent(
      new win.PointerEvent("pointermove", {
        clientX: 100,
        clientY: 60,
        pointerId: 1,
        bubbles: true,
      }),
    );
    cv.dispatchEvent(
      new win.PointerEvent("pointerup", {
        clientX: 100,
        clientY: 60,
        pointerId: 1,
        bubbles: true,
      }),
    );

    SimpleUI.call("crop1", "addAnnotation", [
      { type: "pixelate", x: 40, y: 40, w: 60, h: 30 },
    ]);
    SimpleUI.call("crop1", "addAnnotation", [
      { type: "arrow", x: 10, y: 10, x2: 80, y2: 50 },
    ]);
    expect(SimpleUI.call("crop1", "getState").annotations.length).toBe(3);

    expect(SimpleUI.call("crop1", "undo")).toBe(true);
    expect(SimpleUI.call("crop1", "getState").annotations.length).toBe(2);

    // Also verify real 2D context rendering & PNG export when 2D context is present
    win.HTMLCanvasElement.prototype.getContext = function () {
      return {
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
        clearRect: () => drawCalls.push("clearRect"),
        fillRect: () => drawCalls.push("fillRect"),
        strokeRect: () => drawCalls.push("strokeRect"),
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        stroke: () => drawCalls.push("stroke"),
        fill: () => drawCalls.push("fill"),
        fillText: () => drawCalls.push("fillText"),
        save: () => {},
        restore: () => {},
        translate: () => {},
      };
    };
    win.HTMLCanvasElement.prototype.toDataURL = () =>
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

    SimpleUI.call("crop1", "setCrop", [{ x: 20, y: 20, w: 120, h: 120 }]);
    expect(drawCalls).toContain("fillRect");

    (
      doc.querySelector(
        '#crop1 button[data-action="apply"]',
      ) as HTMLButtonElement
    ).click();
    expect(clicks.length).toBe(1);
    expect(clicks[0]?.dataUrl).toStartWith("data:image/png;base64,");

    SimpleUI.call("crop1", "reset");
    expect(SimpleUI.call("crop1", "getState").annotations.length).toBe(0);
    expect(changes.length).toBeGreaterThanOrEqual(5);
  });

  test("7. micRecorder: start/stop/reset, deterministic simulate() 16-bit PCM WAV header validity & data-no-theme check", () => {
    const changes: MicRecorderPayload[] = [];
    const clicks: MicRecorderPayload[] = [];

    const { doc, SimpleUI } = createHydratedDom(
      `<div id="mic1"><div data-sgu="micRecorder" data-cfg="${escapeJsonAttr({
        title: "Voice Note",
        sampleRate: 16000,
        bars: 16,
      })}"></div></div>`,
      (w) => {
        w.on_mic1_change = (p: MicRecorderPayload) => changes.push(p);
        w.on_mic1_click = (p: MicRecorderPayload) => clicks.push(p);
      },
    );

    expect(doc.querySelectorAll("#mic1 .sgu-mr-bar").length).toBe(16);
    expect(SimpleUI.call("mic1", "getState").state).toBe("idle");

    // Start -> Stop lifecycle via buttons
    const recBtn = doc.querySelector(
      '#mic1 button[data-action="record-toggle"]',
    ) as HTMLButtonElement;
    recBtn.click();
    expect(SimpleUI.call("mic1", "getState").state).toBe("recording");
    expect(recBtn.textContent).toContain("Stop");

    recBtn.click();
    const afterStop = SimpleUI.call("mic1", "getState") as MicRecorderPayload;
    expect(afterStop.state).toBe("recorded");
    expect(afterStop.wavDataUrl).toStartWith("data:audio/wav;base64,");

    // Deterministic simulate(250ms, 880Hz) -> inspect binary RIFF/WAVE 16-bit PCM structure
    const sim = SimpleUI.call(
      "mic1",
      "simulate",
      [250, 880],
    ) as MicRecorderPayload;
    expect(sim.state).toBe("recorded");
    expect(sim.durationMs).toBe(250);
    expect(sim.formattedTime).toBe("00:00.2");
    expect(clicks.length).toBe(2);

    const b64 = sim.wavDataUrl!.slice("data:audio/wav;base64,".length);
    const wavBytes = Buffer.from(b64, "base64");
    const expectedSamples = Math.round((16000 * 250) / 1000); // 4000 samples = 8000 PCM bytes
    expect(wavBytes.length).toBe(44 + expectedSamples * 2);
    expect(wavBytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wavBytes.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(wavBytes.subarray(12, 16).toString("ascii")).toBe("fmt ");
    expect(wavBytes.readUInt16LE(20)).toBe(1); // PCM format = 1
    expect(wavBytes.readUInt16LE(22)).toBe(1); // 1 channel (mono)
    expect(wavBytes.readUInt32LE(24)).toBe(16000); // sampleRate
    expect(wavBytes.readUInt16LE(34)).toBe(16); // 16-bit PCM
    expect(wavBytes.subarray(36, 40).toString("ascii")).toBe("data");
    expect(wavBytes.readUInt32LE(40)).toBe(expectedSamples * 2);

    // Reset returns to idle
    SimpleUI.call("mic1", "reset");
    expect(SimpleUI.call("mic1", "getState").state).toBe("idle");
    expect(changes.length).toBeGreaterThanOrEqual(4);
  });

  test("8. all 7 Pack 2 components hydrate side-by-side and mark every internal <button> with data-no-theme='1'", () => {
    const types: GridVizComponentType[] = [
      "spreadsheetGrid",
      "multiSeriesChart",
      "ganttTimeline",
      "qrCode",
      "unitInput",
      "imageCropper",
      "micRecorder",
    ];
    const html = types
      .map(
        (t, i) =>
          `<div id="c_${i}"><div data-sgu="${t}" data-cfg="{}"></div></div>`,
      )
      .join("");
    const { doc, SimpleUI } = createHydratedDom(html);

    types.forEach((t, i) => {
      expect(SimpleUI.inst[`c_${i}`]?.type).toBe(t);
    });

    const buttons = Array.from(doc.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(15);
    for (const btn of buttons) {
      expect(btn.getAttribute("data-no-theme")).toBe("1");
    }
  });

  test("9. multiSeriesChart threshold pill clamping & spreadsheetGrid subtle row hover CSS", () => {
    expect(PACK_GRID_VIZ_CSS).toContain(
      ".sgu-sg-table tbody tr:hover td:not(.sgu-sg-editing)",
    );
    expect(PACK_GRID_VIZ_CSS).toContain(
      ".sgu-sg-row:hover .sgu-sg-cell.sgu-sg-pin:not(.sgu-sg-editing)",
    );

    const { doc } = createHydratedDom(
      `<div id="chartClamp"><div data-sgu="multiSeriesChart" data-cfg="${escapeJsonAttr(
        {
          yMin: 0,
          yMax: 100,
          labels: ["A", "B", "C"],
          series: [{ name: "S1", data: [10, 50, 90] }],
          thresholds: [
            { value: 100, label: "Ceiling Cap", color: "#ef4444" },
            { value: 0, label: "Floor Baseline", color: "#22c55e" },
          ],
        },
      )}"></div></div>`,
    );

    const pills = Array.from(
      doc.querySelectorAll("#chartClamp rect.sgu-msc-thresh-pill"),
    );
    expect(pills.length).toBe(2);
    for (const pill of pills) {
      const py = Number(pill.getAttribute("y"));
      // padT = 14, plotH = 170 => clamped within [16, 169]
      expect(py).toBeGreaterThanOrEqual(16);
      expect(py).toBeLessThanOrEqual(169);
    }
  });
});
