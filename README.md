# ⚡ Bun RAD Studio (Delphi / Visual Basic Style IDE)

A high-performance Rapid Application Development (RAD) Visual IDE for **Bun** and **Webview-Bun**, inspired by classic Borland Delphi and Visual Basic 6, built with modern web technologies.

[![Bun](https://img.shields.io/badge/Bun-v1.3.14-orange?style=for-the-badge&logo=bun)](https://bun.sh)
[![Webview-Bun](https://img.shields.io/badge/Webview--Bun-v2.4.0-blue?style=for-the-badge)](https://github.com/codecaine-zz/bun_webview)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)
[![RAD Designer](https://img.shields.io/badge/RAD%20Designer-Included-10b981?style=for-the-badge)](docs/API.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)
[![YouTube Master Class](https://img.shields.io/badge/YouTube-Master%20Class%20%2829%3A22%29-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=RMGKb8xow34)
[![Donate with PayPal](https://img.shields.io/badge/Donate-PayPal-00457C?style=flat-square&logo=paypal&logoColor=white)](https://paypal.me/codecaine81)

> 📖 **Quick Links:** [🎬 YouTube Master Class (v1.6.16 Holiday Edition)](https://www.youtube.com/watch?v=RMGKb8xow34) • [📚 Documentation handbook](docs/index.md) • [🛠️ Developer handbook](docs/developer/handbook.md) • [🔒 Security](docs/security.md) • [🩺 Troubleshooting](docs/troubleshooting.md) • [📖 Glossary](docs/glossary.md) • [🍺 Homebrew Suite Guide](docs/HOMEBREW_SUITE_GUIDE.md) • [🗂️ File Manager](#codecaine-file-manager) • [⚡ Project Launcher](#-quick-start-clone-install--launch) • [Application User Guides](docs/userguides/README.md) • [API Specification](docs/API.md) • [SimpleGUI Manual](docs/SIMPLEGUI_API.md) • [Theme Gallery (76 Themes)](docs/THEMES.md) • [Interactive Demos](#3-run-interactive-feature-demos) • [Enterprise Applications](#-39-enterprise-production-workstations--utilities) • [Ecosystem Projects](#related-rad--gui-ecosystem-projects)

---

<a id="download"></a>

## ⬇️ Download (no coding, no compiling)

**[→ Latest release](https://github.com/codecaine-zz/bun_rad_studio/releases/latest)**: pick the file for your computer, unzip it, open it.

| You have                                        | Download                                                                                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🍎 **Mac** (Apple Silicon M1–M4 / Intel)        | `Codecaine-File-Manager-…-macos-arm64.zip` / `…-macos-x64.zip` (standalone `.app`) or `bun-rad-studio-…-macos-arm64.tar.gz` / `…-macos-x64.tar.gz` (full suite) |
| 🪟 **Windows** (most PCs / ARM / pre-2013 CPUs) | `Codecaine-File-Manager-…-windows-x64.zip` / `…-windows-arm64.zip` / `…-windows-x64-baseline.zip`                                                               |
| 🐧 **Linux** (Intel/AMD / ARM / pre-2013 CPUs)  | `Codecaine-File-Manager-…-linux-x64.zip` / `…-linux-arm64.zip` / `…-linux-x64-baseline.zip`                                                                     |

The release includes **the standalone Codecaine File Manager**, **all 66 individual Mac `.app` bundles** (`Codecaine-…-macos-arm64.zip` / `…-macos-x64.zip`), and **the full suite archive** (every desktop app and command-line tool) for each platform. Each file's checksum is in `SHA256SUMS.txt`. The apps are not signed with an Apple or Microsoft certificate.

**First launch:**

- **Mac:** unzip `Codecaine-File-Manager-…-macos-arm64.zip` (or `macos-x64.zip`) and drag `Codecaine File Manager.app` to Applications. On first launch, right-click `Codecaine File Manager.app` and choose **Open** (or run `xattr -cr "Codecaine File Manager.app"` in Terminal if macOS Gatekeeper blocks unsigned apps). For the full suite archive, extract and run `./bin/file-manager-studio`.
- **Windows:** extract the entire folder, double-click `install.cmd`, then open `Codecaine File Manager.exe`. Setup checks **WebView2** and the [Visual C++ 2015-2022 **x64** Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe), including on ARM, and offers to download signed installers from Microsoft if needed. The ARM download requires Windows 11 x64 emulation and uses the baseline runtime (no AVX2 required). If SmartScreen warns, choose **More info → Run anyway**. If no window opens, use `troubleshoot.cmd` in new builds to see the error. No Bun or compiler is needed for downloads.
- **Linux:** install GTK 4 and WebKitGTK 6.0 (`sudo apt install libgtk-4-1 libwebkitgtk-6.0-4` on Ubuntu 24.04+/Debian, or `sudo dnf install gtk4 webkitgtk6.0` on Fedora). In the extracted folder, run `sh install.sh` to restore executable permission and create a menu entry. New builds include `sh troubleshoot.sh`; older downloads can be started with `chmod +x codecaine-file-manager` followed by `./codecaine-file-manager` in a terminal. A graphical desktop is required for the window.

New Windows/Linux File Manager builds save startup output in `~/.bun_rad_studio/file-manager-startup.log` (`%USERPROFILE%\.bun_rad_studio\file-manager-startup.log` on Windows). `--server` starts the File Manager without loading the native window library.

**Windows shared-folder startup:** the original v1.4.0 Windows downloads can silently exit when extracted to a UNC path such as `\\Mac\Home\Downloads` in Parallels. The Windows downloads refreshed on 17 October 2026 fix this; download and extract a fresh ZIP. Alternatively, move the entire old extracted folder onto the Windows `C:` drive and rerun `install.cmd`.

**The whole suite uses the same artwork and application names as the Mac apps:** on Windows, double-click `install.cmd` for Start menu shortcuts (or run `install.ps1 -Desktop` through PowerShell for desktop shortcuts). The shortcuts open without a console and retain errors in `%USERPROFILE%\.bun_rad_studio\logs`. On Linux, `sh install.sh` creates matching application-menu entries. Windows ARM includes native CLI tools plus baseline x64 desktop apps. Keep the extracted folder in place; reinstall shortcuts after moving it. The suite shares one Bun runtime per architecture instead of duplicating it into every program.

Maintainers: `bun run release:file-manager`, `bun run release:build -- --mac-apps` (and `bun run build:mac-apps -- --arch x64 --zip --out release/mac-apps-x64`), then `bun run release:publish` creates the GitHub Release and points the website page (`release/file-manager/index.html`) at it. Add `-- --dry-run` to preview.

### Build all apps on Windows

From a source checkout with [Bun](https://bun.sh) installed, run `.\build.cmd` in PowerShell (or double-click `build.cmd` in File Explorer). It builds the full app and command-line suite plus the standalone File Manager for your Windows architecture. The ZIP files are written to `release\` and `release\file-manager\`; no Bash or Visual Studio installation is needed.

---

<a id="codecaine-file-manager"></a>

## 🗂️ Featured: Codecaine File Manager

**A friendly, safe file manager for macOS, Windows and Linux, with a whole workstation and arcade toolbox built in.** It looks after your files first (every delete can be undone, risky actions are explained in plain words) and then gives you the tools you would otherwise install ten programs for.

> 🎬 **Watch the Complete v1.6.16 macOS Visual Master Class - Holiday Edition (`29:22`):** [**Codecaine File Manager v1.6.16 Full macOS Master Class (Every Feature & AI TTS)**](https://www.youtube.com/watch?v=RMGKb8xow34) - 22 chapters showcased in the Christmas Eve Nutcracker holiday theme with pure voice narration (no background music), a live Holiday Themes variety tour, real Text-to-Speech Read-Along demos (word-by-word Teleprompter, Book View & 1080p Read-Along MP4), Bun 1.5 `Bun.Image`/`Bun.TOML`, QuickTime MOV repair, ⚡ RAD Studio, Media Merge, 60 built-in games, Audio-to-Text, Ollama AI, LM Studio Bionic AI, 358 zero-blink built-in themes, and all 4 database studios. Pre-compiled binaries for macOS, Windows & Linux: [**GitHub Releases**](https://github.com/codecaine-zz/bun_rad_studio/releases).
>
> <details>
> <summary>Jump to any chapter in the YouTube Master Class (22 chapters)</summary>
>
> - [`0:00`](https://www.youtube.com/watch?v=RMGKb8xow34&t=0s) Welcome - Codecaine File Manager v1.6.16
> - [`0:37`](https://www.youtube.com/watch?v=RMGKb8xow34&t=37s) 01. The File Manager Window on macOS
> - [`3:00`](https://www.youtube.com/watch?v=RMGKb8xow34&t=180s) 02. Moving Around, Folder Tabs & Tree
> - [`4:26`](https://www.youtube.com/watch?v=RMGKb8xow34&t=266s) 03. Views, Color Tags, Quickbar & Palette
> - [`5:58`](https://www.youtube.com/watch?v=RMGKb8xow34&t=358s) 04. Select, Create, Copy, Dual-Pane & Queue
> - [`7:11`](https://www.youtube.com/watch?v=RMGKb8xow34&t=431s) 05. Recycle Bin, Review Plans, Graveyard & Zip
> - [`8:25`](https://www.youtube.com/watch?v=RMGKb8xow34&t=505s) 06. Quick Look (Space), GIF Stepper & 500% Audio
> - [`9:31`](https://www.youtube.com/watch?v=RMGKb8xow34&t=571s) 07. Details, Magic Bytes, Permissions & Lock
> - [`10:48`](https://www.youtube.com/watch?v=RMGKb8xow34&t=648s) 08. Synced macOS Terminal & Headless CLI
> - [`12:06`](https://www.youtube.com/watch?v=RMGKb8xow34&t=726s) 09. Native Bun.Image, MOV Repair & Actions
> - [`13:26`](https://www.youtube.com/watch?v=RMGKb8xow34&t=806s) 10. Home, Split, Find, Replace & Compare
> - [`14:50`](https://www.youtube.com/watch?v=RMGKb8xow34&t=890s) 11. Code Studio, .env Masking, Dev & Projects
> - [`16:09`](https://www.youtube.com/watch?v=RMGKb8xow34&t=969s) 12. NEW v1.6.15 RAD Studio, CLI, Watch & Serve
> - [`17:22`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1042s) 13. Crypto, Secrets, IP, Network, QR & Clock
> - [`18:38`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1118s) 14. Task Manager & System Info v6.3.2 (80 APIs)
> - [`19:42`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1182s) 15. Image Studio, Media Studio & Media Merge
> - [`21:03`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1263s) 16. Media Deck (500%), Paint Studio & 60 Games
> - [`22:00`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1320s) 17. AI TTS Read-Along, Master Studio & Kindle Reader
> - [`24:03`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1443s) 18. Audio-to-Text, Ollama AI & Bionic AI
> - [`25:18`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1518s) 19. Holiday Themes, 358 Built-In Palettes & Settings
> - [`27:01`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1621s) 20. 4-Engine Databases Hub & SQLite Studio
> - [`28:29`](https://www.youtube.com/watch?v=RMGKb8xow34&t=1709s) You Now Know Every Feature
>
> </details>

| Browse, Folder Tabs, Color Tags & Preview                                                                                                               | Dual-Pane Commander (`F5` Copy / `F6` Move)                                                                                         |
| :------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------- |
| ![Codecaine File Manager showing folder tabs, sidebar tree, color tags, and selected picture preview](screenshots/apps/file_manager_studio_desktop.png) | ![Codecaine File Manager in side-by-side Dual-Pane Commander mode](screenshots/apps/file_manager_studio_dual.png)                   |
| **Batch Convert & Process**                                                                                                                             | **Two-Way Synced Terminal in Current Folder**                                                                                       |
| ![The Convert and process window listing what can be done with three selected pictures](screenshots/apps/file_manager_studio_convert.png)               | ![Codecaine File Manager with its synced terminal open](screenshots/apps/file_manager_studio_terminal.png)                          |
| **Built-in Image & Media Studio**                                                                                                                       | **AmpDeck Media Player (10-Band EQ & 108 Visualizers)**                                                                             |
| ![The built-in Image Studio editing a photo with live sliders and presets](screenshots/apps/file_manager_studio_image_studio.png)                       | ![The built-in AmpDeck Media Deck with 10-band equalizer and visualizer](screenshots/apps/file_manager_studio_player.png)           |
| **Databases Hub, Cross-Engine Cloning & Bun JS Macros**                                                                                                 | **Split View + Built-in Code Editor & Live Preview**                                                                                |
| ![The Databases Hub with SQLite and Redis connections, cloning and macros](screenshots/apps/file_manager_studio_databases.png)                          | ![Split view showing files alongside the built-in Code Editor and Markdown preview](screenshots/apps/file_manager_studio_dev.png)   |
| **24 Built-in Retro Arcade, Card & Puzzle Games**                                                                                                       | **180 Themes: Frosted Glass, Neon Glow & Motion FX**                                                                                |
| ![The built-in Codecaine Arcade Suite with 24 playable games inside the File Manager](screenshots/apps/file_manager_studio_games.png)                   | ![The File Manager theme gallery filtered to enhanced themes with special effects](screenshots/apps/file_manager_studio_themes.png) |
| **Fits a smaller window (Responsive Layout)**                                                                                                           | **Edit Redis keys in place**                                                                                                        |
| ![Codecaine File Manager in a narrow window](screenshots/apps/file_manager_studio_responsive.png)                                                       | ![Redis Studio editing the score of a sorted-set member](screenshots/apps/redis_studio_editing.png)                                 |

```bash
bun run app:files                  # open the desktop app
bun run app:files --reset-window   # forget the saved window size and position
```

Downloaded a release instead? Open `Codecaine File Manager.app` on macOS, `Codecaine File Manager.exe` on Windows, or `./bin/file-manager-studio` from the full-suite archive. Everything below is in [the File Manager user guide](docs/userguides/43_file_manager.md).

|                                                                          | What you get                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| :----------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🗃️ **Everyday files, tabs & tags**                                       | Multi-tab folder browsing (`Ctrl+T` / middle-click), expandable sidebar folder tree, **7 Finder-style Color Tags** (`1`–`7`, `0` to clear), **Quick Look (`Space`)** for images, video, audio, PDFs, Office docs, archives, SQLite DBs & code, drag and drop, **Dual-Pane Commander view (`Alt+5`)** with `F5` Copy / `F6` Move, an undoable Recycle Bin, **New SQLite database** from the toolbar or right-click menu, and **Permissions** (Read/Write/Run grid with one-step Undo).                                                                                                                                                                                                                                                |
| 🪟 **A window that remembers**                                           | Opens filling the screen; once you resize or move it, it remembers, and **Reset window to default** (`--reset-window`) is always one click away.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 🛡️ **Review before anything changes**                                    | Renaming many items, deleting for good, cleaning up duplicates and Find's copy, move and delete show every change first (create, copy, move, rename, replace, delete, skip), what could go wrong, and **which ways back really exist** (Undo, Recycle Bin, backup, Graveyard). They are checked again when they run, never overwrite silently, and go through one task list with progress, Cancel and Retry.                                                                                                                                                                                                                                                                                                                         |
| 🆚 **Compare folders**                                                   | Two folders in five groups (only left, only right, different, identical, cannot compare), a quick check that never calls a file identical without saying it was not read, a verified byte-by-byte check, ignore rules, and a one-way copy of the differences you pick. It never deletes.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 📌 **Projects**                                                          | Save folders, view, search settings, ignore rules, favorite commands and database references, and reopen them in one click. No secrets are stored, and commands are typed into the terminal for you, never run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ⚙️ **Actions**                                                           | Saved recipes (for example _resize, make WebP, put in ./optimized_) that are checked first, run in the task list on copies of your files, and never overwrite.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 🔄 **Convert and process**                                               | Batch conversion of pictures, video, sound, documents and archives (Zstandard built in), with **one-click setup** of the helper programs through Homebrew, apt, dnf, pacman, winget or Scoop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 🎨 **Image, Media & Paint Studios**                                      | **Image Studio** (live sliders for exposure, warmth, vignette, shape crops, rounded corners, borders & 17 presets), **Media Studio** (trim, speed, fade, normalize, strip audio, convert to GIF/MP3/MP4), and **Paint Studio** (layers, brushes, shapes & filters) — always saving non-destructive copies.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 🎛️ **AmpDeck Media Player**                                              | Built-in Winamp/milkdrop-inspired audio & video rack with a **10-band Web Audio equalizer**, preamp, bass/treble/vocal DSP boosters, **108 audio-reactive visualizers** across 3 hardware tiers with 3-layer FX mixing, M3U playlists, LRC synced lyrics, and persistent mini-bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 🔐 **Secrets & File Encryption**                                         | An encrypted password manager and secure notes (AES-256-GCM, Argon2id, optional key file and recovery key, one-time codes, importers, auto-locking clipboard) plus one-click password encryption for any file or folder. [How it works](docs/security.md#secrets-vault-radsec)                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 🗄️ **Databases, Cloning & Macros**                                       | SQLite, MySQL/MariaDB, PostgreSQL and Redis studios built in, with saved connection profiles (passwords in your system keychain), auto-detect from `.env` files, **Cross-Engine Database & Table Cloning (`🧬`)** between SQLite, MySQL, PostgreSQL and Redis, **Microsoft Access-style Macros (`⚡`)** powered by the Bun JS runtime (`CurrentDb`, `DoCmd`, `DLookup`, `TempVars`), **11 synthetic sample databases**, and guided **staging import** with dry run and undo. [Sample datasets](docs/databases/sample-datasets.md) · [Staging import](docs/databases/staging-import.md)                                                                                                                                               |
| 🕹️ **24 Built-in Arcade Games**                                          | Play all 24 Codecaine arcade, puzzle, card, casino and word games (TetroGrid, CyberChomp, Codecaine Bros., Dr. Codecaine, Joker Royale, Poker, Blackjack, Adventures of Caine, CyberSki and more) directly inside the File Manager, in a separate desktop window, or in your browser.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 🪦 **Graveyard & Subdomains**                                            | Bury files safely with Rip (`Alt+Delete`) and browse or restore them anytime; run passive multi-source subdomain discovery with opt-in DNS, HTTP and port checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 📊 **Process & Task Manager + System Info**                              | Cross-platform **Tasks** monitor (live CPU/RAM/swap gauges, process search/sort, graceful vs. force kill, pause/resume, priority/renice, open listening ports, and 1-click jump to executable folder on Windows, macOS & Linux) and **System Information** dashboard (CPU, RAM, GPU/displays, storage volumes, network interfaces, battery health, toolchain versions, and 1-click Markdown/JSON report export).                                                                                                                                                                                                                                                                                                                     |
| 🧑‍💻 **For developers (Studio IDE v2)**                                    | A two-way synced terminal (`Cmd+J` / `Ctrl+J` or `Ctrl+\``) that follows the current folder (and vice versa), a full **Code Editor** with live Markdown/CSV/JSON/SVG/HTML preview, Git/Outline/TODO/History panels, code statistics (Dev tab), API Client, App Bundler, and Bun utilities.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 🌈 **310+ Built-in Themes + 20 Master Custom Themes (`custom_themes/`)** | **310+ built-in themes** (including **all 18 US Holiday Celebration Ultra themes** with 3D folder crests `🎃 🎄 🎆 🦃 ☘️`, **Polar Night** & **Sub-Zero Cryo-Glacier**, **Year 3000+ God-Mode**, and **Flagship Mac Studio M4 Ultra 6K XDR**) plus **20 Master Designer Custom Themes** across **all 4 system tiers** (`🟢 Low`, `🟡 Medium`, `🟠 High`, `🔴 Ultra 120Hz`), **194 real-time atmospheric shaders**, **120Hz 3D spinning folder & icon animations**, **Single & Bulk Folder Import (`📁 Load Current Folder Themes`)**, and a built-in **🤖 Google Gemini AI Theme Customizer**. [Browse Custom Themes & Screenshots](custom_themes/README.md) · [Theme Design Style Guide](custom_themes/THEME_DESIGN_STYLE_GUIDE.md) |
| ℹ️ **Know your files**                                                   | Warns when a file isn't what its name says, and shows image and file details and metadata.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### 🎨 Download Custom Themes (`custom_themes/`) — Low, Medium, High & Ultra System Tiers + Google Gemini AI

Browse the [**Custom Themes Vault (`custom_themes/README.md`)**](custom_themes/README.md) and the [**Professional Theme Design Style Guide (`custom_themes/THEME_DESIGN_STYLE_GUIDE.md`)**](custom_themes/THEME_DESIGN_STYLE_GUIDE.md) for **41 unobstructed Icons View screenshots**, per-hardware-tier packs, single & bulk folder import examples, and our **Google Gemini LLM Theme Prompt**:

|                         🎃 All Hallows Eve 6K XDR Ultra (`custom_0000000d`)                          |                       🌌 Polar Aurora Borealis 6K Ultra (`custom_0000000e`)                        |
| :--------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------: |
|    ![All Hallows Eve 6K XDR Ultra](custom_themes/screenshots/13_ultra_all_hallows_eve_6k_xdr.png)    | ![Polar Aurora Borealis 6K Ultra](custom_themes/screenshots/14_ultra_polar_aurora_borealis_6k.png) |
|                      **🏔️ Polar Daylight Glacier 6K Ultra (`custom_0000000f`)**                      |                       **🍎 M4 Ultra Liquid Titanium 6K (`custom_00000010`)**                       |
| ![Polar Daylight Glacier 6K Ultra](custom_themes/screenshots/15_ultra_polar_daylight_glacier_6k.png) |    ![M4 Ultra Liquid Titanium 6K](custom_themes/screenshots/16_ultra_m4_liquid_titanium_6k.png)    |

```bash
# Download the complete 20-Theme All-Systems Pack (Low + Medium + High + Ultra) + 18 US Holidays Pack:
mkdir -p custom_themes && cd custom_themes
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/master_all_systems_20_themes_pack.json
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/pack_tier_1_low_featherweight.json
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/pack_tier_2_medium_balanced_60fps.json
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/pack_tier_3_high_spec_120hz.json
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/pack_tier_4_ultra_6k_xdr_120hz.json
curl -sSLO https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/custom_themes/us_holidays_18_ultra_pack.json
```

- **Single Theme Import:** Open **🎨 Themes → 📤 Share / Export / Import…**, click **📂 Import `.json` / `.ccfm` Files…** (or press `⌘V` / `Ctrl+V` anywhere) to import a single theme like `13_ultra_all_hallows_eve_6k_xdr.json` or `14_ultra_polar_aurora_borealis_6k.json`.
- **Bulk Folder Import:** Navigate to `custom_themes/` in the File Manager, open **🎨 Themes → 📤 Share / Export / Import…**, and click **📁 Load Current Folder Themes** to bulk-import every `.json` and `.ccfm.txt` theme in the folder at once!
- **🤖 Google Gemini AI Theme Customizer:** Type any natural-language theme description inside **Share / Export / Import…** (or copy our Master LLM Prompt into [Google Gemini](https://gemini.google.com)) to generate custom WCAG-verified themes tailored to your hardware tier (`low`, `medium`, `high`, or `ultra`).

> Built with care but not independently audited. Read [what was and was not verified](docs/userguides/43_file_manager.md#what-was-verified-and-what-was-not) before trusting it with anything you cannot replace.

Made by [codecaine](https://www.codefreelance.net) · [YouTube](https://www.youtube.com/@codecaine) · [Markdown Tutorials app](https://codefreelance.net/apps/markdown_tutorials/) · [Donate with PayPal](https://paypal.me/codecaine81)

---

## 🚀 Quick Start: Clone, Install & Launch

### 📦 Install Globally via Bun or npm (macOS, Linux & Windows)

Install all 200+ desktop studios and CLI utilities globally with a single command (works with both `bun` and `npm` — Node-only machines automatically receive the official `bun` runtime dependency):

```bash
# Using Bun (recommended):
bun add -g bun-rad-studio

# Or using npm / Node.js:
npm install -g bun-rad-studio

# Or run immediately without installing:
bunx bun-rad-studio --help
npx bun-rad-studio list
```

### 🍺 Install Codecaine Utility Suite with Homebrew (macOS & Linux)

Install pre-built releases, the native macOS `Codecaine File Manager.app` Cask, or link a local checkout directly onto your `$PATH` (fully compatible with **Homebrew 7+**):

```bash
# 1. One-line remote Homebrew Formula install (macOS & Linux):
curl -fsSL https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/install_homebrew_suite.sh | bash

# 2. Native macOS "Codecaine File Manager.app" into /Applications (clears Gatekeeper quarantine):
curl -fsSL https://raw.githubusercontent.com/codecaine-zz/bun_rad_studio/main/install_homebrew_suite.sh | bash -s -- --cask

# 3. Or from a local git clone, symlink all 330+ wrappers into Homebrew bin:
./install_homebrew_suite.sh --link

# 4. Verify & run anywhere in your terminal:
codecaine --version
codecaine doctor
codecaine list
codecaine run database --db :memory: --query "SELECT 'Hello from Codecaine!' as msg"
```

> 📘 _See the full [Homebrew & Package Manager Guide (docs/HOMEBREW_SUITE_GUIDE.md)](docs/HOMEBREW_SUITE_GUIDE.md) for Homebrew 7 tap trust setup, `bun` / `npm` global installs, Linux GTK4/WebKitGTK prerequisites, and the complete binary reference._

### 🛠️ Standard Repository Quick Start

First thing when cloning this repository from GitHub, run `bun install` to install all dependencies, then launch the project workstation:

```bash
# 1. Clone repository & install dependencies
git clone https://github.com/codecaine-zz/bun_rad_studio.git
cd bun_rad_studio
bun install

# 2. Open the Unified Project Workstation Launcher (170+ Tools Auto-Detected)
bun run app:launcher

# 🛠️ Or search & run from Terminal (CLI Companion)
bun run cli:launcher --list
bun run cli:launcher --search sqlite
```

> [!TIP]
>
> ### ⚡ Instant Unified Project Workstation Launcher (`bun run app:launcher`)
>
> **Quickly test and launch every single tool in this repository with 1-click:**
> _Auto-detects and launches all **66 Studio Applications**, **79 CLI Utilities**, and **27 Showcase Demos** (172 tools total; the launcher counts them itself, so this is what you will see) with real-time process monitoring, 1-click quick execution, category filtering, and native Terminal client spawning!_

### ⚡ Launcher Studio Pro (`bun run app:launcher`)

![Launcher Studio Pro Desktop Screenshot](screenshots/apps/launcher_studio_desktop.png)

> **✨ New in Launcher Studio Pro:**
>
> - **⚡ 1-Click Quick Launch Toolbars**: Instant 1-click execution buttons for **Core & Featured Studios** (SQLite, Redis, API, Task Manager, App Bundler, NovaCode, Env Studio, IP Geolocation, Interval Timer, Dr. Codecaine, Adventures of Caine, TetroGrid), matching **GUI Studio Versions of CLI Tools** (System Studio, Database Studio, Fd Studio, Git Studio, Tokei Studio, Gdu Studio, Network Studio, Crypto Studio), and **Terminal CLI Companions** (System CLI, Database CLI, Fd CLI, Git CLI, Tokei CLI, Gdu CLI, Network CLI, Crypto CLI).
> - **⌨️ Return / Enter Key Launch**: Pressing <kbd>Enter</kbd> or <kbd>Return</kbd> while navigating or selecting any tool in the interactive ListBox (`lst_apps`) instantly auto-launches the application.
> - **📁 1-Click Category Filter Strip**: Filter tools with 1-click buttons: All Tools, Database, DevTools, System, Files, Network, Productivity, Games, Security, Design, Demos, CLI with live count badges.
> - **⭐ Pinned Favorites & 1-Click Launch**: Star any tool with the `⭐ Favorite` (`btn_fav`) toggle button. Telemetry card tracks live `⭐ Favorites: N`. Launch your highest priority tool with a single click via `🚀 Launch Top Favorite` (`btn_quick_launch_fav1`).
> - **⚡ 1-Click Favorites Filter**: Instantly isolate your pinned tools using the dedicated `⭐ Favorites Only` filter button in the search toolbar or `⭐ Filter to Favorites` in the quick launch strip.
> - **🎯 Rock-Solid Top ⇄ Bottom Selection Stability**: Selection across Top controls (`dd_select_app` dropdown and `lst_apps` listbox) and the Bottom table catalog (`tbl_apps`) stays 100% synchronized and stable. Applying any filter, search query, or category preserves your active selection if it still matches, without jumping or desynchronizing.
> - **⚡ Double-Click Auto-Launch**: Double-clicking any list item in the top ListBox or any row in the bottom Catalog Table immediately launches the selected application or CLI tool.
> - **💻 CLI Companion with Favorites**: `bun run cli:launcher -f` filters pinned favorites right in your terminal, and `-F <id>` toggles star status from any script.

### 🎨 Visual RAD Form Designer & IDE (`bun start`)

![Bun RAD Studio Application Screenshot](screenshot.png)

### ⚡ Modern Productivity UI Controls Studio (`demo:productivity`)

![Modern Productivity UI Controls Studio Screenshot](screenshot_productivity.png)

### ⚡ SimpleGUI Ergonomics & Shortcuts API Showcase (`demos/18_simplegui_ergonomics_demo.ts`)

![SimpleGUI Ergonomics & Shortcuts Demo Screenshot](screenshot_ergonomics.png)

<a id="build-binaries-for-every-platform"></a>

### 📦 Compile binaries for every platform (`bun run release:build`)

One command builds every desktop app and every command-line tool for **macOS, Linux and Windows, on ARM and Intel**, as archives you can attach to a GitHub release. You need [Bun](https://bun.sh) and the internet the first time (Bun downloads one small runtime per platform, then caches it). Run it from a clone with `bun install` done.

**Building on Windows:** install Bun, then double-click [build.cmd](build.cmd). It restores locked dependencies, detects ARM64 or x64, and builds both the whole suite and standalone File Manager for your PC. No Bash, zip utility, Visual Studio or system execution-policy change is required. From PowerShell, `.\build.cmd -Target windows-x64-baseline -Jobs 2` builds for older x64 PCs instead. Outputs are under `release/` and `release/file-manager/`; extract the archive and run its `install.cmd`. Building a selected target leaves other platforms' archives intact.

```bash
bun run release:build                              # all platforms -> release/
bun run release:build -- --targets linux-arm64,windows-x64   # only some of them
bun run release:build -- --list                    # show every platform and what it needs
bun run release:build -- --mac-apps                # also the Mac .app files (needs a Mac)
bun run build:mac-apps                             # only the Mac .app files, each with its own icon
bun run release:file-manager                       # File Manager only: one zip per OS/CPU + a download page -> release/file-manager/
```

`release:file-manager` makes the downloads for a website (`bun run release:publish` then uploads everything to a GitHub Release and rewrites `index.html` so its buttons download from there): a macOS `.app` (with its icon, Apple silicon and Intel), Windows (x64, ARM64, older x64) and Linux (x86-64, ARM64, older x86-64), each in its own zip, plus `index.html` (one button per zip, highlights the right one for the visitor) and `SHA256SUMS.txt`. Upload the whole `release/file-manager/` folder. Build it on a Mac: the `.app` needs macOS tools.

**What you get** in `release/` (about 130 MB per platform, 37 MB for the command-line-only ones):

| File                                                   | For                                                                                 | Desktop apps |
| :----------------------------------------------------- | :---------------------------------------------------------------------------------- | :----------: |
| `bun-rad-studio-v<version>-macos-arm64.tar.gz`         | Apple silicon Macs                                                                  |     yes      |
| `…-macos-x64.tar.gz`                                   | Intel Macs                                                                          |     yes      |
| `…-linux-x64.tar.gz`, `…-linux-x64-baseline.tar.gz`    | 64-bit Intel/AMD Linux (baseline = CPUs from before 2013)                           |     yes      |
| `…-linux-arm64.tar.gz`                                 | 64-bit ARM Linux (Raspberry Pi OS 64-bit, Graviton …)                               |     yes      |
| `…-linux-x64-musl.tar.gz`, `…-linux-arm64-musl.tar.gz` | Alpine and other musl Linux                                                         |  tools only  |
| `…-windows-x64.zip`, `…-windows-x64-baseline.zip`      | 64-bit Windows 10/11                                                                |     yes      |
| `…-windows-arm64.zip`                                  | Windows 11 on ARM (native CLI tools; bundled baseline x64 runtime for desktop apps) |     yes      |
| `…-macos-arm64-apps-1of3.zip` …                        | the Mac `.app` bundles (with `--mac-apps`)                                          |     yes      |
| `SHA256SUMS.txt`, `RELEASE_NOTES.md`                   | checksums and a ready-made "which one do I pick" page                               |              |

Each archive holds the platform's Bun runtime, every app bundled to one file, the window library, the resources and a launcher per app (`bin/file-manager-studio`, `bin/fd-cli` …), so people can run it **without installing Bun or this project**. 32-bit processors are not offered (Bun does not support them).

**Publish it:**

```bash
gh release create "v$(bun -p 'require("./package.json").version')" release/*.tar.gz release/*.zip release/SHA256SUMS.txt -F release/RELEASE_NOTES.md
```

Change `version` in `package.json` first; it names every file.

**Using a download** (this is also in each archive's `README.txt`):

```bash
tar -xzf bun-rad-studio-v<version>-linux-arm64.tar.gz && cd bun-rad-studio-v<version>-linux-arm64
./bin/file-manager-studio          # a desktop app
./bin/fd-cli --help                # a command-line tool
sh install.sh                      # optional: put everything on your PATH and in the Linux applications menu
```

**Ubuntu 24.04+ sandbox fix (all Linux desktop apps):** if a native window crashes with `bwrap: setting up uid map: Permission denied` or `Failed to fully launch dbus-proxy`, run `sh install.sh --apparmor` in the extracted download. This uses sudo to validate and load an executable-specific AppArmor user-namespace permission: the suite's shared `runtime/bun` covers every app and child studio; the standalone File Manager download covers its own executable. AppArmor and WebKit's sandbox stay enabled. Rerun after moving the folder; remove with `sh install.sh --uninstall --apparmor`. Normal installation and CLI-only Alpine/musl downloads need no sudo or policy change. See [release installation details](docs/developer/releasing.md#linux-sandbox-permissions).

| Platform      | Needs                                                                                                                                                                                        |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS         | Nothing. For downloaded files run `xattr -dr com.apple.quarantine .` once (the apps are signed ad hoc, not notarized)                                                                        |
| Linux (glibc) | GTK 4 and WebKitGTK 6.0 for the desktop apps: `sudo apt install libgtk-4-1 libwebkitgtk-6.0-4` (Debian/Ubuntu 24.04+), `sudo dnf install gtk4 webkitgtk6.0` (Fedora)                         |
| Alpine / musl | `apk add libstdc++ libgcc` (command-line tools only)                                                                                                                                         |
| Windows       | The Microsoft WebView2 runtime (already part of Windows 11) and [Microsoft Visual C++ 2015-2022 Redistributable (x64)](https://aka.ms/vs/17/release/vc_redist.x64.exe) for the native window |

**One app as a single-file executable** (any Bun target, cross-compiled from any computer): Bun can also embed a program and its runtime into one file, for example the command-line tools:

```bash
bun build --compile --target=bun-linux-arm64 --outfile=dist/fd-cli cli_apps/fd_cli.ts
bun build --compile --target=bun-windows-x64 --outfile=dist/fd-cli.exe cli_apps/fd_cli.ts
```

Targets: `bun-darwin-arm64`, `bun-darwin-x64`, `bun-linux-x64`, `bun-linux-x64-baseline`, `bun-linux-arm64`, `bun-linux-x64-musl`, `bun-linux-arm64-musl`, `bun-windows-x64`, `bun-windows-x64-baseline`, `bun-windows-arm64`. Desktop apps also need their window library and `resources/` folder next to them, which is why the archives above are the recommended way to ship them. The [App Bundler Studio](docs/userguides/11_app_bundler_studio.md) (`bun run app:bundler`) wraps the single-file compile in a window.

What was verified (macOS and Linux ARM) and what was not (Intel, Windows), plus how it works inside: [Building releases](docs/developer/releasing.md).

### 🎨 Complete All-Controls Single-Form Theme Showcase (`bun run demo:themes`)

![Theme Showcase - Monokai Pro Single Form](screenshots/themes/monokai_pro.png)

---

## 📑 Table of Contents

- [🗂️ Featured: Codecaine File Manager](#codecaine-file-manager)
- [🌟 Highlights & Features](#highlights--features)
  - [🚀 Visual RAD Form Designer](#visual-rad-form-designer)
  - [🖼️ Native Window Management & Placement API](#native-window-management--placement-api)
  - [🗄️ MS Access & Delphi Data-Aware RAD Controls](#ms-access--delphi-data-aware-rad-controls)
  - [🎨 70+ Modern UI & RAD Controls](#70-modern-ui--rad-controls)
  - [🎨 Built-in Desktop Form Themes & Visual Gallery (178 Themes)](#built-in-desktop-form-themes--visual-gallery-178-themes)
  - [🛠️ High-Level Backend & Client Helper Utilities](#high-level-backend--client-helper-utilities)
  - [⚡ Auto-Generated Code & Multi-Target Exporters](#auto-generated-code--multi-target-exporters)
- [📦 Compile binaries for every platform](#build-binaries-for-every-platform)
- [💻 Installation & Quick Start](#installation--quick-start)
  - [Prerequisites](#prerequisites)
  - [Linux System Dependencies (`libwebkitgtk-6.0-4`)](#linux-system-dependencies-libwebkitgtk-60-4)
  - [1. Clone & Install Dependencies](#1-clone--install-dependencies)
  - [2. Launch RAD Studio](#2-launch-rad-studio)
  - [3. Run Interactive Feature Demos](#3-run-interactive-feature-demos)
- [⚡ 26 Enterprise Production Workstations & Utilities](#26-enterprise-production-workstations--utilities)
  - [📸 Application Visual Gallery & Screenshots](#application-visual-gallery--screenshots)
- [📦 Dist Build Process](#dist-build-process)
  - [Commands](#commands)
  - [`dist/` Output Structure](#dist-output-structure)
  - [Importing from `dist/` in Another Bun Project](#importing-from-dist-in-another-bun-project)
- [📦 Compiling Standalone macOS Binaries (.app) with Custom Icons](#-compiling-standalone-macos-binaries-app-with-custom-icons)
  - [Option 1: Native Single-File Executable via `build:binary`](#option-1-native-single-file-executable-via-buildbinary)
  - [Option 2: Full macOS `.app` Bundle with Custom Icons](#option-2-full-macos-app-bundle-with-custom-icons)
- [🎨 Declarative SimpleGUI Module (`simplegui`)](#-declarative-simplegui-module-simplegui)
  - [Key Features](#key-features)
- [📚 Documentation Reference: API.md vs. SIMPLEGUI_API.md](#documentation-reference-apimd-vs-simplegui_apimd)
  - [📖 Summary of API Files](#summary-of-api-files)
- [⌨️ Keyboard Shortcuts & Power Actions](#keyboard-shortcuts--power-actions)
- [📂 Project Structure](#project-structure)
- [🌟 Related RAD & GUI Ecosystem Projects](#related-rad--gui-ecosystem-projects)
- [💙 Support & Donations](#support--donations)
- [📄 License](#license)

---

<a id="highlights--features"></a>

## 🌟 Highlights & Features

<a id="visual-rad-form-designer"></a>

### 🚀 Visual RAD Form Designer

- **Interactive Canvas**: Drag, nudge, resize, and align components visually on a high-DPI scaled canvas with pixel rulers and smart grid snapping (8px, 16px, 4px, or off).
- **Delphi Anchors & Docking System**: Full support for component `Anchors` (`Top`, `Left`, `Right`, `Bottom`) and `Dock` modes (`None`, `Top`, `Bottom`, `Left`, `Right`, `Fill`) so forms dynamically reflow when resized.
- **Non-Visual Component Tray**: Visual bottom tray below the form canvas for non-visual RAD controls (`Timer`, `OpenFileDialog`, `SaveFileDialog`, `DBConnection`, `HTTPClient`, `Notification`) just like Borland Delphi and Lazarus.
- **Delphi Placement Mode**: Click any palette component to arm the placement crosshairs, then click anywhere on the canvas to place it at exact coordinates. Hold `Shift` while clicking to place multiple controls sequentially.
- **Marquee Multi-Selection**: Left-click and drag across the canvas background to marquee select groups of components.
- **Component Hierarchy & Tree**: View, filter, and select components in a real-time DOM hierarchy tree.

<a id="native-window-management--placement-api"></a>

### 🖼️ Native Window Management & Placement API

- **Native Fullscreen Mode & Startup**: Studios supporting fullscreen startup default to `{ fullscreen: true }`, with automatic CoreGraphics/Win32 screen resolution auto-fitting (`(0,0)` origin) and a promise-aware verification loop. Press **Right Option + /** to toggle native fullscreen, or use the app's fullscreen button. **Esc never exits fullscreen**; it remains available to dialogs, editors and games. **Right Option + ] / [** cycles forward/backward through the themes available in the app, and **Right Option + T** opens the app's theme gallery (or focuses its theme list). **Cmd + Q** quits a Mac desktop app even while typing or using a dialog.
- **Smart Minimize & Hide**: Press **<kbd>Cmd</kbd> + <kbd>M</kbd>** / **<kbd>Ctrl</kbd> + <kbd>M</kbd>** to minimize the window. If the application is in a native macOS fullscreen space, it automatically exits fullscreen before miniaturizing to the Dock. Press **<kbd>Cmd</kbd> + <kbd>H</kbd>** / **<kbd>Ctrl</kbd> + <kbd>H</kbd>** to hide the application window (`[NSApp hide:]`).
- **Stay On Top (Window Pinning)**: Click `📌 Pin: ON / OFF`, press **<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>T</kbd>** / **<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>T</kbd>**, or call `setAlwaysOnTop(true)` to float the application window above all other desktop applications (`NSFloatingWindowLevel`).
- **Window Placement & Centering API**: Position application windows anywhere on screen using `setWindowPosition(pos)`, press **<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd>** / **<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd>** to center, or use the `📍 Position` toolbar dropdown across 9 screen presets (`"center"`, `"upper_left"`, `"upper_right"`, `"top_center"`, `"bottom_left"`, `"bottom_right"`, `"bottom_center"`, `"center_left"`, `"center_right"`).
- **Guaranteed Process Termination**: Press **<kbd>Cmd</kbd> + <kbd>Q</kbd>** / **<kbd>Cmd</kbd> + <kbd>W</kbd>** (macOS) or **<kbd>Alt</kbd> + <kbd>F4</kbd>** / **<kbd>Ctrl</kbd> + <kbd>Q</kbd>** / **<kbd>Ctrl</kbd> + <kbd>W</kbd>** (Windows/Linux), or double-tap **<kbd>Alt</kbd>** to immediately close the window and cleanly exit the terminal process (`process.exit(0)`).

<a id="ms-access--delphi-data-aware-rad-controls"></a>

### 🗄️ MS Access & Delphi Data-Aware RAD Controls

- **Data-Aware Controls**: Access & Delphi style DB controls including `DBGrid` with sorting/paging, `DBNavigator` (First/Prev/Next/Last/Add/Delete/Post/Refresh), `DBInput`, and `DBDropdown` with live dataset field bindings.
- **1-Click Database CRUD Form Wizard**: Instant 1-click wizard button that auto-generates a complete, ready-to-run Customer Accounts Database CRUD layout.

<a id="70-modern-ui--rad-controls"></a>

### 🎨 70+ Modern UI & RAD Controls

- **Standard Controls**: Buttons, Labels, Single-Line Inputs, Password Inputs, Textareas, Checkboxes, Radio Buttons, Toggles/Switches, Sliders, Number Steppers, Color Wells, Date Pickers, and File Pickers.
- **Integrated Labeled Form Controls**: Form Field (`form_field`), Labeled Password (`form_password`), Labeled Textarea (`form_textarea`), Labeled Checkbox (`form_checkbox`), Labeled Radio (`form_radio`), Labeled Search Bar (`form_search`), Labeled Color Well (`form_color`), Labeled Time Picker (`form_time`), Labeled Stepper (`form_stepper`), Labeled Code Editor (`form_code`), Labeled File Drop Zone (`form_drop_zone`), Labeled Switch (`form_switch`), Labeled Slider (`form_slider`), Labeled Number (`form_number`), Labeled Date (`form_date`), Labeled Dropdown (`form_dropdown`), Labeled Link (`form_link`), and Labeled Progress (`form_progress`).
- **Desktop Application UI Controls**: Tab Container (`tabs`), Action Toolbar (`tool_bar`), Window Status Bar (`status_bar`), Split View Panel (`split_pane`), Pagination Bar (`pagination`), Command Palette Search (`command_palette`), Icon Toggle Button (`toggle_button`), Property Inspector Grid (`property_grid`), Popup Context Menu (`popup_menu`), Month Calendar View (`calendar_view`), Color Palette Swatch (`color_swatch`), File Path Location Bar (`file_path_bar`), Kanban Task Board (`kanban_board`), Keyboard Shortcut Recorder (`shortcut_recorder`), Split Action Button (`split_button`), Sparkline Data Table (`sparkline_table`), KPI Metric Comparison (`metric_comparison`), Activity Feed Stream (`activity_feed`), and Workspace Tab Bar (`file_tree_tabs`).
- **Advanced Modern Controls**: Segmented Control (`segmented_control`), Directory Tree Explorer (`tree_view`), Stacked User Profile Avatars (`avatar_group`), Executive KPI Stat Card with SVG Sparkline (`stat_chart`), Collapsible Accordion Panel (`accordion`), Step Navigation Breadcrumbs (`breadcrumb`), Step Activity Timeline (`timeline`), Floating Notification Toast Alert (`toast_card`), Precision Clock Time Picker (`time_picker`), and Searchable Combobox (`rich_select`).
- **Data & Non-Visual Controls**: DB Grid, DB Navigator, DB Field, DB Lookup, Timer, File Dialogs, DB Connection, REST HTTP Client, Notification.
- **Containers & Layout**: Group Box Panels, Data Tables, and Horizontal Dividers.
- **Form Presets & Templates**: Includes pre-built templates for Customer Registration, Auth Login, Executive Analytics Dashboard, User Profile, Data CRUD Manager, Help Desk Support Tickets, REST API Tester, Media Player, and E-Commerce Checkout.

<a id="built-in-desktop-form-themes--visual-gallery-178-themes"></a>

### 🎨 Built-in Desktop Form Themes & Visual Gallery (178 Themes)

Bun RAD Studio and SimpleGUI feature **178 named built-in desktop UI themes** (the File Manager and the theme pickers list 180: these 178 plus _Default Dark_ and _Default Light_) covering signature developer aesthetics, modern operating system environments (macOS Sonoma, Windows 11 Fluent Acrylic & Mica, Ubuntu Yaru, GNOME Libadwaita, Linux Mint Cinnamon, System76 Pop!\_OS, Fedora Workstation), popular syntax themes (Monokai Pro, Tokyo Night, One Dark Pro, Gruvbox, Rosé Pine, Everforest, Kanagawa, Dracula, Nord, Catppuccin), and authentic nostalgic retro platforms (Windows 95, Commodore 64, Amiga, Macintosh System 7, Game Boy, Matrix Phosphor, Amber CRT, Synthwave '84, NeXTSTEP, Mac OS X Aqua, Hot Dog Stand, PlayStation 1994), rare and beloved systems (BeOS, OS/2 Warp, Solaris CDE, SGI IRIX, Palm OS, Zune, Windows Phone and more), and 35 futuristic special-effects themes with glass, glow and motion.

> [!TIP]
>
> ### 🖼️ Complete Visual Gallery & Theme Catalog in `docs/THEMES.md`
>
> **Instead of listing all 178 themes and screenshots here, the complete visual catalog, side-by-side screenshots, color hex codes, and quick launch commands are thoroughly documented in:**
> 👉 **[🖼️ View the Complete Theme Visual Gallery in docs/THEMES.md](docs/THEMES.md)**

Every theme automatically harmonizes:

- Form canvas backgrounds and typography foregrounds
- Inset input backgrounds, focus rings, and selection accents
- Card, panel, and groupbox container borders and background tints
- Primary action button contrast (auto-calculated black or white text based on accent luminance)
- Dropdown select chevron arrows and option menus
- Data table headers, alternate zebra row shading, and hover highlights
- Sliders, range thumbs, progress meters, and status badge colorways

#### ⚡ Interactive All-Controls Theme Studio (`bun run demo:themes`)

Test and preview every theme interactively with all 30+ controls on a single unified form:

```bash
# Launch interactive theme studio with live dropdown switcher:
bun run demo:themes

# Or launch directly with a specific theme:
bun run demos/23_all_themes_all_controls_showcase.ts tokyo_night
bun run demos/23_all_themes_all_controls_showcase.ts win95
bun run demos/23_all_themes_all_controls_showcase.ts gruvbox_dark
bun run demos/23_all_themes_all_controls_showcase.ts ubuntu_dark
```

#### 🎨 Built-in Theme Categories Overview (178 Themes)

> The categories below add up to 117 of the 178 themes. The complete list is in [docs/THEMES.md](docs/THEMES.md).

| Category                                | Count | Highlight Themes                                                                                                                                                                                                   | Vibe & Aesthetic                                                                                                                                                        |
| :-------------------------------------- | :---: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **🌟 Signature Brand**                  |   1   | `codefreelance`                                                                                                                                                                                                    | Official obsidian canvas (`#050505`), neon emerald & purple accents                                                                                                     |
| **🍏 Modern macOS & Apple**             |   9   | `apple_dark`, `apple_light`, `sonoma_emerald`, `ventura_amber`, `apple_sunset`, `midnight`                                                                                                                         | Clean Cupertino glass, vibrant dark mode, and Mojave sunsets                                                                                                            |
| **🚀 Windows 11 Fluent**                |   2   | `win11_slate`, `win11_light`                                                                                                                                                                                       | Fluent Acrylic dark slate and crisp Mica light desktop styling                                                                                                          |
| **🐧 Modern Linux Desktops**            |   7   | `ubuntu_dark`, `ubuntu_light`, `adwaita_dark`, `adwaita_light`, `linux_mint`, `pop_os`, `fedora_dark`                                                                                                              | Canonical Yaru aubergine & orange, GNOME Libadwaita, Mint Cinnamon, Pop!\_OS COSMIC, and Fedora Workstation                                                             |
| **💻 IDE & Syntax Favorites**           |  16   | `monokai_pro`, `tokyo_night`, `one_dark_pro`, `gruvbox_dark`, `rose_pine`, `everforest`, `kanagawa`, `cobalt2`, `catppuccin`, `nord`, `dracula`                                                                    | Iconic developer editor themes with tuned syntax token contrast                                                                                                         |
| **🐧 Linux Distros & Desktops**         |  28   | `debian_dark`, `arch_dark`, `kali_dark`, `kde_breeze_dark`, `rhel_dark`, `nixos_dark`, `arc_dark`, `elementary_light`                                                                                              | One theme per major distribution, desktop environment and popular GTK theme                                                                                             |
| **🪟 Windows Versions**                 |  11   | `win31`, `win98`, `winxp_luna`, `vista_aero`, `win7_aero`, `win10_dark`, `windows_high_contrast`                                                                                                                   | Windows 3.1 to Windows 10, Terminal and High Contrast                                                                                                                   |
| **🍎 macOS Versions**                   |   7   | `mac_os_9`, `snow_leopard`, `yosemite`, `big_sur`, `monterey_light`, `sequoia_dark`, `tahoe_glass`                                                                                                                 | Mac OS 9 Platinum to macOS Tahoe                                                                                                                                        |
| **🌌 Futuristic (glass, glow, motion)** |  12   | `cyberpunk_hologram`, `neon_hud`, `quantum_obsidian`, `deep_space`, `liquid_metal`, `titanium_aurora`, `liquid_metal_light`, `neo_tokyo_dark`, `synthetic_solar`, `neo_tokyo_day`, `aurora_glass`, `plasma_violet` | Translucent glass, neon and bioluminescent edges, brushed metal, and a compositor-only motion layer that respects reduced motion ([guide](docs/developer/fx-themes.md)) |
| **🕹️ Retro & Nostalgic Computing**      |  10   | `win95`, `gameboy`, `c64`, `mac_classic`, `amber_crt`, `matrix`, `synthwave`, `amiga`, `nextstep`, `mac_os_aqua`, `hotdog_stand`, `playstation`                                                                    | Authentic Windows 95 3D bevels, 1989 Game Boy DMG-01, Commodore 64, Matrix digital rain, and Synthwave neon                                                             |
| **🚀 AAA Studio & Cloud Dark**          |  14   | `raycast_dark`, `linear_dark`, `vercel_dark`, `unreal_engine`, `arc_velvet`, `abyss`, `night_city`, `horizon`, `tailwind_dark`, `supabase`, `oled_black`                                                           | Sleek dark-mode surfaces for modern engineering tools and cloud consoles                                                                                                |

👉 **[🖼️ View the Theme Screenshots, Hex Palettes & Details in docs/THEMES.md →](docs/THEMES.md)**

#### 💻 How to Use Themes in SimpleGUI

```typescript
import { simplegui } from "bun_rad_studio";

// Option A: Set theme on window initialization
const win = simplegui.createWindow("My Application", 900, 600, {
  theme: "monokai_pro", // or "tokyo_night", "one_dark_pro", "gruvbox_dark", "win95", etc.
});

// Option B: Add a 1-line interactive theme selector to your toolbar
win.addThemeSelector("dd_theme", "Theme:");

// Option C: Programmatically switch active theme at runtime
win.setTheme("tokyo_night");
```

<a id="high-level-backend--client-helper-utilities"></a>

### 🛠️ High-Level Backend & Client Helper Utilities

Programmatically interact with and control form state from Bun TypeScript or client scripts:

- `getControlValue(id)` / `setControlText(id, text)` / `setControlValue(id, value)` / `setControlHtml(id, html)`
- `setControlEnabled(id, enabled)` / `setControlVisible(id, visible)`
- `setSegmentedSelected(id, text)` / `setStatChart(id, opts)` / `setToast(id, title, msg, alertType)`
- `setTimePickerValue(id, timeStr)` / `setAccordionOpen(id, open)` / `setTimelineSteps(id, stepsCSV)`
- `setBreadcrumbs(id, crumbsCSV)` / `setTreeNodes(id, nodesCSV)` / `setAvatarGroup(id, avatarsCSV)` / `setRichSelectText(id, text)`
- `setTabsActive(id, tabName)` / `setStatusBarText(id, text)` / `setPaginationPage(id, pageNum)` / `setToggleButtonState(id, active, labelText)`
- `setPropertyGridData(id, properties)` / `setPopupMenuItems(id, itemsCSV)` / `setCalendarDate(id, dateStr)` / `setColorSwatchColor(id, hex)` / `setFilePathBarPath(id, pathStr)`
- `setKanbanColumns(id, colsCSV)` / `setShortcutRecorderValue(id, shortcutStr)` / `setSplitButtonAction(id, text)` / `setSparklineTableData(id, rowsCSV)` / `setMetricComparison(id, title, val, target, change)` / `setActivityFeedItems(id, itemsCSV)` / `setWorkspaceTabs(id, filesCSV)`
- `setAlwaysOnTop(onTop)` / `setWindowPosition(pos)` / `quitApp()`

<a id="auto-generated-code--multi-target-exporters"></a>

### ⚡ Auto-Generated Code & Multi-Target Exporters

- **Live Bun TypeScript Exporter**: Real-time auto-generated Bun + `webview-bun` TypeScript code (`index.ts`) complete with typed backend method bindings (`wv.bind(...)`).
- **React + Tailwind Exporter**: Export modern React TSX component code styled with Tailwind CSS.
- **Vue 3 SFC Exporter**: Export Vue 3 Single File Components (`.vue`) using `<script setup>`.
- **Python CustomTkinter Exporter**: Export standalone executable Python GUI desktop app code.
- **Standalone HTML5 Export**: Export clean, responsive HTML5 + CSS standalone web templates.
- **1-Click App Exporter**: Export a complete, runnable Bun project folder to disk (`/exported_project`).

---

<a id="installation--quick-start"></a>

## 💻 Installation & Quick Start

<a id="prerequisites"></a>

### Prerequisites

**To run from source (development)**

| You need              | Notes                                                                                                                                                         |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Bun](https://bun.sh) | The tests and builds in this repository were run with Bun 1.4.2. Older versions were not tried, so the minimum version is not claimed.                        |
| `bun install`         | Installs the dependencies in `package.json`, including the native window library (`webview-bun`).                                                             |
| macOS                 | Nothing else.                                                                                                                                                 |
| Windows               | The Microsoft WebView2 runtime (part of Windows 11) and Microsoft Visual C++ 2015-2022 Redistributable (x64). See the Windows runtime note below.             |
| Linux                 | GTK 4 and WebKitGTK 6.0 (`libgtk-4-1` and `libwebkitgtk-6.0-4` on Debian and Ubuntu 24.04+). Older distributions that only have WebKitGTK 4.x were not tried. |

**To run a download (packaged runtime)**: Bun is already inside the download, so you do not install it. The desktop apps need what the table under _Using a download_ (above) lists (nothing on macOS; GTK 4 + WebKitGTK 6.0 on Linux; WebView2 + Visual C++ x64 runtime on Windows); the command-line tools need nothing but, on Alpine, `libstdc++` and `libgcc`. The File Manager opens in the default browser if its native window is unavailable; standalone Windows/Linux downloads save startup errors in `~/.bun_rad_studio/file-manager-startup.log` (`%USERPROFILE%` on Windows). The File Manager's _Convert and process_ tool uses helper programs (ffmpeg, ImageMagick, pandoc and so on) that it offers to install the first time you need them; they are not part of a download.

#### Which platforms have been tested

Labels mean: **Tested** = started and checked by hand or by the automated tests; **Partially tested** = some programs were started, not all; **Untested** = built or written, but no program from it was started. Nothing here is a promise for platforms marked untested. Details and dates are in [Building releases](docs/developer/releasing.md#what-was-verified) and the [File Manager guide](docs/userguides/43_file_manager.md#what-was-verified-and-what-was-not).

| Platform                                  | Status                                                           | Evidence                                                                                                                                                                                                                                                     |
| :---------------------------------------- | :--------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS Apple Silicon (arm64)               | **Tested**                                                       | The automated test suite (thousands of tests) runs here on every change; all 65 Mac apps were built, signed and started; the File Manager was used by hand.                                                                                                  |
| macOS Intel (x64)                         | **Untested**                                                     | Cross-built; no program from it was started.                                                                                                                                                                                                                 |
| Linux arm64 (glibc)                       | **Partially tested**                                             | Unpacked in an Ubuntu 24.04 arm64 container: the command-line tools ran, and the File Manager and Calculator opened a real WebKitGTK window under Xvfb. The other apps were not started.                                                                     |
| Linux x64 (glibc and baseline)            | **Untested** for the downloads                                   | Earlier notes say running from source worked on Ubuntu and Kali under Parallels; the CPU type was not recorded and it was not repeated for this release.                                                                                                     |
| Alpine / musl                             | **Partially tested**                                             | arm64 command-line tools ran in an Alpine 3.20 container. x64 musl is untested. Desktop apps are not provided.                                                                                                                                               |
| Windows 10/11 x64, x64 baseline and ARM64 | **Untested** for the downloads; **partially tested** from source | The downloads were never started. Running from source with `run.cmd` has been used by people on Windows, and a launcher bug found that way (`run.cmd -Gui` opening the designer) was fixed in 1.1.0 and covered only by text checks, not by running Windows. |
| File Manager on Windows and Linux         | **Untested** by hand                                             | Their clipboard, Quick Look, terminal and "open with" code paths have unit tests that simulate the platform, but were not run on those systems.                                                                                                              |

#### Implemented, and not yet

Everything described in this README and the user guides is implemented unless it is listed here as not built: two-way or background folder synchronization and _mirror_ (deleting) modes, a visual editor for automation chains, custom shell-command steps in Actions, reopening individual Code-tab files from a Project, Undo that survives closing the app, and running the desktop apps' downloads on Windows and Intel Macs with evidence. If a feature seems missing, check the [File Manager guide's Limits](docs/userguides/43_file_manager.md#limits).

#### 🪟 Windows Runtime Note (ARM64 / x64 compatibility)

On Windows, the native webview layer must match the machine architecture exactly. If you see a native load error such as `ERR_DLOPEN_FAILED`, `libwebview.dll` not loading, or a missing `WebView2Loader.dll`, the issue is usually not the app code itself but a mismatch between:

- the Bun runtime architecture (`x64` vs `arm64`)
- the bundled native `webview-bun` DLL
- the installed Microsoft Edge WebView2 runtime
- a stale `WEBVIEW_PATH` environment variable

The project includes a repair script at [scripts/fix_windows_webview_runtime.ts](scripts/fix_windows_webview_runtime.ts) that searches for the WebView2 loader and copies it into the expected build folder. There are also helper bundles for both architectures:

- [windows-x64/readme.md](windows-x64/readme.md) for standard Windows x64 machines
- [windows-arm/readme.md](windows-arm/readme.md) for Windows ARM64 devices

### 🪟 Universal Windows Runner (`run.ps1` & `run.cmd`)

For Windows users, we provide a **Universal Runner** that auto-detects system architecture (x64 / ARM64), locates Bun, automatically verifies or installs `WebView2Loader.dll`, and lets you run **any application, demo, or CLI tool** with zero friction:

```powershell
# 1. Interactive Menu (browse, search, and run everything):
.\run.ps1
# or simply in Command Prompt / PowerShell:
run

# 2. Run Any Application Directly by Name or Alias:
.\run.ps1 calculator         # Universal Calculator & STEM Studio
.\run.ps1 pacman             # Codecaine CyberChomp Arcade
.\run.ps1 pong               # Codecaine Neon Cyber Paddle
.\run.ps1 connect4           # Codecaine Cyberpunk QuadLink 4
.\run.ps1 devtools           # DevTools & OmniTool Studio
.\run.ps1 db                 # Unified Database Studio (SQLite & Redis)

# 3. Run Any Showcase Demo (01 - 25) by Number or Name:
.\run.ps1 23                 # Universal 42 Themes & Controls Showcase
.\run.ps1 05                 # CRUD Task Table & State Management
.\run.ps1 ide                # File Explorer Mini IDE Template
.\run.ps1 crud               # CRUD Task Table

# 4. Open Launcher Studio Pro (Full Desktop Workstation GUI):
.\run.ps1 -Gui

# 5. List All Available Items in the Workspace Catalog:
.\run.ps1 -List

# 6. Search for Apps or Demos:
.\run.ps1 -Search game
```

You can also use npm / bun scripts:

```powershell
bun run win          # Interactive menu
bun run win:list     # Catalog list
bun run win:gui      # Open Launcher Studio GUI
```

Architecture-specific helper scripts in `windows-x64\` and `windows-arm\` also support all arguments:

```powershell
# Standard Windows x64 (runs demo 23 by default, or any app/demo specified):
powershell -ExecutionPolicy Bypass -File .\windows-x64\run-demo-x64.ps1
powershell -ExecutionPolicy Bypass -File .\windows-x64\run-demo-x64.ps1 calculator

# Windows ARM64 (Surface Pro, Qualcomm Snapdragon X Elite, Dev Kit):
powershell -ExecutionPolicy Bypass -File .\windows-arm\run-demo-arm.ps1
powershell -ExecutionPolicy Bypass -File .\windows-arm\run-demo-arm.ps1 pacman
```

> [!TIP]
> **PowerShell Execution Policy**: If Windows displays `running scripts is disabled on this system`, run this once in PowerShell:
>
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force
> ```
>
> Or invoke via [run.cmd](run.cmd) (`.\run.cmd pacman`), which automatically bypasses execution policy restrictions.

> [!IMPORTANT]
> **Windows ARM64 Support (Snapdragon X Elite / Surface Pro)**: The native webview library (`libwebview.dll`) in `webview-bun` targets x86_64. Attempting to load an x64 DLL in native ARM64 Bun results in `error code 193 (ERR_DLOPEN_FAILED)`.
>
> The universal runner (`run.ps1`) detects ARM64 hardware automatically, locates or downloads an official x64 Bun runtime into `%LOCALAPPDATA%\bun-x64`, and runs it seamlessly under Windows 11's built-in x64 emulation layer (Prism)—requiring zero manual configuration!

<a id="linux-system-dependencies-libwebkitgtk-60-4"></a>

#### 🐧 Linux System Dependencies (`libwebkitgtk-6.0-4`)

When running the application directly from source with Bun (`bun start`, `bun run index.ts`, or any demo script) on Debian/Ubuntu-based distributions, `libwebkitgtk-6.0-4` is required for the webview window to initialize:

```bash
sudo apt install libwebkitgtk-6.0-4
```

> [!NOTE]
> **Tested**: earlier notes say running from source worked on **Ubuntu** and **Kali Linux** in Parallels Desktop (not repeated for this release; see the platform table above).
>
> **Compiled programs**: a compiled _command-line_ tool does not need the WebKit library. A compiled _desktop_ app still opens its window through the native window library, so on Linux it needs GTK 4 and WebKitGTK 6.0 as well; the release table above says so, and the Linux arm64 check that opened a window had those libraries installed. An older note here claimed otherwise and was not backed by a test, so it was removed.
>
> **🚀 Slow Linux Machine & Arcade Game Performance Tip (Brave / Chrome)**: On slower Linux machines, virtual machines, or systems where `libwebkitgtk-6.0-4` falls back to software rendering, **Chromium-based browsers (Brave, Google Chrome, Chromium, Edge, Vivaldi)** run the 24 Codecaine Arcade games and Canvas 2D shaders significantly faster than the native WebKitGTK window. Run any game or the File Manager with `--server` (for example `./codecaine-file-manager --server`, `bun run app:files --server`, or `bun run applications/pacman_studio.ts --server`) and open the printed `http://127.0.0.1:<port>` URL in **Brave** or **Chrome** for smooth 60fps hardware-accelerated Canvas 2D graphics and low-latency Web Audio. You can also press **`Alt+G`** inside any game to open the **Game Master FX HUD** and toggle off CRT Scanlines or Cabinet Glow on low-spec hardware.

<a id="1-clone--install-dependencies"></a>

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/codecaine-zz/bun_rad_studio.git
cd bun_rad_studio
bun install
```

<a id="2-launch-rad-studio"></a>

### 2. Launch RAD Studio & Workstations

```bash
# ⚡ A. Quick Launch Any Tool via Launcher Studio Pro:
bun run app:launcher

# 🚀 B. Launch the Visual RAD IDE Designer:
bun run index.ts
# or
bun start
```

<a id="3-run-interactive-feature-demos"></a>

### 3. Run Interactive Feature Demos

Explore pre-built executable demo applications demonstrating controls, events, dynamic helper functions, and the Declarative SimpleGUI engine:

| Demo Script                                                                                          | NPM Command                                | Description                                                                                                                             |
| :--------------------------------------------------------------------------------------------------- | :----------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
| **[demos/01_standard_controls.ts](demos/01_standard_controls.ts)**                                   | `bun run demo:standard`                    | Standard UI controls, `onClick`/`onChange` events, input validation, and control locking.                                               |
| **[demos/02_advanced_modern_controls.ts](demos/02_advanced_modern_controls.ts)**                     | `bun run demo:modern`                      | 10 modern visual controls & helper wrappers (Segmented, Stat Chart, Toast, Timeline, Tree View).                                        |
| **[demos/03_data_and_non_visual.ts](demos/03_data_and_non_visual.ts)**                               | `bun run demo:data`                        | Data-Aware `DBGrid`, `DBNavigator`, non-visual `Timer` component (1000ms ticks), and Code View.                                         |
| **[demos/04_window_placement_and_pin.ts](demos/04_window_placement_and_pin.ts)**                     | `bun run demo:window`                      | Native Window Placement API (9 screen presets), Always On Top pinning, and Fullscreen.                                                  |
| **[demos/05_crud_todo_table.ts](demos/05_crud_todo_table.ts)**                                       | `bun run demo:table` / `bun run demo:crud` | Dynamic Table Control Studio (Add/Remove Rows & Columns, Filtering, Sorting, Payroll Stats).                                            |
| **[demos/06_timer_control_studio.ts](demos/06_timer_control_studio.ts)**                             | `bun run demo:timer`                       | Non-Visual Timer Control Studio (onTimer tick loops, Clock, Telemetry Gauges, Countdown).                                               |
| **[demos/07_labeled_form_and_desktop_controls.ts](demos/07_labeled_form_and_desktop_controls.ts)**   | `bun run demo:desktop`                     | Labeled Form Controls (`form_field`, `form_password`) & Desktop Application UI Controls Studio.                                         |
| **[demos/08_analytics_dashboard_template.ts](demos/08_analytics_dashboard_template.ts)**             | `bun run demo:dashboard`                   | Executive Analytics Dashboard Template (Metric KPI Cards, Stat Charts, Alert Banners).                                                  |
| **[demos/09_file_explorer_ide_template.ts](demos/09_file_explorer_ide_template.ts)**                 | `bun run demo:ide`                         | Developer File Explorer & IDE Studio Template (Tree View, Workspace Tabs, Code View).                                                   |
| **[demos/10_db_studio_query_editor_template.ts](demos/10_db_studio_query_editor_template.ts)**       | `bun run demo:db`                          | Database Studio & Query Editor Template (DB Navigator, DB-bound Data Grids, SQL View).                                                  |
| **[demos/11_app_settings_preferences_template.ts](demos/11_app_settings_preferences_template.ts)**   | `bun run demo:settings`                    | Desktop Application Settings & Preferences Template (Tabs, Toggles, Sliders, Time Pickers).                                             |
| **[demos/12_advanced_desktop_app_controls.ts](demos/12_advanced_desktop_app_controls.ts)**           | `bun run demo:app_controls`                | Additional 5 Desktop Application Controls Studio (Property Grid, Popup Menu, Calendar View).                                            |
| **[demos/13_productivity_controls_studio.ts](demos/13_productivity_controls_studio.ts)**             | `bun run demo:productivity`                | Modern Productivity UI Controls Studio (Kanban Board, Hotkeys, Split Button, Sparklines).                                               |
| **[demos/14_simplegui_fluent_form_demo.ts](demos/14_simplegui_fluent_form_demo.ts)**                 | `bun run demo:simplegui`                   | Declarative SimpleGUI Fluent Form Demo with method chaining and interactive events.                                                     |
| **[demos/15_simplegui_all_controls_showcase.ts](demos/15_simplegui_all_controls_showcase.ts)**       | `bun run demo:simplegui_all`               | Comprehensive SimpleGUI All-Controls Showcase across standard, labeled, and dashboard widgets.                                          |
| **[demos/16_simplegui_parity_api_demo.ts](demos/16_simplegui_parity_api_demo.ts)**                   | `bun run demo:parity`                      | `vlang_simplegui` 100% API Parity showcase (`new_simple_window`, `add_input`, OS directories).                                          |
| **[demos/17_simplegui_layout_types_showcase.ts](demos/17_simplegui_layout_types_showcase.ts)**       | `bun run demo:layouts`                     | SimpleGUI Layout Showcase (Rows, Grids, Cards, Absolute Positioning, and Resizing).                                                     |
| **[demos/18_simplegui_ergonomics_demo.ts](demos/18_simplegui_ergonomics_demo.ts)**                   | `bun run demo:ergonomics`                  | SimpleGUI Ergonomics & Shortcuts API Showcase (Batch ops, value modifiers, JSON persistence).                                           |
| **[demos/19_state_persistence_and_binding_demo.ts](demos/19_state_persistence_and_binding_demo.ts)** | `bun run demo:persistence`                 | State Persistence & Two-Way Binding Showcase (Auto-save form state, custom storage).                                                    |
| **[demos/20_codefreelance_theme_demo.ts](demos/20_codefreelance_theme_demo.ts)**                     | `bun run demo:codefreelance`               | Official CodeFreelance Obsidian & Emerald Theme Demonstration.                                                                          |
| **[demos/21_vlang_parity_controls_showcase.ts](demos/21_vlang_parity_controls_showcase.ts)**         | `bun run demo:vlang_parity`                | Extended VLang Parity Visual Controls & NAMED/NAMELESS shorthand helpers.                                                               |
| **[demos/22_context_menu_and_menu_demo.ts](demos/22_context_menu_and_menu_demo.ts)**                 | `bun run demo:menu`                        | Native Application Menu Bar & Right-Click Context Menu Engine Showcase.                                                                 |
| **[demos/23_all_themes_all_controls_showcase.ts](demos/23_all_themes_all_controls_showcase.ts)**     | `bun run demo:themes`                      | Complete Themes & All Controls Studio: renders all 30+ controls on a single unified form with runtime theme switching across 42 themes. |

```bash
# Run any demo directly with Bun:
bun run demo:productivity
bun run demo:ergonomics
bun run demo:simplegui
```

---

<a id="26-enterprise-production-workstations--utilities"></a>
<a id="enterprise-applications"></a>

## ⚡ 39 Enterprise Production Workstations & Utilities

> **Databases:** the SQLite, MySQL and Postgres studios share a **Database Workbench** (🧰 button, or `bun run src/db/workbench_server.ts`) with keychain-stored credentials, read-only/production safeguards and conflict-safe row editing. See [docs/databases/workbench.md](docs/databases/workbench.md); tests: [docs/testing/database-tests.md](docs/testing/database-tests.md).

In addition to RAD form design and UI demos, Bun RAD Studio provides a comprehensive suite of **39 production-grade developer desktop workstations and arcade games** engineered with zero Homebrew/external binary reliance. Each application includes detailed documentation in the [User Guides Directory](docs/userguides/README.md).

|   #    | Application                                | User Guide                                                                 | Focus & Capabilities                                                                                                                                                                                                                                        | Launch Command                 |
| :----: | :----------------------------------------- | :------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------- |
| **01** | **SQLite Studio Pro**                      | [User Guide](docs/userguides/01_sqlite_studio.md)                          | Full desktop-database workflow: live totals row, quick filter bar, report generator, backup/dump, QBE designer with cardinality badges.                                                                                                                     | `bun run app:sqlite`           |
| **02** | **System & Package Workstation**           | [User Guide](docs/userguides/02_system_package_studio.md)                  | Hardware telemetry (RAM/CPUs/Uptime), Bun global cache analysis, npm/bun registry search.                                                                                                                                                                   | `bun run app:system`           |
| **03** | **Task Watcher Studio**                    | [User Guide](docs/userguides/03_task_watcher_studio.md)                    | Native `fs.watch` event pipeline, extension filters, ignore rules, continuous build console.                                                                                                                                                                | `bun run app:watcher`          |
| **04** | **JSON Query Studio Pro**                  | [User Guide](docs/userguides/04_json_query_studio.md)                      | High-throughput JSON query engine, nested selectors, key projections, live query telemetry.                                                                                                                                                                 | `bun run app:json`             |
| **05** | **DevTools Studio Pro**                    | [User Guide](docs/userguides/05_devtools_studio.md)                        | 6-in-1 suite: Ripgrep code search, Fd file tree finder, Sd regex replace, Watcher, Trash, JQ.                                                                                                                                                               | `bun run app:devtools`         |
| **06** | **Process Monitor Studio**                 | [User Guide](docs/userguides/06_process_monitor_studio.md)                 | macOS Activity Monitor inspection, PID search, CPU/RSS memory consumption, signal dispatch.                                                                                                                                                                 | `bun run app:process`          |
| **07** | **API Studio Pro**                         | [User Guide](docs/userguides/07_api_studio.md)                             | HTTP/REST client (GET/POST/PUT/DELETE/PATCH), Bearer/Basic/ApiKey auth, cURL generator.                                                                                                                                                                     | `bun run app:api`              |
| **08** | **Data Converter Studio Pro**              | [User Guide](docs/userguides/08_data_converter_studio.md)                  | Enterprise multi-format transformer across CSV, TSV, JSON, ndjson, YAML, TOML, XML, SQL, and Markdown with undo, paste, and file import.                                                                                                                    | `bun run app:convert`          |
| **09** | **Crypto Studio Pro**                      | [User Guide](docs/userguides/09_crypto_studio.md)                          | SHA-256/512, MD5, HMAC, AES-256-GCM encryption/decryption, JWT decoder, password entropy.                                                                                                                                                                   | `bun run app:crypto`           |
| **10** | **Regex Studio Pro**                       | [User Guide](docs/userguides/10_regex_studio.md)                           | Live regular expression tester, capture groups table, substitution preview, TypeScript export.                                                                                                                                                              | `bun run app:regex`            |
| **11** | **App Bundler Studio**                     | [User Guide](docs/userguides/11_app_bundler_studio.md)                     | Standalone binary compiler via `bun build --compile`, cross-platform targets, macOS `.app`.                                                                                                                                                                 | `bun run app:bundler`          |
| **12** | **Network Forensics Studio**               | [User Guide](docs/userguides/12_network_forensics_studio.md)               | TCP socket port scanner (`node:net`), DNS records lookup (`A/AAAA/MX/TXT/NS`), HTTP TTFB.                                                                                                                                                                   | `bun run app:network`          |
| **13** | **Git Workbench Pro**                      | [User Guide](docs/userguides/13_git_workbench_studio.md)                   | Working tree status, visual diff viewer (`git diff / --staged`), commit log, stage, commit.                                                                                                                                                                 | `bun run app:git`              |
| **14** | **Markdown Studio Pro**                    | [User Guide](docs/userguides/14_markdown_studio.md)                        | Split-pane Markdown editor, instant live HTML preview, reading stats, standalone HTML export.                                                                                                                                                               | `bun run app:markdown`         |
| **15** | **Color & Design Token Studio**            | [User Guide](docs/userguides/15_color_token_studio.md)                     | HEX/RGB/HSL converter, WCAG 2.1 AA/AAA contrast auditor, 50–950 tonal scale, token export.                                                                                                                                                                  | `bun run app:color`            |
| **16** | **Environment Vault Studio**               | [User Guide](docs/userguides/16_environment_vault_studio.md)               | `.env` parser & validator, secret key detection & masking, diff against `.env.example`.                                                                                                                                                                     | `bun run app:env`              |
| **17** | **Fd Studio Pro**                          | [User Guide](docs/userguides/17_fd_studio.md)                              | Native Bun ultra-fast filesystem search (`fd-find` replacement), regex/glob filters, GUI file operations (new/rename/duplicate/chmod/undo), batch rename with preview, content search, duplicate finder, Rip safe burial quarantine & recovery, batch exec. | `bun run app:fd`               |
| **18** | **Rip Studio Pro**                         | [User Guide](docs/userguides/18_rip_studio.md)                             | Safe & ergonomic alternative to `rm`, graveyard quarantine, instant undo restoration, pre-deletion inspect.                                                                                                                                                 | `bun run app:rip`              |
| **19** | **Sd Studio Pro**                          | [User Guide](docs/userguides/19_sd_studio.md)                              | Intuitive find & replace (`sed` alternative) with live unified diffs, regex capture groups, and backup files.                                                                                                                                               | `bun run app:sd`               |
| **20** | **Procs Monitor Studio Pro**               | [User Guide](docs/userguides/20_procs_studio.md)                           | Modern `ps` replacement with live process table, CPU/Memory telemetry, listening TCP ports, signal control, and tree view.                                                                                                                                  | `bun run app:procs`            |
| **21** | **Watchexec Studio Pro**                   | [User Guide](docs/userguides/21_watchexec_studio.md)                       | Continuous file watcher and command runner with debounce, pattern filters, ignore rules, and streaming console.                                                                                                                                             | `bun run app:watchexec`        |
| **22** | **Tokei Studio Pro**                       | [User Guide](docs/userguides/22_tokei_studio.md)                           | Fast code & LOC counter across 50+ languages with comment ratios, per-file breakdown, Markdown and JSON export.                                                                                                                                             | `bun run app:tokei`            |
| **23** | **Gdu Disk Studio Pro**                    | [User Guide](docs/userguides/23_gdu_studio.md)                             | Fast disk usage analyzer and mounted disk explorer with visual proportion bars, directory drill-down, and cleanup.                                                                                                                                          | `bun run app:gdu`              |
| **24** | **IpInfo Forensics Studio Pro**            | [User Guide](docs/userguides/24_ipinfo_studio.md)                          | IP address geolocation, ASN details, CIDR subnet calculator, and local network interfaces.                                                                                                                                                                  | `bun run app:ipinfo`           |
| **25** | **Subfinder Discovery Studio Pro**         | [User Guide](docs/userguides/25_subfinder_studio.md)                       | Passive multi-source subdomain discovery with active DNS verification and HTTP/HTTPS probing.                                                                                                                                                               | `bun run app:subfinder`        |
| **26** | **Doggo DNS Studio Pro**                   | [User Guide](docs/userguides/26_doggo_studio.md)                           | Modern DNS client for humans with standard record queries, custom resolvers, DNS-over-HTTPS (DoH), and reverse PTR lookups.                                                                                                                                 | `bun run app:doggo`            |
| **27** | **Universal Calculator Studio Pro**        | [User Guide](docs/userguides/27_calculator_studio.md)                      | Apple-grade scientific calculator, 17-unit converter, time-series charts, 64-bit programmer lab & **6-engine STEM IntuitionLab**.                                                                                                                           | `bun run app:calculator`       |
| **28** | **Codecaine Dr. Codecaine Arcade**         | [User Guide](docs/userguides/28_codecaine_dr_codecaine_arcade.md)          | Triple-A remastered capsule puzzle game with polyphonic 8-bit synthesizers, expressive pathogen AI & touch/keyboard controls.                                                                                                                               | `bun run app:dr_codecaine`     |
| **29** | **Interval Timer Suite**                   | [User Guide](docs/userguides/29_interval_timer_suite.md)                   | High-performance interval timer with Keith Baar isometric tendon training protocols, animated guides & **Codecaine Music Deck**.                                                                                                                            | `bun run app:interval_timer`   |
| **30** | **Codecaine Adventures of Caine Remaster** | [User Guide](docs/userguides/30_codecaine_adventures_of_caine_remaster.md) | Cyberpunk remastered Adventures of Caine with 100 room puzzles, retro audio engine & integrated field manual.                                                                                                                                               | `bun run app:lolo`             |
| **31** | **Codecaine CyberMouse Trap Deluxe**       | [User Guide](docs/userguides/31_codecaine_cybermouse_trap_deluxe.md)       | Deluxe arcade revival of CyberMouse Trap with neon retro maze, cat trapping, high-DPI canvas & power-ups.                                                                                                                                                   | `bun run app:rodents_revenge`  |
| **32** | **Codecaine Neon Word Search Labyrinth**   | [User Guide](docs/userguides/32_codecaine_neon_word_search_labyrinth.md)   | AAA cyber word search with Web Audio synthesizer, neon particle visual effects & procedural dictionaries.                                                                                                                                                   | `bun run app:word_search`      |
| **33** | **World Time Zones Studio Pro**            | [User Guide](docs/userguides/33_world_time_zones_studio.md)                | Real-time global time zones workstation with interactive search, UTC offsets & local clock synchronization.                                                                                                                                                 | `bun run app:world_time_zones` |
| **34** | **Codecaine CyberChomp Arcade**            | [User Guide](docs/userguides/34_codecaine_cyberchomp_arcade.md)            | Authentic CyberChomp arcade remaster with 4-drone AI personalities, sound synthesis & particle effects.                                                                                                                                                     | `bun run app:pacman`           |
| **35** | **Codecaine Bros. Arcade**                 | [User Guide](docs/userguides/35_codecaine_bros_arcade.md)                  | 1983 Codecaine Bros. sewer arcade remaster with high-speed bumping physics, interactive POW block & 2-player mode.                                                                                                                                          | `bun run app:codecaine_bros`   |
| **36** | **Codecaine Cyberpunk QuadLink 4**         | [User Guide](docs/userguides/36_codecaine_cyberpunk_quadlink_4.md)         | Tactical 2-player & Minimax AI board game with column hover preview, falling disc physics & particle celebrations.                                                                                                                                          | `bun run app:connect4`         |
| **37** | **Codecaine Cyberpunk Maze Runner**        | [User Guide](docs/userguides/37_codecaine_cyberpunk_maze_runner.md)        | Procedural maze generation (Backtracker, Prim, Kruskal, Wilson) & real-time A*/Dijkstra visual solvers.                                                                                                                                                     | `bun run app:maze`             |
| **38** | **Codecaine Neon Cyber Paddle**            | [User Guide](docs/userguides/38_codecaine_neon_cyber_paddle.md)            | High-speed kinetic arcade paddle game with responsive spin deflection physics, power-up orbs & 3-tier AI opponents.                                                                                                                                         | `bun run app:pong`             |
| **39** | **Codecaine Neon Tic-Tac-Toe Arcade**      | [User Guide](docs/userguides/39_codecaine_neon_tic_tac_toe_arcade.md)      | Unbeatable Minimax AI mode, Infinity Decay mode & local 2-player battle with scoreboard and glowing neon visuals.                                                                                                                                           | `bun run app:tictactoe`        |
| **40** | **RAD Utilities Studio Pro**               | [Feature Docs](src/features/rad/README.md)                                 | 44 high-velocity development modules for Rapid Application Development with live playground, recipes & benchmark suite.                                                                                                                                     | `bun run app:rad`              |
| **41** | **MySQL Studio Pro**                       | [User Guide](docs/userguides/41_mysql_studio.md)                           | Enterprise MySQL database workstation, query IDE, schema visualizer & InnoDB performance suite via native Bun SQL.                                                                                                                                          | `bun run app:mysql`            |
| **42** | **PostgreSQL Studio Pro**                  | [User Guide](docs/userguides/42_postgres_studio.md)                        | Enterprise PostgreSQL workstation with schema browser, QBE visual designer, EXPLAIN analyzer, JSONB inspector & pg_dump.                                                                                                                                    | `bun run app:postgres`         |
| **43** | **Codecaine File Manager**                 | [User Guide](docs/userguides/43_file_manager.md)                           | All-in-one desktop file manager with folder tabs, color tags, Quick Look, Dual-Pane, batch convert, AmpDeck, Databases & 24 games.                                                                                                                          | `bun run app:files`            |
| **44** | **Redis Studio Pro**                       | [Workbench Docs](docs/databases/workbench.md)                              | Key-value workstation for Strings, Hashes, Lists, Sets, Sorted Sets & Streams with inline editing, CLI & Pub/Sub monitor.                                                                                                                                   | `bun run app:redis`            |
| **45** | **Media Player Studio Pro**                | [User Guide](docs/userguides/43_file_manager.md)                           | AmpDeck audio & video workstation with 10-band Web Audio EQ, 108 visualizers, 3-layer FX mixer, M3U playlists & LRC lyrics.                                                                                                                                 | `bun run app:player`           |

<a id="application-visual-gallery--screenshots"></a>

### 📸 Application Visual Gallery & Screenshots

> **Want the pictures first?** [SHOWCASE.md](SHOWCASE.md) presents every application with its screenshot, what it does and how to start it.

Explore live desktop and responsive viewport previews for all enterprise production workstations:

#### 🔍 Filesystem, Search & Process Operations

| Workstation                                                                                                 | Desktop Preview (1200×850)                                                          | Responsive Preview (960×720)                                                              |
| :---------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| **Codecaine File Manager**<br>[User Guide](docs/userguides/43_file_manager.md)<br>`bun run app:files`       | ![Codecaine File Manager Desktop](screenshots/apps/file_manager_studio_desktop.png) | ![Codecaine File Manager Responsive](screenshots/apps/file_manager_studio_responsive.png) |
| **Fd Studio Pro**<br>[User Guide](docs/userguides/17_fd_studio.md)<br>`bun run app:fd`                      | ![Fd Studio Desktop](screenshots/apps/fd_studio_desktop.png)                        | ![Fd Studio Responsive](screenshots/apps/fd_studio_responsive.png)                        |
| **Rip Studio Pro**<br>[User Guide](docs/userguides/18_rip_studio.md)<br>`bun run app:rip`                   | ![Rip Studio Desktop](screenshots/apps/rip_studio_desktop.png)                      | ![Rip Studio Responsive](screenshots/apps/rip_studio_responsive.png)                      |
| **Sd Studio Pro**<br>[User Guide](docs/userguides/19_sd_studio.md)<br>`bun run app:sd`                      | ![Sd Studio Desktop](screenshots/apps/sd_studio_desktop.png)                        | ![Sd Studio Responsive](screenshots/apps/sd_studio_responsive.png)                        |
| **Procs Studio Pro**<br>[User Guide](docs/userguides/20_procs_studio.md)<br>`bun run app:procs`             | ![Procs Studio Desktop](screenshots/apps/procs_studio_desktop.png)                  | ![Procs Studio Responsive](screenshots/apps/procs_studio_responsive.png)                  |
| **Watchexec Studio Pro**<br>[User Guide](docs/userguides/21_watchexec_studio.md)<br>`bun run app:watchexec` | ![Watchexec Studio Desktop](screenshots/apps/watchexec_studio_desktop.png)          | ![Watchexec Studio Responsive](screenshots/apps/watchexec_studio_responsive.png)          |
| **Gdu Disk Studio Pro**<br>[User Guide](docs/userguides/23_gdu_studio.md)<br>`bun run app:gdu`              | ![Gdu Studio Desktop](screenshots/apps/gdu_studio_desktop.png)                      | ![Gdu Studio Responsive](screenshots/apps/gdu_studio_responsive.png)                      |

#### 🗄️ Data, Storage & Query Engines

| Workstation                                                                                                     | Desktop Preview (1200×850)                                                                  | Responsive Preview (960×720)                                                               |
| :-------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------- |
| **SQLite Studio Pro**<br>[User Guide](docs/userguides/01_sqlite_studio.md)<br>`bun run app:sqlite`              | ![SQLite Totals Row & Quick Filter Bar](screenshots/apps/sqlite_totals_filter_verified.png) | ![Visual Query Designer](screenshots/apps/sqlite_visual_designer_cardinality_verified.png) |
| **MySQL Studio Pro**<br>[User Guide](docs/userguides/41_mysql_studio.md)<br>`bun run app:mysql`                 | ![MySQL Studio Desktop](screenshots/apps/mysql_studio_desktop.png)                          | ![MySQL Studio Responsive](screenshots/apps/mysql_studio_responsive.png)                   |
| **PostgreSQL Studio Pro**<br>[User Guide](docs/userguides/42_postgres_studio.md)<br>`bun run app:postgres`      | ![PostgreSQL Studio Desktop](screenshots/apps/postgres_studio_desktop.png)                  | ![PostgreSQL Studio Responsive](screenshots/apps/postgres_studio_responsive.png)           |
| **Redis Studio Pro**<br>[Workbench Docs](docs/databases/workbench.md)<br>`bun run app:redis`                    | ![Redis Studio Desktop](screenshots/apps/redis_studio_desktop.png)                          | ![Redis Studio Responsive](screenshots/apps/redis_studio_responsive.png)                   |
| **JSON Query Studio Pro**<br>[User Guide](docs/userguides/04_json_query_studio.md)<br>`bun run app:json`        | ![JSON Query Studio Desktop](screenshots/apps/json_studio_desktop.png)                      | ![JSON Query Studio Responsive](screenshots/apps/json_studio_responsive.png)               |
| **Data Converter Studio**<br>[User Guide](docs/userguides/08_data_converter_studio.md)<br>`bun run app:convert` | ![Data Converter Studio Desktop](screenshots/apps/dataconvert_studio_desktop.png)           | ![Data Converter Studio Responsive](screenshots/apps/dataconvert_studio_responsive.png)    |

#### 🌐 Networking, DNS & Security Forensics

| Workstation                                                                                                           | Desktop Preview (1200×850)                                                       | Responsive Preview (960×720)                                                           |
| :-------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| **Network Forensics Studio**<br>[User Guide](docs/userguides/12_network_forensics_studio.md)<br>`bun run app:network` | ![Network Forensics Studio Desktop](screenshots/apps/network_studio_desktop.png) | ![Network Forensics Studio Responsive](screenshots/apps/network_studio_responsive.png) |
| **IpInfo Forensics Studio Pro**<br>[User Guide](docs/userguides/24_ipinfo_studio.md)<br>`bun run app:ipinfo`          | ![IpInfo Studio Desktop](screenshots/apps/ipinfo_studio_desktop.png)             | ![IpInfo Studio Responsive](screenshots/apps/ipinfo_studio_responsive.png)             |
| **Subfinder Discovery Studio Pro**<br>[User Guide](docs/userguides/25_subfinder_studio.md)<br>`bun run app:subfinder` | ![Subfinder Studio Desktop](screenshots/apps/subfinder_studio_desktop.png)       | ![Subfinder Studio Responsive](screenshots/apps/subfinder_studio_responsive.png)       |
| **Doggo DNS Studio Pro**<br>[User Guide](docs/userguides/26_doggo_studio.md)<br>`bun run app:doggo`                   | ![Doggo Studio Desktop](screenshots/apps/doggo_studio_desktop.png)               | ![Doggo Studio Responsive](screenshots/apps/doggo_studio_responsive.png)               |
| **Crypto Studio Pro**<br>[User Guide](docs/userguides/09_crypto_studio.md)<br>`bun run app:crypto`                    | ![Crypto Studio Desktop](screenshots/apps/crypto_studio_desktop.png)             | ![Crypto Studio Responsive](screenshots/apps/crypto_studio_responsive.png)             |
| **Environment Vault Studio**<br>[User Guide](docs/userguides/16_environment_vault_studio.md)<br>`bun run app:env`     | ![Environment Vault Studio Desktop](screenshots/apps/env_studio_desktop.png)     | ![Environment Vault Studio Responsive](screenshots/apps/env_studio_responsive.png)     |

#### 🛠️ Developer Productivity, Code & System Workstations

| Workstation                                                                                                                      | Desktop Preview (1200×850)                                                             | Responsive Preview (960×720)                                                                 |
| :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| **DevTools Studio Pro (6-in-1)**<br>[User Guide](docs/userguides/05_devtools_studio.md)<br>`bun run app:devtools`                | ![DevTools Studio Desktop](screenshots/apps/devtools_studio_desktop.png)               | ![DevTools Studio Responsive](screenshots/apps/devtools_studio_responsive.png)               |
| **Code Studio Pro**<br>`bun run app:code`                                                                                        | ![Code Studio Desktop](screenshots/apps/code_studio_desktop.png)                       | ![Code Studio Responsive](screenshots/apps/code_studio_responsive.png)                       |
| **Media Player Studio Pro**<br>[User Guide](docs/userguides/43_file_manager.md)<br>`bun run app:player`                          | ![Media Player Studio Desktop](screenshots/apps/media_player_studio_desktop.png)       | ![Media Player Studio Responsive](screenshots/apps/media_player_studio_responsive.png)       |
| **Paint Studio Pro**<br>`bun run app:paint`                                                                                      | ![Paint Studio Desktop](screenshots/apps/paint_studio_desktop.png)                     | ![Paint Studio Responsive](screenshots/apps/paint_studio_responsive.png)                     |
| **RAD Utilities Studio Pro**<br>[Feature Docs](src/features/rad/README.md)<br>`bun run app:rad`                                  | ![RAD Studio Desktop](screenshots/apps/rad_studio_desktop.png)                         | ![RAD Studio Responsive](screenshots/apps/rad_studio_responsive.png)                         |
| **Subprocess Pipe Studio**<br>`bun run app:pipe`                                                                                 | ![Subprocess Pipe Studio Desktop](screenshots/apps/subprocess_pipe_studio_desktop.png) | ![Subprocess Pipe Studio Responsive](screenshots/apps/subprocess_pipe_studio_responsive.png) |
| **System & Package Workstation**<br>[User Guide](docs/userguides/02_system_package_studio.md)<br>`bun run app:system`            | ![System Studio Desktop](screenshots/apps/system_studio_desktop.png)                   | ![System Studio Responsive](screenshots/apps/system_studio_responsive.png)                   |
| **Task Watcher Studio**<br>[User Guide](docs/userguides/03_task_watcher_studio.md)<br>`bun run app:watcher`                      | ![Watcher Studio Desktop](screenshots/apps/watcher_studio_desktop.png)                 | ![Watcher Studio Responsive](screenshots/apps/watcher_studio_responsive.png)                 |
| **Process Monitor Studio**<br>[User Guide](docs/userguides/06_process_monitor_studio.md)<br>`bun run app:process`                | ![Process Monitor Desktop](screenshots/apps/process_studio_desktop.png)                | ![Process Monitor Responsive](screenshots/apps/process_studio_responsive.png)                |
| **API Studio Pro**<br>[User Guide](docs/userguides/07_api_studio.md)<br>`bun run app:api`                                        | ![API Studio Desktop](screenshots/apps/api_studio_desktop.png)                         | ![API Studio Responsive](screenshots/apps/api_studio_responsive.png)                         |
| **Regex Studio Pro**<br>[User Guide](docs/userguides/10_regex_studio.md)<br>`bun run app:regex`                                  | ![Regex Studio Desktop](screenshots/apps/regex_studio_desktop.png)                     | ![Regex Studio Responsive](screenshots/apps/regex_studio_responsive.png)                     |
| **App Bundler Studio**<br>[User Guide](docs/userguides/11_app_bundler_studio.md)<br>`bun run app:bundler`                        | ![App Bundler Studio Desktop](screenshots/apps/app_bundler_studio_desktop.png)         | ![App Bundler Studio Responsive](screenshots/apps/app_bundler_studio_responsive.png)         |
| **Git Workbench Pro**<br>[User Guide](docs/userguides/13_git_workbench_studio.md)<br>`bun run app:git`                           | ![Git Workbench Desktop](screenshots/apps/git_studio_desktop.png)                      | ![Git Workbench Responsive](screenshots/apps/git_studio_responsive.png)                      |
| **Markdown Studio Pro**<br>[User Guide](docs/userguides/14_markdown_studio.md)<br>`bun run app:markdown`                         | ![Markdown Studio Desktop](screenshots/apps/markdown_studio_desktop.png)               | ![Markdown Studio Responsive](screenshots/apps/markdown_studio_responsive.png)               |
| **Color & Design Token Studio**<br>[User Guide](docs/userguides/15_color_token_studio.md)<br>`bun run app:color`                 | ![Color Studio Desktop](screenshots/apps/color_studio_desktop.png)                     | ![Color Studio Responsive](screenshots/apps/color_studio_responsive.png)                     |
| **Tokei Studio Pro**<br>[User Guide](docs/userguides/22_tokei_studio.md)<br>`bun run app:tokei`                                  | ![Tokei Studio Desktop](screenshots/apps/tokei_studio_desktop.png)                     | ![Tokei Studio Responsive](screenshots/apps/tokei_studio_responsive.png)                     |
| **Universal Calculator & Computing Studio**<br>[User Guide](docs/userguides/27_calculator_studio.md)<br>`bun run app:calculator` | ![Universal Calculator Desktop](screenshots/apps/calculator_studio_desktop.png)        | ![Universal Calculator Responsive](screenshots/apps/calculator_studio_responsive.png)        |

#### 🎮 Arcade Games, Health Training & Global Time Workstations

> [!TIP]
> **🐧 Linux Performance Tip (Brave & Chrome Browsers)**: On slower Linux machines or VMs where native `libwebkitgtk-6.0-4` uses software rendering, **Brave**, **Google Chrome**, and other Chromium-based browsers run all 24 Codecaine Arcade games much faster. Launch the File Manager (`./codecaine-file-manager --server` or `bun run app:files --server`) or any individual game (`bun run applications/<game>_studio.ts --server`) and open the printed `http://127.0.0.1:<port>` address in **Brave** or **Chrome** for full 60fps V8 + Skia Canvas acceleration. Inside any game, press **`Alt+G`** to open the **Game Master FX HUD** and customize or disable CRT Scanlines and Cabinet Glow for extra speed.

| Workstation                                                                                                                                                       | Desktop Preview (1280×850)                                                        | Responsive Preview (960×720)                                                            |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **Codecaine Dr. Codecaine Arcade**<br>[User Guide](docs/userguides/28_codecaine_dr_codecaine_arcade.md)<br>`bun run app:dr_codecaine`                             | ![Dr. Codecaine Desktop](screenshots/apps/dr_codecaine_desktop.png)               | ![Dr. Codecaine Responsive](screenshots/apps/dr_codecaine_responsive.png)               |
| **Interval Timer & Workout Suite**<br>[User Guide](docs/userguides/29_interval_timer_suite.md)<br>`bun run app:interval_timer`                                    | ![Interval Timer Desktop](screenshots/apps/interval_timer_desktop.png)            | ![Interval Timer Responsive](screenshots/apps/interval_timer_responsive.png)            |
| **Codecaine Adventures of Caine Remaster**<br>[User Guide](docs/userguides/30_codecaine_adventures_of_caine_remaster.md)<br>`bun run app:lolo`                    | ![Adventures of Caine Desktop](screenshots/apps/lolo_desktop.png)                 | ![Adventures of Caine Responsive](screenshots/apps/lolo_responsive.png)                 |
| **Codecaine CyberMouse Trap Deluxe**<br>[User Guide](docs/userguides/31_codecaine_cybermouse_trap_deluxe.md)<br>`bun run app:rodents_revenge`                     | ![CyberMouse Trap Desktop](screenshots/apps/rodents_revenge_desktop.png)          | ![CyberMouse Trap Responsive](screenshots/apps/rodents_revenge_responsive.png)          |
| **Codecaine Neon Word Search Labyrinth**<br>[User Guide](docs/userguides/32_codecaine_neon_word_search_labyrinth.md)<br>`bun run app:word_search`                 | ![Neon Word Search Desktop](screenshots/apps/word_search_desktop.png)             | ![Neon Word Search Responsive](screenshots/apps/word_search_responsive.png)             |
| **World Time Zones Studio Pro**<br>[User Guide](docs/userguides/33_world_time_zones_studio.md)<br>`bun run app:world_time_zones`                                  | ![World Time Zones Desktop](screenshots/apps/world_time_zones_desktop.png)        | ![World Time Zones Responsive](screenshots/apps/world_time_zones_responsive.png)        |
| **Codecaine CyberChomp Arcade**<br>[User Guide](docs/userguides/34_codecaine_cyberchomp_arcade.md)<br>`bun run app:pacman`                                        | ![CyberChomp Desktop](screenshots/apps/pacman_desktop.png)                        | ![CyberChomp Responsive](screenshots/apps/pacman_responsive.png)                        |
| **Codecaine Bros. Arcade**<br>[User Guide](docs/userguides/35_codecaine_bros_arcade.md)<br>`bun run app:codecaine_bros`                                           | ![Codecaine Bros Desktop](screenshots/apps/codecaine_bros_desktop.png)            | ![Codecaine Bros Responsive](screenshots/apps/codecaine_bros_responsive.png)            |
| **Codecaine Cyberpunk QuadLink 4**<br>[User Guide](docs/userguides/36_codecaine_cyberpunk_quadlink_4.md)<br>`bun run app:connect4`                                | ![QuadLink 4 Desktop](screenshots/apps/connect4_desktop.png)                      | ![QuadLink 4 Responsive](screenshots/apps/connect4_responsive.png)                      |
| **Codecaine Cyberpunk Maze Runner**<br>[User Guide](docs/userguides/37_codecaine_cyberpunk_maze_runner.md)<br>`bun run app:maze`                                  | ![Maze Generator Desktop](screenshots/apps/maze_generator_desktop.png)            | ![Maze Generator Responsive](screenshots/apps/maze_generator_responsive.png)            |
| **Codecaine Neon Cyber Paddle**<br>[User Guide](docs/userguides/38_codecaine_neon_cyber_paddle.md)<br>`bun run app:pong`                                          | ![Cyber Paddle Desktop](screenshots/apps/pong_desktop.png)                        | ![Cyber Paddle Responsive](screenshots/apps/pong_responsive.png)                        |
| **Codecaine Neon Tic-Tac-Toe Arcade**<br>[User Guide](docs/userguides/39_codecaine_neon_tic_tac_toe_arcade.md)<br>`bun run app:tictactoe`                         | ![Tic Tac Toe Desktop](screenshots/apps/tictactoe_desktop.png)                    | ![Tic Tac Toe Responsive](screenshots/apps/tictactoe_responsive.png)                    |
| **Codecaine TetroGrid Ultra Deluxe**<br>[User Guide](docs/userguides/44_codecaine_tetrogrid_ultra_deluxe.md)<br>`bun run app:tetris`                              | ![TetroGrid Desktop](screenshots/apps/tetris_desktop.png)                         | ![TetroGrid Responsive](screenshots/apps/tetris_responsive.png)                         |
| **Codecaine Neon Snake Deluxe**<br>[User Guide](docs/userguides/45_codecaine_neon_snake_deluxe.md)<br>`bun run app:snake`                                         | ![Snake Desktop](screenshots/apps/snake_desktop.png)                              | ![Snake Responsive](screenshots/apps/snake_responsive.png)                              |
| **Codecaine CyberBrick Breaker Deluxe**<br>[User Guide](docs/userguides/46_codecaine_cyberbrick_breaker_deluxe.md)<br>`bun run app:breakout`                      | ![CyberBrick Breaker Desktop](screenshots/apps/breakout_desktop.png)              | ![CyberBrick Breaker Responsive](screenshots/apps/breakout_responsive.png)              |
| **Codecaine CyberFrog Deluxe**<br>[User Guide](docs/userguides/47_codecaine_cyberfrog_deluxe.md)<br>`bun run app:frogger`                                         | ![Frogger Desktop](screenshots/apps/frogger_desktop.png)                          | ![Frogger Responsive](screenshots/apps/frogger_responsive.png)                          |
| **Codecaine CyberWing Deluxe**<br>[User Guide](docs/userguides/48_codecaine_cyberwing_deluxe.md)<br>`bun run app:flappy_bird`                                     | ![CyberWing Desktop](screenshots/apps/flappy_bird_desktop.png)                    | ![CyberWing Responsive](screenshots/apps/flappy_bird_responsive.png)                    |
| **Codecaine CyberSki Deluxe**<br>[User Guide](docs/userguides/49_codecaine_cyberski_deluxe.md)<br>`bun run app:skifree`                                           | ![CyberSki Desktop](screenshots/apps/skifree_desktop.png)                         | ![CyberSki Responsive](screenshots/apps/skifree_responsive.png)                         |
| **Codecaine CyberMunch Math Deluxe**<br>[User Guide](docs/userguides/50_codecaine_cybermunch_math_deluxe.md)<br>`bun run app:math_munchers`                       | ![CyberMunch Math Desktop](screenshots/apps/math_munchers_desktop.png)            | ![CyberMunch Math Responsive](screenshots/apps/math_munchers_responsive.png)            |
| **Codecaine Minesweeper Pro Championship**<br>[User Guide](docs/userguides/51_codecaine_minesweeper_pro_championship.md)<br>`bun run app:minesweeper`             | ![Minesweeper Desktop](screenshots/apps/minesweeper_desktop.png)                  | ![Minesweeper Responsive](screenshots/apps/minesweeper_responsive.png)                  |
| **Codecaine CyberType Deluxe**<br>[User Guide](docs/userguides/52_codecaine_cybertype_deluxe.md)<br>`bun run app:typing`                                          | ![CyberType Desktop](screenshots/apps/typing_desktop.png)                         | ![CyberType Responsive](screenshots/apps/typing_responsive.png)                         |
| **Codecaine Joker Royale Deluxe**<br>[User Guide](docs/userguides/53_codecaine_joker_royale_deluxe.md)<br>`bun run app:balatro`                                   | ![Joker Royale Desktop](screenshots/apps/balatro_desktop.png)                     | ![Joker Royale Responsive](screenshots/apps/balatro_responsive.png)                     |
| **Codecaine Texas Hold'em & 5-Card Draw Poker Royale**<br>[User Guide](docs/userguides/54_codecaine_poker_royale.md)<br>`bun run app:poker`                       | ![Poker Desktop](screenshots/apps/poker_desktop.png)                              | ![Poker Responsive](screenshots/apps/poker_responsive.png)                              |
| **Codecaine Blackjack Royale VIP**<br>[User Guide](docs/userguides/55_codecaine_blackjack_royale_vip.md)<br>`bun run app:blackjack`                               | ![Blackjack Desktop](screenshots/apps/blackjack_desktop.png)                      | ![Blackjack Responsive](screenshots/apps/blackjack_responsive.png)                      |
| **Codecaine Egyptian Rat Screw Royale**<br>[User Guide](docs/userguides/56_codecaine_egyptian_rat_screw_royale.md)<br>`bun run app:rat_screw`                     | ![Rat Screw Desktop](screenshots/apps/rat_screw_desktop.png)                      | ![Rat Screw Responsive](screenshots/apps/rat_screw_responsive.png)                      |
| **Codecaine Yacht Dice Royale Deluxe**<br>[User Guide](docs/userguides/57_codecaine_yacht_dice_royale_deluxe.md)<br>`bun run app:yahtzee`                         | ![Yacht Dice Desktop](screenshots/apps/yahtzee_desktop.png)                       | ![Yacht Dice Responsive](screenshots/apps/yahtzee_responsive.png)                       |
| **Codecaine CyberJezz Containment Deluxe**<br>[User Guide](docs/userguides/58_codecaine_cyberjezz_containment_deluxe.md)<br>`bun run app:jezzball`                | ![CyberJezz Desktop](screenshots/apps/jezzball_desktop.png)                       | ![CyberJezz Responsive](screenshots/apps/jezzball_responsive.png)                       |
| **Codecaine CyberChip's Labyrinth**<br>[User Guide](docs/userguides/59_codecaine_cyberchips_labyrinth.md)<br>`bun run app:chips_challenge`                        | ![CyberChip Desktop](screenshots/apps/chips_challenge_desktop.png)                | ![CyberChip Responsive](screenshots/apps/chips_challenge_responsive.png)                |
| **Codecaine CyberPipe Flow Deluxe**<br>[User Guide](docs/userguides/60_codecaine_cyberpipe_flow_deluxe.md)<br>`bun run app:pipe_dream`                            | ![CyberPipe Desktop](screenshots/apps/pipe_dream_desktop.png)                     | ![CyberPipe Responsive](screenshots/apps/pipe_dream_responsive.png)                     |
| **Codecaine Solitaire Royale: Klondike, Spider & FreeCell**<br>[User Guide](docs/userguides/61_codecaine_solitaire_royale.md)<br>`bun run app:solitaire`          | ![Solitaire Royale Desktop](screenshots/apps/solitaire_desktop.png)               | ![Solitaire Royale Responsive](screenshots/apps/solitaire_responsive.png)               |
| **Codecaine CyberCadet Pinball 2099**<br>[User Guide](docs/userguides/62_codecaine_cybercadet_pinball_2099.md)<br>`bun run app:pinball`                           | ![CyberCadet Pinball Desktop](screenshots/apps/pinball_desktop.png)               | ![CyberCadet Pinball Responsive](screenshots/apps/pinball_responsive.png)               |
| **Codecaine VoidVector Asteroids Deluxe**<br>[User Guide](docs/userguides/63_codecaine_voidvector_asteroids_deluxe.md)<br>`bun run app:asteroids`                 | ![VoidVector Asteroids Desktop](screenshots/apps/asteroids_desktop.png)           | ![VoidVector Asteroids Responsive](screenshots/apps/asteroids_responsive.png)           |
| **Codecaine CyberInvaders: StarSwarm**<br>[User Guide](docs/userguides/64_codecaine_cyberinvaders_starswarm.md)<br>`bun run app:space_invaders`                   | ![CyberInvaders Desktop](screenshots/apps/space_invaders_desktop.png)             | ![CyberInvaders Responsive](screenshots/apps/space_invaders_responsive.png)             |
| **Codecaine CyberBomber Grid Arena**<br>[User Guide](docs/userguides/65_codecaine_cyberbomber_grid_arena.md)<br>`bun run app:bomberman`                           | ![CyberBomber Desktop](screenshots/apps/bomberman_desktop.png)                    | ![CyberBomber Responsive](screenshots/apps/bomberman_responsive.png)                    |
| **Codecaine CyberDefense: ICBM Interceptor**<br>[User Guide](docs/userguides/66_codecaine_cyberdefense_icbm_interceptor.md)<br>`bun run app:missile_command`      | ![CyberDefense Desktop](screenshots/apps/missile_command_desktop.png)             | ![CyberDefense Responsive](screenshots/apps/missile_command_responsive.png)             |
| **Codecaine CyberCube Hopper**<br>[User Guide](docs/userguides/67_codecaine_cybercube_hopper.md)<br>`bun run app:qbert`                                           | ![CyberCube Hopper Desktop](screenshots/apps/qbert_desktop.png)                   | ![CyberCube Hopper Responsive](screenshots/apps/qbert_responsive.png)                   |
| **Codecaine CyberCentipede Blaster**<br>[User Guide](docs/userguides/68_codecaine_cybercentipede_blaster.md)<br>`bun run app:centipede`                           | ![CyberCentipede Desktop](screenshots/apps/centipede_desktop.png)                 | ![CyberCentipede Responsive](screenshots/apps/centipede_responsive.png)                 |
| **Codecaine CyberArtillery: Scorched Skyline**<br>[User Guide](docs/userguides/69_codecaine_cyberartillery_scorched_skyline.md)<br>`bun run app:artillery`        | ![CyberArtillery Desktop](screenshots/apps/artillery_desktop.png)                 | ![CyberArtillery Responsive](screenshots/apps/artillery_responsive.png)                 |
| **Codecaine 8-Ball Pool Royale: Cyber Billiards Suite**<br>[User Guide](docs/userguides/70_codecaine_8ball_pool_royale.md)<br>`bun run app:pool`                  | ![8-Ball Pool Royale Desktop](screenshots/apps/pool_desktop.png)                  | ![8-Ball Pool Royale Responsive](screenshots/apps/pool_responsive.png)                  |
| **Codecaine CyberLander: Vector Descent**<br>[User Guide](docs/userguides/71_codecaine_cyberlander_vector_descent.md)<br>`bun run app:lunar_lander`               | ![CyberLander Desktop](screenshots/apps/lunar_lander_desktop.png)                 | ![CyberLander Responsive](screenshots/apps/lunar_lander_responsive.png)                 |
| **Codecaine Cyber2048 Quantum Merge**<br>[User Guide](docs/userguides/72_codecaine_cyber2048_quantum_merge.md)<br>`bun run app:2048`                              | ![Cyber2048 Desktop](screenshots/apps/cyber2048_desktop.png)                      | ![Cyber2048 Responsive](screenshots/apps/cyber2048_responsive.png)                      |
| **Codecaine CyberCrate Sokoban**<br>[User Guide](docs/userguides/73_codecaine_cybercrate_sokoban.md)<br>`bun run app:sokoban`                                     | ![CyberCrate Sokoban Desktop](screenshots/apps/sokoban_desktop.png)               | ![CyberCrate Sokoban Responsive](screenshots/apps/sokoban_responsive.png)               |
| **Codecaine CyberReversi & Checkers AI**<br>[User Guide](docs/userguides/74_codecaine_cyberreversi_checkers_ai.md)<br>`bun run app:reversi_checkers`              | ![CyberReversi & Checkers Desktop](screenshots/apps/reversi_checkers_desktop.png) | ![CyberReversi & Checkers Responsive](screenshots/apps/reversi_checkers_responsive.png) |
| **Codecaine UNO Royale: Wild Cascade Edition**<br>[User Guide](docs/userguides/75_codecaine_uno_royale.md)<br>`bun run app:uno`                                   | ![UNO Royale Desktop](screenshots/apps/uno_desktop.png)                           | ![UNO Royale Responsive](screenshots/apps/uno_responsive.png)                           |
| **Codecaine CyberStrike Bowling: 300 Perfect Club**<br>[User Guide](docs/userguides/76_codecaine_cyberstrike_bowling.md)<br>`bun run app:bowling`                 | ![CyberStrike Bowling Desktop](screenshots/apps/bowling_desktop.png)              | ![CyberStrike Bowling Responsive](screenshots/apps/bowling_responsive.png)              |
| **Codecaine Pro Darts Royale: 501 & Cricket Arena**<br>[User Guide](docs/userguides/77_codecaine_pro_darts_royale.md)<br>`bun run app:darts`                      | ![Pro Darts Royale Desktop](screenshots/apps/darts_desktop.png)                   | ![Pro Darts Royale Responsive](screenshots/apps/darts_responsive.png)                   |
| **Codecaine CyberJewel 12-Mode Blitz: Diamond Mine & Prism Royale**<br>[User Guide](docs/userguides/78_codecaine_cyberjewel_blitz.md)<br>`bun run app:bejeweled`  | ![CyberJewel 12-Mode Blitz Desktop](screenshots/apps/bejeweled_desktop.png)       | ![CyberJewel 12-Mode Blitz Responsive](screenshots/apps/bejeweled_responsive.png)       |
| **Codecaine CyberBalloon Fight: Sky Joust & Storm Trip**<br>[User Guide](docs/userguides/79_codecaine_cyberballoon_fight.md)<br>`bun run app:balloon_fight`       | ![CyberBalloon Fight Desktop](screenshots/apps/balloon_fight_desktop.png)         | ![CyberBalloon Fight Responsive](screenshots/apps/balloon_fight_responsive.png)         |
| **Codecaine CyberMarble Madness: Isometric Gravity Odyssey**<br>[User Guide](docs/userguides/80_codecaine_cybermarble_madness.md)<br>`bun run app:marble_madness` | ![CyberMarble Madness Desktop](screenshots/apps/marble_madness_desktop.png)       | ![CyberMarble Madness Responsive](screenshots/apps/marble_madness_responsive.png)       |
| **Codecaine CyberMappy: Mansion Heist & Trampoline Police**<br>[User Guide](docs/userguides/81_codecaine_cybermappy_mansion.md)<br>`bun run app:mappy`            | ![CyberMappy Desktop](screenshots/apps/mappy_desktop.png)                         | ![CyberMappy Responsive](screenshots/apps/mappy_responsive.png)                         |
| **Codecaine CyberMaker Studio: OS Kernel World Architect**<br>[User Guide](docs/userguides/82_codecaine_cybermaker_studio.md)<br>`bun run app:cyber_maker`        | ![CyberMaker Studio Desktop](screenshots/apps/cyber_maker_desktop.png)            | ![CyberMaker Studio Responsive](screenshots/apps/cyber_maker_responsive.png)            |

---

<a id="44-rad-development-utilities"></a>

## ⚡ 44 RAD Development Utilities (`bun_sys_utils`)

To supercharge Rapid Application Development (RAD), Bun RAD Studio incorporates the full **44-module utility suite** from [`codecaine-zz/bun_sys_utils`](https://github.com/codecaine-zz/bun_sys_utils). Designed to eliminate boilerplate code forever, it integrates ergonomic primitives inspired by [`toss/es-toolkit`](https://github.com/toss/es-toolkit) with native Bun standard library superpowers (`Bun.Glob`, `Bun.$`, `Bun.serve`, `Bun.hash`, `Bun.Transpiler`, and `bun:sqlite` FTS5).

All 44 modules run zero-latency unit tests in **~8ms** with zero external npm dependencies.

### 🚀 Quick Start Commands

```bash
# ⚡ Run the 44-Module Benchmark Showcase
bun run rad

# 📚 Run the End-to-End Dual Cookbook (10 CLI Tools + 44 RAD Modules)
bun run rad:cookbook

# 🖥️ Launch the Desktop GUI Workstation (Interactive Tester & Code Playground)
bun run app:rad

# 🛠️ Command-Line Utility Companion
bun run cli:rad --list
bun run cli:rad --recipe arrutils
bun run cli:rad --module fileutils
```

### 📦 Importing in Your Applications

You can import `rad` or individual utility modules directly from the project root or feature registry:

```typescript
import {
  rad,
  fileutils,
  sqliteutils,
  arrutils,
  objutils,
  fnutils,
  globutils,
  shellutils,
  hashutils,
} from "./src/index.ts";

// Or import from the dedicated feature hub:
// import { rad, fileutils } from "./src/features/rad/index.ts";
```

### 🛠️ Featured Capabilities & Code Recipes

#### 1. `arrutils` & Modern Collection Helpers (`es-toolkit`)

```typescript
import { arrutils } from "./src/features/rad/index.ts";

const items = ["alpha", "beta", "gamma", "delta"];

// Safe negative index retrieval (arrutils.at)
console.log(arrutils.at(items, -1)); // "delta"
console.log(arrutils.at(items, -2)); // "gamma"

// Chunking, Compact & KeyBy
const chunks = arrutils.chunk(items, 2); // [["alpha", "beta"], ["gamma", "delta"]]
const clean = arrutils.compact([0, 1, false, 2, "", 3, null, undefined]); // [1, 2, 3]
const users = [
  { id: "u1", name: "Alice" },
  { id: "u2", name: "Bob" },
];
const userMap = arrutils.keyBy(users, (u) => u.id); // { u1: {...}, u2: {...} }
```

#### 2. `objutils` Deep Path & Immutability (`es-toolkit`)

```typescript
import { objutils } from "./src/features/rad/index.ts";

const user = { profile: { address: { city: "Tokyo" } }, roles: ["admin"] };

// Safe nested path traversal & updates
const city = objutils.get(user, "profile.address.city"); // "Tokyo"
objutils.set(user, "profile.address.postal", "100-0001");

// Deep equality & property picking
const same = objutils.isEqual({ a: [1, 2] }, { a: [1, 2] }); // true
const subset = objutils.pick(user, ["roles"]); // { roles: ["admin"] }
```

#### 3. `fnutils` Functional Primitives (`es-toolkit`)

```typescript
import { fnutils } from "./src/features/rad/index.ts";

// Memoization with O(1) cache lookups
const fib = fnutils.memoize((n: number): number =>
  n <= 1 ? n : fib(n - 1) + fib(n - 2),
);

// Functional composition pipeline
const transform = fnutils.pipe(
  10,
  (n: number) => n * 2,
  (n: number) => n + 5,
  (n: number) => `Computed: ${n}`,
); // "Computed: 25"
```

#### 4. `sqliteutils` Native `bun:sqlite` KV & Document Store

```typescript
import { sqliteutils } from "./src/features/rad/index.ts";

const db = sqliteutils.openDb(":memory:");

// Instant Key-Value persistence
sqliteutils.createKvTable(db, "app_settings");
sqliteutils.setKv(db, "app_settings", "theme", "midnight");
console.log(sqliteutils.getKv(db, "app_settings", "theme")); // "midnight"

// JSON document store with FTS5 search
sqliteutils.createJsonStore(db, "documents");
sqliteutils.saveDoc(db, "documents", "doc_1", {
  title: "Release Notes",
  version: "1.0",
});

sqliteutils.closeDb(db);
```

#### 5. Native Bun Superpowers: `globutils`, `shellutils`, `hashutils`

```typescript
import { globutils, shellutils, hashutils } from "./src/features/rad/index.ts";

// High-speed globbing via native Bun.Glob
const jsonFiles = await globutils.glob("*.json");

// Subprocess execution via Bun.$ and PATH resolution via Bun.which
const bunPath = shellutils.which("bun");
const version = await shellutils.exec(["bun", "--version"]);

// Ultra-fast 64-bit hashing (wyhash) & in-memory Bloom filter via Bun.hash
const hash = hashutils.wyhash("instant-seed");
const bloom = hashutils.createBloomFilter(1000);
bloom.add("user:101");
console.log(bloom.has("user:101")); // true
```

### 📋 Complete 45-Module Index (44 Core + sliceutils alias)

👉 **[📖 View the Exhaustive 45-Module API Specification & Code Recipes in src/features/rad/README.md](src/features/rad/README.md)** for complete function signatures, parameter types, and practical examples across all 370+ utility methods!

| Domain                    | Modules Included                                                                                                                                                  |
| :------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **File & Storage (8)**    | `fileutils`, `sqliteutils`, `tomlutils` (`Bun.TOML`), `archiveutils`, `compressutils`, `tarutils`, `stateutils`, `cacheutils`                                     |
| **Data Structures (8)**   | `arrutils` / `sliceutils`, `objutils`, `structutils` (Stack/Queue/RingBuffer/Heap), `statutils`, `mathutils`, `bitutils`, `graphutils`                            |
| **Strings & Formats (6)** | `strutils`, `regexutils`, `templateutils`, `colorutils`, `htmlutils`, `diffutils`                                                                                 |
| **System & Runtime (9)**  | `sysutils`, `cliutils`, `envutils`, `shellutils` (`Bun.$`), `globutils` (`Bun.Glob`), `transpileutils` (`Bun.Transpiler`), `logutils`, `cronutils`, `semverutils` |
| **Network & Web (7)**     | `netutils`, `httputils`, `serverutils` (`Bun.serve`), `urlutils`, `jwtutils`, `cryptoutils`, `hashutils` (`Bun.hash`)                                             |
| **Functions & Logic (7)** | `asyncutils`, `flowutils`, `fnutils`, `eventutils`, `validutils`, `mockutils`, `timeutils`                                                                        |

---

<a id="dist-build-process"></a>

## 📦 Dist Build Process

Bun RAD Studio ships a full distribution build pipeline powered by [scripts/build.ts](scripts/build.ts). Three build targets are available:

<a id="commands"></a>

### Commands

| Command                | Description                                                     |
| ---------------------- | --------------------------------------------------------------- |
| `bun run build`        | Bundle the library to `dist/` (ESM + source maps)               |
| `bun run build:binary` | Compile a standalone native executable to `dist/bun_rad_studio` |
| `bun run build:all`    | Run both library and binary targets                             |
| `bun run clean`        | Remove the `dist/` directory                                    |

### `dist/` Output Structure

```
dist/
├── index.js              # Main library bundle (ESM, minified)
├── index.js.map          # Source map
├── simplegui.js          # SimpleGUI standalone module bundle (ESM, minified)
├── simplegui.js.map      # Source map
├── libwebview-*.dll      # Native webview asset (Windows)
├── libwebview-*.dylib    # Native webview asset (macOS)
├── package.json          # Dist-ready manifest with exports map
├── README.md             # Documentation
├── docs/                 # Documentation directory
│   ├── API.md            # Visual RAD Designer API reference
│   ├── SIMPLEGUI_API.md  # SimpleGUI API reference
│   ├── THEMES.md         # Theme visual gallery & reference
│   └── SYSTEM_UTILITIES_API.md # CLI & system utilities reference
├── src/
│   └── ide.html          # Complete RAD Designer Studio HTML5/CSS3/JS application
└── bun_rad_studio        # (build:binary only) standalone self-contained executable
```

### Importing from `dist/` in Another Bun Project

```typescript
// Main library (RAD Studio core + all helpers)
import { simplegui, setControlText, setWindowPosition } from "./dist/index.js";

// SimpleGUI module only
import { simplegui } from "./dist/simplegui.js";
```

The `dist/package.json` includes a full `exports` map so the package can be consumed with standard subpath imports after publishing:

```typescript
import { simplegui } from "bun_rad_studio"; // → dist/index.js
import { simplegui } from "bun_rad_studio/simplegui"; // → dist/simplegui.js
```

---

## 📦 Compiling Standalone macOS Binaries (.app) with Custom Icons

To package your applications into standalone, distribution-ready macOS `.app` bundles with custom application icons, display names, and `Info.plist` metadata, leverage the companion project [bun_webview](https://github.com/codecaine-zz/bun_webview).

### Option 1: Native Single-File Executable via `build:binary`

Use the built-in build script to compile a self-contained binary to `dist/`:

```bash
bun run build:binary
# → dist/bun_rad_studio  (native executable, no Bun runtime required)
```

Or using the Bun CLI directly without a macOS `.app` bundle structure:

```bash
bun build --compile index.ts
```

> [!TIP]
> **Linux standalone programs**: compiled command-line tools run without WebKit. Compiled desktop apps still need GTK 4 and WebKitGTK 6.0 on the host (see the platform table in [Prerequisites](#prerequisites)); a compiled desktop app without them was not tested.

### Option 2: Full macOS `.app` Bundle with Custom Icons

To package your project into a complete macOS `.app` application bundle using [bun_webview](https://github.com/codecaine-zz/bun_webview):

1. **Clone the `bun_webview` builder repository**:

   ```bash
   git clone https://github.com/codecaine-zz/bun_webview.git
   cd bun_webview
   bun install
   ```

2. **Package your RAD application**:
   ```bash
   bun run build-app /path/to/your/index.ts --name "My Application" --icon /path/to/icon.png --identifier "com.example.myapp"
   ```

#### CLI Options:

- `-i, --icon <path>`: Path to a PNG icon (defaults to `resources/icon.png` or pre-built Apple-style glassmorphism icon templates).
- `-n, --name <name>`: Custom display name for the `.app` bundle (e.g. `--name "Customer Studio"`).
- `-d, --identifier <id>`: `CFBundleIdentifier` (e.g. `--identifier "com.company.app"`).
- `-v, --version <version>`: App version string (defaults to `package.json` version or `1.0.0`).
- `-o, --out <dir>`: Output directory for the `.app` bundle (defaults to `dist`).

#### Launching the Compiled App:

Launch your compiled `.app` bundle from macOS Finder in `dist/` or via terminal:

```bash
open "dist/My Application.app"
```

---

## 🎨 Declarative SimpleGUI Module (`simplegui`)

Build native desktop GUIs directly in TypeScript using an intuitive, fluent, event-driven API inspired by [vlang_simplegui](https://github.com/codecaine-zz/vlang_simplegui) — no visual designer required! For complete API docs, see the dedicated [docs/SIMPLEGUI_API.md](docs/SIMPLEGUI_API.md) reference.

![SimpleGUI Ergonomics & Shortcuts Showcase Screenshot](screenshot_ergonomics.png)

```typescript
import { simplegui } from "bun_rad_studio";

// 1. Create a SimpleGUI window
const win = simplegui.createWindow("My SimpleGUI App", 760, 520, {
  theme: "apple_dark",
});

// 2. Add controls with fluent method chaining
win.addLabel("👤 User Account & Profile Setup").font(20, "#38bdf8", "700");

win.beginCard("Personal Details");

win.beginRow();
win.addLabel("Full Name:").width(120);
win.addTextInput("e.g. Alex Mercer").id("txtName").width(260);
win.endRow();

win.beginRow();
win.addLabel("Plan:").width(120);
win
  .addDropdown(
    ["Developer (Free)", "Pro ($19/mo)", "Enterprise ($99/mo)"],
    "Pro",
  )
  .id("cmbPlan")
  .width(260);
win.endRow();

win.endCard();

// 3. Add interactive button with event callback & dialog prompt
win
  .addButton("🚀 Submit Profile", (w) => {
    const vals = w.getFormValues();
    w.showAlert(
      `✅ Profile created for ${vals.txtName || "User"} (${vals.cmbPlan})!`,
    );
  })
  .bg("#0284c7")
  .color("#ffffff")
  .bold()
  .width(180)
  .height(40);

// 4. Launch window
win.run();
```

### Key Features:

- **`vlang_simplegui` API Parity**: 100% API compatibility with `vlang_simplegui` (`new_simple_window()`, `add_input()`, `add_button()`, `hasControl()`, `listControls()`, `requireControl()`, `listThemes()`, `getTheme()`, `homeDir()`, `tempDir()`, `desktopDir()`, `documentsDir()`, `downloadsDir()`).
- **Multi-Window & Application Lifecycle**: Distinct `win.close()` / `win.close_window()` (closes current window handle without terminating process for multi-window support) and `win.exit()` / `win.quit()` / `win.exitApp()` / `win.quit_application()` (terminates process via `process.exit(code)`).
- **Fluent Method Chaining**: Chain styling & behavior modifiers (`.width()`, `.height()`, `.bg()`, `.color()`, `.bold()`, `.align()`, `.tooltip()`, `.onClick()`, `.onChange()`).
- **Form & Labeled Helpers**: `addFormField()`, `addFormPassword()`, `addFormDropdown()`, `addFormDatePicker()`, `addFormSwitch()`, `addFormSlider()`, `addFormNumber()`, `addHeading()`.
- **Typed Value Accessors**: `getText(id)`, `setText(id, val)`, `setHtml(id, html)`, `getBool(id)`, `setBool(id, val)`, `getInt(id)`, `setInt(id, val)`, `getFloat(id)`, `setFloat(id, val)`.
- **Media, Code & HTML Views**: `addHtmlView(id, initialHtml)` / `add_html_view(...)` for dedicated rich HTML/Markdown renderers, `addCodeView()`, `addImageView()`.
- **Real-Time Keystroke & Input Synchronization**: Immediate `oninput` bridge synchronization for `<input>` and `<textarea>` controls ensures typed values sync instantly to Bun's `formValuesStore` and trigger `onChange` listeners without requiring focus loss / blur.
- **Auto-Reflowing Layout Containers**: `beginRow()` / `endRow()`, `beginGrid(cols)`, `endGrid()`, `beginCard(title)`, `endCard()`, `beginFlex()`, `endFlex()`.
- **Form Value Serialization**: `win.getFormValues()`, `win.setFormValues()`, `win.getValue(id)`, `win.setValue(id, val)`.
- **Native Dialogs & OS APIs**: `showAlert()`, `showConfirm()`, `showPrompt()`, `copyToClipboard()`, `setAlwaysOnTop()`, `toggleFullscreen()`.
- **Non-Visual Timer Loop**: `win.addTimer(intervalMs, onTick)`.
- **Demos**: `bun run demo:simplegui`, `bun run demo:simplegui_all`, or `bun run demo:ergonomics`.

---

<a id="documentation-reference-apimd-vs-simplegui_apimd"></a>
<a id="documentation-reference--apimd-vs-simplegui_apimd"></a>

## 📚 Documentation Reference: docs/API.md vs. docs/SIMPLEGUI_API.md

**Bun RAD Studio** provides dedicated documentation guides inside the `docs/` folder:

| Feature / Topic       | 📖 [docs/API.md](docs/API.md)                                                          | 🎨 [docs/SIMPLEGUI_API.md](docs/SIMPLEGUI_API.md)                                         |
| --------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Primary Scope**     | **Visual RAD Studio IDE & Core Engine**                                                | **Declarative Code-First `simplegui` Module**                                             |
| **Approach**          | Drag-and-drop canvas, Object Inspector, visual layout grid                             | Pure TypeScript code layout with fluent method chaining                                   |
| **Data Architecture** | `FormSpec` JSON schema, visual control properties, anchors & docking                   | `SimpleWindow` instance, auto-reflowing containers (`beginRow`, `beginCard`, `beginGrid`) |
| **IPC & Backend**     | Low-level Webview IPC bindings (`wv.bind(...)`), runtime helper methods                | High-level TypeScript methods (`getFormValues()`, `showAlert()`, `saveFormToFile()`)      |
| **Code Exporters**    | Multi-target generators (Bun TS, React + Tailwind, Vue 3, Python CustomTkinter, HTML5) | Direct native execution via Bun (`win.run()`)                                             |
| **Target Use Case**   | Visual app design, form spec JSON inspection, multi-framework exporting                | Rapid code-driven desktop app development without a visual designer                       |

<a id="summary-of-api-files"></a>

### 📖 Summary of Documentation in `docs/`

- **[docs/API.md](docs/API.md)**: Technical specification for the **Visual RAD Designer Studio**. Documents the `FormSpec` JSON data schema, 70+ visual component definitions, low-level Webview IPC protocol, window placement APIs, and code generator architectures.
- **[docs/SIMPLEGUI_API.md](docs/SIMPLEGUI_API.md)**: Beginner-friendly developer reference for the **Declarative `simplegui` Module**. Documents window creation, reflowing card/grid/row layouts, fluent styling modifiers, popups/dialogs, timers, group operations, state helpers, and JSON settings persistence.
- **[docs/THEMES.md](docs/THEMES.md)**: Complete visual gallery of all 63 built-in themes with screenshots, color palettes, launch commands, and categorized breakdowns.
- **[docs/SYSTEM_UTILITIES_API.md](docs/SYSTEM_UTILITIES_API.md)**: Reference guide for embedded system utilities and command-line companion tools.
- **[docs/userguides/](docs/userguides/README.md)**: Step-by-step user guides and screenshots for every desktop workstation application.

---

<a id="keyboard-shortcuts--power-actions"></a>

## ⌨️ Keyboard Shortcuts & Power Actions

| Shortcut                                                | Action                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------- |
| **F5**                                                  | Launch Live App Preview Window                                    |
| **Right Option + /**                                    | Toggle native fullscreen in desktop apps                          |
| **Right Option + ]** / **Right Option + [**             | Next / previous available app theme (wraps around)                |
| **Right Option + T**                                    | Open the theme gallery (or focus the app's theme list)            |
| **⌘ + F** / **Ctrl + F** / **Fn + F** / **F11**         | Toggle Native Borderless Fullscreen Mode                          |
| **⌘ + M** / **Ctrl + M** / **Alt + M**                  | Minimize Application Window (auto-exits fullscreen space)         |
| **⌘ + H** / **Ctrl + H**                                | Hide Application Window (`[NSApp hide:]`)                         |
| **⌘ + Shift + T** / **Ctrl + Shift + T** / **Alt + T**  | Toggle Always on Top (Window Pinning)                             |
| **⌘ + Shift + C** / **Ctrl + Shift + C**                | Center Window on Screen                                           |
| **⌘ + Q** / **⌘ + W** / **Alt + F4** / **Ctrl + Q**     | Terminate & Quit Application (`process.exit(0)`)                  |
| **Left Alt + Left Alt** (Double-tap Left Option on Mac) | Fast Close & Terminate Application                                |
| **Cmd / Ctrl + (+ / - / 0)**                            | Zoom in, Zoom out, Reset zoom (100%)                              |
| **⌘ + C** / **Ctrl + C**                                | Copy selected control(s) to clipboard buffer                      |
| **⌘ + V** / **Ctrl + V**                                | Paste copied control(s) at cursor position                        |
| **⌘ + D** / **Ctrl + D**                                | Duplicate selected control(s)                                     |
| **⌘ + A** / **Ctrl + A**                                | Select all controls on canvas                                     |
| **⌘ + Z** / **Ctrl + Z**                                | Undo action                                                       |
| **⌘ + Shift + Z**                                       | Redo action                                                       |
| **Delete** / **Backspace**                              | Delete selected control(s)                                        |
| **Arrow Keys**                                          | Nudge selected control(s) position by 1px                         |
| **Shift + Arrow Keys**                                  | Nudge selected control(s) position by 8px (Grid snap)             |
| **Space + Mouse Drag**                                  | Pan canvas workspace view                                         |
| **Cmd / Ctrl + Mouse Wheel**                            | Zoom canvas workspace (50% – 200%)                                |
| **Escape**                                              | Deselect controls / Close modals / Cancel; never exits fullscreen |

---

<a id="project-structure"></a>

## 📂 Project Structure

```
bun_rad_studio/
├── index.ts           # Main Bun entry point, FFI Window Manager & Webview IPC runner
├── package.json       # Dependencies, scripts (build, build:binary, build:all, clean, demos)
├── tsconfig.json      # TypeScript compiler settings
├── README.md          # Main Documentation & User Guide
├── docs/              # Documentation Directory (all guides except README.md)
│   ├── API.md             # Visual RAD Designer API & FormSpec JSON Schema Specification
│   ├── SIMPLEGUI_API.md   # Declarative Code-First SimpleGUI API Guide & Reference
│   ├── THEMES.md          # Complete 63-Theme Visual Gallery & Reference
│   ├── SYSTEM_UTILITIES_API.md # CLI & System Utilities Reference
│   └── userguides/        # Application User Guides & Screenshots
├── scripts/
│   └── build.ts       # Dist build orchestrator (lib + binary targets)
├── src/
│   ├── ide.html       # Complete RAD Designer Studio HTML5/CSS3/JS Application
│   └── simplegui.ts   # Declarative SimpleGUI module
├── demos/             # 18 Executable demo applications (bun run demo:*)
├── tests/             # Comprehensive test suite (bun test)
└── dist/              # Build output (generated by bun run build)
    ├── index.js       # Bundled ESM library
    ├── simplegui.js   # Bundled SimpleGUI module
    ├── src/ide.html   # Copied RAD Studio asset
    └── bun_rad_studio # Standalone binary (bun run build:binary)
```

---

<a id="related-rad--gui-ecosystem-projects"></a>

## 🌟 Related RAD & GUI Ecosystem Projects

Explore sister projects and complementary GUI frameworks, templates, and RAD visual design suites:

| Project                                                                                                  | Primary Stack                 | Architecture & Description                                                                                                                                                                                                                                                |
| :------------------------------------------------------------------------------------------------------- | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **[simple_gg](https://github.com/codecaine-zz/simple_gg)**                                               | V (vlang) + Sokol / gg        | Lightweight, cross-platform hardware-accelerated GUI framework with zero C/Obj-C dependencies. Delivers 47 desktop studio workstations, 49 companion CLIs, 34 themes, and reactive state persistence.                                                                     |
| **[Vlang Webview RAD Studio](https://github.com/codecaine-zz/vlang_webview_rad_studio)**                 | V (vlang) + Native OS Webview | Cross-platform visual Rapid Application Development (RAD) IDE & enterprise desktop suite. Borland Delphi/VB-inspired form designer with 70+ controls, 42 desktop themes, 16 enterprise studio applications, 16 companion CLIs, and standalone `.app`/`.exe`/ELF packager. |
| **[Vlang macOS Webview App Template](https://github.com/codecaine-zz/vlang_macos_webview_app_template)** | V (vlang) + Cocoa Webview     | Standalone native macOS `.app` desktop application template for V using `ttytm.webview`, Cocoa Objective-C window helper integration (`window_helper.m`), 9-point screen placement geometry, stay-on-top pinning, and two-way IPC.                                        |
| **[vlang_simplegui](https://github.com/codecaine-zz/vlang_simplegui)**                                   | V (vlang) + Native GUI        | Declarative macOS-native GUI starter framework written in V, featuring fluent builder syntax, reactive two-way value synchronization, KPI dashboards, sortable tables, and dynamic live theme switching across 42 themes.                                                 |

### Notable Open-Source Webview Frameworks

- **[pywebview](https://github.com/r0x0r/pywebview)** - Lightweight, cross-platform native GUI window wrapper around OS webviews for Python applications by Roman Sirokov (`r0x0r`) and community.
- **[Neutralinojs](https://github.com/neutralinojs/neutralinojs)** - Portable, lightweight cross-platform desktop application development framework using web technologies and native webview by the Neutralinojs organization.

---

<a id="support--donations"></a>

## 💙 Support & Donations

Bun RAD Studio is free and MIT licensed. If it saves you time and you would like to help keep it going, you can donate with PayPal. Thank you! Starring the repository and reporting problems helps just as much.

|                           Click                            |                                                             Scan with your phone                                                             |  In a terminal   |
| :--------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------: | :--------------: |
| [**paypal.me/codecaine81**](https://paypal.me/codecaine81) | <a href="https://paypal.me/codecaine81"><img src="docs/images/donate-paypal-qr.png" alt="QR code for paypal.me/codecaine81" width="140"></a> | `bun run donate` |

GitHub also shows a **Sponsor** button on the repository page (from `.github/FUNDING.yml`).

---

<a id="license"></a>

## 📄 License

- **Software & Source Code:** MIT License © Jerome Scott. See [LICENSE](LICENSE).
- **Original Music & Lyric Videos (`music lyrics` & `youtube_ready_mp3` release packs):** Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/) © Codecaine (Jerome Scott). You are free to use, share, remix, and include these songs and lyric videos in your own videos, streams, games, and projects (including commercially) as long as you give credit to **Codecaine** (`Music by Codecaine — https://github.com/codecaine-zz/bun_rad_studio`).

Dependencies installed by `bun install` (for example `webview-bun`) keep their own licenses. Third-party code or media inside `resources/` was **not** audited for license terms.
