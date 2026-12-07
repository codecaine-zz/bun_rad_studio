
		function syncControlDom(ctrl, div, dimBadge) {
			div.style.left = ctrl.x + "px";
			div.style.top = ctrl.y + "px";
			div.style.width = ctrl.width + "px";
			div.style.height = ctrl.height + "px";
			div.style.fontSize = (ctrl.font_size || 12) + "px";
			div.title = ctrl.tooltip ? ctrl.tooltip : (ctrl.id + " (" + ctrl.control_type + ")");
			div.dataset.ctype = ctrl.control_type || "";
			const idx = parseInt(div.dataset.ctrlIndex, 10);
			const isSel = !isNaN(idx) && selectedIndices.includes(idx);

			const baseZ = isNaN(idx) ? 10 : (idx + 10);
			div.style.zIndex = baseZ;

			if (ctrl.cursor && ctrl.cursor !== "default") {
				const cursorCss = ctrl.cursor === "pointer" ? "pointer" : (ctrl.cursor === "crosshair" ? "crosshair" : (ctrl.cursor === "text" ? "text" : (ctrl.cursor === "not-allowed" ? "not-allowed" : (ctrl.cursor === "grab" ? "grab" : (ctrl.cursor === "zoom-in" ? "zoom-in" : (ctrl.cursor === "help" ? "help" : "pointer"))))));
				div.style.cursor = cursorCss;
			} else {
				div.style.cursor = isLiveHoverMode ? "pointer" : "move";
			}

			if (ctrl.border_radius !== undefined && ctrl.border_radius !== null && ctrl.border_radius !== "") {
				div.style.borderRadius = ctrl.border_radius + "px";
			} else {
				div.style.borderRadius = "";
			}
			if (ctrl.border_width !== undefined && ctrl.border_width !== null && ctrl.border_width !== "") {
				div.style.borderWidth = ctrl.border_width + "px";
			} else {
				div.style.borderWidth = "";
			}
			if (ctrl.border_color) div.style.borderColor = ctrl.border_color; else div.style.borderColor = "";
			if (ctrl.border_style) div.style.borderStyle = ctrl.border_style; else div.style.borderStyle = "";
			if (ctrl.box_shadow && ctrl.box_shadow !== "none") {
				const col = ctrl.border_color || ctrl.font_color || "#38bdf8";
				div.style.boxShadow = ctrl.box_shadow === "subtle" ? "0 2px 4px rgba(0,0,0,0.15)" :
				                     ctrl.box_shadow === "medium" ? "0 4px 12px rgba(0,0,0,0.3)" :
				                     ctrl.box_shadow === "deep" ? "0 10px 25px rgba(0,0,0,0.5)" :
				                     "0 0 15px " + col;
			} else {
				div.style.boxShadow = "";
			}
			if (ctrl.text_align) div.style.textAlign = ctrl.text_align; else div.style.textAlign = "";

			if (ctrl.opacity !== undefined && ctrl.opacity !== null && ctrl.opacity !== "") {
				div.style.opacity = (ctrl.opacity / 100);
			} else if (ctrl.enabled === false) {
				div.style.opacity = "0.55";
				div.style.filter = "grayscale(0.6)";
			} else {
				div.style.opacity = "1";
				div.style.filter = "";
			}
			if (ctrl.locked) div.classList.add("locked"); else div.classList.remove("locked");
			if (dimBadge) {
				dimBadge.textContent = ctrl.id + " (" + ctrl.width + "x" + ctrl.height + ")";
			}
		}

		function renderControlContent(ctrl, div) {
			div.innerHTML = "";
			const esc = (v) => String(v === undefined || v === null ? "" : v).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
			const escHtml = esc;
			const safeCss = (v, fb) => {
				if (v === undefined || v === null || v === "") return fb;
				const s = String(v).trim();
				if (!s || /[;"'<>\\{}()]|\burl\s*\(|@import/i.test(s)) return fb;
				return s;
			};
			const numVal = (v, fb) => {
				const n = Number(v);
				return isFinite(n) ? n : fb;
			};
			const type = ctrl.control_type || "button";
			const rawText = String(ctrl.text || ctrl.id || "");
			const text = esc(rawText);
			const inRadCss = ctrl.border_radius !== undefined && ctrl.border_radius !== null && ctrl.border_radius !== "" ? numVal(ctrl.border_radius, 4) + "px" : "4px";
			const inBdrCss = ctrl.border_width || ctrl.border_color || ctrl.border_style
				? numVal(ctrl.border_width, 1) + "px " + safeCss(ctrl.border_style, "solid") + " " + safeCss(ctrl.border_color, "var(--border-color)")
				: "1px solid var(--border-color)";

			if (type === "color") {
				const rawCol = ctrl.font_color && ctrl.font_color !== "#ffffff" ? ctrl.font_color : (ctrl.background_color && ctrl.background_color !== "#1e293b" ? ctrl.background_color : "#38bdf8");
				const col = safeCss(rawCol, "#38bdf8");
				div.style.backgroundColor = "transparent";
				div.style.border = "1px solid var(--border-color)";
				div.innerHTML = "<div class='ctrl-color-well'><div class='ctrl-color-swatch' style='background-color: " + col + "'></div><span>🎨 " + text + " (" + esc(col) + ")</span></div>";
			} else if (type === "slider") {
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 50, 50);
				div.style.backgroundColor = "transparent";
				const fill = document.createElement("div");
				fill.className = "ctrl-slider-fill";
				fill.style.width = val + "%";
				const thumb = document.createElement("div");
				thumb.className = "ctrl-slider-thumb";
				thumb.style.left = val + "%";
				const track = document.createElement("div");
				track.className = "ctrl-slider-track";
				track.appendChild(fill);
				track.appendChild(thumb);

				const label = document.createElement("div");
				label.style.fontSize = "10px";
				label.style.opacity = "0.8";
				label.style.width = "100%";
				label.style.display = "flex";
				label.style.justifyContent = "space-between";
				label.innerHTML = "<span>" + text + "</span><span>" + esc(val) + "%</span>";

				const wrap = document.createElement("div");
				wrap.style.display = "flex";
				wrap.style.flexDirection = "column";
				wrap.style.width = "100%";
				wrap.style.gap = "4px";
				wrap.style.alignItems = "center";
				wrap.appendChild(label);
				wrap.appendChild(track);
				div.appendChild(wrap);
			} else if (type === "progress") {
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 60, 60);
				const bg = safeCss(ctrl.background_color, "#10b981");
				div.style.backgroundColor = "transparent";
				const fill = document.createElement("div");
				fill.className = "ctrl-progress-fill";
				fill.style.width = val + "%";
				fill.style.backgroundColor = bg;
				const txt = document.createElement("span");
				txt.className = "ctrl-progress-text";
				txt.textContent = rawText + ": " + val + "%";
				const track = document.createElement("div");
				track.className = "ctrl-progress-track";
				track.appendChild(fill);
				track.appendChild(txt);
				div.appendChild(track);
			} else if (type === "switch") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.justifyContent = "flex-start";
				div.style.gap = "8px";
				const onClass = ctrl.checked ? " on" : "";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div class='ctrl-switch-pill" + onClass + "'><div class='ctrl-switch-thumb'></div></div><span style='color:" + fg + "'>" + text + "</span>";
			} else if (type === "checkbox") {
				div.style.backgroundColor = "transparent";
				div.style.justifyContent = "flex-start";
				div.style.gap = "8px";
				const chkMark = ctrl.checked ? "✓" : "";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div class='ctrl-checkbox-box'>" + chkMark + "</div><span style='color:" + fg + "'>" + text + "</span>";
			} else if (type === "radio") {
				div.style.backgroundColor = "transparent";
				div.style.justifyContent = "flex-start";
				div.style.gap = "8px";
				const dotStyle = ctrl.checked ? "display:block;" : "display:none;";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div class='ctrl-radio-circle'><div class='ctrl-radio-dot' style='" + dotStyle + "'></div></div><span style='color:" + fg + "'>" + text + "</span>";
			} else if (type === "badge") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const bg = safeCss(ctrl.background_color, "#059669");
				const fg = safeCss(ctrl.font_color, "#ffffff");
				div.innerHTML = "<span class='ctrl-badge' style='background-color:" + bg + "; color:" + fg + "'>" + text + "</span>";
			} else if (type === "panel") {
				div.style.padding = "0";
				div.style.overflow = "hidden";
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div class='ctrl-panel-box' style='background-color:" + bg + "'><div class='ctrl-panel-header'>📦 " + text + "</div></div>";
			} else if (type === "table") {
				div.style.padding = "0";
				div.style.overflow = "hidden";
				const rawHeaders = ctrl.columns || ctrl.headers;
				if (rawHeaders) {
					const hdrs = (Array.isArray(rawHeaders) ? rawHeaders : String(rawHeaders).split(",")).map((h) => esc(String(h).trim()));
					div.innerHTML = "<table class='ctrl-mini-table'><thead><tr>" + hdrs.map((h) => "<th>" + h + "</th>").join("") + "</tr></thead><tbody><tr>" + hdrs.map((_, idx) => "<td>Sample " + (idx + 1) + "</td>").join("") + "</tr></tbody></table>";
				} else {
					div.innerHTML = "<table class='ctrl-mini-table'><thead><tr><th>ID</th><th>Name</th><th>Status</th></tr></thead><tbody><tr><td>101</td><td>Ada Lovelace</td><td>Active</td></tr><tr><td>102</td><td>Alan Turing</td><td>Verified</td></tr></tbody></table>";
				}
			} else if (type === "divider") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const hr = document.createElement("hr");
				hr.style.width = "100%";
				hr.style.border = "0";
				hr.style.borderTop = "1px solid rgba(255,255,255,0.3)";
				hr.style.margin = "0";
				div.appendChild(hr);
			} else if (type === "textarea") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.alignItems = "flex-start";
				div.style.padding = "6px";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='opacity:0.7; font-size:11px; color:" + fg + "'>📝 " + text + "</div>";
			} else if (type === "number") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const fg = safeCss(ctrl.font_color, "inherit");
				const val = esc(ctrl.value !== undefined ? ctrl.value : 0);
				div.innerHTML = "<div style='display:flex; justify-content:space-between; width:100%; align-items:center; padding:0 6px; color:" + fg + "'><span>🔢 " + text + "</span><span style='background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:3px; font-weight:bold;'>" + val + "</span></div>";
			} else if (type === "date" || type === "date_picker") {
				div.style.backgroundColor = "transparent";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div class='ctrl-input-box' style='height:28px; width:100%; display:flex; align-items:center; gap:6px; padding:0 8px; font-size:12px; color:" + fg + ";'><span>📅</span><span>" + text + "</span></div>";
			} else if (type === "search") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; width:100%; padding:0 6px; color:" + fg + "'><span>🔍</span><span>" + text + "</span></div>";
			} else if (type === "password") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; width:100%; padding:0 6px; color:" + fg + "'><span>🔒</span><span>••••••••</span></div>";
			} else if (type === "input") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; width:100%; padding:0 6px; color:" + fg + "'><span>✏️</span><span>" + text + "</span></div>";
			} else if (type === "image") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; align-items:center; justify-content:center; gap:6px; width:100%; opacity:0.8; color:" + fg + "'><span>🖼️</span><span>" + text + "</span></div>";
			} else if (type === "mode") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; align-items:center; justify-content:center; width:100%; gap:2px;'><span style='background:var(--accent); color:#000; padding:2px 6px; border-radius:3px; font-weight:bold;'>" + text + "</span></div>";

			// Labeled Form Controls
			} else if (type === "form_field") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='background:" + bg + "; border:" + inBdrCss + "; padding:4px 8px; border-radius:" + inRadCss + "; font-size:11px;'>Sample Input</div></div>";
			} else if (type === "form_textarea") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; height:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='flex:1; background:" + bg + "; border:" + inBdrCss + "; padding:6px; border-radius:" + inRadCss + "; font-size:11px;'>Multi-line content...</div></div>";
			} else if (type === "form_password") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='background:" + bg + "; border:" + inBdrCss + "; padding:4px 8px; border-radius:" + inRadCss + "; font-size:11px;'>••••••••</div></div>";
			} else if (type === "form_number") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				const val = esc(ctrl.value !== undefined ? ctrl.value : 0);
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; width:100%; gap:8px;'><span style='font-size:11px; font-weight:bold; color:" + fg + "'>" + text + "</span><div style='background:" + bg + "; border:" + inBdrCss + "; padding:2px 8px; border-radius:" + inRadCss + "; font-weight:bold;'>" + val + "</div></div>";
			} else if (type === "form_slider") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 50, 50);
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><div style='display:flex; justify-content:space-between; font-size:10px; font-weight:bold; color:" + fg + "'><span>" + text + "</span><span>" + esc(val) + "%</span></div><div class='ctrl-slider-track'><div class='ctrl-slider-fill' style='width:" + val + "%'></div></div></div>";
			} else if (type === "form_dropdown") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; justify-content:space-between; background:" + bg + "; border:" + inBdrCss + "; padding:4px 8px; border-radius:" + inRadCss + "; font-size:11px;'><span>Option 1</span><span>▼</span></div></div>";
			} else if (type === "form_date") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:6px; background:" + bg + "; border:" + inBdrCss + "; padding:4px 8px; border-radius:" + inRadCss + "; font-size:11px;'><span>📅</span><span>2026-07-22</span></div></div>";
			} else if (type === "form_progress") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 60, 60);
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><div style='display:flex; justify-content:space-between; font-size:10px; font-weight:bold; color:" + fg + "'><span>" + text + "</span><span>" + esc(val) + "%</span></div><div class='ctrl-progress-track'><div class='ctrl-progress-fill' style='width:" + val + "%; background:#10b981;'></div></div></div>";
			} else if (type === "form_switch") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const onClass = ctrl.checked ? " on" : "";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; width:100%;'><span style='font-size:11px; font-weight:bold; color:" + fg + "'>" + text + "</span><div class='ctrl-switch-pill" + onClass + "'><div class='ctrl-switch-thumb'></div></div></div>";
			} else if (type === "form_link") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; width:100%;'><span style='font-size:11px; opacity:0.8; color:" + fg + "'>" + text + "</span><span style='color:var(--accent); text-decoration:underline; font-size:11px; font-weight:bold;'>View Link 🔗</span></div>";

			// Gauges & Demo Widgets
			} else if (type === "rating") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.innerHTML = "<div style='display:flex; gap:4px; font-size:16px; color:#f59e0b;'>★ ★ ★ ★ ☆</div>";
			} else if (type === "stepper") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const val = esc(ctrl.value !== undefined ? ctrl.value : 5);
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; width:100%; padding:0 4px;'><span style='font-weight:bold;'>-</span><span style='font-weight:bold;'>" + val + "</span><span style='font-weight:bold;'>+</span></div>";
			} else if (type === "tag") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; gap:4px; align-items:center; width:100%; padding:0 4px; font-size:10px;'><span style='background:rgba(56,189,248,0.2); color:#38bdf8; padding:2px 6px; border-radius:10px;'>vlang</span><span style='background:rgba(56,189,248,0.2); color:#38bdf8; padding:2px 6px; border-radius:10px;'>gui</span></div>";
			} else if (type === "path") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; gap:4px; align-items:center; width:100%; padding:0 6px; font-size:10px; opacity:0.8;'><span>📁</span><span>Users</span><span>›</span><span>developer</span><span>›</span><span>project</span></div>";
			} else if (type === "drop_zone") {
				div.style.backgroundColor = "rgba(56, 189, 248, 0.05)";
				div.style.border = "2px dashed var(--accent)";
				div.innerHTML = "<div style='display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; gap:2px; font-size:10px; opacity:0.9;'><span>📥 " + text + "</span></div>";
			} else if (type === "circular_progress") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 75, 75);
				div.innerHTML = "<div style='display:flex; align-items:center; justify-content:center; width:100%; height:100%; background:radial-gradient(circle, #1e293b 60%, var(--accent) 60%); border-radius:50%; font-weight:bold; font-size:11px;'>" + esc(val) + "%</div>";
			} else if (type === "metric_meter") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				const val = numVal(ctrl.value !== undefined ? ctrl.value : 48, 48);
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; padding:4px 8px; gap:2px;'><div style='display:flex; justify-content:space-between; font-size:10px;'><span>" + text + "</span><span>" + esc(val) + "%</span></div><div style='height:4px; background:rgba(255,255,255,0.1); border-radius:2px;'><div style='height:100%; width:" + val + "%; background:var(--accent); border-radius:2px;'></div></div></div>";
			} else if (type === "status_indicator") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:11px;'><span style='width:8px; height:8px; border-radius:50%; background:#10b981;'></span><span>" + text + ": Online</span></div>";
			} else if (type === "metric_card") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.padding = "6px 10px";
				div.innerHTML = "<div style='font-size:10px; opacity:0.7;'>" + text + "</div><div style='font-size:15px; font-weight:bold; color:var(--accent); margin:2px 0;'>$48,250</div><div style='font-size:9px; color:#10b981;'>▲ +12% this month</div>";
			} else if (type === "alert_banner") {
				div.style.backgroundColor = "rgba(56, 189, 248, 0.15)";
				div.style.borderLeft = "4px solid var(--accent)";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:8px; padding:0 8px; font-size:11px;'><span>ℹ️</span><span><b>" + text + ":</b> System operating normally.</span></div>";
			} else if (type === "code_view") {
				div.style.backgroundColor = ctrl.background_color && ctrl.background_color !== "transparent" ? safeCss(ctrl.background_color, "#0d1117") : "#0d1117";
				div.style.color = safeCss(ctrl.font_color, "#7dd3fc");
				div.style.fontFamily = "'Fira Code', 'Courier New', monospace";
				div.style.fontSize = numVal(ctrl.font_size || 11, 11) + "px";
				div.style.padding = "8px";
				div.style.alignItems = "flex-start";
				div.style.whiteSpace = "pre-wrap";
				div.style.overflow = "hidden";
				const dispText = rawText || "// code here";
				div.innerHTML = "<div style='width:100%; height:100%; white-space:pre-wrap; word-break:break-all; font-family:monospace;'>" + esc(dispText) + "</div>";
			} else if (type === "segmented_control") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "rgba(255,255,255,0.06)");
				div.style.borderRadius = "8px";
				div.style.padding = "2px";
				const items = (rawText || "Overview, Analytics, Reports").split(",").map(s => esc(s.trim()));
				div.innerHTML = "<div style='display:flex; width:100%; height:100%; gap:2px;'>" + items.map((it, idx) => `<div style='flex:1; height:100%; background:${idx===0?'var(--accent)':'transparent'}; color:${idx===0?'#fff':'inherit'}; border-radius:6px; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:600;'>${it}</div>`).join('') + "</div>";
			} else if (type === "tree_view") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.padding = "6px 8px";
				div.style.fontSize = "11px";
				const nodes = (rawText || "Project Root, 📂 src, 📄 index.ts, 📄 styles.css").split(",").map(s => esc(s.trim()));
				div.innerHTML = nodes.map((n, i) => `<div style='padding-left:${i===0?0:12}px; display:flex; gap:4px; opacity:${i===0?1:0.8};'><span>${i===0?'▼ 📁':'├─'}</span><span>${n}</span></div>`).join('');
			} else if (type === "avatar_group") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const avs = (rawText || "JD, AS, MK, +3").split(",").map(s => s.trim());
				const avCols = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#dc2626'];
				div.innerHTML = "<div style='display:flex; align-items:center;'>" + avs.map((av, i) => `<div style='width:28px; height:28px; border-radius:50%; background:${av.startsWith('+')?'rgba(255,255,255,0.2)':avCols[i%avCols.length]}; color:#fff; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:bold; border:2px solid #0f172a; margin-left:${i===0?0:-6}px;'>${esc(av)}</div>`).join('') + "</div>";
			} else if (type === "stat_chart") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.padding = "8px 10px";
				div.style.borderRadius = "10px";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; width:100%; font-size:10px; opacity:0.7;'><span style='font-weight:bold; text-transform:uppercase;'>" + (text || 'Revenue') + "</span><span style='color:#10b981; font-weight:bold;'>+18.4%</span></div><div style='font-size:18px; font-weight:800; color:var(--accent); margin:2px 0;'>$48,290</div><svg viewBox='0 0 100 20' style='width:100%; height:18px;'><path d='M0 16 L20 10 L40 14 L60 4 L80 8 L100 2' fill='none' stroke='var(--accent)' stroke-width='2'/></svg>";
			} else if (type === "accordion") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.borderRadius = "8px";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='padding:6px 10px; background:rgba(255,255,255,0.06); font-weight:bold; font-size:11px; display:flex; justify-content:space-between;'><span>" + text + "</span><span>▼</span></div><div style='padding:6px 10px; font-size:10px; opacity:0.8;'>Accordion content panel details.</div>";
			} else if (type === "breadcrumb") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const crumbs = (rawText || "Home, Projects, App Settings").split(",").map(s => esc(s.trim()));
				div.innerHTML = "<div style='display:flex; align-items:center; gap:4px; font-size:11px;'>" + crumbs.map((cr, i) => `${i>0?'<span style="opacity:0.4;">›</span>':''}<span style='${i===crumbs.length-1?'font-weight:bold; color:var(--accent);':'opacity:0.7;'}'>${cr}</span>`).join('') + "</div>";
			} else if (type === "timeline") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.gap = "6px";
				const steps = (rawText || "Order Placed, Processing, In Transit, Delivered").split(",").map(s => esc(s.trim()));
				div.innerHTML = steps.slice(0, 3).map((st, i) => `<div style='display:flex; align-items:center; gap:8px; font-size:10px;'><span style='width:8px; height:8px; border-radius:50%; background:${i<=1?'var(--accent)':'rgba(255,255,255,0.2)'};'></span><span style='font-weight:${i<=1?'bold':'normal'}; opacity:${i<=1?1:0.6};'>${st}</span></div>`).join('');
			} else if (type === "toast_card") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderLeft = "4px solid #10b981";
				div.style.borderRadius = "8px";
				div.style.padding = "6px 10px";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:8px; font-size:11px;'><span>✅</span><div style='display:flex; flex-direction:column;'><span style='font-weight:bold;'>" + text + "</span><span style='font-size:9px; opacity:0.7;'>Completed successfully</span></div></div><span style='opacity:0.5; font-size:12px;'>✕</span>";
			} else if (type === "time_picker") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "6px";
				div.style.padding = "0 8px";
				div.style.justifyContent = "flex-start";
				div.style.gap = "8px";
				div.innerHTML = "<span style='font-size:14px; opacity:0.7;'>🕒</span><span style='font-size:12px;'>09:30 AM</span>";
			} else if (type === "rich_select") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "6px";
				div.style.padding = "0 8px";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:11px;'><span style='opacity:0.6;'>🔍</span><span>" + text + "</span></div><span style='font-size:10px; opacity:0.5;'>▼</span>";
			} else if (type === "property_grid") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.style.fontSize = "10px";
				const props = (rawText || "Theme: Dark, Font: 13px, AutoSave: True, Version: 1.4.0").split(",").map(s => s.trim().split(":")).filter(arr => arr.length === 2);
				div.innerHTML = "<div style='padding:4px 8px; background:rgba(255,255,255,0.06); font-weight:bold; color:var(--accent); font-size:10px; border-bottom:1px solid var(--border-color);'>📋 Property Inspector</div><div style='display:flex; flex-direction:column;'>" + props.slice(0,3).map(p=>`<div style='display:flex; justify-content:space-between; padding:3px 8px; border-bottom:1px solid rgba(255,255,255,0.05);'><span style='font-weight:600; opacity:0.8;'>${esc(p[0].trim())}</span><span style='font-family:monospace; color:var(--accent);'>${esc(p[1].trim())}</span></div>`).join('') + "</div>";
			} else if (type === "popup_menu") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.boxShadow = "0 6px 16px rgba(0,0,0,0.4)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.padding = "4px";
				div.style.fontSize = "11px";
				const menuItems = (rawText || "✂️ Cut ⌘X, 📋 Copy ⌘C, ---, 🗑️ Delete ⌫").split(",").map(s => s.trim());
				div.innerHTML = menuItems.slice(0,4).map(m => {
					if (m === '---') return '<div style="height:1px; background:var(--border-color); margin:2px 0;"></div>';
					const parts = m.split(' ');
					return `<div style='padding:4px 8px; border-radius:4px; display:flex; justify-content:space-between; font-size:10px;'><span>${esc(parts[0] || '')} ${esc(parts[1] || '')}</span><span style='opacity:0.5; font-family:monospace;'>${esc(parts[2] || '')}</span></div>`;
				}).join('');
			} else if (type === "calendar_view") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "10px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.padding = "6px 8px";
				div.style.fontSize = "10px";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; font-weight:bold; padding-bottom:4px; border-bottom:1px solid var(--border-color);'><span>◄</span><span>July 2026</span><span>►</span></div><div style='display:grid; grid-template-columns:repeat(7,1fr); text-align:center; gap:2px; margin-top:4px; opacity:0.6; font-size:9px;'><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div><div style='display:grid; grid-template-columns:repeat(7,1fr); text-align:center; gap:2px; margin-top:2px;'><span>28</span><span>29</span><span>30</span><span style='background:var(--accent); color:#fff; border-radius:50%; font-weight:bold;'>1</span><span>2</span><span>3</span><span>4</span></div>";
			} else if (type === "color_swatch") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.gap = "4px";
				const swCols = ["#0284c7", "#38bdf8", "#10b981", "#f59e0b", "#ef4444", "#7c3aed"];
				div.innerHTML = "<div style='font-size:10px; font-weight:bold; opacity:0.8;'>Color Swatch</div><div style='display:flex; gap:6px; align-items:center;'>" + swCols.map((col,i)=>`<div style='width:20px; height:20px; border-radius:50%; background:${col}; border:${i===0?'2px solid #ffffff':'none'}; box-shadow:0 2px 4px rgba(0,0,0,0.3);'></div>`).join('') + "</div>";
			} else if (type === "file_path_bar") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "6px";
				div.style.padding = "0 8px";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:11px; overflow:hidden;'><span style='opacity:0.7;'>📁</span><span style='font-family:monospace; opacity:0.9; white-space:nowrap;'>" + (text || "/Users/app/src") + "</span></div><button style='font-size:9px; font-weight:bold; background:var(--accent); color:#fff; border:none; border-radius:4px; padding:2px 6px; flex-shrink:0;'>Browse</button>";
			} else if (type === "kanban_board") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.padding = "6px";
				div.style.gap = "6px";
				div.style.alignItems = "stretch";
				const kbCols = ["To Do (3)", "In Progress (2)", "Done (4)"];
				div.innerHTML = kbCols.map((cName,i)=>`<div style='flex:1; background:rgba(255,255,255,0.05); border-radius:4px; padding:4px; font-size:9px; display:flex; flex-direction:column; gap:4px;'><div style='font-weight:bold; color:var(--accent); border-bottom:1px solid var(--border-color); pb-1;'>${cName}</div><div style='background:rgba(255,255,255,0.08); padding:3px 4px; border-radius:3px;'>● Task #${i+1}</div></div>`).join('');
			} else if (type === "shortcut_recorder") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "6px";
				div.style.padding = "0 8px";
				div.style.justifyContent = "space-between";
				const keys = (rawText || "⌘ Shift P").split(/\s+|\+/);
				div.innerHTML = "<div style='display:flex; gap:4px; align-items:center;'>" + keys.map(k=>`<span style='background:rgba(255,255,255,0.12); padding:2px 5px; border-radius:3px; font-family:monospace; font-size:10px; font-weight:bold; color:var(--accent);'>${esc(k)}</span>`).join('') + "</div><span style='font-size:9px; opacity:0.6;'>⌨️ Edit</span>";
			} else if (type === "split_button") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "var(--accent)");
				div.style.borderRadius = "6px";
				div.style.padding = "0";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='flex:1; display:flex; align-items:center; justify-content:center; color:#fff; font-size:11px; font-weight:bold; padding:0 8px;'>" + (text || "Save File") + "</div><div style='width:1px; background:rgba(255,255,255,0.3);'></div><div style='padding:0 6px; color:#fff; font-size:10px; display:flex; align-items:center;'>▼</div>";
			} else if (type === "sparkline_table") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.padding = "6px 8px";
				div.style.flexDirection = "column";
				div.style.justifyContent = "space-around";
				div.style.fontSize = "10px";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; border-bottom:1px solid rgba(255,255,255,0.08); padding:2px 0;'><span>Revenue</span><span style='color:#10b981; font-weight:bold; font-family:monospace;'>📈 $48.2k</span></div><div style='display:flex; justify-content:space-between; padding:2px 0;'><span>Active Users</span><span style='color:var(--accent); font-weight:bold; font-family:monospace;'>📊 1,420</span></div>";
			} else if (type === "metric_comparison") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.padding = "8px";
				div.style.flexDirection = "column";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; font-size:9px; font-weight:bold; opacity:0.8;'><span>" + (text || "Monthly Revenue") + "</span><span style='color:#10b981;'>▲ +14.2%</span></div><div style='font-size:16px; font-weight:extrabold; color:var(--accent);'>$84,250</div><div style='height:3px; background:rgba(255,255,255,0.1); border-radius:2px;'><div style='width:75%; height:100%; background:#10b981; border-radius:2px;'></div></div>";
			} else if (type === "activity_feed") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.padding = "6px 8px";
				div.style.flexDirection = "column";
				div.style.gap = "4px";
				div.style.fontSize = "10px";
				div.innerHTML = "<div style='font-weight:bold; color:var(--accent); border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:2px;'>⚡ Activity Stream</div><div style='display:flex; align-items:center; gap:6px;'><span style='background:var(--accent); color:#fff; border-radius:50%; width:14px; height:14px; display:inline-flex; align-items:center; justify-content:center; font-size:8px;'>A</span><span>Alice deployed v1.4 (2m ago)</span></div>";
			} else if (type === "file_tree_tabs") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "rgba(0,0,0,0.2)");
				div.style.borderRadius = "6px";
				div.style.padding = "2px 4px";
				div.style.gap = "4px";
				div.style.alignItems = "center";
				div.innerHTML = "<div style='background:var(--accent); color:#fff; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold; display:flex; gap:4px; align-items:center;'><span>⚡ index.ts*</span><span>✕</span></div><div style='opacity:0.7; font-size:10px; padding:2px 6px;'>📄 API.md</div>";
			} else if (type === "form_checkbox") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:6px; font-size:11px;'><input type='checkbox' checked style='accent-color:var(--accent);'><span>" + esc(ctrl.placeholder || "Enable Option") + "</span></div></div>";
			} else if (type === "form_radio") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:6px; font-size:11px;'><input type='radio' checked style='accent-color:var(--accent);'><span>" + esc(ctrl.placeholder || "Select Option") + "</span></div></div>";
			} else if (type === "form_search") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:6px; background:" + bg + "; border:1px solid var(--border-color); border-radius:4px; padding:4px 8px; font-size:11px;'><span>🔍</span><span>Search records...</span></div></div>";
			} else if (type === "form_color") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const hexCss = safeCss(ctrl.value, "#38bdf8");
				const hexLabel = esc(ctrl.value || "#38bdf8");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:8px;'><div style='width:24px; height:24px; background:" + hexCss + "; border-radius:4px; border:1px solid var(--border-color);'></div><span style='font-family:monospace; font-size:11px;'>" + hexLabel + "</span></div></div>";
			} else if (type === "form_time") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='display:flex; align-items:center; gap:6px; background:" + bg + "; border:1px solid var(--border-color); border-radius:4px; padding:4px 8px; font-size:11px;'><span>🕒</span><span>09:30 AM</span></div></div>";
			} else if (type === "form_stepper") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				const bg = safeCss(ctrl.background_color, "#1e293b");
				const val = esc(ctrl.value !== undefined ? ctrl.value : 5);
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; width:100%; gap:8px;'><span style='font-size:11px; font-weight:bold; color:" + fg + "'>" + text + "</span><div style='display:flex; justify-content:space-between; align-items:center; width:100px; background:" + bg + "; border:1px solid var(--border-color); border-radius:4px; padding:2px 6px; font-weight:bold;'><span style='width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; background:rgba(56,189,248,0.15); color:var(--accent); border-radius:3px;'>−</span><span>" + val + "</span><span style='width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; background:rgba(56,189,248,0.15); color:var(--accent); border-radius:3px;'>+</span></div></div>";
			} else if (type === "form_code") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; height:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='flex:1; background:#0d1117; color:#7dd3fc; border:1px solid var(--border-color); border-radius:6px; padding:6px; font-family:monospace; font-size:11px; overflow:hidden;'>// Code Editor View...</div></div>";
			} else if (type === "form_drop_zone") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const fg = safeCss(ctrl.font_color, "inherit");
				div.innerHTML = "<div style='display:flex; flex-direction:column; width:100%; height:100%; gap:2px;'><span style='font-size:10px; font-weight:bold; opacity:0.8; color:" + fg + "'>" + text + "</span><div style='flex:1; border:2px dashed var(--accent); border-radius:6px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; font-size:10px; opacity:0.85;'><span>📥</span><span>Drop files here</span></div></div>";
			} else if (type === "tabs") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const tabs = (rawText || "General, Security, Advanced").split(",").map(s => esc(s.trim()));
				div.innerHTML = "<div style='display:flex; align-items:center; gap:2px; border-bottom:2px solid var(--border-color); width:100%; padding-bottom:2px;'>" + tabs.map((tb, i) => `<span style='padding:2px 10px; font-size:11px; ${i===0?'font-weight:bold; color:var(--accent); border-bottom:2px solid var(--accent);':'opacity:0.7;'}'>${tb}</span>`).join('') + "</div>";
			} else if (type === "tool_bar") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "6px";
				div.style.padding = "0 6px";
				const items = (rawText || "📄 New, 📂 Open, 💾 Save, ⚙️ Settings").split(",").map(s => esc(s.trim()));
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:11px; width:100%;'>" + items.map(it => `<span style='background:rgba(255,255,255,0.08); padding:2px 8px; border-radius:4px; font-weight:600;'>${it}</span>`).join('') + "</div>";
			} else if (type === "status_bar") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#090d16");
				div.style.borderTop = "1px solid var(--border-color)";
				div.style.padding = "0 10px";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:10px;'><span style='color:#10b981; font-weight:bold;'>🟢 Ready</span><span>|</span><span>" + (text || "UTF-8 | Line 1, Col 1") + "</span></div><span style='font-size:10px; opacity:0.7;'>100%</span>";
			} else if (type === "split_pane") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#0f172a");
				div.style.borderRadius = "6px";
				div.style.border = "1px solid var(--border-color)";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='flex:1; padding:6px; font-size:10px; background:rgba(255,255,255,0.03);'><div style='font-weight:bold; color:var(--accent);'>Sidebar</div></div><div style='width:3px; background:var(--accent);'></div><div style='flex:2; padding:6px; font-size:10px;'><div style='font-weight:bold; color:var(--accent);'>Main Content</div></div>";
			} else if (type === "pagination") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.justifyContent = "center";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:4px; font-size:11px;'><span style='padding:2px 6px; background:rgba(255,255,255,0.06); border-radius:3px;'>«</span><span style='padding:2px 8px; background:var(--accent); color:#fff; border-radius:3px; font-weight:bold;'>1</span><span style='padding:2px 8px; background:rgba(255,255,255,0.06); border-radius:3px;'>2</span><span style='padding:2px 8px; background:rgba(255,255,255,0.06); border-radius:3px;'>3</span><span style='padding:2px 6px; background:rgba(255,255,255,0.06); border-radius:3px;'>»</span></div>";
			} else if (type === "command_palette") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.border = "1px solid var(--accent)";
				div.style.borderRadius = "6px";
				div.style.padding = "0 10px";
				div.style.justifyContent = "space-between";
				div.innerHTML = "<div style='display:flex; align-items:center; gap:6px; font-size:11px;'><span style='color:var(--accent); font-weight:bold;'>⌘</span><span>" + (text || "Type a command...") + "</span></div><span style='font-size:9px; background:rgba(255,255,255,0.1); padding:1px 4px; border-radius:3px;'>ESC</span>";
			} else if (type === "toggle_button") {
				const isChecked = ctrl.checked;
				div.style.backgroundColor = isChecked ? "var(--accent)" : safeCss(ctrl.background_color, "rgba(255,255,255,0.08)");
				div.style.color = isChecked ? "#ffffff" : "inherit";
				div.style.borderRadius = "6px";
				div.style.justifyContent = "center";
				div.style.fontWeight = "bold";
				div.style.fontSize = "11px";
				div.innerHTML = isChecked ? "🔒 Locked" : (text || "🔓 Unlocked");
			} else if (type === "sidebar" || type === "w3_sidebar") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.style.boxShadow = "0 6px 16px rgba(0,0,0,0.3)";
				const items = Array.isArray(ctrl.items) ? ctrl.items.map(s => esc(s)) : ["🏠 Dashboard", "📁 Projects", "⚙️ Settings", "❓ Help"];
				div.innerHTML = "<div style='padding:6px 10px; background:rgba(255,255,255,0.06); font-weight:bold; color:var(--accent); font-size:11px; border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between;'><span>" + (text || "Navigation") + "</span><span style='opacity:0.6;'>&times;</span></div><div style='display:flex; flex-direction:column; padding:4px 0;'>" + items.map((it, idx) => `<div style='padding:5px 10px; font-size:10px; ${idx===0 ? 'background:rgba(56,189,248,0.15); color:var(--accent); font-weight:bold;' : 'opacity:0.85;'}'>${it}</div>`).join('') + "</div>";
			} else if (type === "modal" || type === "modal_dialog" || type === "w3_modal") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.style.boxShadow = "0 8px 24px rgba(0,0,0,0.4)";
				div.innerHTML = "<div style='padding:6px 10px; background:rgba(56,189,248,0.15); font-weight:bold; color:var(--accent); font-size:11px; border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between;'><span>" + (text || "Modal Dialog") + "</span><span style='opacity:0.7;'>&times;</span></div><div style='padding:8px 10px; font-size:10px; opacity:0.85; flex:1;'>Dialog content with clean modal styling.</div><div style='padding:4px 8px; background:rgba(0,0,0,0.2); border-top:1px solid var(--border-color); display:flex; justify-content:flex-end; gap:4px;'><button style='font-size:9px; padding:2px 6px; background:transparent; border:1px solid var(--border-color); color:inherit; border-radius:3px;'>Cancel</button><button style='font-size:9px; padding:2px 8px; background:var(--accent); color:#fff; border:none; border-radius:3px; font-weight:bold;'>OK</button></div>";
			} else if (type === "dropdown_menu" || type === "w3_dropdown") {
				div.style.backgroundColor = "transparent";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "visible";
				div.innerHTML = "<button style='width:100%; height:100%; background:var(--accent); color:#fff; border:none; border-radius:6px; padding:0 10px; font-size:11px; font-weight:bold; display:flex; align-items:center; justify-content:space-between; box-shadow:0 2px 6px rgba(0,0,0,0.2);'><span>" + (text || "Dropdown Menu") + "</span><span>▼</span></button>";
			} else if (type === "list_group" || type === "w3_list") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				const lItems = [["📄 Specifications", "v1.4", "var(--accent)"], ["🗄️ Database", "Online", "#10b981"], ["⚙️ Settings", "Ready", "#f59e0b"]];
				div.innerHTML = lItems.map(it => `<div style='padding:6px 10px; border-bottom:1px solid rgba(255,255,255,0.06); display:flex; justify-content:space-between; align-items:center; font-size:10px;'><span>${it[0]}</span><span style='background:${it[2]}22; color:${it[2]}; padding:1px 6px; border-radius:3px; font-size:9px; font-weight:bold;'>${it[1]}</span></div>`).join('');
			} else if (type === "content_card" || type === "card" || type === "w3_card") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.style.boxShadow = "0 6px 16px rgba(0,0,0,0.3)";
				div.innerHTML = "<div style='padding:6px 10px; background:rgba(56,189,248,0.15); font-weight:bold; color:var(--accent); font-size:11px; border-bottom:1px solid var(--border-color);'>" + (text || "Content Card") + "</div><div style='height:50px; background:rgba(0,0,0,0.2); display:flex; align-items:center; justify-content:center; font-size:11px; opacity:0.8;'>🖼️ Media Preview</div><div style='padding:8px 10px; font-size:10px; opacity:0.85; flex:1;'>Card description content paragraph.</div><div style='padding:4px 8px; border-top:1px solid var(--border-color); display:flex; justify-content:flex-end;'><button style='padding:2px 8px; font-size:9px; background:var(--accent); color:#fff; border:none; border-radius:3px; font-weight:bold;'>Action</button></div>";
			} else if (type === "callout_panel" || type === "note_panel" || type === "w3_panel") {
				div.style.backgroundColor = "rgba(56,189,248,0.12)";
				div.style.borderLeft = "4px solid var(--accent)";
				div.style.borderRadius = "0 6px 6px 0";
				div.style.padding = "6px 10px";
				div.style.flexDirection = "column";
				div.style.alignItems = "flex-start";
				div.style.justifyContent = "center";
				div.innerHTML = "<div style='font-weight:bold; font-size:11px; color:var(--accent);'>" + (text || "Important Note") + "</div><div style='font-size:10px; opacity:0.85;'>Highlighted callout message with colored accent bar.</div>";
			} else if (type === "tooltip_box" || type === "w3_tooltip") {
				div.style.backgroundColor = "transparent";
				div.style.justifyContent = "center";
				div.style.overflow = "visible";
				div.innerHTML = "<button style='padding:4px 10px; background:rgba(255,255,255,0.08); border:1px solid var(--border-color); border-radius:6px; color:inherit; font-size:11px; font-weight:600;'>Hover Me ℹ️</button>";
			} else if (type === "animated_input" || type === "w3_animated_input") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.justifyContent = "flex-start";
				const bg = safeCss(ctrl.background_color, "#1e293b");
				div.innerHTML = "<div style='width:130px; height:100%; background:" + bg + "; border:1px solid var(--border-color); border-radius:6px; padding:0 8px; display:flex; align-items:center; gap:6px; font-size:11px;'><span style='opacity:0.6;'>🔍</span><span style='opacity:0.6;'>Expandable...</span></div>";
			} else if (type === "hero_display" || type === "display_container" || type === "w3_display") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "rgba(15,23,42,0.8)");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.overflow = "hidden";
				div.style.boxShadow = "0 4px 12px rgba(0,0,0,0.3)";
				div.innerHTML = "<div style='position:absolute; top:4px; left:6px; background:rgba(0,0,0,0.6); color:#fff; font-size:8px; padding:1px 5px; border-radius:3px; font-weight:bold;'>Top Left</div><div style='position:absolute; top:4px; right:6px; background:var(--accent); color:#fff; font-size:8px; padding:1px 5px; border-radius:3px; font-weight:bold;'>Top Right</div><div style='display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%;'><span style='font-weight:bold; font-size:12px; color:var(--accent);'>" + (text || "Hero Display") + "</span><span style='font-size:9px; opacity:0.7;'>Overlays & Position Pins</span></div>";
			} else if (type === "code_snippet" || type === "code_block" || type === "w3_code") {
				div.style.backgroundColor = "#0d1117";
				div.style.borderLeft = "4px solid #10b981";
				div.style.borderRadius = "6px";
				div.style.padding = "6px 8px";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; font-size:9px; color:#a7f3d0; opacity:0.7;'><span>Code Snippet</span><span>📋 Copy</span></div><div style='font-family:monospace; font-size:10px; color:#a7f3d0; margin-top:2px;'>const app = new StudioApp();</div>";
			} else if (type === "count_badge" || type === "circular_badge" || type === "w3_badge") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.justifyContent = "center";
				const bCol = safeCss(ctrl.background_color, "#ef4444");
				div.innerHTML = "<div style='width:28px; height:28px; border-radius:50%; background:" + bCol + "; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:11px; box-shadow:0 2px 6px rgba(0,0,0,0.3);'>" + (text || "8") + "</div>";
			} else if (type === "button_group" || type === "button_bar" || type === "w3_button_group") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				div.style.justifyContent = "center";
				div.innerHTML = "<div style='display:flex; width:100%; height:100%; border-radius:6px; overflow:hidden; border:1px solid var(--border-color);'><button style='flex:1; background:var(--accent); color:#fff; border:none; border-right:1px solid rgba(255,255,255,0.2); font-size:10px; font-weight:bold;'>Left</button><button style='flex:1; background:rgba(255,255,255,0.06); color:inherit; border:none; border-right:1px solid rgba(255,255,255,0.2); font-size:10px; font-weight:bold;'>Middle</button><button style='flex:1; background:rgba(255,255,255,0.06); color:inherit; border:none; font-size:10px; font-weight:bold;'>Right</button></div>";
			} else if (type === "slideshow" || type === "carousel" || type === "w3_slideshow") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='flex:1; display:flex; align-items:center; justify-content:space-between; padding:0 8px;'><span style='font-size:12px; cursor:pointer;'>❮</span><div style='text-align:center;'><span style='font-weight:bold; font-size:11px; color:var(--accent);'>" + (text || "Slide 1") + "</span><div style='font-size:9px; opacity:0.7;'>Carousel View</div></div><span style='font-size:12px; cursor:pointer;'>❯</span></div><div style='padding:2px 8px; background:rgba(0,0,0,0.2); display:flex; justify-content:space-between; font-size:9px; opacity:0.8;'><span>1 / 3</span><span>● ○ ○</span></div>";
			} else if (type === "chat_thread") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				const rawMsgs = (rawText || "Assistant: Ready to inspect your pipeline! | User: Summarize P99 latency").split("|").map(s => s.trim()).filter(Boolean);
				const bubbles = rawMsgs.slice(0, 4).map((m, idx) => {
					const isUser = /^user\s*:/i.test(m) || (!/^assistant\s*:/i.test(m) && idx % 2 === 1);
					const cleanMsg = m.replace(/^(assistant|user|system)\s*:\s*/i, "");
					const roleLbl = isUser ? "You" : "AI Assistant";
					return "<div style='display:flex; flex-direction:column; align-items:" + (isUser ? "flex-end" : "flex-start") + "; gap:2px;'>" +
						"<span style='font-size:8px; opacity:0.6; font-weight:700;'>" + roleLbl + "</span>" +
						"<div style='max-width:86%; padding:5px 9px; border-radius:" + (isUser ? "10px 10px 2px 10px" : "10px 10px 10px 2px") + "; background:" + (isUser ? "var(--accent)" : "rgba(255,255,255,0.07)") + "; color:" + (isUser ? "#ffffff" : "inherit") + "; border:1px solid " + (isUser ? "transparent" : "rgba(255,255,255,0.1)") + "; font-size:10px; line-height:1.35;'>" + escHtml(cleanMsg) + "</div>" +
						"</div>";
				}).join("");
				div.innerHTML = "<div style='padding:5px 10px; background:rgba(0,0,0,0.22); border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center; font-size:10px;'><span style='font-weight:700; color:var(--accent);'>💬 Chat Thread</span><span style='font-size:9px; color:#10b981; font-weight:700;'>● Streaming</span></div>" +
					"<div style='flex:1; padding:8px 10px; display:flex; flex-direction:column; gap:6px; overflow:hidden;'>" + bubbles + "</div>";
			} else if (type === "prompt_composer") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.justifyContent = "space-between";
				div.style.padding = "6px 8px";
				div.style.overflow = "hidden";
				const chips = (rawText || "/explain,/sql,/fix").split(",").map(s => s.trim()).filter(Boolean).slice(0, 4);
				const chipHtml = chips.map(ch => "<span style='background:rgba(56,189,248,0.16); color:var(--accent); border:1px solid rgba(56,189,248,0.3); padding:1px 6px; border-radius:999px; font-family:monospace; font-size:9px; font-weight:700;'>" + escHtml(ch) + "</span>").join("");
				const phText = escHtml(ctrl.placeholder || "Ask assistant or type / for commands...");
				div.innerHTML = "<div style='display:flex; align-items:center; justify-content:space-between; gap:4px; flex-wrap:wrap;'><div style='display:flex; gap:4px; align-items:center;'>" + chipHtml + "</div><span style='font-size:9px; opacity:0.65;'>📎 Context</span></div>" +
					"<div style='flex:1; padding:5px 2px; font-size:10px; opacity:0.75; display:flex; align-items:center;'>" + phText + "</div>" +
					"<div style='display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(255,255,255,0.08); padding-top:4px;'><span style='font-size:9px; opacity:0.55; font-family:monospace;'>⌘ + Enter</span><span style='background:var(--accent); color:#ffffff; padding:2px 9px; border-radius:5px; font-size:9px; font-weight:700;'>✨ Send ↵</span></div>";
			} else if (type === "log_viewer") {
				div.style.backgroundColor = ctrl.background_color && ctrl.background_color !== "transparent" ? safeCss(ctrl.background_color, "#0d1117") : "#0d1117";
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				const logLines = (rawText || "[INFO] Worker pool ready | [WARN] Retry backoff 120ms | [ERROR] Upstream timeout").split("|").map(s => s.trim()).filter(Boolean);
				const rowsHtml = logLines.slice(0, 5).map((ln, idx) => {
					const isErr = /\[ERROR\]|\bERR\b/i.test(ln);
					const isWarn = !isErr && /\[WARN\]|\bWARN\b/i.test(ln);
					const col = isErr ? "#f87171" : (isWarn ? "#fbbf24" : "#38bdf8");
					const ts = "12:04:0" + (idx + 1) + ".14" + idx;
					return "<div style='display:flex; gap:6px; font-family:monospace; font-size:9.5px; padding:2px 8px; border-bottom:1px solid rgba(255,255,255,0.04); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;'>" +
						"<span style='opacity:0.45; color:#94a3b8;'>" + ts + "</span>" +
						"<span style='color:" + col + "; font-weight:600;'>" + escHtml(ln) + "</span></div>";
				}).join("");
				div.innerHTML = "<div style='padding:4px 8px; background:rgba(255,255,255,0.05); border-bottom:1px solid rgba(255,255,255,0.1); display:flex; justify-content:space-between; align-items:center; font-size:9px;'>" +
					"<span style='font-weight:700; color:#e2e8f0;'>📜 Log Stream</span>" +
					"<div style='display:flex; gap:3px;'><span style='background:rgba(56,189,248,0.2); color:#38bdf8; padding:1px 5px; border-radius:3px; font-weight:700;'>INFO</span><span style='background:rgba(251,191,36,0.2); color:#fbbf24; padding:1px 5px; border-radius:3px; font-weight:700;'>WARN</span><span style='background:rgba(248,113,113,0.2); color:#f87171; padding:1px 5px; border-radius:3px; font-weight:700;'>ERR</span></div></div>" +
					"<div style='flex:1; padding:4px 0; overflow:hidden;'>" + rowsHtml + "</div>";
			} else if (type === "query_builder") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.justifyContent = "space-between";
				div.style.padding = "6px 8px";
				div.style.overflow = "hidden";
				const expr = rawText || "status = active AND latency_ms < 250";
				const clauses = expr.split(/\b(?:AND|OR)\b/i).map(s => s.trim()).filter(Boolean).slice(0, 3);
				const joiner = /\bOR\b/i.test(expr) ? "OR" : "AND";
				const rulesHtml = clauses.map((cl) => "<div style='display:flex; align-items:center; gap:4px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:5px; padding:3px 6px; font-size:9.5px; font-family:monospace;'><span style='color:var(--accent); font-weight:700;'>●</span><span style='flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;'>" + escHtml(cl) + "</span><span style='opacity:0.45;'>✕</span></div>").join("");
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; font-size:9px;'><div style='display:flex; gap:3px; align-items:center;'><span style='background:var(--accent); color:#fff; padding:1px 6px; border-radius:4px; font-weight:700;'>" + joiner + "</span><span style='background:rgba(255,255,255,0.08); padding:1px 6px; border-radius:4px; opacity:0.7;'>" + (joiner === "AND" ? "OR" : "AND") + "</span></div><span style='color:var(--accent); font-weight:700;'>+ Rule</span></div>" +
					"<div style='display:flex; flex-direction:column; gap:4px; margin:4px 0; overflow:hidden;'>" + rulesHtml + "</div>" +
					"<div style='background:#0d1117; color:#a7f3d0; border:1px solid rgba(255,255,255,0.1); border-radius:4px; padding:3px 6px; font-family:monospace; font-size:9px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;'>SQL: WHERE " + escHtml(expr) + "</div>";
			} else if (type === "node_graph") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#0f172a");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.position = "relative";
				div.style.overflow = "hidden";
				const nodes = (rawText || "Ingest Stream -> Schema Guard -> SQLite WAL Sink").split("->").map(s => s.trim()).filter(Boolean);
				const n0 = escHtml(nodes[0] || "Source");
				const n1 = escHtml(nodes[1] || "Transform");
				const n2 = escHtml(nodes[2] || "Sink");
				div.innerHTML = "<div style='width:100%; height:100%; position:relative; background-image:radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px); background-size:14px 14px;'>" +
					"<div style='position:absolute; top:5px; left:8px; font-size:9px; font-weight:700; color:var(--accent); opacity:0.9;'>🕸️ DAG Pipeline</div>" +
					"<svg viewBox='0 0 300 140' preserveAspectRatio='none' style='position:absolute; inset:0; width:100%; height:100%; pointer-events:none;'>" +
					"<path d='M 92 46 C 120 46, 108 74, 132 74' fill='none' stroke='#38bdf8' stroke-width='2'/>" +
					"<polygon points='134,74 127,70 127,78' fill='#38bdf8'/>" +
					"<path d='M 206 74 C 226 74, 214 104, 234 104' fill='none' stroke='#10b981' stroke-width='2'/>" +
					"<polygon points='236,104 229,100 229,108' fill='#10b981'/>" +
					"</svg>" +
					"<div style='position:absolute; left:4%; top:24%; width:27%; background:#1e293b; border:1px solid #38bdf8; border-radius:6px; padding:4px 6px; font-size:9px; font-weight:700; box-shadow:0 4px 10px rgba(0,0,0,0.35); display:flex; align-items:center; justify-content:space-between;'><span style='overflow:hidden; text-overflow:ellipsis; white-space:nowrap;'>" + n0 + "</span><span style='width:6px; height:6px; border-radius:50%; background:#38bdf8; flex-shrink:0;'></span></div>" +
					"<div style='position:absolute; left:38%; top:43%; width:28%; background:#1e293b; border:1px solid #a855f7; border-radius:6px; padding:4px 6px; font-size:9px; font-weight:700; box-shadow:0 4px 10px rgba(0,0,0,0.35); display:flex; align-items:center; justify-content:space-between;'><span style='width:6px; height:6px; border-radius:50%; background:#38bdf8; flex-shrink:0;'></span><span style='overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 3px;'>" + n1 + "</span><span style='width:6px; height:6px; border-radius:50%; background:#10b981; flex-shrink:0;'></span></div>" +
					"<div style='position:absolute; right:4%; top:63%; width:26%; background:#1e293b; border:1px solid #10b981; border-radius:6px; padding:4px 6px; font-size:9px; font-weight:700; box-shadow:0 4px 10px rgba(0,0,0,0.35); display:flex; align-items:center; gap:4px;'><span style='width:6px; height:6px; border-radius:50%; background:#10b981; flex-shrink:0;'></span><span style='overflow:hidden; text-overflow:ellipsis; white-space:nowrap;'>" + n2 + "</span></div>" +
					"</div>";
			} else if (type === "cron_builder") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.justifyContent = "space-between";
				div.style.padding = "7px 9px";
				div.style.overflow = "hidden";
				const parts = (rawText || "*/15 * * * *").trim().split(/\s+/);
				const labels = ["MIN", "HOUR", "DOM", "MON", "DOW"];
				const boxes = labels.map((lb, idx) => {
					const v = escHtml(parts[idx] || "*");
					return "<div style='flex:1; background:rgba(0,0,0,0.28); border:1px solid rgba(56,189,248,0.3); border-radius:5px; padding:4px 2px; text-align:center;'><div style='font-family:monospace; font-size:11px; font-weight:800; color:var(--accent);'>" + v + "</div><div style='font-size:8px; opacity:0.6; font-weight:700;'>" + lb + "</div></div>";
				}).join("");
				const humanDesc = parts[0] && parts[0].indexOf("*/") === 0 ? ("Every " + escHtml(parts[0].slice(2)) + " min") : "Scheduled Cron";
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; font-size:10px;'><span style='font-weight:700;'>⏱️ Cron Schedule</span><span style='background:rgba(16,185,129,0.18); color:#10b981; padding:1px 7px; border-radius:999px; font-size:9px; font-weight:700;'>" + humanDesc + "</span></div>" +
					"<div style='display:flex; gap:5px; margin:5px 0;'>" + boxes + "</div>" +
					"<div style='font-size:9px; font-family:monospace; opacity:0.75; display:flex; justify-content:space-between;'><span>Next: 2026-07-22 12:15 UTC</span><span>UTC ✓</span></div>";
			} else if (type === "hex_viewer") {
				div.style.backgroundColor = ctrl.background_color && ctrl.background_color !== "transparent" ? safeCss(ctrl.background_color, "#0d1117") : "#0d1117";
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				const cleanHex = (rawText || "CAFEBABE0000003442554E5F52414400").replace(/[^0-9a-fA-F]/g, "").toUpperCase() || "CAFEBABE00000034";
				const bytes = [];
				for (let bi = 0; bi < Math.min(cleanHex.length, 32); bi += 2) {
					bytes.push(cleanHex.slice(bi, bi + 2).padEnd(2, "0"));
				}
				while (bytes.length < 16) bytes.push("00");
				const fmtRow = (arr, off) => {
					const hexStr = arr.map((b, i) => "<span style='" + (off === 0 && i < 4 ? "color:#38bdf8; font-weight:700;" : "color:#e2e8f0;") + "'>" + escHtml(b) + "</span>").join(" ");
					const ascStr = arr.map(b => {
						const code = parseInt(b, 16);
						return (code >= 32 && code <= 126) ? escHtml(String.fromCharCode(code)) : ".";
					}).join("");
					return "<div style='display:flex; justify-content:space-between; gap:8px; padding:2px 8px; font-family:monospace; font-size:9.5px; border-bottom:1px solid rgba(255,255,255,0.04);'>" +
						"<span style='color:#64748b;'>" + String(off).padStart(8, "0") + "</span>" +
						"<span style='flex:1; white-space:nowrap; overflow:hidden;'>" + hexStr + "</span>" +
						"<span style='color:#10b981; letter-spacing:1px;'>" + ascStr + "</span></div>";
				};
				div.innerHTML = "<div style='padding:4px 8px; background:rgba(255,255,255,0.05); border-bottom:1px solid rgba(255,255,255,0.1); display:flex; justify-content:space-between; font-family:monospace; font-size:9px; color:#94a3b8;'><span>🧬 OFFSET</span><span>00 01 02 03 04 05 06 07</span><span>ASCII</span></div>" +
					"<div style='flex:1; padding:3px 0; overflow:hidden;'>" + fmtRow(bytes.slice(0, 8), 0) + fmtRow(bytes.slice(8, 16), 8) + "</div>";
			} else if (type === "health_pill") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const segs = (rawText || "API Healthy · 14ms").split(/·|\|/);
				const mainLbl = escHtml((segs[0] || "Healthy").trim());
				const latLbl = escHtml((segs[1] || "14ms").trim());
				div.innerHTML = "<div style='display:inline-flex; align-items:center; justify-content:space-between; gap:8px; width:100%; height:100%; padding:0 10px; border-radius:999px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.38); font-size:10.5px;'>" +
					"<div style='display:flex; align-items:center; gap:6px; overflow:hidden;'><span style='width:8px; height:8px; border-radius:50%; background:#10b981; box-shadow:0 0 8px #10b981; flex-shrink:0;'></span><span style='font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;'>" + mainLbl + "</span></div>" +
					"<span style='font-family:monospace; font-size:9.5px; font-weight:700; color:#10b981; background:rgba(16,185,129,0.18); padding:1px 6px; border-radius:999px; flex-shrink:0;'>" + latLbl + "</span></div>";
			} else if (type === "spreadsheet_grid") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.overflow = "hidden";
				const rawLines = (rawText || "Service,RPS,Errors,Budget | Auth API,1420,2,=B1*0.05 | Billing,890,0,=B2*0.05").split("|").map(s => s.trim()).filter(Boolean);
				const parsedRows = rawLines.map(r => r.split(",").map(c => c.trim()));
				const colCount = Math.max(4, (parsedRows[0] || []).length);
				const colLetters = Array.from({ length: Math.min(colCount, 6) }, (_, i) => String.fromCharCode(65 + i));
				let activeFormula = "=B1*0.05";
				parsedRows.forEach(r => r.forEach(cell => { if (cell.startsWith("=")) activeFormula = cell; }));
				const hdrCells = "<th style='width:22px; background:rgba(0,0,0,0.3); border-right:1px solid rgba(255,255,255,0.1);'>#</th>" + colLetters.map(L => "<th style='padding:3px 6px; background:rgba(255,255,255,0.06); border-right:1px solid rgba(255,255,255,0.08); text-align:center; font-weight:700; color:var(--accent);'>" + L + "</th>").join("");
				const bodyRows = parsedRows.slice(0, 4).map((r, rIdx) => {
					const tds = colLetters.map((_, cIdx) => {
						const cellVal = r[cIdx] !== undefined ? r[cIdx] : "";
						const isFormula = cellVal.startsWith("=");
						return "<td style='padding:3px 6px; border-right:1px solid rgba(255,255,255,0.06); border-top:1px solid rgba(255,255,255,0.06); font-family:" + (isFormula ? "monospace" : "inherit") + "; color:" + (isFormula ? "#10b981" : "inherit") + "; font-weight:" + (rIdx === 0 || isFormula ? "700" : "400") + "; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;'>" + escHtml(cellVal) + "</td>";
					}).join("");
					return "<tr><td style='text-align:center; background:rgba(0,0,0,0.22); opacity:0.65; font-size:8.5px; border-top:1px solid rgba(255,255,255,0.06); border-right:1px solid rgba(255,255,255,0.1);'>" + (rIdx + 1) + "</td>" + tds + "</tr>";
				}).join("");
				div.innerHTML = "<div style='padding:3px 8px; background:rgba(0,0,0,0.25); border-bottom:1px solid var(--border-color); display:flex; align-items:center; gap:6px; font-size:9.5px;'><span style='background:rgba(56,189,248,0.2); color:var(--accent); padding:0 5px; border-radius:3px; font-family:monospace; font-weight:800;'>fx</span><span style='font-family:monospace; color:#10b981;'>" + escHtml(activeFormula) + "</span></div>" +
					"<table style='width:100%; border-collapse:collapse; font-size:9.5px; table-layout:fixed;'><thead><tr>" + hdrCells + "</tr></thead><tbody>" + bodyRows + "</tbody></table>";
			} else if (type === "multi_series_chart") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.justifyContent = "space-between";
				div.style.padding = "7px 9px";
				div.style.overflow = "hidden";
				const seriesParts = (rawText || "P50 Latency: 18,21,19,24,20 | P99 Latency: 42,58,49,64,51").split("|").map(s => s.trim()).filter(Boolean);
				const s1Name = escHtml(((seriesParts[0] || "Series A").split(":")[0] || "P50").trim());
				const s2Name = escHtml(((seriesParts[1] || "Series B").split(":")[0] || "P99").trim());
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; font-size:9.5px;'>" +
					"<div style='display:flex; gap:8px; align-items:center;'><span style='font-weight:700; color:#38bdf8;'>● " + s1Name + "</span><span style='font-weight:700; color:#f59e0b;'>● " + s2Name + "</span></div>" +
					"<span style='background:rgba(248,113,113,0.16); color:#f87171; border:1px dashed rgba(248,113,113,0.5); padding:0 5px; border-radius:4px; font-size:8.5px; font-weight:700;'>SLA 50ms</span></div>" +
					"<svg viewBox='0 0 240 90' preserveAspectRatio='none' style='width:100%; flex:1; margin-top:4px;'>" +
					"<line x1='0' y1='26' x2='240' y2='26' stroke='#f87171' stroke-width='1' stroke-dasharray='4 3'/>" +
					"<polygon points='0,90 0,68 60,62 120,66 180,56 240,63 240,90' fill='rgba(56,189,248,0.16)'/>" +
					"<polyline points='0,68 60,62 120,66 180,56 240,63' fill='none' stroke='#38bdf8' stroke-width='2.2'/>" +
					"<polygon points='0,90 0,42 60,20 120,34 180,14 240,30 240,90' fill='rgba(245,158,11,0.12)'/>" +
					"<polyline points='0,42 60,20 120,34 180,14 240,30' fill='none' stroke='#f59e0b' stroke-width='2.2'/>" +
					"</svg>";
			} else if (type === "gantt_timeline") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.padding = "7px 9px";
				div.style.gap = "5px";
				div.style.overflow = "hidden";
				const tasks = (rawText || "Schema Freeze (100%) -> API Canary (65%) -> GA Cutover (20%)").split("->").map(s => s.trim()).filter(Boolean).slice(0, 4);
				const barColors = ["#10b981", "#38bdf8", "#a855f7", "#f59e0b"];
				const rows = tasks.map((t, idx) => {
					const pctMatch = t.match(/(\d+)\s*%/);
					const pct = pctMatch ? Math.min(100, Math.max(5, parseInt(pctMatch[1], 10))) : Math.max(20, 100 - idx * 35);
					const offsetLeft = Math.min(55, idx * 24);
					const barWidth = Math.max(28, 82 - offsetLeft);
					const col = barColors[idx % barColors.length];
					return "<div style='display:flex; align-items:center; gap:6px; font-size:9.5px;'>" +
						"<span style='width:34%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:600;'>" + (idx > 0 ? "↳ " : "") + escHtml(t) + "</span>" +
						"<div style='flex:1; height:14px; background:rgba(255,255,255,0.06); border-radius:4px; position:relative; overflow:hidden;'>" +
						"<div style='position:absolute; left:" + offsetLeft + "%; width:" + barWidth + "%; height:100%; background:rgba(255,255,255,0.1); border-radius:4px; overflow:hidden;'><div style='width:" + pct + "%; height:100%; background:" + col + "; border-radius:4px;'></div></div>" +
						"</div></div>";
				}).join("");
				div.innerHTML = "<div style='display:flex; justify-content:space-between; font-size:9.5px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:3px;'><span style='font-weight:700; color:var(--accent);'>📅 Gantt Milestones</span><span style='opacity:0.6; font-family:monospace;'>W1 · W2 · W3 · W4</span></div>" +
					"<div style='display:flex; flex-direction:column; gap:5px; justify-content:center; flex:1;'>" + rows + "</div>";
			} else if (type === "qr_code") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "center";
				div.style.justifyContent = "center";
				div.style.padding = "6px";
				div.style.gap = "5px";
				div.style.overflow = "hidden";
				const seedStr = rawText || "https://rad.example.com/pair";
				let seed = 2166136261;
				for (let si = 0; si < seedStr.length; si++) {
					seed ^= seedStr.charCodeAt(si);
					seed = Math.imul(seed, 16777619) >>> 0;
				}
				let cellsSvg = "";
				const isFinder = (r, c, fr, fc) => {
					const dr = r - fr, dc = c - fc;
					if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return -1;
					if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return 1;
					if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return 1;
					return 0;
				};
				for (let qr = 0; qr < 21; qr++) {
					for (let qc = 0; qc < 21; qc++) {
						const f1 = isFinder(qr, qc, 0, 0);
						const f2 = isFinder(qr, qc, 0, 14);
						const f3 = isFinder(qr, qc, 14, 0);
						let on = false;
						if (f1 !== -1) on = f1 === 1;
						else if (f2 !== -1) on = f2 === 1;
						else if (f3 !== -1) on = f3 === 1;
						else if ((qr === 7 && (qc < 8 || qc > 12)) || (qc === 7 && (qr < 8 || qr > 12))) on = false;
						else if (qr === 6 || qc === 6) on = ((qr + qc) % 2 === 0);
						else on = (((seed >> ((qr * 7 + qc * 13) % 24)) ^ (qr * 31 + qc * 17)) & 1) === 1;
						if (on) cellsSvg += "<rect x='" + (qc + 1) + "' y='" + (qr + 1) + "' width='1' height='1' fill='#0f172a'/>";
					}
				}
				div.innerHTML = "<svg viewBox='0 0 23 23' style='width:min(100%, 132px); height:min(calc(100% - 20px), 132px); background:#ffffff; border-radius:6px; padding:3px; flex-shrink:1;'>" + cellsSvg + "</svg>" +
					"<div style='font-size:8.5px; font-family:monospace; opacity:0.85; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;'>" + escHtml(seedStr) + "</div>";
			} else if (type === "unit_input") {
				div.style.backgroundColor = "transparent";
				div.style.border = "none";
				const bg = safeCss(ctrl.background_color, "#1e293b");
				const uMatch = (rawText || "512 MB").trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(.*)$/);
				const numPart = escHtml(uMatch ? uMatch[1] : (rawText || "512"));
				const unitPart = escHtml((uMatch && uMatch[2] ? uMatch[2].trim() : "MB") || "MB");
				div.innerHTML = "<div style='display:flex; align-items:stretch; width:100%; height:100%; background:" + bg + "; border:1px solid var(--border-color); border-radius:6px; overflow:hidden;'>" +
					"<div style='flex:1; display:flex; align-items:center; gap:6px; padding:0 8px; font-size:11px;'><span style='opacity:0.65;'>📏</span><span style='font-family:monospace; font-weight:700;'>" + numPart + "</span></div>" +
					"<div style='display:flex; align-items:center; gap:3px; padding:0 9px; background:rgba(56,189,248,0.16); border-left:1px solid var(--border-color); color:var(--accent); font-size:10px; font-weight:800;'><span>" + unitPart + "</span><span style='font-size:8px;'>▾</span></div></div>";
			} else if (type === "image_cropper") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#0f172a");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.position = "relative";
				div.style.overflow = "hidden";
				div.innerHTML = "<div style='width:100%; height:100%; position:relative; background:linear-gradient(135deg, #1e293b 0%, #0f172a 100%); display:flex; align-items:center; justify-content:center;'>" +
					"<div style='position:absolute; top:5px; left:8px; font-size:9px; font-weight:700; color:var(--accent);'>✂️ " + escHtml(rawText || "16:9 Crop + Redact") + "</div>" +
					"<div style='width:74%; height:64%; margin-top:10px; border:1.5px dashed #38bdf8; box-shadow:0 0 0 999px rgba(0,0,0,0.38); position:relative; background-image:linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px); background-size:33.33% 33.33%;'>" +
					"<span style='position:absolute; top:-3px; left:-3px; width:8px; height:8px; border-top:2px solid #fff; border-left:2px solid #fff;'></span>" +
					"<span style='position:absolute; top:-3px; right:-3px; width:8px; height:8px; border-top:2px solid #fff; border-right:2px solid #fff;'></span>" +
					"<span style='position:absolute; bottom:-3px; left:-3px; width:8px; height:8px; border-bottom:2px solid #fff; border-left:2px solid #fff;'></span>" +
					"<span style='position:absolute; bottom:-3px; right:-3px; width:8px; height:8px; border-bottom:2px solid #fff; border-right:2px solid #fff;'></span>" +
					"<div style='position:absolute; right:10%; bottom:16%; background:#090d16; border:1px solid #f87171; color:#f87171; font-size:8px; font-weight:700; padding:1px 5px; border-radius:3px;'>██ REDACT</div>" +
					"</div></div>";
			} else if (type === "mic_recorder") {
				div.style.backgroundColor = safeCss(ctrl.background_color, "#1e293b");
				div.style.borderRadius = "8px";
				div.style.border = "1px solid var(--border-color)";
				div.style.flexDirection = "column";
				div.style.alignItems = "stretch";
				div.style.justifyContent = "space-between";
				div.style.padding = "7px 10px";
				div.style.overflow = "hidden";
				const heights = [28, 55, 82, 44, 92, 68, 36, 76, 88, 50, 62, 32, 74, 46];
				const barsHtml = heights.map((h, i) => "<span style='flex:1; height:" + h + "%; background:" + (h > 80 ? "#f59e0b" : (i % 2 === 0 ? "#38bdf8" : "#10b981")) + "; border-radius:2px;'></span>").join("");
				div.innerHTML = "<div style='display:flex; justify-content:space-between; align-items:center; font-size:10px;'>" +
					"<div style='display:flex; align-items:center; gap:6px;'><span style='width:9px; height:9px; border-radius:50%; background:#ef4444; box-shadow:0 0 8px #ef4444;'></span><span style='font-weight:700; font-family:monospace;'>" + escHtml(rawText || "00:14 · Ready to record") + "</span></div>" +
					"<span style='font-size:9px; background:rgba(239,68,68,0.18); color:#f87171; padding:1px 6px; border-radius:4px; font-weight:700;'>🎙️ PCM</span></div>" +
					"<div style='flex:1; display:flex; align-items:flex-end; gap:3px; padding:6px 2px; min-height:24px;'>" + barsHtml + "</div>";
			} else {
				if (ctrl.background_color) div.style.backgroundColor = safeCss(ctrl.background_color, "");
				const fg = safeCss(ctrl.font_color, "#ffffff");
				div.innerHTML = "<span class='control-caption' style='color:" + fg + "'>" + text + "</span>";
			}
		}

		function deselectControl(e) {
			if (wasMarqueeSelecting) {
				wasMarqueeSelecting = false;
				return;
			}
			if (e.shiftKey || e.metaKey || e.ctrlKey) return;
			if (e.target.id === "formCanvas" || e.target.id === "windowFrame" || e.target.id === "canvasViewport") {
				selectedIndices = [];
				renderCanvasSelectionOnly();
				renderTree();
				populateInspector();
			}
		}

		function setupMarqueeSelection() {
			const viewport = document.getElementById("canvasViewport");
			const canvas = document.getElementById("formCanvas");
			const marquee = document.getElementById("marqueeBox");
			let startX = 0, startY = 0, isSelecting = false, marqueeMoved = false;
			let initialSelectedAtMarqueeStart = [];

			viewport.addEventListener("mousedown", (e) => {
				if (isSpacePressed || isCanvasPanning) return;
				if (e.target.classList.contains("designer-control") || e.target.closest(".designer-control") || e.target.closest(".inspector-sidebar") || e.target.closest(".palette-sidebar") || e.target.closest(".app-header") || e.target.closest(".canvas-toolbar")) return;
				if (e.button !== 0) return;
				isSelecting = true;
				marqueeMoved = false;
				const isToggle = e.shiftKey || e.metaKey || e.ctrlKey;
				initialSelectedAtMarqueeStart = isToggle ? [...selectedIndices] : [];

				const rect = canvas.getBoundingClientRect();
				const scrollL = canvas.scrollLeft || 0;
				const scrollT = canvas.scrollTop || 0;
				startX = (e.clientX - rect.left + scrollL) / canvasScale;
				startY = (e.clientY - rect.top + scrollT) / canvasScale;

				marquee.style.left = startX + "px";
				marquee.style.top = startY + "px";
				marquee.style.width = "0px";
				marquee.style.height = "0px";
				marquee.style.display = "block";

				const onMouseMove = (me) => {
					if (!isSelecting) return;
					const scrollL = canvas.scrollLeft || 0;
					const scrollT = canvas.scrollTop || 0;
					const curX = (me.clientX - rect.left + scrollL) / canvasScale;
					const curY = (me.clientY - rect.top + scrollT) / canvasScale;
					if (Math.abs(curX - startX) > 3 || Math.abs(curY - startY) > 3) {
						marqueeMoved = true;
						wasMarqueeSelecting = true;
					}

					const left = Math.min(startX, curX);
					const top = Math.min(startY, curY);
					const width = Math.abs(curX - startX);
					const height = Math.abs(curY - startY);

					marquee.style.left = left + "px";
					marquee.style.top = top + "px";
					marquee.style.width = width + "px";
					marquee.style.height = height + "px";

					let newSelected = [];
					formSpec.controls.forEach((c, idx) => {
						// panels included
						if (c.x < left + width && c.x + c.width > left &&
							c.y < top + height && c.y + c.height > top) {
							newSelected.push(idx);
						}
					});
					selectedIndices = Array.from(new Set([...initialSelectedAtMarqueeStart, ...newSelected]));
					renderCanvasSelectionOnly();
				};

				const onMouseUp = () => {
					isSelecting = false;
					marquee.style.display = "none";
					window.removeEventListener("mousemove", onMouseMove);
					window.removeEventListener("mouseup", onMouseUp);
					renderTree();
					populateInspector();
				};

				window.addEventListener("mousemove", onMouseMove);
				window.addEventListener("mouseup", onMouseUp);
			});
		}

		function syncControlResizeHandles(div, ctrl, idx, canvas) {
			const shouldHaveHandles = Boolean(ctrl && !ctrl.locked && selectedIndices.includes(idx));
			const existing = div.querySelectorAll ? div.querySelectorAll(".resize-handle") : [];
			if (!shouldHaveHandles) {
				existing.forEach((h) => h.remove());
				return;
			}
			if (existing.length > 0) return;

			["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(handlePos => {
				const handle = document.createElement("div");
				handle.className = "resize-handle handle-" + handlePos;
				handle.setAttribute("draggable", "false");
				handle.title = "Drag to resize | Double-click edge: Size to Widest/Tallest (MS Access style)";

				handle.ondblclick = (dbe) => {
					dbe.preventDefault();
					dbe.stopPropagation();
					if (selectedIndices.length > 1) {
						if (handlePos === "e" || handlePos === "w") {
							equalizeSize("width", "widest");
							document.getElementById("statusMsg").textContent = "⚡ MS Access Double-Click: Resized " + selectedIndices.length + " controls to Widest.";
						} else if (handlePos === "n" || handlePos === "s") {
							equalizeSize("height", "tallest");
							document.getElementById("statusMsg").textContent = "⚡ MS Access Double-Click: Resized " + selectedIndices.length + " controls to Tallest.";
						} else {
							equalizeSize("width", "widest");
							equalizeSize("height", "tallest");
							document.getElementById("statusMsg").textContent = "⚡ MS Access Double-Click: Resized " + selectedIndices.length + " controls to Widest & Tallest.";
						}
					} else {
						fitControlToContent();
					}
				};

				handle.onmousedown = (he) => {
					if (he.button !== 0) return;
					he.preventDefault();
					he.stopPropagation();

					saveHistoryState();
					let rStartX = he.clientX;
					let rStartY = he.clientY;

					const targetIndices = selectedIndices.includes(idx) ? selectedIndices : [idx];
					const initialGeometries = targetIndices.map(i => {
						const domEl = canvas.querySelector('.designer-control[data-ctrl-index="' + i + '"]');
						return {
							idx: i,
							ctrl: formSpec.controls[i],
							domEl: domEl,
							badgeEl: domEl ? domEl.querySelector(".dim-badge") : null,
							x: formSpec.controls[i].x,
							y: formSpec.controls[i].y,
							w: formSpec.controls[i].width,
							h: formSpec.controls[i].height
						};
					});

					const onResizeMove = (rme) => {
						rme.preventDefault();
						let rdx = (rme.clientX - rStartX) / canvasScale;
						let rdy = (rme.clientY - rStartY) / canvasScale;

						initialGeometries.forEach(geo => {
							let tCtrl = geo.ctrl;
							if (!tCtrl || tCtrl.locked) return;

							if (handlePos.includes("e")) {
								tCtrl.width = Math.max(20, Math.round(geo.w + rdx));
							}
							if (handlePos.includes("w")) {
								let nw = Math.max(20, Math.round(geo.w - rdx));
								tCtrl.x = Math.round(geo.x + (geo.w - nw));
								tCtrl.width = nw;
							}
							if (handlePos.includes("s")) {
								tCtrl.height = Math.max(4, Math.round(geo.h + rdy));
							}
							if (handlePos.includes("n")) {
								let nh = Math.max(4, Math.round(geo.h - rdy));
								tCtrl.y = Math.round(geo.y + (geo.h - nh));
								tCtrl.height = nh;
							}

							if (geo.domEl) {
								syncControlDom(tCtrl, geo.domEl, geo.badgeEl);
							}
						});

						if (selectedIndices.length === 1) {
							const propXEl = document.getElementById("propX");
							if (propXEl) propXEl.value = ctrl.x;
							const propYEl = document.getElementById("propY");
							if (propYEl) propYEl.value = ctrl.y;
							const propWEl = document.getElementById("propWidth");
							if (propWEl) propWEl.value = ctrl.width;
							const propHEl = document.getElementById("propHeight");
							if (propHEl) propHEl.value = ctrl.height;
							document.getElementById("statusMsg").textContent = "Resizing " + ctrl.id + " to " + ctrl.width + "x" + ctrl.height;
						} else {
							document.getElementById("statusMsg").textContent = "Resizing " + initialGeometries.length + " selected controls simultaneously.";
						}
					};

					const onResizeUp = () => {
						window.removeEventListener("mousemove", onResizeMove);
						window.removeEventListener("mouseup", onResizeUp);
						renderCanvas();
						renderCode();
						renderTree();
						populateInspector();
						syncSpecToV();
					};

					window.addEventListener("mousemove", onResizeMove);
					window.addEventListener("mouseup", onResizeUp);
				};
				div.appendChild(handle);
			});
		}

		function renderCanvasSelectionOnly() {
			const canvas = document.getElementById("formCanvas");
			const selectedSet = new Set(selectedIndices);
			document.querySelectorAll(".designer-control").forEach((div) => {
				const idx = parseInt(div.dataset.ctrlIndex, 10);
				if (selectedSet.has(idx)) {
					div.classList.add("selected");
				} else {
					div.classList.remove("selected");
				}
				if (canvas && formSpec.controls && formSpec.controls[idx]) {
					syncControlResizeHandles(div, formSpec.controls[idx], idx, canvas);
				}
			});
			const canvasStats = document.getElementById("canvasStats");
			if (canvasStats) {
				canvasStats.textContent = "Form: " + formSpec.width + "x" + formSpec.height + " | Controls: " + formSpec.controls.length + (selectedIndices.length > 0 ? " (Selected: " + selectedIndices.length + ")" : "");
			}
			if (typeof updateToolbarSelectionState === "function") updateToolbarSelectionState();
		}

		function renderCanvas() {
			syncThemeControls();
			// Update empty state visibility
			const emptyState = document.getElementById('canvasEmptyState');
			if (emptyState) emptyState.style.display = (formSpec.controls && formSpec.controls.length > 0) ? 'none' : 'flex';
			// Update control count in status bar
			const countEl = document.getElementById('statusCount');
			if (countEl) countEl.textContent = (formSpec.controls ? formSpec.controls.length : 0) + ' control' + (formSpec.controls && formSpec.controls.length !== 1 ? 's' : '');

			const canvas = document.getElementById("formCanvas");
			canvas.querySelectorAll(".designer-control").forEach(el => el.remove());
			canvas.style.backgroundColor = formSpec.background_color || "#0f172a";
			canvas.style.color = formSpec.font_color || "#f8fafc";

			const winHeaderEl = document.getElementById("winTitleHeader");
			if (winHeaderEl) winHeaderEl.textContent = formSpec.title || "Delphi/VB RAD Form Studio";

			const statsEl = document.getElementById("canvasStats");
			if (statsEl) statsEl.textContent = "Form: " + formSpec.width + "x" + formSpec.height + " | Controls: " + formSpec.controls.length + (selectedIndices.length > 0 ? " (Selected: " + selectedIndices.length + ")" : "");
			if (typeof updateToolbarSelectionState === "function") updateToolbarSelectionState();

			formSpec.controls.forEach((ctrl, idx) => {
				const div = document.createElement("div");
				div.className = "designer-control" + (selectedIndices.includes(idx) ? " selected" : "");
				div.tabIndex = 0;
				div.setAttribute("draggable", "false");
				div.dataset.ctrlIndex = String(idx);
				syncControlDom(ctrl, div, null);
				renderControlContent(ctrl, div);

				const dimBadge = document.createElement("span");
				dimBadge.className = "dim-badge";
				dimBadge.textContent = ctrl.id + " (" + ctrl.width + "x" + ctrl.height + ")";
				div.appendChild(dimBadge);

				if (isTabOrderMode) {
					const tabBadge = document.createElement("div");
					tabBadge.className = "tab-order-badge";
					const tVal = (ctrl.tab_order !== undefined && ctrl.tab_order !== null && ctrl.tab_order >= 0) ? ctrl.tab_order : idx;
					tabBadge.textContent = String(tVal);
					div.appendChild(tabBadge);
				}

				div.onmouseenter = () => {
					if (isLiveHoverMode) {
						if (ctrl.hover_color) {
							div.style.backgroundColor = ctrl.hover_color;
						} else {
							div.style.filter = "brightness(1.25)";
							div.style.boxShadow = "0 0 12px rgba(56, 189, 248, 0.4)";
						}
						if (ctrl.hover_text_color) div.style.color = ctrl.hover_text_color;
						const statusMsg = document.getElementById("statusMsg");
						const clickEvt = ctrl.event_handlers ? ctrl.event_handlers["onClick"] : null;
						if (statusMsg) statusMsg.textContent = "⚡ Live Hover Enter: " + ctrl.id + (clickEvt ? " [Click Handler Ready]" : "");
					}
				};

				div.onmouseleave = () => {
					if (isLiveHoverMode) {
						div.style.filter = "";
						div.style.boxShadow = "";
						syncControlDom(ctrl, div, dimBadge);
						renderControlContent(ctrl, div);
						const statusMsg = document.getElementById("statusMsg");
						if (statusMsg) statusMsg.textContent = "Live Hover Exit: " + ctrl.id;
					}
				};

				div.ondblclick = (e) => {
					selectControl(idx, e);
					if (ctrl.control_type === "radio") {
						formSpec.controls.forEach(c => {
							if (c.control_type === "radio") c.checked = false;
						});
						ctrl.checked = true;
						renderCanvas();
						renderCode();
						populateInspector();
						syncSpecToV();
						const statusMsg = document.getElementById("statusMsg");
						if (statusMsg) statusMsg.textContent = "Radio option selected: " + ctrl.text;
						return;
					} else if (ctrl.control_type === "checkbox" || ctrl.control_type === "switch" || ctrl.control_type === "form_switch") {
						ctrl.checked = !ctrl.checked;
						renderCanvas();
						renderCode();
						populateInspector();
						syncSpecToV();
						const statusMsg = document.getElementById("statusMsg");
						if (statusMsg) statusMsg.textContent = "Toggled " + ctrl.id + ": " + ctrl.checked;
						return;
					}
					switchTab("tabEvents");
					autoGenerateEvents();
				};

				let isDragging = false;
				let startX, startY, origX, origY;
				let initialPositions = [];
				let hasMoved = false;

				div.onmousedown = (e) => {
					if (e.button !== 0) return;
					if (e.target.classList.contains("resize-handle")) return;
					if (isTabOrderMode) {
						e.preventDefault();
						e.stopPropagation();
						ctrl.tab_order = nextTabSeq++;
						renderCanvas();
						renderCode();
						populateInspector();
						const statusMsg = document.getElementById("statusMsg");
						if (statusMsg) statusMsg.textContent = "Assigned Tab Order [" + ctrl.tab_order + "] to " + ctrl.id;
						return;
					}
					if (isLiveHoverMode) {
						e.preventDefault();
						e.stopPropagation();
						// Button press animation
						div.style.transform = "scale(0.96)";
						setTimeout(() => { div.style.transform = ""; }, 150);

						if (ctrl.control_type === "radio") {
							formSpec.controls.forEach(c => {
								if (c.control_type === "radio") c.checked = false;
							});
							ctrl.checked = true;
							renderCanvas();
							renderCode();
							populateInspector();
							syncSpecToV();
						} else if (ctrl.control_type === "checkbox" || ctrl.control_type === "switch" || ctrl.control_type === "form_switch") {
							ctrl.checked = !ctrl.checked;
							renderCanvas();
							renderCode();
							populateInspector();
							syncSpecToV();
						}
						const statusMsg = document.getElementById("statusMsg");
						const clickEvt = ctrl.event_handlers ? ctrl.event_handlers["onClick"] : null;
						if (clickEvt) {
							const cleanEvt = String(clickEvt).trim();
							if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(cleanEvt) && typeof window[cleanEvt] !== "function") {
								if (statusMsg) statusMsg.textContent = "⚡ Simulated Event: " + cleanEvt + "() on " + ctrl.id;
							} else {
								try {
									eval(clickEvt);
									if (statusMsg) statusMsg.textContent = "⚡ Live Click Executed on " + ctrl.id + " -> Evaluated onClick code successfully!";
								} catch(err) {
									if (statusMsg) statusMsg.textContent = "⚡ Live Click on " + ctrl.id + " -> Handler: " + clickEvt;
								}
							}
						} else {
							if (statusMsg) statusMsg.textContent = "⚡ Live Click Executed on " + ctrl.id + " (checked: " + (ctrl.checked !== undefined ? ctrl.checked : 'N/A') + ")";
						}
						return;
					}
					if (ctrl.locked) return;

					e.preventDefault();
					e.stopPropagation();

					const isShift = e.shiftKey;
					const isCtrl = e.metaKey || e.ctrlKey;

					if (isShift && !isCtrl) {
						if (lastAnchorIdx === null || lastAnchorIdx === undefined || lastAnchorIdx < 0 || lastAnchorIdx >= formSpec.controls.length) {
							lastAnchorIdx = idx;
							selectedIndices = [idx];
						} else {
							selectedIndices = getControlsInRange(lastAnchorIdx, idx);
						}
						renderCanvasSelectionOnly();
						renderTree();
						populateInspector();
						const statusMsg = document.getElementById("statusMsg");
						if (statusMsg) {
							const anchorName = formSpec.controls[lastAnchorIdx] ? formSpec.controls[lastAnchorIdx].id : "start";
							const targetName = formSpec.controls[idx] ? formSpec.controls[idx].id : "end";
							statusMsg.textContent = "Selected range of " + selectedIndices.length + " control(s) from " + anchorName + " to " + targetName + " (MS Access Shift-Click).";
						}
					} else if (isShift && isCtrl) {
						if (lastAnchorIdx === null || lastAnchorIdx === undefined || lastAnchorIdx < 0 || lastAnchorIdx >= formSpec.controls.length) {
							lastAnchorIdx = idx;
							if (!selectedIndices.includes(idx)) selectedIndices.push(idx);
						} else {
							const range = getControlsInRange(lastAnchorIdx, idx);
							selectedIndices = Array.from(new Set([...selectedIndices, ...range]));
						}
						renderCanvasSelectionOnly();
						renderTree();
						populateInspector();
					} else if (isCtrl) {
						const existingIndex = selectedIndices.indexOf(idx);
						if (existingIndex >= 0) {
							selectedIndices.splice(existingIndex, 1);
						} else {
							selectedIndices.push(idx);
						}
						lastAnchorIdx = idx;
						renderCanvasSelectionOnly();
						renderTree();
						populateInspector();
					} else {
						if (ctrl.control_type === "panel") {
							const children = getChildControlIndicesOfPanel(idx);
							selectedIndices = [idx, ...children];
							renderCanvasSelectionOnly();
							renderTree();
							populateInspector();
						} else if (!selectedIndices.includes(idx)) {
							// Not in current selection — collapse to this control
							selectedIndices = [idx];
							renderCanvasSelectionOnly();
							renderTree();
							populateInspector();
						}
						// NOTE: if idx IS already in selectedIndices, keep multi-selection intact
						// so dragging moves all selected controls. Collapse to single happens
						// only on mouseup if no drag occurred (see onMouseUp below).
						lastAnchorIdx = idx;
					}

					isDragging = false;
					hasMoved = false;
					startX = e.clientX;
					startY = e.clientY;
					origX = ctrl.x;
					origY = ctrl.y;

					const onMouseMove = (me) => {
						let dx = (me.clientX - startX) / canvasScale;
						let dy = (me.clientY - startY) / canvasScale;

						if (!hasMoved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
							hasMoved = true;
							isDragging = true;
							saveHistoryState();
							let allToMove = new Set(selectedIndices);
							selectedIndices.forEach(i => {
								if (formSpec.controls[i] && formSpec.controls[i].control_type === "panel") {
									const children = getChildControlIndicesOfPanel(i);
									children.forEach(cIdx => allToMove.add(cIdx));
								}
							});
							initialPositions = Array.from(allToMove).map(i => ({
								idx: i,
								x: formSpec.controls[i].x,
								y: formSpec.controls[i].y,
								domEl: canvas.querySelector('.designer-control[data-ctrl-index="' + i + '"]')
							}));
						}

						if (!hasMoved) return;
						me.preventDefault();

						if (selectedIndices.length === 1) {
							checkSmartSnapGuides(ctrl, origX + dx, origY + dy);
						}

						initialPositions.forEach(pos => {
							let newX = pos.x + dx;
							let newY = pos.y + dy;

							if (snapToGrid) {
								newX = snapVal(newX);
								newY = snapVal(newY);
							}

							let targetCtrl = formSpec.controls[pos.idx];
							if (!targetCtrl.locked) {
								targetCtrl.x = Math.max(0, Math.round(newX));
								targetCtrl.y = Math.max(0, Math.round(newY));

								if (pos.domEl) {
									pos.domEl.style.left = targetCtrl.x + "px";
									pos.domEl.style.top = targetCtrl.y + "px";
								}
							}
						});

						if (selectedIndices.length === 1) {
							const propXEl = document.getElementById("propX");
							if (propXEl) propXEl.value = ctrl.x;
							const propYEl = document.getElementById("propY");
							if (propYEl) propYEl.value = ctrl.y;
							document.getElementById("statusMsg").textContent = "Moving " + ctrl.id + " to (" + ctrl.x + ", " + ctrl.y + ")";
						} else {
							document.getElementById("statusMsg").textContent = "Moving " + selectedIndices.length + " controls";
						}
					};

					const onMouseUp = () => {
						hideSmartSnapGuides();
						window.removeEventListener("mousemove", onMouseMove);
						window.removeEventListener("mouseup", onMouseUp);

						if (!hasMoved) {
							if (!isShift && !isCtrl && selectedIndices.length > 1 && selectedIndices.includes(idx)) {
								selectedIndices = [idx];
								lastAnchorIdx = idx;
								renderCanvasSelectionOnly();
								renderTree();
								populateInspector();
							}
						} else {
							renderCanvas();
							renderCode();
							renderTree();
							populateInspector();
							syncSpecToV();
						}
					};

					window.addEventListener("mousemove", onMouseMove);
					window.addEventListener("mouseup", onMouseUp);
				};

				// Resize Handles (attached on selected unlocked controls only)
				syncControlResizeHandles(div, ctrl, idx, canvas);

				canvas.appendChild(div);
			});
		}

		function checkSmartSnapGuides(ctrl, newX, newY) {
			const lineH = document.getElementById("snapLineH");
			const lineV = document.getElementById("snapLineV");
			const gapBadge = document.getElementById("gapBadge");
			if (!lineH || !lineV) return;
			if (gapBadge) gapBadge.style.display = "none";
			let showH = false, showV = false;

			formSpec.controls.forEach((other) => {
				if (other.id === ctrl.id) return;
				if (Math.abs(newY - other.y) < 6) { showH = true; lineH.style.top = other.y + "px"; }
				if (Math.abs((newY + ctrl.height) - (other.y + other.height)) < 6) { showH = true; lineH.style.top = (other.y + other.height) + "px"; }
				if (Math.abs(newX - other.x) < 6) { showV = true; lineV.style.left = other.x + "px"; }
				if (Math.abs((newX + ctrl.width) - (other.x + other.width)) < 6) { showV = true; lineV.style.left = (other.x + other.width) + "px"; }

				const gapX = Math.abs(newX - (other.x + other.width));
				if (gapX < 30 && Math.abs(newY - other.y) < 20) {
					gapBadge.style.left = (other.x + other.width + gapX / 2) + "px";
					gapBadge.style.top = (newY + 4) + "px";
					gapBadge.textContent = Math.round(gapX) + "px";
					gapBadge.style.display = "block";
				}
			});

			lineH.style.display = showH ? "block" : "none";
			lineV.style.display = showV ? "block" : "none";
		}

		function hideSmartSnapGuides() {
			const lineH = document.getElementById("snapLineH");
			const lineV = document.getElementById("snapLineV");
			const gapBadge = document.getElementById("gapBadge");
			if (lineH) lineH.style.display = "none";
			if (lineV) lineV.style.display = "none";
			if (gapBadge) gapBadge.style.display = "none";
		}
