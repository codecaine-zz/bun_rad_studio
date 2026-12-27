#!/usr/bin/env bun
/**
 * ⚡ Synchronizes Homebrew Formula & Cask definitions (`Formula/*.rb`, `Casks/*.rb`)
 * with `package.json` version and `release/SHA256SUMS.txt` digests.
 *
 * Usage:
 *   bun run scripts/sync_homebrew.ts                  # Update Formula/ and Casks/ in place
 *   bun run scripts/sync_homebrew.ts --check          # Verify Formula/ and Casks/ match version & checksums
 *   bun run scripts/sync_homebrew.ts --export-tap     # Also emit a standalone 10 KB tap in dist/homebrew-tap/
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";

const ROOT = resolve(import.meta.dir, "..");

export interface HomebrewChecksums {
  suiteMacosArm64: string;
  suiteMacosX64: string;
  suiteLinuxArm64: string;
  suiteLinuxX64: string;
  caskMacosArm64: string;
  caskMacosX64: string;
}

const PLACEHOLDER_SHA = "0".repeat(64);

export function parseSumsMap(sumsText: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of sumsText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(line);
    if (m) {
      map.set(m[2]!.trim(), m[1]!.toLowerCase());
    }
  }
  return map;
}

export function extractExistingFormulaSums(
  formulaPath: string,
  caskPath: string,
): Partial<HomebrewChecksums> {
  const out: Partial<HomebrewChecksums> = {};
  if (existsSync(formulaPath)) {
    const f = readFileSync(formulaPath, "utf8");
    const mArm = /macos-arm64\.tar\.gz"\s+sha256\s+"([a-f0-9]{64})"/m.exec(
      f,
    )?.[1];
    const mX64 = /macos-x64\.tar\.gz"\s+sha256\s+"([a-f0-9]{64})"/m.exec(
      f,
    )?.[1];
    const lArm = /linux-arm64\.tar\.gz"\s+sha256\s+"([a-f0-9]{64})"/m.exec(
      f,
    )?.[1];
    const lX64 = /linux-x64\.tar\.gz"\s+sha256\s+"([a-f0-9]{64})"/m.exec(
      f,
    )?.[1];
    if (mArm) out.suiteMacosArm64 = mArm;
    if (mX64) out.suiteMacosX64 = mX64;
    if (lArm) out.suiteLinuxArm64 = lArm;
    if (lX64) out.suiteLinuxX64 = lX64;
  }
  if (existsSync(caskPath)) {
    const c = readFileSync(caskPath, "utf8");
    const cArm = /arm:\s+"([a-f0-9]{64})"/m.exec(c)?.[1];
    const cX64 = /intel:\s+"([a-f0-9]{64})"/m.exec(c)?.[1];
    if (cArm) out.caskMacosArm64 = cArm;
    if (cX64) out.caskMacosX64 = cX64;
  }
  return out;
}

export function resolveChecksumsForVersion(
  version: string,
  sumsMap: Map<string, string>,
  fallback: Partial<HomebrewChecksums> = {},
): HomebrewChecksums {
  const get = (assetName: string, fb?: string) =>
    sumsMap.get(assetName) || fb || PLACEHOLDER_SHA;

  return {
    suiteMacosArm64: get(
      `bun-rad-studio-v${version}-macos-arm64.tar.gz`,
      fallback.suiteMacosArm64,
    ),
    suiteMacosX64: get(
      `bun-rad-studio-v${version}-macos-x64.tar.gz`,
      fallback.suiteMacosX64,
    ),
    suiteLinuxArm64: get(
      `bun-rad-studio-v${version}-linux-arm64.tar.gz`,
      fallback.suiteLinuxArm64,
    ),
    suiteLinuxX64: get(
      `bun-rad-studio-v${version}-linux-x64.tar.gz`,
      fallback.suiteLinuxX64,
    ),
    caskMacosArm64: get(
      `Codecaine-File-Manager-v${version}-macos-arm64.zip`,
      fallback.caskMacosArm64,
    ),
    caskMacosX64: get(
      `Codecaine-File-Manager-v${version}-macos-x64.zip`,
      fallback.caskMacosX64,
    ),
  };
}

function renderFormulaSpecHeader(
  version: string,
  sums: HomebrewChecksums,
  repo: string,
): string {
  return `  homepage "https://github.com/${repo}"
  version "${version}"
  license "MIT"

  head do
    url "https://github.com/${repo}.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/${repo}/releases/download/v${version}/bun-rad-studio-v${version}-macos-arm64.tar.gz"
      sha256 "${sums.suiteMacosArm64}"
    else
      url "https://github.com/${repo}/releases/download/v${version}/bun-rad-studio-v${version}-macos-x64.tar.gz"
      sha256 "${sums.suiteMacosX64}"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/${repo}/releases/download/v${version}/bun-rad-studio-v${version}-linux-arm64.tar.gz"
      sha256 "${sums.suiteLinuxArm64}"
    else
      url "https://github.com/${repo}/releases/download/v${version}/bun-rad-studio-v${version}-linux-x64.tar.gz"
      sha256 "${sums.suiteLinuxX64}"
    end
  end`;
}

export function renderSuiteFormula(
  version: string,
  sums: HomebrewChecksums,
  repo = "codecaine-zz/bun_rad_studio",
): string {
  return (
    `# typed: false
# frozen_string_literal: true

# Release version "${version}"
class CodecaineUtilitySuite < Formula
  desc "RAD desktop studio applications and CLI utility suite"
${renderFormulaSpecHeader(version, sums, repo)}

  conflicts_with "codecaine", because: "both install the codecaine suite commands"

  def install
    libexec.install Dir["*"]

    if (libexec/"runtime/bun").exist?
      # Pre-built release archive: bundled Bun runtime + pre-compiled JS bundles (zero build step needed)
      chmod 0755, libexec/"runtime/bun"
      bin_dir = libexec/"bin"
      Dir["#{bin_dir}/*"].each { |f| chmod 0755, f if File.file?(f) }

      # Ensure friendly codecaine-* prefixed entrypoints exist without clashing with system tools (e.g. redis-cli)
      alias_map = {
        "codecaine"              => "codecaine-suite-cli",
        "codecaine-suite"        => "codecaine-suite-cli",
        "codecaine-launcher"     => "launcher-studio",
        "codecaine-launcher-cli" => "launcher-cli",
        "codecaine-file-manager" => "file-manager-studio",
        "dr-codecaine"           => "dr-codecaine-studio",
        "codecaine-arcade"       => "dr-codecaine-studio",
        "codecaine-bros"         => "codecaine-bros-studio",
      }
      alias_map.each do |alias_name, target_name|
        target_path = bin_dir/target_name
        link_path = bin_dir/alias_name
        ln_sf target_name, link_path if target_path.exist? && !link_path.exist?
      end

      Dir["#{bin_dir}/*"].each do |entry|
        next if !File.file?(entry) || File.symlink?(entry)

        base = File.basename(entry)
        next if base.start_with?("codecaine")

        if base.end_with?("-cli")
          stem = base.sub(/-cli$/, "")
          [
            "codecaine-#{stem}",
            "codecaine-#{stem}-cli",
          ].each do |prefixed|
            dest = bin_dir/prefixed
            ln_sf base, dest unless dest.exist?
          end
        elsif base.end_with?("-studio")
          stem = base.sub(/-studio$/, "")
          [
            "codecaine-#{base}",
            "codecaine-#{stem}",
          ].each do |prefixed|
            dest = bin_dir/prefixed
            ln_sf base, dest unless dest.exist?
          end
        else
          dest = bin_dir/"codecaine-#{base}"
          ln_sf base, dest unless dest.exist?
        end
      end
    else
      # Source (--HEAD) build using Homebrew's bun
      cd libexec do
        system("bun", "install", "--frozen-lockfile") || system("bun", "install")
        system "bun", "run", "scripts/generate_brew_suite.ts"
      end
    end

    # Keep wrappers inside libexec/bin (where relative ../ resolution finds libexec)
    # and expose only collision-free codecaine* / dr-codecaine exec scripts in Homebrew's bin directory.
    exposed = Dir["#{libexec}/bin/codecaine*", "#{libexec}/bin/dr-codecaine"].uniq.select do |f|
      File.executable?(f) && !File.directory?(f)
    end
    bin.write_exec_script exposed
  end

  def caveats
    <<~EOS
      ⚡ Codecaine Utility Suite v#{version} has been installed!

      Quick Start:
        codecaine                  # Open Unified Launcher Studio Pro GUI
        codecaine-file-manager     # Open Codecaine File Manager desktop app
        codecaine list             # Browse all 200+ GUI studios and CLI utilities
        codecaine search <term>    # Search tools by name or description
        codecaine run <name>       # Run any studio or CLI utility with arguments
        codecaine doctor           # Run health & environment diagnostics

      macOS Native .app Tip:
        To also install "Codecaine File Manager.app" into /Applications:
          brew install --cask codecaine-zz/tap/codecaine-file-manager

      Linux Desktop Note:
        GUI studio windows require GTK4 and WebKitGTK 6.0 (` +
    "`libwebkitgtk-6.0-4`" +
    ` on Ubuntu/Debian
        or ` +
    "`webkitgtk6.0`" +
    ` on Fedora). CLI utilities work headless with zero GUI libraries.
    EOS
  end

  test do
    assert_match "Codecaine Utility Suite", shell_output("#{bin}/codecaine --version")
    assert_match "Codecaine Utility Suite", shell_output("#{bin}/codecaine-suite --version")
    assert_match "SQLite", shell_output("#{bin}/codecaine-database --help")
    assert_match "Telemetry", shell_output("#{bin}/codecaine-system --help")
    assert_match "USAGE:", shell_output("#{bin}/codecaine-launcher-cli --help")
  end
end
`
  );
}

export function renderAliasFormula(
  version: string,
  sums: HomebrewChecksums,
  repo = "codecaine-zz/bun_rad_studio",
): string {
  return `# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
${renderFormulaSpecHeader(version, sums, repo)}

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
`;
}

export function renderFileManagerCask(
  version: string,
  sums: HomebrewChecksums,
  repo = "codecaine-zz/bun_rad_studio",
): string {
  return `cask "codecaine-file-manager" do
  arch arm: "arm64", intel: "x64"

  version "${version}"
  sha256 arm:   "${sums.caskMacosArm64}",
         intel: "${sums.caskMacosX64}"

  url "https://github.com/${repo}/releases/download/v#{version}/Codecaine-File-Manager-v#{version}-macos-#{arch}.zip"
  name "Codecaine File Manager"
  desc "Dual-pane developer file manager with database studios, IDE, and vault"
  homepage "https://github.com/${repo}"

  depends_on macos: :monterey

  app "Codecaine File Manager.app"

  if respond_to?(:postflight_steps)
    postflight_steps do
      run "/usr/bin/xattr",
          args:           ["-dr", "com.apple.quarantine", "{{appdir}}/Codecaine File Manager.app"],
          writable_paths: ["Codecaine File Manager.app"],
          writable_base:  :appdir,
          must_succeed:   false
    end
  else
    postflight do
      system_command "/usr/bin/xattr",
                     args: ["-dr", "com.apple.quarantine", "#{appdir}/Codecaine File Manager.app"],
                     sudo: false
    end
  end

  zap trash: [
    "~/.bun_rad_studio",
  ]
end
`;
}

export function syncHomebrewFiles(options?: {
  rootDir?: string;
  version?: string;
  sumsMap?: Map<string, string>;
  repo?: string;
  checkOnly?: boolean;
  exportTapDir?: string;
}): { changed: string[]; sums: HomebrewChecksums } {
  const rootDir = options?.rootDir ?? ROOT;
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"));
  const version = options?.version ?? pkg.version;
  const repo = options?.repo ?? "codecaine-zz/bun_rad_studio";

  const formulaDir = join(rootDir, "Formula");
  const casksDir = join(rootDir, "Casks");
  const suiteFormulaPath = join(formulaDir, "codecaine-utility-suite.rb");
  const aliasFormulaPath = join(formulaDir, "codecaine.rb");
  const fmCaskPath = join(casksDir, "codecaine-file-manager.rb");

  const sumsFile = join(rootDir, "release", "SHA256SUMS.txt");
  const sumsMap =
    options?.sumsMap ??
    (existsSync(sumsFile)
      ? parseSumsMap(readFileSync(sumsFile, "utf8"))
      : new Map<string, string>());

  const existingSums = extractExistingFormulaSums(suiteFormulaPath, fmCaskPath);
  const sums = resolveChecksumsForVersion(version, sumsMap, existingSums);

  const expectedFiles: Array<{ path: string; content: string }> = [
    {
      path: suiteFormulaPath,
      content: renderSuiteFormula(version, sums, repo),
    },
    {
      path: aliasFormulaPath,
      content: renderAliasFormula(version, sums, repo),
    },
    {
      path: fmCaskPath,
      content: renderFileManagerCask(version, sums, repo),
    },
  ];

  const changed: string[] = [];
  for (const item of expectedFiles) {
    const current = existsSync(item.path)
      ? readFileSync(item.path, "utf8")
      : "";
    if (current !== item.content) {
      changed.push(item.path);
      if (!options?.checkOnly) {
        mkdirSync(resolve(item.path, ".."), { recursive: true });
        writeFileSync(item.path, item.content, "utf8");
      }
    }
  }

  if (options?.exportTapDir && !options?.checkOnly) {
    const tapDir = resolve(options.exportTapDir);
    mkdirSync(join(tapDir, "Formula"), { recursive: true });
    mkdirSync(join(tapDir, "Casks"), { recursive: true });
    writeFileSync(
      join(tapDir, "Formula", "codecaine-utility-suite.rb"),
      renderSuiteFormula(version, sums, repo),
      "utf8",
    );
    writeFileSync(
      join(tapDir, "Formula", "codecaine.rb"),
      renderAliasFormula(version, sums, repo),
      "utf8",
    );
    writeFileSync(
      join(tapDir, "Casks", "codecaine-file-manager.rb"),
      renderFileManagerCask(version, sums, repo),
      "utf8",
    );
    writeFileSync(
      join(tapDir, "README.md"),
      `# Homebrew Tap for Codecaine Utility Suite & File Manager (v${version})

Official Homebrew tap for [Codecaine Utility Suite & File Manager](https://github.com/${repo}) (macOS & Linux).

## Install

\`\`\`bash
brew tap codecaine-zz/tap
brew trust codecaine-zz/tap   # Required on Homebrew 7+

# Full utility suite (CLI + desktop studios)
brew install codecaine

# macOS native app (.app in /Applications)
brew install --cask codecaine-file-manager
\`\`\`

## Upgrade

\`\`\`bash
brew update && brew upgrade
\`\`\`
`,
      "utf8",
    );
  }

  return { changed, sums };
}

/** Throws if any Homebrew formula/cask SHA-256 digest is still an all-zero placeholder. */
export function assertNoPlaceholderSums(sums: HomebrewChecksums): void {
  const entries = Object.entries(sums) as Array<
    [keyof HomebrewChecksums, string]
  >;
  const bad = entries.filter(
    ([, digest]) => !digest || digest === PLACEHOLDER_SHA,
  );
  if (bad.length > 0) {
    throw new Error(
      `Refusing to publish Homebrew tap with placeholder SHA-256 digest(s): ${bad.map(([k]) => k).join(", ")}.`,
    );
  }
}

async function resolveGitHubTokenForTap(options?: {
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
      "No GitHub token found (set GH_TOKEN/GITHUB_TOKEN or configure git credentials for github.com).",
    );
  }
  return tok;
}

/**
 * Ensures `tapRepo` (default `codecaine-zz/homebrew-tap`) exists on GitHub and pushes
 * the synced Formula/, Casks/, and README.md when changed.
 */
export async function publishHomebrewTap(options?: {
  rootDir?: string;
  version?: string;
  sumsMap?: Map<string, string>;
  repo?: string;
  tapRepo?: string;
  dryRun?: boolean;
}): Promise<{ pushed: boolean; tapRepo: string; version: string }> {
  const rootDir = options?.rootDir ?? ROOT;
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"));
  const version = options?.version ?? pkg.version;
  const repo = options?.repo ?? "codecaine-zz/bun_rad_studio";
  const tapRepo = options?.tapRepo ?? "codecaine-zz/homebrew-tap";
  const [, tapName] = tapRepo.split("/");
  if (!tapName) {
    throw new Error(`Invalid tap repository slug: "${tapRepo}"`);
  }

  const stageDir = mkdtempSync(join(tmpdir(), "codecaine-tap-stage-"));
  let gitDir: string | null = null;
  try {
    const { sums } = syncHomebrewFiles({
      rootDir,
      version,
      sumsMap: options?.sumsMap,
      repo,
      exportTapDir: stageDir,
    });
    assertNoPlaceholderSums(sums);
    syncHomebrewFiles({
      rootDir,
      version,
      sumsMap: options?.sumsMap,
      repo,
      exportTapDir: join(rootDir, "dist", "homebrew-tap"),
    });

    if (options?.dryRun) {
      console.log(
        `🧪 Dry run: validated v${version} Formula/ & Casks/ for ${tapRepo} (nothing created or pushed).`,
      );
      return { pushed: false, tapRepo, version };
    }

    const token = await resolveGitHubTokenForTap();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    const checkRes = await fetch(`https://api.github.com/repos/${tapRepo}`, {
      headers,
    });
    if (checkRes.status === 404) {
      const createRes = await fetch("https://api.github.com/user/repos", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tapName,
          description:
            "Official Homebrew Tap for Codecaine Utility Suite & Codecaine File Manager (macOS & Linux)",
          homepage: `https://github.com/${repo}`,
          private: false,
          has_issues: true,
          auto_init: false,
        }),
      });
      if (!createRes.ok && createRes.status !== 422) {
        throw new Error(
          `Failed to create GitHub repo ${tapRepo} (HTTP ${createRes.status}): ${await createRes.text()}`,
        );
      }
      console.log(
        `🆕 Created public GitHub tap repository: https://github.com/${tapRepo}`,
      );
    } else if (!checkRes.ok) {
      throw new Error(
        `Failed to inspect GitHub repo ${tapRepo} (HTTP ${checkRes.status}): ${await checkRes.text()}`,
      );
    }

    gitDir = mkdtempSync(join(tmpdir(), "codecaine-tap-git-"));
    const remoteUrl = `https://github.com/${tapRepo}.git`;
    const envToken = (
      process.env.GH_TOKEN ||
      process.env.GITHUB_TOKEN ||
      ""
    ).trim();
    const authArgs = envToken
      ? [
          "-c",
          `http.https://github.com/.extraheader=AUTHORIZATION: basic ${Buffer.from(`x-access-token:${envToken}`).toString("base64")}`,
        ]
      : [];

    const cloneProc = Bun.spawnSync(
      ["git", ...authArgs, "clone", "--depth", "1", remoteUrl, gitDir],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (cloneProc.exitCode !== 0) {
      rmSync(gitDir, { recursive: true, force: true });
      mkdirSync(gitDir, { recursive: true });
      const initProc = Bun.spawnSync(["git", "init", "-b", "main", gitDir], {
        stdout: "pipe",
        stderr: "pipe",
      });
      if (initProc.exitCode !== 0) {
        throw new Error(
          `git init failed for tap: ${new TextDecoder().decode(initProc.stderr)}`,
        );
      }
      Bun.spawnSync(
        ["git", "-C", gitDir, "remote", "add", "origin", remoteUrl],
        {
          stdout: "pipe",
          stderr: "pipe",
        },
      );
    }

    syncHomebrewFiles({
      rootDir,
      version,
      sumsMap: options?.sumsMap,
      repo,
      exportTapDir: gitDir,
    });

    const statusProc = Bun.spawnSync(
      ["git", "-C", gitDir, "status", "--porcelain"],
      { stdout: "pipe", stderr: "pipe" },
    );
    const statusText = new TextDecoder().decode(statusProc.stdout).trim();
    if (!statusText) {
      console.log(
        `✅ Homebrew tap ${tapRepo} is already up to date at v${version}.`,
      );
      return { pushed: false, tapRepo, version };
    }

    const addProc = Bun.spawnSync(
      ["git", "-C", gitDir, "add", "Formula", "Casks", "README.md"],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (addProc.exitCode !== 0) {
      throw new Error(
        `git add failed for tap: ${new TextDecoder().decode(addProc.stderr)}`,
      );
    }

    const commitProc = Bun.spawnSync(
      [
        "git",
        "-C",
        gitDir,
        "-c",
        "user.name=codecaine",
        "-c",
        "user.email=codecaine@gmail.com",
        "commit",
        "-m",
        `chore(tap): release v${version}`,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (commitProc.exitCode !== 0) {
      throw new Error(
        `git commit failed for tap: ${new TextDecoder().decode(commitProc.stderr)}`,
      );
    }

    const pushProc = Bun.spawnSync(
      ["git", "-C", gitDir, ...authArgs, "push", "-u", "origin", "main"],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (pushProc.exitCode !== 0) {
      throw new Error(
        `git push failed for tap ${tapRepo}: ${new TextDecoder().decode(pushProc.stderr)}`,
      );
    }

    console.log(
      `🍺 Published Homebrew tap https://github.com/${tapRepo} (v${version})`,
    );
    return { pushed: true, tapRepo, version };
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
    if (gitDir) rmSync(gitDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const publishTap = args.includes("--publish-tap");
  const dryRun = args.includes("--dry-run");
  const exportTap = args.includes("--export-tap");
  const exportIdx = args.indexOf("--export-tap");
  const customTapDir =
    exportTap && args[exportIdx + 1] && !args[exportIdx + 1]!.startsWith("-")
      ? args[exportIdx + 1]!
      : exportTap
        ? join(ROOT, "dist", "homebrew-tap")
        : undefined;

  if (publishTap) {
    await publishHomebrewTap({ dryRun });
    process.exit(0);
  }

  const { changed } = syncHomebrewFiles({
    checkOnly,
    exportTapDir: customTapDir,
  });

  if (checkOnly) {
    if (changed.length > 0) {
      console.error(
        `❌ Homebrew Formula/Cask files are out of sync:\n${changed.map((p) => `  - ${p}`).join("\n")}\nRun: bun run brew:sync`,
      );
      process.exit(1);
    }
    console.log("✅ Homebrew Formula & Cask files are in sync.");
    process.exit(0);
  }

  console.log(
    changed.length > 0
      ? `✅ Updated ${changed.length} Homebrew file(s):\n${changed.map((p) => `   • ${p}`).join("\n")}`
      : "✅ Homebrew Formula & Cask files are already up to date.",
  );
  if (customTapDir) {
    console.log(`🍺 Exported standalone Homebrew tap → ${customTapDir}`);
  }
}
