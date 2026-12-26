/**
 * Codecaine File Manager v1.6.15 — macOS Visual Master Class
 * Part 3: Chapters 15–21 (Image/Media/Media Merge Studios, Media Deck/Paint/60 Games,
 *         Phonon TTS Master & macOS Kindle Reader, Transcribe/Ollama/Bionic AI,
 *         358 Themes/Vault/Settings, Databases Hub & SQLite Studio, Outro)
 */
import { HOME_PLACEHOLDER, type MasterChapter } from "./cfm_masterclass_engine";

const SF = ".db-studio-frame ||| iframe";
const S = `${SF} ||| `;

export const chaptersPart3: MasterChapter[] = [
  {
    id: "15_image_media_merge_studios",
    num: 15,
    badge: "CH 15 · MEDIA & MERGE",
    title: "Image Studio, Media Studio & Media Merge",
    subtitle:
      "Slider-based photo editing with reusable bulk presets, video/audio trim & recipes, and the 6-mode Media Merge Studio with compatibility probing & auto-ducking.",
    pills: [
      "Image Presets + Bulk",
      "Media Trim & Recipes",
      "6 Merge Modes",
      "Auto-Duck & Chapters",
    ],
    keycaps: ["Image", "Media", "Merge"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Media`,
    steps: [
      {
        id: "image_studio_sliders",
        title: "Image Studio: Live Sliders, Compare & Quick Looks",
        detail:
          "Right-click sunset.jpg → Edit in Image Studio, tune brightness/warmth, Hold to compare, test Vintage/Vivid/Profile, save a copy",
        say: "Right-click sunset dot jpg and pick Edit in Image Studio for live non-destructive editing. Adjust brightness, warmth, and saturation, hold Hold to compare to check the original, or apply one-click styles like Vintage, Vivid, and Profile picture. Save a copy writes a fresh file while leaving your original untouched.",
        act: async (d) => {
          await d.row("sunset.jpg", "rclick", { pause: 500 });
          await d.menu("Edit in Image Studio", { pause: 950 });
          await d.waitFor("#ist-compare", 5000);
          await d.click(".st-preset >> Vintage", { pause: 650 });
          await d.click(".st-preset >> Vivid", { pause: 650 });
          await d.click(".st-preset >> Profile picture", { pause: 800 });
          await d.spotlight(
            "#power-pane-imagestudio",
            "Non-Destructive Image Studio",
          );
          await d.wait(700);
        },
      },
      {
        id: "image_presets_bulk",
        title: "Reusable Presets & Bulk Folder Editing",
        detail:
          "Save a studio preset and apply the exact same look across multiple selected photos in Documents/Trip at once",
        say: "Save any look you dial in as a named preset, then return to your folder, select a whole batch of photos, and choose Edit in Image Studio. Picking your preset applies the exact same crop, color, and tone to every photo in one background job.",
        act: async (d) => {
          await d.click("#ist-preset-save", { pause: 650 });
          await d.type("Mac Look", 65);
          await d.dialog("Save", { pause: 650 });
          await d.click("#view-files", { pause: 550 });
          await d.click("#edit-address", { pause: 350 });
          await d.type("~/Documents/Trip", 45);
          await d.key("Enter", "Enter");
          await d.wait(650);
          await d.row("IMG_0001.jpg", "click", { pause: 350 });
          await d.row("IMG_0004.jpg", "click", { extend: "shift", pause: 450 });
          await d.row("IMG_0004.jpg", "rclick", { pause: 500 });
          await d.menu("Image Studio", { pause: 900 });
        },
      },
      {
        id: "media_studio",
        title: "Media Studio: Trim, Shorts Crop, Podcast Voice & Ringtone",
        detail:
          "Edit city-clip.mp4 (0:02–0:06, Vertical for shorts) and morning-song.mp3 (Podcast voice, Ringtone) non-destructively",
        say: "Media Studio brings the same instant workflow to audio and video. Trim start and end times, preview just the selected slice, or hit one-click recipes like Vertical for shorts, Podcast voice, and Ringtone—then save a clean copy beside your original.",
        act: async (d) => {
          await d.click("#view-files", { pause: 550 });
          await d.click("#edit-address", { pause: 350 });
          await d.type("~/Media", 45);
          await d.key("Enter", "Enter");
          await d.wait(650);
          await d.row("city-clip.mp4", "rclick", { pause: 500 });
          await d.menu("Edit in Media Studio", { pause: 950 });
          await d.waitFor("#mst-start", 5000);
          await d.click(".st-preset >> Vertical for shorts", { pause: 750 });
          await d.spotlight(
            "#power-pane-mediastudio",
            "Trim · Speed · Fades · Recipes",
          );
          await d.wait(750);
        },
      },
      {
        id: "media_merge_studio",
        title: "Media Merge Studio: 6 All-Scenario Merge Modes",
        detail:
          "Auto-probes codecs/silent streams; Join Video, Join Audio (.m4b), Mix Audio (Auto-Duck), Collage/PiP, Mux & Photo Slideshow",
        qaShot: "ch15_media_merge.png",
        say: "The Media Merge tab handles every audio, video, and photo combination. It automatically probes resolution, frame rate, codecs, and silent streams—flagging mismatches in the compatibility banner before using Smart Auto copy or adaptive re-encoding. Step through all six modes: Join Video, Join Audio with chaptered M4B support, Mix Audio with auto-ducking, Video Collage and Picture-in-Picture, Mux Video plus Audio, and Photo Slideshow with Ken Burns zoom.",
        act: async (d) => {
          await d.c.goto(
            `${d.baseUrl}/?tool=mediamerge&demo=1`,
            "#mm-tab-video-join",
          );
          await d.wait(850);
          await d.spotlight(
            ".mm-compat",
            "Automatic Stream Probe & Compatibility Check",
          );
          await d.wait(900);
          for (const tab of [
            "#mm-tab-audio-join",
            "#mm-tab-audio-mix",
            "#mm-tab-video-layout",
            "#mm-tab-video-mux",
            "#mm-tab-slideshow",
            "#mm-tab-video-join",
          ]) {
            await d.click(tab, { pause: 580 });
          }
          await d.scrubPrivacyDom();
        },
      },
    ],
  },

  {
    id: "16_player_paint_arcade",
    num: 16,
    badge: "CH 16 · DECK, PAINT & GAMES",
    title: "Media Deck (500%), Paint Studio & 60 Games",
    subtitle:
      "Modular rack player with 10-band EQ, 108 visualizers & v1.6.12 500% boost; multi-layer Paint Studio; and the 60-game Codecaine Arcade & Adventures of Caine Remaster.",
    pills: [
      "500% Volume Boost",
      "10-Band EQ & 108 FX",
      "20-Brush Paint Studio",
      "60 Built-In Games",
    ],
    keycaps: ["Deck", "Paint", "Games"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Media`,
    steps: [
      {
        id: "media_deck",
        title: "Media Deck: 10-Band EQ, 108 Visualizers & 500% Boost",
        detail:
          "Modular rack player with LED clock, spectrum/oscilloscope visualizers, playlists, synced lyrics, 16 skins & 500% gain",
        qaShot: "ch16_media_deck.png",
        say: "Media Deck turns your File Manager into a modular hi-fi rack player. Enjoy a crisp LED display, one hundred and eight real-time visualizers, a ten-band graphic equalizer, M3U playlists, synced karaoke lyrics, sixteen studio skins, and—new in version 1.6.12—up to five hundred percent Web Audio volume boost for quiet tracks.",
        act: async (d) => {
          await d.openPowerTab("player");
          await d.waitFor(".wa-stage", 5000);
          await d.spotlight(
            ".wa-titlebar",
            "Media Deck · 108 Visualizers · 500% Boost",
          );
          await d.hover(".wa-eq-rack", 900);
          await d.wait(850);
        },
      },
      {
        id: "paint_studio",
        title: "Paint Studio: 20 Brushes, Layers & 106 Coloring Pages",
        detail:
          "Copy-on-write multi-layer canvas, symmetry drawing modes, image filters, and built-in vector coloring book",
        say: "Paint Studio puts a full digital art workstation right inside the tab with twenty brushes and tools, copy-on-write multi-layer history, symmetry drawing modes, live filters, and a one-hundred-and-six-page vector coloring library.",
        act: async (d) => {
          await d.openPowerTab("paint");
          await d.spotlight("#power-pane-paint", "Multi-Layer Paint Studio");
          await d.wait(1500);
        },
      },
      {
        id: "codecaine_games",
        title: "Codecaine Games: 60 Classics + Adventures of Caine",
        detail:
          "Play arcade, puzzle, card, casino, and word games inline, pop out to a native window, or open in your browser",
        say: "When you need a break, Codecaine Games bundles arcade, puzzle, card, casino, and word classics—including the standalone-asset Adventures of Caine remaster. Launch any game right inside the pane, pop it out into its own window, or close cleanly to silence audio instantly.",
        act: async (d) => {
          await d.openPowerTab("games");
          await d.wait(900);
          await d.spotlight(
            "#power-pane-games",
            "Built-In Codecaine Arcade Hub",
          );
          await d.click("#games-view-play", { pause: 1100 });
          await d.click("#games-close-game", { pause: 650 });
        },
      },
    ],
  },

  {
    id: "17_phonon_tts_master_and_kindle_macos",
    num: 17,
    badge: "CH 17 · PHONON TTS READ-ALONG",
    title: "AI TTS Read-Along, Master Studio & Kindle Reader",
    subtitle:
      "38 local Apple Silicon MLX voices, live word-by-word Teleprompter & Book View Read-Along, 1080p synchronized Read-Along .MP4 video export, Broadcast/ACX mastering, 5s voice cloning, and macOS Kindle OCR.",
    pills: [
      "Live Word-by-Word Read-Along",
      "Book View & Themes",
      "32× Read-Along MP4",
      "macOS Kindle OCR",
    ],
    keycaps: ["Ollama TTS", "Book View", "MP4"],
    kind: "live",
    urlQuery: "?tool=phonon",
    startPath: `${HOME_PLACEHOLDER}/Books`,
    steps: [
      {
        id: "phonon_voices_controls",
        title: "Voice Reader: 38 Local MLX Voices, Speed & Pitch (±6 st)",
        detail:
          "Select from 38 voices, save a persistent default narrator, tune speaking speed, formant-preserved pitch & sync offset",
        qaShot: "ch17_phonon_master.png",
        say: "Open Ollama TTS in the top bar for the Phonon Voice Reader and AI TTS Master Studio - running completely offline on Apple Silicon. Pick from thirty-eight neural voices, set a persistent default narrator, fine-tune speaking speed and formant-preserved pitch up or down six semitones, and extract clean speech-ready text from more than twenty-five document formats.",
        act: async (d) => {
          await d.waitFor("#phonon-voice-select", 6000);
          await d.eval(`(() => {
            const sel = document.getElementById("phonon-voice-select");
            if (sel) { sel.value = "Russell"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
          })()`);
          await d.spotlight(
            "#phonon-voice-select",
            "38 Local MLX Voices + Default",
          );
          await d.hover("#phonon-speed-range", 550);
          await d.hover("#phonon-pitch-range", 550);
        },
      },
      {
        id: "phonon_read_along_teleprompter_bookview",
        title:
          "Live TTS Read-Along Example 1: Word-by-Word Teleprompter & Book View",
        detail:
          "Zoey reads aloud while words highlight in real time; toggle Book View & switch Midnight / Parchment themes",
        qaShot: "ch17_tts_read_along_live.png",
        say: "Let's hear and watch a live Text-to-Speech Read-Along right now. I will load a short passage, choose Zoey, and press Read Out Loud. Watch every word highlight in real time as we switch between the Teleprompter and Book View.",
        demoSpeech: {
          voice: "Zoey",
          pauseBeforeSec: 0.35,
          text: "Welcome to Codecaine File Manager on macOS. Every word lights up in real time as you listen, whether you prefer the centered cinema teleprompter or wide left-aligned Book View for long chapters.",
        },
        act: async (d) => {
          const sampleText =
            "Welcome to Codecaine File Manager on macOS. Every word lights up in real time as you listen, whether you prefer the centered cinema teleprompter or wide left-aligned Book View for long chapters.";
          await d.eval(`(() => {
            const sel = document.getElementById("phonon-voice-select");
            if (sel) { sel.value = "Zoey"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
            const ta = document.getElementById("phonon-text-editor");
            if (ta) { ta.value = ${JSON.stringify(sampleText)}; ta.dispatchEvent(new Event("input", { bubbles: true })); }
            const themeSel = document.getElementById("phonon-video-theme");
            if (themeSel) { themeSel.value = "midnight"; themeSel.dispatchEvent(new Event("change", { bubbles: true })); }
            const box = document.querySelector(".phonon-teleprompter-box");
            if (box) box.scrollIntoView({ behavior: "instant", block: "center" });
          })()`);
          await d.wait(450);
          await d.spotlight(
            ".phonon-teleprompter-box",
            "Live Read-Along · Word-by-Word Sync (Zoey)",
          );
          // Pre-synthesize during Russell's intro so playback starts on exact cue
          await d.click(".phonon-play-btn", { pause: 250 });
          let ready = false;
          for (let i = 0; i < 40; i++) {
            ready = await d.eval<boolean>(`(() => {
              const a = document.querySelector(".phonon-player-bar audio");
              return !!(a && a.src && document.querySelector(".phonon-teleprompter-stage .phonon-word"));
            })()`);
            if (ready) break;
            await d.wait(150);
          }
          const targetStart =
            (d.stepStartMs ?? performance.now()) + (d.stepIntroMs ?? 7000);
          if (ready && performance.now() < targetStart - 120) {
            // Pause briefly until Russell finishes speaking so Zoey starts in lockstep
            await d.eval(`(() => {
              const pBtn = document.querySelector(".phonon-pause-btn");
              const a = document.querySelector(".phonon-player-bar audio");
              if (a && !a.paused) {
                if (pBtn) pBtn.click(); else a.pause();
                a.currentTime = 0;
              }
            })()`);
            const waitMs = targetStart - performance.now();
            if (waitMs > 0) await d.wait(waitMs);
            await d.eval(`(() => {
              const pBtn = document.querySelector(".phonon-pause-btn");
              const a = document.querySelector(".phonon-player-bar audio");
              if (a) a.currentTime = 0;
              if (pBtn && /Resume/i.test(pBtn.textContent || "")) pBtn.click();
              else if (a) a.play().catch(() => {});
            })()`);
          }
          // Mid-sentence switch into Book View + Warm Parchment theme
          await d.wait(4200);
          await d.click("#phonon-book-view-btn", { pause: 350 });
          await d.eval(`(() => {
            const themeSel = document.getElementById("phonon-video-theme");
            if (themeSel) { themeSel.value = "parchment"; themeSel.dispatchEvent(new Event("change", { bubbles: true })); }
            const box = document.querySelector(".phonon-teleprompter-box");
            if (box) box.scrollIntoView({ behavior: "instant", block: "center" });
          })()`);
          await d.spotlight(
            ".phonon-teleprompter-box",
            "Book View · Warm Parchment Read-Along",
          );
          await d.wait(2200);
          await d.scrubPrivacyDom();
        },
      },
      {
        id: "phonon_read_along_mp4_example",
        title:
          "Live TTS Read-Along Example 2: Export & Play 1080p Read-Along .MP4",
        detail:
          "Freya renders a Cyber-themed 1080p Read-Along MP4 video + SRT/VTT subtitles and plays it inline",
        qaShot: "ch17_tts_read_along_mp4.png",
        say: "You can also turn any passage or e-book into a portable 1080p Read-Along MP4 video at up to thirty-two times real-time speed. Let's render a Cyber Neon clip with Freya and play the finished video inline.",
        demoSpeech: {
          voice: "Freya",
          pauseBeforeSec: 0.35,
          text: "Native Cairo and Pango rendering burns crisp word-by-word highlighting straight into a portable 1080p MP4 video, complete with companion SRT and VTT subtitles.",
        },
        act: async (d) => {
          const sampleText =
            "Native Cairo and Pango rendering burns crisp word-by-word highlighting straight into a portable 1080p MP4 video, complete with companion SRT and VTT subtitles.";
          // Stop prior reading & restore Teleprompter view for clean export
          await d.eval(`(() => {
            const stop = document.querySelector(".phonon-stop-btn");
            if (stop && !stop.disabled) stop.click();
            const bv = document.getElementById("phonon-book-view-btn");
            if (bv && bv.getAttribute("aria-pressed") === "true") bv.click();
            const sel = document.getElementById("phonon-voice-select");
            if (sel) { sel.value = "Freya"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
            const themeSel = document.getElementById("phonon-video-theme");
            if (themeSel) { themeSel.value = "cyber"; themeSel.dispatchEvent(new Event("change", { bubbles: true })); }
            const outName = document.getElementById("phonon-out-name");
            if (outName) { outName.value = "holiday-read-along-demo"; outName.dispatchEvent(new Event("input", { bubbles: true })); }
            const ta = document.getElementById("phonon-text-editor");
            if (ta) { ta.value = ${JSON.stringify(sampleText)}; ta.dispatchEvent(new Event("input", { bubbles: true })); }
          })()`);
          await d.wait(400);
          await d.click(".phonon-save-video-btn", { pause: 450 });
          await d.spotlight(
            ".phonon-export-box",
            "Rendering 1080p Read-Along .MP4 (Freya · Cyber)",
          );
          let hasVid = false;
          for (let i = 0; i < 60; i++) {
            hasVid = await d.eval<boolean>(`(() => {
              const box = document.querySelector(".phonon-video-preview-card");
              const vid = document.querySelector("video.phonon-video-player");
              return !!(box && !box.hidden && vid && vid.src);
            })()`);
            if (hasVid) break;
            await d.wait(250);
          }
          if (hasVid) {
            await d.eval(`(() => {
              const box = document.querySelector(".phonon-video-preview-card");
              const vid = document.querySelector("video.phonon-video-player");
              if (box) box.scrollIntoView({ behavior: "instant", block: "center" });
              if (vid) { vid.pause(); vid.currentTime = 0; }
            })()`);
            await d.spotlight(
              ".phonon-video-preview-card",
              "Exported 1080p Read-Along .MP4 Preview (Cyber Neon)",
            );
            const targetStart =
              (d.stepStartMs ?? performance.now()) + (d.stepIntroMs ?? 7000);
            const waitMs = targetStart - performance.now();
            if (waitMs > 0) await d.wait(waitMs);
            await d.eval(`(() => {
              const vid = document.querySelector("video.phonon-video-player");
              if (vid) { vid.currentTime = 0; vid.play().catch(() => {}); }
            })()`);
            await d.wait(3200);
          } else {
            await d.wait(2000);
          }
          await d.scrubPrivacyDom();
        },
      },
      {
        id: "phonon_mastering_podcast_cloning",
        title: "Broadcast/ACX Mastering, 2-Host Podcasts & 5s Voice Cloning",
        detail:
          "Cycle Broadcast (-16 LUFS), Audible ACX & Podcast chains; multi-voice dialogue, chaptered .M4B & local MLX voice cloning",
        say: "Cycle the mastering preset between Broadcast minus sixteen LUFS, Audible ACX, and Podcast. You can also script multi-voice dialogue with inline stage directions, generate a stereo two-host AI podcast, export chaptered M4B audiobooks with cover art, or clone a custom voice locally from a five-second microphone sample.",
        act: async (d) => {
          await d.eval(`(() => {
            const vid = document.querySelector("video.phonon-video-player");
            if (vid) vid.pause();
            const m = document.getElementById("phonon-master-preset");
            if (m) m.scrollIntoView({ behavior: "instant", block: "center" });
          })()`);
          await d.spotlight(
            "#phonon-master-preset",
            "Broadcast (-16 LUFS) · ACX · Podcast",
          );
          for (const preset of ["broadcast", "acx", "podcast"]) {
            await d.eval(`(() => {
              const s = document.getElementById("phonon-master-preset");
              if (s) { s.value = ${JSON.stringify(preset)}; s.dispatchEvent(new Event("change", { bubbles: true })); }
            })()`);
            await d.wait(650);
          }
          await d.eval(`(() => {
            const c = document.getElementById("phonon-clone-card");
            if (c) c.scrollIntoView({ behavior: "smooth", block: "center" });
          })()`);
          await d.wait(900);
          await d.spotlight(
            "#phonon-clone-card",
            "5s Zero-Shot Voice Cloning (Local MLX)",
          );
          await d.wait(800);
        },
      },
      {
        id: "kindle_macos_reader",
        title: "macOS-Exclusive Kindle Open-Book Reader",
        detail:
          "Detects open Kindle across Full-Screen Spaces, 2-column Apple Vision OCR, auto fluff skipping, Book View & MP4/M4B export",
        qaShot: "ch17_kindle_macos.png",
        say: "Exclusively on macOS, expand the Kindle Open-Book Reader section. It detects open Amazon Kindle and Cloud Reader windows even across full-screen Spaces, runs two-column Apple Vision OCR, captures whole books up to five thousand pages, automatically skips front-matter and back-matter fluff, reads word-by-word in Book View, and exports M P 3, M4B, Markdown, or Read-Along MP4 directly into your open folder.",
        act: async (d) => {
          await d.eval(`(() => {
            const btn = document.getElementById("phonon-kindle-collapse-btn");
            if (btn) { btn.scrollIntoView({ behavior: "smooth", block: "center" }); btn.click(); }
          })()`);
          await d.wait(750);
          await d.spotlight(
            "#phonon-kindle-window",
            "macOS Kindle Reader · Apple Vision OCR",
          );
          await d.hover("#phonon-kindle-start-mode", 600);
          await d.hover("#phonon-kindle-capture-all-btn", 650);
        },
      },
    ],
  },

  {
    id: "18_transcribe_ollama_bionic_ai",
    num: 18,
    badge: "CH 18 · LOCAL AI STUDIOS",
    title: "Audio-to-Text, Ollama AI & Bionic AI",
    subtitle:
      "6-tier offline speech transcription with live mic & 6 exports, Ollama AI full capability router, and LM Studio Bionic AI with MLX LLMs, @Skills & Whisper ASR.",
    pills: [
      "6-Tier Local STT",
      "AI Summary & 6 Exports",
      "Ollama Capability Router",
      "Bionic MLX & @Skills",
    ],
    keycaps: ["Transcribe", "Ollama AI", "Bionic AI"],
    kind: "live",
    urlQuery: "?tool=transcribe&demo=1",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "transcribe_engines_mic",
        title: "Audio-to-Text Studio: 6-Tier Local STT & Live Mic",
        detail:
          "whisper-cli, python-whisper, openai-asr, ollama-omni, os-native & companion, plus live mic waveform & FFmpeg speech clean",
        qaShot: "ch18_transcribe_live.png",
        say: "Click Audio to Text in the top bar for the local six-tier transcription cascade—spanning whisper-cli, Python Whisper, Ollama Omni, macOS native speech, and more. Drop in audio or video files, or record live from your microphone with a real-time waveform meter and optional FFmpeg speech enhancement.",
        act: async (d) => {
          await d.waitFor("#transcribe-engine-pill", 6000);
          await d.spotlight(
            "#transcribe-mic-btn",
            "Live Mic Capture + Speech Enhancement",
          );
          await d.hover("#transcribe-engine-pill", 650);
          await d.hover("#transcribe-mic-btn", 850);
        },
      },
      {
        id: "transcribe_insights_exports",
        title: "AI Executive Summary, Clickable Timestamps & 6 Exports",
        detail:
          "Ollama summary/action items/chapters, clickable [MM:SS.s] chips, export .md/.txt/.srt/.vtt/.lrc/.json or send to Voice Reader",
        say: "Once transcribed, browse Ollama executive summaries, action items, and chapters, click any timestamped chip to jump right to that moment, export in six formats from Markdown and SRT subtitles to VTT, LRC, and JSON, or send the transcript straight to Voice Reader.",
        act: async (d) => {
          await d.eval(`(() => {
            const el = document.getElementById("transcribe-insights");
            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
          })()`);
          await d.wait(700);
          await d.spotlight(
            "#transcribe-insights",
            "AI Summary · Action Items · Chapters",
          );
          await d.hover("#transcribe-save-btn", 650);
          await d.hover("#transcribe-send-phonon-btn", 650);
        },
      },
      {
        id: "ollama_ai_studio",
        title: "Ollama AI Assistant & 5-Tab Capability Router",
        detail:
          "Ask Anything with active folder context, SystemOne decisions, Speech/TTS, Meaning Search, and Models Hardware Guard",
        say: "Click Ollama AI for your offline assistant and five-tab capability router: Ask Anything with active folder and file context, SystemOne structured decisions, cross-platform Speech generation, Meaning Search via local embeddings, and Models management with one-click installs.",
        act: async (d) => {
          await d.click("#viewbar-ollama", { pause: 950 });
          await d.waitFor("#power-pane-ollama", 5000);
          await d.spotlight(
            "#power-pane-ollama",
            "Local Ollama AI · 5 Capability Tabs",
          );
          await d.wait(1100);
        },
      },
      {
        id: "bionic_ai_studio",
        title: "LM Studio Bionic AI: MLX, @Skills, Metal TTS & ASR",
        detail:
          "Apple Silicon MLX/oMLX/Splash LLMs & VLMs, dynamic reasoning toggle, @Skill Agent Hub, Phonon 40M Metal TTS & Nomic search",
        qaShot: "ch18_bionic_ai.png",
        say: "Right beside it sits LM Studio Bionic AI—tailored for Apple Silicon MLX, oMLX, and Splash models. It automatically adapts thinking and reasoning-effort controls to each loaded model, includes an Agent Skills Hub and Bionic Projects, and bundles Phonon 40M Metal TTS, ExecuTorch Whisper ASR, and semantic search.",
        act: async (d) => {
          await d.click("#viewbar-bionic", { pause: 950 });
          await d.waitFor("#power-pane-bionic", 5000);
          await d.spotlight(
            "#power-pane-bionic",
            "LM Studio Bionic AI (Apple Silicon MLX)",
          );
          await d.wait(1200);
        },
      },
    ],
  },

  {
    id: "19_themes_oklab_vault_settings",
    num: 19,
    badge: "CH 19 · HOLIDAY & MASTER THEMES",
    title: "Holiday Themes, 358 Built-In Palettes & Settings",
    subtitle:
      "18 handcrafted Holiday themes led by Christmas Eve Nutcracker, 34 Master themes (358 total) with zero-blink atomic switching, compact Quick-Switcher HUD (⌥U), Settings (⌘,), and Shortcuts (⌘⇧/).",
    pills: [
      "18 Holiday Themes",
      "34 Master Themes (358 Total)",
      "Zero-Blink Atomic Switch",
      "Compact ⌥U HUD + Reset",
    ],
    keycaps: ["⌥U Random", "⌘,", "⌘⇧/", "F1"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app`,
    steps: [
      {
        id: "holiday_themes_variety_tour",
        title: "Holiday Themes Collection: Christmas & Year-Round Celebrations",
        detail:
          "Live Icons-view tour of Christmas, New Year's, Halloween, Thanksgiving, 4th of July, Valentine's, St. Patrick's, Easter & Hanukkah",
        say: "Throughout this tutorial we have been browsing in the Christmas Eve Nutcracker Pine and Evergreen theme, complete with glowing C9 fairy lights, holiday folder crests, and winter snowfall. Codecaine File Manager ships with eighteen handcrafted Holiday themes out of the box. Watch New Year's Eve Times Square, Halloween Carved Jack-O'-Lantern, Thanksgiving Harvest Hearth, Fourth of July Fireworks, Valentine's Velvet Rose, Saint Patrick's Celtic Emerald, Easter Pastel Meadow, and Hanukkah Menorah Sapphire transform every icon and surface cleanly with zero blinking.",
        act: async (d) => {
          await d.click("#status-views button >> Icons", { pause: 650 });
          const holidays: Array<[string, string]> = [
            [
              "holiday_christmas_nutcracker_hearth",
              "🎄 Christmas Eve Nutcracker Pine & Evergreen",
            ],
            [
              "holiday_new_years_times_square",
              "🎆 New Year's Eve Times Square Ball Drop",
            ],
            [
              "holiday_halloween_jack_o_lantern",
              "🎃 Halloween Carved Jack-O'-Lantern",
            ],
            [
              "holiday_thanksgiving_harvest_hearth",
              "🍂 Thanksgiving New England Harvest Hearth",
            ],
            [
              "holiday_fourth_of_july_fireworks",
              "🎇 4th of July Independence Sky Fireworks",
            ],
            [
              "holiday_valentines_velvet_rose",
              "🌹 Valentine's Day Velvet Rose & Truffle",
            ],
            [
              "holiday_st_patricks_emerald_clover",
              "☘️ St. Patrick's Celtic Emerald & Gold",
            ],
            [
              "holiday_easter_pastel_egg_hunt",
              "🐣 Easter Sunday Fabergé & Pastel Meadow",
            ],
            [
              "holiday_hanukkah_menorah_sapphire",
              "🕎 Hanukkah Silver Menorah & Sapphire",
            ],
          ];
          for (const [key, label] of holidays) {
            await d.eval(`(async () => {
              const t = await import("/ui/themes.js");
              if (t.applyPalette) await t.applyPalette(${JSON.stringify(key)});
            })()`);
            await d.spotlight("#viewbar-themes", label);
            await d.wait(2700);
            if (key === "holiday_christmas_nutcracker_hearth") {
              await d.qa("ch19_holiday_christmas.png");
            } else if (key === "holiday_halloween_jack_o_lantern") {
              await d.qa("ch19_holiday_halloween.png");
            }
          }
        },
      },
      {
        id: "themes_icons_tour",
        title: "34 Master Themes (358 Total) & Compact ⌥U Quick-Switcher HUD",
        detail:
          "Atomic switches across Tahoe Liquid Glass, OLED Titanium, Obsidian Gold, Cyberpunk & Alpine Daylight, plus ⌥U HUD with Reset & Done",
        keycaps: ["⌥U"],
        say: "Alongside the Holiday collection, thirty-four flagship Master themes give you three hundred and fifty-eight built-in themes total. Watch Tahoe Liquid Glass XDR, OLED Titanium Pro, Sovereign Obsidian Gold, Tokyo Cyberpunk Rain, and Alpine Crystal Daylight switch atomically. Press Option U for the compact Quick-Switcher HUD with one-click Reset to Normal and Done buttons, then let's return right back to Christmas Eve Nutcracker.",
        act: async (d) => {
          const tour: Array<[string, string]> = [
            ["ccfm_tahoe_liquid_glass_xdr", "Tahoe Liquid Glass XDR (Master)"],
            ["ccfm_xdr_oled_titanium_pro", "XDR OLED Titanium Pro (WCAG AAA)"],
            [
              "ccfm_sovereign_obsidian_gold",
              "Sovereign Obsidian Gold (Master)",
            ],
            [
              "ccfm_tokyo_cyberpunk_rain",
              "Tokyo Cyberpunk Rain (Specular Glass)",
            ],
            [
              "ccfm_alpine_crystal_daylight",
              "Alpine Crystal Daylight (Light Master)",
            ],
          ];
          for (const [key, label] of tour) {
            await d.eval(`(async () => {
              const t = await import("/ui/themes.js");
              if (t.applyPalette) await t.applyPalette(${JSON.stringify(key)});
            })()`);
            await d.spotlight("#viewbar-themes", `🎨 ${label}`);
            await d.wait(1100);
            if (key === "ccfm_sovereign_obsidian_gold") {
              await d.qa("ch19_themes_icons_3d.png");
            }
          }
          await d.key("Alt+u", "⌥U");
          await d.wait(1200);
          await d.key("Escape", "Esc");
          await d.eval(`(async () => {
            const t = await import("/ui/themes.js");
            if (t.applyPalette) await t.applyPalette("holiday_christmas_nutcracker_hearth");
          })()`);
          await d.wait(650);
        },
      },
      {
        id: "theme_gallery_import_compare",
        title: "Theme Gallery, Bulk Folder Import & OKLab Compare",
        detail:
          "Filter by Low/Medium/High/Ultra hardware tiers, bulk-import custom_themes/, split-screen Compare & Blend, WCAG editor",
        say: "Open Themes and pick All themes to filter by light, dark, effects, or hardware tier from Low featherweight to Ultra. Click Share and Bulk Import to load an entire folder of custom theme JSON files with conflict resolution, try Compare and Blend to wipe between two themes in O K Lab space, or open Make my own theme for live WCAG contrast checks.",
        act: async (d) => {
          await d.click("#viewbar-themes", { pause: 550 });
          await d.menu("All themes", { pause: 900 });
          await d.waitFor(".theme-card", 5000);
          await d.spotlight(".dialog", "358 Themes · Hardware Tiers · Gallery");
          await d.wait(900);
          await d.click('[data-share-hub="true"]', { pause: 850 });
          await d.hover('[data-share-import-current-folder-btn="true"]', 800);
          await d.closeModals();
          await d.click("#status-views button >> Details", { pause: 550 });
        },
      },
      {
        id: "settings_shortcuts_help",
        title: "macOS Settings (⌘,), Shortcut Remapper (⌘⇧/) & Help (F1)",
        detail:
          "Window modes (Fill, Remember, True Full Screen), default editors, Recycle Bin vs Graveyard, conflict-free keymapper & Help",
        keycaps: ["⌘,", "⌘⇧/", "F1"],
        say: "Press Command Comma for Settings: choose how the window opens, adjust text size, select default editors, or switch Delete between the Recycle Bin and the Rip Graveyard. Click Change keyboard shortcuts—or press Command Shift Slash—to remap nearly any shortcut without clashes. And F1 opens the complete interactive Help guide anytime.",
        act: async (d) => {
          await d.eval(`import("/ui/extras.js").then(m => m.showSettings())`);
          await d.waitFor(".dialog", 4000);
          await d.spotlight(".dialog", "macOS Settings & Window Preferences");
          await d.wait(1100);
          await d.closeModals();
          await d.key("F1", "F1");
          await d.waitFor(".dialog", 4000);
          await d.wait(900);
          await d.closeModals();
        },
      },
    ],
  },

  {
    id: "20_databases_hub_and_sqlite_masterclass",
    num: 20,
    badge: "CH 20 · DATABASES HUB",
    title: "4-Engine Databases Hub & SQLite Studio",
    subtitle:
      "SQLite, MySQL, PostgreSQL & Redis connections, 1-click synthetic sample databases, cross-engine cloning, sandboxed Bun JS macros, and all 8 embedded SQLite Studio tabs.",
    pills: [
      "4 Database Engines",
      "11 Sample DBs",
      "Cross-Engine Clone",
      "8 SQLite Studio Tabs",
    ],
    keycaps: ["Databases", "Focus ⌥6", "SQLite"],
    kind: "live",
    startPath: `${HOME_PLACEHOLDER}/Projects/shop-app/data`,
    before: async (d) => {
      await d.eval(`(async () => {
        const { call } = await import("/ui/api.js");
        const { currentPath } = await import("/ui/state.js");
        const dir = currentPath();
        await call("db/profile/save", {
          profile: {
            name: "shop.sqlite",
            engine: "sqlite",
            path: dir + "/shop.sqlite",
            sqliteMode: "readwrite",
            environment: "development",
          },
          source: "manual",
        }).catch(() => {});
      })()`);
    },
    steps: [
      {
        id: "databases_hub_tour",
        title: "Databases Hub: 4 Engines, Sample DBs, Clone & Macros",
        detail:
          "Manage SQLite, MySQL/MariaDB, PostgreSQL & Redis profiles; Test connection; 11 synthetic sample DBs; Cross-Engine Clone; Bun JS Macros",
        qaShot: "ch20_databases_hub.png",
        say: "Open the Databases tab to manage SQLite, MySQL, PostgreSQL, and Redis connections in one hub. Test shop dot sqlite in one click, spin up eleven synthetic industry sample databases like Hospital EHR for instant prototyping, clone tables or entire databases across engines, and write sandboxed Bun JavaScript DAO macros using CurrentDb, OpenRecordset, DLookup, and DoCmd.",
        act: async (d) => {
          await d.openPowerTab("databases");
          await d.eval(
            `document.querySelectorAll('.db-notice').forEach((el) => { el.hidden = true; el.style.display = 'none'; });`,
          );
          await d.eval(
            `[...document.querySelectorAll('#power-body button')].filter((b) => /^(Never for this one|Not now)$/.test(b.textContent.trim())).forEach((b) => b.click())`,
          );
          await d.wait(500);
          await d.click(".db-row >> shop.sqlite", { pause: 650 });
          await d.click("button >> Test connection", { pause: 1050 });
          await d.spotlight(
            "#power-pane-databases",
            "4-Engine Hub · Sample DBs · Clone · Macros",
          );
          await d.hover("button >> New sample database", 600);
          await d.hover("button >> Clone database", 600);
          await d.hover("button >> Macros (Bun JS)", 650);
        },
      },
      {
        id: "sqlite_open_and_grid",
        title: "Embedded SQLite Studio: Data Grid, Filter, Totals & Report",
        detail:
          "Click Open in SQLite Studio, expand with Focus (⌥6), sort columns, live-filter rows, toggle Totals footer & printable report",
        keycaps: ["⌥6"],
        qaShot: "ch20_sqlite_studio.png",
        say: "Click Open in SQLite Studio to launch the full workbench embedded right inside the tab, and click Focus to give it the whole window. Browse customers, sort any column, live-filter rows, pin a Totals summary row, or generate a print-ready HTML report—all without writing a single line of SQL.",
        act: async (d) => {
          await d.click(".db-row >> shop.sqlite", { pause: 450 });
          await d.click("button >> Open in SQLite Studio", { pause: 800 });
          await d.waitFor(`${S}#msgBoxBtnOk`, 25000);
          await d.click(`${S}#msgBoxBtnOk`, { pause: 700 });
          await d.click("#focus-toggle", { pause: 750 });
          await d.click(`${S}.tree-item-title >> customers`, { pause: 750 });
          await d.click(`${S}th >> name`, { pause: 650 });
          await d.click(`${S}#btnToggleTotals`, { pause: 750 });
          await d.scrubPrivacyDom();
        },
      },
      {
        id: "sqlite_all_8_tabs",
        title: "Visual Table Designer, ER Schema & All 8 Studio Tabs",
        detail:
          "Tour Grid, Designer (SQL & visual query builder), Macros, Schema (ER diagram), Explain, JSON, Audit log & Pragma WAL tuner",
        say: "Across the top, eight studio tabs give you complete control: Grid for CRUD and bulk CSV staging import, Designer for SQL and visual table joins, Macros for automation, Schema for interactive entity-relationship diagrams, Explain for query plans, JSON inspection, Audit history, and Pragma tuning for WAL and cache settings.",
        act: async (d) => {
          for (const t of [
            "Schema",
            "Designer",
            "Explain",
            "Macros",
            "Json",
            "Audit",
            "Pragma",
            "Grid",
          ]) {
            await d.click(`${S}#tabBtn${t}`, { pause: 620 });
          }
          await d.click("#focus-toggle", { pause: 550 });
        },
      },
    ],
  },

  {
    id: "21_outro",
    num: 21,
    badge: "MASTER CLASS · RECAP",
    title: "You Now Know Every Feature",
    subtitle:
      "Install Codecaine File Manager v1.6.16 on macOS in one line via Homebrew Cask, run codecaine-file-manager doctor, and press F1 or ⌘⇧P inside the app anytime.",
    pills: [
      "Christmas & 18 Holiday Themes",
      "358 Themes (Zero-Blink Engine)",
      "Live TTS Read-Along + MP4",
      "Free & Open Source (MIT)",
    ],
    keycaps: ["⌘⇧P Palette", "F1 Help", "⌘J Terminal"],
    kind: "outro_card",
    steps: [
      {
        id: "closing",
        title: "Install & Next Steps",
        detail:
          "brew install --cask codecaine-file-manager · codecaine-file-manager doctor",
        keycaps: ["F1", "⌘⇧P"],
        say: "And that completes our updated visual master class for Codecaine File Manager version 1.6.16 on macOS, showcased in the Christmas Eve Nutcracker holiday theme with pure narration and no background music. You now have a complete guide covering navigation, Dual-Pane, Quick Look Pro, the synced terminal, Bun 1.5 native image and TOML upgrades, QuickTime MOV repair, the RAD Studio hub, Media Merge, all sixty games, live Text-to-Speech Read-Along and the macOS Kindle reader, Audio-to-Text, Ollama AI, Bionic AI, our Holiday Themes collection, three hundred and fifty-eight zero-blink themes, and all four database studios. Install in one line with brew install dash-dash cask codecaine-file-manager. Press Command Shift P or F1 anytime inside the app, and happy holidays - thank you for watching!",
      },
    ],
  },
];
