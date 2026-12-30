// Lazy boot shim for `toolsFull.js`.
import { on } from "./state.js";

const FILE_OPS = ["copy", "move", "rename", "delete", "mixed"];

/** @type {typeof import("./toolsFull.js") | null} */
let loaded = null;
/** @type {Promise<typeof import("./toolsFull.js")> | null} */
let pending = null;
let wired = false;

function loadTools() {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./toolsFull.js")
      .then((mod) => {
        loaded = mod;
        return mod;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export const isFileOp = (job) => FILE_OPS.includes(job.kind);

export async function showToolsDialog() {
  const mod = await loadTools();
  return mod.showToolsDialog();
}

/** Starts showing a job that was just started. */
export function trackJob(job) {
  if (loaded) return loaded.trackJob(job);
  loadTools()
    .then((mod) => mod.trackJob(job))
    .catch(() => {});
}

export function wireTools() {
  if (wired) return;
  wired = true;
  // Defer initial background-job poll until after cold boot first paint,
  // unless a job starts immediately (handled by the listener below).
  on("job-started", (job) => {
    if (!loaded) trackJob(job);
  });
  const boot = () => {
    loadTools()
      .then((mod) => mod.wireTools())
      .catch(() => {});
  };
  if (
    typeof window !== "undefined" &&
    typeof window.requestIdleCallback === "function"
  ) {
    window.requestIdleCallback(boot, { timeout: 1500 });
  } else {
    setTimeout(boot, 250);
  }
}
