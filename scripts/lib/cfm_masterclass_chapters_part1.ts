/**
 * Codecaine File Manager v1.6.15 — macOS Visual Master Class
 * Part 1: Chapters 00–07 (Intro, Window Tour, Navigation/Tabs/Tree, Views/Quickbar/Palette,
 *         Create/Copy/Dual/Queue, Safety/Recycle/Graveyard/Archives, Quick Look Pro, Inspector/Perms/Lock)
 */
import { HOME_PLACEHOLDER, type MasterChapter } from "./cfm_masterclass_engine";

export const chaptersPart1: MasterChapter[] = [
  {
    id: "00_intro",
    num: 0,
    badge: "MASTER CLASS · HOLIDAY EDITION",
    title: "Codecaine File Manager v1.6.16",
    subtitle:
      "Complete macOS visual documentation guide in the Christmas Eve Nutcracker holiday theme - pure voice narration (no background music), Holiday Themes Tour, live TTS Read-Along demos, and every tool & studio.",
    pills: [
      "Christmas Holiday Theme",
      "Pure Voice · No Background Music",
      "Live TTS Read-Along Demos",
      "Holiday Themes Variety Tour",
      "358 Themes (34 Master · 18 Holiday)",
      "4 Embedded Database Studios",
    ],
    keycaps: ["brew install --cask codecaine-file-manager"],
    kind: "title_card",
    steps: [
      {
        id: "welcome",
        title: "Welcome to the Complete macOS Visual Master Class",
        detail:
          "Christmas Eve Nutcracker Edition · Pure Voice Narration · Zero Background Music",
        keycaps: ["v1.6.16", "Bun 1.5"],
        say: "Welcome to the complete visual master class for Codecaine File Manager version 1.6.16 on macOS, showcased in the Christmas Eve Nutcracker holiday theme with pure narration and no background music. Every clip in this updated guide is freshly recorded live against the latest release with zero errors and zero real user data. We will walk through every window region, shortcut, the integrated macOS terminal, all thirty-six Power Tool studios, live Text-to-Speech Read-Along examples, our handcrafted Holiday Themes collection, local AI studios, and all four embedded database workbenches. Let's get started.",
      },
    ],
  },

  {
    id: "01_window_tour",
    num: 1,
    badge: "CH 01 · WINDOW ANATOMY",
    title: "The File Manager Window on macOS",
    subtitle:
      "Welcome screen, ergonomic zero-scroll viewbar, AI & Voice studio group, adaptive single-row toolbar, tab strip, sidebar, virtualized file list, and status bar.",
    pills: [
      "First-Run Welcome",
      "Zero-Scroll Viewbar",
      "Adaptive Toolbar",
      "Virtual List",
    ],
    keycaps: ["⌥1–⌥5 Views", "⌥6 Focus", "⌥7 Places"],
    kind: "live",
    welcome: true,
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "welcome_dialog",
        title: "First-Run Welcome Screen",
        detail:
          "Plain-language quick start shown once on a fresh macOS install",
        keycaps: ["Enter"],
        say: "When you launch Codecaine File Manager for the very first time on macOS, a clean Welcome dialog greets you and summarizes how to browse safely. Click Start to jump straight into your workspace.",
        act: async (d) => {
          await d.waitFor(".dialog button >> Start", 6000);
          await d.hover(".dialog", 900);
          await d.spotlight(".dialog", "First-Run Welcome Dialog");
          await d.wait(1200);
          await d.clearSpotlight();
          await d.click(".dialog button >> Start", { pause: 700 });
        },
      },
      {
        id: "viewbar_tour",
        title: "Top Viewbar & AI/Voice Studio Pill Track",
        detail:
          "Places (⌥7), Views (⌥1–⌥5), Themes, recessed AI & Voice group, Command Palette, Focus (⌥6), and Clock",
        keycaps: ["⌥1–⌥5", "⌥6", "⌥7"],
        qaShot: "ch01_main_window.png",
        say: "Along the very top is the ergonomic zero-scroll viewbar. On the left, Places toggles the sidebar with Option 7, and the five-button switcher jumps between Files, Home, Tools, Split, and Dual views with Option 1 through Option 5. Next sits the Themes menu, followed by the recessed AI and Voice studio track holding Ollama AI, Bionic AI, Ollama TTS, and Audio to Text. On the right are the Command Palette button, Focus mode with Option 6, and the live clock—click it to switch between twelve-hour and twenty-four-hour time.",
        act: async (d) => {
          await d.spotlight("#sidebar-toggle", "Toggle Sidebar (⌥7)");
          await d.hover("#sidebar-toggle", 700);
          await d.spotlight("#view-switch", "5 Workspace Views (⌥1–⌥5)");
          await d.hover("#view-switch", 900);
          await d.spotlight("#viewbar-studios", "Grouped AI & Voice Studios");
          await d.hover("#viewbar-studios", 1100);
          await d.spotlight("#viewbar-palette", "Command Palette (⌘⇧P)");
          await d.hover("#viewbar-palette", 700);
          await d.spotlight("#fm-clock", "12h / 24h Live Clock");
          await d.click("#fm-clock", { pause: 650 });
          await d.click("#fm-clock", { pause: 450 });
        },
      },
      {
        id: "toolbar_tour",
        title: "Adaptive Single-Row Action Toolbar",
        detail:
          "Navigation, Create, Select/Terminal, Clipboard, Edit/Delete, Undo/Activity, View/Favorites/Recent/Details/Lock, and ⋯ More overflow",
        keycaps: ["⌘Z", "⋯ More"],
        say: "Directly below the viewbar is the single-row action toolbar. It groups navigation, creating new folders, files, SQLite databases, and templates, selecting items and copying terminal paths, clipboard actions, rename, gentle delete, Undo, Activity history, View, Favorites, Recent, Details, Lock, Convert, Tools, Databases, Games, Terminal, Settings, and Help. On narrower windows, buttons that do not fit tuck neatly into the More menu on the right so nothing ever wraps or clips.",
        act: async (d) => {
          await d.spotlight("#toolbar-row", "Adaptive Single-Row Toolbar");
          for (const id of [
            "#tool-back",
            "#tool-newFolder",
            "#tool-copy",
            "#tool-undo",
            "#tool-view",
            "#tool-lock",
          ]) {
            await d.hover(id, 420);
          }
          await d.hover("#tool-more", 650);
        },
      },
      {
        id: "tab_address_quickbar",
        title: "Folder Tabs, Breadcrumb Address Bar & Quickbar",
        detail:
          "Independent folder tabs, clickable path steps, Favorite star, Copy Path, Search, and instant Quick-Filter controls",
        keycaps: ["⌘T", "⌘L", "⌘⌥F"],
        say: "Next come three productivity strips stacked tightly together. The Folder Tab bar lets you keep multiple folders open at once, just like browser tabs. The Address bar shows clickable breadcrumbs, a star to pin favorites, a one-click copy-path button, a pencil icon for typing a path directly, and recursive Search on the right. Underneath sits the Quickbar for instant filtering, file-category chips, on-demand folder sizes, grouping, row density, and starter templates.",
        act: async (d) => {
          await d.spotlight("#tabbar", "Folder Tabs (⌘T)");
          await d.hover("#tabbar", 800);
          await d.spotlight("#addressbar", "Address Bar (⌘L) & Search");
          await d.hover("#crumbs", 650);
          await d.hover("#search", 650);
          await d.spotlight("#quickbar", "Quick-Filter & View Bar (⌘⌥F)");
          await d.hover("#quickbar", 900);
        },
      },
      {
        id: "sidebar_list_status",
        title: "Sidebar, Virtualized File List & Status Bar",
        detail:
          "macOS Places, drives free-space meter, sortable headers (v1.6.14 viewport virtualization), Details toggle, and bottom status controls",
        keycaps: ["⌘1–⌘3", "⌘J"],
        say: "On the left is the Places sidebar with Favorites, standard macOS folders like Documents, Downloads, and Pictures, Drives with live free-space bars, an expandable Folder tree, Color Tags, Recent files, and the Recycle Bin. In the center is the viewport-virtualized file list—introduced in version 1.6.14 so folders with thousands of files scroll effortlessly. Click any column header like Size or Name to sort. Along the bottom status bar you will find live item counts, the persistent Terminal button, quick Details, List, and Icons toggles, and the World Time Zones clock button.",
        act: async (d) => {
          await d.spotlight("#sidebar", "Places, Drives, Tree & Tags");
          await d.hover("#sidebar", 800);
          await d.spotlight("#list-head", "Click Column Headers to Sort");
          await d.click("#list-head >> Size", { pause: 650 });
          await d.click("#list-head >> Name", { pause: 650 });
          await d.spotlight(
            "#status",
            "Status Bar · Terminal (⌘J) · Views · Clock",
          );
          await d.hover("#status-terminal", 600);
          await d.hover("#status-views", 600);
        },
      },
    ],
  },

  {
    id: "02_navigation_tabs_tree",
    num: 2,
    badge: "CH 02 · NAVIGATION",
    title: "Moving Around, Folder Tabs & Tree",
    subtitle:
      "Every way to navigate on macOS: double-click, breadcrumbs, subfolder peek, Back/Forward/Up, keyboard type-ahead, favorites, tabs, and the folder tree.",
    pills: [
      "Breadcrumb Peek",
      "Type-Ahead Jump",
      "24-Tab Session Restore",
      "Lazy Folder Tree",
    ],
    keycaps: ["⌘[ / ⌘]", "⌘↑", "⌘L", "⌘T"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "double_click_history",
        title: "Open Folders, Breadcrumbs & History Buttons",
        detail:
          "Double-click docs or src, jump via breadcrumb trail, and step with Back (⌘[), Forward (⌘]), and Up (⌘↑)",
        keycaps: ["⌘[", "⌘]", "⌘↑"],
        say: "Double-click any folder, such as docs, to open it. Every folder along the route appears as a clickable breadcrumb button at the top—click shop-app to jump straight back. You can also step through history with Back and Forward, or climb one level with Up.",
        act: async (d) => {
          await d.row("docs", "dblclick", { pause: 750 });
          await d.spotlight("#crumbs", "Clickable Breadcrumb Trail");
          await d.click("#crumbs button >> shop-app", { pause: 750 });
          await d.row("src", "dblclick", { pause: 700 });
          await d.click("#tool-back", { pause: 650 });
          await d.click("#tool-forward", { pause: 650 });
          await d.click("#tool-up", { pause: 650 });
        },
      },
      {
        id: "keyboard_typeahead",
        title: "Keyboard Arrows & Instant Type-Ahead Jumping",
        detail:
          "Move with ↑ / ↓, open with Enter, and type letters like 'rea' to jump straight to README.md",
        keycaps: ["↑ ↓", "Enter", "rea"],
        say: "For pure keyboard speed, click a row and use the up and down arrows to move, Enter to open a folder, and Backspace to climb up. Even better, start typing the first few letters of a filename—typing R, E, A jumps immediately to README dot md.",
        act: async (d) => {
          await d.row("docs", "click", { pause: 450 });
          await d.key("ArrowDown", "↓");
          await d.key("ArrowUp", "↑");
          await d.type("rea", 180);
          await d.wait(700);
          await d.spotlight("#list .row.selected", "Instant Type-Ahead Match");
          await d.wait(800);
        },
      },
      {
        id: "peek_edit_favorites",
        title: "Subfolder Peek, Typed Paths (⌘L) & Pinned Favorites",
        detail:
          "Click ▸ between breadcrumbs to peek siblings, copy path, type ~/Projects/shop-app, and pin with ☆",
        keycaps: ["⌘L", "⌘⇧B"],
        say: "Notice the small arrow between breadcrumbs. Clicking it opens a subfolder peek menu so you can branch sideways without losing your place. Click the clipboard icon to copy the current path, or click the pencil—or press Command L—to type any location using tilde for your home folder. And clicking the star pins the current folder to Favorites in your sidebar.",
        act: async (d) => {
          await d.click("#crumbs .crumb-sep", { pause: 850 });
          await d.key("Escape", "Esc");
          await d.click("#copy-address", { pause: 550 });
          await d.click("#edit-address", { pause: 450 });
          await d.type("~/Projects/shop-app", 45);
          await d.key("Enter", "Enter");
          await d.wait(800);
          await d.waitFor("#pin-folder", 4000);
          await d.spotlight("#pin-folder", "Pin to Favorites");
          await d.click("#pin-folder", { pause: 750 });
        },
      },
      {
        id: "folder_tabs",
        title: "Folder Tabs with Automatic 24-Tab Session Restore",
        detail:
          "Duplicate tab, open new tab (⌘T), keep independent history per tab, and restore sessions automatically on relaunch",
        keycaps: ["⌘T", "⌘⌥W"],
        qaShot: "ch02_tabs_and_tree.png",
        say: "Each folder tab tracks its own location, selection, and history, and Codecaine File Manager automatically remembers up to twenty-four open tabs across restarts. Click Duplicate tab to branch a second view of shop-app, double-click docs inside it, open another fresh tab with the plus button, switch smoothly between them, and close the extra tabs when you are finished.",
        act: async (d) => {
          await d.spotlight("#tabbar", "Independent Folder Tabs");
          await d.click(".fm-tab-dup", { pause: 700 });
          await d.row("docs", "dblclick", { pause: 700 });
          await d.click(".fm-tab-add", { pause: 700 });
          await d.click("#tabbar .fm-tab-select", { pause: 650 });
          await d.click("#tabbar .fm-tab:not(.active) .fm-tab-close", {
            pause: 500,
          });
          await d.click("#tabbar .fm-tab:not(.active) .fm-tab-close", {
            pause: 500,
          });
        },
      },
      {
        id: "folder_tree",
        title: "Expandable Sidebar Folder Tree & Quick Places",
        detail:
          "Lazy-load nested folders in the sidebar, jump to Documents or Downloads, and right-click to open branches in new tabs",
        keycaps: ["⌥7"],
        say: "In the sidebar, expand the Folder tree to browse subdirectories hierarchically on demand without leaving your current view. From there, one click jumps right to Documents, Downloads, or back to your pinned shop-app favorite.",
        act: async (d) => {
          await d.scroll("#sidebar", 240, 5);
          await d.click("[data-tree-toggle]", { pause: 850 });
          await d.spotlight(".folder-tree", "Expandable Folder Tree");
          await d.hover(".folder-tree", 900);
          await d.click("#sidebar .side-item >> Documents", { pause: 650 });
          await d.click("#sidebar .side-item >> shop-app", { pause: 650 });
        },
      },
    ],
  },

  {
    id: "03_views_quickbar_palette",
    num: 3,
    badge: "CH 03 · VIEWS & PALETTE",
    title: "Views, Color Tags, Quickbar & Palette",
    subtitle:
      "Details/List/Icons with v1.6.14 viewport virtualization, hidden dotfiles, 7 color tags, instant folder predicates, Command Palette (⌘⇧P), and 12 starter templates.",
    pills: [
      "Virtual File List",
      "7 Color Tags",
      "Power Filter Predicates",
      "12 Starter Templates",
    ],
    keycaps: ["⌘1–⌘3", "⌘⇧H", "⌘⇧P", "⌘⌥K"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "views_hidden_cols",
        title: "Details, List & Icons Views + Hidden Files (⌘⇧H)",
        detail:
          "Switch layouts from the status bar, toggle hidden dotfiles (.env), and show Extension or Permissions columns",
        keycaps: ["⌘1", "⌘2", "⌘3", "⌘⇧H"],
        say: "Switch between List, Icons, and Details view using the bottom-right buttons or Command 1, 2, and 3. All three layouts use spacer-backed viewport virtualization so even massive folders feel instant. Open the View menu to reveal hidden dotfiles like dot env, and toggle extra columns such as Extension and Permissions.",
        act: async (d) => {
          await d.click("#status-views button >> List", { pause: 800 });
          await d.click("#status-views button >> Icons", { pause: 950 });
          await d.click("#status-views button >> Details", { pause: 700 });
          await d.clickToolbar("view", "View");
          await d.menu("Show hidden files", { pause: 900 });
          await d.clickToolbar("view", "View");
          await d.menu("Column: Permissions", { pause: 850 });
          await d.clickToolbar("view", "View");
          await d.menu("Column: Permissions", { pause: 650 });
        },
      },
      {
        id: "color_tags",
        title: "7 Color Tags & Instant Sidebar Tag Filtering",
        detail:
          "Right-click files to apply Red or Blue tags, filter the folder from the sidebar, and clear in one click",
        say: "Keep projects organized with seven color tags. Right-click README dot md and tag it Red, then tag package dot json Blue. Click Red inside the sidebar Tags section to isolate only matching items, and clear the filter whenever you are ready.",
        act: async (d) => {
          await d.row("README.md", "rclick", { pause: 550 });
          await d.menu("Tag: Red", { pause: 650 });
          await d.row("package.json", "rclick", { pause: 550 });
          await d.menu("Tag: Blue", { pause: 650 });
          await d.click('[data-tag-filter="red"]', { pause: 950 });
          await d.spotlight("#list", "Filtered to Red Tag");
          await d.wait(650);
          await d.click("[data-tag-clear-filter]", { pause: 600 });
        },
      },
      {
        id: "quickbar_predicates",
        title: "On-Demand Folder Sizes, Kind Chips & Filter Predicates",
        detail:
          "Compute folder sizes live, click Code/Docs chips, and filter with ext:ts,md, size:>1mb, date:today, or -node_modules",
        keycaps: ["⌘⌥F"],
        qaShot: "ch03_views_quickbar.png",
        say: "On the Quickbar, click Sizes to calculate exact recursive byte totals for every folder in view. Use the live category chips like Code and Docs to slice the folder instantly, or type power predicates in the filter box—such as E X T colon T S comma M D—to match multiple extensions at once.",
        act: async (d) => {
          await d.spotlight("#quickbar", "Quickbar Controls & Live Predicates");
          await d.click("#qb-sizes-btn", { pause: 850 });
          await d.click('#kind-chips [data-kind-chip="code"]', { pause: 750 });
          await d.click('#kind-chips [data-kind-chip="document"]', {
            pause: 750,
          });
          await d.click('#kind-chips [data-kind-chip="all"]', { pause: 650 });
          await d.click("#quick-filter", { pause: 350 });
          await d.type("ext:ts,md", 75);
          await d.wait(900);
          await d.click("#quick-filter-clear", { pause: 550 });
        },
      },
      {
        id: "group_density_select",
        title: "Pattern Selection, Group By & Row Density Pills",
        detail:
          "Select by pattern (🎯 Select…), group files by Kind/Date/Size, and switch Compact/Comfortable/Spacious density",
        say: "Next to the chips, Select opens pattern-based multi-selection, Group organizes your folder under collapsible section headers by Kind, Date, or Size, and Density toggles between Compact, Comfortable, and Spacious rows.",
        act: async (d) => {
          await d.click("#qb-group-btn", { pause: 550 });
          await d.menu("Group by: Kind", { pause: 950 });
          await d.click("#qb-group-btn", { pause: 500 });
          await d.menu("Group by: None", { pause: 550 });
          await d.click("#qb-density-btn", { pause: 500 });
          await d.menu("Density: Compact", { pause: 800 });
          await d.click("#qb-density-btn", { pause: 500 });
          await d.menu("Density: Comfortable", { pause: 550 });
          await d.click("#qb-select-btn", { pause: 750 });
          await d.hover(".dialog", 650);
          await d.closeModals();
        },
      },
      {
        id: "command_palette_templates",
        title: "Command Palette (⌘⇧P) & 12 Starter Templates (⌘⌥K)",
        detail:
          "Fuzzy-search actions, tabs, tools, templates, tags & themes (?tool, +template), then generate ready-to-edit files",
        keycaps: ["⌘⇧P", "⌘⌥K"],
        say: "Press Command Shift P—or click Command in the top bar—to open the Universal Command Palette. Browse category tabs or type prefixes like question mark for tools, then hit Escape. Next, click plus Template—or press Command Option K—to create a new file from twelve ready-to-run templates including TypeScript, SQL schema, Dockerfile, and Markdown.",
        act: async (d) => {
          await d.click("#viewbar-palette", { pause: 750 });
          await d.waitFor("#command-palette-input", 4000);
          await d.click('.cp-cat-btn[data-cp-cat="tools"]', { pause: 650 });
          await d.click('.cp-cat-btn[data-cp-cat="templates"]', { pause: 650 });
          await d.click("#command-palette-input", { pause: 300 });
          await d.type("?rad", 90);
          await d.wait(700);
          await d.closeModals();
          await d.click("#qb-template-btn", { pause: 750 });
          await d.waitFor(".tpl-card", 4000);
          await d.click('.tpl-card[data-tpl-id="typescript"]', { pause: 650 });
          await d.click('.tpl-card[data-tpl-id="sql"]', { pause: 750 });
          await d.dialog("Create File", { pause: 850 });
        },
      },
    ],
  },

  {
    id: "04_create_copy_dual_queue",
    num: 4,
    badge: "CH 04 · OPS & DUAL-PANE",
    title: "Select, Create, Copy, Dual-Pane & Queue",
    subtitle:
      "Multi-select, inline rename (F2), multi-step Undo (⌘Z), safe Keep-Both conflict resolution, Dual-Pane Commander (F5/F6), background tasks, and Activity log.",
    pills: [
      "Non-Overwriting Copy",
      "Dual-Pane (F5 / F6)",
      "Background Queue",
      "Persistent Activity",
    ],
    keycaps: ["⌘C / ⌘V", "F2", "F5 / F6", "⌘Z"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "create_rename_undo",
        title: "Multi-Select, New Folder/File, F2 Rename & Undo",
        detail:
          "Use ⌘+Click and Shift+Click, create Invoices and notes.txt, rename with F2, and reverse cleanly with ⌘Z",
        keycaps: ["⌘A", "F2", "⌘Z"],
        say: "Hold Command to toggle individual rows, Shift to select a range, or press Command A for everything. Click New folder to create Invoices, New file to create notes dot txt, and press F2 to rename it inline to ideas dot txt. Pressing Undo—or Command Z—walks each change straight back safely.",
        act: async (d) => {
          await d.row("README.md", "click", { pause: 450 });
          await d.row("package.json", "click", { extend: "ctrl", pause: 450 });
          await d.key("Meta+a", "⌘ A");
          await d.key("Escape", "Esc");
          await d.clickToolbar("newFolder", "New folder");
          await d.key("Meta+a", "⌘ A");
          await d.type("Invoices", 65);
          await d.key("Enter", "Enter");
          await d.wait(500);
          await d.clickToolbar("newFile", "New file");
          await d.key("Meta+a", "⌘ A");
          await d.type("notes.txt", 65);
          await d.key("Enter", "Enter");
          await d.wait(500);
          await d.row("notes.txt", "click", { pause: 400 });
          await d.key("F2", "F2");
          await d.key("Meta+a", "⌘ A");
          await d.type("ideas.txt", 65);
          await d.key("Enter", "Enter");
          await d.wait(600);
          await d.clickToolbar("undo", "Undo");
          await d.clickToolbar("undo", "Undo");
        },
      },
      {
        id: "copy_conflict_keep_both",
        title: "Safe Copy, Duplicate & Name-Clash Dialog",
        detail:
          "Copying budget.csv into Desktop/Backup never overwrites silently—Keep both creates budget (2).csv",
        keycaps: ["⌘C", "⌘V", "Keep both"],
        say: "Copy and Paste work across any folder—and if a destination already holds a file with the same name, Codecaine File Manager never overwrites it silently. Copying budget dot csv into Backup pauses and lets you pick Keep both, Replace, Skip, or Cancel. Keep both preserves both files safely.",
        act: async (d) => {
          await d.click("#sidebar .side-item >> Documents", { pause: 650 });
          await d.row("budget.csv", "click", { pause: 450 });
          await d.key("Meta+c", "⌘ C");
          await d.click("#sidebar .side-item >> Desktop", { pause: 650 });
          await d.row("Backup", "dblclick", { pause: 650 });
          await d.key("Meta+v", "⌘ V");
          await d.waitFor(".dialog", 5000);
          await d.spotlight(".dialog", "Safe Name-Clash Resolution");
          await d.wait(850);
          await d.dialog("Keep both", { pause: 950 });
        },
      },
      {
        id: "dual_pane_commander",
        title: "Dual-Pane Commander View (⌥5) with F5 Copy & F6 Move",
        detail:
          "Two independent side-by-side folders, compact ⚙ Options menu in narrow panes, Tab switching, and F5/F6 transfers",
        keycaps: ["⌥5", "F5", "F6", "Tab"],
        qaShot: "ch04_dual_pane.png",
        say: "For fast folder-to-folder work, click Dual—or press Option 5. You get two independent panes side by side, each with its own tabs, breadcrumb path, and quick-options dropdown. Select an item and press F5 to copy it to the opposite pane, or F6 to move it.",
        act: async (d) => {
          await d.click("#sidebar .side-item >> Documents", { pause: 650 });
          await d.click("#view-dual", { pause: 850 });
          await d.spotlight("#dual-pane", "Independent Second Folder Pane");
          await d.row("meeting-notes.txt", "click", { pause: 550 });
          await d.key("F5", "F5");
          await d.wait(900);
          await d.click("#view-files", { pause: 650 });
        },
      },
      {
        id: "activity_history",
        title: "Background Task Queue & Persistent Activity Log",
        detail:
          "Track progress, cancel cleanly, retry failed items, and audit the newest 200 operations in Activity",
        keycaps: ["Activity"],
        say: "Long transfers run inside the background task queue so you can keep browsing without freezing the window. Clicking Activity on the toolbar opens a persistent history of your copies, moves, and renames, keeping only paths, counts, and outcomes—never file contents.",
        act: async (d) => {
          await d.clickToolbar("activity", "Activity");
          await d.waitFor(".dialog", 4000);
          await d.spotlight(".dialog", "Persistent File Operation History");
          await d.wait(1200);
          await d.dialog("Close", { pause: 600 });
        },
      },
    ],
  },

  {
    id: "05_safety_recycle_grave_archives",
    num: 5,
    badge: "CH 05 · SAFETY & ARCHIVES",
    title: "Recycle Bin, Review Plans, Graveyard & Zip",
    subtitle:
      "Gentle Delete & Restore, two-confirmation permanent deletion, Rip Graveyard recovery, floating Selection Bar, Zip (⌘⇧Z), and Extract (⌘⇧E).",
    pills: [
      "Recycle Bin + Undo",
      "2-Step Permanent Delete",
      "Rip Graveyard",
      "Zip & Multi-Format Extract",
    ],
    keycaps: ["⌘⌫", "⇧Delete", "⌘⇧Z", "⌘⇧E"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "recycle_restore",
        title: "Gentle Delete (⌘⌫) & Restore from Recycle Bin",
        detail:
          "Items move to the app's Recycle Bin with original path and timestamp intact, ready for one-click Restore",
        keycaps: ["⌘⌫"],
        say: "Pressing Delete—or Command Backspace on macOS—never destroys a file immediately. It moves the item into the built-in Recycle Bin. Open the Recycle Bin from the sidebar, review when and where the folder came from, and click Restore to return it exactly where it belonged.",
        act: async (d) => {
          await d.row("to-delete", "click", { pause: 500 });
          await d.clickToolbar("delete", "Delete");
          await d.wait(650);
          await d.click("#sidebar .side-item >> Recycle Bin", { pause: 850 });
          await d.spotlight("#list", "Recycle Bin with Original Locations");
          await d.row("to-delete", "click", { pause: 550 });
          await d.clickToolbar("restore", "Restore");
          await d.wait(650);
          await d.click("#tool-back", { pause: 650 });
        },
      },
      {
        id: "two_step_permanent_delete",
        title: "Review Before Anything Changes (2-Confirmation Safety)",
        detail:
          "Shift+Delete opens an honest recovery matrix—Apply stays locked until both confirmation boxes are checked",
        keycaps: ["⇧Delete"],
        qaShot: "ch05_review_plan.png",
        say: "If you press Shift Delete to delete permanently, the Review Before Anything Changes dialog appears. It clearly reports which recovery options really exist—here, Undo is unavailable—and keeps the Apply button disabled until you tick both safety confirmations. We will click Cancel to keep our sample file intact.",
        act: async (d) => {
          await d.row("old-draft-to-bury.txt", "click", { pause: 450 });
          await d.key("Shift+Delete", "⇧ Delete");
          await d.waitFor(".dialog .plan-summary", 5000);
          await d.spotlight(".plan-recovery", "Honest Recovery Matrix");
          await d.click("#plan-approve", { pause: 600 });
          await d.click("#plan-permanent", { pause: 750 });
          await d.dialog("Cancel", { pause: 600 });
        },
      },
      {
        id: "rip_graveyard",
        title: "Rip Graveyard: Bury & Bulk Restore",
        detail:
          "Shared with Rip Studio and the rip CLI; preserves original path, byte size, and burial timestamp",
        keycaps: ["⌥⌫"],
        say: "Codecaine File Manager also includes the Rip Graveyard—a secondary safety vault shared with Rip Studio and the rip command-line utility. Burying a file removes it from your folder while logging its exact origin so you can open the Graveyard tab, select everything, and restore it in one click.",
        act: async (d) => {
          await d.eval(`(async () => {
            const { call } = await import('/ui/api.js');
            const { currentPath } = await import('/ui/state.js');
            const folder = currentPath();
            if (folder) await call('grave/bury', { paths: [folder + '/old-draft-to-bury.txt'] }).catch(() => {});
          })()`);
          await d.openPowerTab("grave");
          await d.spotlight("#power-pane-grave", "Shared Rip Graveyard Vault");
          await d.click("#power-body .pw-btn >> Select all", { pause: 600 });
          await d.click("#power-body .pw-btn >> Restore", { pause: 800 });
          await d.click("#view-files", { pause: 650 });
        },
      },
      {
        id: "selection_bar_zip_extract",
        title: "Floating Selection Bar, Zip (⌘⇧Z) & Extract (⌘⇧E)",
        detail:
          "Tag, open in studios, compress selections into conflict-free .zip archives, and unpack .zip/.tar.gz/.7z/.zst",
        keycaps: ["⌘⇧Z", "⌘⇧E"],
        say: "Whenever one or more items are selected, the context-aware Selection Bar floats at the bottom with total byte counts, quick color-tag dots, and smart actions. Click Zip—or press Command Shift Z—to pack your selection into a conflict-free archive. Selecting any supported archive lets you unpack it cleanly with Extract or Command Shift E.",
        act: async (d) => {
          await d.row("README.md", "click", { pause: 450 });
          await d.row("package.json", "click", { extend: "ctrl", pause: 450 });
          await d.spotlight("#selection-bar", "Context-Aware Selection Bar");
          await d.click('.sb-tag-btn[data-sb-tag="purple"]', { pause: 550 });
          await d.click('.sb-btn[data-sb-action="zip"]', { pause: 1100 });
          await d.closeModals();
        },
      },
    ],
  },

  {
    id: "06_quicklook_pro",
    num: 6,
    badge: "CH 06 · QUICK LOOK PRO",
    title: "Quick Look (Space), GIF Stepper & 500% Audio",
    subtitle:
      "Fast Bun.Image thumbnails, arrow-key gallery flipping, animated GIF frame stepping, media player with v1.6.12 500% boost, Archive Unpack, CSV sort/filter, and Pretty JSON.",
    pills: [
      "Bun.Image Previews",
      "GIF Frame Stepper",
      "500% Volume Boost",
      "ZIP · CSV · JSON Inspectors",
    ],
    keycaps: ["Space", "← / →", ", / .", "Esc"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Documents/Trip`,
    steps: [
      {
        id: "ql_image_flip",
        title: "Spacebar Image Quick Look & Gallery Flipping",
        detail:
          "Instant photo preview, pixel dimensions badge, 1:1 zoom, Copy picture, and ← / → flipping through the folder",
        keycaps: ["Space", "←", "→"],
        say: "Highlight any photo and press Space to launch Quick Look without opening another app. Check pixel dimensions, zoom one-to-one, copy the picture to your clipboard, jump straight to Image Studio, and press the left and right arrows to flip through the entire folder like a contact sheet.",
        act: async (d) => {
          await d.row("IMG_0001.jpg", "click", { pause: 450 });
          await d.key(" ", "Space");
          await d.waitFor(".ql-head", 5000);
          await d.wait(700);
          await d.key("ArrowRight", "→");
          await d.wait(650);
          await d.key("ArrowRight", "→");
          await d.wait(650);
          await d.key("Escape", "Esc");
        },
      },
      {
        id: "ql_gif_stepper",
        title: "Animated GIF Frame-by-Frame Inspector",
        detail:
          "Pause playback, step single frames with , and ., adjust speed (¼×–4×), and save or copy any frame as PNG",
        keycaps: ["Space", ",", "."],
        say: "Animated GIFs open in a dedicated frame stepper where you can pause, walk frame by frame with comma and period, adjust playback speed from quarter-speed to four-X, and export the exact frame you are inspecting as a clean P N G.",
        act: async (d) => {
          await d.row("animated-demo.gif", "click", { pause: 450 });
          await d.key(" ", "Space");
          await d.waitFor(".ql-head", 5000);
          await d.wait(900);
          await d.key(" ", "Space");
          await d.key(".", ".");
          await d.key(".", ".");
          await d.key("Escape", "Esc");
        },
      },
      {
        id: "ql_media_500",
        title: "Built-In Media Player with 500% Web Audio Boost",
        detail:
          "New in v1.6.12: raise quiet audio/video past 100% up to 500% via Web Audio gain, plus EQ, A–B loop & lyrics",
        keycaps: ["Space", "E", "L"],
        qaShot: "ch06_quicklook_archive.png",
        say: "Open any audio or video file and Quick Look becomes a full media player with queue, ten-band equalizer, A-B loop, speed control, and synced local lyrics. New in version 1.6.12, the volume slider pushes quiet recordings all the way up to five hundred percent using a clean Web Audio gain node.",
        act: async (d) => {
          await d.click("#edit-address", { pause: 350 });
          await d.key("Meta+a", "⌘ A");
          await d.type("~/Media", 50);
          await d.key("Enter", "Enter");
          await d.waitFor("#list .row >> city-clip.mp4", 6000);
          await d.row("city-clip.mp4", "click", { pause: 450 });
          await d.key(" ", "Space");
          await d.waitFor(".mp", 5000);
          await d.eval(`(() => {
            const v = document.querySelector(".mp input[type=range][max='500'], .mp input[aria-label*='olume']");
            if (v) { v.value = "280"; v.dispatchEvent(new Event("input", { bubbles: true })); }
          })()`);
          await d.spotlight(".mp", "Media Player · 500% Web Audio Boost");
          await d.wait(1100);
          await d.qa("ch06_quicklook_media.png");
          await d.key("Escape", "Esc");
        },
      },
      {
        id: "ql_archive_csv_json",
        title: "Archive Quick Look, CSV Table & Pretty JSON",
        detail:
          "Inspect .zip contents + 1-click Unpack, sort & filter CSV tables live, and format minified JSON with Soft-Wrap",
        keycaps: ["Space"],
        say: "Quick Look shines on developer files too. Open a zip archive to browse its file tree and unpack in one click. Open a CSV to sort columns and filter rows live. And open minified JSON to click Pretty JSON and read structured data effortlessly.",
        act: async (d) => {
          await d.click("#edit-address", { pause: 350 });
          await d.type("~/Projects/shop-app", 45);
          await d.key("Enter", "Enter");
          await d.wait(650);
          await d.row("release-bundle.zip", "click", { pause: 400 });
          await d.key(" ", "Space");
          await d.waitFor(".ql-head", 4000);
          await d.wait(1100);
          await d.key("Escape", "Esc");
          await d.row("metrics.csv", "click", { pause: 400 });
          await d.key(" ", "Space");
          await d.waitFor(".ql-head", 4000);
          await d.wait(1100);
          await d.key("Escape", "Esc");
          await d.row("config.min.json", "click", { pause: 400 });
          await d.key(" ", "Space");
          await d.waitFor(".ql-head", 4000);
          await d.click("button >> Pretty JSON", { pause: 750 });
          await d.wait(900);
          await d.key("Escape", "Esc");
        },
      },
    ],
  },

  {
    id: "07_inspector_perms_lock",
    num: 7,
    badge: "CH 07 · INSPECT & ENCRYPT",
    title: "Details, Magic Bytes, Permissions & Lock",
    subtitle:
      "Right-hand Details panel, searchable More info inspector, 1-click checksum verifier, disguised-file detection, macOS POSIX permissions + flags, and AES-256-GCM encryption.",
    pills: [
      "Magic-Byte Sniffing",
      "Dominant Color Palette",
      "POSIX + macOS Flags",
      "AES-256-GCM .radenc",
    ],
    keycaps: ["⌥⇧Enter", "Lock"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Documents/Trip`,
    steps: [
      {
        id: "details_panel",
        title: "Right-Hand Details Panel Preview",
        detail:
          "Toggle the persistent Details strip from the toolbar to inspect live previews, size, dates, and permissions",
        say: "Click Details on the toolbar to pin the right-hand inspector alongside your file list. Selecting any photo or text file immediately displays its preview, byte size, modification date, and permission string.",
        act: async (d) => {
          await d.clickToolbar("info", "Details");
          await d.row("IMG_0001.jpg", "click", { pause: 750 });
          await d.spotlight("#info", "Live Details & Preview Panel");
          await d.row("itinerary.txt", "click", { pause: 850 });
          await d.clickToolbar("info", "Details");
        },
      },
      {
        id: "more_info_palette_hash",
        title: "More Info: Metadata, Color Swatches & Checksum Verifier",
        detail:
          "Search every attribute, copy dominant hex colors, verify pasted SHA-256/MD5 hashes, and save Text/JSON/MD reports",
        keycaps: ["⌥⇧Enter"],
        say: "Right-click a photo and choose More info for deep metadata: image dimensions, color space, clickable dominant color swatches, privacy notes, and cryptographic digests with a one-click checksum verifier. Copy or save the complete report as Text, JSON, or Markdown.",
        act: async (d) => {
          await d.row("IMG_0001.jpg", "rclick", { pause: 500 });
          await d.menu("More info", { pause: 900 });
          await d.waitFor(".dialog .fi-search", 5000);
          await d.spotlight(".dialog", "Deep Metadata, Colors & Hashes");
          await d.click(".dialog .fi-copy-report", { pause: 750 });
          await d.closeModals();
        },
      },
      {
        id: "disguised_file_and_perms",
        title: "Disguised-File Detection & macOS POSIX Permissions",
        detail:
          "Magic-byte badge exposes shell script disguised as receipt.pdf; edit Owner/Group/Others, octal, Locked & Hidden flags",
        qaShot: "ch07_perms_security.png",
        say: "Notice receipt dot PDF carries a warning badge: Codecaine File Manager reads real magic bytes and catches scripts masquerading as harmless documents. Next, right-click itinerary dot txt and open Properties to adjust macOS Owner, Group, and Others permissions synced with the three-digit octal code, plus native Locked and Hidden flags—all undoable with Command Z.",
        act: async (d) => {
          await d.click("#list .type-badge", { pause: 900 });
          await d.wait(700);
          await d.closeModals();
          await d.row("itinerary.txt", "rclick", { pause: 500 });
          await d.menu("Properties", { pause: 850 });
          await d.waitFor(".dialog .perm-section", 5000);
          await d.spotlight(
            ".dialog .perm-section",
            "POSIX Matrix · Octal · Undoable",
          );
          await d.wait(1100);
          await d.closeModals();
        },
      },
      {
        id: "aes_lock_radenc",
        title: "Password-Protect Files with AES-256-GCM (.radenc)",
        detail:
          "Encrypt any file or folder with Argon2id memory-hard KDF, strength meter, and 4-word passphrase generator",
        keycaps: ["⌘⌥L"],
        say: "To lock sensitive files with a password, select an item and click Lock. Codecaine File Manager encrypts it using AES-256-GCM and Argon2id into a portable dot radenc vault file. Click Suggest a passphrase to generate a strong four-word passphrase, encrypt, and unlock right back inside the app anytime.",
        act: async (d) => {
          await d.row("itinerary.txt", "click", { pause: 450 });
          await d.clickToolbar("lock", "Lock");
          await d.waitFor(".dialog", 5000);
          await d.click(".dialog button >> Suggest a passphrase", {
            pause: 900,
          });
          await d.spotlight(".dialog", "AES-256-GCM + Argon2id Encryption");
          await d.click(".dialog .vault-go", { pause: 1300 });
          await d.waitFor(".dialog button >> Close", 9000);
          await d.closeModals();
        },
      },
    ],
  },
];
