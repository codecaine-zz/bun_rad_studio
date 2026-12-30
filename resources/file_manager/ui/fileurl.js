// Two small right-click actions that hand a file to other programs: open it in your code editor, and copy its
// file:// address. Both are worked out by the server (Bun.openInEditor and Bun.pathToFileURL).
import { ApiError, call } from "./api.js";
import { toast } from "./menus.js";
import { state } from "./state.js";

const CONTROL = /[\u0000-\u0008\u000a-\u001f\u007f]/;

/** "posix" (macOS, Linux), or "powershell" on Windows. */
const shellFor = (platform) => (platform === "win32" ? "powershell" : "posix");

function quoteArg(value, shell = "posix") {
  if (CONTROL.test(value))
    return {
      error:
        "This path has a line break or another hidden control character in it, so it won't be sent to the terminal.",
    };
  if (shell === "powershell")
    return {
      text: `'${value.replace(/['\u2018\u2019\u201a\u201b]/g, (m) => m + m)}'`,
    };
  if (shell === "cmd") {
    if (value.includes('"') || value.includes("%"))
      return {
        error:
          "This path has a \" or a % in it, which the Windows command prompt can't handle safely.",
      };
    return { text: `"${value.replace(/\\+$/, (m) => m + m)}"` };
  }
  return { text: `'${value.replace(/'/g, `'\\''`)}'` };
}

function windowsToWsl(path) {
  const drive = /^([A-Za-z]):(?:[\\/](.*))?$/.exec(path);
  if (drive) {
    const rest = (drive[2] ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
    return `/mnt/${drive[1].toLowerCase()}${rest ? `/${rest}` : ""}`;
  }
  const own = /^\\\\(?:wsl\$|wsl\.localhost)\\([^\\]+)(\\.*)?$/i.exec(path);
  if (own) return (own[2] ?? "\\").replace(/\\/g, "/").replace(/(.)\/+$/, "$1");
  return null;
}

function windowsToGitBash(path) {
  const drive = /^([A-Za-z]):(?:[\\/](.*))?$/.exec(path);
  if (drive) {
    const rest = (drive[2] ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
    return `/${drive[1].toLowerCase()}${rest ? `/${rest}` : ""}`;
  }
  return path.replace(/\\/g, "/");
}

function quotePathsForTerminal(paths, shell = "posix") {
  const parts = [];
  for (const path of paths) {
    let target = path;
    if (shell === "wsl") {
      const linux = windowsToWsl(path);
      if (linux === null) {
        const arg = quoteArg(path, "posix");
        if (arg.error) return arg;
        parts.push(`"$(wslpath -u -- ${arg.text})"`);
        continue;
      }
      target = linux;
    } else if (shell === "gitbash") {
      target = windowsToGitBash(path);
    }
    const arg = quoteArg(
      target,
      shell === "wsl" || shell === "gitbash" ? "posix" : shell,
    );
    if (arg.error) return arg;
    parts.push(arg.text);
  }
  return { text: parts.join(" ") };
}

/** Opens one file in the code editor chosen in Settings. */
export async function openInEditor(entry) {
  try {
    const r = await call("editor/open", { path: entry.path });
    toast(`Sent ${entry.name} to ${r.via}. It opens in a moment.`, {
      kind: "success",
    });
  } catch (err) {
    toast(
      err instanceof ApiError ? err.message : "Couldn't start the editor.",
      { kind: "error" },
    );
  }
}

/** Copies the file:// address of each item (one per line). */
export async function copyFileUrls(entries) {
  try {
    const { urls } = await call("fileurl/make", {
      paths: entries.map((e) => e.path),
    });
    const r = await call("copytext", { text: urls.join("\n") });
    toast(
      r.copied
        ? entries.length === 1
          ? "The file:// address was copied."
          : "The file:// addresses were copied."
        : "Couldn't copy to the clipboard.",
      { kind: r.copied ? "success" : "error" },
    );
  } catch (err) {
    toast(
      err instanceof ApiError
        ? err.message
        : "Couldn't make the file:// address.",
      { kind: "error" },
    );
  }
}

/** Copies the paths quoted for `shell` ("posix", "powershell", "cmd" or "wsl"; the usual shell of this computer when left out). */
export async function copyTerminalPaths(
  entries,
  shell = shellFor(state.platform),
) {
  const quoted = quotePathsForTerminal(
    entries.map((entry) => entry.path),
    shell,
  );
  if (quoted.error) return toast(quoted.error, { kind: "error" });
  try {
    const result = await call("copytext", { text: quoted.text });
    toast(
      result.copied
        ? "Shell-quoted paths copied. Paste them after a command in your terminal."
        : "Couldn't copy paths to the clipboard.",
      { kind: result.copied ? "success" : "error" },
    );
  } catch (err) {
    toast(
      err instanceof ApiError
        ? err.message
        : "Couldn't copy paths to the clipboard.",
      { kind: "error" },
    );
  }
}
