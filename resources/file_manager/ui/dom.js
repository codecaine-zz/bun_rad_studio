// Small DOM helpers. File names and paths come from disk and are untrusted, so the page never builds HTML from
// them: text always goes in through textContent (the h() helper does this for you).

export function quietInput(el) {
  for (const [key, value] of Object.entries({
    spellcheck: "false",
    autocomplete: "off",
    autocorrect: "off",
    autocapitalize: "off",
  })) {
    el.setAttribute(key, value);
  }
}

/**
 * Creates an element. `attrs`: class, text, dataset, aria-* / other attributes, boolean flags, and on<event> handlers.
 * `children` may be strings, nodes, arrays or null.
 * @template {string} K
 * @param {K} tag
 * @param {Record<string, any>} [attrs]
 * @param {...any} children
 * @returns {K extends keyof import("./types.js").FmTypedTagMap ? import("./types.js").FmTypedTagMap[K] : HTMLElement}
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  if (tag === "input" || tag === "textarea") quietInput(el);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key === "style" && typeof value === "string") {
      for (const decl of value.split(";")) {
        const idx = decl.indexOf(":");
        if (idx <= 0) continue;
        const prop = decl.slice(0, idx).trim();
        const rawVal = decl.slice(idx + 1).trim();
        if (!prop || !rawVal) continue;
        const important = rawVal.endsWith("!important");
        const cleanVal = important ? rawVal.slice(0, -10).trim() : rawVal;
        el.style.setProperty(prop, cleanVal, important ? "important" : "");
      }
    } else if (key === "style" && typeof value === "object") {
      for (const [prop, v] of Object.entries(value)) {
        if (v === undefined || v === null || v === false) continue;
        if (prop.startsWith("--")) el.style.setProperty(prop, String(v));
        else el.style[prop] = String(v);
      }
    } else if (key.startsWith("on")) {
      if (typeof value === "function")
        el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  append(el, children);
  return /** @type {any} */ (el);
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(
      child instanceof Node ? child : document.createTextNode(String(child)),
    );
  }
}

/** @param {string} selector @param {ParentNode} [root] */
export const $ = (selector, root = document) => root.querySelector(selector);

export function clear(el) {
  el.replaceChildren();
  return el;
}

/** Tells screen readers something (also useful as a quiet log). */
export function announce(message) {
  const live = $("#live");
  if (!live) return;
  live.textContent = "";
  setTimeout(() => (live.textContent = message), 30);
}
export const say = announce;

import {
  BUTTON_ICON_BY_ID,
  EXACT_SYSTEM_ICON_BY_NAME,
  EXT_SYSTEM_ICON_BY_EXT,
  FOLDER_SYSTEM_ICON_BY_TOPIC,
  HOLIDAY_THEME_CRESTS,
  ICON_BY_EXT,
  ICON_PACK_GLYPHS,
  KIND_BY_EXT,
} from "./domCatalogs.js";

export {
  BUTTON_ICON_CATALOG,
  HOLIDAY_THEME_CRESTS,
  ICON_PACK_GLYPHS,
  SYSTEM_ICON_CATALOG,
} from "./domCatalogs.js";

/** Returns the Holiday Crest definition when a `holiday_*` theme is active. */
export function resolveHolidayCrestForPalette(paletteKey) {
  const key = String(
    paletteKey ||
      (typeof document !== "undefined"
        ? document.documentElement?.dataset?.palette
        : "") ||
      "",
  ).trim();
  return HOLIDAY_THEME_CRESTS[key] || null;
}

const FOLDER_TOPIC_CACHE = new Map();
const ICON_KIND_CACHE = new Map();

/** Classifies a folder's semantic purpose across 110+ high-class workstation topics for 3D folder badges and system icon templates. */
export function classifyFolderTopic(name) {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  if (!n) return "general";
  const cached = FOLDER_TOPIC_CACHE.get(n);
  if (cached !== undefined) return cached;
  let topic = "general";
  if (/(?:^|[\s_.-])(mutants?|biohazard_?vat|ooze_?lab)(?:$|[\s_.-])/.test(n))
    topic = "biohazard_vat";
  else if (
    /(?:^|[\s_.-])(tornado_?alley|storm_?vortex|cyclone_?eye)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "storm_vortex";
  else if (
    /(?:^|[\s_.-])(singularity|event_?horizon|omega_?core)(?:$|[\s_.-])/.test(n)
  )
    topic = "singularity_core";
  else if (
    /(?:^|[\s_.-])(3dprint|3d_printing|stl_files|gcode|cura|bambu|prusa|slicer)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "3dprint";
  else if (
    /(?:^|[\s_.-])(blender_3d_studio|geometry_?nodes|houdini_?fx)(?:$|[\s_.-])|^blender_3d$/.test(
      n,
    )
  )
    topic = "blender_3d";
  else if (
    /(?:^|[\s_.-])(3d|blender|maya|zbrush|cinema4d|houdini|meshes|rigging|usd|usdz|gltf)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "3d";
  else if (
    /(?:^|[\s_.-])(pcb|kicad|eagle|fpga|verilog|vhdl|electronics|circuits?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "electronics";
  else if (
    /(?:^|[\s_.-])(fpv_?drones?|betaflight|cinewhoop|mavlink)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "fpv_drones";
  else if (
    /(?:^|[\s_.-])(robotics?|ros|arduino|esp32|raspberry_?pi|microcontrollers?|drones?|iot)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "robotics";
  else if (
    /(?:^|[\s_.-])(vr|xr|ar|visionos|openxr|spatial|hololens|quest)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "vr_spatial";
  else if (
    /(?:^|[\s_.-])(architecture_?bim|revit|archicad|floorplans?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "architecture_bim";
  else if (
    /(?:^|[\s_.-])(cad|blueprints?|gerber|schematics?|autocad|solidworks|freecad)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "cad";
  else if (
    /(?:^|[\s_.-])(photography_?leica|film_?scans?|contact_?sheets?|medium_?format)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "photography_leica";
  else if (
    /(?:^|[\s_.-])(raw|dng|negatives?|cr2|cr3|nef|arw|lightroom|captureone)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "camera_raw";
  else if (
    /(?:^|[\s_.-])(screenshots?|screen_captures?|screenrecordings?|snaps?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "screenshots";
  else if (
    /(?:^|[\s_.-])(wallpapers?|backdrops?|desktop_pictures?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "wallpapers";
  else if (
    /(?:^|[\s_.-])(memes?|gifs?|stickers?|reactions?|emotes?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "memes";
  else if (
    /(?:^|[\s_.-])(pictures?|photos?|images?|img|camera|renders?|gallery|art|icons?|avatars?|thumbnails?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "pictures";
  else if (
    /(?:^|[\s_.-])(cinema_?dolby|dolby_?vision|dolby_?atmos)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "cinema_dolby";
  else if (
    /(?:^|[\s_.-])(prores|braw|r3d|dailies|cinema_raw)(?:$|[\s_.-])/.test(n)
  )
    topic = "cinema_raw";
  else if (
    /(?:^|[\s_.-])(vfx|after_?effects|nuke|fusion|luts?|color_?grading|proxies)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "vfx";
  else if (
    /(?:^|[\s_.-])(anime|manga|ova|light_?novels?|crunchyroll)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "anime";
  else if (
    /(?:^|[\s_.-])(tv_?shows?|series|seasons?|sitcoms?|documentaries)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "tv_shows";
  else if (
    /(?:^|[\s_.-])(videos?|movies?|films?|clips?|footage|cinema|recordings?|captures?|premiere|davinci|finalcut)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "video";
  else if (
    /(?:^|[\s_.-])(synth_?modular|eurorack|vcv_?rack)(?:$|[\s_.-])/.test(n)
  )
    topic = "synth_modular";
  else if (
    /(?:^|[\s_.-])(vinyl_?hi_?res|audiophile|vinyl_?rips?|dsd_?masters?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "vinyl_hi_res";
  else if (
    /(?:^|[\s_.-])(midi|soundfonts?|drum_?kits?|oneshots?|sample_?packs?|kontakt|serum)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "samples";
  else if (
    /(?:^|[\s_.-])(stems?|daw|ableton|logic|protools|flstudio|vst|synths?|samples?|loops?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "audio_stems";
  else if (
    /(?:^|[\s_.-])(podcasts_?studio|multitrack_?broadcast)(?:$|[\s_.-])/.test(n)
  )
    topic = "podcasts_studio";
  else if (
    /(?:^|[\s_.-])(podcasts?|broadcasts?|interviews?|voice_?memos?|radio)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "podcasts";
  else if (
    /(?:^|[\s_.-])(audiobooks?|audible|spoken_?word|narrations?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "audiobooks";
  else if (
    /(?:^|[\s_.-])(music|audio|sounds?|tracks?|sfx|playlists?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "music";
  else if (
    /(?:^|[\s_.-])(prompts?|rag|agents?|skills?|cursorrules|claude|chatgpt|ollama)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "prompts";
  else if (
    /(?:^|[\s_.-])(datasets?|corpora|training_?data|datalake|parquet|kaggle|huggingface)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "datasets";
  else if (
    /(?:^|[\s_.-])(ai|ml|models?|llm|weights|checkpoints?|neural|gemini|deepmind|vertex|tensors?|lora|embeddings?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "ai_ml";
  else if (
    /(?:^|[\s_.-])(quantum_?sim|tensor_?networks?|qubit_?lattices?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "quantum_sim";
  else if (
    /(?:^|[\s_.-])(quantum|qubits?|willow|cirq|qiskit)(?:$|[\s_.-])/.test(n)
  )
    topic = "quantum";
  else if (
    /(?:^|[\s_.-])(astronomy_?space|orbital_?mechanics|deep_?space)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "astronomy_space";
  else if (
    /(?:^|[\s_.-])(astronomy|astrophotography|jwst|telescope|fits|starmaps?|orbital)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "astronomy";
  else if (
    /(?:^|[\s_.-])(medical|health|fitness|workouts?|dicom|clinical|wellness)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "medical";
  else if (
    /(?:^|[\s_.-])(biotech_?crispr|crispr|foldseek)(?:$|[\s_.-])/.test(n)
  )
    topic = "biotech_crispr";
  else if (
    /(?:^|[\s_.-])(science|genomics?|bio|protein|alphafold|chemistry|physics|lab|research)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "science";
  else if (
    /(?:^|[\s_.-])(notebooks?|jupyter|colab|ipynb|quarto|marimo)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "notebooks";
  else if (
    /(?:^|[\s_.-])(shaders_?compute|cuda_?kernels?|rocm_?kernels?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "shaders_compute";
  else if (/(?:^|[\s_.-])(shaders_?fx|post_?fx)(?:$|[\s_.-])/.test(n))
    topic = "shaders_fx";
  else if (
    /(?:^|[\s_.-])(shaders?|glsl|wgsl|hlsl|vulkan|metal|raytracing)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "shaders";
  else if (
    /(?:^|[\s_.-])(docker|containers?|compose|podman)(?:$|[\s_.-])/.test(n)
  )
    topic = "docker";
  else if (
    /(?:^|[\s_.-])(k8s|kubernetes|helm|clusters?|manifests?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "kubernetes";
  else if (
    /(?:^|[\s_.-])(terraform|pulumi|ansible|playbooks?|cloudformation|bicep|iac)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "terraform";
  else if (
    /(?:^|[\s_.-])(\.git|\.github|git|repos?|branches|patches)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "git";
  else if (
    /(?:^|[\s_.-])(workflows?|ci|cd|pipelines?|actions|jenkins|cloudbuild)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "workflows";
  else if (
    /(?:^|[\s_.-])(tests?|__tests__|spec|specs|e2e|benchmarks?|coverage|cypress|playwright)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "tests";
  else if (
    /(?:^|[\s_.-])(mechanical_?keebs?|keycaps?|qmk_?firmware|zmk_?config)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "mechanical_keebs";
  else if (
    /(?:^|[\s_.-])(dotfiles?|nvim|neovim|wezterm|alacritty|kitty|tmux|hyprland|rice)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "dotfiles";
  else if (
    /(?:^|[\s_.-])(scripts?|bin|tools|automation|cron|hooks)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "scripts";
  else if (/(?:^|[\s_.-])(rust|cargo|crates)(?:$|[\s_.-])/.test(n))
    topic = "rust";
  else if (/(?:^|[\s_.-])(bun|deno)(?:$|[\s_.-])/.test(n)) topic = "bun";
  else if (
    /(?:^|[\s_.-])(python|venv|\.venv|virtualenv|conda|poetry|__pycache__)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "python";
  else if (/(?:^|[\s_.-])(golang|gopath)(?:$|[\s_.-])/.test(n))
    topic = "golang";
  else if (
    /(?:^|[\s_.-])(xcode|swift|swiftui|cocoapods|macos)(?:$|[\s_.-])/.test(n)
  )
    topic = "apple";
  else if (
    /(?:^|[\s_.-])(api|graphql|grpc|proto|routes|endpoints|controllers|handlers|webhooks)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "api";
  else if (
    /(?:^|[\s_.-])(web|public|static|www|pages|views|frontend|client|ui)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "web";
  else if (
    /(?:^|[\s_.-])(mobile|android|ios|flutter|react-native|apk|ipa)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "mobile";
  else if (
    /(?:^|[\s_.-])(applications?|apps?|programs?|software)(?:$|[\s_.-])/.test(n)
  )
    topic = "applications";
  else if (
    /(?:^|[\s_.-])(retro_?arcade|crt_?arcade|coin_?op)(?:$|[\s_.-])/.test(n)
  )
    topic = "retro_arcade";
  else if (
    /(?:^|[\s_.-])(roms?|emulators?|retroarch|mame|dolphin|pcsx2|yuzu)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "roms";
  else if (
    /(?:^|[\s_.-])(minecraft|modpacks?|resourcepacks?|shaderpacks?|curseforge|modrinth)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "minecraft";
  else if (
    /(?:^|[\s_.-])(tabletop_?rpg|dnd_?campaigns?|vtt_?maps?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "tabletop_rpg";
  else if (
    /(?:^|[\s_.-])(unreal_?unity|unreal_?engine|ue5|unity_?worlds?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "unreal_unity";
  else if (
    /(?:^|[\s_.-])(games?|unity|unreal|godot|saves?|mods?)(?:$|[\s_.-])/.test(n)
  )
    topic = "games";
  else if (
    /(?:^|[\s_.-])(plugins?|extensions?|addons?|mods|widgets?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "plugins";
  else if (
    /(?:^|[\s_.-])(themes?|palettes?|styles?|tokens?|skins?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "themes";
  else if (
    /(?:^|[\s_.-])(design|figma|sketch|brand|ux|wireframes?|mockups?|vectors?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "design";
  else if (
    /(?:^|[\s_.-])(fonts_?pro|typefoundries|variable_?fonts?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "fonts_pro";
  else if (/(?:^|[\s_.-])(fonts?|typography|typefaces?)(?:$|[\s_.-])/.test(n))
    topic = "fonts";
  else if (
    /(?:^|[\s_.-])(cybersecurity_?vault|siem|yara_?rules?|zero_?day)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "cybersecurity_vault";
  else if (
    /(?:^|[\s_.-])(pentest|ctf|exploits?|kali|burp|wireshark|ghidra|forensics|osint)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "pentest";
  else if (
    /(?:^|[\s_.-])(encrypted|cipher|radenc|zero_?knowledge)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "encrypted";
  else if (
    /(?:^|[\s_.-])(security|keys?|certs?|certificates?|ssh|gpg|vault|secrets?|auth|ssl)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "security";
  else if (
    /(?:^|[\s_.-])(blockchain_?zk|zk_?proofs?|circom|rollups?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "blockchain_zk";
  else if (
    /(?:^|[\s_.-])(crypto|web3|blockchain|contracts?|wallets?|solidity|defi|nft)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "crypto";
  else if (
    /(?:^|[\s_.-])(config|configs|configuration|settings|etc|\.config|\.vscode|\.idx)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "config";
  else if (
    /(?:^|[\s_.-])(src|lib|app|components|packages|server|core|shared|features|modules|cmd|internal|pkg)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "code";
  else if (
    /(?:^|[\s_.-])(obsidian_?pkms|zettelkasten|obsidian_?vault)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "obsidian_pkms";
  else if (
    /(?:^|[\s_.-])(ebooks?|epub|kindle|calibre|textbooks?|whitepapers?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "ebooks";
  else if (
    /(?:^|[\s_.-])(comics?|graphic_?novels?|cbz|cbr|zines?|webtoons?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "comics";
  else if (
    /(?:^|[\s_.-])(resumes?|cv|cover_?letters?|portfolios?|career|hiring)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "career";
  else if (
    /(?:^|[\s_.-])(recipes?|cooking|baking|culinary|meal_?prep|nutrition)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "recipes";
  else if (
    /(?:^|[\s_.-])(travel|trips?|vacations?|itineraries|flights?|maps?|gpx|hiking)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "travel";
  else if (
    /(?:^|[\s_.-])(mail|emails?|inbox_?mail|mbox|newsletters?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "mail";
  else if (
    /(?:^|[\s_.-])(favorites?|starred|bookmarks?|pinned)(?:$|[\s_.-])/.test(n)
  )
    topic = "favorites";
  else if (
    /(?:^|[\s_.-])(docs?|documentation|notes|guides|manuals|papers|books|wiki|readme|rfcs?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "docs";
  else if (
    /(?:^|[\s_.-])(quant_?trading|orderbooks?|alpha_?signals?|backtests?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "quant_trading";
  else if (
    /(?:^|[\s_.-])(finance|invoices?|taxes|accounting|budget|billing|receipts?|ledger)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "finance";
  else if (/(?:^|[\s_.-])(legal_?ip|trademarks?|ndas?)(?:$|[\s_.-])/.test(n))
    topic = "legal_ip";
  else if (
    /(?:^|[\s_.-])(legal|contracts?|licenses?|patents?|compliance|terms|privacy)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "legal";
  else if (
    /(?:^|[\s_.-])(logs?|telemetry|metrics|traces|audit|crash)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "logs";
  else if (
    /(?:^|[\s_.-])(temp|tmp|cache|\.cache|scratch|staging)(?:$|[\s_.-])/.test(n)
  )
    topic = "temp";
  else if (/(?:^|[\s_.-])(trash|recycle|\.trash|deleted)(?:$|[\s_.-])/.test(n))
    topic = "trash";
  else if (/(?:^|[\s_.-])(downloads?|inbox|incoming)(?:$|[\s_.-])/.test(n))
    topic = "downloads";
  else if (
    /(?:^|[\s_.-])(db|databases?|sql|migrations|data|prisma|seeds|postgres|sqlite|bigquery)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "database";
  else if (
    /(?:^|[\s_.-])(smart_?home|home_?assistant|zigbee|matter_?iot)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "smart_home";
  else if (
    /(?:^|[\s_.-])(homelab|nas|synology|truenas|unraid|plex|jellyfin|selfhosted)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "homelab";
  else if (
    /(?:^|[\s_.-])(vms?|virtual_?machines?|parallels|vmware|utm|qemu|proxmox|isos?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "vms";
  else if (
    /(?:^|[\s_.-])(team_?shared|shared_?drive|public_?dropbox)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "shared";
  else if (
    /(?:^|[\s_.-])(cloud|sync|icloud|dropbox|drive|onedrive|shared|gcloud|s3|buckets?)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "cloud";
  else if (
    /(?:^|[\s_.-])(network|dns|vpn|proxy|nginx|caddy|sockets?|firewall)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "network";
  else if (
    /(?:^|[\s_.-])(system|os|kernel|drivers?|firmware|boot|usr|var|opt)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "system";
  else if (/(?:^|[\s_.-])(desktop)(?:$|[\s_.-])/.test(n)) topic = "desktop";
  else if (/(?:^|[\s_.-])(home|users?)(?:$|[\s_.-])/.test(n)) topic = "home";
  else if (/(?:^|[\s_.-])(time_?machine|snapshots?)(?:$|[\s_.-])/.test(n))
    topic = "backups";
  else if (
    /(?:^|[\s_.-])(archives?|backups?|dist|build|out|releases?|vendor|node_modules|target)(?:$|[\s_.-])/.test(
      n,
    )
  )
    topic = "archive";
  if (FOLDER_TOPIC_CACHE.size > 4096) FOLDER_TOPIC_CACHE.clear();
  FOLDER_TOPIC_CACHE.set(n, topic);
  return topic;
}

function isDocBundleName(name) {
  return /\.(?:epub|ibooks|rtfd|textbundle|scriv|ulysses|pages|numbers|key|playground|playgroundbook|oo3|mindnode|graffle)$/i.test(
    String(name || "").trim(),
  );
}

/** Resolves the rich semantic metadata entry from `SYSTEM_ICON_CATALOG` (260+ system icons) for any file or folder name. */
export function resolveSystemIcon(name, isDir = false) {
  const raw = String(name || "").trim();
  const lower = raw.toLowerCase();
  if (isDir && !isDocBundleName(lower)) {
    const topic = classifyFolderTopic(lower);
    return (
      FOLDER_SYSTEM_ICON_BY_TOPIC.get(topic) ||
      FOLDER_SYSTEM_ICON_BY_TOPIC.get("general")
    );
  }
  const exact = EXACT_SYSTEM_ICON_BY_NAME.get(lower);
  if (exact) return exact;
  if (lower.startsWith(".env.")) return EXACT_SYSTEM_ICON_BY_NAME.get(".env");
  if (lower.startsWith("dockerfile."))
    return EXACT_SYSTEM_ICON_BY_NAME.get("dockerfile");
  const dot = lower.lastIndexOf(".");
  const ext = dot > 0 ? lower.slice(dot + 1) : "";
  if (ext && EXT_SYSTEM_ICON_BY_EXT.has(ext)) {
    return EXT_SYSTEM_ICON_BY_EXT.get(ext);
  }
  return null;
}

export function classifyIconKind(name, isDir) {
  const lower = String(name || "")
    .trim()
    .toLowerCase();
  if (isDir && !isDocBundleName(lower)) return "folder";
  const cached = ICON_KIND_CACHE.get(lower);
  if (cached !== undefined) return cached;
  const exact = EXACT_SYSTEM_ICON_BY_NAME.get(lower);
  let kind;
  if (exact?.kind && ICON_PACK_GLYPHS.default[exact.kind]) {
    kind = exact.kind;
  } else {
    const dot = lower.lastIndexOf(".");
    const ext = dot > 0 ? lower.slice(dot + 1) : "";
    kind = KIND_BY_EXT.get(ext) ?? "file";
  }
  if (ICON_KIND_CACHE.size > 4096) ICON_KIND_CACHE.clear();
  ICON_KIND_CACHE.set(lower, kind);
  return kind;
}

export function activeIconPackStyle() {
  try {
    const p =
      typeof document !== "undefined"
        ? document.documentElement?.dataset?.iconPack
        : "";
    return p && ICON_PACK_GLYPHS[p] ? p : "default";
  } catch {
    return "default";
  }
}

/** A picture-word for a file name, for places (like the Recycle Bin) where the server didn't classify it, or when a custom Icon Pack is active. */
export function iconFor(name, isDir, packOverride, kindHint) {
  const effectiveIsDir = Boolean(isDir) && !isDocBundleName(name);
  const pack =
    packOverride && ICON_PACK_GLYPHS[packOverride]
      ? packOverride
      : activeIconPackStyle();
  const sysEntry = resolveSystemIcon(name, effectiveIsDir);
  if (pack !== "default") {
    const def = ICON_PACK_GLYPHS[pack];
    if (effectiveIsDir && def?.topics) {
      const topic =
        sysEntry?.topic && sysEntry.topic !== "general"
          ? sysEntry.topic
          : classifyFolderTopic(name);
      if (topic !== "general" && def.topics[topic]) return def.topics[topic];
    }
    if (
      !effectiveIsDir &&
      (pack === "google_material_3d" || def?.useGoogle3d) &&
      sysEntry?.google3d
    ) {
      return sysEntry.google3d;
    }
    if (!effectiveIsDir && sysEntry?.category === "exact" && def?.useExact) {
      return sysEntry.icon;
    }
    const kind = effectiveIsDir
      ? "folder"
      : kindHint && def?.[kindHint]
        ? kindHint
        : classifyIconKind(name, false);
    return def?.[kind] ?? def?.file ?? "📁";
  }
  if (effectiveIsDir) {
    return sysEntry && sysEntry.topic !== "general" ? sysEntry.icon : "📁";
  }
  if (sysEntry?.icon) return sysEntry.icon;
  const s = String(name || "");
  const dot = s.lastIndexOf(".");
  const ext = dot > 0 ? s.slice(dot + 1).toLowerCase() : "";
  return ICON_BY_EXT.get(ext) ?? "📃";
}

/** Resolves a theme-aware icon for any File Manager toolbar button, quick-action button, or navigation action. */
export function buttonIconFor(actionId, packOverride, fallbackIcon) {
  const id = String(actionId || "").trim();
  const spec = BUTTON_ICON_BY_ID.get(id);
  const defaultGlyph = fallbackIcon || spec?.icon || "⚙️";
  const pack =
    packOverride && ICON_PACK_GLYPHS[packOverride]
      ? packOverride
      : activeIconPackStyle();
  if (pack === "default") return defaultGlyph;
  const def = ICON_PACK_GLYPHS[pack];
  if (def?.buttons?.[id]) return def.buttons[id];
  const preset = def?.buttonPreset;
  if (preset && spec?.[preset]) return spec[preset];
  return defaultGlyph;
}

/** Resolves a theme-aware icon for sidebar places, Home place cards, Favorites, Recent folders, and Tabs. */
export function placeIconFor(placeId, label, packOverride, fallbackIcon) {
  const id = String(placeId || "")
    .trim()
    .toLowerCase();
  const pack =
    packOverride && ICON_PACK_GLYPHS[packOverride]
      ? packOverride
      : activeIconPackStyle();
  if (pack === "default") {
    return (
      fallbackIcon ||
      (id === "home"
        ? "🏠"
        : id === "recycle"
          ? "🗑️"
          : iconFor(label || id, true, "default"))
    );
  }
  if (id === "home") return buttonIconFor("home", pack, fallbackIcon || "🏠");
  if (id === "recycle" || id === "trash")
    return buttonIconFor("recycle", pack, fallbackIcon || "🗑️");
  return iconFor(label || id, true, pack);
}

/** Resolves the display icon for a File Manager entry, respecting custom Icon Pack styles when active. */
export function iconForEntry(entry, packOverride) {
  const name = entry?.name || "";
  const isDir =
    Boolean(entry?.isDir || entry?.isDirectory) && !isDocBundleName(name);
  const folderFxOnly =
    typeof document !== "undefined" &&
    document.documentElement?.dataset?.folderFxOnly === "true";
  if (folderFxOnly && !isDir) {
    return entry?.icon || iconFor(name, false, "default", entry?.kind);
  }
  const pack =
    packOverride && ICON_PACK_GLYPHS[packOverride]
      ? packOverride
      : activeIconPackStyle();
  if (pack !== "default") {
    return iconFor(name, isDir, pack, entry?.kind);
  }
  return entry?.icon || iconFor(name, isDir, "default", entry?.kind);
}
export const entryIcon = iconForEntry;

/**
 * Updates all visible `.row .c-icon`, toolbar/action buttons, sidebar places, folder tree nodes, inspector icons, and tabs when the active Icon Pack changes.
 * @param {ParentNode | null} [root]
 */
export function syncVisibleIcons(
  root = typeof document !== "undefined" ? document : null,
) {
  if (!root?.querySelectorAll) return;
  const pack = activeIconPackStyle();
  const folderFxOnly =
    typeof document !== "undefined" &&
    document.documentElement?.dataset?.folderFxOnly === "true";
  const activePalette =
    typeof document !== "undefined"
      ? document.documentElement?.dataset?.palette || ""
      : "";
  const activeUiFx =
    typeof document !== "undefined"
      ? document.documentElement?.dataset?.uiFx || ""
      : "";
  const holidaySpec =
    HOLIDAY_THEME_CRESTS[activePalette] ||
    (activeUiFx === "holiday_festive_glow"
      ? HOLIDAY_THEME_CRESTS.holiday_halloween_jack_o_lantern
      : null);
  const holidayCrest = holidaySpec?.crest || "";
  root.querySelectorAll(".row").forEach((rawRow) => {
    const row = /** @type {HTMLElement} */ (rawRow);
    const ico = /** @type {HTMLElement | null} */ (
      row.querySelector(".c-icon")
    );
    if (!ico) return;
    const nameEl = /** @type {HTMLElement | null} */ (
      row.querySelector(".name-text")
    );
    const name = row.dataset.entryName || nameEl?.textContent || "";
    const isDir =
      (row.classList.contains("is-folder") || row.dataset.isDir === "1") &&
      !isDocBundleName(name);
    const holidayBadge = folderFxOnly ? "" : holidaySpec?.badge || "";
    const rowPack = !isDir && folderFxOnly ? "default" : pack;
    if (isDir) {
      if (holidayCrest) {
        if (row.dataset.holidayCrest !== holidayCrest)
          row.dataset.holidayCrest = holidayCrest;
        if (ico.dataset.holidayCrest !== holidayCrest)
          ico.dataset.holidayCrest = holidayCrest;
        if (
          !folderFxOnly &&
          nameEl &&
          nameEl.dataset.holidayCrest !== holidayCrest
        )
          nameEl.dataset.holidayCrest = holidayCrest;
        if (folderFxOnly && nameEl?.dataset?.holidayCrest)
          delete nameEl.dataset.holidayCrest;
      } else {
        if (row.dataset.holidayCrest) delete row.dataset.holidayCrest;
        if (ico.dataset.holidayCrest) delete ico.dataset.holidayCrest;
        if (nameEl?.dataset?.holidayCrest) delete nameEl.dataset.holidayCrest;
      }
      if (row.dataset.holidayBadge) delete row.dataset.holidayBadge;
      if (ico.dataset.holidayBadge) delete ico.dataset.holidayBadge;
      if (nameEl?.dataset?.holidayBadge) delete nameEl.dataset.holidayBadge;
    } else if (holidayBadge) {
      if (row.dataset.holidayBadge !== holidayBadge)
        row.dataset.holidayBadge = holidayBadge;
      if (ico.dataset.holidayBadge !== holidayBadge)
        ico.dataset.holidayBadge = holidayBadge;
      if (nameEl && nameEl.dataset.holidayBadge !== holidayBadge)
        nameEl.dataset.holidayBadge = holidayBadge;
    } else {
      if (row.dataset.holidayBadge) delete row.dataset.holidayBadge;
      if (ico.dataset.holidayBadge) delete ico.dataset.holidayBadge;
      if (nameEl?.dataset?.holidayBadge) delete nameEl.dataset.holidayBadge;
    }
    if (
      ico.dataset.appliedPack === rowPack &&
      ico.dataset.appliedName === name &&
      ico.dataset.iconKind
    ) {
      return;
    }
    const kind = classifyIconKind(name, isDir);
    const sysEntry = resolveSystemIcon(name, isDir);
    const isFolderStr = isDir ? "1" : "0";
    if (ico.dataset.iconKind !== kind) ico.dataset.iconKind = kind;
    if (ico.dataset.isFolder !== isFolderStr)
      ico.dataset.isFolder = isFolderStr;
    if (row.dataset.iconKind !== kind) row.dataset.iconKind = kind;
    if (sysEntry?.id && ico.dataset.systemIcon !== sysEntry.id) {
      ico.dataset.systemIcon = sysEntry.id;
    }
    if (isDir) {
      const topic =
        sysEntry?.topic && sysEntry.topic !== "general"
          ? sysEntry.topic
          : classifyFolderTopic(name);
      if (row.dataset.folderTopic !== topic) row.dataset.folderTopic = topic;
      if (row.dataset.topic !== topic) row.dataset.topic = topic;
      if (ico.dataset.folderTopic !== topic) ico.dataset.folderTopic = topic;
      if (ico.dataset.topic !== topic) ico.dataset.topic = topic;
    }
    const nextGlyph =
      rowPack === "default"
        ? row.dataset.defaultIcon || iconFor(name, isDir, "default", kind)
        : iconFor(name, isDir, rowPack, kind);
    if (ico.textContent !== nextGlyph) ico.textContent = nextGlyph;
    ico.dataset.appliedPack = rowPack;
    ico.dataset.appliedName = name;
  });

  // Sync Inspector `.info-icon[data-entry-name]`
  root.querySelectorAll(".info-icon[data-entry-name]").forEach((rawEl) => {
    const el = /** @type {HTMLElement} */ (rawEl);
    const name = el.dataset.entryName || "";
    const isDir = el.dataset.isDir === "1";
    const elPack = !isDir && folderFxOnly ? "default" : pack;
    const defaultIcon = el.dataset.defaultIcon || el.textContent || "";
    if (!el.dataset.defaultIcon && defaultIcon)
      el.dataset.defaultIcon = defaultIcon;
    if (el.dataset.appliedPack === elPack && el.dataset.appliedName === name)
      return;
    const nextGlyph =
      elPack === "default"
        ? defaultIcon || iconFor(name, isDir, "default")
        : iconFor(name, isDir, elPack);
    if (el.textContent !== nextGlyph) el.textContent = nextGlyph;
    el.dataset.appliedPack = elPack;
    el.dataset.appliedName = name;
  });

  // Sync toolbar & quick-action button icons (`[data-btn-icon]`)
  const btnPack = folderFxOnly ? "default" : pack;
  root.querySelectorAll("[data-btn-icon]").forEach((rawEl) => {
    const el = /** @type {HTMLElement} */ (rawEl);
    const btnId = el.dataset.btnIcon;
    if (!btnId) return;
    const defaultIcon = el.dataset.defaultIcon || el.textContent || "";
    if (!el.dataset.defaultIcon && defaultIcon)
      el.dataset.defaultIcon = defaultIcon;
    if (el.dataset.appliedPack === btnPack) return;
    const nextGlyph = buttonIconFor(btnId, btnPack, defaultIcon);
    if (el.textContent !== nextGlyph) el.textContent = nextGlyph;
    el.dataset.appliedPack = btnPack;
  });

  // Sync sidebar places, favorites, recents, and Home place cards (`[data-place-icon]`)
  root.querySelectorAll("[data-place-icon]").forEach((rawEl) => {
    const el = /** @type {HTMLElement} */ (rawEl);
    const placeId = el.dataset.placeIcon;
    const placeName = el.dataset.placeName || placeId || "";
    const defaultIcon = el.dataset.defaultIcon || el.textContent || "";
    if (!el.dataset.defaultIcon && defaultIcon)
      el.dataset.defaultIcon = defaultIcon;
    if (el.dataset.appliedPack === pack && el.dataset.appliedName === placeName)
      return;
    const nextGlyph = placeIconFor(placeId, placeName, pack, defaultIcon);
    if (el.textContent !== nextGlyph) el.textContent = nextGlyph;
    el.dataset.appliedPack = pack;
    el.dataset.appliedName = placeName;
  });

  // Sync folder tree nodes (`[data-tree-name]`)
  root.querySelectorAll("[data-tree-name]").forEach((rawEl) => {
    const el = /** @type {HTMLElement} */ (rawEl);
    const treeName = el.dataset.treeName || "";
    const defaultIcon = el.dataset.defaultIcon || el.textContent || "📁";
    if (!el.dataset.defaultIcon) el.dataset.defaultIcon = defaultIcon;
    if (el.dataset.appliedPack === pack && el.dataset.appliedName === treeName)
      return;
    const nextGlyph =
      pack === "default" ? defaultIcon : iconFor(treeName, true, pack);
    if (el.textContent !== nextGlyph) el.textContent = nextGlyph;
    el.dataset.appliedPack = pack;
    el.dataset.appliedName = treeName;
  });

  // Sync folder tabs (`[data-tab-icon]`)
  root.querySelectorAll("[data-tab-icon]").forEach((rawEl) => {
    const el = /** @type {HTMLElement} */ (rawEl);
    const tabKind = el.dataset.tabIcon || "folder";
    const tabName = el.dataset.tabName || "";
    const defaultIcon =
      el.dataset.defaultIcon ||
      el.textContent ||
      (tabKind === "home" ? "🏠" : "📁");
    if (!el.dataset.defaultIcon) el.dataset.defaultIcon = defaultIcon;
    if (el.dataset.appliedPack === pack && el.dataset.appliedName === tabName)
      return;
    const nextGlyph =
      tabKind === "home"
        ? placeIconFor("home", "Home", pack, defaultIcon)
        : pack === "default"
          ? defaultIcon
          : iconFor(tabName, true, pack);
    if (el.textContent !== nextGlyph) el.textContent = nextGlyph;
    el.dataset.appliedPack = pack;
    el.dataset.appliedName = tabName;
  });
}

/** Runs `fn` at most once per `ms` after the last call. */
export function debounce(fn, ms) {
  /** @type {ReturnType<typeof setTimeout> | number} */
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
