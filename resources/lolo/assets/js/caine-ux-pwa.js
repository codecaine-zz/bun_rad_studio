/* Adventures of Caine: Cyber Remaster — Diegetic Callouts, Tactical Share Cards, PWA & Haptics */
(function () {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.CaineUxPwa) return;

    const SEEN_CALLOUTS_KEY = 'lolo_cyber_seen_callouts';
    const TIPS_ENABLED_KEY = 'lolo_cyber_tips_enabled';
    const CLEAN_PUBLIC_URL = 'https://www.codefreelance.net/apps/lolo/';
    const CALLOUT_AUTO_DISMISS_MS = 9000;

    const MECHANIC_ORDER = [
        'core',
        'chest',
        'snake',
        'medusa',
        'leeper',
        'skull',
        'alma',
        'don_medusa',
        'block_alloy',
        'block_prism',
        'block_holo',
        'block_bomb',
        'tile_water',
        'tile_ice',
        'tile_portal',
        'tile_plate'
    ];

    const CALLOUT_CATALOG = {
        core: {
            badge: 'fa-atom',
            label: 'ENERGY CORES',
            tone: 'cyan',
            rule: 'Gather every Energy Core to unlock the Vault Chest; pink Cores load +1 Blaster shot.'
        },
        chest: {
            badge: 'fa-vault',
            label: 'VAULT CHEST',
            tone: 'amber',
            rule: 'Unlocks once all Cores are collected—grab the Vault Pearl, then step into the glowing top Exit Portal!'
        },
        snake: {
            badge: 'fa-staff-snake',
            label: 'SERPENT DRONE',
            tone: 'cyan',
            rule: '1 Blaster shot wraps it into a pushable Bio-Egg raft; 2 shots vaporize it temporarily.'
        },
        medusa: {
            badge: 'fa-eye',
            label: 'MEDUSA SENTRY',
            tone: 'amber',
            rule: 'Fires instant lethal beams down clear sightlines (hold SHIFT for Visor); block with push-blocks.'
        },
        leeper: {
            badge: 'fa-robot',
            label: 'EMP LEEPER',
            tone: 'amber',
            rule: 'Chases Caine and freezes permanently into a solid barrier on touch—trap away from chokepoints.'
        },
        skull: {
            badge: 'fa-skull',
            label: 'SLUMBERING SKULL',
            tone: 'amber',
            rule: 'Stays dormant until the last Core is grabbed, then hunts fast—pre-box or egg-block it first.'
        },
        alma: {
            badge: 'fa-gear',
            label: 'ALMA BUZZSAW',
            tone: 'amber',
            rule: 'Patrols lanes and charges horizontally when aligned with you—break line-of-sight or trap it.'
        },
        don_medusa: {
            badge: 'fa-crosshairs',
            label: 'DON MEDUSA',
            tone: 'amber',
            rule: 'Sweeps rails while firing perpendicularly—time crossings or park a block across its track.'
        },
        block_alloy: {
            badge: 'fa-cube',
            label: 'ALLOY PUSH-BLOCK',
            tone: 'cyan',
            rule: 'Push 1 tile forward to shield sentry beams and trap patrols—plan carefully, no pulling back.'
        },
        block_prism: {
            badge: 'fa-diamond',
            label: 'OPTICAL PRISM',
            tone: 'cyan',
            rule: 'Redirects enemy laser beams 90° and shields lanes—push into firelines to bend threats safely.'
        },
        block_holo: {
            badge: 'fa-ghost',
            label: 'HOLO-PHASE BLOCK',
            tone: 'cyan',
            rule: 'Blocks sentry lasers completely while letting Caine phase right through as one-way cover.'
        },
        block_bomb: {
            badge: 'fa-bomb',
            label: 'PLASMA BOMB',
            tone: 'amber',
            rule: 'Push into Cracked Walls or hostiles, or shoot to trigger a 3x3 blast—keep 1 tile clear!'
        },
        tile_water: {
            badge: 'fa-water',
            label: 'PLASMA CANAL',
            tone: 'cyan',
            rule: 'Impassable hazard—shoot a Serpent into a Bio-Egg and push it into water to form a bridge.'
        },
        tile_ice: {
            badge: 'fa-snowflake',
            label: 'MAG-LEV ICE',
            tone: 'cyan',
            rule: 'Frictionless track—Caine and Mag-Lev blocks glide until hitting a wall, block, or safe tile.'
        },
        tile_portal: {
            badge: 'fa-circle-nodes',
            label: 'QUANTUM PORTAL',
            tone: 'cyan',
            rule: 'Warps Caine and pushed blocks instantly to the linked exit node when the landing is clear.'
        },
        tile_plate: {
            badge: 'fa-toggle-on',
            label: 'PRESSURE PLATE',
            tone: 'amber',
            rule: 'Hold down with Caine or a Push-Block to deactivate matching Cyan or Magenta Laser Gates.'
        }
    };

    let activeCallout = null;
    let dismissTimer = null;
    let fadeTimer = null;
    let bootTipsForced = false;
    let lastVictorySnapshot = null;

    function vibrate(pattern) {
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch (_) { }
    }

    function getCleanShareUrl() {
        try {
            const loc = window.location;
            const host = (loc && loc.hostname) ? loc.hostname.toLowerCase() : '';
            const proto = (loc && loc.protocol) ? loc.protocol.toLowerCase() : '';
            const params = new URLSearchParams((loc && loc.search) || '');
            if (
                !host ||
                host === 'localhost' ||
                host === '127.0.0.1' ||
                host === '::1' ||
                proto === 'file:' ||
                params.get('demo') === '1' ||
                params.get('screenshot') === '1'
            ) {
                return CLEAN_PUBLIC_URL;
            }
            const cleanPath = (loc.pathname || '').replace(/index\.html$/i, '');
            if (!cleanPath.includes('/apps/lolo')) {
                return CLEAN_PUBLIC_URL;
            }
            return `${loc.origin}${cleanPath.endsWith('/') ? cleanPath : cleanPath + '/'}`;
        } catch (_) {
            return CLEAN_PUBLIC_URL;
        }
    }

    function hasForceTipsParam() {
        try {
            const params = new URLSearchParams((window.location && window.location.search) || '');
            const val = params.get('tips');
            return val === '1' || val === 'true';
        } catch (_) {
            return false;
        }
    }

    function getSeenCallouts() {
        try {
            const raw = localStorage.getItem(SEEN_CALLOUTS_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string') : [];
        } catch (_) {
            return [];
        }
    }

    function markCalloutSeen(key) {
        if (!key) return;
        try {
            const seen = new Set(getSeenCallouts());
            seen.add(key);
            localStorage.setItem(SEEN_CALLOUTS_KEY, JSON.stringify(Array.from(seen)));
        } catch (_) { }
    }

    function resetSeenCallouts() {
        try {
            localStorage.removeItem(SEEN_CALLOUTS_KEY);
        } catch (_) { }
    }

    function isTipsEnabled() {
        try {
            const val = localStorage.getItem(TIPS_ENABLED_KEY);
            if (val === null || val === undefined) return true;
            return val !== 'false' && val !== '0';
        } catch (_) {
            return true;
        }
    }

    function setTipsEnabled(enabled) {
        try {
            localStorage.setItem(TIPS_ENABLED_KEY, enabled ? 'true' : 'false');
        } catch (_) { }
        syncTipsToggleUI();
    }

    function syncTipsToggleUI() {
        const enabled = isTipsEnabled();
        const label = document.getElementById('label-field-prompts');
        const btn = document.getElementById('btn-field-prompts-toggle');
        if (label) {
            label.textContent = enabled ? 'Tips: ON' : 'Tips: OFF';
        }
        if (btn) {
            btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
            btn.classList.toggle('border-cyan-500/30', enabled);
            btn.classList.toggle('text-cyan-300', enabled);
            btn.classList.toggle('border-slate-700', !enabled);
            btn.classList.toggle('text-slate-400', !enabled);
        }
    }

    function findMechanicsInRoom(engine) {
        const found = new Map();
        if (!engine || !Array.isArray(engine.grid)) return found;

        const T_HEART = typeof window.TILE_HEART === 'number' ? window.TILE_HEART : 6;
        const T_HEART_AMMO = typeof window.TILE_HEART_AMMO === 'number' ? window.TILE_HEART_AMMO : 7;
        const T_CHEST_CLOSED = typeof window.TILE_CHEST_CLOSED === 'number' ? window.TILE_CHEST_CLOSED : 8;
        const T_CHEST_OPENED = typeof window.TILE_CHEST_OPENED === 'number' ? window.TILE_CHEST_OPENED : 9;
        const T_WATER = typeof window.TILE_WATER === 'number' ? window.TILE_WATER : 3;
        const T_ICE = typeof window.TILE_ICE === 'number' ? window.TILE_ICE : 18;
        const T_PORTAL_A = typeof window.TILE_PORTAL_A === 'number' ? window.TILE_PORTAL_A : 16;
        const T_PORTAL_B = typeof window.TILE_PORTAL_B === 'number' ? window.TILE_PORTAL_B : 17;
        const T_PLATE_C = typeof window.TILE_PRESSURE_PLATE_CYAN === 'number' ? window.TILE_PRESSURE_PLATE_CYAN : 23;
        const T_PLATE_M = typeof window.TILE_PRESSURE_PLATE_MAGENTA === 'number' ? window.TILE_PRESSURE_PLATE_MAGENTA : 24;

        const B_ALLOY = window.BLOCK_ALLOY || 'alloy';
        const B_REFLECTOR = window.BLOCK_REFLECTOR || 'reflector';
        const B_HOLO = window.BLOCK_HOLO || 'holo';
        const B_BOMB = window.BLOCK_BOMB || 'bomb';

        const grid = engine.grid;
        const rows = grid.length;
        for (let r = 0; r < rows; r++) {
            const row = grid[r] || [];
            for (let c = 0; c < row.length; c++) {
                const tile = row[c];
                if ((tile === T_HEART || tile === T_HEART_AMMO) && !found.has('core')) {
                    found.set('core', { x: c, y: r });
                } else if ((tile === T_CHEST_CLOSED || tile === T_CHEST_OPENED) && !found.has('chest')) {
                    found.set('chest', { x: c, y: r });
                } else if (tile === T_WATER && !found.has('tile_water')) {
                    found.set('tile_water', { x: c, y: r });
                } else if (tile === T_ICE && !found.has('tile_ice')) {
                    found.set('tile_ice', { x: c, y: r });
                } else if ((tile === T_PORTAL_A || tile === T_PORTAL_B) && !found.has('tile_portal')) {
                    found.set('tile_portal', { x: c, y: r });
                } else if ((tile === T_PLATE_C || tile === T_PLATE_M) && !found.has('tile_plate')) {
                    found.set('tile_plate', { x: c, y: r });
                }
            }
        }

        const enemies = Array.isArray(engine.enemies) ? engine.enemies : [];
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (!e || e.isVaporized) continue;
            const ex = typeof e.x === 'number' ? e.x : Math.round(e.renderX || 0);
            const ey = typeof e.y === 'number' ? e.y : Math.round(e.renderY || 0);
            if (e.type === 'snake' && !found.has('snake')) {
                found.set('snake', { x: ex, y: ey });
            } else if ((e.type === 'medusa' || e.type === 'medusa_diag') && !found.has('medusa')) {
                found.set('medusa', { x: ex, y: ey });
            } else if (e.type === 'leeper' && !found.has('leeper')) {
                found.set('leeper', { x: ex, y: ey });
            } else if (e.type === 'skull' && !found.has('skull')) {
                found.set('skull', { x: ex, y: ey });
            } else if (e.type === 'alma' && !found.has('alma')) {
                found.set('alma', { x: ex, y: ey });
            } else if (e.type === 'don_medusa' && !found.has('don_medusa')) {
                found.set('don_medusa', { x: ex, y: ey });
            }
        }

        const blocks = Array.isArray(engine.blocks) ? engine.blocks : [];
        for (let i = 0; i < blocks.length; i++) {
            const b = blocks[i];
            if (!b) continue;
            const bx = typeof b.x === 'number' ? b.x : Math.round(b.renderX || 0);
            const by = typeof b.y === 'number' ? b.y : Math.round(b.renderY || 0);
            const bt = b.type || B_ALLOY;
            if ((bt === B_ALLOY || bt === 'heavy') && !found.has('block_alloy')) {
                found.set('block_alloy', { x: bx, y: by });
            } else if ((bt === B_REFLECTOR || bt === 'prism') && !found.has('block_prism')) {
                found.set('block_prism', { x: bx, y: by });
            } else if (bt === B_HOLO && !found.has('block_holo')) {
                found.set('block_holo', { x: bx, y: by });
            } else if (bt === B_BOMB && !found.has('block_bomb')) {
                found.set('block_bomb', { x: bx, y: by });
            }
        }

        return found;
    }

    function clearCalloutTimers() {
        if (dismissTimer) {
            clearTimeout(dismissTimer);
            dismissTimer = null;
        }
        if (fadeTimer) {
            clearTimeout(fadeTimer);
            fadeTimer = null;
        }
    }

    function dismissCallout(immediate) {
        clearCalloutTimers();
        const layer = document.getElementById('diegetic-callout-layer');
        activeCallout = null;
        if (!layer) return;

        const card = layer.querySelector('[data-callout-card="true"]');
        if (!card) {
            layer.textContent = '';
            return;
        }
        if (immediate) {
            layer.textContent = '';
            return;
        }
        card.style.opacity = '0';
        card.style.transform = 'translateY(-6px)';
        fadeTimer = setTimeout(() => {
            if (!activeCallout && layer) {
                layer.textContent = '';
            }
        }, 240);
    }

    function renderCalloutBanner(callout) {
        const layer = document.getElementById('diegetic-callout-layer');
        if (!layer || !callout) return;

        layer.textContent = '';

        const isAmber = callout.tone === 'amber';
        const anchorBottom = callout.y <= 2;

        const card = document.createElement('div');
        card.setAttribute('data-callout-card', 'true');
        card.setAttribute('role', 'status');
        card.setAttribute('aria-live', 'polite');
        card.className = [
            'pointer-events-auto',
            'absolute',
            anchorBottom ? 'bottom-2.5' : 'top-2.5',
            'left-2.5',
            'right-2.5',
            'rounded-xl',
            'px-3',
            'py-2',
            'bg-slate-950/90',
            'backdrop-blur-md',
            'border',
            isAmber ? 'border-amber-400/60' : 'border-cyan-400/60',
            'flex',
            'items-center',
            'gap-2.5',
            'transition-all',
            'duration-200'
        ].join(' ');
        card.style.boxShadow = isAmber
            ? '0 0 22px rgba(251, 191, 36, 0.24)'
            : '0 0 22px rgba(0, 240, 255, 0.24)';
        card.style.opacity = '0';
        card.style.transform = anchorBottom ? 'translateY(6px)' : 'translateY(-6px)';

        const badgeWrap = document.createElement('div');
        badgeWrap.className = [
            'w-8',
            'h-8',
            'rounded-lg',
            'shrink-0',
            'flex',
            'items-center',
            'justify-center',
            'border',
            isAmber
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
        ].join(' ');
        const icon = document.createElement('i');
        icon.className = `fa-solid ${callout.badge} text-sm`;
        badgeWrap.appendChild(icon);

        const body = document.createElement('div');
        body.className = 'flex-1 min-w-0';

        const headerRow = document.createElement('div');
        headerRow.className = 'flex items-center gap-1.5 flex-wrap';

        const tag = document.createElement('span');
        tag.className = [
            'text-[9px]',
            'font-bold',
            'orbitron-font',
            'tracking-wider',
            'px-1.5',
            'py-0.5',
            'rounded',
            isAmber ? 'bg-amber-500/20 text-amber-300' : 'bg-cyan-500/20 text-cyan-300'
        ].join(' ');
        tag.textContent = callout.isReplay ? 'TACTICAL INTEL' : 'FIRST ENCOUNTER';

        const title = document.createElement('span');
        title.className = 'text-[11px] font-bold orbitron-font text-white tracking-wide truncate';
        title.textContent = callout.label;

        headerRow.appendChild(tag);
        headerRow.appendChild(title);

        const ruleEl = document.createElement('p');
        ruleEl.className = 'text-[11px] text-slate-200 leading-snug mt-0.5';
        ruleEl.textContent = callout.rule;

        body.appendChild(headerRow);
        body.appendChild(ruleEl);

        const btnDismiss = document.createElement('button');
        btnDismiss.id = 'btn-dismiss-callout';
        btnDismiss.type = 'button';
        btnDismiss.setAttribute('aria-label', 'Dismiss tactical callout');
        btnDismiss.className = [
            'pointer-events-auto',
            'w-7',
            'h-7',
            'rounded-lg',
            'shrink-0',
            'flex',
            'items-center',
            'justify-center',
            'bg-slate-900/90',
            'hover:bg-slate-800',
            'text-slate-300',
            'hover:text-white',
            'border',
            'border-slate-700',
            'text-sm',
            'font-bold',
            'leading-none',
            'transition-colors'
        ].join(' ');
        btnDismiss.textContent = '×';
        btnDismiss.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dismissCallout(false);
        });

        card.appendChild(badgeWrap);
        card.appendChild(body);
        card.appendChild(btnDismiss);
        layer.appendChild(card);

        requestAnimationFrame(() => {
            card.style.opacity = '1';
            card.style.transform = 'translateY(0)';
        });
    }

    function showCallout(key, coords, isReplay) {
        const meta = CALLOUT_CATALOG[key];
        if (!meta || !coords) return null;

        clearCalloutTimers();
        activeCallout = {
            key,
            x: coords.x,
            y: coords.y,
            badge: meta.badge,
            label: meta.label,
            tone: meta.tone,
            rule: meta.rule,
            isReplay: !!isReplay,
            startedAt: Date.now()
        };

        markCalloutSeen(key);
        renderCalloutBanner(activeCallout);

        dismissTimer = setTimeout(() => {
            dismissCallout(false);
        }, CALLOUT_AUTO_DISMISS_MS);

        return activeCallout;
    }

    function scanAndShowForGame(engine, options) {
        const opts = options || {};
        const targetEngine = engine || window.game;
        if (!targetEngine || targetEngine.isEditorMode || targetEngine.isSimulatingInEditor) return null;
        if (!opts.ignoreTipsPref && !isTipsEnabled()) return null;

        const found = findMechanicsInRoom(targetEngine);
        if (!found.size) {
            dismissCallout(true);
            return null;
        }

        const seen = new Set(getSeenCallouts());
        let chosenKey = null;

        for (let i = 0; i < MECHANIC_ORDER.length; i++) {
            const k = MECHANIC_ORDER[i];
            if (found.has(k) && !seen.has(k)) {
                chosenKey = k;
                break;
            }
        }

        let isReplay = false;
        if (!chosenKey && (opts.allowSeenFallback || opts.forceIfUrlParam)) {
            for (let i = 0; i < MECHANIC_ORDER.length; i++) {
                const k = MECHANIC_ORDER[i];
                if (found.has(k)) {
                    chosenKey = k;
                    isReplay = seen.has(k);
                    break;
                }
            }
        }

        if (!chosenKey) return null;
        return showCallout(chosenKey, found.get(chosenKey), isReplay);
    }

    function drawActiveCalloutReticle(engine, cellSize, boardSize) {
        if (!activeCallout || !engine || !engine.ctx) return;
        if (engine.isEditorMode || engine.isSimulatingInEditor) return;

        const gx = activeCallout.x;
        const gy = activeCallout.y;
        const maxGrid = boardSize || (engine.grid ? engine.grid.length : 11);
        if (gx < 0 || gy < 0 || gx >= maxGrid || gy >= maxGrid) return;

        const ctx = engine.ctx;
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const wave = 0.5 + 0.5 * Math.sin(now * 0.006);
        const pad = 2 + wave * 3.5;
        const rx = gx * cellSize;
        const ry = gy * cellSize;
        const corner = Math.max(6, cellSize * 0.26);

        // Alternate subtle cyan/amber pulse around the encountered grid cell
        const primary = activeCallout.tone === 'amber' ? '#fbbf24' : '#00f0ff';
        const secondary = activeCallout.tone === 'amber' ? '#00f0ff' : '#fbbf24';

        ctx.save();

        ctx.fillStyle = activeCallout.tone === 'amber'
            ? `rgba(251, 191, 36, ${0.06 + wave * 0.08})`
            : `rgba(0, 240, 255, ${0.06 + wave * 0.08})`;
        ctx.fillRect(rx + 2, ry + 2, cellSize - 4, cellSize - 4);

        ctx.strokeStyle = secondary;
        ctx.globalAlpha = 0.35 + wave * 0.35;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rx + cellSize * 0.5, ry + cellSize * 0.5, cellSize * (0.42 + wave * 0.08), 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 0.8 + wave * 0.2;
        ctx.strokeStyle = primary;
        ctx.shadowColor = primary;
        ctx.shadowBlur = 10 + wave * 6;
        ctx.lineWidth = 2.4;

        const left = rx - pad;
        const top = ry - pad;
        const right = rx + cellSize + pad;
        const bottom = ry + cellSize + pad;

        ctx.beginPath();
        // Top-left bracket
        ctx.moveTo(left, top + corner);
        ctx.lineTo(left, top);
        ctx.lineTo(left + corner, top);
        // Top-right bracket
        ctx.moveTo(right - corner, top);
        ctx.lineTo(right, top);
        ctx.lineTo(right, top + corner);
        // Bottom-right bracket
        ctx.moveTo(right, bottom - corner);
        ctx.lineTo(right, bottom);
        ctx.lineTo(right - corner, bottom);
        // Bottom-left bracket
        ctx.moveTo(left + corner, bottom);
        ctx.lineTo(left, bottom);
        ctx.lineTo(left, bottom - corner);
        ctx.stroke();

        ctx.restore();
    }

    function getPerformanceEmojiBar(moves, par, stars, extraTag) {
        const safeMoves = Math.max(0, Number(moves) || 0);
        const safePar = Math.max(1, Number(par) || safeMoves || 15);
        const delta = safeMoves - safePar;

        let bar;
        if (stars >= 3 || delta <= 0) {
            bar = '🟩🟩🟩🟩🟩';
        } else if (delta <= 6) {
            bar = '🟩🟩🟨🟨🟨';
        } else {
            bar = '🟦🟦🟦🟦🟦';
        }

        const starStr = stars >= 3 ? '★★★' : (stars === 2 ? '★★☆' : '★☆☆');
        return extraTag ? `${bar} ${starStr} ${extraTag}` : `${bar} ${starStr}`;
    }

    function computeStarsFallback(moves, par) {
        const p = par || 15;
        if (moves <= p + 2) return 3;
        if (moves <= Math.ceil(p * 1.5)) return 2;
        return 1;
    }

    function formatElapsedText(msOrText) {
        if (typeof msOrText === 'string' && msOrText.trim()) {
            return msOrText.trim();
        }
        const ms = Math.max(500, Number(msOrText) || 0);
        return `${(ms / 1000).toFixed(1)}s`;
    }

    function getGauntletFloorNumber() {
        try {
            if (window.CaineGauntlet) {
                if (typeof window.CaineGauntlet.getState === 'function') {
                    const st = window.CaineGauntlet.getState();
                    if (st && st.floor) return st.floor;
                }
                if (window.CaineGauntlet.state && window.CaineGauntlet.state.floor) {
                    return window.CaineGauntlet.state.floor;
                }
                if (typeof window.CaineGauntlet.floor === 'number') {
                    return window.CaineGauntlet.floor;
                }
            }
            const hudStage = document.getElementById('hud-level-num');
            if (hudStage) {
                const parsed = parseInt((hudStage.textContent || '').replace(/\D+/g, ''), 10);
                if (!isNaN(parsed) && parsed > 0) return parsed;
            }
        } catch (_) { }
        return 1;
    }

    function buildVictoryShareCard(gameInstance) {
        const g = gameInstance || window.game;
        const snap = lastVictorySnapshot;

        const domMoves = parseInt((document.getElementById('victory-player-moves')?.textContent || '').trim(), 10);
        const domPar = parseInt((document.getElementById('victory-optimal-moves')?.textContent || '').trim(), 10);
        const domTime = (document.getElementById('victory-time-taken')?.textContent || '').trim();

        const mode = (snap && snap.mode) || (g && g.currentMode) || 'campaign';
        const moves = (snap && typeof snap.moves === 'number') ? snap.moves : (!isNaN(domMoves) ? domMoves : (g ? g.movesCount : 0));
        const par = (snap && typeof snap.par === 'number') ? snap.par : (!isNaN(domPar) ? domPar : moves || 15);
        const stars = (snap && snap.stars) ? snap.stars : computeStarsFallback(moves, par);
        const timeStr = (snap && snap.timeStr) || domTime || formatElapsedText(g ? Date.now() - (g.stageStartTime || Date.now()) : 1000);

        let title = '⚡ CAINE STAGE 1';
        let extraTag = '';

        if (mode === 'daily') {
            const dDate = (snap && snap.dailyDate)
                || (g && g.dailyDate)
                || (window.DailyHackManager && window.DailyHackManager.getTodayUTCString())
                || new Date().toISOString().slice(0, 10);
            const streak = (window.DailyHackManager && typeof window.DailyHackManager.getStreak === 'function')
                ? window.DailyHackManager.getStreak()
                : ((snap && snap.streak) || 0);
            title = `⚡ CAINE DAILY #${dDate}`;
            extraTag = `🔥${streak}`;
        } else if (mode === 'gauntlet') {
            const floor = (snap && snap.floor) || getGauntletFloorNumber();
            title = `⚡ GAUNTLET F${floor}`;
        } else if (mode === 'campaign') {
            const stageNum = (snap && snap.stageNum) || (g ? (g.currentLevelIndex + 1) : 1);
            title = `⚡ CAINE STAGE ${stageNum}`;
        } else {
            title = '⚡ CAINE RANDOM LAB';
        }

        const emojiLine = getPerformanceEmojiBar(moves, par, stars, extraTag);
        return [
            title,
            emojiLine,
            `Moves: ${moves} (Par ${par}) | Time: ${timeStr}`,
            getCleanShareUrl()
        ].join('\n');
    }

    function buildDailyShareCard() {
        const mgr = window.DailyHackManager;
        const today = (mgr && typeof mgr.getTodayUTCString === 'function')
            ? mgr.getTodayUTCString()
            : new Date().toISOString().slice(0, 10);
        const data = (mgr && typeof mgr.loadData === 'function')
            ? mgr.loadData()
            : { streak: 0, history: {} };
        const streak = data.streak || 0;
        const entry = data.history && data.history[today];

        if (entry && typeof entry.moves === 'number') {
            const par = entry.optimal || entry.moves || 15;
            const stars = entry.stars || computeStarsFallback(entry.moves, par);
            const timeStr = formatElapsedText(entry.elapsedMs || 1000);
            const emojiLine = getPerformanceEmojiBar(entry.moves, par, stars, `🔥${streak}`);
            return [
                `⚡ CAINE DAILY #${today}`,
                emojiLine,
                `Moves: ${entry.moves} (Par ${par}) | Time: ${timeStr}`,
                getCleanShareUrl()
            ].join('\n');
        }

        return [
            `⚡ CAINE DAILY #${today}`,
            `🟦⬜⬜⬜⬜ ACTIVE • 🔥${streak}`,
            `Target: Today's Solvable Matrix`,
            getCleanShareUrl()
        ].join('\n');
    }

    function revealAndCopyShareCard(previewEl, cardText) {
        if (previewEl) {
            previewEl.textContent = `✓ COPIED TO CLIPBOARD\n\n${cardText}`;
            previewEl.classList.remove('hidden');
        }
        try {
            if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                Promise.resolve(navigator.clipboard.writeText(cardText)).catch(() => {
                    if (previewEl) {
                        previewEl.textContent = `SHARE CARD READY (SELECT TO COPY)\n\n${cardText}`;
                    }
                });
            }
        } catch (_) { }
    }

    function captureVictorySnapshot(gameInstance) {
        if (!gameInstance) return;
        const mode = gameInstance.currentMode || 'campaign';
        const levelData = gameInstance.activeLevelData;
        const par = (levelData && levelData.solverResult && levelData.solverResult.moves)
            ? levelData.solverResult.moves
            : (gameInstance.movesCount || 15);
        const moves = gameInstance.movesCount || 0;
        const elapsedMs = Math.max(500, Date.now() - (gameInstance.stageStartTime || Date.now()));
        const stars = computeStarsFallback(moves, par);

        lastVictorySnapshot = {
            mode,
            stageNum: (gameInstance.currentLevelIndex || 0) + 1,
            dailyDate: gameInstance.dailyDate || '',
            floor: mode === 'gauntlet' ? getGauntletFloorNumber() : null,
            moves,
            par,
            stars,
            timeStr: formatElapsedText(elapsedMs),
            streak: (window.DailyHackManager && typeof window.DailyHackManager.getStreak === 'function')
                ? window.DailyHackManager.getStreak()
                : 0
        };
    }

    function wrapEngineAndVictory() {
        if (window.GameEngine && window.GameEngine.prototype) {
            const proto = window.GameEngine.prototype;

            if (!proto.__caineUxPwaInitWrapped && typeof proto.initLevelFromData === 'function') {
                const origInit = proto.initLevelFromData;
                proto.initLevelFromData = function () {
                    const res = origInit.apply(this, arguments);
                    try {
                        dismissCallout(true);
                        if (!this.isEditorMode && !this.isSimulatingInEditor) {
                            scanAndShowForGame(this, { allowSeenFallback: false });
                        }
                    } catch (_) { }
                    return res;
                };
                proto.__caineUxPwaInitWrapped = true;
            }

            if (!proto.__caineUxPwaRenderWrapped && typeof proto.renderCurrentFrame === 'function') {
                const origRender = proto.renderCurrentFrame;
                proto.renderCurrentFrame = function (cellSize, boardSize) {
                    const res = origRender.apply(this, arguments);
                    try {
                        drawActiveCalloutReticle(this, cellSize, boardSize);
                    } catch (_) { }
                    return res;
                };
                proto.__caineUxPwaRenderWrapped = true;
            }
        }

        if (typeof window.showVictoryModal === 'function' && !window.showVictoryModal.__caineUxPwaWrapped) {
            const origShowVictory = window.showVictoryModal;
            const wrappedShowVictory = function (gameInstance) {
                const preview = document.getElementById('victory-share-preview');
                if (preview) {
                    preview.classList.add('hidden');
                    preview.textContent = '';
                }
                try {
                    captureVictorySnapshot(gameInstance || window.game);
                } catch (_) { }
                vibrate([18, 30, 45]);
                return origShowVictory.apply(this, arguments);
            };
            wrappedShowVictory.__caineUxPwaWrapped = true;
            window.showVictoryModal = wrappedShowVictory;
        }
    }

    function bindUiControls() {
        syncTipsToggleUI();

        const btnTipsToggle = document.getElementById('btn-field-prompts-toggle');
        if (btnTipsToggle && !btnTipsToggle.dataset.uxPwaBound) {
            btnTipsToggle.dataset.uxPwaBound = '1';
            btnTipsToggle.addEventListener('click', (e) => {
                e.preventDefault();
                const nextState = !isTipsEnabled();
                setTipsEnabled(nextState);
                if (nextState) {
                    scanAndShowForGame(window.game, { allowSeenFallback: true, ignoreTipsPref: true });
                } else {
                    dismissCallout(false);
                }
                if (typeof btnTipsToggle.blur === 'function') btnTipsToggle.blur();
            });
        }

        const btnVictoryShare = document.getElementById('btn-victory-share-card');
        if (btnVictoryShare && !btnVictoryShare.dataset.uxPwaBound) {
            btnVictoryShare.dataset.uxPwaBound = '1';
            btnVictoryShare.addEventListener('click', (e) => {
                e.preventDefault();
                const preview = document.getElementById('victory-share-preview');
                const cardText = buildVictoryShareCard(window.game);
                revealAndCopyShareCard(preview, cardText);
                vibrate(12);
            });
        }

        const btnDailyShare = document.getElementById('btn-daily-share-card');
        if (btnDailyShare && !btnDailyShare.dataset.uxPwaBound) {
            btnDailyShare.dataset.uxPwaBound = '1';
            btnDailyShare.addEventListener('click', (e) => {
                e.preventDefault();
                const preview = document.getElementById('daily-share-preview');
                const cardText = buildDailyShareCard();
                revealAndCopyShareCard(preview, cardText);
                vibrate(12);
            });
        }

        const btnOpenDaily = document.getElementById('btn-daily-hack');
        if (btnOpenDaily && !btnOpenDaily.dataset.uxPwaDailyResetBound) {
            btnOpenDaily.dataset.uxPwaDailyResetBound = '1';
            btnOpenDaily.addEventListener('click', () => {
                const preview = document.getElementById('daily-share-preview');
                if (preview) {
                    preview.classList.add('hidden');
                    preview.textContent = '';
                }
            });
        }

        // Subtle tactile haptics on virtual D-pad & shoot buttons
        const padButtons = document.querySelectorAll('[id^="btn-pad-"]');
        padButtons.forEach((btn) => {
            if (btn.dataset.uxPwaHapticBound) return;
            btn.dataset.uxPwaHapticBound = '1';
            btn.addEventListener('pointerdown', () => {
                vibrate(12);
            }, { passive: true });
        });
    }

    function registerServiceWorker() {
        try {
            if (typeof window !== 'undefined' && window.location) {
                const host = (window.location.hostname || '').toLowerCase();
                const proto = (window.location.protocol || '').toLowerCase();
                if (proto !== 'https:' || host === '127.0.0.1' || host === 'localhost') {
                    return;
                }
            }
            if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
                const doRegister = () => {
                    try {
                        navigator.serviceWorker.register('./sw.js').catch(() => { });
                    } catch (_) { }
                };
                if (document.readyState === 'complete') {
                    doRegister();
                } else {
                    window.addEventListener('load', doRegister, { once: true });
                }
            }
        } catch (_) { }
    }

    function initUxPwa() {
        wrapEngineAndVictory();
        bindUiControls();
        registerServiceWorker();

        // Trigger initial Stage 1 encounter check ~350ms after defer boot
        const forceParam = hasForceTipsParam();
        setTimeout(() => {
            wrapEngineAndVictory();
            bindUiControls();
            if (!activeCallout && window.game && !window.game.isEditorMode) {
                const force = forceParam && !bootTipsForced;
                if (force) bootTipsForced = true;
                scanAndShowForGame(window.game, { forceIfUrlParam: force });
            }
        }, 350);
    }

    window.CaineUxPwa = {
        scanRoomCallout: (opts) => scanAndShowForGame(window.game, opts),
        dismissCallout: () => dismissCallout(false),
        toggleTips: (forceState) => {
            const next = typeof forceState === 'boolean' ? forceState : !isTipsEnabled();
            setTipsEnabled(next);
            if (next) scanAndShowForGame(window.game, { allowSeenFallback: true, ignoreTipsPref: true });
            else dismissCallout(false);
            return next;
        },
        isTipsEnabled,
        getSeenCallouts,
        resetSeenCallouts,
        buildVictoryShareCard: (g) => buildVictoryShareCard(g || window.game),
        buildDailyShareCard,
        getCleanShareUrl,
        getActiveCallout: () => activeCallout
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initUxPwa, { once: true });
    } else {
        initUxPwa();
    }
})();
