import {
  compileQueryPredicate,
  createWindow,
  type SimpleWindow,
} from "../src/simplegui.ts";

/**
 * Interactive showcase of SimpleGUI's 14 next-gen UI components and 4 one-line DX helpers.
 *
 * Run natively:
 *   bun run demos/28_nextgen_rad_components_demo.ts
 *   bun run demo:nextgen
 *
 * Serve in browser / screenshot harness (loopback-only, synthetic demo data):
 *   SCREENSHOT_MODE=1 bun run demos/28_nextgen_rad_components_demo.ts --server 0
 */
export function createNextGenShowcase(theme = "apple_dark"): SimpleWindow {
  const win = createWindow("Next-Gen RAD Components & DX Studio", 1280, 860, {
    theme,
    padding: 16,
    spacing: 12,
    appId: "nextgen_rad_showcase",
    fullscreen: false,
  });
  win.disableAutoSave();

  win.addStatusBar(
    "statusBar",
    "Ready · 14 Next-Gen UI Components + 4 One-Line DX Helpers · Press Ctrl+/ for Shortcuts",
  );

  // Top studio header + HealthPill + Undo/Redo + Theme Switcher
  let pillCtrl!: ReturnType<SimpleWindow["addHealthPill"]>;
  win.row((r) => {
    r.addHeading(
      "Next-Gen RAD Components & DX Studio",
      "AI Chat, DAG Flows, 100k Log Tailer, Query/Cron/Hex, Editable Grid, Charts, Gantt, QR & 1-Line DX",
    );
    pillCtrl = r.addHealthPill(
      "Cluster API",
      () => ({
        ok: true,
        status: "healthy",
        latencyMs: 12,
        detail: "3/3 nodes online",
      }),
      { id: "pillCluster", intervalMs: 0, autoCheckOnAttach: true },
    );
    r.addButton("btnUndo", "↶ Undo", () => undoCtrl.undo());
    r.addButton("btnRedo", "↷ Redo", () => undoCtrl.redo());
    r.addThemeSelector("ddTheme", "Theme:");
  });

  // Main 4-tab switcher
  win
    .addTabs(
      [
        "AI & Workflow",
        "Dev Power Tools",
        "Grids, Charts & Gantt",
        "Smart Media & 1-Line DX",
      ],
      0,
    )
    .id("mainTabs");

  // =========================================================================
  // TAB 1: AI & Workflow (chatThread, promptComposer, nodeGraph)
  // =========================================================================
  win.beginGrid(2, 14);
  win.beginCard(
    "Streaming AI Chat & Prompt Composer",
    "Markdown, code copy, collapsible reasoning & Send/Stop composer",
    "cardAiChat",
  );
  win.chatThread(
    [
      {
        role: "user",
        content: "Optimize our SQLite batch importer for 250k telemetry rows.",
        timestamp: "10:14",
      },
      {
        role: "assistant",
        model: "omni-coder-pro",
        tokens: 184,
        latencyMs: 310,
        timestamp: "10:14",
        thinking:
          "Checking WAL journal mode, prepared statement reuse, and single-transaction batching.",
        content:
          "Wrap inserts inside `BEGIN IMMEDIATE ... COMMIT` and enable **WAL mode**:\n```sql\nPRAGMA journal_mode = WAL;\nPRAGMA synchronous = NORMAL;\n```",
      },
    ],
    {
      id: "chatMain",
      width: 560,
      height: 330,
      onClick: (w, ev) =>
        w.toast(`Copied ${ev.language || "code"} snippet`, 1500, "info"),
    },
  );
  win.promptComposer({
    id: "composerMain",
    width: 560,
    height: 118,
    placeholder: "Ask follow-up… (Enter to send, Shift+Enter for newline)",
    models: ["omni-coder-pro", "local-llama-8b", "fast-flash"],
    model: "omni-coder-pro",
    attachments: [{ id: "a1", name: "schema.sql", size: "4.2 KB" }],
    clearOnSubmit: true,
    onClick: (w, payload) => {
      if (payload.action === "submit" && payload.text.trim()) {
        w.appendChatMessage("chatMain", {
          role: "user",
          content: payload.text,
          timestamp: "Now",
        });
        w.setPromptGenerating("composerMain", true);
        w.appendStreamChunk(
          "chatMain",
          `Queued **${payload.model}** analysis for: \`${payload.text.slice(0, 60)}\``,
          { model: payload.model, tokens: 42, latencyMs: 95 },
        );
        w.finishChatStream("chatMain");
        w.setPromptGenerating("composerMain", false);
      } else if (payload.action === "stop") {
        w.setPromptGenerating("composerMain", false);
      }
    },
  });
  win.endCard();

  win.beginCard(
    "Interactive DAG Pipeline (nodeGraph)",
    "Pan/zoom workflow canvas, bezier port wires & live node status glow",
    "cardAiDag",
  );
  win.nodeGraph(
    [
      {
        id: "ingest",
        title: "Ingest Stream",
        subtitle: "JSONL Reader",
        x: 22,
        y: 34,
        status: "success",
        badge: "120k/s",
        outputs: ["rows"],
      },
      {
        id: "validate",
        title: "Schema Guard",
        subtitle: "Strict Validator",
        x: 22,
        y: 206,
        status: "running",
        badge: "99.98%",
        inputs: ["rows"],
        outputs: ["clean", "deadletter"],
      },
      {
        id: "warehouse",
        title: "SQLite WAL Sink",
        subtitle: "/tmp/demo/metrics.db",
        x: 318,
        y: 34,
        status: "success",
        badge: "4ms",
        inputs: ["clean"],
      },
      {
        id: "alerts",
        title: "Alert Queue",
        subtitle: "Retry Worker",
        x: 318,
        y: 216,
        status: "warning",
        badge: "2 queued",
        inputs: ["deadletter"],
      },
    ],
    [
      {
        from: "ingest",
        fromPort: 0,
        to: "validate",
        toPort: 0,
        animated: true,
      },
      {
        from: "validate",
        fromPort: 0,
        to: "warehouse",
        toPort: 0,
        animated: true,
      },
      { from: "validate", fromPort: 1, to: "alerts", toPort: 0 },
    ],
    {
      id: "dagMain",
      width: 560,
      height: 460,
      onClick: (w, ev) =>
        w.setStatusBarText("statusBar", `Selected ${ev.kind}`),
    },
  );
  win.endCard();
  win.endGrid();

  // =========================================================================
  // TAB 2: Dev Power Tools (logViewer, queryBuilder, cronBuilder, hexViewer)
  // =========================================================================
  win.beginGrid(2, 14);
  win.beginCard(
    "Virtualized 100k+ Log Tailer",
    "Severity filter pills, /regex/ highlight & JSON metadata",
    "cardDevLogs",
  );
  win.logViewer(
    [
      {
        timestamp: "12:00:01.042",
        level: "INFO",
        source: "gateway",
        message: "Listening on https://api.example.internal:8443",
      },
      {
        timestamp: "12:00:02.118",
        level: "DEBUG",
        source: "worker",
        message: "Prepared 16 SQLite statements",
        meta: { pool: 4, mode: "WAL" },
      },
      {
        timestamp: "12:00:03.510",
        level: "WARN",
        source: "cache",
        message: "Shard eu-central-1 p99 latency above target (210ms)",
      },
      {
        timestamp: "12:00:04.892",
        level: "ERROR",
        source: "webhook",
        message: "Upstream timeout on /v1/events (retrying in 2s)",
        meta: { attempt: 2, status: 504 },
      },
      {
        timestamp: "12:00:05.104",
        level: "INFO",
        source: "webhook",
        message: "Retry succeeded in 38ms (200 OK)",
      },
    ],
    { id: "logsMain", width: 560, height: 250, followTail: true },
  );
  win.endCard();

  win.beginCard(
    "Visual SQL & Predicate Query Builder",
    "AND/OR rule groups compiling to parameterized SQL & JS predicates",
    "cardDevQuery",
  );
  win.queryBuilder(
    [
      { name: "service", label: "Service", type: "string" },
      { name: "latency_ms", label: "Latency (ms)", type: "number" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: ["Running", "Degraded", "Paused"],
      },
    ],
    {
      id: "qbMain",
      width: 560,
      height: 250,
      dialect: "postgres",
      value: {
        combinator: "AND",
        rules: [
          { field: "status", operator: "equals", value: "Running" },
          { field: "latency_ms", operator: "lt", value: 100 },
        ],
      },
      onChange: (w, out) => {
        const pred = compileQueryPredicate(out.group);
        const sampleHit = pred({ status: "Running", latency_ms: 42 });
        w.setStatusBarText(
          "statusBar",
          `SQL: WHERE ${out.sql} · Sample match=${sampleHit}`,
        );
      },
    },
  );
  win.endCard();

  win.beginCard(
    "Visual Cron Schedule Builder",
    "Presets, weekday pills & Next 5 Runs UTC preview",
    "cardDevCron",
  );
  win.cronBuilder("0 9 * * 1-5", {
    id: "cronMain",
    width: 560,
    height: 255,
    fromDate: "2026-12-07T08:00:00.000Z",
  });
  win.endCard();

  win.beginCard(
    "Binary Hex & Endianness Inspector",
    "Offset | Hex | ASCII view with multi-endian Data Inspector",
    "cardDevHex",
  );
  win.hexViewer("RAD_STUDIO_V1\0\x01\x02DEMO_PAYLOAD_2026_OK!", {
    id: "hexMain",
    width: 560,
    height: 255,
    selectedOffset: 0,
  });
  win.endCard();
  win.endGrid();

  // =========================================================================
  // TAB 3: Grids, Charts & Gantt (spreadsheetGrid, multiSeriesChart, ganttTimeline)
  // =========================================================================
  win.beginGrid(2, 14);
  win.beginCard(
    "Inline-Editable 2D Spreadsheet Grid",
    "Sticky columns, sorting, TSV/Excel copy-paste & dirty tracking",
    "cardSheet",
  );
  win.spreadsheetGrid(
    [
      { key: "service", label: "Service", width: 145, pinned: true },
      {
        key: "region",
        label: "Region",
        type: "select",
        options: ["us-east", "eu-west", "ap-tokyo"],
        width: 96,
      },
      { key: "replicas", label: "Replicas", type: "number", width: 76 },
      { key: "autoscale", label: "Auto", type: "checkbox", width: 60 },
      { key: "owner", label: "Maintainer", width: 158 },
    ],
    [
      {
        service: "api-gateway",
        region: "us-east",
        replicas: 6,
        autoscale: true,
        owner: "Ada Lovelace",
      },
      {
        service: "billing-worker",
        region: "eu-west",
        replicas: 4,
        autoscale: true,
        owner: "Grace Hopper",
      },
      {
        service: "search-indexer",
        region: "ap-tokyo",
        replicas: 3,
        autoscale: false,
        owner: "Margaret Hamilton",
      },
      {
        service: "audit-archiver",
        region: "us-east",
        replicas: 2,
        autoscale: true,
        owner: "Barbara Liskov",
      },
    ],
    {
      id: "sheetMain",
      width: 600,
      height: 255,
      onChange: (w, ev) =>
        w.setStatusBarText(
          "statusBar",
          `Edited ${ev.key} -> ${String(ev.newValue)} (${ev.dirtyCount} dirty)`,
        ),
    },
  );
  win.endCard();

  win.beginCard(
    "Multi-Series Telemetry & SLO Chart",
    "Interactive legend toggles, threshold lines & crosshair tooltip",
    "cardMultiChart",
  );
  win.multiSeriesChart(
    [
      {
        name: "API RPS (k)",
        data: [42, 48, 53, 61, 58, 69, 74],
        color: "#38bdf8",
      },
      {
        name: "Worker Queue (k)",
        data: [18, 22, 19, 27, 24, 31, 29],
        color: "#a78bfa",
      },
      {
        name: "Cache Hits (k)",
        data: [39, 45, 50, 57, 55, 66, 71],
        color: "#22c55e",
      },
    ],
    {
      id: "chartMulti",
      title: "7-Day Throughput vs. SLO",
      variant: "area",
      labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      thresholds: [{ value: 65, label: "Autoscale Target", color: "#f59e0b" }],
      unit: "k",
      width: 560,
      height: 255,
    },
  );
  win.endCard();
  win.endGrid();

  win.beginCard(
    "Horizontal Gantt Release Timeline",
    "Swimlane groups, dependency connectors, Today marker & draggable date spans",
    "cardGantt",
  );
  win.ganttTimeline(
    [
      {
        id: "t1",
        label: "Core Engine Schema",
        group: "Backend",
        start: "2026-12-01",
        end: "2026-12-05",
        progress: 100,
        color: "#22c55e",
      },
      {
        id: "t2",
        label: "Component Hydration Pack",
        group: "UI",
        start: "2026-12-04",
        end: "2026-12-10",
        progress: 80,
        dependsOn: ["t1"],
        color: "#38bdf8",
      },
      {
        id: "t3",
        label: "Cross-OS Accessibility QA",
        group: "QA",
        start: "2026-12-09",
        end: "2026-12-14",
        progress: 35,
        dependsOn: ["t2"],
        color: "#a78bfa",
      },
    ],
    {
      id: "ganttMain",
      title: "Release Roadmap",
      today: "2026-12-06",
      width: 1160,
      height: 235,
    },
  );
  win.endCard();

  // =========================================================================
  // TAB 4: Smart Media & 1-Line DX (qrCode, unitInput, imageCropper, micRecorder, autoForm)
  // =========================================================================
  win.beginGrid(2, 14);
  win.beginCard(
    "QR Handoff, Smart Unit Inputs, Voice Recorder & Privacy Redactor",
    "Zero-dep ISO QR SVG, normalized unit converters, PCM WAV recorder & canvas redactor",
    "cardMediaLeft",
  );
  win.row((r) => {
    r.qrCode("https://studio.example.com/session/demo-42", {
      id: "qrDemo",
      title: "LAN Companion Link",
      caption: "studio.example.com",
      size: 140,
      width: 215,
      height: 270,
    });
    r.micRecorder({
      id: "micNote",
      width: 320,
      height: 98,
    });
  });
  win.row((r) => {
    r.unitInput(1500, {
      id: "unitTimeout",
      label: "Request Timeout",
      preset: "duration",
      baseUnit: "ms",
      unit: "s",
      width: 265,
    });
    r.unitInput(536870912, {
      id: "unitCache",
      label: "Memory Budget",
      preset: "bytes",
      baseUnit: "B",
      unit: "MB",
      width: 265,
    });
  });
  win.imageCropper("", {
    id: "cropRedactor",
    width: 550,
    height: 235,
    aspect: "16:9",
  });
  win.endCard();

  win.beginCard(
    "Declarative 1-Call win.autoForm(schema, onSubmit)",
    "Generates labeled controls, validation rules, typed coercion & Reset/Submit",
    "cardAutoForm",
  );
  win.autoForm(
    {
      serviceName: {
        type: "text",
        label: "Service Name",
        default: "edge-router",
        required: true,
        minLength: 3,
      },
      adminEmail: {
        type: "email",
        label: "Alert Email",
        default: "ops@example.com",
        required: true,
      },
      listenPort: {
        type: "int",
        label: "Listen Port",
        default: 8443,
        min: 1024,
        max: 65535,
      },
      environment: {
        type: "select",
        label: "Environment",
        options: ["Staging", "Production", "Canary"],
        default: "Production",
      },
      cpuTargetPct: {
        type: "slider",
        label: "Autoscale CPU (%)",
        default: 75,
        min: 10,
        max: 95,
      },
      tlsStrict: {
        type: "switch",
        label: "TLS 1.3 Strict",
        switchLabel: "Enforce mTLS",
        default: true,
      },
    },
    (w, typedValues) => {
      w.toast(
        `Saved ${typedValues.serviceName}:${typedValues.listenPort} (${typedValues.environment})`,
        2200,
        "success",
      );
    },
    {
      idPrefix: "afDemo",
      submitLabel: "Validate & Deploy",
      resetLabel: "Reset Defaults",
    },
  );
  win.endCard();
  win.endGrid();

  // Bind tab views to explicit card IDs
  win.control("mainTabs").bindViews(
    {
      "AI & Workflow": ["cardAiChat", "cardAiDag"],
      "Dev Power Tools": [
        "cardDevLogs",
        "cardDevQuery",
        "cardDevCron",
        "cardDevHex",
      ],
      "Grids, Charts & Gantt": ["cardSheet", "cardMultiChart", "cardGantt"],
      "Smart Media & 1-Line DX": ["cardMediaLeft", "cardAutoForm"],
    },
    (w, tabName) => w.setStatusBarText("statusBar", `Active View: ${tabName}`),
  );

  // Wire Undo/Redo stack & Keyboard Shortcut Help Modal
  const undoCtrl = win.enableUndoRedo({
    undoButtonId: "btnUndo",
    redoButtonId: "btnRedo",
    statusBarId: "statusBar",
  });

  win.onShortcut("ctrl+s", (w) =>
    w.toast("Workspace snapshot saved", 1600, "success"),
  );
  win.addShortcutHelpModal({
    title: "Studio Keyboard Shortcuts",
    showTriggerButton: false,
    entries: [
      {
        keys: "ctrl+s",
        description: "Save active studio configuration",
        category: "Workspace",
      },
    ],
  });

  (win as any).__pillCtrl = pillCtrl;
  return win;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const themeIdx = args.indexOf("--theme");
  const initialTheme =
    (themeIdx >= 0 && args[themeIdx + 1]) ||
    process.env.DEMO_THEME ||
    "apple_dark";

  const srvIdx = args.indexOf("--server");
  if (srvIdx >= 0 || process.env.DEMO_SERVER_PORT) {
    const rawPort =
      (srvIdx >= 0 && args[srvIdx + 1] && !args[srvIdx + 1]!.startsWith("-")
        ? Number(args[srvIdx + 1])
        : Number(process.env.DEMO_SERVER_PORT)) || 0;
    const srv = Bun.serve({
      hostname: "127.0.0.1",
      port: rawPort,
      async fetch(req) {
        const url = new URL(req.url);
        const t = url.searchParams.get("theme") || initialTheme;
        const pageWin = createNextGenShowcase(t);
        if ((pageWin as any).__pillCtrl) {
          await (pageWin as any).__pillCtrl.checkNow();
        }
        return new Response(pageWin.generateHtml(), {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      },
    });
    console.log(`NEXTGEN_DEMO_URL=http://127.0.0.1:${srv.port}/?demo=1`);
  } else {
    createNextGenShowcase(initialTheme).run();
  }
}
