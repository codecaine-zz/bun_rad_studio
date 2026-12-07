import { describe, expect, test } from "bun:test";
import { SimpleWindow } from "../src/simplegui.ts";
import {
  AUTOFORM_PRESETS,
  attachHealthPill,
  attachShortcutHelpModal,
  attachUndoRedo,
  buildAutoForm,
  type AutoFormController,
  type AutoFormPresetName,
  type AutoFormSchema,
  type HealthCheckResult,
  type ShortcutEntry,
  type UndoRedoSnapshot,
} from "../src/simplegui_dx_helpers.ts";

function createHeadlessWindow(title = "DX Test Window"): SimpleWindow {
  return new SimpleWindow({
    title,
    width: 900,
    height: 700,
    autoSaveState: false,
  });
}

describe("Pack 3 DX Helpers — buildAutoForm", () => {
  test("renders all 17 field types and coerces values to clean runtime types", () => {
    interface FullProfile {
      username: string;
      email: string;
      website: string;
      secretPwd: string;
      bio: string;
      age: number;
      score: number;
      quota: number;
      volume: number;
      darkMode: boolean;
      acceptedTos: boolean;
      environment: string;
      plan: string;
      startDate: string;
      alarmTime: string;
      accent: string;
      skills: string[];
    }

    const win = createHeadlessWindow();
    const schema: AutoFormSchema = {
      username: { type: "text", label: "User Name", default: "ada" },
      email: { type: "email", default: "ada@ analytical.org".replace(" ", "") },
      website: { type: "url", default: "https://analytical.engine/v1" },
      secretPwd: { type: "password", default: "s3cr3t!" },
      bio: { type: "textarea", default: "First programmer" },
      age: { type: "int", default: 36.9 },
      score: { type: "float", default: "98.75" },
      quota: { type: "number", default: "250.5" },
      volume: { type: "slider", min: 0, max: 100, default: 75 },
      darkMode: { type: "switch", default: true },
      acceptedTos: { type: "checkbox", default: false },
      environment: {
        type: "select",
        options: [
          { label: "Production Cluster", value: "prod" },
          { label: "Staging Cluster", value: "stage" },
        ],
        default: "stage",
      },
      plan: {
        type: "radio",
        options: ["free", "pro", "enterprise"],
        default: "pro",
      },
      startDate: { type: "date", default: "2026-12-06" },
      alarmTime: { type: "time", default: "08:30" },
      accent: { type: "color", default: "#10b981" },
      skills: { type: "tags", default: ["bun", "typescript", "gui"] },
    };

    const form: AutoFormController<FullProfile> = buildAutoForm<FullProfile>(
      win,
      schema,
      undefined,
      { title: "Developer Profile", idPrefix: "prof_" },
    );

    expect(form.controlIds.username).toBe("prof_username");
    expect(form.controlIds.skills).toBe("prof_skills");
    expect(form.submitButtonId).toBe("prof_submit");
    expect(form.resetButtonId).toBe("prof_reset");

    const initial = form.getValues();
    expect(initial).toEqual({
      username: "ada",
      email: "ada@analytical.org",
      website: "https://analytical.engine/v1",
      secretPwd: "s3cr3t!",
      bio: "First programmer",
      age: 36,
      score: 98.75,
      quota: 250.5,
      volume: 75,
      darkMode: true,
      acceptedTos: false,
      environment: "stage",
      plan: "pro",
      startDate: "2026-12-06",
      alarmTime: "08:30",
      accent: "#10b981",
      skills: ["bun", "typescript", "gui"],
    });

    // Mutate raw string values as if coming from DOM IPC strings and verify coercion
    win.setValue("prof_age", "-42.89");
    win.setValue("prof_score", "12.345");
    win.setValue("prof_quota", "1000");
    win.setValue("prof_volume", "33");
    win.setValue("prof_darkMode", "false");
    win.setValue("prof_acceptedTos", "true");
    win.setValue("prof_environment", "Production Cluster");
    win.setValue("prof_skills", " sql , sqlite ,  rad ");

    const mutated = form.getValues();
    expect(mutated.age).toBe(-42);
    expect(typeof mutated.age).toBe("number");
    expect(mutated.score).toBeCloseTo(12.345);
    expect(mutated.quota).toBe(1000);
    expect(mutated.volume).toBe(33);
    expect(mutated.darkMode).toBe(false);
    expect(mutated.acceptedTos).toBe(true);
    expect(mutated.environment).toBe("prod");
    expect(mutated.skills).toEqual(["sql", "sqlite", "rad"]);

    // Verify -0 normalizes to +0 for int/float
    win.setValue("prof_age", "-0.4");
    expect(Object.is(form.getValues().age, 0)).toBe(true);
  });

  test("enforces required, min/max, minLength/maxLength, pattern, email, url, and custom validate rules", async () => {
    const win = createHeadlessWindow();
    const submittedPayloads: Array<Record<string, any>> = [];

    const form = buildAutoForm(
      win,
      {
        handle: {
          type: "text",
          label: "Handle",
          required: true,
          minLength: 3,
          maxLength: 12,
          pattern: /^[a-z0-9_]+$/,
        },
        email: {
          type: "email",
          label: "Work Email",
          required: true,
        },
        homepage: {
          type: "url",
          label: "Homepage",
          required: true,
        },
        port: {
          type: "int",
          label: "Port",
          min: 1024,
          max: 65535,
          default: 8080,
          validate: (val) => val !== 6666 || "Port 6666 is reserved",
        },
        agree: {
          type: "checkbox",
          label: "Terms",
          required: true,
          default: false,
        },
        tags: {
          type: "tags",
          label: "Topics",
          required: true,
          minLength: 2,
          default: [],
        },
      },
      async (_w, vals) => {
        submittedPayloads.push(vals);
      },
      { toastOnError: true, toastOnSuccess: "Saved config!" },
    );

    // 1. Initial invalid state (missing required fields)
    const firstTry = await form.submit();
    expect(firstTry.valid).toBe(false);
    expect(submittedPayloads).toHaveLength(0);
    expect(firstTry.errors.handle).toContain("Handle is required");
    expect(firstTry.errors.email).toContain("Work Email is required");
    expect(firstTry.errors.homepage).toContain("Homepage is required");
    expect(firstTry.errors.agree).toContain("Terms is required");
    expect(firstTry.errors.tags).toContain("Topics is required");

    // 2. Test minLength, invalid email, invalid url, out-of-range port, insufficient tags
    form.setValues({
      handle: "ab",
      email: "not-an-email",
      homepage: "ftp://files.local/test",
      port: 80,
      agree: true,
      tags: ["only-one"],
    });
    const secondTry = form.validate();
    expect(secondTry.valid).toBe(false);
    expect(secondTry.errors.handle).toContain("at least 3");
    expect(secondTry.errors.email).toContain("valid email");
    expect(secondTry.errors.homepage).toContain("valid URL");
    expect(secondTry.errors.port).toContain(">= 1024");
    expect(secondTry.errors.tags).toContain("at least 2");

    // 3. Test maxLength, pattern mismatch, non-numeric int, and custom validator
    win.setValue(form.controlIds.handle!, "UPPER_BAD");
    expect(form.validate().errors.handle).toContain("format is invalid");

    win.setValue(form.controlIds.handle!, "way_too_long_handle_name");
    expect(form.validate().errors.handle).toContain("at most 12");

    win.setValue(form.controlIds.port!, "not_a_number");
    expect(form.validate().errors.port).toContain("valid number");

    win.setValue(form.controlIds.port!, "6666");
    expect(form.validate().errors.port).toBe("Port 6666 is reserved");

    // 4. Fix all fields and trigger Submit button click
    form.setValues({
      handle: "rad_dev_1",
      email: "dev@radstudio.io",
      homepage: "https://radstudio.io/docs",
      port: 3000,
      agree: true,
      tags: ["bun", "rad"],
    });

    await win.triggerClick(form.submitButtonId!);
    expect(submittedPayloads).toEqual([
      {
        handle: "rad_dev_1",
        email: "dev@radstudio.io",
        homepage: "https://radstudio.io/docs",
        port: 3000,
        agree: true,
        tags: ["bun", "rad"],
      },
    ]);

    // 5. Trigger Reset button click and verify defaults restored cleanly
    await win.triggerClick(form.resetButtonId!);
    expect(form.getValues()).toEqual({
      handle: "",
      email: "",
      homepage: "",
      port: 8080,
      agree: false,
      tags: [],
    });
  });

  test("supports multi-column layouts, showButtons: false, showReset: false, and per-field onChange", async () => {
    const win = createHeadlessWindow();
    const observedChanges: Array<[string, any]> = [];

    const formNoReset = buildAutoForm(
      win,
      {
        host: {
          type: "text",
          default: "localhost",
          onChange: (_w, v) => {
            observedChanges.push(["host", v]);
          },
        },
        retries: {
          type: "int",
          default: 3,
          onChange: (_w, v) => {
            observedChanges.push(["retries", v]);
          },
        },
        tls: { type: "switch", default: true },
      },
      undefined,
      { columns: 3, gap: 16, showReset: false, submitLabel: "Connect" },
    );

    expect(formNoReset.submitButtonId).not.toBeNull();
    expect(formNoReset.resetButtonId).toBeNull();

    await win.triggerChange(formNoReset.controlIds.retries!, "7.9");
    expect(observedChanges).toEqual([["retries", 7]]);

    const headlessForm = buildAutoForm(
      win,
      { query: { type: "text", default: "SELECT 1" } },
      undefined,
      { columns: 2, showButtons: false, idPrefix: "q_" },
    );
    expect(headlessForm.submitButtonId).toBeNull();
    expect(headlessForm.resetButtonId).toBeNull();
    expect(headlessForm.getValues()).toEqual({ query: "SELECT 1" });
  });
});

describe("Pack 3 DX Helpers — attachUndoRedo", () => {
  test("tracks non-sensitive controls, excludes passwords/tokens/read-only consoles, and syncs buttons & shortcuts", async () => {
    const win = createHeadlessWindow();

    // Eligible controls
    let customOnChangeCount = 0;
    win.addInput("project_name", "Alpha", "Project Name", () => {
      customOnChangeCount++;
    });
    win.addSwitch("enable_cache", "Enable Cache", false);

    // Sensitive / non-persisted controls that MUST be excluded by default
    win.addPasswordInput("secret_pwd", "••••••••");
    win.setValue("secret_pwd", "hunter2");
    win.addInput("api_token", "tok_live_123", "Token");
    win.addTextArea("console_output", "Booting...", "Console");
    win.addInput("readonly_note", "Immutable", "Note", { read_only: true });
    win.addInput("ignored_field", "SkipMe", "Ignored");

    // Toolbar buttons & status bar
    win.addButton("Undo", { id: "btn_undo" });
    win.addButton("Redo", { id: "btn_redo" });
    win.addLabel("Ready").id("status_bar");

    win.setState("activeTab", "general");

    const restoredLog: Array<{
      kind: "undo" | "redo";
      snap: UndoRedoSnapshot;
    }> = [];

    const history = attachUndoRedo(win, {
      maxHistory: 5,
      stateKeys: ["activeTab"],
      excludeIds: ["ignored_field"],
      undoButtonId: "btn_undo",
      redoButtonId: "btn_redo",
      statusBarId: "status_bar",
      onRestore: (_w, snap, kind) => {
        // Attempt a re-entrant record() inside onRestore — must be ignored!
        const reentrantRecorded = history.record();
        expect(reentrantRecorded).toBe(false);
        restoredLog.push({ kind, snap });
      },
    });

    // Baseline checks
    expect(history.getHistorySize()).toBe(1);
    expect(history.getIndex()).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(win.getControlSpec("btn_undo")?.enabled).toBe(false);
    expect(win.getControlSpec("btn_redo")?.enabled).toBe(false);

    // Identical consecutive snapshot is deduplicated
    expect(history.record()).toBe(false);
    expect(history.getHistorySize()).toBe(1);

    // Mutating excluded/sensitive controls does NOT create snapshots
    await win.triggerChange("secret_pwd", "new_secret_999");
    await win.triggerChange("api_token", "tok_live_999");
    await win.triggerChange("console_output", "Line 2");
    await win.triggerChange("readonly_note", "Changed?");
    await win.triggerChange("ignored_field", "ChangedSkip");
    expect(history.record()).toBe(false);
    expect(history.getHistorySize()).toBe(1);

    // Step 1: Change project_name via triggerChange (preserving existing onChange!)
    await win.triggerChange("project_name", "Beta");
    expect(customOnChangeCount).toBe(1);
    expect(history.getHistorySize()).toBe(2);
    expect(history.getIndex()).toBe(1);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    expect(win.getControlSpec("btn_undo")?.enabled).toBe(true);
    expect(win.getControlSpec("btn_redo")?.enabled).toBe(false);

    // Step 2: Batch update switch + stateKey and call record()
    win.setValue("enable_cache", true);
    win.setState("activeTab", "advanced");
    expect(history.record()).toBe(true);
    expect(history.getHistorySize()).toBe(3);
    expect(history.getIndex()).toBe(2);

    // Trigger Undo via keyboard shortcut ctrl+z
    await win.triggerShortcut("ctrl+z");
    expect(history.getIndex()).toBe(1);
    expect(win.getValue("project_name")).toBe("Beta");
    expect(win.getValue("enable_cache")).toBe(false);
    expect(win.getState("activeTab")).toBe("general");
    // Sensitive fields remain untouched by undo!
    expect(win.getValue("secret_pwd")).toBe("new_secret_999");
    expect(win.getValue("api_token")).toBe("tok_live_999");
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(true);
    expect(win.getControlSpec("btn_undo")?.enabled).toBe(true);
    expect(win.getControlSpec("btn_redo")?.enabled).toBe(true);
    expect(win.getText("status_bar")).toContain("Undo");

    // Undo again via clicking btn_undo
    await win.triggerClick("btn_undo");
    expect(history.getIndex()).toBe(0);
    expect(win.getValue("project_name")).toBe("Alpha");
    expect(history.canUndo()).toBe(false);
    expect(win.getControlSpec("btn_undo")?.enabled).toBe(false);

    // Redo via ctrl+shift+z and ctrl+y
    await win.triggerShortcut("ctrl+shift+z");
    expect(history.getIndex()).toBe(1);
    expect(win.getValue("project_name")).toBe("Beta");

    await win.triggerShortcut("ctrl+y");
    expect(history.getIndex()).toBe(2);
    expect(win.getValue("enable_cache")).toBe(true);
    expect(win.getState("activeTab")).toBe("advanced");
    expect(history.canRedo()).toBe(false);
    expect(restoredLog.map((e) => e.kind)).toEqual([
      "undo",
      "undo",
      "redo",
      "redo",
    ]);
  });

  test("supports trackControl for late-added controls, maxHistory cap, redo truncation, and clear()", async () => {
    const win = createHeadlessWindow();
    win.addInput("title", "v1");

    // Guard re-entrancy via reactive state listener calling record() during restore
    let ur!: ReturnType<typeof attachUndoRedo>;
    win.onStateChange("step", () => {
      if (ur) ur.record();
    });
    win.setState("step", "1");

    ur = attachUndoRedo(win, {
      maxHistory: 3,
      stateKeys: ["step"],
    });

    // Late-added control registered via trackControl
    win.addInput("subtitle", "initial-sub");
    ur.trackControl("subtitle");
    expect(ur.canUndo()).toBe(false);

    await win.triggerChange("subtitle", "edited-sub");
    expect(ur.canUndo()).toBe(true);

    // Undo restores late-added control back to its initial value
    expect(ur.undo()).toBe(true);
    expect(win.getValue("subtitle")).toBe("initial-sub");
    expect(ur.canRedo()).toBe(true);

    // New edit while in the middle of history truncates redo stack
    await win.triggerChange("title", "v2");
    expect(ur.canRedo()).toBe(false);

    // Exceed maxHistory (3) and verify oldest entries drop cleanly
    await win.triggerChange("title", "v3");
    await win.triggerChange("title", "v4");
    expect(ur.getHistorySize()).toBe(3);
    expect(ur.getIndex()).toBe(2);

    ur.undo();
    ur.undo();
    expect(win.getValue("title")).toBe("v2");
    expect(ur.undo()).toBe(false); // At boundary

    // clear() resets stack to current state
    ur.clear();
    expect(ur.getHistorySize()).toBe(1);
    expect(ur.getIndex()).toBe(0);
    expect(ur.canUndo()).toBe(false);
    expect(ur.canRedo()).toBe(false);
  });
});

describe("Pack 3 DX Helpers — attachShortcutHelpModal", () => {
  test("discovers window shortcuts, menu bar hints, built-ins, and dynamic entries with macOS & Linux keycaps", async () => {
    const win = createHeadlessWindow();

    win.addMenuBar([
      {
        label: "File",
        items: [
          "📄 New Project  ⌘N",
          "💾 Save Workspace\tCtrl+S",
          "---",
          "Export Bundle (Ctrl+Shift+E)",
        ],
      },
    ]);

    win.onShortcut("ctrl+k", () => {});
    win.onShortcut("ctrl+b", () => {});

    const customEntries: ShortcutEntry[] = [
      {
        keys: "ctrl+b",
        description: "Toggle Sidebar Panel",
        category: "Layout",
      },
    ];

    const macHelp = attachShortcutHelpModal(win, {
      title: "App Shortcuts",
      platform: "darwin",
      entries: customEntries,
      includeBuiltins: true,
      showTriggerButton: true,
      triggerButtonId: "btn_shortcuts_help",
    });

    const entries = macHelp.getEntries();
    // Contains menu bar items, window shortcuts, custom override, help shortcuts, and built-ins
    expect(entries.some((e) => e.description === "New Project")).toBe(true);
    expect(entries.some((e) => e.description === "Save Workspace")).toBe(true);
    expect(entries.some((e) => e.description === "Export Bundle")).toBe(true);
    expect(
      entries.find((e) => e.description === "Toggle Sidebar Panel")?.category,
    ).toBe("Layout");
    expect(entries.some((e) => e.category === "Theme")).toBe(true);

    // Dynamic registration updates rendered HTML immediately
    macHelp.registerEntry({
      keys: "alt+shift+f",
      description: "Format Document",
      category: "Editing",
    });

    const macHtml = macHelp.renderHtml();
    expect(macHtml).toContain("<kbd");
    expect(macHtml).toContain("⌘");
    expect(macHtml).toContain("⌥");
    expect(macHtml).toContain("⇧");
    expect(macHtml).toContain("Format Document");
    expect(macHtml).toContain("Layout");

    // Verify win32/linux rendering uses Ctrl/Alt/Shift and excludes built-ins when false
    const linuxHelp = attachShortcutHelpModal(win, {
      platform: "linux",
      shortcut: false,
      includeBuiltins: false,
      entries: [
        {
          keys: "ctrl+alt+shift+p",
          description: "Run Profiler",
          category: "Debug",
        },
      ],
    });
    const linuxHtml = linuxHelp.renderHtml();
    expect(linuxHtml).toContain(">Ctrl</kbd>");
    expect(linuxHtml).toContain(">Alt</kbd>");
    expect(linuxHtml).toContain(">Shift</kbd>");
    expect(linuxHtml).toContain(">P</kbd>");
    expect(linuxHtml).not.toContain("Next window theme");

    // Verify modal opens cleanly via open(), ctrl+/, f1, and trigger button
    const fireCalls: any[] = [];
    const origFire = win.fire.bind(win);
    win.fire = ((optsArg: any, ...rest: any[]) => {
      fireCalls.push(optsArg);
      return origFire(optsArg, ...rest);
    }) as typeof win.fire;

    const dlgRes = await macHelp.open();
    expect(dlgRes.isConfirmed).toBe(true);
    expect(fireCalls).toHaveLength(1);
    expect(fireCalls[0].title).toBe("App Shortcuts");
    expect(fireCalls[0].width).toBe(620);
    expect(fireCalls[0].align).toBe("left");
    expect(fireCalls[0].confirmButtonText).toBe("Close");

    await win.triggerShortcut("ctrl+/");
    await win.triggerShortcut("f1");
    await win.triggerClick("btn_shortcuts_help");
    expect(fireCalls).toHaveLength(4);
  });

  test("strictly HTML-escapes untrusted keys, descriptions, and categories against XSS", () => {
    const win = createHeadlessWindow();
    const help = attachShortcutHelpModal(win, {
      shortcut: false,
      includeBuiltins: false,
      platform: "win32",
      entries: [
        {
          keys: 'ctrl+<img src=x onerror="alert(1)">',
          description: '<script>alert("xss")</script> & "quotes" \'single\'',
          category: "<b>Unsafe & Raw</b>",
        },
      ],
    });

    const html = help.renderHtml();
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img ");
    expect(html).not.toContain("<b>Unsafe");
    expect(html).toContain(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
    expect(html).toContain("&amp; &quot;quotes&quot; &#39;single&#39;");
    expect(html).toContain("&lt;b&gt;Unsafe &amp; Raw&lt;/b&gt;");
  });
});

describe("Pack 3 DX Helpers — attachHealthPill", () => {
  test("updates text, latency, and color-coding across healthy, degraded, and offline states", async () => {
    const win = createHeadlessWindow();
    const transitions: Array<{
      next: HealthCheckResult;
      prev: HealthCheckResult | null;
    }> = [];

    let mode: "healthy" | "slow" | "false" | "throw" = "healthy";

    const pill = attachHealthPill(
      win,
      "Postgres",
      async () => {
        if (mode === "healthy") {
          return { ok: true, latencyMs: 14, message: "Primary replica ready" };
        }
        if (mode === "slow") {
          return { ok: true, latencyMs: 610, meta: { poolWaiting: 4 } };
        }
        if (mode === "false") {
          return false;
        }
        throw new Error("ECONNREFUSED 127.0.0.1:5432");
      },
      {
        id: "db_health",
        autoCheckOnAttach: false,
        degradedLatencyMs: 500,
        intervalMs: 5000,
        onStatusChange: (_w, next, prev) => {
          transitions.push({ next, prev });
        },
      },
    );

    expect(pill.controlId).toBe("db_health");
    expect(pill.getLastResult()).toBeNull();
    expect(win.getText("db_health")).toBe("● Postgres: Checking...");

    // 1. Healthy check
    const r1 = await pill.checkNow();
    expect(r1.status).toBe("healthy");
    expect(r1.ok).toBe(true);
    expect(r1.latencyMs).toBe(14);
    expect(win.getText("db_health")).toBe("● Postgres: Healthy (14ms)");
    expect(pill.ref.spec.background_color).toBe("#16a34a");
    expect(transitions).toHaveLength(1);
    expect(transitions[0]!.prev).toBeNull();
    expect(transitions[0]!.next.status).toBe("healthy");

    // Repeated healthy check should NOT re-fire onStatusChange
    await pill.checkNow();
    expect(transitions).toHaveLength(1);

    // 2. Degraded check (latency >= degradedLatencyMs)
    mode = "slow";
    const r2 = await pill.checkNow();
    expect(r2.status).toBe("degraded");
    expect(r2.ok).toBe(true);
    expect(win.getText("db_health")).toBe("▲ Postgres: Degraded (610ms)");
    expect(pill.ref.spec.background_color).toBe("#d97706");
    expect(transitions).toHaveLength(2);
    expect(transitions[1]!.prev?.status).toBe("healthy");
    expect(transitions[1]!.next.status).toBe("degraded");

    // 3. Offline via boolean false
    mode = "false";
    const r3 = await pill.checkNow();
    expect(r3.status).toBe("offline");
    expect(r3.ok).toBe(false);
    expect(win.getText("db_health")).toBe("✕ Postgres: Offline");
    expect(pill.ref.spec.background_color).toBe("#dc2626");
    expect(transitions).toHaveLength(3);

    // 4. Recovery on click -> triggers immediate re-check
    mode = "healthy";
    await win.triggerClick("db_health");
    expect(pill.getLastResult()?.status).toBe("healthy");
    expect(win.getText("db_health")).toBe("● Postgres: Healthy (14ms)");
    expect(transitions).toHaveLength(4);

    // 5. Thrown exception handled cleanly without unhandled rejection
    mode = "throw";
    const r5 = await pill.checkNow();
    expect(r5.status).toBe("offline");
    expect(r5.ok).toBe(false);
    expect(r5.error).toContain("ECONNREFUSED");
    expect(pill.ref.spec.background_color).toBe("#dc2626");
  });

  test("handles async timeoutMs cleanly without unhandled rejections, coalesces autoCheckOnAttach, and supports timer pause/resume", async () => {
    const win = createHeadlessWindow();
    let probeCount = 0;

    // Default autoCheckOnAttach: true coalesces with immediate checkNow()
    const fastPill = attachHealthPill(
      win,
      "Redis",
      async () => {
        probeCount++;
        return true;
      },
      { intervalMs: 2500 },
    );
    expect(fastPill.getLastResult()).toBeNull();
    const first = await fastPill.checkNow();
    expect(first.status).toBe("healthy");
    expect(probeCount).toBe(1);

    // Verify timer control was registered on SimpleWindow and respects setPaused()
    const nonVisual = (win as unknown as { nonVisualControls: any[] })
      .nonVisualControls;
    expect(nonVisual.length).toBe(1);
    const timerId = nonVisual[0].id as string;

    await win.triggerEvent(timerId, "onTimer");
    expect(probeCount).toBe(2);

    fastPill.setPaused(true);
    expect(fastPill.isPaused()).toBe(true);
    await win.triggerEvent(timerId, "onTimer");
    expect(probeCount).toBe(2); // Did not poll while paused

    fastPill.setPaused(false);
    expect(fastPill.isPaused()).toBe(false);
    await win.triggerEvent(timerId, "onTimer");
    expect(probeCount).toBe(3);

    // Slow/hanging check that exceeds timeoutMs and rejects late afterwards
    const timeoutPill = attachHealthPill(
      win,
      "Auth API",
      () =>
        new Promise<boolean>((_resolve, reject) => {
          const t = setTimeout(() => {
            reject(new Error("late socket hang up"));
          }, 60);
          if (typeof (t as any).unref === "function") (t as any).unref();
        }),
      {
        id: "auth_pill",
        intervalMs: 0,
        timeoutMs: 20,
        clickable: false,
        autoCheckOnAttach: false,
      },
    );

    // Clicking when clickable: false does nothing
    await win.triggerClick("auth_pill");
    expect(timeoutPill.getLastResult()).toBeNull();

    const timedOut = await timeoutPill.checkNow();
    expect(timedOut.status).toBe("offline");
    expect(timedOut.ok).toBe(false);
    expect(timedOut.error).toContain("timed out");
    expect(win.getText("auth_pill")).toBe("✕ Auth API: Offline");
    expect(timeoutPill.ref.spec.background_color).toBe("#dc2626");

    // Wait past the late rejection to ensure zero unhandled rejections occur
    await new Promise((r) => setTimeout(r, 80));
  });

  test("supports explicit status overrides and measures wall-clock latencyMs automatically", async () => {
    const win = createHeadlessWindow();
    const pill = attachHealthPill(
      win,
      "Worker Queue",
      async () => {
        await new Promise((r) => setTimeout(r, 12));
        return {
          status: "degraded",
          message: "Backlog > 1,000 jobs",
        };
      },
      { autoCheckOnAttach: false, intervalMs: 0 },
    );

    const res = await pill.checkNow();
    expect(res.status).toBe("degraded");
    expect(res.ok).toBe(true);
    expect(res.latencyMs).toBeGreaterThanOrEqual(8);
    expect(res.message).toBe("Backlog > 1,000 jobs");
    expect(win.getText(pill.controlId)).toMatch(
      /^▲ Worker Queue: Degraded \(\d+ms\)$/,
    );
    expect(pill.ref.spec.tooltip).toContain("Backlog > 1,000 jobs");
  });
});

describe("Pack 3 DX Helpers — Additional Edge Cases", () => {
  test("attachUndoRedo supports explicit includeIds opt-in and custom shortcut chords", async () => {
    const win = createHeadlessWindow();
    win.addInput("api_token", "tok_v1");

    const ur = attachUndoRedo(win, {
      includeIds: ["api_token"],
      undoShortcut: "alt+u",
      redoShortcut: "alt+r",
    });

    await win.triggerChange("api_token", "tok_v2");
    expect(ur.canUndo()).toBe(true);

    await win.triggerShortcut("alt+u");
    expect(win.getValue("api_token")).toBe("tok_v1");

    await win.triggerShortcut("alt+r");
    expect(win.getValue("api_token")).toBe("tok_v2");
  });

  test("attachShortcutHelpModal formats dual ctrl+cmd macOS glyphs and handles empty shortcut sets", () => {
    const win = createHeadlessWindow();
    const emptyHelp = attachShortcutHelpModal(win, {
      shortcut: false,
      includeBuiltins: false,
      platform: "darwin",
    });
    expect(emptyHelp.getEntries()).toEqual([]);
    expect(emptyHelp.renderHtml()).toContain("No shortcuts registered.");

    emptyHelp.registerEntry({
      keys: "⌃⌘F",
      description: "Native Fullscreen",
      category: "Window",
    });
    const html = emptyHelp.renderHtml();
    expect(html).toContain(">⌃</kbd>");
    expect(html).toContain(">⌘</kbd>");
    expect(html).toContain(">F</kbd>");
  });

  test("AUTOFORM_PRESETS builds every built-in preset cleanly with valid synthetic defaults", () => {
    const presetNames = Object.keys(AUTOFORM_PRESETS) as AutoFormPresetName[];
    expect(presetNames).toEqual([
      "databaseConnection",
      "aiModelEndpoint",
      "smtpAlerting",
      "serviceDeploy",
    ]);

    const expectedDefaults: Record<AutoFormPresetName, Record<string, any>> = {
      databaseConnection: {
        host: "db.example.internal",
        port: 5432,
        engine: "PostgreSQL",
        tlsMode: true,
        maxPool: 24,
      },
      aiModelEndpoint: {
        provider: "Vertex / Gemini",
        endpointUrl: "https://api.example.com/v1",
        modelId: "gemini-2.5-flash",
        temperature: 20,
        streamTokens: true,
      },
      smtpAlerting: {
        smtpHost: "smtp.example.com",
        senderEmail: "alerts@example.com",
        severityThreshold: "error",
        quietHours: false,
      },
      serviceDeploy: {
        serviceName: "edge-worker-api",
        environment: "staging",
        replicas: 3,
        canaryWeightPct: 15,
        autoRollback: true,
      },
    };

    for (const name of presetNames) {
      const win = createHeadlessWindow(`Preset: ${name}`);
      const form = buildAutoForm(win, AUTOFORM_PRESETS[name], undefined, {
        idPrefix: `${name}_`,
      });
      expect(form.getValues()).toEqual(expectedDefaults[name]);
      const validation = form.validate();
      expect(validation.valid).toBe(true);
      expect(validation.errors).toEqual({});
    }
  });
});
