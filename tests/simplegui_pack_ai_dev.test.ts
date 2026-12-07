import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { UI_CLIENT_HTML } from "../src/simplegui_components.ts";
import {
  CRON_PRESETS,
  NODE_GRAPH_PRESETS,
  PACK_AI_DEV_CSS,
  PACK_AI_DEV_JS,
  PACK_AI_DEV_SIZES,
  compileQueryPredicate,
  compileQuerySql,
  describeCron,
  getNextCronRuns,
  type AiDevComponentType,
  type ChatMessage,
  type ChatThreadOptions,
  type CronBuilderOptions,
  type CronPresetName,
  type GraphEdge,
  type GraphNode,
  type HexViewerOptions,
  type LogEntry,
  type LogViewerOptions,
  type NodeGraphOptions,
  type NodeGraphPresetName,
  type PromptComposerOptions,
  type QueryBuilderOptions,
  type QueryGroup,
} from "../src/simplegui_pack_ai_dev.ts";

function extractCoreUiJs(): string {
  const m = UI_CLIENT_HTML.match(
    /<script id="sgu-script">([\s\S]*?)<\/script>/,
  );
  if (!m || !m[1])
    throw new Error("Failed to extract sgu-script from UI_CLIENT_HTML");
  return m[1];
}

function escapeCfgAttr(cfg: Record<string, any>): string {
  return JSON.stringify(cfg)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function mountAiDevComponent(
  type: AiDevComponentType,
  id: string,
  cfg: Record<string, any> = {},
) {
  const html = `<!doctype html><html><head><style>${PACK_AI_DEV_CSS}</style></head><body>
    <div id="${id}"><div data-sgu="${type}" data-cfg="${escapeCfgAttr(cfg)}"></div></div>
  </body></html>`;
  const dom = new JSDOM(html, {
    url: "http://127.0.0.1:4567/",
    pretendToBeVisual: true,
    runScripts: "dangerously",
  });
  const win = dom.window as any;
  const changes: any[] = [];
  const clicks: any[] = [];
  let copiedText = "";

  win[`on_${id}_change`] = (val: any) => changes.push(val);
  win[`on_${id}_click`] = (val: any) => clicks.push(val);
  win.__radClipboardWrite = (txt: string) => {
    copiedText = txt;
  };

  // Evaluate core SimpleUI runtime followed by Pack 1 IIFE inside JSDOM VM
  win.eval(extractCoreUiJs() + "\n" + PACK_AI_DEV_JS);

  const host = win.document.getElementById(id) as HTMLElement;
  const sguRoot = host.querySelector("[data-sgu]") as HTMLElement;
  const call = (method: string, ...args: any[]) =>
    win.SimpleUI.call(id, method, args);

  return {
    dom,
    win,
    doc: win.document as Document,
    host,
    sguRoot,
    changes,
    clicks,
    getCopied: () => copiedText,
    call,
  };
}

describe("Pack 1: Bundle Integrity, String.raw Safety & Theme CSS", () => {
  test("PACK_AI_DEV_JS parses cleanly via new Function and guards non-DOM execution", () => {
    let fn: Function | undefined;
    expect(() => {
      fn = new Function(PACK_AI_DEV_JS);
    }).not.toThrow();
    expect(() => fn!()).not.toThrow();
  });

  test("PACK_AI_DEV_CSS and PACK_AI_DEV_JS obey strict String.raw rules", () => {
    for (const [label, blob] of [
      ["PACK_AI_DEV_CSS", PACK_AI_DEV_CSS],
      ["PACK_AI_DEV_JS", PACK_AI_DEV_JS],
    ] as const) {
      expect(blob.includes("`"), `${label} contains backtick`).toBe(false);
      expect(
        blob.includes("${"),
        `${label} contains template interpolation`,
      ).toBe(false);
      expect(
        blob.toLowerCase().includes("</script"),
        `${label} contains </script`,
      ).toBe(false);
      expect(
        blob.toLowerCase().includes("</style"),
        `${label} contains </style`,
      ).toBe(false);
    }
  });

  test("PACK_AI_DEV_SIZES defines default [width, height] for all 7 components", () => {
    const expected: Record<AiDevComponentType, [number, number]> = {
      chatThread: [560, 360],
      promptComposer: [560, 110],
      logViewer: [640, 320],
      queryBuilder: [600, 260],
      nodeGraph: [640, 380],
      cronBuilder: [540, 260],
      hexViewer: [620, 320],
    };
    expect(PACK_AI_DEV_SIZES).toEqual(expected);
  });

  test("PACK_AI_DEV_CSS uses SimpleGUI theme tokens, color-mix, focus-visible, and reduced-motion", () => {
    expect(PACK_AI_DEV_CSS).toContain("--card-bg");
    expect(PACK_AI_DEV_CSS).toContain("--input-bg");
    expect(PACK_AI_DEV_CSS).toContain("--theme-fg");
    expect(PACK_AI_DEV_CSS).toContain("--theme-muted");
    expect(PACK_AI_DEV_CSS).toContain("--accent");
    expect(PACK_AI_DEV_CSS).toContain("--success");
    expect(PACK_AI_DEV_CSS).toContain("--warning");
    expect(PACK_AI_DEV_CSS).toContain("--danger");
    expect(PACK_AI_DEV_CSS).toContain("--sg-hairline");
    expect(PACK_AI_DEV_CSS).toContain("--sg-radius-md");
    expect(PACK_AI_DEV_CSS).toContain("color-mix(in srgb");
    expect(PACK_AI_DEV_CSS).toContain(":focus-visible");
    expect(PACK_AI_DEV_CSS).toContain("prefers-reduced-motion");
  });

  test("TypeScript option interfaces accept strongly typed configs cleanly", () => {
    const ctOpts: ChatThreadOptions = {
      messages: [{ role: "user", content: "hi" }],
    };
    const pcOpts: PromptComposerOptions = {
      model: "gpt-4o",
      generating: false,
    };
    const lvOpts: LogViewerOptions = { level: "info", followTail: true };
    const qbOpts: QueryBuilderOptions = {
      fields: ["name"],
      dialect: "postgres",
    };
    const ngOpts: NodeGraphOptions = { nodes: [], edges: [] };
    const cbOpts: CronBuilderOptions = { value: "*/5 * * * *" };
    const hvOpts: HexViewerOptions = { hex: "deadbeef" };
    expect(
      Boolean(
        ctOpts && pcOpts && lvOpts && qbOpts && ngOpts && cbOpts && hvOpts,
      ),
    ).toBe(true);
  });
});

describe("Pack 1 Pure Helpers: compileQueryPredicate & compileQuerySql", () => {
  const sampleRows = [
    {
      id: 1,
      name: "Alice Chen",
      role: "admin",
      age: 34,
      bio: "",
      active: true,
    },
    {
      id: 2,
      name: "Bob Smith",
      role: "editor",
      age: 25,
      bio: "Builds tools",
      active: true,
    },
    {
      id: 3,
      name: "Charlie Kim",
      role: "viewer",
      age: 19,
      bio: null,
      active: false,
    },
    {
      id: 4,
      name: "Dana Ops",
      role: "admin",
      age: 42,
      bio: "SRE lead",
      active: true,
    },
  ];

  test("compileQueryPredicate evaluates all 12 operators and nested AND/OR groups", () => {
    const group: QueryGroup = {
      combinator: "AND",
      rules: [
        { field: "active", operator: "equals", value: true },
        {
          combinator: "OR",
          rules: [
            { field: "role", operator: "equals", value: "admin" },
            { field: "name", operator: "startsWith", value: "bob" },
          ],
        },
        { field: "age", operator: "gte", value: 25 },
      ],
    };
    const pred = compileQueryPredicate(group);
    expect(sampleRows.filter((r) => pred(r)).map((r) => r.id)).toEqual([
      1, 2, 4,
    ]);

    // Remaining operators
    expect(
      sampleRows
        .filter((r) =>
          compileQueryPredicate({
            combinator: "AND",
            rules: [
              { field: "role", operator: "notEquals", value: "viewer" },
              { field: "name", operator: "contains", value: "a" },
              { field: "name", operator: "notContains", value: "chen" },
              { field: "name", operator: "endsWith", value: "ops" },
              { field: "age", operator: "gt", value: 30 },
              { field: "age", operator: "lt", value: 50 },
              { field: "age", operator: "lte", value: 42 },
              { field: "bio", operator: "isNotEmpty" },
            ],
          })(r),
        )
        .map((r) => r.id),
    ).toEqual([4]);

    expect(
      sampleRows
        .filter((r) =>
          compileQueryPredicate({
            combinator: "AND",
            rules: [{ field: "bio", operator: "isEmpty" }],
          })(r),
        )
        .map((r) => r.id),
    ).toEqual([1, 3]);
  });

  test("compileQueryPredicate supports positional array rows with columns and blocks prototype keys", () => {
    const cols = ["name", "score"];
    const pred = compileQueryPredicate({
      combinator: "AND",
      rules: [{ field: "score", operator: "gt", value: 80 }],
    });
    expect(pred(["Ada", 95], cols)).toBe(true);
    expect(pred(["Bob", 60], cols)).toBe(false);

    // Prototype pollution property access guard
    const protoPred = compileQueryPredicate({
      combinator: "AND",
      rules: [{ field: "__proto__", operator: "isNotEmpty" }],
    });
    expect(protoPred({ normal: 1 })).toBe(false);

    // Empty group returns true
    expect(
      compileQueryPredicate({ combinator: "OR", rules: [] })({ a: 1 }),
    ).toBe(true);
  });

  test("compileQuerySql generates dialect-specific parameterized SQL and prevents SQL injection", () => {
    const sqliPayload = "'; DROP TABLE users; --";
    const group: QueryGroup = {
      combinator: "AND",
      rules: [
        { field: "users.age", operator: "gte", value: 21 },
        {
          combinator: "OR",
          rules: [
            { field: "name", operator: "contains", value: sqliPayload },
            { field: "deleted_at", operator: "isEmpty" },
          ],
        },
      ],
    };

    const sqliteRes = compileQuerySql(group, "sqlite");
    expect(sqliteRes.where).toBe(
      `"users"."age" >= ? AND ("name" LIKE ? OR ("deleted_at" IS NULL OR "deleted_at" = ''))`,
    );
    expect(sqliteRes.params).toEqual([21, `%${sqliPayload}%`]);
    expect(sqliteRes.where).not.toContain("DROP TABLE");

    const pgRes = compileQuerySql(group, "postgres");
    expect(pgRes.where).toBe(
      `"users"."age" >= $1 AND ("name" ILIKE $2 OR ("deleted_at" IS NULL OR "deleted_at" = ''))`,
    );
    expect(pgRes.params).toEqual([21, `%${sqliPayload}%`]);

    const mysqlRes = compileQuerySql(group, "mysql");
    expect(mysqlRes.where).toBe(
      "`users`.`age` >= ? AND (`name` LIKE ? OR (`deleted_at` IS NULL OR `deleted_at` = ''))",
    );
    expect(mysqlRes.params).toEqual([21, `%${sqliPayload}%`]);

    // Malicious identifier quoting test
    const badColGroup: QueryGroup = {
      combinator: "AND",
      rules: [
        { field: 'col"; DROP TABLE x; --', operator: "equals", value: "ok" },
      ],
    };
    const safeIdent = compileQuerySql(badColGroup, "sqlite");
    expect(safeIdent.where).toBe(`"col""; DROP TABLE x; --" = ?`);
    expect(safeIdent.params).toEqual(["ok"]);

    const badMysqlIdent = compileQuerySql(
      {
        combinator: "AND",
        rules: [{ field: "col`inject", operator: "isNotEmpty" }],
      },
      "mysql",
    );
    expect(badMysqlIdent.where).toBe(
      "(`col``inject` IS NOT NULL AND `col``inject` != '')",
    );
    expect(badMysqlIdent.params).toEqual([]);
  });
});

describe("Pack 1 Pure Helpers: describeCron & getNextCronRuns", () => {
  test("describeCron produces clear English explanations and handles invalid expressions", () => {
    expect(describeCron("* * * * *")).toBe("Every minute");
    expect(describeCron("*/5 * * * *")).toBe("Every 5 minutes");
    expect(describeCron("0 * * * *")).toContain("Every hour");
    expect(describeCron("0 3 * * *")).toBe("At 03:00 every day");
    expect(describeCron("0 9 * * 1-5")).toContain("09:00");
    expect(describeCron("0 9 * * 1-5")).toContain("weekdays");
    expect(describeCron("30 14 1 JAN,JUN *")).toContain("14:30");
    expect(describeCron("30 14 1 JAN,JUN *")).toContain("January and June");
    expect(describeCron("@daily")).toBe("At 00:00 every day");

    expect(describeCron("not a cron")).toContain("Invalid cron expression");
    expect(describeCron("61 * * * *")).toContain("Invalid cron expression");
    expect(describeCron("*/0 * * * *")).toContain("Invalid cron expression");
  });

  test("getNextCronRuns computes deterministic UTC ISO timestamps across edge cases", () => {
    const anchor = new Date("2026-01-02T08:57:30.000Z"); // Friday

    // Every 5 minutes
    expect(getNextCronRuns("*/5 * * * *", 3, anchor)).toEqual([
      "2026-01-02T09:00:00.000Z",
      "2026-01-02T09:05:00.000Z",
      "2026-01-02T09:10:00.000Z",
    ]);

    // Weekdays 09:00 (Fri Jan 2 -> skips Sat Jan 3 & Sun Jan 4 -> Mon Jan 5, Tue Jan 6)
    expect(getNextCronRuns("0 9 * * 1-5", 3, anchor)).toEqual([
      "2026-01-02T09:00:00.000Z",
      "2026-01-05T09:00:00.000Z",
      "2026-01-06T09:00:00.000Z",
    ]);

    // Leap day Feb 29 (fast multi-year skip: 2028 is next leap year after 2026)
    expect(getNextCronRuns("0 0 29 2 *", 2, anchor)).toEqual([
      "2028-02-29T00:00:00.000Z",
      "2032-02-29T00:00:00.000Z",
    ]);

    // Impossible date Feb 31 terminates fast and returns []
    expect(getNextCronRuns("0 0 31 2 *", 3, anchor)).toEqual([]);
    expect(getNextCronRuns("bad expr", 5, anchor)).toEqual([]);
    expect(getNextCronRuns("* * * * *", 0, anchor)).toEqual([]);
  });
});

describe("Pack 1 JSDOM Component Suite (Hydration, Events, XSS Safety & Instance APIs)", () => {
  test("1. chatThread: renders roles, Markdown, code copy, thinking details, streaming & blocks XSS", () => {
    const xss = `<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>`;
    const initialMessages: ChatMessage[] = [
      {
        role: "user",
        content: `Hello **world** with *italic* and \`inline()\` plus ${xss}`,
        timestamp: "10:00",
      },
      {
        role: "assistant",
        content: "Here is code:\n```ts\nconst answer = 42;\n```",
        thinking: `Step 1: check ${xss}`,
        model: "claude-3.7-sonnet",
        tokens: 128,
        latencyMs: 340,
      },
    ];

    const { doc, host, clicks, changes, getCopied, call, win } =
      mountAiDevComponent("chatThread", "ct1", {
        messages: initialMessages,
        streaming: false,
      });

    // Zero XSS injection anywhere in DOM
    expect((win as any).__pwned).toBeUndefined();
    expect(host.querySelectorAll("img, script").length).toBe(0);
    expect(host.textContent).toContain("<img src=x");

    // Markdown formatting
    expect(host.querySelector("strong")?.textContent).toBe("world");
    expect(host.querySelector("em")?.textContent).toBe("italic");
    expect(host.querySelector(".sgu-ct-inline")?.textContent).toBe("inline()");
    expect(host.querySelector(".sgu-ct-codelang")?.textContent).toBe("ts");
    expect(host.querySelector(".sgu-ct-pre code")?.textContent).toBe(
      "const answer = 42;",
    );

    // Thinking collapsible details & metadata
    const details = host.querySelector("details.sgu-ct-think");
    expect(details).not.toBeNull();
    expect(details?.textContent).toContain("Step 1: check");
    expect(host.querySelector(".sgu-ct-model")?.textContent).toBe(
      "claude-3.7-sonnet",
    );
    expect(host.querySelector(".sgu-ct-tokens")?.textContent).toBe("128 tok");
    expect(host.querySelector(".sgu-ct-lat")?.textContent).toBe("340ms");

    // Copy code button has data-no-theme="1" and copies code
    const copyBtn = host.querySelector(".sgu-ct-copy") as HTMLButtonElement;
    expect(copyBtn.getAttribute("data-no-theme")).toBe("1");
    copyBtn.click();
    expect(getCopied()).toBe("const answer = 42;");
    expect(clicks.length).toBe(1);
    expect(clicks[0]).toMatchObject({
      action: "copyCode",
      code: "const answer = 42;",
      language: "ts",
    });

    // Streaming lifecycle via SimpleUI.call
    const streamBar = host.querySelector(".sgu-ct-stream") as HTMLElement;
    expect(streamBar.style.display).toBe("none");

    call("appendStreamChunk", "Streaming ", { model: "gemini-2.5-pro" });
    expect(streamBar.style.display).toBe("flex");
    call("appendStreamChunk", "**live**!", { thinking: "Reasoning..." });
    expect(call("getMessages").length).toBe(3);

    call("finishStream", { tokens: 55, latencyMs: 190 });
    expect(streamBar.style.display).toBe("none");
    expect(changes.length).toBe(1);
    const msgsAfter = call("getMessages") as ChatMessage[];
    expect(msgsAfter[2]).toMatchObject({
      role: "assistant",
      content: "Streaming **live**!",
      thinking: "Reasoning...",
      model: "gemini-2.5-pro",
      tokens: 55,
      latencyMs: 190,
    });

    // appendMessage, setMessages, clear
    call("appendMessage", { role: "tool", content: '{"ok":true}' });
    expect(call("getMessages").length).toBe(4);
    call("clear");
    expect(call("getMessages")).toEqual([]);
    expect(host.querySelector(".sgu-ct-empty")).not.toBeNull();

    call("setMessages", [{ role: "system", content: "System ready" }]);
    expect(call("getMessages").length).toBe(1);
    expect(
      doc.querySelectorAll("#ct1 button:not([data-no-theme='1'])").length,
    ).toBe(0);
  });

  test("2. promptComposer: Enter vs Shift+Enter/IME, attachments, model pill, token estimate & Send/Stop", () => {
    const { win, host, changes, clicks, call } = mountAiDevComponent(
      "promptComposer",
      "pc1",
      {
        value: "Initial prompt",
        models: ["gpt-4o", "claude-3.7-sonnet"],
        model: "claude-3.7-sonnet",
        attachments: [{ name: "schema.sql", size: 2048 }],
      },
    );

    const ta = host.querySelector(".sgu-pc-ta") as HTMLTextAreaElement;
    const sendBtn = host.querySelector(".sgu-pc-send") as HTMLButtonElement;
    const attachBtn = host.querySelector(".sgu-pc-attach") as HTMLButtonElement;
    const modelSel = host.querySelector(".sgu-pc-model") as HTMLSelectElement;
    const est = host.querySelector(".sgu-pc-est") as HTMLElement;

    expect(ta.value).toBe("Initial prompt");
    expect(modelSel.value).toBe("claude-3.7-sonnet");
    expect(est.textContent).toContain("14 chars");
    expect(
      host.querySelectorAll("button:not([data-no-theme='1'])").length,
    ).toBe(0);

    // Input updates estimate and emits change
    ta.value = "Explain quantum computing in 3 bullets";
    ta.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(changes).toEqual(["Explain quantum computing in 3 bullets"]);
    expect(est.textContent).toContain("38 chars");

    // Shift+Enter and IME composition must NOT submit
    ta.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: "Enter",
        shiftKey: true,
        bubbles: true,
      }),
    );
    ta.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
      }),
    );
    expect(clicks.length).toBe(0);

    // Plain Enter submits
    ta.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: "Enter",
        shiftKey: false,
        bubbles: true,
      }),
    );
    expect(clicks.length).toBe(1);
    expect(clicks[0]).toEqual({
      action: "submit",
      text: "Explain quantum computing in 3 bullets",
      model: "claude-3.7-sonnet",
      attachments: [{ name: "schema.sql", size: 2048 }],
    });

    // + Attach button
    attachBtn.click();
    expect(clicks[1].action).toBe("attach");

    // Add & remove attachments + model switch + Send <-> Stop toggle
    call("addAttachment", { name: "notes.md", size: 512 });
    expect(host.querySelectorAll(".sgu-pc-att").length).toBe(2);
    (host.querySelector(".sgu-pc-att-del") as HTMLButtonElement).click();
    expect(host.querySelectorAll(".sgu-pc-att").length).toBe(1);

    modelSel.value = "gpt-4o";
    modelSel.dispatchEvent(new win.Event("change", { bubbles: true }));

    call("setGenerating", true);
    expect(call("isGenerating")).toBe(true);
    expect(sendBtn.textContent).toContain("Stop");
    sendBtn.click();
    expect(clicks[2]).toEqual({
      action: "stop",
      text: "Explain quantum computing in 3 bullets",
      model: "gpt-4o",
      attachments: [{ name: "notes.md", size: 512 }],
    });

    call("setGenerating", false);
    expect(call("isGenerating")).toBe(false);
    call("setValue", "Updated text");
    expect(call("getValue")).toBe("Updated text");
    call("clearAttachments");
    expect(host.querySelectorAll(".sgu-pc-att").length).toBe(0);
    call("focus");
    expect(win.document.activeElement).toBe(ta);
  });

  test("3. logViewer: virtualizes 100k+ entries smoothly, parses levels, highlights /regex/ & toggles meta", () => {
    const bulkLogs: Array<string | LogEntry> = [];
    for (let i = 0; i < 100_000; i++) {
      if (i === 2) {
        bulkLogs.push({
          timestamp: "12:00:02",
          level: "error",
          message: "Database timeout on shard-7 <script>evil()</script>",
          meta: { shard: 7, retry: true },
        });
      } else if (i % 1000 === 0) {
        bulkLogs.push(`2026-12-06T12:00:00Z WARN Slow query #${i}`);
      } else {
        bulkLogs.push(`12:00:00 INFO Request #${i} processed`);
      }
    }

    const t0 = performance.now();
    const { win, host, changes, clicks, getCopied, call } = mountAiDevComponent(
      "logViewer",
      "lv1",
      { logs: bulkLogs, followTail: false },
    );
    const elapsedMs = performance.now() - t0;

    // 100k logs virtualized: only visible slice is rendered into DOM
    expect(call("getVisibleCount")).toBe(100_000);
    const renderedRows = host.querySelectorAll(".sgu-lv-row").length;
    expect(renderedRows).toBeGreaterThan(0);
    expect(renderedRows).toBeLessThan(40);
    expect(elapsedMs).toBeLessThan(2500);
    expect(host.querySelectorAll("script").length).toBe(0);

    // Filter by ERROR pill
    const errPill = host.querySelector(
      '[data-level="ERROR"]',
    ) as HTMLButtonElement;
    expect(errPill.textContent).toBe("ERROR (1)");
    errPill.click();
    expect(call("getVisibleCount")).toBe(1);
    expect(changes[changes.length - 1]).toMatchObject({
      level: "error",
      visibleCount: 1,
    });

    // Regex search with <mark> highlights + meta collapsible details
    const searchInp = host.querySelector(".sgu-lv-search") as HTMLInputElement;
    searchInp.value = "/shard-\\d+/i";
    searchInp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(call("getVisibleCount")).toBe(1);
    expect(host.querySelector("mark.sgu-lv-mark")?.textContent).toBe("shard-7");
    expect(
      host.querySelector("details.sgu-lv-meta pre")?.textContent,
    ).toContain('"shard": 7');

    // Copy & appendLog & setLevel & setSearch & clear APIs
    (host.querySelector(".sgu-lv-copy") as HTMLButtonElement).click();
    expect(getCopied()).toContain("Database timeout on shard-7");
    expect(clicks.length).toBe(1);

    call("setLevel", "all");
    call("setSearch", "");
    call("appendLog", "12:05:00 DEBUG Cache warmed");
    call("appendLogs", [{ level: "warn", message: "Disk 82%" }]);
    expect(call("getVisibleCount")).toBe(100_002);

    call("clear");
    expect(call("getVisibleCount")).toBe(0);
  });

  test("4. queryBuilder: recursive AND/OR rules & groups, 12 operators, SQLi-safe preview & APIs", () => {
    const { win, host, changes, call } = mountAiDevComponent(
      "queryBuilder",
      "qb1",
      {
        dialect: "postgres",
        fields: [
          { name: "age", label: "Age", type: "number" },
          {
            name: "role",
            label: "Role",
            type: "select",
            options: ["admin", "user"],
          },
          { name: "email", label: "Email", type: "string" },
        ],
        value: {
          combinator: "AND",
          rules: [{ field: "age", operator: "gt", value: 18 }],
        },
      },
    );

    expect(host.querySelector(".sgu-qb-sql-code")?.textContent).toBe(
      'WHERE "age" > $1',
    );
    expect(host.querySelector(".sgu-qb-sql-params")?.textContent).toBe(
      "params: [18]",
    );

    // Add nested group and add rule
    (host.querySelector(".sgu-qb-add-group") as HTMLButtonElement).click();
    expect(host.querySelectorAll(".sgu-qb-group").length).toBe(2);

    // Toggle root combinator to OR
    (host.querySelector(".sgu-qb-or") as HTMLButtonElement).click();
    expect(changes[changes.length - 1].group.combinator).toBe("OR");

    // Enter SQLi string into nested rule value and verify parameterized preview
    const valInputs = host.querySelectorAll("input.sgu-qb-val");
    const lastInp = valInputs[valInputs.length - 1] as HTMLInputElement;
    // Switch nested rule field to email (string) so text SQLi payload is accepted
    const fieldSelects = host.querySelectorAll("select.sgu-qb-field");
    const nestedFieldSel = fieldSelects[
      fieldSelects.length - 1
    ] as HTMLSelectElement;
    nestedFieldSel.value = "email";
    nestedFieldSel.dispatchEvent(new win.Event("change", { bubbles: true }));

    const emailInp = host.querySelectorAll(
      "input.sgu-qb-val",
    )[1] as HTMLInputElement;
    emailInp.value = "' OR 1=1 --";
    emailInp.dispatchEvent(new win.Event("input", { bubbles: true }));

    const lastChange = changes[changes.length - 1];
    expect(lastChange.sql).not.toContain("1=1 --");
    expect(lastChange.sql).toContain("$2");
    expect(lastChange.params).toContain("' OR 1=1 --");

    // setValue & getValue & toSql via SimpleUI.call
    call("setValue", {
      combinator: "AND",
      rules: [{ field: "email", operator: "isEmpty" }],
    });
    expect(call("getValue")).toEqual({
      combinator: "AND",
      rules: [{ field: "email", operator: "isEmpty" }],
    });
    expect(call("toSql")).toEqual({
      where: '("email" IS NULL OR "email" = \'\')',
      sql: 'WHERE ("email" IS NULL OR "email" = \'\')',
      params: [],
    });
  });

  test("5. nodeGraph: renders nodes & bezier edges, drags nodes, links ports, deletes edges & zooms", () => {
    const initialNodes: GraphNode[] = [
      {
        id: "ingest",
        title: "Ingest Webhook",
        subtitle: "HTTP POST",
        x: 40,
        y: 60,
        status: "success",
        outputs: ["payload"],
      },
      {
        id: "llm",
        title: "LLM Classifier",
        x: 320,
        y: 60,
        status: "idle",
        inputs: ["prompt"],
        outputs: ["label"],
      },
      {
        id: "sink",
        title: "Audit Log",
        x: 580,
        y: 60,
        status: "idle",
        inputs: ["record"],
      },
    ];
    const initialEdges: GraphEdge[] = [
      {
        id: "e1",
        from: "ingest",
        fromPort: 0,
        to: "llm",
        toPort: 0,
        animated: true,
      },
    ];

    const { win, host, changes, clicks, call } = mountAiDevComponent(
      "nodeGraph",
      "ng1",
      { nodes: initialNodes, edges: initialEdges },
    );

    expect(host.querySelectorAll(".sgu-ng-node").length).toBe(3);
    expect(host.querySelectorAll(".sgu-ng-edge-anim").length).toBe(1);

    // Drag node "llm" by (+50, +30)
    const llmCard = host.querySelector('[data-node-id="llm"]') as HTMLElement;
    llmCard.dispatchEvent(
      new win.MouseEvent("mousedown", {
        clientX: 100,
        clientY: 100,
        bubbles: true,
      }),
    );
    win.dispatchEvent(
      new win.MouseEvent("mousemove", {
        clientX: 150,
        clientY: 130,
        bubbles: true,
      }),
    );
    win.dispatchEvent(
      new win.MouseEvent("mouseup", {
        clientX: 150,
        clientY: 130,
        bubbles: true,
      }),
    );

    const movedLlm = call("getGraph").nodes.find(
      (n: GraphNode) => n.id === "llm",
    );
    expect(movedLlm.x).toBe(370);
    expect(movedLlm.y).toBe(90);
    expect(changes.length).toBe(1);

    // Click node without dragging emits click { kind: "node" }
    const sinkCard = host.querySelector('[data-node-id="sink"]') as HTMLElement;
    sinkCard.dispatchEvent(
      new win.MouseEvent("mousedown", {
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    win.dispatchEvent(
      new win.MouseEvent("mouseup", {
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    expect(clicks[clicks.length - 1]).toMatchObject({
      kind: "node",
      item: { id: "sink" },
    });

    // Port-to-port linking: llm output[0] -> sink input[0]
    const llmOut = host.querySelector(
      '.sgu-ng-out[data-node="llm"][data-port="0"]',
    ) as HTMLButtonElement;
    const sinkIn = host.querySelector(
      '.sgu-ng-in[data-node="sink"][data-port="0"]',
    ) as HTMLButtonElement;
    llmOut.click();
    sinkIn.click();
    expect(call("getGraph").edges.length).toBe(2);

    // Select edge 0 and press Delete key on canvas to remove it
    const firstEdgeHit = host.querySelector(
      ".sgu-ng-edge-hit",
    ) as SVGPathElement;
    firstEdgeHit.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
    expect(clicks[clicks.length - 1].kind).toBe("edge");

    const canvas = host.querySelector(".sgu-ng") as HTMLElement;
    canvas.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    expect(call("getGraph").edges.length).toBe(1);

    // Zoom toolbar & setNodeStatus & fitView
    (host.querySelector(".sgu-ng-zin") as HTMLButtonElement).click();
    expect(host.querySelector(".sgu-ng-zlbl")?.textContent).toBe("115%");
    (host.querySelector(".sgu-ng-reset") as HTMLButtonElement).click();
    expect(host.querySelector(".sgu-ng-zlbl")?.textContent).toBe("100%");

    call("setNodeStatus", "sink", "running", "42ms");
    expect(
      host
        .querySelector('[data-node-id="sink"]')
        ?.classList.contains("sgu-ng-st-running"),
    ).toBe(true);
    expect(
      host.querySelector('[data-node-id="sink"] .sgu-ng-badge')?.textContent,
    ).toBe("42ms");
    call("fitView");
  });

  test("6. cronBuilder: syncs presets, 5-field inputs, weekday pills, raw input & Next 5 Runs", () => {
    const { win, host, changes, call } = mountAiDevComponent(
      "cronBuilder",
      "cb1",
      {
        value: "0 3 * * *",
        fromDate: "2026-06-01T00:00:00.000Z",
      },
    );

    const rawInp = host.querySelector(".sgu-cb-raw") as HTMLInputElement;
    const descEl = host.querySelector(".sgu-cb-desc") as HTMLElement;
    expect(rawInp.value).toBe("0 3 * * *");
    expect(descEl.textContent).toContain("03:00");
    expect(host.querySelectorAll(".sgu-cb-runs li").length).toBe(5);

    // Click "Weekdays 09:00" preset chip
    const weekdayPreset = host.querySelector(
      '.sgu-cb-preset[data-cron="0 9 * * 1-5"]',
    ) as HTMLButtonElement;
    weekdayPreset.click();
    expect(call("getValue")).toBe("0 9 * * 1-5");
    expect(rawInp.value).toBe("0 9 * * 1-5");
    expect(changes[changes.length - 1]).toMatchObject({
      expression: "0 9 * * 1-5",
    });
    expect(changes[changes.length - 1].nextRuns.length).toBe(5);

    // Toggle Sunday pill (dow=0) on
    const sunPill = host.querySelector(
      '.sgu-cb-dow[data-dow="0"]',
    ) as HTMLButtonElement;
    sunPill.click();
    expect(call("getValue")).toBe("0 9 * * 0,1,2,3,4,5");

    // Edit Minute field input directly
    const minInp = host.querySelector(
      '.sgu-cb-f[data-field="0"]',
    ) as HTMLInputElement;
    minInp.value = "30";
    minInp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(rawInp.value).toBe("30 9 * * 0,1,2,3,4,5");

    // setValue via API
    call("setValue", "*/15 * * * *");
    expect(call("getValue")).toBe("*/15 * * * *");
    expect(descEl.textContent).toBe("Every 15 minutes");
  });

  test("7. hexViewer: virtualizes Offset|Hex|ASCII, searches ASCII/hex/0x, pairs selection & inspects endianness", () => {
    // Bytes: 'H'(0x48), 'i'(0x69), 0xFF (-1 int8), 0x80 (-128 int8), 'A'(0x41), 'B'(0x42)
    const sample = new Uint8Array([0x48, 0x69, 0xff, 0x80, 0x41, 0x42]);
    const { win, host, changes, call } = mountAiDevComponent(
      "hexViewer",
      "hv1",
      {
        bytes: sample,
      },
    );

    expect(Array.from(call("getBytes") as Uint8Array)).toEqual([
      0x48, 0x69, 0xff, 0x80, 0x41, 0x42,
    ]);

    // Click byte at offset 2 (0xFF, followed by 0x80)
    const byte2 = host.querySelector(
      '.sgu-hv-byte[data-off="2"]',
    ) as HTMLElement;
    byte2.click();

    expect(changes[changes.length - 1]).toEqual({
      offset: 2,
      uint8: 255,
      hex: "FF",
    });

    // Both hex cell and paired ASCII cell at offset 2 are highlighted
    expect(
      host
        .querySelector('.sgu-hv-byte[data-off="2"]')
        ?.classList.contains("sgu-hv-sel"),
    ).toBe(true);
    expect(
      host
        .querySelector('.sgu-hv-chr[data-off="2"]')
        ?.classList.contains("sgu-hv-sel"),
    ).toBe(true);

    // Data Inspector checks: UInt8=255, Int8=-1, UInt16 LE = 0x80FF = 33023, UInt16 BE = 0xFF80 = 65408, Binary = 11111111
    const inspOf = (k: string) =>
      host.querySelector(`[data-insp="${k}"]`)?.textContent;
    expect(inspOf("uint8")).toBe("255");
    expect(inspOf("int8")).toBe("-1");
    expect(inspOf("uint16le")).toBe(String(0x80ff));
    expect(inspOf("uint16be")).toBe(String(0xff80));
    expect(inspOf("binary")).toBe("11111111");

    // Search by ASCII ("AB" -> offset 4), hex ("48 69" -> offset 0), and offset ("0x03" -> offset 3)
    const searchInp = host.querySelector(".sgu-hv-search") as HTMLInputElement;
    searchInp.value = "AB";
    searchInp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(inspOf("char")).toBe("'A'");
    expect(
      host
        .querySelector('.sgu-hv-byte[data-off="4"]')
        ?.classList.contains("sgu-hv-match"),
    ).toBe(true);

    searchInp.value = "48 69";
    searchInp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(inspOf("char")).toBe("'H'");

    searchInp.value = "0x03";
    searchInp.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect(inspOf("int8")).toBe("-128");

    // setBytes with larger buffer + selectOffset beyond initial viewport
    const big = new Uint8Array(4096);
    big[2048] = 0x7a; // 'z'
    call("setBytes", big);
    const info = call("selectOffset", 2048);
    expect(info).toEqual({ offset: 2048, uint8: 0x7a, hex: "7A" });
    expect(inspOf("char")).toBe("'z'");
  });

  test("8. CRON_PRESETS & NODE_GRAPH_PRESETS: validate all cron schedules, fresh DAG clones, SVG arrowheads & port tooltips", () => {
    const anchor = new Date("2026-12-07T00:00:00.000Z");
    const cronKeys = Object.keys(CRON_PRESETS) as CronPresetName[];
    expect(cronKeys).toEqual([
      "everyMinute",
      "every5Minutes",
      "every15Minutes",
      "hourly",
      "dailyMidnight",
      "daily9am",
      "weekdays9am",
      "weeklyMonday",
      "monthlyFirst",
    ]);
    for (const key of cronKeys) {
      const expr = CRON_PRESETS[key];
      const desc = describeCron(expr);
      expect(desc).not.toContain("Invalid");
      const runs = getNextCronRuns(expr, 5, anchor);
      expect(runs.length).toBe(5);
    }

    const graphPresetKeys = Object.keys(
      NODE_GRAPH_PRESETS,
    ) as NodeGraphPresetName[];
    expect(graphPresetKeys).toEqual([
      "etlPipeline",
      "aiRagAgent",
      "mediaTranscode",
    ]);

    for (const name of graphPresetKeys) {
      const g1 = NODE_GRAPH_PRESETS[name]();
      const g2 = NODE_GRAPH_PRESETS[name]();
      expect(g1.nodes.length).toBe(4);
      expect(g1.edges.length).toBeGreaterThanOrEqual(3);

      // Fresh deep clone per call: mutating g1 never pollutes g2
      g1.nodes[0]!.title = "MUTATED_TITLE";
      g1.nodes[0]!.outputs?.push("extra_port");
      g1.edges[0]!.from = "MUTATED_NODE";
      expect(g2.nodes[0]!.title).not.toBe("MUTATED_TITLE");
      expect(g2.nodes[0]!.outputs).not.toContain("extra_port");
      expect(g2.edges[0]!.from).not.toBe("MUTATED_NODE");

      // Validate 2x2 non-overlapping column layout & port references on clean g2
      const byId = new Map(g2.nodes.map((n) => [n.id, n]));
      for (const n of g2.nodes) {
        expect([22, 318]).toContain(n.x);
      }
      for (const ed of g2.edges) {
        const src = byId.get(ed.from);
        const dst = byId.get(ed.to);
        expect(src).toBeDefined();
        expect(dst).toBeDefined();
        const outIdx = typeof ed.fromPort === "number" ? ed.fromPort : 0;
        const inIdx = typeof ed.toPort === "number" ? ed.toPort : 0;
        expect(outIdx).toBeLessThan(src!.outputs?.length ?? 0);
        expect(inIdx).toBeLessThan(dst!.inputs?.length ?? 0);
      }
    }

    // Mount preset in nodeGraph and verify SVG <marker> arrowhead + .sgu-ng-port-dot tooltips
    const ragGraph = NODE_GRAPH_PRESETS.aiRagAgent();
    const { host } = mountAiDevComponent("nodeGraph", "ngRagPreset", ragGraph);
    const marker = host.querySelector("svg.sgu-ng-svg defs marker");
    expect(marker).not.toBeNull();
    const markerId = marker!.getAttribute("id");
    expect(markerId).toBe("ngRagPreset_arrow");
    expect(marker!.getAttribute("orient")).toBe("auto-start-reverse");

    const edgePaths = Array.from(host.querySelectorAll("path.sgu-ng-edge"));
    expect(edgePaths.length).toBe(ragGraph.edges.length);
    for (const p of edgePaths) {
      expect(p.getAttribute("marker-end")).toBe(`url(#${markerId})`);
    }

    const inDot = host.querySelector(
      '.sgu-ng-port-dot[data-dir="in"]',
    ) as HTMLElement;
    const outDot = host.querySelector(
      '.sgu-ng-port-dot[data-dir="out"]',
    ) as HTMLElement;
    expect(inDot).not.toBeNull();
    expect(outDot).not.toBeNull();
    expect(inDot.getAttribute("title")).toMatch(/\(input\)$/);
    expect(outDot.getAttribute("title")).toMatch(/\(output\)$/);
  });
});
