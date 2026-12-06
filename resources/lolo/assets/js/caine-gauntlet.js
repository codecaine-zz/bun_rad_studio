(() => {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__caineGauntletInitialized) return;
    window.__caineGauntletInitialized = true;

    const STORAGE_KEY = 'lolo_cyber_gauntlet_stats';
    const PROD_SHARE_BASE = 'https://www.codefreelance.net/apps/lolo/';
    const MAX_FLOORS = 10;
    const MAX_INTEGRITY = 3;

    const IMPLANTS = [
        {
            id: 'emp_capacitor',
            name: 'EMP Capacitor',
            icon: 'fa-bolt',
            accent: '#f59e0b',
            tag: 'START +1 AMMO',
            desc: 'Begin every Gauntlet floor with +1 bonus plasma shot loaded in your blaster.'
        },
        {
            id: 'phase_boots',
            name: 'Phase Boots',
            icon: 'fa-water',
            accent: '#00f0ff',
            tag: '1× WATER MORPH',
            desc: 'Once per floor, stepping onto Plasma Water crystallizes it into Dune Sand with cyan splash particles.'
        },
        {
            id: 'aegis_plating',
            name: 'Aegis Plating',
            icon: 'fa-shield-halved',
            accent: '#fbbf24',
            tag: '1× FATAL SAVE',
            desc: 'Once per floor, absorb 1 fatal hit, stun/vaporize an enemy attacker, and gain brief invulnerability.'
        },
        {
            id: 'tactical_uplink',
            name: 'Tactical Uplink',
            icon: 'fa-route',
            accent: '#38bdf8',
            tag: 'AUTO 3-STEP NUDGE',
            desc: 'Auto-projects a 3-step holographic solver nudge at the start of every floor when a path exists.'
        },
        {
            id: 'chrono_stabilizer',
            name: 'Chrono Stabilizer',
            icon: 'fa-hourglass-half',
            accent: '#a855f7',
            tag: '+3 PAR BUFFER',
            desc: 'Adds +3 moves of Par forgiveness when rating and scoring every Gauntlet floor.'
        },
        {
            id: 'core_magnet',
            name: 'Core Resonance',
            icon: 'fa-magnet',
            accent: '#ec4899',
            tag: '1ST CORE +1 AMMO',
            desc: 'Collecting the first Energy Core on each floor charges your blaster with +1 bonus ammo.'
        }
    ];

    const IMPLANT_MAP = Object.fromEntries(IMPLANTS.map(imp => [imp.id, imp]));

    const FLOOR_SCHEDULE = [
        { floor: 1, gridSize: 9, diff: 'easy', isBossChamber: false, label: 'Perimeter Entry' },
        { floor: 2, gridSize: 9, diff: 'easy', isBossChamber: false, label: 'Outer Firewall' },
        { floor: 3, gridSize: 11, diff: 'easy', isBossChamber: false, label: 'Grid Expansion' },
        { floor: 4, gridSize: 11, diff: 'easy', isBossChamber: false, label: 'Relay Conduit' },
        { floor: 5, gridSize: 11, diff: 'medium', isBossChamber: false, label: 'Mid-Core Matrix' },
        { floor: 6, gridSize: 11, diff: 'medium', isBossChamber: false, label: 'Optic Crossfire' },
        { floor: 7, gridSize: 11, diff: 'hard', isBossChamber: false, label: 'High-Threat Wing' },
        { floor: 8, gridSize: 11, diff: 'hard', isBossChamber: false, label: 'Sentinel Bastion' },
        { floor: 9, gridSize: 11, diff: 'hard', isBossChamber: false, label: 'Pre-Vault Crucible' },
        { floor: 10, gridSize: 11, diff: 'hard', isBossChamber: true, label: 'Apex Gauntlet Boss' }
    ];

    const DRAFT_FLOORS = new Set([2, 4, 6, 8]);

    const state = {
        active: false,
        runSeed: '',
        floor: 1,
        integrity: MAX_INTEGRITY,
        maxIntegrity: MAX_INTEGRITY,
        score: 0,
        implants: [],
        selectedStarterId: IMPLANTS[0].id,
        phaseUsedThisFloor: false,
        aegisUsedThisFloor: false,
        coreMagnetUsedThisFloor: false,
        invulnUntil: 0,
        floorScored: false,
        deathTimeoutPending: false,
        generationToken: 0,
        isGenerating: false,
        lastClearSummary: null,
        modalView: 'launch' // 'launch' | 'draft' | 'victory' | 'defeat'
    };

    function getGame() {
        return window.game || null;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function hashString(str) {
        let h = 2166136261 >>> 0;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function seededPick(items, seedStr, count) {
        const pool = [...items];
        let seed = hashString(seedStr) || 1;
        for (let i = pool.length - 1; i > 0; i--) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            const j = seed % (i + 1);
            const tmp = pool[i];
            pool[i] = pool[j];
            pool[j] = tmp;
        }
        return pool.slice(0, count);
    }

    function createRunSeed() {
        const num = Math.floor(1000 + Math.random() * 9000);
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        const c1 = chars[Math.floor(Math.random() * chars.length)];
        const c2 = chars[Math.floor(Math.random() * chars.length)];
        return `GAUNTLET-${c1}${c2}${num}`;
    }

    function normalizeSeed(raw) {
        const cleaned = String(raw || '').trim().replace(/\s+/g, '-').slice(0, 32);
        return cleaned || createRunSeed();
    }

    function loadStats() {
        const defaults = {
            bestFloor: 0,
            bestScore: 0,
            runsCompleted: 0,
            totalRuns: 0,
            bestSeed: '',
            lastSeed: ''
        };
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            return {
                bestFloor: Math.max(0, Number(parsed.bestFloor) || 0),
                bestScore: Math.max(0, Number(parsed.bestScore) || 0),
                runsCompleted: Math.max(0, Number(parsed.runsCompleted) || 0),
                totalRuns: Math.max(0, Number(parsed.totalRuns) || 0),
                bestSeed: String(parsed.bestSeed || ''),
                lastSeed: String(parsed.lastSeed || '')
            };
        } catch (_) {
            return defaults;
        }
    }

    function saveStats(patch) {
        const current = loadStats();
        const next = { ...current, ...patch };
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch (_) { }
        return next;
    }

    function recordRunEndStats(clearedAllFloors) {
        const prev = loadStats();
        const reachedFloor = clearedAllFloors ? MAX_FLOORS : Math.max(0, state.floor - 1);
        const effectiveFloor = Math.max(reachedFloor, clearedAllFloors ? MAX_FLOORS : state.floor);
        const isNewBestFloor = effectiveFloor > prev.bestFloor;
        const isNewBestScore = state.score > prev.bestScore;
        const updated = saveStats({
            bestFloor: Math.max(prev.bestFloor, effectiveFloor),
            bestScore: Math.max(prev.bestScore, state.score),
            runsCompleted: prev.runsCompleted + (clearedAllFloors ? 1 : 0),
            totalRuns: prev.totalRuns + 1,
            bestSeed: isNewBestScore ? state.runSeed : (prev.bestSeed || state.runSeed),
            lastSeed: state.runSeed
        });
        return { updated, isNewBestFloor, isNewBestScore };
    }

    function hasImplant(id) {
        return state.implants.includes(id);
    }

    function getFloorConfig(floorNum) {
        const idx = Math.max(0, Math.min(FLOOR_SCHEDULE.length - 1, (Number(floorNum) || 1) - 1));
        return { ...FLOOR_SCHEDULE[idx] };
    }

    function buildShareUrl(seed) {
        const targetSeed = normalizeSeed(seed || state.runSeed);
        try {
            const loc = window.location;
            const host = (loc.hostname || '').toLowerCase();
            const params = new URLSearchParams(loc.search || '');
            const isLocalOrDemo = !host
                || host === 'localhost'
                || host === '127.0.0.1'
                || loc.protocol === 'file:'
                || params.get('demo') === '1';
            const base = isLocalOrDemo ? PROD_SHARE_BASE : `${loc.origin}${loc.pathname}`;
            const url = new URL(base);
            url.searchParams.set('gauntlet', targetSeed);
            return url.toString();
        } catch (_) {
            return `${PROD_SHARE_BASE}?gauntlet=${encodeURIComponent(targetSeed)}`;
        }
    }

    function unpauseGameMaster() {
        try {
            if (window.CodecaineGameMaster && typeof window.CodecaineGameMaster.setPaused === 'function') {
                window.CodecaineGameMaster.setPaused(false);
            } else if (window.__gmGamePaused && window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === 'function') {
                window.CodecaineGameMaster.startGame();
            }
        } catch (_) { }
    }

    function injectStyles() {
        if (document.getElementById('caine-gauntlet-styles')) return;
        const style = document.createElement('style');
        style.id = 'caine-gauntlet-styles';
        style.textContent = `
            #gauntlet-hud-strip {
                background: linear-gradient(135deg, rgba(24, 12, 42, 0.92), rgba(15, 23, 42, 0.94));
                border: 1px solid rgba(244, 63, 94, 0.45);
                border-radius: 1rem;
                padding: 0.5rem 0.75rem;
                box-shadow: 0 8px 24px rgba(244, 63, 94, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.08);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
            }
            .gauntlet-strip-row {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 0.5rem;
            }
            .gauntlet-pill {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                padding: 0.25rem 0.55rem;
                border-radius: 0.65rem;
                font-size: 11px;
                font-weight: 700;
                border: 1px solid rgba(148, 163, 184, 0.25);
                background: rgba(2, 6, 23, 0.75);
                color: #e2e8f0;
            }
            .gauntlet-implant-chip {
                display: inline-flex;
                align-items: center;
                gap: 0.3rem;
                padding: 0.2rem 0.5rem;
                border-radius: 999px;
                font-size: 10px;
                font-weight: 700;
                border: 1px solid rgba(56, 189, 248, 0.38);
                background: rgba(15, 23, 42, 0.9);
                color: #bae6fd;
                white-space: nowrap;
            }
            .gauntlet-implant-chip.is-used {
                opacity: 0.52;
                border-color: rgba(148, 163, 184, 0.25);
                color: #94a3b8;
            }
            .gauntlet-card {
                position: relative;
                text-align: left;
                padding: 0.85rem;
                border-radius: 1rem;
                border: 1px solid rgba(148, 163, 184, 0.25);
                background: linear-gradient(160deg, rgba(15, 23, 42, 0.95), rgba(9, 13, 28, 0.96));
                transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
                display: flex;
                flex-direction: column;
                gap: 0.45rem;
                cursor: pointer;
            }
            .gauntlet-card:hover {
                transform: translateY(-2px);
                border-color: rgba(244, 63, 94, 0.7);
                box-shadow: 0 10px 25px rgba(244, 63, 94, 0.2);
            }
            .gauntlet-card.is-selected {
                border-color: #fbbf24;
                background: linear-gradient(160deg, rgba(69, 26, 3, 0.55), rgba(30, 15, 45, 0.96));
                box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.45), 0 12px 28px rgba(251, 191, 36, 0.18);
            }
            .gauntlet-modal-shell {
                width: 100%;
                max-width: 44rem;
                border-radius: 1.5rem;
                padding: 1.25rem;
                border: 1px solid rgba(244, 63, 94, 0.45);
                background: linear-gradient(165deg, rgba(15, 23, 42, 0.97), rgba(7, 10, 22, 0.98));
                box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75), 0 0 40px rgba(244, 63, 94, 0.18);
                color: #f8fafc;
                overflow-y: auto;
            }
            .gauntlet-grid-3 {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 0.75rem;
            }
            @media (max-width: 640px) {
                .gauntlet-grid-3 {
                    grid-template-columns: 1fr;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function renderGauntletHudStrip() {
        const strip = document.getElementById('gauntlet-hud-strip');
        if (!strip) return;
        const game = getGame();
        if (!game || game.currentMode !== 'gauntlet' || !state.active) {
            strip.classList.add('hidden');
            return;
        }

        strip.classList.remove('hidden');
        const cfg = getFloorConfig(state.floor);
        const heartsHtml = Array.from({ length: state.maxIntegrity }, (_, i) => {
            const alive = i < state.integrity;
            return `<i class="fa-solid ${alive ? 'fa-shield-halved text-rose-400' : 'fa-shield text-slate-600'}" title="${alive ? 'Active Integrity Shield' : 'Depleted Shield'}"></i>`;
        }).join('');

        const statusFlags = [];
        if (hasImplant('phase_boots')) {
            statusFlags.push(
                `<span class="gauntlet-implant-chip ${state.phaseUsedThisFloor ? 'is-used' : ''}" title="Phase Boots status">` +
                `<i class="fa-solid fa-water"></i> Phase: ${state.phaseUsedThisFloor ? 'USED' : 'READY'}</span>`
            );
        }
        if (hasImplant('aegis_plating')) {
            statusFlags.push(
                `<span class="gauntlet-implant-chip ${state.aegisUsedThisFloor ? 'is-used' : ''}" title="Aegis Plating status">` +
                `<i class="fa-solid fa-shield-halved"></i> Aegis: ${state.aegisUsedThisFloor ? 'USED' : 'READY'}</span>`
            );
        }

        const otherChips = state.implants
            .filter(id => id !== 'phase_boots' && id !== 'aegis_plating')
            .map(id => {
                const imp = IMPLANT_MAP[id];
                if (!imp) return '';
                return `<span class="gauntlet-implant-chip" title="${escapeHtml(imp.desc)}">` +
                    `<i class="fa-solid ${escapeHtml(imp.icon)}" style="color:${escapeHtml(imp.accent)}"></i> ${escapeHtml(imp.name)}</span>`;
            }).join('');

        const bossBadge = cfg.isBossChamber
            ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold orbitron-font bg-rose-600/30 border border-rose-400/60 text-rose-200">APEX BOSS</span>`
            : '';

        strip.innerHTML = `
            <div class="gauntlet-strip-row">
                <div class="flex items-center flex-wrap gap-1.5">
                    <span class="gauntlet-pill" style="border-color: rgba(244,63,94,0.55); color: #fda4af;">
                        <i class="fa-solid fa-skull-crossbones text-amber-300"></i>
                        <span class="orbitron-font">FLOOR ${state.floor} / ${MAX_FLOORS}</span>
                    </span>
                    ${bossBadge}
                    <span class="gauntlet-pill" title="Run Integrity Shields">
                        <span class="text-[10px] text-slate-400 mr-0.5">INTEGRITY</span>
                        <span class="flex items-center gap-1">${heartsHtml}</span>
                    </span>
                    <span class="gauntlet-pill" style="border-color: rgba(251,191,36,0.45); color: #fde68a;">
                        <i class="fa-solid fa-star text-amber-400"></i>
                        <span class="font-mono">${state.score.toLocaleString()}</span>
                    </span>
                </div>
                <button id="btn-gauntlet-abandon" type="button"
                    class="btn-action px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-500/50 flex items-center gap-1">
                    <i class="fa-solid fa-flag"></i>
                    <span>Abandon</span>
                </button>
            </div>
            <div class="flex items-center flex-wrap gap-1.5 mt-1.5">
                <span class="text-[10px] font-mono text-slate-400 mr-1">IMPLANTS:</span>
                ${statusFlags.join('')}${otherChips || (!statusFlags.length ? '<span class="text-[10px] text-slate-500 font-mono">None</span>' : '')}
            </div>
        `;

        const btnAbandon = document.getElementById('btn-gauntlet-abandon');
        if (btnAbandon) {
            btnAbandon.onclick = () => abandonRun();
        }
    }

    function showModalEl() {
        const modal = document.getElementById('modal-gauntlet');
        if (!modal) return null;
        if (typeof window.showModal === 'function') {
            window.showModal('modal-gauntlet');
        } else if (!modal.open && typeof modal.showModal === 'function') {
            try { modal.showModal(); } catch (_) { modal.setAttribute('open', ''); }
        }
        return modal;
    }

    function closeModal() {
        if (typeof window.hideModal === 'function') {
            window.hideModal('modal-gauntlet');
        } else {
            const modal = document.getElementById('modal-gauntlet');
            if (modal) {
                if (modal.open && typeof modal.close === 'function') modal.close();
                else modal.removeAttribute('open');
            }
        }
    }

    function openLaunchModal(seedOverride = null) {
        injectStyles();
        const modal = document.getElementById('modal-gauntlet');
        if (!modal) return;
        state.modalView = 'launch';

        const stats = loadStats();
        const currentSeed = normalizeSeed(seedOverride || state.runSeed || createRunSeed());
        state.runSeed = currentSeed;

        const starterChoices = seededPick(IMPLANTS, `STARTER-${currentSeed}`, 3);
        if (!starterChoices.some(c => c.id === state.selectedStarterId)) {
            state.selectedStarterId = starterChoices[0].id;
        }

        const game = getGame();
        const hasActiveRun = Boolean(state.active && game && game.currentMode === 'gauntlet');

        modal.innerHTML = `
            <div class="gauntlet-modal-shell cyber-glass flex flex-col gap-4">
                <div class="flex items-center justify-between border-b border-rose-500/30 pb-3 gap-3">
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-fuchsia-600 via-rose-600 to-amber-500 flex items-center justify-center text-white text-xl shadow-lg border border-rose-300/40 shrink-0">
                            <i class="fa-solid fa-skull-crossbones text-yellow-200"></i>
                        </div>
                        <div>
                            <h2 class="orbitron-font text-base sm:text-lg font-extrabold text-rose-200">10-FLOOR CYBER GAUNTLET</h2>
                            <p class="text-xs text-slate-400 font-mono">Escalating Roguelike Protocol • 3 Integrity Shields • Draft Upgrades</p>
                        </div>
                    </div>
                    <button id="btn-close-gauntlet" type="button"
                        class="btn-action w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 flex items-center justify-center">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>

                ${hasActiveRun ? `
                <div class="p-3 rounded-2xl bg-rose-950/50 border border-rose-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div class="font-mono text-rose-200">
                        <strong class="orbitron-font">ACTIVE RUN:</strong> Floor ${state.floor}/${MAX_FLOORS} • Integrity ${state.integrity}/${state.maxIntegrity} • Score ${state.score.toLocaleString()}
                    </div>
                    <button id="btn-resume-gauntlet" type="button"
                        class="btn-action px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">
                        Resume Floor ${state.floor}
                    </button>
                </div>` : ''}

                <div class="grid grid-cols-3 gap-2 text-xs font-mono">
                    <div class="bg-slate-950/85 border border-slate-800 rounded-xl p-2.5 text-center">
                        <span class="text-[10px] text-slate-400 block">BEST FLOOR</span>
                        <span class="text-sm font-bold text-rose-300 orbitron-font">${stats.bestFloor} / ${MAX_FLOORS}</span>
                    </div>
                    <div class="bg-slate-950/85 border border-slate-800 rounded-xl p-2.5 text-center">
                        <span class="text-[10px] text-slate-400 block">BEST SCORE</span>
                        <span class="text-sm font-bold text-amber-300 orbitron-font">${stats.bestScore.toLocaleString()}</span>
                    </div>
                    <div class="bg-slate-950/85 border border-slate-800 rounded-xl p-2.5 text-center">
                        <span class="text-[10px] text-slate-400 block">RUN CLEARS</span>
                        <span class="text-sm font-bold text-emerald-300 orbitron-font">${stats.runsCompleted}</span>
                    </div>
                </div>

                <div class="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2">
                        <label for="input-gauntlet-seed" class="text-[11px] font-bold orbitron-font text-cyan-300">GAUNTLET RUN SEED</label>
                        <span class="text-[10px] font-mono text-slate-400">F1-2: 9×9 Easy • F3-4: 11×11 Easy • F5-6: Med • F7-10: Hard</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <input id="input-gauntlet-seed" type="text" value="${escapeHtml(currentSeed)}" maxlength="32"
                            class="flex-1 bg-slate-900 border border-cyan-500/40 rounded-xl px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-300" />
                        <button id="btn-gauntlet-roll-seed" type="button"
                            class="btn-action px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 text-xs font-bold flex items-center gap-1.5">
                            <i class="fa-solid fa-dice"></i>
                            <span>Roll</span>
                        </button>
                    </div>
                </div>

                <div class="flex flex-col gap-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold orbitron-font text-amber-300">SELECT STARTER CYBER IMPLANT (1 OF 3)</span>
                        <span class="text-[10px] font-mono text-slate-400">Draft another after Floors 2, 4, 6, 8</span>
                    </div>
                    <div id="gauntlet-starter-grid" class="gauntlet-grid-3">
                        ${starterChoices.map(imp => {
                            const selected = imp.id === state.selectedStarterId;
                            return `
                                <button type="button" class="gauntlet-card ${selected ? 'is-selected' : ''}" data-implant-id="${escapeHtml(imp.id)}">
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="w-8 h-8 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
                                            <i class="fa-solid ${escapeHtml(imp.icon)}" style="color:${escapeHtml(imp.accent)}"></i>
                                        </span>
                                        <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">${escapeHtml(imp.tag)}</span>
                                    </div>
                                    <div class="text-xs font-bold orbitron-font text-white">${escapeHtml(imp.name)}</div>
                                    <div class="text-[11px] text-slate-300 leading-snug flex-1">${escapeHtml(imp.desc)}</div>
                                    <div class="text-[10px] font-mono ${selected ? 'text-amber-300 font-bold' : 'text-slate-500'}">
                                        ${selected ? '✓ SELECTED' : 'Click to equip'}
                                    </div>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="flex items-center justify-end gap-2 pt-1">
                    <button id="btn-start-gauntlet" type="button"
                        class="btn-action w-full py-3 px-5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-rose-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-bold orbitron-font text-xs sm:text-sm border border-rose-300/50 shadow-lg flex items-center justify-center gap-2">
                        <i class="fa-solid fa-play"></i>
                        <span>Launch 10-Floor Run</span>
                    </button>
                </div>
            </div>
        `;

        const btnClose = document.getElementById('btn-close-gauntlet');
        if (btnClose) btnClose.onclick = () => closeModal();

        const btnResume = document.getElementById('btn-resume-gauntlet');
        if (btnResume) btnResume.onclick = () => closeModal();

        const seedInput = document.getElementById('input-gauntlet-seed');
        const btnRoll = document.getElementById('btn-gauntlet-roll-seed');
        if (btnRoll) {
            btnRoll.onclick = () => {
                const rolled = createRunSeed();
                state.runSeed = rolled;
                openLaunchModal(rolled);
            };
        }
        if (seedInput) {
            seedInput.addEventListener('input', () => {
                state.runSeed = seedInput.value.trim() || state.runSeed;
            });
        }

        modal.querySelectorAll('#gauntlet-starter-grid .gauntlet-card').forEach(card => {
            card.onclick = () => {
                state.selectedStarterId = card.dataset.implantId;
                modal.querySelectorAll('#gauntlet-starter-grid .gauntlet-card').forEach(c => {
                    const isSel = c.dataset.implantId === state.selectedStarterId;
                    c.classList.toggle('is-selected', isSel);
                    const statusEl = c.lastElementChild;
                    if (statusEl) {
                        statusEl.textContent = isSel ? '✓ SELECTED' : 'Click to equip';
                        statusEl.className = `text-[10px] font-mono ${isSel ? 'text-amber-300 font-bold' : 'text-slate-500'}`;
                    }
                });
                if (window.audio && typeof window.audio.playUiClick === 'function') {
                    window.audio.playUiClick(900);
                }
            };
        });

        const btnStart = document.getElementById('btn-start-gauntlet');
        if (btnStart) {
            btnStart.onclick = async () => {
                const chosenSeed = normalizeSeed(seedInput ? seedInput.value : state.runSeed);
                const starter = state.selectedStarterId || starterChoices[0].id;
                btnStart.disabled = true;
                btnStart.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Synthesizing Floor 1...</span>';
                await startRun(chosenSeed, starter);
            };
        }

        showModalEl();
        if (window.audio && typeof window.audio.playModalOpen === 'function') {
            window.audio.playModalOpen();
        }
    }

    function buildDraftOptions() {
        const unowned = IMPLANTS.filter(imp => !hasImplant(imp.id));
        const picked = seededPick(unowned, `${state.runSeed}-DRAFT-F${state.floor}`, Math.min(3, unowned.length));
        if (picked.length < 3) {
            picked.push({
                id: 'integrity_overcharge',
                name: 'Integrity Overcharge',
                icon: 'fa-heart-pulse',
                accent: '#10b981',
                tag: 'SHIELD + SCORE',
                desc: 'Restore +1 Integrity Shield (up to 3) and inject +400 Bonus Run Score.'
            });
        }
        return picked;
    }

    function openDraftModal(nextFloor) {
        injectStyles();
        const modal = document.getElementById('modal-gauntlet');
        if (!modal) return;
        state.modalView = 'draft';
        const options = buildDraftOptions();

        modal.innerHTML = `
            <div class="gauntlet-modal-shell cyber-glass flex flex-col gap-4">
                <div class="flex items-center justify-between border-b border-cyan-500/30 pb-3">
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-cyan-600 to-emerald-500 flex items-center justify-center text-white text-xl shadow-lg border border-cyan-300/40 shrink-0">
                            <i class="fa-solid fa-microchip text-yellow-200"></i>
                        </div>
                        <div>
                            <h2 class="orbitron-font text-base sm:text-lg font-extrabold text-cyan-200">CYBER IMPLANT DRAFT</h2>
                            <p class="text-xs text-slate-400 font-mono">Floor ${state.floor} Cleared • Pick 1 Upgrade before Floor ${nextFloor} / ${MAX_FLOORS}</p>
                        </div>
                    </div>
                    <span class="gauntlet-pill text-amber-300">Score: ${state.score.toLocaleString()}</span>
                </div>

                <div id="gauntlet-draft-grid" class="gauntlet-grid-3">
                    ${options.map(imp => `
                        <button type="button" class="gauntlet-card" data-draft-id="${escapeHtml(imp.id)}">
                            <div class="flex items-center justify-between gap-2">
                                <span class="w-9 h-9 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
                                    <i class="fa-solid ${escapeHtml(imp.icon)}" style="color:${escapeHtml(imp.accent)}"></i>
                                </span>
                                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">${escapeHtml(imp.tag)}</span>
                            </div>
                            <div class="text-xs font-bold orbitron-font text-white">${escapeHtml(imp.name)}</div>
                            <div class="text-[11px] text-slate-300 leading-snug flex-1">${escapeHtml(imp.desc)}</div>
                            <div class="text-[10px] font-bold orbitron-font text-emerald-300 pt-1">INSTALL &amp; ENTER FLOOR ${nextFloor} →</div>
                        </button>
                    `).join('')}
                </div>
            </div>
        `;

        modal.querySelectorAll('#gauntlet-draft-grid .gauntlet-card').forEach(card => {
            card.onclick = async () => {
                const chosenId = card.dataset.draftId;
                modal.querySelectorAll('#gauntlet-draft-grid .gauntlet-card').forEach(c => { c.disabled = true; });
                if (chosenId === 'integrity_overcharge') {
                    state.integrity = Math.min(state.maxIntegrity, state.integrity + 1);
                    state.score += 400;
                } else if (IMPLANT_MAP[chosenId] && !hasImplant(chosenId)) {
                    state.implants.push(chosenId);
                }
                if (window.audio && typeof window.audio.playPowerUp === 'function') {
                    window.audio.playPowerUp();
                }
                closeModal();
                await loadGauntletFloor(nextFloor);
            };
        });

        showModalEl();
    }

    function openEndSummaryModal(isVictory, statsMeta = null) {
        injectStyles();
        const modal = document.getElementById('modal-gauntlet');
        if (!modal) return;
        state.modalView = isVictory ? 'victory' : 'defeat';
        state.active = false;
        renderGauntletHudStrip();

        const stats = (statsMeta && statsMeta.updated) || loadStats();
        const isNewFloor = Boolean(statsMeta && statsMeta.isNewBestFloor);
        const isNewScore = Boolean(statsMeta && statsMeta.isNewBestScore);
        const accentBorder = isVictory ? 'border-emerald-400/50' : 'border-rose-500/50';
        const iconGradient = isVictory ? 'from-emerald-500 to-cyan-500' : 'from-rose-600 to-amber-600';
        const iconClass = isVictory ? 'fa-crown text-yellow-200' : 'fa-skull-crossbones text-rose-100';
        const titleText = isVictory ? 'GAUNTLET CHAMPION!' : 'INTEGRITY DEPLETED';
        const subText = isVictory
            ? `All 10 Floors & Apex Boss Cleared on Seed [${state.runSeed}]`
            : `Operative Down on Floor ${state.floor} / ${MAX_FLOORS} • Seed [${state.runSeed}]`;

        const implantChips = state.implants.map(id => {
            const imp = IMPLANT_MAP[id];
            if (!imp) return '';
            return `<span class="gauntlet-implant-chip"><i class="fa-solid ${escapeHtml(imp.icon)}" style="color:${escapeHtml(imp.accent)}"></i> ${escapeHtml(imp.name)}</span>`;
        }).join('');

        modal.innerHTML = `
            <div class="gauntlet-modal-shell cyber-glass flex flex-col items-center text-center gap-4 ${accentBorder}">
                <div class="w-16 h-16 rounded-2xl bg-gradient-to-tr ${iconGradient} flex items-center justify-center text-white text-3xl shadow-xl border border-white/25">
                    <i class="fa-solid ${iconClass}"></i>
                </div>

                <div>
                    <h2 class="orbitron-font text-xl font-extrabold ${isVictory ? 'text-emerald-300' : 'text-rose-300'}">${titleText}</h2>
                    <p class="text-xs text-slate-300 font-mono mt-1">${escapeHtml(subText)}</p>
                </div>

                <div class="w-full grid grid-cols-3 gap-2 text-xs font-mono">
                    <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5">
                        <span class="text-[10px] text-slate-400 block">FLOOR REACHED</span>
                        <span class="text-sm font-bold text-cyan-300">${isVictory ? MAX_FLOORS : state.floor} / ${MAX_FLOORS}</span>
                        ${isNewFloor ? '<span class="block text-[9px] text-amber-300 font-bold mt-0.5">NEW BEST!</span>' : ''}
                    </div>
                    <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5">
                        <span class="text-[10px] text-slate-400 block">RUN SCORE</span>
                        <span class="text-sm font-bold text-amber-300">${state.score.toLocaleString()}</span>
                        ${isNewScore ? '<span class="block text-[9px] text-emerald-300 font-bold mt-0.5">HIGH SCORE!</span>' : ''}
                    </div>
                    <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5">
                        <span class="text-[10px] text-slate-400 block">ALL-TIME BEST</span>
                        <span class="text-sm font-bold text-emerald-300">${stats.bestFloor}/10 • ${stats.bestScore.toLocaleString()}</span>
                    </div>
                </div>

                <div class="w-full bg-slate-950/75 border border-slate-800 rounded-2xl p-3 text-left">
                    <span class="text-[10px] font-mono text-slate-400 block mb-1.5">ACTIVE CYBER IMPLANTS (${state.implants.length})</span>
                    <div class="flex flex-wrap gap-1.5">
                        ${implantChips || '<span class="text-xs text-slate-500 font-mono">None installed</span>'}
                    </div>
                </div>

                <pre id="gauntlet-share-preview" class="hidden w-full text-left bg-slate-950/95 border border-cyan-500/40 rounded-xl p-2.5 text-[10px] font-mono text-cyan-300 whitespace-pre-wrap select-all"></pre>

                <div class="w-full grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button id="btn-gauntlet-share-seed" type="button"
                        class="btn-action py-2.5 px-3 rounded-xl bg-cyan-950/90 hover:bg-cyan-900 text-cyan-200 border border-cyan-500/40 text-xs font-bold flex items-center justify-center gap-1.5">
                        <i class="fa-solid fa-share-nodes"></i>
                        <span>Share Run Seed</span>
                    </button>
                    <button id="btn-gauntlet-play-again" type="button"
                        class="btn-action py-2.5 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-600 hover:from-fuchsia-500 hover:to-rose-500 text-white border border-rose-400/50 text-xs font-bold flex items-center justify-center gap-1.5">
                        <i class="fa-solid fa-rotate-right"></i>
                        <span>Play Again</span>
                    </button>
                    <button id="btn-gauntlet-return-campaign" type="button"
                        class="btn-action py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-bold flex items-center justify-center gap-1.5">
                        <i class="fa-solid fa-house"></i>
                        <span>Return to Campaign</span>
                    </button>
                </div>
            </div>
        `;

        const btnShare = document.getElementById('btn-gauntlet-share-seed');
        const preview = document.getElementById('gauntlet-share-preview');
        if (btnShare) {
            btnShare.onclick = () => {
                const shareUrl = buildShareUrl(state.runSeed);
                const text = [
                    `⚡ CAINE CYBER GAUNTLET [${state.runSeed}]`,
                    `${isVictory ? '🏆 CHAMPION 10/10' : `💀 FLOOR ${state.floor}/10`} • Score: ${state.score.toLocaleString()}`,
                    shareUrl
                ].join('\n');
                if (preview) {
                    preview.textContent = `✓ RUN SEED READY TO SHARE\n${text}`;
                    preview.classList.remove('hidden');
                }
                if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    navigator.clipboard.writeText(shareUrl).then(() => {
                        if (preview) preview.textContent = `✓ COPIED TO CLIPBOARD\n${text}`;
                    }).catch(() => { });
                }
            };
        }

        const btnPlayAgain = document.getElementById('btn-gauntlet-play-again');
        if (btnPlayAgain) {
            btnPlayAgain.onclick = () => {
                openLaunchModal(createRunSeed());
            };
        }

        const btnReturn = document.getElementById('btn-gauntlet-return-campaign');
        if (btnReturn) {
            btnReturn.onclick = () => {
                closeModal();
                returnToCampaign();
            };
        }

        showModalEl();
        if (isVictory && window.audio && typeof window.audio.playDailyFanfare === 'function') {
            window.audio.playDailyFanfare();
        }
    }

    function returnToCampaign() {
        const game = getGame();
        state.active = false;
        state.deathTimeoutPending = false;
        renderGauntletHudStrip();
        if (game && typeof game.loadLevel === 'function') {
            game.loadLevel(game.currentLevelIndex || 0);
        }
    }

    function abandonRun() {
        if (!state.active) {
            returnToCampaign();
            return;
        }
        if (state.score > 0 || state.floor > 1) {
            recordRunEndStats(false);
        }
        returnToCampaign();
    }

    async function generateFloorData(floorNum, runSeed) {
        const cfg = getFloorConfig(floorNum);
        const floorSeed = `${runSeed}-F${cfg.floor}`;
        let levelData = null;

        if (window.LoloSolverWorkerClient && typeof window.LoloSolverWorkerClient.generateRandom === 'function') {
            try {
                levelData = await window.LoloSolverWorkerClient.generateRandom(cfg.diff, floorSeed, cfg.gridSize);
            } catch (_) {
                levelData = null;
            }
        }
        if (!levelData && window.LoloRandomGenerator && typeof window.LoloRandomGenerator.generate === 'function') {
            levelData = window.LoloRandomGenerator.generate(cfg.diff, floorSeed, cfg.gridSize);
        }

        if (levelData) {
            levelData.seed = floorSeed;
            levelData.gridSize = cfg.gridSize;
            levelData.gauntletFloor = cfg.floor;
            levelData.name = cfg.isBossChamber
                ? `Floor 10: Apex Gauntlet Boss`
                : `Gauntlet Floor ${cfg.floor}: ${cfg.label}`;
            if (cfg.isBossChamber) {
                levelData.isBossChamber = true;
            }
        }
        return { cfg, floorSeed, levelData };
    }

    async function startRun(seed, starterImplantId) {
        const cleanSeed = normalizeSeed(seed);
        const validStarter = IMPLANT_MAP[starterImplantId] ? starterImplantId : IMPLANTS[0].id;
        state.active = true;
        state.runSeed = cleanSeed;
        state.floor = 1;
        state.integrity = MAX_INTEGRITY;
        state.maxIntegrity = MAX_INTEGRITY;
        state.score = 0;
        state.implants = [validStarter];
        state.selectedStarterId = validStarter;
        state.phaseUsedThisFloor = false;
        state.aegisUsedThisFloor = false;
        state.coreMagnetUsedThisFloor = false;
        state.invulnUntil = 0;
        state.floorScored = false;
        state.deathTimeoutPending = false;
        return loadGauntletFloor(1);
    }

    async function loadGauntletFloor(floorNum) {
        const game = getGame();
        if (!game) return null;

        const token = ++state.generationToken;
        state.isGenerating = true;
        const { cfg, floorSeed, levelData } = await generateFloorData(floorNum, state.runSeed);
        state.isGenerating = false;

        if (token !== state.generationToken || !state.active) {
            return null;
        }
        if (!levelData) {
            return null;
        }

        state.floor = cfg.floor;
        state.phaseUsedThisFloor = false;
        state.aegisUsedThisFloor = false;
        state.coreMagnetUsedThisFloor = false;
        state.invulnUntil = 0;
        state.floorScored = false;
        state.deathTimeoutPending = false;

        game.currentMode = 'gauntlet';
        game.randomDifficulty = cfg.diff;
        game.randomSeed = floorSeed;
        game.activeLevelData = levelData;
        game.initLevelFromData(levelData);
        unpauseGameMaster();

        closeModal();
        game.updateHUD();
        renderGauntletHudStrip();

        if (game.particles && game.canvas && game.lolo) {
            const cellSize = game.canvas.width / (game.grid.length || cfg.gridSize);
            const cx = (game.lolo.renderX + 0.5) * cellSize;
            const cy = (game.lolo.renderY + 0.5) * cellSize;
            if (cfg.isBossChamber) {
                game.particles.floatingText(game.canvas.width / 2, 48, '⚡ APEX GAUNTLET BOSS: FLOOR 10 ⚡', '#f43f5e');
                game.particles.ripple(cx, cy, '#f43f5e');
            } else {
                game.particles.floatingText(game.canvas.width / 2, 45, `GAUNTLET FLOOR ${cfg.floor} / ${MAX_FLOORS}`, '#f472b6');
                game.particles.ripple(cx, cy, '#f472b6');
            }
        }

        return levelData;
    }

    function activateTacticalUplinkNudge(game, levelData) {
        if (!game || !game.ghost || game.currentMode !== 'gauntlet' || !hasImplant('tactical_uplink')) return;
        const opts = { mode: 'nudge', maxSteps: 3 };
        const sol = levelData && levelData.solverResult;
        if (sol && sol.solvable && Array.isArray(sol.path) && sol.path.length > 0) {
            game.ghost.applySolution(levelData, game.lolo, game.blocks, game.enemies, game.grid, sol, opts);
            return;
        }
        if (window.LoloSolverWorkerClient && typeof window.LoloSolverWorkerClient.solve === 'function' && levelData) {
            const expectedFloor = state.floor;
            const expectedSeed = game.randomSeed;
            window.LoloSolverWorkerClient.solve(levelData, 35000, 'gauntlet_uplink').then(asyncSol => {
                if (!asyncSol || !asyncSol.solvable || !asyncSol.path || asyncSol.path.length === 0) return;
                if (!state.active || game.currentMode !== 'gauntlet') return;
                if (state.floor !== expectedFloor || game.randomSeed !== expectedSeed) return;
                if (game.isDead || game.isStageCompleted) return;
                game.ghost.applySolution(levelData, game.lolo, game.blocks, game.enemies, game.grid, asyncSol, opts);
            }).catch(() => { });
        }
    }

    function wrapEngineAndHooks() {
        const GameEngine = window.GameEngine;
        if (!GameEngine || !GameEngine.prototype) return false;
        if (GameEngine.prototype.__caineGauntletWrapped) return true;
        GameEngine.prototype.__caineGauntletWrapped = true;

        const origInitLevelFromData = GameEngine.prototype.initLevelFromData;
        GameEngine.prototype.initLevelFromData = function (levelData) {
            const result = origInitLevelFromData.apply(this, arguments);
            if (this.currentMode === 'gauntlet' && state.active) {
                state.phaseUsedThisFloor = false;
                state.aegisUsedThisFloor = false;
                state.coreMagnetUsedThisFloor = false;
                state.invulnUntil = 0;
                state.floorScored = false;
                state.deathTimeoutPending = false;

                if (hasImplant('emp_capacitor') && this.lolo) {
                    this.lolo.ammo = (this.lolo.ammo || 0) + 1;
                }
                this.updateHUD();
                activateTacticalUplinkNudge(this, levelData || this.activeLevelData);
            } else {
                if (this.currentMode !== 'gauntlet' && state.active) {
                    state.active = false;
                }
                renderGauntletHudStrip();
            }
            return result;
        };

        const origMoveLolo = GameEngine.prototype.moveLolo;
        GameEngine.prototype.moveLolo = function (dx, dy) {
            if (this.currentMode !== 'gauntlet' || !state.active || this.isEditorMode || this.isSimulatingInEditor) {
                return origMoveLolo.apply(this, arguments);
            }

            const size = this.grid ? this.grid.length : 11;
            const tx = this.lolo ? this.lolo.x + dx : -1;
            const ty = this.lolo ? this.lolo.y + dy : -1;
            const inBounds = tx >= 0 && tx < size && ty >= 0 && ty < size;

            let morphedWater = false;
            if (
                inBounds &&
                !this.isDead &&
                !this.isStageCompleted &&
                (dx !== 0 || dy !== 0) &&
                hasImplant('phase_boots') &&
                !state.phaseUsedThisFloor &&
                this.grid[ty] &&
                this.grid[ty][tx] === window.TILE_WATER &&
                !this.getBlockAt(tx, ty) &&
                !this.getEnemyAt(tx, ty)
            ) {
                this.grid[ty][tx] = window.TILE_SAND;
                morphedWater = true;
            }

            let heartCells = null;
            if (hasImplant('core_magnet') && !state.coreMagnetUsedThisFloor && this.grid) {
                heartCells = new Set();
                for (let r = 0; r < size; r++) {
                    const row = this.grid[r] || [];
                    for (let c = 0; c < size; c++) {
                        if (row[c] === window.TILE_HEART) {
                            heartCells.add(`${c},${r}`);
                        }
                    }
                }
            }

            const moved = Boolean(origMoveLolo.apply(this, arguments));

            if (morphedWater) {
                if (moved) {
                    state.phaseUsedThisFloor = true;
                    if (this.particles && this.canvas) {
                        const cs = this.canvas.width / size;
                        const px = (tx + 0.5) * cs;
                        const py = (ty + 0.5) * cs;
                        this.particles.ripple(px, py, '#00f0ff');
                        this.particles.burst(px, py, '#00f0ff', 18);
                        this.particles.floatingText(px, ty * cs, 'PHASE BOOTS', '#00f0ff');
                    }
                    if (window.audio && typeof window.audio.playPortalWarp === 'function') {
                        window.audio.playPortalWarp();
                    }
                    renderGauntletHudStrip();
                } else if (this.grid[ty]) {
                    this.grid[ty][tx] = window.TILE_WATER;
                }
            }

            if (moved && heartCells && this.lolo) {
                const landKey = `${this.lolo.x},${this.lolo.y}`;
                const landedCell = this.grid[this.lolo.y] && this.grid[this.lolo.y][this.lolo.x];
                if (heartCells.has(landKey) && landedCell !== window.TILE_HEART) {
                    state.coreMagnetUsedThisFloor = true;
                    this.lolo.ammo = (this.lolo.ammo || 0) + 1;
                    if (this.particles && this.canvas) {
                        const cs = this.canvas.width / size;
                        this.particles.floatingText((this.lolo.x + 0.5) * cs, Math.max(20, this.lolo.y * cs - 14), '+1 AMMO (RESONANCE)', '#ec4899');
                    }
                    this.updateHUD();
                }
            }

            return moved;
        };

        const origKillLolo = GameEngine.prototype.killLolo;
        GameEngine.prototype.killLolo = function (killer = null) {
            if (this.currentMode !== 'gauntlet' || !state.active || this.isDead || this.isSimulatingInEditor || this.isEditorMode) {
                return origKillLolo.apply(this, arguments);
            }

            if (state.invulnUntil > Date.now()) {
                return;
            }

            if (hasImplant('aegis_plating') && !state.aegisUsedThisFloor) {
                state.aegisUsedThisFloor = true;
                state.invulnUntil = Date.now() + 1800;

                if (killer && typeof killer === 'object') {
                    killer.isVaporized = true;
                    killer.respawnTimer = 240;
                }

                const size = (this.grid && this.grid.length) || 11;
                const cs = this.canvas ? this.canvas.width / size : 40;
                if (this.particles && this.lolo) {
                    const cx = (this.lolo.x + 0.5) * cs;
                    const cy = (this.lolo.y + 0.5) * cs;
                    this.particles.burst(cx, cy, '#fbbf24', 28);
                    this.particles.ring(cx, cy, '#fbbf24', 44);
                    this.particles.floatingText(cx, this.lolo.y * cs, 'AEGIS SHIELD!', '#fbbf24');
                }
                if (this.camera && typeof this.camera.addTrauma === 'function') {
                    this.camera.addTrauma(0.35);
                }
                if (window.audio && typeof window.audio.playPowerUp === 'function') {
                    window.audio.playPowerUp();
                }
                renderGauntletHudStrip();
                return;
            }

            this.isDead = true;
            this.killer = killer;
            state.integrity = Math.max(0, state.integrity - 1);

            if (window.audio && typeof window.audio.playDeath === 'function') {
                window.audio.playDeath();
            }
            if (this.hitStop && typeof this.hitStop.trigger === 'function') {
                this.hitStop.trigger(6, '#ff0055');
            }
            if (this.camera && typeof this.camera.addTrauma === 'function') {
                this.camera.addTrauma(0.95, 8.0);
            }
            if (this.particles && this.canvas && this.lolo) {
                const size = (this.grid && this.grid.length) || 11;
                const cs = this.canvas.width / size;
                this.particles.impactDiamondSparks((this.lolo.x + 0.5) * cs, (this.lolo.y + 0.5) * cs, '#ff0055', 30, 5.5);
            }

            renderGauntletHudStrip();

            if (!state.deathTimeoutPending) {
                state.deathTimeoutPending = true;
                const runSeedAtDeath = state.runSeed;
                const floorAtDeath = state.floor;
                setTimeout(() => {
                    state.deathTimeoutPending = false;
                    if (this.currentMode !== 'gauntlet' || state.runSeed !== runSeedAtDeath || state.floor !== floorAtDeath) {
                        return;
                    }
                    if (state.integrity > 0 && this.activeLevelData) {
                        this.initLevelFromData(this.activeLevelData);
                    } else {
                        const statsMeta = recordRunEndStats(false);
                        openEndSummaryModal(false, statsMeta);
                    }
                }, 1200);
            }
        };

        const origUpdateHUD = GameEngine.prototype.updateHUD;
        GameEngine.prototype.updateHUD = function () {
            const res = origUpdateHUD.apply(this, arguments);
            if (this.currentMode === 'gauntlet' && state.active) {
                const cfg = getFloorConfig(state.floor);
                const lvlNumEl = document.getElementById('hud-level-num');
                if (lvlNumEl) {
                    lvlNumEl.innerText = `G-${state.floor}`;
                }

                const modeBadge = document.getElementById('intel-mode-badge');
                if (modeBadge) {
                    modeBadge.innerText = 'CYBER GAUNTLET';
                    modeBadge.className = 'bg-rose-950 text-rose-300 border border-rose-500/40 text-[10px] font-bold px-2 py-0.5 rounded-md orbitron-font';
                }

                const stageNameEl = document.getElementById('intel-stage-name');
                if (stageNameEl) {
                    stageNameEl.innerText = `Floor ${state.floor} / ${MAX_FLOORS}`;
                }

                const sectorNameEl = document.getElementById('intel-sector-name');
                if (sectorNameEl) {
                    sectorNameEl.innerText = state.runSeed;
                    sectorNameEl.className = 'font-bold text-rose-400 orbitron-font text-[11px]';
                }

                const diffEl = document.getElementById('intel-difficulty');
                if (diffEl) {
                    diffEl.innerText = cfg.diff.charAt(0).toUpperCase() + cfg.diff.slice(1);
                    diffEl.className = cfg.diff === 'easy'
                        ? 'font-bold text-emerald-400'
                        : cfg.diff === 'medium'
                            ? 'font-bold text-amber-400'
                            : 'font-bold text-pink-400';
                }
            }
            renderGauntletHudStrip();
            return res;
        };

        const origRenderCurrentFrame = GameEngine.prototype.renderCurrentFrame;
        if (typeof origRenderCurrentFrame === 'function') {
            GameEngine.prototype.renderCurrentFrame = function (cellSize, boardSize) {
                const res = origRenderCurrentFrame.apply(this, arguments);
                if (this.currentMode === 'gauntlet' && state.active && !this.isEditorMode && state.invulnUntil > Date.now() && this.ctx && this.lolo) {
                    const ctx = this.ctx;
                    const cx = (this.lolo.renderX + 0.5) * cellSize;
                    const cy = (this.lolo.renderY + 0.5) * cellSize;
                    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.02);
                    ctx.save();
                    ctx.strokeStyle = `rgba(251, 191, 36, ${0.45 + pulse * 0.45})`;
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.arc(cx, cy, cellSize * (0.44 + pulse * 0.06), 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
                return res;
            };
        }

        return true;
    }

    function advanceAfterGauntletVictory() {
        if (typeof window.hideModal === 'function') {
            const g = getGame();
            if (g) g.isStageCompleted = false;
            window.hideModal('modal-victory-random');
        }
        if (state.floor >= MAX_FLOORS) {
            const statsMeta = recordRunEndStats(true);
            openEndSummaryModal(true, statsMeta);
        } else if (DRAFT_FLOORS.has(state.floor)) {
            openDraftModal(state.floor + 1);
        } else {
            loadGauntletFloor(state.floor + 1);
        }
    }

    function wrapWindowVictoryHooks() {
        if (typeof window.showVictoryModal === 'function' && !window.showVictoryModal.__caineGauntletWrapped) {
            const origShowVictory = window.showVictoryModal;
            const wrappedShowVictory = function (gameInstance) {
                const res = origShowVictory.apply(this, arguments);
                if (!gameInstance || gameInstance.currentMode !== 'gauntlet' || !state.active) {
                    return res;
                }

                const cfg = getFloorConfig(state.floor);
                const lvl = gameInstance.activeLevelData || {};
                const baseOptimal = (lvl.solverResult && lvl.solverResult.moves) ? lvl.solverResult.moves : (gameInstance.movesCount || 15);
                const chronoBonus = hasImplant('chrono_stabilizer') ? 3 : 0;
                const effectivePar = baseOptimal + chronoBonus;
                const playerMoves = gameInstance.movesCount || 0;
                const stars = playerMoves <= effectivePar + 2 ? 3 : (playerMoves <= Math.ceil(effectivePar * 1.5) ? 2 : 1);

                if (!state.floorScored) {
                    state.floorScored = true;
                    const bossBonus = cfg.isBossChamber ? 500 : 0;
                    const parBonus = Math.max(0, effectivePar - playerMoves) * 40;
                    const floorScore = state.floor * 250 + stars * 150 + parBonus + state.integrity * 50 + bossBonus;
                    state.score += floorScore;
                    renderGauntletHudStrip();
                }

                const subtitle = document.getElementById('victory-random-subtitle');
                if (subtitle) {
                    subtitle.innerText = cfg.isBossChamber
                        ? `Apex Gauntlet Boss (Floor 10 / 10) Cleared!`
                        : `Cyber Gauntlet Floor ${state.floor} / ${MAX_FLOORS} Cleared!`;
                }

                const optMovesEl = document.getElementById('victory-optimal-moves');
                if (optMovesEl) {
                    optMovesEl.innerText = chronoBonus > 0 ? `${effectivePar} (+3 Chrono)` : String(effectivePar);
                }

                const starEls = [
                    document.getElementById('victory-star-1'),
                    document.getElementById('victory-star-2'),
                    document.getElementById('victory-star-3')
                ];
                starEls.forEach((el, idx) => {
                    if (!el) return;
                    el.className = stars >= idx + 1
                        ? 'fa-solid fa-star text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                        : 'fa-regular fa-star text-slate-600';
                });

                const ratingText = document.getElementById('victory-rating-text');
                if (ratingText) {
                    if (stars === 3) ratingText.innerText = '★★★ GOLD CYBER MASTER ★★★';
                    else if (stars === 2) ratingText.innerText = '★★☆ SILVER OPERATIVE ★★☆';
                    else ratingText.innerText = '★☆☆ BRONZE RECON CLEAR ★☆☆';
                }

                const btnNext = document.getElementById('btn-victory-next-random');
                if (btnNext) {
                    if (state.floor >= MAX_FLOORS) {
                        btnNext.innerHTML = '<i class="fa-solid fa-crown"></i> CLAIM GAUNTLET VICTORY';
                    } else if (DRAFT_FLOORS.has(state.floor)) {
                        btnNext.innerHTML = `<i class="fa-solid fa-microchip"></i> DRAFT CYBER IMPLANT (FLOOR ${state.floor + 1})`;
                    } else {
                        btnNext.innerHTML = `<i class="fa-solid fa-forward-step"></i> ADVANCE TO FLOOR ${state.floor + 1}`;
                    }
                    btnNext.onclick = () => advanceAfterGauntletVictory();
                }

                const btnReplay = document.getElementById('btn-victory-replay-random');
                if (btnReplay) {
                    btnReplay.onclick = () => {
                        gameInstance.isStageCompleted = false;
                        if (typeof window.hideModal === 'function') window.hideModal('modal-victory-random');
                        if (gameInstance.activeLevelData) {
                            gameInstance.initLevelFromData(gameInstance.activeLevelData);
                        }
                    };
                }

                const btnReturn = document.getElementById('btn-victory-return-campaign');
                if (btnReturn) {
                    btnReturn.onclick = () => {
                        gameInstance.isStageCompleted = false;
                        if (typeof window.hideModal === 'function') window.hideModal('modal-victory-random');
                        abandonRun();
                    };
                }

                return res;
            };
            wrappedShowVictory.__caineGauntletWrapped = true;
            window.showVictoryModal = wrappedShowVictory;
        }

        if (typeof window.handleVictoryClose === 'function' && !window.handleVictoryClose.__caineGauntletWrapped) {
            const origHandleVictoryClose = window.handleVictoryClose;
            const wrappedHandleVictoryClose = function () {
                const game = getGame();
                if (game && game.currentMode === 'gauntlet' && state.active) {
                    game.isStageCompleted = false;
                    advanceAfterGauntletVictory();
                    return;
                }
                return origHandleVictoryClose.apply(this, arguments);
            };
            wrappedHandleVictoryClose.__caineGauntletWrapped = true;
            window.handleVictoryClose = wrappedHandleVictoryClose;
        }

        if (typeof window.isAnyModalOpen === 'function' && !window.isAnyModalOpen.__caineGauntletWrapped) {
            const origIsAnyModalOpen = window.isAnyModalOpen;
            const wrappedIsAnyModalOpen = function () {
                const gm = document.getElementById('modal-gauntlet');
                if (gm && gm.open) return true;
                return origIsAnyModalOpen.apply(this, arguments);
            };
            wrappedIsAnyModalOpen.__caineGauntletWrapped = true;
            window.isAnyModalOpen = wrappedIsAnyModalOpen;
        }

        if (typeof window.hideAllModals === 'function' && !window.hideAllModals.__caineGauntletWrapped) {
            const origHideAllModals = window.hideAllModals;
            const wrappedHideAllModals = function () {
                const res = origHideAllModals.apply(this, arguments);
                closeModal();
                return res;
            };
            wrappedHideAllModals.__caineGauntletWrapped = true;
            window.hideAllModals = wrappedHideAllModals;
        }
    }

    function bindUiAndKeys() {
        if (window.__caineGauntletUiBound) return;
        window.__caineGauntletUiBound = true;

        const btnOpen = document.getElementById('btn-gauntlet-modal');
        if (btnOpen) {
            btnOpen.addEventListener('click', (e) => {
                e.preventDefault();
                openLaunchModal();
                if (typeof btnOpen.blur === 'function') btnOpen.blur();
            });
        }

        // Capture-phase key guard:
        // 1. Block game hotkeys behind open #modal-gauntlet
        // 2. Keep R and Enter from dropping out of Gauntlet mode into Campaign
        // 3. Open Gauntlet on 'K' when no modal, input, or editor is open (never bind 'X')
        window.addEventListener('keydown', (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            const modal = document.getElementById('modal-gauntlet');
            const isGauntletOpen = Boolean(modal && (modal.open || modal.hasAttribute('open')));
            const activeEl = document.activeElement;
            const tag = activeEl ? activeEl.tagName.toLowerCase() : '';
            const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || (activeEl && activeEl.isContentEditable);

            if (isGauntletOpen) {
                if (e.key === 'Escape') {
                    // During draft/end summary on <dialog>, allow Escape close cleanly
                    return;
                }
                if (!isTyping) {
                    const allowedInDialog = e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && tag === 'button');
                    if (!allowedInDialog) {
                        e.stopImmediatePropagation();
                    }
                } else if (e.key !== 'Enter') {
                    e.stopImmediatePropagation();
                }
                return;
            }

            if (isTyping) return;
            const game = getGame();
            const anyModalOpen = typeof window.isAnyModalOpen === 'function' && window.isAnyModalOpen();

            if (game && game.currentMode === 'gauntlet' && state.active && !anyModalOpen && !game.isEditorMode) {
                if (e.key === 'r' || e.key === 'R') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    if (game.activeLevelData) {
                        game.initLevelFromData(game.activeLevelData);
                    }
                    return;
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }
            }

            if ((e.key === 'k' || e.key === 'K') && !anyModalOpen && !(game && game.isEditorMode)) {
                e.preventDefault();
                e.stopImmediatePropagation();
                openLaunchModal();
            }
        }, true);

        // Protect Reset button in Gauntlet mode from returning to Campaign
        const btnReset = document.getElementById('btn-reset');
        if (btnReset) {
            btnReset.addEventListener('click', (e) => {
                const game = getGame();
                if (game && game.currentMode === 'gauntlet' && state.active && game.activeLevelData) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    game.initLevelFromData(game.activeLevelData);
                    if (typeof btnReset.blur === 'function') btnReset.blur();
                }
            }, true);
        }
    }

    function handleBootUrlParams() {
        if (window.__caineGauntletBootParamHandled) return;
        window.__caineGauntletBootParamHandled = true;
        try {
            const params = new URLSearchParams(window.location.search || '');
            const gauntletParam = params.get('gauntlet');
            if (gauntletParam !== null) {
                const seed = (gauntletParam === '' || gauntletParam === '1' || gauntletParam === 'true')
                    ? createRunSeed()
                    : normalizeSeed(gauntletParam);
                setTimeout(() => openLaunchModal(seed), 120);
            }
        } catch (_) { }
    }

    function bootstrap() {
        injectStyles();
        const wrapped = wrapEngineAndHooks();
        wrapWindowVictoryHooks();
        bindUiAndKeys();
        handleBootUrlParams();
        return wrapped;
    }

    if (!bootstrap()) {
        document.addEventListener('DOMContentLoaded', () => {
            bootstrap();
        }, { once: true });
    }

    window.CaineGauntlet = {
        IMPLANTS,
        FLOOR_SCHEDULE,
        STORAGE_KEY,
        getState: () => ({ ...state, implants: [...state.implants] }),
        getStats: loadStats,
        saveStats,
        getFloorConfig,
        openLaunchModal,
        openModal: openLaunchModal,
        closeModal,
        startRun,
        loadFloor: loadGauntletFloor,
        abandonRun,
        hasImplant,
        buildShareUrl
    };
})();
