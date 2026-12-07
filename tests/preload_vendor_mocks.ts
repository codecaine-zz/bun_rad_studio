import { mock } from "bun:test";

/**
 * Browser-only vendor bundles served at runtime by fmServer (`/vendor/*`).
 * Preloaded for Bun tests so any JSDOM test file importing `terminal.js`
 * resolves cleanly regardless of test execution order.
 */
class MockTerminal {
  options: Record<string, any> = {};
  cols = 80;
  rows = 24;
  element: any = null;
  loadAddon(_addon: any) {}
  open(_el: any) {}
  write(_data: any) {}
  writeln(_data: any) {}
  clear() {}
  reset() {}
  focus() {}
  dispose() {}
  resize(_cols: number, _rows: number) {}
  onData(_fn: any) {
    return { dispose() {} };
  }
  onResize(_fn: any) {
    return { dispose() {} };
  }
  onKey(_fn: any) {
    return { dispose() {} };
  }
  attachCustomKeyEventHandler(_fn: any) {}
  getSelection() {
    return "";
  }
  hasSelection() {
    return false;
  }
}

class MockFitAddon {
  fit() {}
  proposeDimensions() {
    return { cols: 80, rows: 24 };
  }
  dispose() {}
}

mock.module("/vendor/xterm.mjs", () => ({ Terminal: MockTerminal }));
mock.module("/vendor/addon-fit.mjs", () => ({ FitAddon: MockFitAddon }));
