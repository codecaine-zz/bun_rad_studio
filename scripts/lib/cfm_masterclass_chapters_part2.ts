/**
 * Codecaine File Manager v1.6.15 — macOS Visual Master Class
 * Part 2: Chapters 08–14 (Synced macOS Terminal & CLI, Bun 1.5 Convert/MOV Repair/Actions,
 *         Find/Replace/Compare, Code Studio/Dev/Projects, RAD Studio/CLI/Watch/Serve/API/Bundler,
 *         Security/Network/QR/Calc/Timer/Clock, Task Manager & System Info v6.3.2)
 */
import { HOME_PLACEHOLDER, type MasterChapter } from "./cfm_masterclass_engine";

export const chaptersPart2: MasterChapter[] = [
  {
    id: "08_terminal_and_macos_cli",
    num: 8,
    badge: "CH 08 · TERMINAL & CLI",
    title: "Synced macOS Terminal & Headless CLI",
    subtitle:
      "Two-way folder sync with zsh, v1.6.10 capture-phase ⌘C/⌘V & smart Ctrl+C, v1.6.12 persisted full-window terminal, zero-typo quoted path insertion, and codecaine-file-manager CLI.",
    pills: [
      "2-Way Folder Sync",
      "Smart Ctrl+C & ⌘C/⌘V",
      "Insert Quoted Paths",
      "Persisted Expand",
    ],
    keycaps: ["⌘J", "⌘⌥T", "⌘C / ⌘V"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "open_terminal_controls",
        title: "Open Integrated zsh Terminal (⌘J) & Bar Controls",
        detail:
          "v1.6.10 smart Ctrl+C & ⌘C/⌘V routing, Follow terminal, CLI utilities button, Go to this folder, Restart, and persisted Expand",
        keycaps: ["⌘J", "⌘C", "⌘V"],
        say: "Press Command J—or click Terminal at the bottom right—to slide open a real macOS zsh shell anchored inside your current folder. Version 1.6.10 adds capture-phase macOS clipboard routing with smart Control C, and version 1.6.12 remembers your resized height and full-window expanded state across restarts.",
        act: async (d) => {
          await d.click("#status-terminal", { pause: 950 });
          await d.spotlight(
            ".term-bar",
            "Terminal Controls · Smart Clipboard · Expand",
          );
          await d.click("#terminal-host", { pause: 450 });
          await d.type("pwd", 60);
          await d.key("Enter", "Enter");
          await d.wait(800);
          await d.scrubPrivacyDom();
        },
      },
      {
        id: "two_way_sync",
        title: "Two-Way Sync: cd Updates List & Go To Updates Shell",
        detail:
          "Typing cd src and cd ../docs moves the file list live; double-clicking folders and clicking Go to this folder syncs back",
        say: "Watch the file list above as I type cd src in the terminal. Because Follow terminal is enabled, the file list moves automatically. Typing cd dot-dot slash docs moves both straight to docs. And clicking Go to this folder sends the quoted cd command right back to the shell.",
        act: async (d) => {
          await d.click("#terminal-host", { pause: 350 });
          await d.type("cd src", 70);
          await d.key("Enter", "Enter");
          await d.wait(1200);
          await d.type("cd ../docs", 70);
          await d.key("Enter", "Enter");
          await d.wait(1100);
          await d.click("#tool-up", { pause: 700 });
          await d.click("#terminal-cd", { pause: 900 });
        },
      },
      {
        id: "insert_quoted_paths",
        title: "Zero-Typo Insert Paths in Terminal (Spaces & Brackets)",
        detail:
          "Select files, right-click → Insert paths in Terminal; paths are shell-quoted automatically without running until Enter",
        keycaps: ["⌘⌥T"],
        qaShot: "ch08_terminal_sync.png",
        say: "Never mistype a long filename again. Start typing a command like wc dash l, select products dot ts and server dot ts, right-click, and pick Insert paths in Terminal. Both paths appear cleanly quoted and wait safely until you press Enter. Spaces and parentheses are quoted automatically too.",
        act: async (d) => {
          await d.row("src", "dblclick", { pause: 650 });
          await d.click("#terminal-cd", { pause: 650 });
          await d.click("#terminal-host", { pause: 350 });
          await d.type("wc -l ", 75);
          await d.row("products.ts", "click", { pause: 450 });
          await d.row("server.ts", "click", { extend: "ctrl", pause: 450 });
          await d.row("server.ts", "rclick", { pause: 550 });
          await d.menu("Insert paths in Terminal", { pause: 850 });
          await d.key("Enter", "Enter");
          await d.wait(800);
        },
      },
      {
        id: "cli_utils_and_hide",
        title: "CLI Utilities Button & Headless File Manager Subcommands",
        detail:
          "Hide keeps shell running; headless CLI supports ls, info, find, hash, trash, restore, doctor, tts, transcribe & kindle",
        keycaps: ["⌘J"],
        say: "The CLI utilities button jumps straight to the bundled command-line tools folder. Outside the GUI, codecaine-file-manager runs headless subcommands including ls, info, hash, doctor, tts, transcribe, and kindle. Pressing Command J again hides the terminal while your shell keeps running in the background.",
        act: async (d) => {
          await d.hover("#terminal-cliutils", 800);
          await d.click("#terminal-host", { pause: 350 });
          await d.type("ls -la", 65);
          await d.key("Enter", "Enter");
          await d.wait(900);
          await d.click("#terminal-close", { pause: 600 });
        },
      },
    ],
  },

  {
    id: "09_convert_bun15_mov_actions",
    num: 9,
    badge: "CH 09 · BUN 1.5 CONVERT",
    title: "Native Bun.Image, MOV Repair & Actions",
    subtitle:
      "v1.6.15 zero-install Bun.Image picture conversions (8 presets), pure-TypeScript multi-stsd QuickTime MOV YouTube repair, creator presets, and saved multi-step Actions recipes.",
    pills: [
      "Bun 1.5 Bun.Image (8)",
      "MOV YouTube Repair",
      "Creator Presets",
      "Saved Action Recipes",
    ],
    keycaps: ["⌘⇧O", "Convert"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Media`,
    steps: [
      {
        id: "bun_image_webp",
        title: "NEW v1.6.15: Zero-Install Bun.Image WebP Conversion",
        detail:
          "Select sunset.jpg → Convert (⌘⇧O) → Instant WebP (Built-in Bun 1.5) runs natively without installing ImageMagick",
        keycaps: ["⌘⇧O"],
        qaShot: "ch09_convert_bun15.png",
        say: "Select sunset dot jpg and open Convert—or press Command Shift O. New in version 1.6.15, search for Bun 1.5 to find eight zero-install picture conversions powered natively by Bun dot Image: WebP, AVIF, JPEG, PNG, HEIC, resize, rotate, and modulate. Let's run Instant WebP right now and watch it finish in a flash.",
        act: async (d) => {
          await d.row("sunset.jpg", "click", { pause: 450 });
          await d.clickToolbar("tools", "Convert");
          await d.waitFor("#cv-search", 5000);
          await d.click("#cv-search", { pause: 350 });
          await d.type("Bun 1.5", 75);
          await d.wait(700);
          await d.spotlight(
            ".cv-main",
            "8 Zero-Install Bun 1.5 Native Image Actions",
          );
          await d.click(".cv-main >> Instant WebP", { pause: 750 });
          await d.click(".dialog .btn.primary", { pause: 1100 });
          await d.wait(1200);
        },
      },
      {
        id: "classic_edits",
        title: "One-Click Round, Sepia & Aspect Shape Edits",
        detail:
          "Dozens of everyday picture, audio, and video transformations with non-destructive outputs beside originals",
        say: "Alongside Bun dot Image, Convert packs dozens of one-click edits—profile circles, sepia prints, aspect crops, video-to-GIF, loudness normalization, and audio extraction—and never overwrites your original file.",
        act: async (d) => {
          await d.row("sunset.jpg", "click", { pause: 400 });
          await d.clickToolbar("tools", "Convert");
          await d.waitFor("#cv-search", 4000);
          await d.click("#cv-search", { pause: 300 });
          await d.type("round", 75);
          await d.wait(850);
          await d.closeModals();
        },
      },
      {
        id: "mov_youtube_repair",
        title: "NEW v1.6.15: QuickTime Multi-stsd MOV YouTube Repair",
        detail:
          "vid-fix-multiformat-mov fixes green blocks in merged QuickTime clips, plus 6 Creator Video & 4 Creator Audio presets",
        say: "If you merge QuickTime clips with mixed profiles and upload them to YouTube, players often show green corruption blocks caused by multiple S T S D video descriptions. Select your dot M O V file, open Convert, and search YouTube to run Repair merged QuickTime MOV for YouTube—implemented in pure TypeScript—alongside six Creator Video and four Creator Audio presets.",
        act: async (d) => {
          await d.row("merged-quicktime-clips.mov", "click", { pause: 450 });
          await d.clickToolbar("tools", "Convert");
          await d.waitFor("#cv-search", 5000);
          await d.click("#cv-search", { pause: 350 });
          await d.type("YouTube", 75);
          await d.wait(900);
          await d.spotlight(".cv-main", "Pure-TS QuickTime Multi-stsd Repair");
          await d.wait(1100);
          await d.closeModals();
        },
      },
      {
        id: "saved_actions_recipes",
        title: "Actions Tab: Reusable Multi-Step Conversion Recipes",
        detail:
          "Chain conversion steps safely with pre-flight tool checks, conflict protection, and CLI support (bun run files:actions)",
        say: "Open the Actions tab in Tools to run saved multi-step recipes—such as resizing photos, converting to WebP, and placing them in an optimized subfolder. Every action checks helper tools up front, runs non-destructively, and lets you build custom recipes with New action.",
        act: async (d) => {
          await d.openPowerTab("actions");
          await d.spotlight(".act-cards", "Saved Multi-Step Recipes");
          await d.wait(950);
          await d.click("#power-body .pw-btn >> New action", { pause: 850 });
          await d.wait(650);
          await d.closeModals();
        },
      },
    ],
  },

  {
    id: "10_find_replace_compare",
    num: 10,
    badge: "CH 10 · SEARCH & COMPARE",
    title: "Home, Split, Find, Replace & Compare",
    subtitle:
      "Home dashboard (⌥2), Split view (⌥4), advanced Find & duplicate pre-hash, F2 bulk rename, multi-file Replace with Undo, Folder Compare, and semantic JSON/YAML/TOML diff.",
    pills: [
      "Home & Split Views",
      "Streaming Duplicate Hash",
      "Multi-File Replace",
      "5-Group Folder Compare",
    ],
    keycaps: ["⌥2 Home", "⌥4 Split", "F2 Bulk"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "home_split_filter",
        title: "Home Start Page (⌥2), Split View (⌥4) & Tool Filter",
        detail:
          "Browse dashboard tiles in Home, dock any Power Tool beside your files in Split, and filter 36 lazy tools instantaneously",
        keycaps: ["⌥2", "⌥3", "⌥4"],
        say: "Home view gives you a clean tile dashboard with pinned folders, drives, quick actions, and helper status. Split view keeps your file list open alongside any Power Tool—and lets you toggle between side-by-side and stacked layouts. In Tools view, type into Find a tool to filter all thirty-six studios in real time.",
        act: async (d) => {
          await d.click("#view-home", { pause: 950 });
          await d.spotlight("#home", "Home Dashboard & Quick Actions");
          await d.wait(700);
          await d.click("#view-split", { pause: 950 });
          await d.spotlight("#power-panel", "Split View · Files + Power Tool");
          await d.wait(700);
          await d.click("#view-tools", { pause: 700 });
          await d.click("#power-filter", { pause: 300 });
          await d.type("find", 70);
          await d.wait(650);
          await d.click("#power-filter-clear", { pause: 450 });
        },
      },
      {
        id: "find_and_duplicates",
        title: "Advanced Find, Content Search & Duplicate Pre-Hash",
        detail:
          "Search recursively by wildcard, regex, size, or date, cancel anytime, and preview bulk renames of matches",
        qaShot: "ch10_find_clean.png",
        say: "Open Find to search entire folder trees by name, wildcard, content, or size. Streaming pre-hash filtering finds duplicate files fast, and every match table lets you sort, select, or preview bulk renames through the safety Review window.",
        act: async (d) => {
          await d.openPowerTab("find");
          await d.click(".find-input[aria-label='What to look for']", {
            pause: 350,
          });
          await d.type(".ts", 75);
          await d.click("#power-body .pw-btn.primary", { pause: 1000 });
          await d.waitFor(".pw-table tbody tr", 6000);
          await d.spotlight(".pw-table", "Recursive Search Matches");
          await d.wait(850);
        },
      },
      {
        id: "replace_across_files",
        title: "Replace (sd): Multi-File Find & Replace with Preview & Undo",
        detail:
          "Swap oldshop.example.com → shop.example.com across shop-app with line-level diffs, checkboxes, and 1-click Undo",
        qaShot: "ch10_replace_preview.png",
        say: "Switch to Replace to update text across dozens of project files safely. Enter oldshop dot example dot com and shop dot example dot com, tick Plain text, click Use the open folder, and click Preview changes. Nothing is touched until you review each matching line, check the files you want, and press Replace—with full Undo support.",
        act: async (d) => {
          await d.openPowerTab("sd");
          await d.click(
            ".sd-form .pw-card:nth-child(1) .sd-grid label:nth-child(1) input",
            { pause: 300 },
          );
          await d.type("oldshop.example.com", 45);
          await d.click(
            ".sd-form .pw-card:nth-child(1) .sd-grid label:nth-child(2) input",
            { pause: 300 },
          );
          await d.type("shop.example.com", 45);
          await d.click(
            ".sd-form .pw-card:nth-child(1) .sd-checks label:nth-child(1) input",
            { pause: 450 },
          );
          await d.click(".sd-form .pw-btn >> Use the open folder", {
            pause: 550,
          });
          await d.click("#power-body .pw-btn >> Preview changes", {
            pause: 1100,
          });
          await d.scroll("#power-body", 420, 5);
          await d.wait(900);
        },
      },
      {
        id: "compare_folders_and_data",
        title: "Folder Compare (5 Groups) & Semantic Data File Diff",
        detail:
          "Compare Site-v1 vs Site-v2 with honest 'not verified' quick mode, Verify them now, and right-click JSON/YAML/TOML semantic diff",
        say: "In Compare, point the left and right folders at Site-v1 and Site-v2. Results sort into five clear groups: only left, only right, different, identical, and cannot compare. Quick checks honestly say not verified until you click Verify them now. You can also select two JSON, YAML, or TOML files in Files view, right-click, and run Compare data files to diff them semantically regardless of key order.",
        act: async (d) => {
          await d.openPowerTab("compare");
          await d.eval(`(() => {
            const l = document.getElementById("compare-left");
            const r = document.getElementById("compare-right");
            if (l) { l.value = ${JSON.stringify(`${d.world.home}/Desktop/Site-v1`)}; l.dispatchEvent(new Event("input", { bubbles: true })); }
            if (r) { r.value = ${JSON.stringify(`${d.world.home}/Desktop/Site-v2`)}; r.dispatchEvent(new Event("input", { bubbles: true })); }
          })()`);
          await d.click(".compare-pane .pw-btn.primary", { pause: 1100 });
          await d.waitFor(".compare-table tbody tr", 5000);
          await d.spotlight(".compare-chips", "5 Honest Comparison Groups");
          await d.wait(900);
        },
      },
    ],
  },

  {
    id: "11_code_studio_dev_projects",
    num: 11,
    badge: "CH 11 · CODE & DEV",
    title: "Code Studio, .env Masking, Dev & Projects",
    subtitle:
      "Multi-tab editor with 70+ text conversions, AI per-hunk diff, local History snapshots, .env secret masking, Dev Bun.TOML reader, and saved Projects workspaces.",
    pills: [
      "70+ Text Transforms",
      ".env Secret Masking",
      "Bun.TOML Manifest",
      "1-Click Projects",
    ],
    keycaps: ["⌘E", "⌘Z", "Zen"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "code_editor_convert",
        title: "Code Studio: Multi-Tab Editor & 70+ Text Conversions",
        detail:
          "Open src/server.ts, browse Outline/TODOs/Git/History sidebar tabs, and transform text with Convert + ⌘Z",
        keycaps: ["⌘E", "⌘Z"],
        say: "Open any source file to launch the built-in Code Studio. Explore sidebar tabs for Files, Search, Outline, Bookmarks, TODO markers, Git changes, and automatic local History snapshots. The Convert button gives you roughly seventy one-click text transforms—case changes, deduplication, sorting, encoding, and accent stripping—all cleanly undoable with Command Z.",
        act: async (d) => {
          await d.openPowerTab("code", {
            open: `${d.world.home}/Projects/shop-app/src/server.ts`,
          });
          await d.waitFor(".code-root", 5000);
          await d.click('.code-side-tab[data-panel="outline"]', { pause: 550 });
          await d.click('.code-side-tab[data-panel="todos"]', { pause: 550 });
          await d.click('.code-side-tab[data-panel="git"]', { pause: 550 });
          await d.click('.code-side-tab[data-panel="history"]', { pause: 550 });
          await d.click("#power-body button >> Convert", { pause: 750 });
          await d.wait(700);
          await d.closeModals();
        },
      },
      {
        id: "code_env_secret_masking",
        title: ".env Secret-Masking Preview Inspector",
        detail:
          "Auto-hides API keys, JWT secrets, and database URLs inside Preview mode with Reveal all / Mask secrets toggles",
        qaShot: "ch11_code_env_masking.png",
        say: "Opening a dot env file and clicking Preview launches the Secret-Masking Inspector. It automatically masks sensitive tokens, API keys, and connection strings so you can safely review configs on screen—with Reveal all and Mask secrets toggles right at the top. All keys shown here are fake synthetic demo values.",
        act: async (d) => {
          await d.openPowerTab("code", {
            open: `${d.world.home}/Projects/shop-app/.env`,
          });
          await d.wait(900);
          await d.click("#power-body button >> Preview", { pause: 900 });
          await d.spotlight("#power-body", ".env Secret-Masking Inspector");
          await d.wait(900);
          await d.click("button >> Reveal all", { pause: 750 });
          await d.click("button >> Mask secrets", { pause: 650 });
        },
      },
      {
        id: "dev_inspector_toml",
        title: "Dev Inspector: Tokei Code Stats & Native Bun.TOML Reader",
        detail:
          "Count lines of code, read bunfig.toml natively with Bun 1.5 Bun.TOML, inspect Git history, Disk usage, and TODOs",
        say: "The Dev tab summarizes any codebase. Count code runs fast Tokei-style language statistics. Project reads package dot json and—new in version 1.6.15—parses bunfig dot toml natively using Bun dot TOML. Git, Disk, and TODO markers round out the view.",
        act: async (d) => {
          await d.openPowerTab("dev");
          await d.click("#dev-tab-stats", { pause: 650 });
          await d.click("#power-body .pw-btn >> Use current folder", {
            pause: 550,
          });
          await d.click("#power-body button >> Count code", { pause: 1100 });
          await d.click("#dev-tab-project", { pause: 950 });
          await d.click("#dev-tab-todo", { pause: 650 });
          await d.click("#power-body button >> Find markers", { pause: 900 });
        },
      },
      {
        id: "projects_workspace",
        title: "Projects: Save & Reopen Your Complete Workspace",
        detail:
          "Saves folders, view mode, active tool, ignore rules, favorite commands (secret-checked), and keychain DB profile names",
        say: "In Projects, save your exact working layout—folders, view, active tool, ignore rules, favorite commands like bun test, and database connection names—so you can restore your whole setup in a single click. Passwords and tokens are strictly refused from saved commands.",
        act: async (d) => {
          await d.openPowerTab("projects");
          await d.spotlight("#power-pane-projects", "1-Click Saved Workspaces");
          await d.click("#power-body .pw-btn.primary", { pause: 800 });
          await d.waitFor(".dialog .text-input", 4000);
          await d.type("Shop App macOS", 55);
          await d.dialog("Continue", { pause: 800 });
          await d.hover(".dialog", 750);
          await d.closeModals();
        },
      },
    ],
  },

  {
    id: "12_rad_studio_cli_automate",
    num: 12,
    badge: "CH 12 · RAD STUDIO (NEW)",
    title: "NEW v1.6.15 RAD Studio, CLI, Watch & Serve",
    subtitle:
      "Lazy-loaded ⚡ RAD Studio hub (5 Bun 1.5 scaffold templates, 44 modules + 8 native recipes, live benchmarks), CLI Utilities, Watch, Serve, API Studio, and App Bundler.",
    pills: [
      "5 Bun 1.5 Templates",
      "44 RAD Modules",
      "Live Micro-Benchmarks",
      "Watch · Serve · API · Bundler",
    ],
    keycaps: ["⚡ RAD", "Watch", "Serve"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "rad_scaffolder",
        title: "NEW v1.6.15: ⚡ RAD Studio 1-Click Scaffolder",
        detail:
          "Pick from 5 Bun 1.5 & SimpleGUI starter templates, choose project name/folder, and click Create & Open in Code",
        qaShot: "ch12_rad_studio.png",
        say: "One of the headline additions in version 1.6.15 is the built-in RAD Studio hub. In the 1-Click Scaffolder tab, type a project name, choose from five Bun 1.5 and SimpleGUI templates, and click Create and Open in Code to generate ready-to-run files right inside your open folder.",
        act: async (d) => {
          await d.openPowerTab("rad");
          await d.waitFor("#rad-project-name", 5000);
          await d.spotlight(
            ".rad-pane",
            "NEW v1.6.15 · Built-In ⚡ RAD Studio Hub",
          );
          await d.hover(".rad-card", 950);
        },
      },
      {
        id: "rad_modules_benchmarks",
        title: "44 RAD Modules, 8 Bun 1.5 Native Recipes & Live Checks",
        detail:
          "Filter by category, click ⚡ Run Check for live millisecond verification, copy recipes, or jump to Workstation launchers",
        say: "Switch to Modules and Bun 1.5 to search all forty-four RAD modules and eight native Bun 1.5 superpowers. Click Run Check on any card to verify it live in milliseconds, copy the snippet directly, or switch to Workstation for one-click launchers into Code, Bundler, Dev, and standalone RAD Utilities Studio.",
        act: async (d) => {
          await d.click("#rad-tab-modules", { pause: 750 });
          await d.click(".rad-chip >> Bun 1.5 Native", { pause: 650 });
          await d.click(".rad-btn-primary >> Run Check", { pause: 950 });
          await d.spotlight(
            ".rad-console",
            "Live Millisecond Verification Output",
          );
          await d.wait(850);
          await d.click("#rad-tab-launchpad", { pause: 750 });
          await d.hover(".rad-grid", 700);
        },
      },
      {
        id: "cli_utils_watch_serve",
        title: "CLI Utilities, File Watcher & Local Live-Reload Server",
        detail:
          "Run bundled CLI tools inline, trigger bun test on save with debounce, and spin up local HTTP/PHP servers on free ports",
        say: "CLI Utilities gives you instant inline access to the bundled Bun command-line suite. Watch runs commands like bun test automatically whenever files change, with smart debouncing. And Serve launches a local live-reload HTTP or PHP server on a free port—with one-click stop.",
        act: async (d) => {
          await d.openPowerTab("cliutils");
          await d.hover(".cliutil-card", 700);
          await d.openPowerTab("watch");
          await d.click(
            "#power-body input[placeholder='For example: bun test']",
            { pause: 350 },
          );
          await d.type("bun test", 65);
          await d.openPowerTab("serve");
          await d.click(
            "#power-body .pw-btn >> Use the folder I'm looking at",
            { pause: 650 },
          );
          await d.click("#power-body label >> Open my browser when it starts", {
            pause: 400,
          });
          await d.click("#power-body .pw-btn >> Start server", { pause: 1000 });
          await d.click("#power-body .pw-btn >> Stop", { pause: 600 });
        },
      },
      {
        id: "api_and_bundler",
        title: "API Studio & macOS App Bundler",
        detail:
          "Send REST requests and import cURL in API Studio; bundle Bun projects into single files, binaries, or macOS .app bundles",
        say: "Also hosted right inside Tools are API Studio—for testing HTTP endpoints and importing cURL commands—and App Bundler, which turns your Bun TypeScript project into a single script, standalone native executable, or macOS dot app bundle.",
        act: async (d) => {
          await d.openPowerTab("api");
          await d.wait(1100);
          await d.openPowerTab("bundler");
          await d.wait(1100);
        },
      },
    ],
  },

  {
    id: "13_security_network_utilities",
    num: 13,
    badge: "CH 13 · SECURITY & NET",
    title: "Crypto, Secrets, IP, Network, QR & Clock",
    subtitle:
      "Hashing & UUID v7, Argon2id Secrets Vault, Env Studio, CIDR subnet math, TCP port/DNS/SSL inspector, Subdomains, 32-stream Downloads, QR codes, Calculator, Timer & World Clocks.",
    pills: [
      "Crypto & Argon2id Vault",
      "IP / Net / Subdomains",
      "32-Stream Downloads",
      "QR · Calc · Timer · Clock",
    ],
    keycaps: ["Crypto", "Secrets", "Network", "QR"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "crypto_secrets_env",
        title: "Crypto Studio, Secrets Vault & Env Studio",
        detail:
          "SHA-256/512/BLAKE2b/xxHash, UUID v7, Argon2id hardware benchmark, encrypted vault, and .env vs .env.example validation",
        qaShot: "ch13_crypto_vault.png",
        say: "Crypto calculates SHA-256, SHA-512, SHA-3, BLAKE2b, and fast checksums in one pass, plus AES-256 text locking, UUID version 7 keys, and random passphrases. Secrets is a full Argon2id-encrypted password manager with a live hardware unlock benchmark. And Env Studio validates dot env files against dot env dot example while keeping values masked.",
        act: async (d) => {
          await d.openPowerTab("crypto");
          await d.click("#power-pane-crypto textarea", { pause: 350 });
          await d.type("Codecaine File Manager v1.6.16", 45);
          await d.click("#power-pane-crypto button >> Calculate hashes", {
            pause: 900,
          });
          await d.openPowerTab("secrets");
          await d.click("#power-pane-secrets button >> Suggest a passphrase", {
            pause: 750,
          });
          await d.openPowerTab("env");
          await d.wait(1000);
        },
      },
      {
        id: "ip_network_subs",
        title: "IP Subnet Math, Network Inspector & Subdomains Recon",
        detail:
          "CIDR subnet ranges, masked network adapters, parallel TCP port scan, DNS/SSL audit, and passive subdomain discovery",
        say: "In the Network group, IP info computes CIDR subnet ranges and lists masked local adapters ready to export as JSON. Network runs HTTP probes, SSL certificate checks, full DNS audits, TCP ping, and fast port scans. Subdomains discovers subdomains from public certificate transparency archives.",
        act: async (d) => {
          await d.openPowerTab("ip");
          await d.click("#power-pane-ip .ip-target", { pause: 300 });
          await d.eval(
            `(() => { const e = document.querySelector("#power-pane-ip .ip-target"); if (e) { e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); } })()`,
          );
          await d.type("192.168.1.0/24", 55);
          await d.click("#power-pane-ip button >> Subnet calculator", {
            pause: 900,
          });
          await d.openPowerTab("net");
          await d.click("#power-pane-net button >> Scan common ports", {
            pause: 1100,
          });
          await d.openPowerTab("subs");
          await d.wait(700);
        },
      },
      {
        id: "downloads_qr_calc_timer_clock",
        title: "Downloads, QR Codes, Calculator, Timer & World Clocks",
        detail:
          "Up to 32 parallel download streams with SHA-256 verify, self-verified QR codes, scientific/programmer Calc, Timer & Epoch Converter",
        say: "Downloads splits large files across up to thirty-two connections with pause, resume, speed caps, and checksum checks. QR generates links, Wi-Fi, and contacts—then decodes its own image back to verify accuracy. Round out the toolbox with the multi-mode Calculator, Interval Timer, and the status-bar Calendar, World Clocks, and Unix Epoch Converter.",
        act: async (d) => {
          await d.openPowerTab("downloads");
          await d.wait(650);
          await d.openPowerTab("qr");
          await d.click("#qr-text-text", { pause: 300 });
          await d.type("https://github.com/codecaine-zz/bun_rad_studio", 35);
          await d.wait(750);
          await d.openPowerTab("calc");
          await d.wait(650);
          await d.openPowerTab("timer");
          await d.wait(650);
          await d.click("#view-files", { pause: 600 });
          await d.click("#status-clock", { pause: 550 });
          await d.menu("Calendar, World Clocks & Timestamps", { pause: 900 });
          await d.closeModals();
        },
      },
    ],
  },

  {
    id: "14_tasks_and_sysinfo_v6",
    num: 14,
    badge: "CH 14 · TASKS & SYSINFO",
    title: "Task Manager & System Info v6.3.2 (80 APIs)",
    subtitle:
      "10.2ms async-hydrated cross-platform Process & TCP Port Manager plus System Information Studio upgraded to systeminformation v6.3.2 with inode metrics and baseline diffs.",
    pills: [
      "15.3× Faster Paint",
      "Flat / Tree / Grouped",
      "systeminformation v6.3.2",
      "80 Verified APIs + Inodes",
    ],
    keycaps: ["Tasks", "System", "demo=1"],
    kind: "live",
    urlQuery: "?tool=tasks&demo=1",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "task_manager",
        title: "Process & TCP Port Manager (10.2ms Async Hydration)",
        detail:
          "Live KPI cards, Flat/Tree/Grouped process layouts, listening TCP ports, inspector panel, and Copy Snapshot",
        qaShot: "ch14_tasks_manager.png",
        say: "The Tasks tab is a cross-platform process and listening-port manager that paints its shell in just ten milliseconds before hydrating telemetry asynchronously. Switch between Flat, Process Tree, and Grouped views, inspect any process's command line, free a stuck TCP port, or copy a clean privacy-masked snapshot.",
        act: async (d) => {
          await d.waitFor("#power-pane-tasks", 6000);
          await d.wait(900);
          await d.scrubPrivacyDom();
          await d.spotlight(
            "#power-pane-tasks",
            "Async Task & TCP Port Manager (Demo Masked)",
          );
          await d.eval(`(() => {
            const s = document.querySelector('#power-pane-tasks select[title*="organized"]');
            if (s) { s.value = "tree"; s.dispatchEvent(new Event("change", { bubbles: true })); }
          })()`);
          await d.wait(950);
          await d.eval(`(() => {
            const s = document.querySelector('#power-pane-tasks select[title*="organized"]');
            if (s) { s.value = "flat"; s.dispatchEvent(new Event("change", { bubbles: true })); }
          })()`);
          await d.scrubPrivacyDom();
        },
      },
      {
        id: "sysinfo_v632_tabs",
        title: "System Information Studio: systeminformation v6.3.2",
        detail:
          "Full 80-API telemetry surface with v1.6.15 inode metrics, per-core CPU, RAM, Disks, GPUs, Network, and OS Versions",
        qaShot: "ch14_sysinfo_v632.png",
        say: "Open System—running in screenshot-masked demo mode—to inspect all eighty hardware and OS APIs from systeminformation version 6.3.2, including the new filesystem inode counters. Step through CPU and Thermal, Memory, Disks and Volumes, GPUs and Displays, Network, and OS Versions cleanly from one dashboard.",
        act: async (d) => {
          await d.c.goto(`${d.baseUrl}/?tool=sysinfo&demo=1`, ".sys-tabs");
          await d.wait(1000);
          await d.scrubPrivacyDom();
          await d.spotlight(
            ".sys-tabs",
            "systeminformation v6.3.2 · 80 APIs + Inodes",
          );
          for (const sec of [
            "CPU & Thermal",
            "Memory",
            "Disks",
            "GPU",
            "Network",
            "OS",
          ]) {
            await d.click(`#power-pane-sysinfo .sys-tab >> ${sec}`, {
              pause: 650,
            });
            await d.scrubPrivacyDom();
          }
        },
      },
      {
        id: "sysinfo_probes_baseline",
        title: "80 Deep Probes, Baseline Snapshot Diff & Report Export",
        detail:
          "Run any individual API probe, pin a baseline snapshot, diff changes live, and export JSON, Markdown, CSV, or HTML",
        say: "Below the main tabs sits the Deep Probe selector exposing all eighty telemetry APIs. You can also pin a baseline snapshot, compare live changes over time, and export a complete diagnostic report as JSON, Markdown, CSV, or HTML—with full automatic privacy masking when SCREENSHOT MODE is enabled.",
        act: async (d) => {
          await d.hover("#power-pane-sysinfo .sys-probe-row", 800);
          await d.click("#power-pane-sysinfo button >> Pin Baseline", {
            pause: 650,
          });
          await d.click("#power-pane-sysinfo button >> Compare to Baseline", {
            pause: 850,
          });
          await d.scrubPrivacyDom();
        },
      },
    ],
  },
];
