/**
 * ⚡ Codecaine Adventures of Caine - Cyberpunk Remaster Studio
 *
 * Complete cross-platform desktop application powered by Bun RAD Studio & Webview.
 * Features:
 * - Cyberpunk remastered puzzle action classic
 * - Procedural room puzzles, retro audio engine & particle effects
 * - Integrated interactive field manual and desktop hotkeys
 */

import type { SizeHint, Webview } from "webview-bun";
import { resolve, join } from "path";
import { existsSync, readFileSync, realpathSync, statSync } from "fs";
import { guardLocalRequest } from "../src/localGuard";
import { injectGameMasterFx } from "../src/shared/gameMasterFx";
import {
  setAlwaysOnTopNative,
  setWindowPositionNative,
  attachWindowShortcuts,
  toggleFullscreenNative,
  getWindowShortcutsScript,
  getScreenDimensions,
} from "../index.ts";

export interface LoloStudioOptions {
  fullscreen?: boolean;
  width?: number;
  height?: number;
  alwaysOnTop?: boolean;
  port?: number;
  host?: string;
  theme?: string;
}

export interface LoloStudioInstance {
  title: string;
  width: number;
  height: number;
  fullscreen: boolean;
  port?: number;
  url?: string;
  server?: any;
  webview?: Webview;
  run: () => Promise<void> | void;
  generateHtml: () => string;
}

export interface LoloServerOptions {
  port?: number;
  host?: string;
}

/**
 * Resolves the directory containing the static web assets.
 */
export function getLoloAssetsDir(): string {
  const candidates = [
    resolve(import.meta.dir, "../resources/lolo"),
    resolve(process.cwd(), "resources/lolo"),
    resolve(import.meta.dir, "../../resources/lolo"),
  ];

  for (const c of candidates) {
    if (existsSync(join(c, "index.html"))) {
      return c;
    }
  }

  return candidates[0]!;
}

/**
 * Generates the complete HTML for Adventures of Caine with desktop shortcuts injected.
 * When `inlineAssets` is true (default, required for Webview `setHTML`), local CSS/JS/chunk
 * assets under `resources/lolo/` are inlined so standalone desktop windows run completely self-contained.
 */
export function generateLoloStudioHtml(
  options: { inlineAssets?: boolean } = {},
): string {
  const assetsDir = getLoloAssetsDir();
  const indexPath = join(assetsDir, "index.html");
  const inlineAssets = options.inlineAssets !== false;

  let html = existsSync(indexPath)
    ? readFileSync(indexPath, "utf8")
    : "<h1>Codecaine Adventures of Caine</h1>";

  if (inlineAssets) {
    html = html.replace(
      /<link\s+rel="stylesheet"\s+href="(assets\/css\/[^"]+)"\s*\/?>/gi,
      (full, relPath) => {
        const assetFile = join(assetsDir, relPath);
        if (!existsSync(assetFile)) return full;
        const cssText = readFileSync(assetFile, "utf8").replaceAll(
          "</style",
          "<\\/style",
        );
        return `<style data-inlined-src="${relPath}">\n${cssText}\n</style>`;
      },
    );

    const chunkPath = join(assetsDir, "chunks/modal-instructions.html");
    if (
      existsSync(chunkPath) &&
      html.includes('id="modal-instructions"') &&
      html.includes('data-loaded="false"')
    ) {
      const chunkHtml = readFileSync(chunkPath, "utf8");
      html = html.replace(
        /<dialog\b([^>]*id="modal-instructions"[^>]*)data-loaded="false"([^>]*)><\/dialog>/i,
        `<dialog$1data-loaded="true"$2>${chunkHtml}</dialog>`,
      );
    }

    html = html.replace(
      /<script\b[^>]*\bsrc="(assets\/js\/[^"]+)"[^>]*><\/script>/gi,
      (full, relPath) => {
        const assetFile = join(assetsDir, relPath);
        if (!existsSync(assetFile)) return full;
        const jsText = readFileSync(assetFile, "utf8").replaceAll(
          "</script",
          "<\\/script",
        );
        return `<script data-inlined-src="${relPath}">\n${jsText}\n</script>`;
      },
    );
  }

  const storagePolyfill = `
  <script>
    (function() {
      try {
        var k = '__test__';
        window.localStorage.setItem(k, '1');
        window.localStorage.removeItem(k);
      } catch(e) {
        var mem = {};
        try {
          Object.defineProperty(window, 'localStorage', {
            value: {
              getItem: function(k) { return mem.hasOwnProperty(k) ? mem[k] : null; },
              setItem: function(k, v) { mem[k] = String(v); },
              removeItem: function(k) { delete mem[k]; },
              clear: function() { mem = {}; },
              key: function(i) { return Object.keys(mem)[i] || null; },
              get length() { return Object.keys(mem).length; }
            },
            writable: true,
            configurable: true
          });
        } catch(err) {}
      }
    })();
  </script>
  `;

  if (
    !html.includes("Object.defineProperty(window, 'localStorage'") &&
    !html.includes('Object.defineProperty(window, "localStorage"')
  ) {
    if (html.includes("<head>")) {
      html = html.replace("<head>", `<head>\n${storagePolyfill}`);
    } else {
      html = storagePolyfill + html;
    }
  }

  const desktopHooks = `
  <script>
    // Desktop RAD Studio Integration
    window.addEventListener("DOMContentLoaded", function() {
      document.addEventListener("click", function(e) {
        var hubBtn = e.target && e.target.closest ? e.target.closest("#btnHub, .codecaine-home-btn, .hub-return-btn, [data-close-game], #gm-start-home-btn, #gm-fx-home-pill, a[href='/']") : null;
        if (!hubBtn) return;
        if (typeof window.quitApp === "function" || typeof window.closeWindow === "function") {
          e.preventDefault();
          e.stopPropagation();
          try { if (window.audio && typeof window.audio.stopBGM === "function") window.audio.stopBGM(); } catch (_) {}
          if (typeof window.quitApp === "function") window.quitApp();
          else if (typeof window.closeWindow === "function") window.closeWindow();
        }
      }, true);
    });
  </script>
  <script>
${getWindowShortcutsScript()}
  </script>
  `;

  if (html.includes("</body>")) {
    html = html.replace("</body>", `${desktopHooks}\n</body>`);
  } else {
    html += desktopHooks;
  }

  return injectGameMasterFx(html);
}

/**
 * Starts the Bun.serve server hosting Adventures of Lolo Remaster.
 */
export function startLoloStudioServer(options: LoloServerOptions = {}) {
  const port = options.port ?? 0;
  const host = options.host ?? "127.0.0.1";
  const assetsDir = getLoloAssetsDir();

  const server = Bun.serve({
    port,
    hostname: host,
    fetch(req) {
      const blocked = guardLocalRequest(req);
      if (blocked) return blocked;

      const url = new URL(req.url);
      const pathname = url.pathname;

      const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      };

      if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
      }

      // Root / Index
      if (pathname === "/" || pathname === "/index.html") {
        const html = generateLoloStudioHtml({ inlineAssets: false });
        return new Response(html, {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            ...corsHeaders,
          },
        });
      }

      // Field Manual
      if (pathname === "/manual.html") {
        const filePath = join(assetsDir, "manual.html");
        if (existsSync(filePath)) {
          return new Response(Bun.file(filePath), {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              ...corsHeaders,
            },
          });
        }
      }

      // SVG Favicon Icon
      if (pathname === "/favicon.svg") {
        const filePath = join(assetsDir, "favicon.svg");
        if (existsSync(filePath)) {
          return new Response(Bun.file(filePath), {
            headers: { "Content-Type": "image/svg+xml", ...corsHeaders },
          });
        }
      }

      // Favicon Icon
      if (pathname === "/favicon.png") {
        const filePath = join(assetsDir, "favicon.png");
        if (existsSync(filePath)) {
          return new Response(Bun.file(filePath), {
            headers: { "Content-Type": "image/png", ...corsHeaders },
          });
        }
      }

      // API Health Check
      if (pathname === "/api/health") {
        return Response.json(
          {
            status: "ok",
            app: "lolo_studio",
            name: "Codecaine Adventures of Caine - Cyberpunk Remaster",
            version: "1.0.0",
            timestamp: Date.now(),
          },
          { headers: corsHeaders },
        );
      }

      // Fallback: static file in assets directory
      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        return new Response("Bad Request", {
          status: 400,
          headers: corsHeaders,
        });
      }
      if (decodedPath.includes("\0")) {
        return new Response("Forbidden", { status: 403, headers: corsHeaders });
      }
      const sanitized = decodedPath.replace(/^\/+/, "");
      const directCandidate = join(assetsDir, sanitized);
      if (
        directCandidate !== assetsDir &&
        !directCandidate.startsWith(assetsDir + "/") &&
        !directCandidate.startsWith(assetsDir + "\\")
      ) {
        return new Response("Forbidden", { status: 403, headers: corsHeaders });
      }
      if (existsSync(directCandidate)) {
        try {
          const realRoot = realpathSync(assetsDir);
          const realTarget = realpathSync(directCandidate);
          if (
            realTarget !== realRoot &&
            !realTarget.startsWith(realRoot + "/") &&
            !realTarget.startsWith(realRoot + "\\")
          ) {
            return new Response("Forbidden", {
              status: 403,
              headers: corsHeaders,
            });
          }
          if (statSync(realTarget).isFile()) {
            const ext = realTarget.split(".").pop()?.toLowerCase() ?? "";
            const mimeMap: Record<string, string> = {
              html: "text/html; charset=utf-8",
              css: "text/css; charset=utf-8",
              js: "text/javascript; charset=utf-8",
              svg: "image/svg+xml",
              png: "image/png",
              json: "application/json; charset=utf-8",
              md: "text/markdown; charset=utf-8",
            };
            return new Response(Bun.file(realTarget), {
              headers: {
                ...(mimeMap[ext] ? { "Content-Type": mimeMap[ext] } : {}),
                ...corsHeaders,
              },
            });
          }
        } catch {
          return new Response("Forbidden", {
            status: 403,
            headers: corsHeaders,
          });
        }
      }

      return new Response("Not Found", { status: 404, headers: corsHeaders });
    },
  });

  return server;
}

/**
 * Creates the complete native desktop instance of Adventures of Lolo.
 */
export function createLoloStudio(
  options: LoloStudioOptions = {},
): LoloStudioInstance {
  const fullscreen = options.fullscreen ?? true;
  const screen = getScreenDimensions();
  const width = options.width ?? (fullscreen ? screen.width : 1280);
  const height = options.height ?? (fullscreen ? screen.height : 880);
  const title = "Codecaine Adventures of Caine - Cyberpunk Remaster";

  const app: LoloStudioInstance = {
    title,
    width,
    height,
    fullscreen,
    generateHtml: () => generateLoloStudioHtml(),
    run: async () => {
      console.log("⚡ Launching Codecaine Adventures of Caine Remaster...");
      const html = generateLoloStudioHtml();

      let srv: any = null;
      try {
        srv = startLoloStudioServer({
          port: options.port ?? 0,
          host: options.host ?? "127.0.0.1",
        });
        app.server = srv;
        app.port = srv.port;
        app.url = `http://127.0.0.1:${srv.port}`;
        console.log(`⚡ Background server active at: ${app.url}`);
      } catch (err: any) {
        console.warn("Local server note:", err?.message || err);
      }

      try {
        const { SizeHint, Webview } =
          (await import("webview-bun")) as typeof import("webview-bun");
        const webview = new Webview(true, {
          width,
          height,
          hint: SizeHint.NONE,
        });
        app.webview = webview;
        webview.title = title;

        try {
          if (fullscreen) {
            setWindowPositionNative(webview, { x: 0, y: 0 }, width, height);
          } else {
            setWindowPositionNative(webview, "center", width, height);
          }
          setAlwaysOnTopNative(webview, options.alwaysOnTop ?? false);
        } catch {}

        attachWindowShortcuts(webview, {
          onQuit: () => {
            try {
              srv?.stop();
            } catch {}
            process.exit(0);
          },
          onClose: () => {
            try {
              srv?.stop();
            } catch {}
            process.exit(0);
          },
          onFullscreen: () => {
            toggleFullscreenNative(webview);
          },
          fullscreen,
        });

        webview.setHTML(html);
        console.log(
          `⚡ Desktop window open (Fullscreen: ${fullscreen ? "Enabled" : "Disabled"}).`,
        );

        webview.run();
        try {
          srv?.stop();
        } catch {}
        process.exit(0);
      } catch (err: any) {
        console.warn(
          `Desktop Webview unavailable (${err?.message || err}). Application running in browser at: ${app.url}`,
        );
        await new Promise(() => {});
      } finally {
        try {
          srv?.stop();
        } catch {}
        process.exit(0);
      }
    },
  };

  return app;
}

export const createLoloApp = createLoloStudio;
export const createLolo = createLoloStudio;

if (import.meta.main && process.argv.includes("--server")) {
  const port = (() => {
    const idx = process.argv.indexOf("--port");
    const cli = idx !== -1 ? parseInt(process.argv[idx + 1] || "0", 10) : NaN;
    return Number.isFinite(cli) && cli > 0
      ? cli
      : parseInt(process.env.PORT || "0", 10) || 0;
  })();
  const srv = startLoloStudioServer({ port, host: "127.0.0.1" });
  console.log(`READY:${srv.port}`);
  console.log(
    `⚡ Adventures of Lolo Server listening on http://127.0.0.1:${srv.port}`,
  );
  setInterval(() => {}, 60000);
} else if (import.meta.main) {
  const fullscreen =
    !process.argv.includes("--no-fullscreen") && !process.argv.includes("-w");
  const app = createLoloStudio({ fullscreen });
  await app.run();
  process.exit(0);
}
