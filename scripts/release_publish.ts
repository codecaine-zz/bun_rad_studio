#!/usr/bin/env bun
/**
 * Publishes the files in release/ as a GitHub Release and points the download page at them.
 *
 *   bun run release:publish                 build nothing, just publish what is in release/ (asks nothing; run it on purpose)
 *   bun run release:publish -- --dry-run    show what would be uploaded and the notes, change nothing
 *   bun run release:publish -- --draft      create the release as a draft you can look at on GitHub first
 *
 * What goes up (each file is one download; GitHub accepts up to 2 GiB per file):
 *   - Codecaine-File-Manager-v<version>-<platform>.zip      the File Manager, one per OS and processor
 *   - bun-rad-studio-v<version>-<platform>.tar.gz / .zip    the full suite: every app and command-line tool
 *   - bun-rad-studio-v<version>-macos-<arch>-apps-NofM.zip  every app as a double-click Mac .app with its icon
 *   - bun-rad-studio-v<version>-free-music-*.zip             optional CC BY 4.0 music packs
 *   - SHA256SUMS.txt                                        checksums of all of the above
 * It also rewrites release/file-manager/index.html so its buttons download from the release.
 */
import {
  closeSync,
  copyFileSync,
  existsSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import {
  VERSION,
  ROOT,
  listSourceApps,
  log,
  run,
  sha256File,
} from "./release/common";
import { listMacApps } from "./release/build_mac_apps";
import { publishHomebrewTap, syncHomebrewFiles } from "./sync_homebrew";
import { publishNpmPackage } from "./npm_publish";

const RELEASE = join(ROOT, "release");
const FM = join(RELEASE, "file-manager");
const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const draft = args.includes("--draft");
const update = args.includes("--update");
const noNpm = args.includes("--no-npm");
const noBrewTap = args.includes("--no-brew-tap");
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(0)} MB`;

async function publishHomebrewTapIfNeeded(
  sumsMap: Map<string, string>,
  repo: string,
): Promise<void> {
  if (draft) {
    log("ℹ️", "Skipping Homebrew tap publish because --draft was passed.");
    return;
  }
  if (noBrewTap) {
    log(
      "ℹ️",
      "Skipping Homebrew tap publish because --no-brew-tap was passed.",
    );
    return;
  }
  try {
    const res = await publishHomebrewTap({
      version: VERSION,
      sumsMap,
      repo,
    });
    log(
      "🍺",
      res.pushed
        ? `Published Homebrew tap https://github.com/${res.tapRepo} (v${res.version})`
        : `Homebrew tap https://github.com/${res.tapRepo} already at v${res.version}`,
    );
  } catch (err: any) {
    log(
      "⚠️",
      `Homebrew tap publish failed (${err?.message ?? err}). Run "bun run brew:publish-tap" to retry.`,
    );
  }
}

async function publishNpmReleaseIfNeeded(): Promise<void> {
  if (draft) {
    log("ℹ️", "Skipping npm publish because --draft was passed.");
    return;
  }
  if (noNpm) {
    log("ℹ️", "Skipping npm publish because --no-npm was passed.");
    return;
  }
  const npmExit = await publishNpmPackage({ releaseMode: true });
  if (npmExit !== 0) {
    log(
      "⚠️",
      `npm publish exited with code ${npmExit}. Run "bun run npm:publish" to retry.`,
    );
  }
}

async function repoSlug(): Promise<string> {
  const url = (
    await run(["git", "remote", "get-url", "origin"], { cwd: ROOT })
  ).trim();
  const m = /github\.com[:/]([^/]+\/[^/.]+)(?:\.git)?$/.exec(url);
  if (!m) throw new Error(`Can't find the GitHub repository in "${url}".`);
  return m[1]!;
}

/** Every file of this version that is part of the release, with its folder. */
function collect(): Array<{ path: string; name: string; bytes: number }> {
  const out: Array<{ path: string; name: string; bytes: number }> = [];
  const take = (dir: string, re: RegExp) => {
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir).sort())
      if (re.test(f))
        out.push({
          path: join(dir, f),
          name: f,
          bytes: statSync(join(dir, f)).size,
        });
  };
  take(
    FM,
    new RegExp(
      `^Codecaine-File-Manager-v${VERSION.replace(/\./g, "\\.")}-.*\\.zip$`,
    ),
  );
  take(
    FM,
    new RegExp(
      `^codecaine-file-manager_${VERSION.replace(/\./g, "\\.")}_(?:amd64|arm64)\\.deb$`,
    ),
  );
  take(
    FM,
    new RegExp(
      `^codecaine-file-manager-${VERSION.replace(/\./g, "\\.")}-1\\.(?:x86_64|aarch64)\\.rpm$`,
    ),
  );
  take(
    RELEASE,
    new RegExp(
      `^bun-rad-studio-v${VERSION.replace(/\./g, "\\.")}-(?!free-music-).*\\.(tar\\.gz|zip)$`,
    ),
  );
  take(
    RELEASE,
    new RegExp(
      `^bun-rad-studio-v${VERSION.replace(/\./g, "\\.")}-free-music-(?:lyrics-videos|mp3)(?:-\\d+of\\d+)?\\.zip$`,
    ),
  );
  const macApps = new RegExp(
    `^bun-rad-studio-v${VERSION.replace(/\./g, "\\.")}-macos-(?:arm64|x64)-apps(-\\d+of\\d+)?\\.zip$`,
  );
  take(join(RELEASE, "mac-apps"), macApps);
  take(join(RELEASE, "mac-apps-x64"), macApps);
  const seen = new Set<string>();
  return out.filter((f) =>
    seen.has(f.name) ? false : (seen.add(f.name), true),
  );
}

const KIND = (n: string) =>
  n.startsWith("Codecaine-File-Manager") ||
  n.startsWith("codecaine-file-manager_") ||
  (n.startsWith("codecaine-file-manager-") && n.endsWith(".rpm"))
    ? "fm"
    : /-free-music-/.test(n)
      ? "music"
      : /-apps(-\d+of\d+)?\.zip$/.test(n)
        ? "apps"
        : "suite";
const platformOf = (n: string) => {
  const deb = /_(amd64|arm64)\.deb$/.exec(n);
  if (deb) return `linux-.deb (${deb[1]})`;
  const rpm = /\.(x86_64|aarch64)\.rpm$/.exec(n);
  if (rpm) return `linux-.rpm (${rpm[1]})`;
  return (
    /-(macos|windows|linux)-(arm64|x64)(-baseline|-musl)?/
      .exec(n)?.[0]
      .slice(1) ?? n
  );
};

/** The headline of each entry in the newest section of the changelog (the bold words that start the line), for the release notes. */
export function changelogHighlights(changelog: string, limit = 25): string[] {
  const section = changelog.split(/^## /m)[1] ?? "";
  const out: string[] = [];
  for (const line of section.split("\n")) {
    const m = /^- \*\*(.+?)\*\*/.exec(line);
    if (m) out.push(m[1]!.replace(/[.:]$/, ""));
    if (out.length >= limit) break;
  }
  return out;
}

export function notes(
  files: Array<{ name: string; bytes: number }>,
  repo: string,
  whatsNew: string[] = [],
): string {
  const url = (n: string) =>
    `https://github.com/${repo}/releases/download/v${VERSION}/${n}`;
  const row = (label: string, pred: (n: string) => boolean) => {
    const f = files.filter((x) => KIND(x.name) === "fm" && pred(x.name));
    return f.length
      ? `| ${label} | ${f.map((x) => `[${platformOf(x.name).split("-").slice(1).join(" ")} (${mb(x.bytes)})](${url(x.name)})`).join(" · ")} |`
      : null;
  };
  const L: string[] = [
    `# Bun RAD Studio v${VERSION}`,
    "",
    "**No programming needed.** Download, unzip, open. Bun is included; no source checkout or compilation needed. Native-window system requirements are listed below.",
    "",
  ];
  if (whatsNew.length)
    L.push(
      `## ✨ What's new in v${VERSION}`,
      "",
      ...whatsNew.map((w) => `- ${w}`),
      "",
      "The full list is in the [changelog](https://github.com/" +
        repo +
        "/blob/main/CHANGELOG.md).",
      "",
    );
  L.push(
    "## ⭐ Codecaine File Manager",
    "",
    "A fast, private file manager for developers: two folders side by side, a code editor, database studios (SQLite, MySQL, PostgreSQL, Redis), a cross-platform Process & Task Manager, a System Information dashboard, an encrypted password vault, a live web server, **a download manager that splits files over several connections and resumes them**, an API client, a project bundler, an `.env` editor, and more.",
    "",
  );
  L.push("| Your computer | Download |", "|---|---|");
  for (const r of [
    row("🍎 **Mac**", (n) => n.includes("-macos-")),
    row("🪟 **Windows**", (n) => n.includes("-windows-")),
    row(
      "🐧 **Linux**",
      (n) => n.includes("-linux-") || n.endsWith(".deb") || n.endsWith(".rpm"),
    ),
  ])
    if (r) L.push(r);
  const hasFileManagerMac = files.some(
    (f) => KIND(f.name) === "fm" && f.name.includes("-macos-"),
  );
  const macInstructions = hasFileManagerMac
    ? '- **Mac:** `arm64` = Apple silicon (M1 and newer); `x64` = Intel. Unzip and drag the app to Applications. It is ad-hoc signed, not Developer ID signed or notarized; right-click Open may not work. Only after trusting the source and verifying the checksum, run `xattr -dr com.apple.quarantine "/Applications/Codecaine File Manager.app"` in Terminal, then open the app. Do not disable Gatekeeper globally.'
    : "- **Mac:** Standalone `.app` downloads are being built on macOS. For now, download a macOS full-suite archive below and start `bin/file-manager-studio` (see the included `README.txt` for first-launch guidance).";
  L.push(
    "",
    macInstructions,
    "- **Windows:** `x64` for most PCs; `arm64` for Windows 11 on ARM (baseline x64 emulation, no AVX2 required); `baseline` for processors from before 2013. Unzip the whole folder, double-click **install.cmd**, then **Codecaine File Manager.exe**. Setup checks WebView2 and the [Visual C++ 2015-2022 x64 Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe), including on ARM, and offers to install missing prerequisites from Microsoft. No Bun or compiler is needed. If it fails, open **troubleshoot.cmd**.",
    "- **Linux:** Double-click the `.deb` (`amd64` or `arm64`) on Ubuntu/Debian/Mint or the `.rpm` (`x86_64` or `aarch64`) on Fedora/RHEL/openSUSE in GNOME Software, Ubuntu App Center, KDE Discover, or GDebi for a 1-click GUI install (or run `sudo apt install ./codecaine-file-manager_*.deb` / `sudo dnf install ./codecaine-file-manager-*.rpm`; automatically installs GTK 4, WebKitGTK 6.0, desktop icon, and AppStream metadata). For the portable `.zip` (`x64` or `arm64`), run `sh install.sh` for a menu entry and executable permissions (needs GTK 4 and WebKitGTK 6.0: `sudo apt install libgtk-4-1 libwebkitgtk-6.0-4` on Ubuntu 24.04+/Debian; `sudo dnf install gtk4 webkitgtk6.0` on Fedora). Run `sh troubleshoot.sh` to see startup errors. On Ubuntu 24.04+, AppArmor is opt-in: if startup fails with a bwrap / dbus-proxy permission error, run `sh /opt/codecaine-file-manager/install.sh --apparmor` (or `sh install.sh --apparmor` in the portable `.zip`, sudo required). This grants bubblewrap sandbox namespaces only without disabling AppArmor or WebKit's sandbox. Rerun after moving a portable folder; remove with `sh install.sh --uninstall --apparmor`.",
    "- **File Manager startup:** opens in its native desktop window by default on macOS, Windows, and Linux (pass `--browser` or `-b` only if you want to open in your web browser instead). Standalone Windows/Linux downloads record startup errors in `~/.bun_rad_studio/file-manager-startup.log` (Windows: `%USERPROFILE%\\.bun_rad_studio\\file-manager-startup.log`).",
    "",
  );
  const sourceApps = listSourceApps();
  const guiAppCount = sourceApps.filter((a) => a.kind === "gui").length;
  const cliAppCount = sourceApps.filter((a) => a.kind === "cli").length;
  const macAppCount = listMacApps().length;
  const apps = files.filter((f) => KIND(f.name) === "apps");
  const suite = files.filter((f) => KIND(f.name) === "suite");
  if (apps.length) {
    L.push(
      "## 🍎 Every app as a Mac `.app` (with its own icon)",
      "",
      `${macAppCount} desktop apps (games, studios, tools), each a double-click \`.app\`. Download **all the parts for your Mac** and unzip them into one folder.`,
      "",
    );
    for (const arch of ["arm64", "x64"]) {
      const parts = apps.filter((f) => f.name.includes(`-macos-${arch}-apps`));
      if (parts.length)
        L.push(
          `- **${arch === "arm64" ? "Apple silicon (M1 and newer)" : "Intel"}:** ${parts.map((p) => `[${p.name.replace(/^.*-apps-?/, "").replace(/\.zip$/, "") || "all"} (${mb(p.bytes)})](${url(p.name)})`).join(" · ")}`,
        );
    }
    L.push("");
  }
  if (suite.length) {
    L.push(
      "## 📦 The whole suite: every desktop app and command-line tool",
      "",
      `One download per platform with all ${guiAppCount} desktop apps and ${cliAppCount} command-line tools, each started from its \`bin/\` folder (see \`README.txt\` inside).`,
      "",
      "| Platform | Download |",
      "|---|---|",
    );
    for (const f of suite)
      L.push(
        `| ${platformOf(f.name)} | [${f.name}](${url(f.name)}) (${mb(f.bytes)}) |`,
      );
    L.push(
      "",
      "For **every desktop app in a Linux suite download** (ARM64, x64 and x64-baseline), the Ubuntu 24.04+ bwrap / dbus-proxy fix is `sh install.sh --apparmor` from that suite's folder. Its executable-specific AppArmor profile covers the shared `runtime/bun`, including child studios. Rerun after moving the folder; remove with `sh install.sh --uninstall --apparmor`.",
      "",
      "Windows: run `install.cmd` to add apps to the Start menu with their Mac artwork and no console window. Linux: `sh install.sh` adds matching names and icons to your applications menu. Keep the extracted folder in place. Windows ARM includes native CLI tools and baseline x64-emulated desktop apps. Alpine/musl downloads hold command-line tools only.",
      "",
    );
  }
  const music = files.filter((f) => KIND(f.name) === "music");
  if (music.length) {
    L.push(
      "## 🎵 Free music — CC BY 4.0",
      "",
      "These separate music archives contain Codecaine's original local lyric videos (`music lyrics`) and MP3 songs (`youtube_ready_mp3`) extracted from those videos, with song-title filenames. No YouTube downloads are used. Each archive includes attribution and license details. The music is licensed under [Creative Commons Attribution 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/); it is not covered by the project's MIT license.",
      "",
      "**Free to use with credit:** You are free to use, share, and adapt these songs and lyric videos in your own videos, streams, games, and projects (including commercially) — just give credit to **Codecaine** (`Music by Codecaine — https://github.com/codecaine-zz/bun_rad_studio`).",
      "",
      "| Format | Download |",
      "|---|---|",
    );
    for (const [kind, label] of [
      ["lyrics-videos", "Original lyric videos (MP4/MOV)"],
      ["mp3", "MP3 songs (128 kbps)"],
    ] as const) {
      const packs = music.filter((f) => f.name.includes(`-free-music-${kind}`));
      if (packs.length)
        L.push(
          `| ${label} | ${packs.map((f) => `[${f.name}](${url(f.name)}) (${mb(f.bytes)})`).join(" · ")} |`,
        );
    }
    L.push("");
  }
  L.push(
    "## ✅ Check your download",
    "",
    "`SHA256SUMS.txt` lists a checksum for every file: `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`.",
    "",
    "## ℹ️ Good to know",
    "",
    "- The apps are **not signed with an Apple or Microsoft developer certificate**. Follow the macOS quarantine instructions above; Windows may show *More info → Run anyway*. They run entirely on your computer: no account, nothing is sent anywhere.",
    "- Downloads are cross-compiled. Linux ARM64 File Manager startup and its executable-specific AppArmor fix were confirmed working on Ubuntu 24.04 ARM64. Installer/launcher coverage is tested for every Linux suite desktop app across ARM64, x64 and x64-baseline, but not every app's UI has been manually tested. If something doesn't start, please open an issue and include the download name, system and startup log.",
    `- **Package managers:** \`bun add -g bun-rad-studio\` or \`npm install -g bun-rad-studio\` (macOS, Linux & Windows), or via Homebrew on macOS/Linux: \`curl -fsSL https://raw.githubusercontent.com/${repo}/main/install_homebrew_suite.sh | bash\`.`,
    `- Prefer the source? \`git clone https://github.com/${repo}\` then \`bun install\` and \`bun run app:files\`.`,
    "",
  );
  return L.join("\n");
}

export async function resolveGitHubToken(options?: {
  allowMissing?: boolean;
  timeoutMs?: number;
}): Promise<string> {
  const envTok = (
    process.env.GH_TOKEN ||
    process.env.GITHUB_TOKEN ||
    ""
  ).trim();
  if (envTok) return envTok;

  const timeoutMs = options?.timeoutMs ?? 5000;
  let tok = "";
  try {
    const proc = Bun.spawn(["git", "credential", "fill"], {
      cwd: ROOT,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdin: new Blob(["protocol=https\nhost=github.com\n\n"]),
      stdout: "pipe",
      stderr: "ignore",
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        proc.kill();
      } catch {}
    }, timeoutMs);
    let out = "";
    try {
      const [stdoutText] = await Promise.all([
        new Response(proc.stdout).text(),
        proc.exited,
      ]);
      if (!timedOut) out = stdoutText;
    } finally {
      clearTimeout(timer);
    }
    tok =
      out
        .split(/\r?\n/)
        .find((l) => l.startsWith("password="))
        ?.slice("password=".length)
        .trim() ?? "";
  } catch {}

  if (!tok && !options?.allowMissing) {
    throw new Error(
      "Neither `gh` CLI nor a GitHub token (`GH_TOKEN`, `GITHUB_TOKEN`, or `git credential fill`) was found.",
    );
  }
  return tok;
}

export function verifyLocalAssetReadable(filePath: string): number {
  if (!existsSync(filePath)) {
    throw new Error(`Release asset missing on disk: ${filePath}`);
  }
  const st = statSync(filePath);
  if (!st.isFile() || st.size <= 0) {
    throw new Error(
      `Release asset must be a non-empty regular file: ${filePath}`,
    );
  }
  const fd = openSync(filePath, "r");
  closeSync(fd);
  return st.size;
}

async function main() {
  const repo = await repoSlug();
  const files = collect();
  if (!files.some((f) => KIND(f.name) === "fm"))
    throw new Error(
      "No File Manager zips found. Run: bun run release:file-manager",
    );
  for (const f of files) verifyLocalAssetReadable(f.path);
  const tag = `v${VERSION}`;
  log(
    "📦",
    `${files.length} files for ${repo} ${tag}, ${mb(files.reduce((n, f) => n + f.bytes, 0))} in total`,
  );
  for (const f of files)
    console.log(`   ${mb(f.bytes).padStart(7)}  ${f.name}`);

  // One checksum file for everything, and a download page whose buttons come from the release.
  const sums: string[] = [];
  const hashByName = new Map<string, string>();
  for (const f of files) {
    const h = await sha256File(f.path);
    hashByName.set(f.name, h);
  }

  const allMeta: Array<{ name: string; bytes: number }> = files.map((f) => ({
    name: f.name,
    bytes: f.bytes,
  }));
  if (update) {
    const lookupToken = await resolveGitHubToken({ allowMissing: true });
    try {
      const lookupHeaders: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      if (lookupToken) {
        lookupHeaders.Authorization = `Bearer ${lookupToken}`;
      }
      const res = await fetch(
        `https://api.github.com/repos/${repo}/releases/tags/${tag}`,
        { headers: lookupHeaders },
      );
      if (res.ok) {
        const rel = (await res.json()) as {
          assets?: Array<{ name: string; size: number; digest?: string }>;
        };
        const vEsc = VERSION.replace(/\./g, "\\.");
        const validRemoteRe = new RegExp(
          `^(?:Codecaine-File-Manager-v${vEsc}-.*\\.zip|codecaine-file-manager_${vEsc}_(?:amd64|arm64)\\.deb|codecaine-file-manager-${vEsc}-1\\.(?:x86_64|aarch64)\\.rpm|bun-rad-studio-v${vEsc}-.*\\.(?:tar\\.gz|zip))$`,
        );
        for (const a of rel.assets ?? []) {
          if (
            a.name &&
            validRemoteRe.test(a.name) &&
            !hashByName.has(a.name) &&
            a.digest
          ) {
            hashByName.set(a.name, a.digest.replace(/^sha256:/, ""));
            allMeta.push({ name: a.name, bytes: a.size });
          }
        }
      }
    } catch {}
  }
  const sortBucket = (n: string) =>
    n.startsWith("Codecaine-File-Manager-")
      ? 0
      : n.startsWith("codecaine-file-manager_") ||
          (n.startsWith("codecaine-file-manager-") && n.endsWith(".rpm"))
        ? 1
        : /-free-music-/.test(n)
          ? 3
          : 2;
  allMeta.sort(
    (a, b) =>
      sortBucket(a.name) - sortBucket(b.name) || a.name.localeCompare(b.name),
  );
  for (const m of allMeta) {
    const h = hashByName.get(m.name);
    if (h) sums.push(`${h}  ${m.name}`);
  }

  const body = notes(
    allMeta,
    repo,
    changelogHighlights(
      existsSync(join(ROOT, "CHANGELOG.md"))
        ? readFileSync(join(ROOT, "CHANGELOG.md"), "utf8")
        : "",
    ),
  );

  if (dry) {
    log("🧪", "Dry run: nothing was uploaded or written.");
    console.log("\n" + body);
    return;
  }

  const sumsPath = join(RELEASE, "SHA256SUMS.txt");
  writeFileSync(sumsPath, sums.join("\n") + "\n");
  syncHomebrewFiles({ version: VERSION, sumsMap: hashByName, repo });
  log(
    "🍺",
    `Synced Homebrew Formula/ & Casks/ to v${VERSION} (commit & push Formula/ Casks/ to main so brew users receive v${VERSION}).`,
  );
  const notesPath = join(RELEASE, "RELEASE_NOTES.md");
  writeFileSync(notesPath, body);
  await run(
    [
      "bun",
      "run",
      "scripts/release/build_file_manager.ts",
      "--page-only",
      "--base-url",
      `https://github.com/${repo}/releases/download/${tag}/`,
    ],
    { cwd: ROOT },
  );
  copyFileSync(sumsPath, join(FM, "SHA256SUMS.txt"));

  const hasGh =
    Boolean(Bun.which("gh")) &&
    Bun.spawnSync(["gh", "auth", "status"], {
      cwd: ROOT,
      stdout: "ignore",
      stderr: "ignore",
    }).exitCode === 0;

  if (!hasGh) {
    const token = await resolveGitHubToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    const tagRes = await fetch(
      `https://api.github.com/repos/${repo}/releases/tags/${tag}`,
      { headers },
    );
    const existsApi = tagRes.status === 200;
    if (existsApi && !update) {
      throw new Error(
        `The release ${tag} already exists on GitHub. Pass --update, or raise the version in package.json.`,
      );
    }
    let releaseObj: {
      id: number;
      upload_url: string;
      assets?: Array<{ id: number; name: string; digest?: string }>;
    };
    if (existsApi && update) {
      releaseObj = (await tagRes.json()) as typeof releaseObj;
      const editRes = await fetch(
        `https://api.github.com/repos/${repo}/releases/${releaseObj.id}`,
        {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: `Bun RAD Studio ${tag}`,
            body,
          }),
        },
      );
      if (!editRes.ok)
        throw new Error(
          `GitHub API release edit failed (${editRes.status}): ${await editRes.text()}`,
        );
    } else {
      log(
        "🚀",
        `Creating release ${tag}${draft ? " (draft)" : ""} via GitHub REST API…`,
      );
      const createRes = await fetch(
        `https://api.github.com/repos/${repo}/releases`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            tag_name: tag,
            target_commitish: "main",
            name: `Bun RAD Studio ${tag}`,
            body,
            draft,
          }),
        },
      );
      if (!createRes.ok)
        throw new Error(
          `GitHub API release create failed (${createRes.status}): ${await createRes.text()}`,
        );
      releaseObj = (await createRes.json()) as typeof releaseObj;
    }

    const remoteAssets = new Map<string, { id: number; digest?: string }>();
    for (const a of releaseObj.assets ?? []) {
      if (a.name)
        remoteAssets.set(a.name, {
          id: a.id,
          digest: a.digest?.replace(/^sha256:/, ""),
        });
    }
    const toUpload = files.filter(
      (f) => remoteAssets.get(f.name)?.digest !== hashByName.get(f.name),
    );
    log(
      "🔄",
      `Uploading to ${tag} (${toUpload.length} changed/new archive(s) + SHA256SUMS.txt, ${files.length - toUpload.length} unchanged skipped)…`,
    );
    const uploadQueue = [
      ...toUpload.map((f) => ({ path: f.path, name: f.name, bytes: f.bytes })),
      {
        path: sumsPath,
        name: "SHA256SUMS.txt",
        bytes: statSync(sumsPath).size,
      },
    ];
    for (let i = 0; i < uploadQueue.length; i++) {
      const item = uploadQueue[i]!;
      log(
        "⬆️",
        `[${i + 1}/${uploadQueue.length}] Uploading ${item.name} (${mb(item.bytes)})…`,
      );
      let ok = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const verifiedBytes = verifyLocalAssetReadable(item.path);
          const existing = remoteAssets.get(item.name);
          const uploadName = existing
            ? `${item.name}.uploading-${Date.now()}`
            : item.name;
          const upRes = await fetch(
            `https://uploads.github.com/repos/${repo}/releases/${releaseObj.id}/assets?name=${encodeURIComponent(uploadName)}`,
            {
              method: "POST",
              headers: {
                ...headers,
                "Content-Type": "application/octet-stream",
                "Content-Length": String(verifiedBytes),
              },
              body: Bun.file(item.path),
            },
          );
          if (upRes.ok) {
            const uploaded = (await upRes.json()) as {
              id: number;
              digest?: string;
            };
            if (existing) {
              await fetch(
                `https://api.github.com/repos/${repo}/releases/assets/${existing.id}`,
                { method: "DELETE", headers },
              );
              const renameRes = await fetch(
                `https://api.github.com/repos/${repo}/releases/assets/${uploaded.id}`,
                {
                  method: "PATCH",
                  headers: { ...headers, "Content-Type": "application/json" },
                  body: JSON.stringify({ name: item.name }),
                },
              );
              if (!renameRes.ok) {
                throw new Error(
                  `Uploaded staging asset ${uploadName} (${uploaded.id}) but failed to rename to ${item.name} (HTTP ${renameRes.status}).`,
                );
              }
            }
            remoteAssets.set(item.name, {
              id: uploaded.id,
              digest: uploaded.digest?.replace(/^sha256:/, ""),
            });
            ok = true;
            break;
          }
          const errText = await upRes.text();
          if (attempt < 3) {
            log(
              "⚠️",
              `Upload of ${item.name} failed (attempt ${attempt}/3, HTTP ${upRes.status}: ${errText.slice(0, 120)}); retrying in ${attempt * 2}s…`,
            );
            await new Promise((r) => setTimeout(r, attempt * 2000));
          }
        } catch (err: any) {
          if (attempt < 3) {
            log(
              "⚠️",
              `Upload of ${item.name} error (attempt ${attempt}/3: ${err?.message ?? err}); retrying in ${attempt * 2}s…`,
            );
            await new Promise((r) => setTimeout(r, attempt * 2000));
          }
        }
      }
      if (!ok) throw new Error(`GitHub asset upload failed for ${item.name}.`);
    }
    log("🎉", `Updated: https://github.com/${repo}/releases/tag/${tag}`);
    await publishHomebrewTapIfNeeded(hashByName, repo);
    await publishNpmReleaseIfNeeded();
    return;
  }

  const exists = await run(["gh", "release", "view", tag, "--repo", repo], {
    cwd: ROOT,
  }).then(
    () => true,
    () => false,
  );
  if (exists && !update)
    throw new Error(
      `The release ${tag} already exists on GitHub. Delete it first (gh release delete ${tag}), pass --update, or raise the version in package.json.`,
    );
  if (exists && update) {
    const remoteDigests = new Map<string, string>();
    try {
      const rawJson = await run(
        ["gh", "release", "view", tag, "--repo", repo, "--json", "assets"],
        { cwd: ROOT },
      );
      const parsed = JSON.parse(rawJson) as {
        assets?: Array<{ name: string; digest?: string }>;
      };
      for (const a of parsed.assets ?? []) {
        if (a.name && a.digest)
          remoteDigests.set(a.name, a.digest.replace(/^sha256:/, ""));
      }
    } catch {}
    const toUpload = files.filter(
      (f) => remoteDigests.get(f.name) !== hashByName.get(f.name),
    );
    log(
      "🔄",
      `Updating existing release ${tag} (${toUpload.length} changed/new archive(s) + SHA256SUMS.txt, ${files.length - toUpload.length} unchanged skipped)…`,
    );
    const editProc = Bun.spawn(
      [
        "gh",
        "release",
        "edit",
        tag,
        "--repo",
        repo,
        "--title",
        `Bun RAD Studio ${tag}`,
        "--notes-file",
        notesPath,
      ],
      { cwd: ROOT, stdout: "inherit", stderr: "inherit" },
    );
    if ((await editProc.exited) !== 0)
      throw new Error("gh release edit failed.");
    const uploadQueue = [
      ...toUpload.map((f) => ({ path: f.path, name: f.name, bytes: f.bytes })),
      {
        path: sumsPath,
        name: "SHA256SUMS.txt",
        bytes: statSync(sumsPath).size,
      },
    ];
    for (let i = 0; i < uploadQueue.length; i++) {
      const item = uploadQueue[i]!;
      log(
        "⬆️",
        `[${i + 1}/${uploadQueue.length}] Uploading ${item.name} (${mb(item.bytes)})…`,
      );
      let ok = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const upProc = Bun.spawn(
          [
            "gh",
            "release",
            "upload",
            tag,
            "--repo",
            repo,
            "--clobber",
            item.path,
          ],
          { cwd: ROOT, stdout: "inherit", stderr: "inherit" },
        );
        const upCode = await upProc.exited;
        if (upCode === 0) {
          ok = true;
          break;
        }
        if (attempt < 3) {
          log(
            "⚠️",
            `Upload of ${item.name} failed (attempt ${attempt}/3, exit ${upCode}); retrying in ${attempt * 2}s…`,
          );
          await new Promise((r) => setTimeout(r, attempt * 2000));
        }
      }
      if (!ok) throw new Error(`gh release upload failed for ${item.name}.`);
    }
    log("🎉", `Updated: https://github.com/${repo}/releases/tag/${tag}`);
    await publishHomebrewTapIfNeeded(hashByName, repo);
    await publishNpmReleaseIfNeeded();
    return;
  }
  log(
    "🚀",
    `Creating release ${tag}${draft ? " (draft)" : ""} and uploading ${files.length + 1} files. This can take a while…`,
  );
  const cmd = [
    "gh",
    "release",
    "create",
    tag,
    "--repo",
    repo,
    "--title",
    `Bun RAD Studio ${tag}`,
    "--notes-file",
    notesPath,
    "--target",
    "main",
    ...(draft ? ["--draft"] : []),
    ...files.map((f) => f.path),
    sumsPath,
  ];
  const proc = Bun.spawn(cmd, {
    cwd: ROOT,
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await proc.exited;
  if (code !== 0) throw new Error(`gh release create failed (${code}).`);
  log("🎉", `Published: https://github.com/${repo}/releases/tag/${tag}`);
  await publishHomebrewTapIfNeeded(hashByName, repo);
  await publishNpmReleaseIfNeeded();
}

if (import.meta.main)
  main().catch((e) => {
    console.error(`❌  ${e?.message ?? e}`);
    process.exit(1);
  });
