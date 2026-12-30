// Built-in ⚡ RAD Studio Power Tool: 1-click Bun 1.5 & RAD scaffolding, 44-module + Bun 1.5 recipe explorer,
// safe live micro-benchmarks, and direct integration with the built-in Code editor & workstation tools.
import { call } from "./api.js";
import { copyToClipboard } from "./copyclip.js";
import { clear, h } from "./dom.js";
import { toast } from "./menus.js";
import { goTo, refresh } from "./nav.js";
import { openPower, registerPowerTab } from "./power.js";
import { currentPath, state } from "./state.js";

const CATEGORIES = [
  "All",
  "Bun 1.5 Native",
  "File & Storage",
  "Data Structures",
  "Strings & Formats",
  "System & Runtime",
  "Network & Web",
  "Functions & Logic",
];

function isDemoQuery() {
  try {
    return (
      typeof window !== "undefined" &&
      String(window.location?.search || "").includes("demo=1")
    );
  } catch {
    return false;
  }
}

function mount(root) {
  root.classList.add("rad-pane");
  let catalog = null;
  let activeTab = "scaffold";
  let activeCategory = "All";
  let loaded = false;

  const status = h(
    "p",
    { class: "rad-status", role: "status", "aria-live": "polite" },
    "Loading RAD Studio catalog…",
  );
  const versionBadge = h("span", { class: "rad-badge" }, "Bun 1.5");
  const modCountBadge = h("span", { class: "rad-badge" }, "44 RAD Modules");
  const nativeBadge = h("span", { class: "rad-badge" }, "8 Native APIs");

  const folderInput = h("input", {
    id: "rad-target-folder",
    type: "text",
    class: "rad-input",
    spellcheck: "false",
    autocomplete: "off",
    placeholder: "/path/to/projects",
  });
  const nameInput = h("input", {
    id: "rad-project-name",
    type: "text",
    class: "rad-input",
    spellcheck: "false",
    autocomplete: "off",
    value: "my-bun-app",
    placeholder: "my-bun-app",
  });
  const searchInput = h("input", {
    id: "rad-module-search",
    type: "search",
    class: "rad-input rad-search",
    spellcheck: "false",
    autocomplete: "off",
    placeholder: "Search 44 RAD modules or Bun 1.5 superpowers…",
    "aria-label": "Search RAD modules and Bun 1.5 recipes",
    oninput: () => renderModules(),
  });
  const consoleOut = h(
    "pre",
    { class: "rad-console", "aria-live": "polite" },
    "Click ⚡ Run Check on any module or Bun 1.5 superpower to verify it live.",
  );

  const scaffoldGrid = h("div", { class: "rad-grid" });
  const modulesGrid = h("div", { class: "rad-grid" });
  const chipsBar = h("div", {
    class: "rad-chips",
    role: "group",
    "aria-label": "Filter RAD modules by category",
  });

  function setStatus(msg, isError = false) {
    status.textContent = msg;
    status.dataset.error = isError ? "true" : "false";
  }

  function effectiveTargetFolder() {
    const typed = folderInput.value.trim();
    if (typed) return typed;
    return isDemoQuery()
      ? "/tmp/demo/Projects"
      : currentPath() || state.home || "";
  }

  function syncFolderDefault() {
    if (!folderInput.value.trim()) {
      folderInput.value = isDemoQuery()
        ? "/tmp/demo/Projects"
        : currentPath() || state.home || "";
    }
  }

  async function scaffoldTemplate(tpl) {
    const folder = effectiveTargetFolder();
    const name = nameInput.value.trim() || "my-bun-app";
    if (!folder) {
      setStatus("Choose a destination folder first.", true);
      return;
    }
    setStatus(`Scaffolding ${tpl.name}…`);
    try {
      const res = await call("rad/scaffold", {
        templateId: tpl.id,
        folder,
        name,
      });
      setStatus(
        `Created ${res.createdFiles.length} file(s) in ${res.rootPath}. Run: ${res.runCommand}`,
      );
      toast(`Scaffolded ${tpl.name}!`);
      try {
        await refresh();
      } catch {
        // Ignore if file list isn't mounted
      }
      if (res.entryFile) {
        openPower("code", { open: res.entryFile });
      }
    } catch (err) {
      setStatus(err?.message || "Could not scaffold that template.", true);
    }
  }

  async function runBenchmark(item) {
    setStatus(`Running live check for ${item.name}…`);
    try {
      const res = await call("rad/run-snippet", { moduleId: item.id });
      const lines = [
        `✓ ${item.name} verified in ${res.durationMs} ms`,
        res.summary,
        ...(res.lines || []).map((l) => `  ${l}`),
      ];
      consoleOut.textContent = lines.join("\n");
      setStatus(`${item.name} verified in ${res.durationMs} ms.`);
    } catch (err) {
      const msg = err?.message || "Benchmark failed.";
      consoleOut.textContent = `✕ ${item.name}: ${msg}`;
      setStatus(msg, true);
    }
  }

  async function saveSnippetToFolder(item) {
    const folder = effectiveTargetFolder();
    if (!folder) {
      setStatus("Choose a destination folder first.", true);
      return;
    }
    try {
      const res = await call("rad/scaffold", {
        templateId: "single-rad-script",
        folder,
        name: `${item.name.replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()}-demo`,
      });
      setStatus(`Saved ${res.entryFile}`);
      if (res.entryFile) openPower("code", { open: res.entryFile });
    } catch (err) {
      setStatus(err?.message || "Could not save snippet.", true);
    }
  }

  function renderScaffold() {
    clear(scaffoldGrid);
    if (!catalog) return;
    for (const tpl of catalog.templates || []) {
      const card = h(
        "article",
        { class: "rad-card" },
        h(
          "header",
          { class: "rad-card-head" },
          h("h3", {}, `${tpl.icon} ${tpl.name}`),
          h("span", { class: "rad-badge" }, tpl.badge),
        ),
        h("p", {}, tpl.description),
        h(
          "pre",
          { class: "rad-code" },
          `Files: ${(tpl.files || []).join(", ")}\nRun:   ${tpl.runCommand}`,
        ),
        h(
          "footer",
          { class: "rad-card-actions" },
          h(
            "button",
            {
              type: "button",
              class: "rad-btn rad-btn-primary",
              onclick: () => scaffoldTemplate(tpl),
            },
            "Create & Open in Code",
          ),
        ),
      );
      scaffoldGrid.append(card);
    }
  }

  function renderChips() {
    clear(chipsBar);
    for (const cat of CATEGORIES) {
      const chip = h(
        "button",
        {
          type: "button",
          class: "rad-chip",
          "aria-pressed": cat === activeCategory ? "true" : "false",
          onclick: () => {
            activeCategory = cat;
            renderChips();
            renderModules();
          },
        },
        cat,
      );
      chipsBar.append(chip);
    }
  }

  function renderModules() {
    clear(modulesGrid);
    if (!catalog) return;
    const q = searchInput.value.trim().toLowerCase();
    const combined = [
      ...(catalog.bun15Features || []),
      ...(catalog.modules || []),
    ];
    const filtered = combined.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory)
        return false;
      if (!q) return true;
      const hay =
        `${item.name} ${item.category} ${item.superpower} ${item.description}`.toLowerCase();
      return hay.includes(q);
    });
    if (!filtered.length) {
      modulesGrid.append(
        h(
          "p",
          { class: "rad-status" },
          "No modules or Bun 1.5 recipes match that filter.",
        ),
      );
      return;
    }
    for (const item of filtered) {
      modulesGrid.append(
        h(
          "article",
          { class: "rad-card" },
          h(
            "header",
            { class: "rad-card-head" },
            h("h3", {}, item.name),
            h("span", { class: "rad-badge" }, item.category),
          ),
          h("p", {}, `${item.superpower} — ${item.description}`),
          h("pre", { class: "rad-code" }, item.recipe || ""),
          h(
            "footer",
            { class: "rad-card-actions" },
            h(
              "button",
              {
                type: "button",
                class: "rad-btn rad-btn-primary",
                onclick: () => runBenchmark(item),
              },
              "⚡ Run Check",
            ),
            h(
              "button",
              {
                type: "button",
                class: "rad-btn",
                onclick: async () => {
                  const ok = await copyToClipboard(item.recipe || "");
                  toast(
                    ok
                      ? `Copied ${item.name} recipe!`
                      : "Could not copy recipe.",
                  );
                },
              },
              "Copy Recipe",
            ),
            h(
              "button",
              {
                type: "button",
                class: "rad-btn",
                onclick: () => saveSnippetToFolder(item),
              },
              "Save .ts",
            ),
          ),
        ),
      );
    }
  }

  const launchGrid = h(
    "div",
    { class: "rad-grid" },
    ...[
      {
        title: "🪟 Pop Out RAD Utilities Studio Pro",
        desc: "Launch the standalone SimpleGUI RAD Utilities Studio window alongside File Manager.",
        action: "Launch Window",
        run: async () => {
          try {
            await call("studios/window", { id: "rad" });
            toast("Opening RAD Utilities Studio…");
          } catch (err) {
            setStatus(err?.message || "Could not launch window.", true);
          }
        },
      },
      {
        title: "📝 Built-in Code Editor",
        desc: "Edit TypeScript, format with Prettier, run Git diffs, and launch presets.",
        action: "Open Code",
        run: () => openPower("code"),
      },
      {
        title: "📦 App Bundler",
        desc: "Package Bun projects into single files, standalone binaries, or macOS .app bundles.",
        action: "Open Bundler",
        run: () => openPower("bundler"),
      },
      {
        title: "🛠️ CLI Utilities",
        desc: "Run fd, rg, tokei, jq, sqlite, and 40+ built-in Codecaine CLI tools inline.",
        action: "Open CLI Utilities",
        run: () => openPower("cliutils"),
      },
      {
        title: "🧑‍💻 Dev Project Inspector",
        desc: "Code stats (tokei), Bun.TOML/package.json overview, Git history, and TODO scanner.",
        action: "Open Dev",
        run: () => openPower("dev"),
      },
      {
        title: "📁 Open Target Folder",
        desc: "Jump the File Manager list directly to the target folder selected in the Scaffolder.",
        action: "Go to Folder",
        run: () => {
          const target = effectiveTargetFolder();
          if (target) goTo(target);
        },
      },
    ].map((card) =>
      h(
        "article",
        { class: "rad-card" },
        h("h3", {}, card.title),
        h("p", {}, card.desc),
        h(
          "footer",
          { class: "rad-card-actions" },
          h(
            "button",
            {
              type: "button",
              class: "rad-btn rad-btn-primary",
              onclick: card.run,
            },
            card.action,
          ),
        ),
      ),
    ),
  );

  const tabScaffold = h(
    "button",
    {
      type: "button",
      role: "tab",
      id: "rad-tab-scaffold",
      class: "rad-tab",
      "aria-selected": "true",
      onclick: () => switchTab("scaffold"),
    },
    "🚀 1-Click Scaffolder",
  );
  const tabModules = h(
    "button",
    {
      type: "button",
      role: "tab",
      id: "rad-tab-modules",
      class: "rad-tab",
      "aria-selected": "false",
      onclick: () => switchTab("modules"),
    },
    "⚡ Modules & Bun 1.5",
  );
  const tabLaunchpad = h(
    "button",
    {
      type: "button",
      role: "tab",
      id: "rad-tab-launchpad",
      class: "rad-tab",
      "aria-selected": "false",
      onclick: () => switchTab("launchpad"),
    },
    "🧰 Workstation",
  );

  const panelScaffold = h(
    "div",
    {
      role: "tabpanel",
      id: "rad-panel-scaffold",
      class: "rad-panel",
      "aria-labelledby": "rad-tab-scaffold",
    },
    h(
      "div",
      { class: "rad-panel-inner" },
      h(
        "div",
        { class: "rad-scaffold-bar" },
        h(
          "div",
          { class: "rad-field" },
          h("label", { for: "rad-project-name" }, "Project or script name"),
          nameInput,
        ),
        h(
          "div",
          { class: "rad-field" },
          h("label", { for: "rad-target-folder" }, "Destination folder"),
          folderInput,
        ),
      ),
      scaffoldGrid,
    ),
  );

  const panelModules = h(
    "div",
    {
      role: "tabpanel",
      id: "rad-panel-modules",
      class: "rad-panel",
      "aria-labelledby": "rad-tab-modules",
      hidden: "",
    },
    h(
      "div",
      { class: "rad-panel-inner" },
      h("div", { class: "rad-toolbar" }, searchInput),
      chipsBar,
      consoleOut,
      modulesGrid,
    ),
  );

  const panelLaunchpad = h(
    "div",
    {
      role: "tabpanel",
      id: "rad-panel-launchpad",
      class: "rad-panel",
      "aria-labelledby": "rad-tab-launchpad",
      hidden: "",
    },
    h("div", { class: "rad-panel-inner" }, launchGrid),
  );

  function switchTab(id) {
    activeTab = id;
    /** @type {Array<[string, HTMLElement, HTMLElement]>} */
    const map = [
      ["scaffold", tabScaffold, panelScaffold],
      ["modules", tabModules, panelModules],
      ["launchpad", tabLaunchpad, panelLaunchpad],
    ];
    for (const [key, btn, panel] of map) {
      const sel = key === activeTab;
      btn.setAttribute("aria-selected", sel ? "true" : "false");
      panel.hidden = !sel;
    }
  }

  async function loadCatalog() {
    if (loaded) return;
    loaded = true;
    syncFolderDefault();
    try {
      catalog = await call("rad/catalog", {});
      versionBadge.textContent = `Bun ${catalog.bunVersion || "1.5"}`;
      modCountBadge.textContent = `${(catalog.modules || []).length} RAD Modules`;
      nativeBadge.textContent = `${(catalog.bun15Features || []).length} Native APIs`;
      renderChips();
      renderScaffold();
      renderModules();
      setStatus(
        `Ready — ${(catalog.templates || []).length} scaffold templates, ${(catalog.bun15Features || []).length} Bun 1.5 APIs & ${(catalog.modules || []).length} RAD modules loaded.`,
      );
    } catch (err) {
      loaded = false;
      setStatus(err?.message || "Could not load RAD Studio catalog.", true);
    }
  }

  root.append(
    h(
      "header",
      { class: "rad-header" },
      h(
        "div",
        { class: "rad-header-copy" },
        h("h2", {}, "⚡ RAD Productivity Studio"),
        h(
          "p",
          {},
          "Scaffold Bun 1.5 apps, run live module benchmarks, and copy zero-dependency recipes straight into your workspace.",
        ),
      ),
      h(
        "div",
        { class: "rad-badges" },
        versionBadge,
        modCountBadge,
        nativeBadge,
      ),
    ),
    h(
      "div",
      {
        class: "rad-tablist",
        role: "tablist",
        "aria-label": "RAD Studio sections",
      },
      tabScaffold,
      tabModules,
      tabLaunchpad,
    ),
    status,
    panelScaffold,
    panelModules,
    panelLaunchpad,
  );

  return {
    show(opts) {
      syncFolderDefault();
      if (
        opts?.tab &&
        ["scaffold", "modules", "launchpad"].includes(opts.tab)
      ) {
        switchTab(opts.tab);
      }
      loadCatalog();
    },
  };
}

registerPowerTab({
  id: "rad",
  label: "RAD Studio",
  icon: "⚡",
  group: "automate",
  tip: "Rapid Application Development hub: scaffold Bun 1.5 & SimpleGUI projects, explore 44 RAD modules + Bun 1.5 native recipes, and open directly in Code.",
  mount,
});
