/**
 * Non-blocking subprocess helper built on `Bun.spawn`.
 *
 * Supports `AbortSignal`, hard timeouts, `windowsHide: true` by default, and
 * bounded stdout/stderr collection so background helpers and external text
 * extractors cannot block the server event loop or exhaust memory.
 */

/** Options for {@link runAsyncSubprocess}. */
export interface AsyncSubprocessOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  stdin?: string | Uint8Array | "ignore";
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Maximum bytes captured per stream (`stdout` and `stderr` independently). Defaults to 16 MiB. */
  maxOutputBytes?: number;
  /** Hide console windows on Windows. Defaults to `true`. */
  windowsHide?: boolean;
  /** When `true`, skip UTF-8 decoding and return raw bytes only (`stdout` and `stderr` are `""`). */
  binary?: boolean;
}

/** Result returned by {@link runAsyncSubprocess}. */
export interface AsyncSubprocessResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  stdoutBytes: Uint8Array;
  stderrBytes: Uint8Array;
  truncatedStdout: boolean;
  truncatedStderr: boolean;
  timedOut: boolean;
  aborted: boolean;
  durationMs: number;
}

const DEFAULT_MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

async function readBoundedStream(
  stream: ReadableStream<Uint8Array> | number | undefined,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!stream || typeof stream === "number") {
    return { bytes: new Uint8Array(0), truncated: false };
  }
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (total < maxBytes) {
        const remaining = maxBytes - total;
        if (value.byteLength <= remaining) {
          chunks.push(value);
          total += value.byteLength;
        } else {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
          truncated = true;
        }
      } else {
        truncated = true;
      }
    }
  } catch {
    // Process killed or stream reset; return what we collected.
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }
  if (total === 0) return { bytes: new Uint8Array(0), truncated };
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes: merged, truncated };
}

function killProcessTree(proc: ReturnType<typeof Bun.spawn>): void {
  try {
    proc.kill();
  } catch {}
}

/**
 * Spawns a subprocess asynchronously without blocking the Bun event loop.
 * Enforces optional timeout and `AbortSignal` cancellation, and caps captured
 * stdout/stderr output to `maxOutputBytes` bytes per stream.
 */
export async function runAsyncSubprocess(
  cmd: string[],
  opts: AsyncSubprocessOptions = {},
): Promise<AsyncSubprocessResult> {
  const startedAt = Date.now();
  const maxBytes =
    typeof opts.maxOutputBytes === "number" && opts.maxOutputBytes >= 0
      ? Math.floor(opts.maxOutputBytes)
      : DEFAULT_MAX_OUTPUT_BYTES;
  const windowsHide = opts.windowsHide ?? true;

  if (opts.signal?.aborted) {
    return {
      exitCode: null,
      stdout: "",
      stderr: "",
      stdoutBytes: new Uint8Array(0),
      stderrBytes: new Uint8Array(0),
      truncatedStdout: false,
      truncatedStderr: false,
      timedOut: false,
      aborted: true,
      durationMs: 0,
    };
  }

  let stdinOpt: "ignore" | "pipe" | Blob | Uint8Array = "ignore";
  if (opts.stdin !== undefined && opts.stdin !== "ignore") {
    stdinOpt =
      typeof opts.stdin === "string" ? Buffer.from(opts.stdin) : opts.stdin;
  }

  const proc = Bun.spawn(cmd, {
    cwd: opts.cwd,
    env: opts.env,
    stdin: stdinOpt,
    stdout: "pipe",
    stderr: "pipe",
    windowsHide,
  });

  let timedOut = false;
  let aborted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const onAbort = () => {
    aborted = true;
    killProcessTree(proc);
  };

  if (opts.signal) {
    opts.signal.addEventListener("abort", onAbort, { once: true });
  }
  if (typeof opts.timeoutMs === "number" && opts.timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(proc);
    }, opts.timeoutMs);
    timer.unref?.();
  }

  try {
    const [stdoutRes, stderrRes, exitCode] = await Promise.all([
      readBoundedStream(proc.stdout, maxBytes),
      readBoundedStream(proc.stderr, maxBytes),
      proc.exited.catch(() => null),
    ]);
    const decoder = opts.binary ? null : new TextDecoder("utf-8");
    return {
      exitCode: timedOut || aborted ? null : exitCode,
      stdout: decoder ? decoder.decode(stdoutRes.bytes) : "",
      stderr: decoder ? decoder.decode(stderrRes.bytes) : "",
      stdoutBytes: stdoutRes.bytes,
      stderrBytes: stderrRes.bytes,
      truncatedStdout: stdoutRes.truncated,
      truncatedStderr: stderrRes.truncated,
      timedOut,
      aborted,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    if (timer) clearTimeout(timer);
    if (opts.signal) {
      opts.signal.removeEventListener("abort", onAbort);
    }
  }
}
