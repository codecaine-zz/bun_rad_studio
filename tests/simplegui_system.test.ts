import { describe, test, expect } from "bun:test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as rootPkg from "../index.ts";
import * as srcIndex from "../src/index.ts";
import * as sg from "../src/simplegui.ts";
import { moveSingleToXdgTrash } from "../src/simplegui_system.ts";
import type {
  WindowNative,
  WindowBounds,
  WindowAppearanceOptions,
  FrameInfo,
} from "../src/windowNative.ts";

function makeMockWindowNative(initialFrame?: Partial<FrameInfo>): {
  native: WindowNative;
  calls: {
    hide: number;
    show: number;
    maximize: number;
    unmaximize: number;
    setBounds: WindowBounds[];
    setAppearance: WindowAppearanceOptions[];
    requestAttention: boolean[];
    setBadgeLabel: Array<string | null>;
  };
  state: {
    frame: FrameInfo;
    minimized: boolean;
  };
} {
  const state = {
    frame: {
      x: 50,
      y: 60,
      width: 900,
      height: 620,
      maximized: false,
      fullscreen: false,
      ...initialFrame,
    },
    minimized: false,
  };
  const calls = {
    hide: 0,
    show: 0,
    maximize: 0,
    unmaximize: 0,
    setBounds: [] as WindowBounds[],
    setAppearance: [] as WindowAppearanceOptions[],
    requestAttention: [] as boolean[],
    setBadgeLabel: [] as Array<string | null>,
  };
  const native: WindowNative = {
    getScreens: () => [
      {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        work: { x: 0, y: 38, width: 1920, height: 1042 },
      },
    ],
    hide: () => {
      calls.hide++;
    },
    show: () => {
      calls.show++;
    },
    setBounds: (bounds) => {
      calls.setBounds.push(bounds);
      state.frame.width = bounds.width;
      state.frame.height = bounds.height;
      if (bounds.x !== null) state.frame.x = bounds.x;
      if (bounds.y !== null) state.frame.y = bounds.y;
    },
    maximize: () => {
      calls.maximize++;
      state.frame.maximized = true;
      return true;
    },
    unmaximize: () => {
      calls.unmaximize++;
      state.frame.maximized = false;
    },
    setFullscreen: (on) => {
      state.frame.fullscreen = on;
      return true;
    },
    setWindowAppearance: (opts) => {
      calls.setAppearance.push(opts);
      return true;
    },
    getFrame: () => ({ ...state.frame }),
    isMinimized: () => state.minimized,
    requestAttention: (critical = false) => {
      calls.requestAttention.push(critical);
      return true;
    },
    setBadgeLabel: (label) => {
      calls.setBadgeLabel.push(label);
      return true;
    },
  };
  return { native, calls, state };
}

describe("SimpleGUI High-Level System APIs", () => {
  test("1. Top-level, root index.ts, src/index.ts, and simplegui.* exports align", () => {
    const expectedNames = [
      "getDisplays",
      "get_displays",
      "getPrimaryDisplay",
      "get_primary_display",
      "getSystemPlaces",
      "get_system_places",
      "openUrl",
      "open_url",
      "openExternal",
      "open_external",
      "openPath",
      "open_path",
      "revealInFolder",
      "reveal_in_folder",
      "showItemInFolder",
      "openInTerminal",
      "open_in_terminal",
      "openInEditor",
      "open_in_editor",
      "moveToTrash",
      "move_to_trash",
      "trashItem",
      "copyToClipboard",
      "copy_to_clipboard",
      "readClipboardText",
      "read_clipboard_text",
      "clearClipboard",
      "clear_clipboard",
      "writeClipboardImage",
      "write_clipboard_image",
      "readClipboardImage",
      "read_clipboard_image",
      "clipboard",
      "pickFile",
      "pick_file",
      "pickFiles",
      "pick_files",
      "pickFolder",
      "pick_folder",
      "saveFileDialog",
      "save_file_dialog",
      "getSecret",
      "get_secret",
      "setSecret",
      "set_secret",
      "deleteSecret",
      "delete_secret",
      "isKeychainAvailable",
      "is_keychain_available",
      "secrets",
      "buildNotifyCommand",
      "notify",
      "send_notification",
      "watchPath",
      "watch_path",
      "parseMacAccentColor",
      "parseWindowsDwmAccent",
      "parseLinuxColorScheme",
      "getSystemAppearance",
      "get_system_appearance",
      "watchSystemAppearance",
      "watch_system_appearance",
      "requestSingleInstanceLock",
      "request_single_instance_lock",
      "preventSleep",
      "prevent_sleep",
      "setDockBadge",
      "set_dock_badge",
      "isScreenshotMode",
      "is_screenshot_mode",
      "redactSystemInfo",
      "redact_system_info",
      "getEnvInfo",
      "get_env_info",
    ] as const;

    for (const name of expectedNames) {
      expect((sg as any)[name]).toBeDefined();
      expect((rootPkg as any)[name]).toBe((sg as any)[name]);
      expect((srcIndex as any)[name]).toBe((sg as any)[name]);
      expect((sg.simplegui as any)[name]).toBe((sg as any)[name]);
    }

    expect(typeof sg.clipboard.readText).toBe("function");
    expect(typeof sg.clipboard.writeText).toBe("function");
    expect(typeof sg.clipboard.readImage).toBe("function");
    expect(typeof sg.clipboard.writeImage).toBe("function");
    expect(typeof sg.clipboard.clear).toBe("function");

    expect(typeof sg.secrets.get).toBe("function");
    expect(typeof sg.secrets.set).toBe("function");
    expect(typeof sg.secrets.delete).toBe("function");
    expect(typeof sg.secrets.isAvailable).toBe("function");
  });

  test("2. Cross-platform shell command builders construct safe argv specs", () => {
    expect(sg.buildOpenPathCommand("/tmp/report.pdf", "darwin")).toEqual({
      command: "open",
      args: ["/tmp/report.pdf"],
    });
    expect(sg.buildOpenPathCommand("C:\\Docs\\a.pdf", "win32")).toEqual({
      command: "rundll32.exe",
      args: ["url.dll,FileProtocolHandler", "C:\\Docs\\a.pdf"],
    });
    expect(sg.buildOpenPathCommand("/tmp/a.pdf", "linux")).toEqual({
      command: "xdg-open",
      args: ["/tmp/a.pdf"],
    });

    expect(
      sg.buildRevealInFolderCommand("/tmp/my file.txt", false, "darwin"),
    ).toEqual({
      command: "open",
      args: ["-R", "/tmp/my file.txt"],
    });
    expect(
      sg.buildRevealInFolderCommand('C:\\Docs\\a"b.txt', false, "win32"),
    ).toEqual({
      command: "explorer.exe",
      args: ['/select,"C:\\Docs\\ab.txt"'],
      verbatim: true,
    });
    expect(
      sg.buildRevealInFolderCommand("/tmp/sub/file.txt", false, "linux"),
    ).toEqual({
      command: "xdg-open",
      args: ["/tmp/sub"],
    });
    expect(sg.buildRevealInFolderCommand("/tmp/sub", true, "linux")).toEqual({
      command: "xdg-open",
      args: ["/tmp/sub"],
    });

    expect(sg.buildOpenInTerminalCommand("/tmp", "darwin")).toEqual({
      command: "open",
      args: ["-a", "Terminal", "/tmp"],
    });
    expect(
      sg.buildOpenInTerminalCommand("C:\\Work", "win32", (b) =>
        b === "wt.exe" ? "C:\\wt.exe" : null,
      ),
    ).toEqual({
      command: "wt.exe",
      args: ["-d", "C:\\Work"],
    });
    expect(
      sg.buildOpenInTerminalCommand("C:\\Work", "win32", () => null),
    ).toEqual({
      command: "cmd.exe",
      args: ["/c", "start", "", "/D", "C:\\Work", "cmd.exe"],
    });
    expect(
      sg.buildOpenInTerminalCommand("/tmp", "linux", (b) =>
        b === "kitty" ? "/usr/bin/kitty" : null,
      ),
    ).toEqual({
      command: "kitty",
      args: ["--directory", "/tmp"],
    });
    expect(
      sg.buildOpenInTerminalCommand("/tmp", "linux", () => null),
    ).toBeNull();
  });

  test("3. Shell launchers reject invalid/empty/nonexistent targets safely", () => {
    expect(sg.openPath("")).toBe(false);
    expect(sg.openPath("   ")).toBe(false);
    expect(sg.openExternal("")).toBe(false);
    expect(sg.openInEditor("")).toBe(false);
    expect(
      sg.revealInFolder(path.join(os.tmpdir(), "sg-nonexistent-xyz-999999")),
    ).toBe(false);
    expect(
      sg.openInTerminal(path.join(os.tmpdir(), "sg-nonexistent-dir-999999")),
    ).toBe(false);
  });

  test("4. moveToTrash failure path & XDG Trash spec with collision handling", async () => {
    const missing = path.join(os.tmpdir(), "sg-missing-trash-target-999999");
    const res = await sg.moveToTrash([missing, ""]);
    expect(res.ok).toBe(false);
    expect(res.trashed).toEqual([]);
    expect(res.failed.length).toBe(2);

    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "sg-trash-test-"));
    try {
      const trashRoot = path.join(sandbox, "trash");
      const dirA = path.join(sandbox, "a");
      const dirB = path.join(sandbox, "b");
      fs.mkdirSync(dirA);
      fs.mkdirSync(dirB);
      const file1 = path.join(dirA, "notes.txt");
      const file2 = path.join(dirB, "notes.txt");
      fs.writeFileSync(file1, "first", "utf8");
      fs.writeFileSync(file2, "second", "utf8");

      const first = await moveSingleToXdgTrash(file1, trashRoot);
      const second = await moveSingleToXdgTrash(file2, trashRoot);

      expect(fs.existsSync(file1)).toBe(false);
      expect(fs.existsSync(file2)).toBe(false);
      expect(fs.readFileSync(first.destPath, "utf8")).toBe("first");
      expect(fs.readFileSync(second.destPath, "utf8")).toBe("second");
      expect(path.basename(first.destPath)).toBe("notes.txt");
      expect(path.basename(second.destPath)).toBe("notes.1.txt");

      const info1 = fs.readFileSync(first.infoPath, "utf8");
      expect(info1).toContain("[Trash Info]");
      expect(info1).toContain(`Path=${encodeURI(file1)}`);
      expect(info1).toContain("DeletionDate=");
    } finally {
      fs.rmSync(sandbox, { recursive: true, force: true });
    }
  });

  test("5. getSystemPlaces, getDisplays, and getPrimaryDisplay return structured metadata", () => {
    const places = sg.getSystemPlaces();
    expect(Array.isArray(places)).toBe(true);
    expect(places.some((p) => p.name === "Home")).toBe(true);
    expect(places.some((p) => p.name === "Working dir")).toBe(true);

    const displays = sg.getDisplays();
    expect(Array.isArray(displays)).toBe(true);
    const primary = sg.getPrimaryDisplay();
    if (displays.length > 0) {
      expect(primary).toEqual(displays[0] ?? null);
      expect(primary!.primary).toBe(true);
      expect(primary!.width).toBeGreaterThan(0);
      expect(primary!.height).toBeGreaterThan(0);
      expect(primary!.workArea.width).toBeGreaterThan(0);
    } else {
      expect(primary).toBeNull();
    }
  });

  test("6. SimpleWindow wires WindowNative frame, bounds, state, and appearance", () => {
    const win = sg.createWindow("Native Wiring Test", 800, 600, {
      theme: "dracula",
    });
    const mock = makeMockWindowNative({
      x: 120,
      y: 140,
      width: 800,
      height: 600,
    });

    // Before running: getFrame() is null and local getters use configured state
    expect(win.getFrame()).toBeNull();
    expect(win.getWidth()).toBe(800);
    expect(win.getHeight()).toBe(600);
    expect(win.isMaximized()).toBe(false);
    expect(win.isMinimized()).toBe(false);

    // Simulate running native webview
    (win as any).webview = {
      title: "Native Wiring Test",
      size: { width: 800, height: 600, hint: 0 },
    };
    (win as any).isWindowRunning = true;
    win._setWindowNativeForTest(mock.native);

    expect(win.getPosition()).toEqual([120, 140]);
    expect(win.getX()).toBe(120);
    expect(win.getY()).toBe(140);
    expect(win.getBounds()).toEqual([120, 140, 800, 600]);

    win.setPosition(250, 300);
    expect(mock.calls.setBounds[0]).toEqual({
      width: 800,
      height: 600,
      x: 250,
      y: 300,
    });
    expect(win.getPosition()).toEqual([250, 300]);

    win.setBounds(10, 20, 1024, 700);
    expect(mock.calls.setBounds[1]).toEqual({
      width: 1024,
      height: 700,
      x: 10,
      y: 20,
    });
    expect(win.getWidth()).toBe(1024);
    expect(win.getHeight()).toBe(700);
    expect(win.getBounds()).toEqual([10, 20, 1024, 700]);

    win.maximize();
    expect(mock.calls.maximize).toBe(1);
    expect(win.isMaximized()).toBe(true);
    expect(win.is_maximized()).toBe(true);

    win.unmaximize();
    expect(mock.calls.unmaximize).toBe(1);
    expect(win.isMaximized()).toBe(false);

    mock.state.minimized = true;
    expect(win.isMinimized()).toBe(true);
    expect(win.is_minimized()).toBe(true);

    win.focus();
    expect(mock.calls.show).toBe(1);

    win.hide_window();
    expect(mock.calls.hide).toBe(1);

    expect(
      win.setWindowAppearance({
        dark: true,
        backdrop: "mica",
        roundedCorners: true,
      }),
    ).toBe(true);
    win.set_vibrancy("ultra-dark");
    win.set_corner_radius(16);
    win.setTheme("apple_light", false);

    const lastAppearance =
      mock.calls.setAppearance[mock.calls.setAppearance.length - 1];
    expect(lastAppearance).toEqual({
      dark: false,
      backdrop: "vibrancy",
      roundedCorners: true,
    });
  });

  test("7. Hosted browser mode never invokes native window handles", () => {
    const win = sg.createWindow("Hosted Mode Test", 800, 600);
    (win as any).webview = { isHosted: true, eval: () => {} };
    (win as any).isWindowRunning = true;

    expect(win.getFrame()).toBeNull();
    expect(win.isMaximized()).toBe(false);
    expect(win.isMinimized()).toBe(false);
    expect(win.hideApp()).toBe(false);
    expect(win.setWindowAppearance({ dark: true, backdrop: "acrylic" })).toBe(
      false,
    );
    expect(() =>
      win.maximize().unmaximize().minimize().hide().focus(),
    ).not.toThrow();
  });

  test("8. SimpleWindow pass-throughs and secrets availability probe resolve cleanly", async () => {
    const win = sg.createWindow("Passthrough Test", { appId: "test_sys_api" });
    expect(win.clipboard).toBe(sg.clipboard);
    expect(Array.isArray(win.getSystemPlaces())).toBe(true);
    expect(Array.isArray(win.getDisplays())).toBe(true);
    expect(win.openExternal("")).toBe(false);
    expect(win.openPath("")).toBe(false);
    expect(win.openInEditor("")).toBe(false);

    const trashRes = await win.moveToTrash(
      path.join(os.tmpdir(), "sg-nonexistent-win-trash-999"),
    );
    expect(trashRes.ok).toBe(false);

    const probe = await sg.isKeychainAvailable("simplegui_test");
    expect(typeof probe.ok).toBe("boolean");
    expect(typeof probe.reason).toBe("string");

    expect(await sg.getSecret("", "k")).toBeNull();
    expect(await sg.setSecret("", "k", "v")).toBe(false);
    expect(await sg.deleteSecret("", "k")).toBe(false);
  });

  test("9. buildNotifyCommand & notify handle macOS, Windows, Linux, and empty titles", async () => {
    const macSpec = sg.buildNotifyCommand(
      { title: 'Build "Ready"', body: "Done", subtitle: "CI", sound: "Glass" },
      "darwin",
    );
    expect(macSpec.command).toBe("osascript");
    expect(macSpec.backend).toBe("macos");
    expect(macSpec.args).toContain('Build "Ready"');
    expect(macSpec.args).toContain("Done");
    expect(macSpec.args).toContain("CI");
    expect(macSpec.args).toContain("Glass");
    expect(macSpec.args[1]).not.toContain('Build "Ready"');

    const winSpec = sg.buildNotifyCommand(
      { title: "Alert", body: "Line 1", silent: true, appName: "MyApp" },
      "win32",
    );
    expect(winSpec.command).toBe("powershell.exe");
    expect(winSpec.backend).toBe("windows");
    expect(winSpec.env).toEqual({
      SG_NOTIF_TITLE: "Alert",
      SG_NOTIF_BODY: "Line 1",
      SG_NOTIF_SUBTITLE: "",
      SG_NOTIF_APPID: "MyApp",
      SG_NOTIF_SILENT: "1",
    });

    const linuxSpec = sg.buildNotifyCommand(
      {
        title: "Ping",
        body: "Pong",
        urgency: "critical",
        icon: "dialog-info",
        timeoutMs: 3000,
      },
      "linux",
    );
    expect(linuxSpec.command).toBe("notify-send");
    expect(linuxSpec.args).toEqual([
      "--urgency=critical",
      "--icon=dialog-info",
      "--expire-time=3000",
      "--",
      "Ping",
      "Pong",
    ]);

    expect(await sg.notify("")).toEqual({
      ok: false,
      backend: "none",
      error: "Empty notification title",
    });

    const hostedWin = sg.createWindow("Hosted Notify");
    (hostedWin as any).webview = { isHosted: true, eval: () => {} };
    (hostedWin as any).isWindowRunning = true;
    const hostedRes = await hostedWin.notify("Saved", "Changes written");
    expect(hostedRes).toEqual({ ok: true, backend: "fallback" });
  });

  test("10. watchPath debounces events, filters extensions/ignores, pauses, and closes on window close", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-watch-test-"));
    const events: sg.FileWatchEvent[] = [];
    let handle: sg.FileWatcherHandle | null = null;
    try {
      const nodeMods = path.join(dir, "node_modules");
      fs.mkdirSync(nodeMods);

      handle = sg.watchPath(
        dir,
        { debounceMs: 30, extensions: [".ts"] },
        (ev) => events.push(ev),
      );
      expect(handle.isActive()).toBe(true);
      expect(handle.isPaused()).toBe(false);

      const tsFile = path.join(dir, "alpha.ts");
      const txtFile = path.join(dir, "ignored.txt");
      const nmFile = path.join(nodeMods, "dep.ts");
      fs.writeFileSync(tsFile, "const a = 1;", "utf8");
      fs.writeFileSync(txtFile, "ignored", "utf8");
      fs.writeFileSync(nmFile, "ignored", "utf8");

      await Bun.sleep(150);
      expect(
        events.some((e) => e.path.endsWith("alpha.ts") && e.type === "add"),
      ).toBe(true);
      expect(events.some((e) => e.path.endsWith("ignored.txt"))).toBe(false);
      expect(events.some((e) => e.path.endsWith("dep.ts"))).toBe(false);

      const countBeforePause = events.length;
      handle.pause();
      expect(handle.isPaused()).toBe(true);
      fs.writeFileSync(tsFile, "const a = 2;", "utf8");
      await Bun.sleep(100);
      expect(events.length).toBe(countBeforePause);

      handle.resume();
      expect(handle.isPaused()).toBe(false);
      fs.unlinkSync(tsFile);
      await Bun.sleep(150);
      expect(
        events.some((e) => e.path.endsWith("alpha.ts") && e.type === "delete"),
      ).toBe(true);

      handle.close();
      expect(handle.isActive()).toBe(false);

      // Non-visual addFileWatcher + auto-cleanup on hosted handleClose()
      const win = sg.createWindow("Watcher Close Test", { autoSave: false });
      win.hostInBrowser(() => ({
        isHosted: true,
        eval: () => {},
        bind: () => {},
      }));
      const ref = win.addFileWatcher(dir, { debounceMs: 25 }, () => {});
      expect(ref.spec.control_type).toBe("file_watcher");
      expect(win.getNonVisualControls().some((c) => c.id === ref.spec.id)).toBe(
        true,
      );

      const w2 = win.watchPath(dir, { debounceMs: 25 }, () => {});
      expect(w2.isActive()).toBe(true);
      win.handleClose();
      expect(w2.isActive()).toBe(false);
    } finally {
      handle?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("11. OS appearance parsers, getSystemAppearance, watchSystemAppearance, and followSystemTheme", () => {
    expect(sg.parseMacAccentColor("4")).toBe("#007aff");
    expect(sg.parseMacAccentColor("-1")).toBe("#8e8e93");
    expect(sg.parseMacAccentColor("invalid")).toBeNull();

    expect(
      sg.parseWindowsDwmAccent("    AccentColor    REG_DWORD    0xffd47800"),
    ).toBe("#0078d4");
    expect(sg.parseWindowsDwmAccent("missing")).toBeNull();

    expect(sg.parseLinuxColorScheme("'prefer-dark'")).toBe("dark");
    expect(sg.parseLinuxColorScheme("'Adwaita-dark'")).toBe("dark");
    expect(sg.parseLinuxColorScheme("'default'")).toBe("light");

    const app = sg.getSystemAppearance();
    expect(app.mode === "dark" || app.mode === "light").toBe(true);
    expect(app.dark).toBe(app.mode === "dark");
    expect(typeof app.reducedMotion).toBe("boolean");
    expect(typeof app.highContrast).toBe("boolean");

    const stop = sg.watchSystemAppearance(() => {}, 5000);
    stop();
    stop(); // idempotent

    const win = sg.createWindow("Theme Follow Test", { autoSave: false });
    win.hostInBrowser(() => ({
      isHosted: true,
      eval: () => {},
      bind: () => {},
    }));
    win.followSystemTheme({
      lightTheme: "apple_light",
      darkTheme: "monokai_pro",
    });
    expect(win.theme).toBe(app.dark ? "monokai_pro" : "apple_light");
    win.handleClose();
  });

  test("12. requestSingleInstanceLock enforces primary ownership, forwards args, and recovers stale sockets", async () => {
    const rtDir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-lock-"));
    let lock1: sg.SingleInstanceLock | null = null;
    try {
      const received: sg.SingleInstancePayload[] = [];
      const appId = `test-single-${Date.now()}`;
      lock1 = await sg.requestSingleInstanceLock(
        appId,
        (payload) => received.push(payload),
        { runtimeDir: rtDir },
      );
      expect(lock1).not.toBeNull();

      const lock2 = await sg.requestSingleInstanceLock(appId, undefined, {
        runtimeDir: rtDir,
        argv: ["--open", "file.sql"],
        cwd: "/tmp/demo",
        url: "simplegui://open/file.sql",
      });
      expect(lock2).toBeNull();

      await Bun.sleep(60);
      expect(received.length).toBe(1);
      expect(received[0]!.argv).toEqual(["--open", "file.sql"]);
      expect(received[0]!.cwd).toBe("/tmp/demo");
      expect(received[0]!.url).toBe("simplegui://open/file.sql");

      await lock1!.release();
      await lock1!.release(); // idempotent

      // Stale socket recovery on Unix: create a dead placeholder file at socketPath
      if (process.platform !== "win32") {
        fs.writeFileSync(lock1!.socketPath, "stale", "utf8");
      }
      lock1 = await sg.requestSingleInstanceLock(appId, undefined, {
        runtimeDir: rtDir,
      });
      expect(lock1).not.toBeNull();
    } finally {
      if (lock1) await lock1.release();
      fs.rmSync(rtDir, { recursive: true, force: true });
    }
  });

  test("13. SimpleWindow attention, dock badge, and lifecycle events (focus, blur, resize)", () => {
    const win = sg.createWindow("Lifecycle & Attention", 800, 600);
    const mock = makeMockWindowNative();
    (win as any).webview = {
      title: "Lifecycle & Attention",
      size: { width: 800, height: 600, hint: 0 },
    };
    (win as any).isWindowRunning = true;
    win._setWindowNativeForTest(mock.native);

    win.bounceDockIcon(false).requestAttention(true).bounce_dock(false);
    expect(mock.calls.requestAttention).toEqual([false, true, false]);

    expect(win.setBadgeCount(5)).toBe(true);
    expect(win.set_badge_count(0)).toBe(true);
    expect(win.setBadgeCount("NEW")).toBe(true);
    expect(win.setBadgeCount(null)).toBe(true);
    expect(mock.calls.setBadgeLabel).toEqual(["5", null, "NEW", null]);

    const events: string[] = [];
    win.onFocus(() => events.push("focus"));
    win.onBlur(() => events.push("blur"));
    win.onResize((_w, sz) => events.push(`resize:${sz.width}x${sz.height}`));

    win._dispatchLifecycleEventForTest("focus");
    win._dispatchLifecycleEventForTest("blur");
    win._dispatchLifecycleEventForTest("resize", 1024, 720);

    expect(events).toEqual(["focus", "blur", "resize:1024x720"]);
    expect(win.width).toBe(1024);
    expect(win.height).toBe(720);

    // Hosted browser mode degrades safely
    const hosted = sg.createWindow("Hosted Attention");
    (hosted as any).webview = { isHosted: true, eval: () => {} };
    (hosted as any).isWindowRunning = true;
    expect(hosted.setBadgeCount(3)).toBe(false);
    expect(() => hosted.bounceDockIcon(true)).not.toThrow();
  });

  test("14. preventSleep releases cleanly and auto-releases on window close", () => {
    const handle = sg.preventSleep("Unit test sleep check", "display");
    expect(handle.mode).toBe("display");
    if (process.platform === "darwin" || process.platform === "win32") {
      expect(handle.active).toBe(true);
    }
    handle.release();
    expect(handle.active).toBe(false);
    handle.release(); // idempotent

    const win = sg.createWindow("Sleep Cleanup", { autoSave: false });
    win.hostInBrowser(() => ({
      isHosted: true,
      eval: () => {},
      bind: () => {},
    }));
    const winBlocker = win.preventSleep("Window task", "system");
    win.handleClose();
    expect(winBlocker.active).toBe(false);
  });

  test("15. isScreenshotMode, redactSystemInfo, and getEnvInfo mask sensitive data safely", () => {
    const prev = process.env.SCREENSHOT_MODE;
    try {
      delete process.env.SCREENSHOT_MODE;
      expect(sg.isScreenshotMode()).toBe(false);

      const sample = `home=${os.homedir()} host=${os.hostname()} ip=10.42.8.15 loop=127.0.0.1 mac=AA:BB:CC:DD:EE:FF`;
      expect(sg.redactSystemInfo(sample)).toBe(sample);

      process.env.SCREENSHOT_MODE = "1";
      expect(sg.isScreenshotMode()).toBe(true);
      const masked = sg.redactSystemInfo(sample);
      expect(masked).not.toContain("10.42.8.15");
      expect(masked).not.toContain("AA:BB:CC:DD:EE:FF");
      expect(masked).toContain("127.0.0.1");
      expect(masked).toContain("192.0.2.10");
      expect(masked).toContain("00:00:00:00:00:00");
      if (os.homedir().length >= 3) {
        expect(masked).not.toContain(os.homedir());
      }

      const env = sg.getEnvInfo();
      expect(env.platform).toBe(process.platform);
      expect(env.arch).toBe(process.arch);
      expect(env.screenshotMode).toBe(true);
      expect(typeof env.locale).toBe("string");
      expect(typeof env.timezone).toBe("string");
      expect(typeof env.darkMode).toBe("boolean");
    } finally {
      if (prev === undefined) delete process.env.SCREENSHOT_MODE;
      else process.env.SCREENSHOT_MODE = prev;
    }
  });
});
