// Lazy boot shim for `planDialogFull.js` + `/ui/plan.css`.
import { ensureStylesheet } from "./cssLoader.js";

/** @type {Promise<typeof import("./planDialogFull.js")> | null} */
let pending = null;

function loadPlanDialog() {
  ensureStylesheet("/ui/plan.css").catch(() => {});
  if (!pending) {
    pending = import("./planDialogFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/**
 * @param {any} request
 * @param {{ applyLabel?: string }} [opts]
 * @returns {Promise<{ applied: boolean, plan?: any, job?: any }>}
 */
export async function reviewPlan(request, opts = {}) {
  const [, mod] = await Promise.all([
    ensureStylesheet("/ui/plan.css"),
    loadPlanDialog(),
  ]);
  return mod.reviewPlan(request, opts);
}
