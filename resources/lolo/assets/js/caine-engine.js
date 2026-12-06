
/* === Async Web Worker Client for Non-Blocking BFS Solve & Random Synthesis === */
const LoloSolverWorkerClient = (() => {
    let worker = null;
    let workerFailed = false;
    let nextId = 1;
    const pending = new Map();

    function runMainThreadFallback(type, payload) {
        if (type === 'solve') {
            return LoloMathSolver.solve(payload.levelData, payload.maxStates || 75000);
        }
        if (type === 'generateRandom') {
            return LoloRandomGenerator.generate(
                payload.difficulty, payload.seed, payload.gridSize, null, payload.options
            );
        }
        return null;
    }

    function getWorker() {
        if (workerFailed) return null;
        if (worker) return worker;
        if (typeof Worker === 'undefined') return null;
        if (typeof window !== 'undefined' && window.location && !/^https?:$/i.test(window.location.protocol || '')) {
            return null;
        }
        try {
            worker = new Worker('assets/js/caine-solver-worker.js');
            worker.onmessage = (ev) => {
                const { id, ok, result, error } = ev.data || {};
                const entry = pending.get(id);
                if (!entry) return;
                pending.delete(id);
                if (ok) entry.resolve(result);
                else entry.reject(new Error(error || 'Worker failure'));
            };
            worker.onerror = () => {
                workerFailed = true;
                for (const [, entry] of pending) {
                    entry.reject(new Error('Worker crashed'));
                }
                pending.clear();
                worker = null;
            };
            return worker;
        } catch (err) {
            workerFailed = true;
            return null;
        }
    }

    function call(type, payload, latestTag = null) {
        if (latestTag) {
            for (const [, p] of pending) {
                if (p.tag === latestTag) {
                    p.cancelled = true;
                }
            }
        }
        const w = getWorker();
        if (!w) {
            return Promise.resolve().then(() => runMainThreadFallback(type, payload));
        }
        const id = nextId++;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject, tag: latestTag });
            try {
                w.postMessage({ id, type, payload });
            } catch (postErr) {
                pending.delete(id);
                reject(postErr);
            }
        }).catch(() => runMainThreadFallback(type, payload));
    }

    return {
        solve(levelData, maxStates = 75000, tag = 'solve') {
            return call('solve', { levelData, maxStates }, tag);
        },
        generateRandom(difficulty, seed, gridSize, options = {}, tag = 'gen') {
            return call('generateRandom', { difficulty, seed, gridSize, options }, tag);
        }
    };
})();
window.LoloSolverWorkerClient = LoloSolverWorkerClient;

function encodeCaineStageData(stageObj) {
    const compact = {
        v: 1,
        n: String(stageObj.name || 'Shared Cyber Chamber').slice(0, 48),
        s: stageObj.grid ? stageObj.grid.length : (stageObj.gridSize || 11),
        g: (stageObj.grid || []).flat(),
        l: { x: stageObj.lolo ? stageObj.lolo.x : 5, y: stageObj.lolo ? stageObj.lolo.y : 9 },
        b: (stageObj.blocks || []).map(b => ({ x: b.x, y: b.y, t: b.type || BLOCK_ALLOY, d: b.dir })),
        e: (stageObj.enemies || []).map(e => ({
            t: e.type, x: e.x, y: e.y, d: e.dir || 'down',
            ds: e.dirs && e.dirs.length ? e.dirs : undefined,
            ax: e.axis, rg: e.range
        }))
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCaineStageData(token) {
    let b64 = String(token || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || !Array.isArray(parsed.g)) throw new Error('Invalid customData payload');
    const size = Math.min(31, Math.max(9, Number(parsed.s) || Math.round(Math.sqrt(parsed.g.length)) || 11));
    const grid = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) {
            row.push(Number(parsed.g[r * size + c]) || 0);
        }
        grid.push(row);
    }
    const level = {
        id: 'shared_custom',
        name: parsed.n || 'Shared Custom Chamber',
        gridSize: size,
        grid,
        lolo: parsed.l ? { x: parsed.l.x, y: parsed.l.y } : { x: Math.floor(size / 2), y: size - 2 },
        blocks: (parsed.b || []).map(b => ({ x: b.x, y: b.y, type: b.t || b.type || BLOCK_ALLOY, dir: b.d || b.dir })),
        enemies: (parsed.e || []).map(e => ({
            type: e.t || e.type || 'snake', x: e.x, y: e.y,
            dir: e.d || e.dir || 'down', dirs: e.ds || e.dirs,
            axis: e.ax || e.axis, range: e.rg || e.range
        }))
    };
    return sanitizeLevelEntities(level);
}
window.encodeCaineStageData = encodeCaineStageData;
window.decodeCaineStageData = decodeCaineStageData;
        const SECTORS_DATA = [
            {
                id: 1,
                code: 'ALPHA',
                name: 'Sub-Grid Outskirts',
                theme: 'cyan',
                startStage: 1,
                endStage: 20,
                bossStage: 20,
                bossName: 'Dragon Mech Prime',
                bossIcon: 'fa-dragon',
                desc: 'Industrial power conduit hubs guarded by heavy Serpent Mechs and cardinal laser sentries.',
                mechanics: 'Alloy Push-Blocks • Bio-Eggs • Cardinal Crossfire',
                borderClass: 'border-cyan-500/40',
                activeBorderClass: 'border-cyan-400 ring-2 ring-cyan-500/50 shadow-cyan-500/30',
                badgeBg: 'bg-cyan-950 text-cyan-400 border-cyan-500/40',
                gradient: 'from-slate-950 to-cyan-950/40',
                textColor: 'text-cyan-400',
                accentColor: '#00f0ff',
                btnGradient: 'from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
            },
            {
                id: 2,
                code: 'BETA',
                name: 'Neon Megacity',
                theme: 'purple',
                startStage: 21,
                endStage: 40,
                bossStage: 40,
                bossName: 'Prism Overlord',
                bossIcon: 'fa-arrows-split-up-and-left',
                desc: 'High-density skyscraper laser matrices, 90° optical reflectors, and diagonal sentries.',
                mechanics: 'Optical 90° Prisms • Diagonal ✕ Lasers • Mag-Lev Ice',
                borderClass: 'border-purple-500/40',
                activeBorderClass: 'border-purple-400 ring-2 ring-purple-500/50 shadow-purple-500/30',
                badgeBg: 'bg-purple-950 text-purple-400 border-purple-500/40',
                gradient: 'from-slate-950 to-purple-950/40',
                textColor: 'text-purple-400',
                accentColor: '#c084fc',
                btnGradient: 'from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white'
            },
            {
                id: 3,
                code: 'GAMMA',
                name: 'Cryo-Data Vaults',
                theme: 'sky',
                startStage: 41,
                endStage: 60,
                bossStage: 60,
                bossName: 'Vortex Colossus',
                bossIcon: 'fa-water',
                desc: 'Sub-zero data vaults with frictionless ice tracks, vortex traps, and plasma demolition bombs.',
                mechanics: 'Mag-Lev Ice • Plasma Bombs • Suction Vortexes',
                borderClass: 'border-sky-500/40',
                activeBorderClass: 'border-sky-400 ring-2 ring-sky-500/50 shadow-sky-500/30',
                badgeBg: 'bg-sky-950 text-sky-400 border-sky-500/40',
                gradient: 'from-slate-950 to-sky-950/40',
                textColor: 'text-sky-400',
                accentColor: '#38bdf8',
                btnGradient: 'from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 text-white'
            },
            {
                id: 4,
                code: 'DELTA',
                name: 'Orbital Spire',
                theme: 'amber',
                startStage: 61,
                endStage: 80,
                bossStage: 80,
                bossName: 'Omni Fortress',
                bossIcon: 'fa-star',
                desc: 'Automated 360° omni-sentries, EMP leeper drones, and rapid continuous patrol sentinels.',
                mechanics: 'Omni 360° Lasers • Don Medusa Loops • EMP Leepers',
                borderClass: 'border-amber-500/40',
                activeBorderClass: 'border-amber-400 ring-2 ring-amber-500/50 shadow-amber-500/30',
                badgeBg: 'bg-amber-950 text-amber-400 border-amber-500/40',
                gradient: 'from-slate-950 to-amber-950/40',
                textColor: 'text-amber-400',
                accentColor: '#fbbf24',
                btnGradient: 'from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white'
            },
            {
                id: 5,
                code: 'OMEGA',
                name: 'Quantum Nexus',
                theme: 'rose',
                startStage: 81,
                endStage: 100,
                bossStage: 100,
                bossName: 'Chrono Singularity',
                bossIcon: 'fa-atom',
                desc: 'Hyper-dimensional AI mainframe with paired quantum wormhole portals, hydraulic bruisers, and 19×19 arenas.',
                mechanics: 'Quantum Portals • Hydraulic Golems • 19×19 Colosseum',
                borderClass: 'border-rose-500/50',
                activeBorderClass: 'border-rose-400 ring-2 ring-rose-500/50 shadow-rose-500/30',
                badgeBg: 'bg-rose-950 text-rose-400 border-rose-500/40',
                gradient: 'from-slate-950 to-rose-950/40',
                textColor: 'text-rose-400',
                accentColor: '#f43f5e',
                btnGradient: 'from-rose-600 via-pink-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white'
            }
        ];

        function getSectorForStage(stageNum) {
            const num = Math.max(1, Math.min(100, stageNum || 1));
            const idx = Math.min(4, Math.floor((num - 1) / 20));
            return SECTORS_DATA[idx];
        }

        /* Cyberpunk Narrative Lore Briefing Matrix across 6 Security Tiers */
        const SECTOR_LORE = {
            1: {
                tier: 'SECURITY TIER 1 • SECTOR ALPHA',
                title: 'NEURAL INFILTRATION HUB',
                threat: 'STANDARD',
                mechanics: 'Push-Blocks • Laser Avoidance • Core Extraction',
                briefing: 'Operative Caine, welcome to the Syndicate Grid. Automated Cardinal Sentries patrol this perimeter with instant kill-on-sight laser optics. Shove Alloy push-blocks into active crossfires to create safe transit corridors, extract all cybernetic Energy Cores to decrypt the Data Chest, and reach the extraction gateway.'
            },
            11: {
                tier: 'SECURITY TIER 2 • SECTOR BETA',
                title: 'SUB-SURFACE COOLANT CANAL',
                threat: 'ELEVATED',
                mechanics: 'Bio-Eggs • Plasma Water Crossing • Leeper Nanobots',
                briefing: 'Warning: Lethal superheated coolant streams bisect this sector. Neutralize Serpent Drones with your blaster to collapse them into Bio-Eggs, then shove them into plasma channels to bridge crossings. Beware of EMP Leeper nanobots: they will pursue you relentlessly and solidify into impassable barriers.'
            },
            21: {
                tier: 'SECURITY TIER 3 • SECTOR GAMMA',
                title: 'PRISM OPTICAL DEFLECTION LAB',
                threat: 'HIGH',
                mechanics: 'Optical 90° Prisms • Diagonal Medusas • Mag-Lev Ice',
                briefing: 'Intrusion alert: The optical research wing is armed with 90° Prism Reflectors and Diagonal Sentries (Medusa-X). Align mirror angles to redirect lethal laser vectors away from extraction gateways. Frictionless Mag-Lev tracks will accelerate blocks across rooms.'
            },
            41: {
                tier: 'SECURITY TIER 4 • SECTOR DELTA',
                title: 'HIGH-DENSITY SENTRY MATRIX',
                threat: 'SEVERE',
                mechanics: 'Don Medusa Patrols • Plasma Bombs • Phasing Barriers',
                briefing: 'Active Patrol Sentinels (Don Medusa) are mobile and continuously sweep corridors. Detonate Plasma Bombs to blast through cracked security walls and eradicate hostile threats in a 3x3 blast radius. Phasing Holo-Barriers will allow lasers through while blocking physical passage.'
            },
            61: {
                tier: 'SECURITY TIER 5 • SECTOR EPSILON',
                title: 'QUANTUM SINGULARITY CHAMBERS',
                threat: 'EXTREME',
                mechanics: 'Quantum Portals • Awakening Skulls • Multi-Directional Turrets',
                briefing: 'Quantum wormholes Alpha and Beta connect distant security wings. When all Energy Cores are gathered, Slumbering Skull Mechs will awaken and charge at maximum velocity. Calculate your escape trajectory before picking up the final core.'
            },
            81: {
                tier: 'SECURITY TIER 6 • APEX CYBER FORTRESS',
                title: 'THE CORE OVERLORD MAINFRAME',
                threat: 'APEX MAXIMUM',
                mechanics: 'Omni 360° Sentries • Hydraulic Golems • 19×19 Grandmaster Chambers',
                briefing: 'You have penetrated the deepest sanctum of the Syndicate Core. Omni Sentries fire 360° across all 8 vectors. Hydraulic Golems will violently shove you into hazards. Only flawless mathematical precision and perfect block positioning will allow you to claim all 300 Campaign Stars.'
            }
        };

        /* Daily Hack Manager (Deterministic Daily Solvable Seed & Streak Engine) */
        class DailyHackManager {
            static getTodayUTCString() {
                const now = new Date();
                const y = now.getUTCFullYear();
                const m = String(now.getUTCMonth() + 1).padStart(2, '0');
                const d = String(now.getUTCDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
            }

            static getDailySeed(dateStr = null) {
                const ds = dateStr || this.getTodayUTCString();
                const clean = ds.replace(/-/g, '');
                return `DAILY-${clean}`;
            }

            static getDailyGridSize(dateStr = null) {
                const ds = dateStr || this.getTodayUTCString();
                const day = new Date(`${ds}T00:00:00Z`).getUTCDay();
                if (day === 0) return 15; // Sunday Apex
                if (day === 6) return 13; // Saturday
                return 11; // Weekdays
            }

            static getStreak() {
                const data = this.loadData();
                return data.streak || 0;
            }

            static getBestStreak() {
                const data = this.loadData();
                return data.bestStreak || 0;
            }

            static loadData() {
                try {
                    const raw = localStorage.getItem('lolo_cyber_daily_data');
                    if (raw) return JSON.parse(raw);
                } catch (e) { }
                return {
                    streak: 0,
                    bestStreak: 0,
                    lastCompletedDate: '',
                    totalClears: 0,
                    history: {}
                };
            }

            static saveData(data) {
                try {
                    localStorage.setItem('lolo_cyber_daily_data', JSON.stringify(data));
                } catch (e) { }
            }

            static isCompletedToday() {
                const data = this.loadData();
                return data.lastCompletedDate === this.getTodayUTCString();
            }

            static recordDailyClear(playerMoves, optimalMoves, stars, elapsedMs) {
                const today = this.getTodayUTCString();
                const data = this.loadData();

                if (data.lastCompletedDate !== today) {
                    const now = new Date();
                    const yest = new Date(now.getTime() - 86400000);
                    const yestStr = `${yest.getUTCFullYear()}-${String(yest.getUTCMonth() + 1).padStart(2, '0')}-${String(yest.getUTCDate()).padStart(2, '0')}`;

                    if (data.lastCompletedDate === yestStr) {
                        data.streak = (data.streak || 0) + 1;
                    } else {
                        data.streak = 1;
                    }

                    data.bestStreak = Math.max(data.bestStreak || 0, data.streak);
                    data.totalClears = (data.totalClears || 0) + 1;
                    data.lastCompletedDate = today;
                }

                data.history[today] = {
                    moves: playerMoves,
                    optimal: optimalMoves,
                    stars: stars,
                    elapsedMs: elapsedMs,
                    timestamp: Date.now()
                };

                this.saveData(data);
                this.updateUI();

                if (typeof achievements !== 'undefined' && achievements) {
                    achievements.unlock('daily_first');
                    if (data.streak >= 3) achievements.unlock('daily_streak_3');
                    if (data.streak >= 7) achievements.unlock('daily_streak_7');
                }

                return data;
            }

            static renderModalUI() {
                this.updateUI();
            }

            static updateUI() {
                const data = this.loadData();
                const today = this.getTodayUTCString();
                const isDone = data.lastCompletedDate === today;

                const streakBadge = document.getElementById('header-daily-streak');
                if (streakBadge) {
                    streakBadge.innerText = `${data.streak || 0}🔥`;
                }

                const streakCountEl = document.getElementById('daily-streak-count');
                if (streakCountEl) streakCountEl.innerText = `${data.streak || 0} 🔥`;

                const bestStreakEl = document.getElementById('daily-best-streak');
                if (bestStreakEl) bestStreakEl.innerText = `${data.bestStreak || 0} ⚡`;

                const totalClearsEl = document.getElementById('daily-total-clears');
                if (totalClearsEl) totalClearsEl.innerText = `${data.totalClears || 0} 🏆`;

                const dateEl = document.getElementById('daily-date-display');
                if (dateEl) dateEl.innerText = `UTC Date: ${today}`;

                const seedLabel = document.getElementById('daily-seed-label');
                if (seedLabel) seedLabel.innerText = this.getDailySeed();

                const gridLabel = document.getElementById('daily-grid-scale-label');
                if (gridLabel) {
                    const gs = this.getDailyGridSize();
                    gridLabel.innerText = `${gs} × ${gs} Adaptive Grid`;
                }

                const statusBadge = document.getElementById('daily-status-badge');
                if (statusBadge) {
                    statusBadge.innerText = isDone ? 'COMPLETED' : 'READY';
                    statusBadge.className = isDone
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold px-2 py-0.5 rounded-full orbitron-font'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-2 py-0.5 rounded-full orbitron-font animate-pulse';
                }

                const launchBtnText = document.getElementById('btn-launch-daily-text');
                if (launchBtnText) {
                    launchBtnText.innerText = isDone ? "REPLAY TODAY'S PROTOCOL" : "INFILTRATE TODAY'S PROTOCOL";
                }

                const calGrid = document.getElementById('daily-week-calendar');
                if (calGrid) {
                    calGrid.innerHTML = '';
                    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                    for (let i = 6; i >= 0; i--) {
                        const d = new Date(Date.now() - i * 86400000);
                        const dStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
                        const isDayDone = !!(data.history && data.history[dStr]);
                        const isCurrent = dStr === today;
                        const dayCol = document.createElement('div');
                        dayCol.className = `p-1.5 rounded-xl border flex flex-col items-center gap-1 ${isDayDone
                            ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                            : isCurrent
                                ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                                : 'bg-slate-900/60 border-slate-800 text-slate-500'
                            }`;
                        dayCol.innerHTML = `
                            <span class="text-[9px] font-bold uppercase">${dayNames[d.getUTCDay()]}</span>
                            <span class="text-[11px] font-mono font-bold">${d.getUTCDate()}</span>
                            <i class="fa-solid ${isDayDone ? 'fa-check text-emerald-400' : isCurrent ? 'fa-fire text-amber-400 animate-pulse' : 'fa-circle text-slate-700 text-[6px]'}"></i>
                        `;
                        dayCol.style.cursor = 'pointer';
                        dayCol.title = `Click to infiltrate protocol for ${dStr}`;
                        dayCol.onclick = () => {
                            if (typeof window.hideModal === 'function') {
                                window.hideModal('modal-daily-hack');
                            }
                            if (window.game) {
                                window.game.loadDailyLevel(dStr);
                                if (audio && audio.playWarp) audio.playWarp();
                                if (window.game.particles) {
                                    const cellSize = window.game.canvas.width / (window.game.grid.length || GRID_SIZE);
                                    const cx = (window.game.lolo.renderX + 0.5) * cellSize;
                                    const cy = (window.game.lolo.renderY + 0.5) * cellSize;
                                    window.game.particles.floatingText(window.game.canvas.width / 2, 45, `DAILY [${dStr}] LOADED`, '#f59e0b');
                                    window.game.particles.ripple(cx, cy, '#f59e0b');
                                }
                            }
                            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                document.activeElement.blur();
                            }
                        };
                        calGrid.appendChild(dayCol);
                    }
                }
            }
        }

        /* Cyber Achievement Matrix Engine */
        class CyberAchievementEngine {
            constructor() {
                this.achievements = [
                    // Category: Progression
                    { id: 'first_clear', cat: 'progression', icon: 'fa-shield-halved', title: 'First Infiltration', desc: 'Clear Stage 1 of the Campaign.', reward: 'Cyber Novice' },
                    { id: 'sector_10', cat: 'progression', icon: 'fa-microchip', title: 'Sub-Surface Vanguard', desc: 'Clear Stage 10 of the Campaign.', reward: 'Grid Infiltrator' },
                    { id: 'sector_25', cat: 'progression', icon: 'fa-network-wired', title: 'Optical Operative', desc: 'Clear Stage 25 of the Campaign.', reward: 'Optical Specialist' },
                    { id: 'sector_50', cat: 'progression', icon: 'fa-server', title: 'Matrix Penetrator', desc: 'Clear Stage 50 of the Campaign.', reward: 'Matrix Veteran' },
                    { id: 'sector_75', cat: 'progression', icon: 'fa-satellite-dish', title: 'Cyber Commando', desc: 'Clear Stage 75 of the Campaign.', reward: 'Cyber Commando' },
                    { id: 'sector_100', cat: 'progression', icon: 'fa-crown', title: 'Apex Grandmaster', desc: 'Complete all 100 Campaign Stages.', reward: 'Grandmaster' },

                    // Category: Mastery & Par
                    { id: 'stars_25', cat: 'mastery', icon: 'fa-star', title: 'Gold Collector', desc: 'Earn 25 Gold Stars in the Campaign.', reward: 'Star Hunter' },
                    { id: 'stars_50', cat: 'mastery', icon: 'fa-award', title: 'Gold Connoisseur', desc: 'Earn 50 Gold Stars in the Campaign.', reward: 'Star Virtuoso' },
                    { id: 'stars_100', cat: 'mastery', icon: 'fa-medal', title: 'Star Specialist', desc: 'Earn 100 Gold Stars in the Campaign.', reward: 'Sector Master' },
                    { id: 'stars_300', cat: 'mastery', icon: 'fa-gem', title: 'Grid Perfectionist', desc: 'Earn all 300 Stars across 100 Stages.', reward: 'Grid Deity' },
                    { id: 'par_beat', cat: 'mastery', icon: 'fa-bolt', title: 'Zero-Waste Virtuoso', desc: 'Clear any stage matching or beating the A* par move estimate.', reward: 'Math Wizard' },
                    { id: 'perfect_10', cat: 'mastery', icon: 'fa-chess-knight', title: 'Optimal Strategist', desc: 'Earn 3-Star Gold ratings on 10 stages.', reward: 'Grand Tactician' },

                    // Category: Tactics & Combat
                    { id: 'laser_weaver', cat: 'tactics', icon: 'fa-arrows-split-up-and-left', title: 'Laser Weaver', desc: 'Deflect an active laser through a Reflector Prism.', reward: 'Optics Master' },
                    { id: 'laser_multi', cat: 'tactics', icon: 'fa-burst', title: 'Prism Overdrive', desc: 'Deflect a single laser beam 3 or more times.', reward: 'Beam Architect' },
                    { id: 'bomb_maestro', cat: 'tactics', icon: 'fa-bomb', title: 'Demolition Specialist', desc: 'Eliminate a hostile or cracked wall with a Plasma Bomb.', reward: 'Bomb Tech' },
                    { id: 'egg_ferry', cat: 'tactics', icon: 'fa-egg', title: 'Bio-Egg Navigator', desc: 'Push an Egg into plasma water to bridge a crossing.', reward: 'Canal Pilot' },
                    { id: 'leeper_trap', cat: 'tactics', icon: 'fa-lock', title: 'EMP Neutralizer', desc: 'Lure and permanently freeze an EMP Nanobot.', reward: 'Nanite Trapper' },
                    { id: 'pacifist_ghost', cat: 'tactics', icon: 'fa-ghost', title: 'Ghost Infiltrator', desc: 'Clear a stage with active enemies without firing blaster shots.', reward: 'Silent Phantom' },
                    { id: 'maglev_slide', cat: 'tactics', icon: 'fa-snowflake', title: 'Frictionless Glide', desc: 'Slide a Polar Magnetic block 4+ tiles on Mag-Lev tracks.', reward: 'Velocity Ace' },

                    // Category: Meta & Modes
                    { id: 'daily_first', cat: 'meta', icon: 'fa-fire', title: 'Daily Hacker', desc: 'Successfully complete a Daily Hack challenge.', reward: 'Daily Operative' },
                    { id: 'daily_streak_3', cat: 'meta', icon: 'fa-calendar-check', title: 'Cyber Consistent', desc: 'Maintain a 3-day Daily Hack streak.', reward: 'Syndicate Regular' },
                    { id: 'daily_streak_7', cat: 'meta', icon: 'fa-fire-flame-curved', title: 'Syndicate Breaker', desc: 'Maintain a 7-day Daily Hack streak.', reward: 'Syndicate Nemesis' },
                    { id: 'fast_fingers', cat: 'meta', icon: 'fa-stopwatch-20', title: 'Speed Demon', desc: 'Clear any stage in under 5.0 seconds.', reward: 'Speed Demon' },
                    { id: 'speedrun_mode', cat: 'meta', icon: 'fa-stopwatch', title: 'Quantum Sprinter', desc: 'Activate and clear a stage with Speedrun Timer enabled.', reward: 'Chronos' },
                    { id: 'level_architect', cat: 'meta', icon: 'fa-code', title: 'Cyber Architect', desc: 'Save or test a custom stage in the Level Editor.', reward: 'World Builder' },
                    { id: 'quantum_rewind', cat: 'meta', icon: 'fa-rotate-left', title: 'Timeline Architect', desc: 'Use the Undo (Z) function 15 times.', reward: 'Time Bender' },
                    { id: 'theme_explorer', cat: 'meta', icon: 'fa-palette', title: 'Aesthetic Hacker', desc: 'Switch and explore different Cyberpunk color themes.', reward: 'Style Specialist' },
                    { id: 'synth_dj', cat: 'meta', icon: 'fa-music', title: 'Synthwave Maestro', desc: 'Switch through the synthesized Web Audio BGM tracks.', reward: 'Sound Architect' }
                ];

                this.unlocked = this.loadUnlocked();
                this.activeFilter = 'all';
                this.undoCount = 0;
            }

            loadUnlocked() {
                try {
                    const raw = localStorage.getItem('lolo_cyber_achievements');
                    if (raw) return JSON.parse(raw);
                } catch (e) { }
                return {};
            }

            saveUnlocked() {
                try {
                    localStorage.setItem('lolo_cyber_achievements', JSON.stringify(this.unlocked));
                } catch (e) { }
            }

            isUnlocked(id) {
                return !!this.unlocked[id];
            }

            unlock(id) {
                if (this.isUnlocked(id)) return;
                const ach = this.achievements.find(a => a.id === id);
                if (!ach) return;

                this.unlocked[id] = Date.now();
                this.saveUnlocked();

                if (typeof audio !== 'undefined' && audio && audio.playAchievement) {
                    audio.playAchievement();
                }

                this.showToast(ach);
                this.updateBadges();
            }

            showToast(ach) {
                const container = document.getElementById('achievement-toast-container');
                if (!container) return;

                const toast = document.createElement('div');
                toast.className = 'cyber-glass p-3.5 rounded-2xl border border-emerald-500/60 shadow-2xl flex items-center gap-3 toast-animate-in pointer-events-auto bg-slate-950/95';
                toast.innerHTML = `
                    <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white text-lg shadow-md shadow-emerald-500/30 border border-emerald-300/50 flex-shrink-0">
                        <i class="fa-solid ${ach.icon} text-yellow-300"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="text-[9px] text-emerald-400 font-bold orbitron-font uppercase tracking-wider">TROPHY UNLOCKED!</span>
                        </div>
                        <h4 class="text-xs font-bold text-white orbitron-font truncate">${ach.title}</h4>
                        <p class="text-[11px] text-slate-300 font-sans truncate">${ach.desc}</p>
                    </div>
                `;

                container.appendChild(toast);

                setTimeout(() => {
                    if (toast.classList) {
                        toast.classList.remove('toast-animate-in');
                        toast.classList.add('toast-animate-out');
                    }
                    setTimeout(() => {
                        if (typeof toast.remove === 'function') {
                            toast.remove();
                        } else if (toast.parentNode) {
                            toast.parentNode.removeChild(toast);
                        }
                    }, 450);
                }, 4000);
            }

            showCustomToast(icon, badge, title, desc, gradient = 'from-amber-600 to-orange-500', border = 'border-amber-500/60') {
                const container = document.getElementById('achievement-toast-container');
                if (!container) return;

                const toast = document.createElement('div');
                toast.className = `cyber-glass p-3.5 rounded-2xl border ${border} shadow-2xl flex items-center gap-3 toast-animate-in pointer-events-auto bg-slate-950/95`;
                toast.innerHTML = `
                    <div class="w-10 h-10 rounded-xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white text-lg shadow-md shadow-amber-500/30 border border-amber-300/50 flex-shrink-0">
                        <i class="fa-solid ${icon} text-yellow-300"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="text-[9px] text-amber-400 font-bold orbitron-font uppercase tracking-wider">${badge}</span>
                        </div>
                        <h4 class="text-xs font-bold text-white orbitron-font truncate">${title}</h4>
                        <p class="text-[11px] text-slate-300 font-sans truncate">${desc}</p>
                    </div>
                `;

                container.appendChild(toast);

                setTimeout(() => {
                    if (toast.classList) {
                        toast.classList.remove('toast-animate-in');
                        toast.classList.add('toast-animate-out');
                    }
                    setTimeout(() => {
                        if (typeof toast.remove === 'function') {
                            toast.remove();
                        } else if (toast.parentNode) {
                            toast.parentNode.removeChild(toast);
                        }
                    }, 450);
                }, 4000);
            }

            updateBadges() {
                const count = Object.keys(this.unlocked).length;
                const total = this.achievements.length;
                const pct = Math.round((count / total) * 100);

                const badge = document.getElementById('header-achievements-badge');
                if (badge) badge.innerText = `${count}/${total}`;

                const pill = document.getElementById('achievements-progress-pill');
                if (pill) pill.innerText = `${count} / ${total} (${pct}%)`;

                const bar = document.getElementById('achievements-progress-bar');
                if (bar) bar.style.width = `${pct}%`;
            }

            updateHeaderBadge() {
                this.updateBadges();
            }

            renderGrid(filterCat = null) {
                if (filterCat) this.activeFilter = filterCat;
                const listEl = document.getElementById('grid-achievements-list');
                if (!listEl) return;

                listEl.innerHTML = '';
                const filtered = this.activeFilter === 'all'
                    ? this.achievements
                    : this.achievements.filter(a => a.cat === this.activeFilter);

                filtered.forEach(ach => {
                    const isDone = this.isUnlocked(ach.id);
                    const timeStr = isDone ? new Date(this.unlocked[ach.id]).toLocaleDateString() : 'Locked';

                    const card = document.createElement('div');
                    card.className = `p-3 rounded-2xl border flex items-center gap-3 transition-all ${isDone
                        ? 'bg-slate-900/90 border-emerald-500/40 shadow-md shadow-emerald-500/10'
                        : 'bg-slate-950/70 border-slate-800/80 opacity-60'
                        }`;

                    card.innerHTML = `
                        <div class="w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0 ${isDone
                            ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/30 border border-emerald-300/40'
                            : 'bg-slate-900 text-slate-600 border border-slate-800'
                        }">
                            <i class="fa-solid ${ach.icon} ${isDone ? 'text-yellow-300' : 'text-slate-600'}"></i>
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between">
                                <h4 class="text-xs font-bold ${isDone ? 'text-emerald-300' : 'text-slate-400'} orbitron-font truncate">${ach.title}</h4>
                                <span class="text-[9px] font-mono ${isDone ? 'text-emerald-400' : 'text-slate-600'}">${timeStr}</span>
                            </div>
                            <p class="text-[11px] text-slate-300 leading-tight mt-0.5">${ach.desc}</p>
                            <span class="text-[9px] ${isDone ? 'text-amber-300' : 'text-slate-600'} font-mono block mt-1">Title: [${ach.reward}]</span>
                        </div>
                    `;

                    listEl.appendChild(card);
                });
            }
        }

        const achievements = new CyberAchievementEngine();
        window.achievements = achievements;
        window.DailyHackManager = DailyHackManager;

        function setGridSize(size) {
            const normalized = Number(size) || GRID_SIZE;
            GRID_SIZE = Math.min(31, Math.max(9, normalized));
            return GRID_SIZE;
        }

        const CAMPAIGN_STAGE_NAMES = [
            // Sector 1: Infiltration Perimeter (1-10)
            'Training Protocol', 'Turret Crosshairs', 'Crossfire Corridor', 'Diagonal Medusa-X', 'Slumbering Skull',
            'Leeper Sleep Barrier', 'Gol Firestorm', 'Don Medusa Highway', 'Cardinal Medusa Matrix', 'Sector 1 Apex Trial',
            // Sector 2: Laser Prism Deflection (11-20)
            'Mag-Lev Ice Slide', 'Dual Prism Deflections', 'Dual Don Crossfire', 'Alma Buzzsaw Pursuit', 'Quantum Portal Gateway',
            'Neon Reflector Array', 'Gorgon Sentry Box', 'Molten Magma Ferry', 'Sokoban Alloy Lock', 'Sector 2 Apex Fortress',
            // Sector 3: Patrol Corridor Sweeps (21-30)
            'Vector Matrix Hub', 'Demolition Blast Nexus', 'Moby Vortex Channel', 'Leeper Slumber Chokepoint', 'Sector 3 Citadel Gate',
            'Slumbering Legion', 'Dragon Fire Bastion', 'Heavy Freight Depot', 'Tri-Medusa Lock', 'Sector 3 Grand Vault',
            // Sector 4: Sub-Space Quantum Matrix (31-40)
            'Warp Resonance Alpha', 'Sub-Zero Flotilla', 'Sticky Nanite Trench', 'Omni-Star Ambush', 'Hydraulic Colosseum',
            'Phasing Wisp Crypt', 'High-Grass Stealth Run', 'Fragile Barrier Vault', 'Dual Vortex Canals', 'Sector 4 Apex Core',
            // Sector 5: Omni-Sentry Containment (41-50)
            'Concentric Ring Defense', 'Magma Stepping Stones', 'Sawblade Alleyways', 'Striker Sniper Roost', 'Quadrant Reactor Beta',
            'Permafrost Gauntlet', 'Decoy Infiltration', 'Magnetic Conduit Run', 'Sentry Overload', 'Sector 5 Apex Citadel',
            // Sector 6: Hydraulic Vortex Systems (51-60)
            'Plasma Hydro-Locks', 'Chasm Bridge Crossings', 'Leeper Minefield II', 'Heavy Push Logistics', 'Prismatic Laser Net',
            'Lava Archipelago', 'Sleep Walker Trench', 'Dual Don Highway II', 'Thermal Cascade', 'Sector 6 Apex Spire',
            // Sector 7: High-Velocity Drone Core (61-70)
            'Orbital Patrol Circuit', 'Buzzsaw Labyrinth', 'Magnetic Accelerator', 'Frostbite Sockets', 'Dragon Siege Bastion',
            'Quantum Crossroads', 'Hopper Jumping Chasm', 'Bioweed Cover Grid', 'Superheated Magma Core', 'Sector 7 Apex Terminal',
            // Sector 8: Labyrinthine Multi-Vault (71-80)
            'Quad-Quadrant Reactor', 'Twin Island Chasm', 'Overgrown Hedge Maze', 'Sticky Nanite Funnel', 'Demolition Nexus',
            'Prism Laser Fortress', 'Fluvial Bio-Delta', 'Gorgon Colonnade II', 'Moby Whirlpool Apex', 'Sector 8 Apex Citadel',
            // Sector 9: Mastermind Security Gauntlet (81-90)
            'Omni-Medusa Crosshairs', 'Magma Island Gauntlet', 'Heavy Alloy Matrix', 'Sub-Space Singularity', 'High-Grass Stalker Den',
            'Permafrost Sentry Run', 'Striker Precision Net', 'Slumbering Horde', 'Magnetic Vault Lock', 'Sector 9 Apex Monolith',
            // Sector 10: Grand Cyber Citadel Apex (91-100)
            'Citadel Infiltration', 'Grand Prismatic Array', 'Boiling Magma Canal', 'Decoy Phantasm Trench', 'Quad Don Convergence',
            'Quantum Wormhole Nexus', 'The Dragon\'s Maw', 'Grandmaster Sokoban', 'Apex Trial IX', 'Grand Cyber Citadel Apex'
        ];
        window.CAMPAIGN_STAGE_NAMES = CAMPAIGN_STAGE_NAMES;

        function getGridSizeForStage(stageIndex) {
            if (stageIndex <= 30) return 11;
            if (stageIndex <= 55) return 13;
            if (stageIndex <= 80) return 15;
            if (stageIndex <= 94) return 17;
            return 19;
        }

        function createRandomSeed() {
            const letters = ['X', 'Z', 'V', 'K', 'Q', 'M', 'N', 'R', 'T', 'W', 'P', 'S', 'F', 'H', 'B', 'C', 'D', 'E', 'G', 'J', 'L', 'Y'];
            const tag1 = letters[Math.floor(Math.random() * letters.length)];
            const tag2 = letters[Math.floor(Math.random() * letters.length)];
            const num = Math.floor(Math.random() * 900000) + 100000;
            const time = Date.now().toString().slice(-4);
            return `${RANDOM_SEED_PREFIX}${tag1}${tag2}${num}-${time}`;
        }

        function createFallbackRandomSeed() {
            const letters = ['A', 'B', 'C', 'D', 'E', 'G', 'J', 'L', 'Y', 'X', 'Z'];
            const tag = letters[Math.floor(Math.random() * letters.length)];
            return `${RANDOM_SEED_PREFIX}${tag}${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 900) + 100}`;
        }

        function getCampaignDifficultyForStage(stageIndex) {
            if (stageIndex <= 3) return DIFFICULTY_MEDIUM;
            return DIFFICULTY_HARD;
        }

        function getEnemyRosterForStage(stageIndex) {
            if (stageIndex <= 2) return ['snake', 'turret'];
            if (stageIndex <= 5) return ['snake', 'turret', 'medusa_diag', 'gol'];
            if (stageIndex <= 10) return ['snake', 'turret', 'medusa', 'medusa_diag', 'gol', 'leeper', 'skull'];
            if (stageIndex <= 20) return ['snake', 'turret', 'medusa', 'medusa_diag', 'don_medusa', 'gol', 'leeper', 'skull', 'alma'];
            if (stageIndex <= 35) return ['snake', 'turret', 'medusa', 'medusa_diag', 'medusa_omni', 'don_medusa', 'gol', 'leeper', 'skull', 'alma', 'rocky', 'moby'];
            return ['snake', 'turret', 'medusa', 'medusa_diag', 'medusa_omni', 'don_medusa', 'gol', 'leeper', 'skull', 'alma', 'rocky', 'moby', 'hopper', 'striker', 'wisp', 'orbiter'];
        }

        function getLevelLayoutSignature(level) {
            if (!level) return 'empty';

            const gridSignature = (level.grid || []).map(row => row.join('')).join('|');
            const blocksSignature = (level.blocks || [])
                .map(b => `${b.type || 'alloy'}:${b.dir || ''}:${b.x}:${b.y}`)
                .sort()
                .join(';');
            const enemiesSignature = (level.enemies || [])
                .map(e => `${e.type}:${e.x}:${e.y}:${e.dir || ''}:${e.axis || ''}:${(e.dirs || []).join(',')}`)
                .sort()
                .join(';');

            return `${gridSignature}|${blocksSignature}|${enemiesSignature}|${level.lolo ? `${level.lolo.x},${level.lolo.y}` : 'na'}`;
        }

        /* Direction Vectors and Presets for 1-8 Directions */

        const CAMPAIGN_SIGNATURES = new Set();

        const HANDCRAFTED_CAMPAIGN_STAGES = {
            1: {
                name: 'Training Protocol', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_TREE; grid[3][size - 3] = TILE_TREE; grid[size - 4][2] = TILE_TREE; grid[size - 4][size - 3] = TILE_TREE;
                    grid[4][3] = TILE_HEART_AMMO; grid[4][size - 4] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [{ type: 'snake', x: 3, y: 6, dir: 'down' }],
                        blocks: [{ x: size - 4, y: 6, type: BLOCK_ALLOY }]
                    };
                }
            },
            2: {
                name: 'Turret Crosshairs', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_HEART; grid[3][8] = TILE_HEART_AMMO; grid[6][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' },
                            { type: 'snake', x: 8, y: 7, dir: 'left' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_ALLOY },
                            { x: 6, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            3: {
                name: 'Crossfire Corridor', size: 11,
                build: (grid, size, midX) => {
                    grid[3][3] = TILE_HEART; grid[7][7] = TILE_HEART_AMMO; grid[5][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' },
                            { type: 'turret', x: 8, y: 6, dirs: ['left'], dir: 'left' },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 3, y: 7, type: BLOCK_ALLOY },
                            { x: 7, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            4: {
                name: 'Diagonal Medusa-X', size: 11,
                build: (grid, size, midX) => {
                    grid[3][7] = TILE_HEART; grid[7][3] = TILE_HEART_AMMO; grid[5][3] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa_diag', x: 3, y: 3 },
                            { type: 'turret', x: 7, y: 7, dirs: ['up'], dir: 'up' },
                            { type: 'snake', x: 7, y: 4, dir: 'down' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_REFLECTOR, dir: 'up_right' },
                            { x: 7, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            5: {
                name: 'Slumbering Skull', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_HEART; grid[7][8] = TILE_HEART_AMMO; grid[5][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'skull', x: 8, y: 4 },
                            { type: 'turret', x: 2, y: 3, dirs: ['right'], dir: 'right' },
                            { type: 'snake', x: 4, y: 7, dir: 'down' }
                        ],
                        blocks: [
                            { x: 3, y: 5, type: BLOCK_ALLOY },
                            { x: 7, y: 5, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            6: {
                name: 'Leeper Sleep Barrier', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_HEART; grid[3][8] = TILE_HEART_AMMO; grid[7][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'leeper', x: 3, y: 4 },
                            { type: 'turret', x: 8, y: 4, dirs: ['left'], dir: 'left' },
                            { type: 'snake', x: 5, y: 6, dir: 'up' }
                        ],
                        blocks: [
                            { x: 5, y: 6, type: BLOCK_ALLOY },
                            { x: 3, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            7: {
                name: 'Gol Firestorm', size: 11,
                build: (grid, size, midX) => {
                    grid[2][3] = TILE_HEART; grid[2][7] = TILE_HEART; grid[7][5] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'gol', x: 3, y: 4, dir: 'right', dirs: ['right'] },
                            { type: 'gol', x: 7, y: 4, dir: 'left', dirs: ['left'] },
                            { type: 'snake', x: 5, y: 6, dir: 'down' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_ALLOY },
                            { x: 6, y: 6, type: BLOCK_ALLOY },
                            { x: 5, y: 5, type: BLOCK_HEAVY }
                        ]
                    };
                }
            },
            8: {
                name: 'Don Medusa Highway', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_HEART; grid[3][8] = TILE_HEART_AMMO; grid[7][6] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'don_medusa', x: 3, y: 4, axis: 'horizontal', range: [2, 4] },
                            { type: 'snake', x: 7, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 3, y: 7, type: BLOCK_ALLOY },
                            { x: 5, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            9: {
                name: 'Cardinal Medusa Matrix', size: 11,
                build: (grid, size, midX) => {
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: 3, y: size - 2 },
                        enemies: [
                            { type: 'medusa', x: 5, y: 5 },
                            { type: 'snake', x: 3, y: 7, dir: 'down' }
                        ],
                        blocks: [
                            { x: 3, y: 4, type: BLOCK_ALLOY },
                            { x: 7, y: 4, type: BLOCK_ALLOY },
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            10: {
                name: 'Sector 1 Apex Trial', size: 11,
                build: (grid, size, midX) => {
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 3, dirs: ['right'], dir: 'right' },
                            { type: 'medusa_diag', x: 2, y: 7 },
                            { type: 'snake', x: 8, y: 5, dir: 'left' }
                        ],
                        blocks: [
                            { x: 4, y: 5, type: BLOCK_ALLOY },
                            { x: 5, y: 7, type: BLOCK_REFLECTOR, dir: 'up_right' },
                            { x: 6, y: 6, type: BLOCK_HEAVY }
                        ]
                    };
                }
            },
            11: {
                name: 'Mag-Lev Ice Slide', size: 11,
                build: (grid, size, midX) => {
                    for (let c = 3; c <= 7; c++) grid[5][c] = TILE_ICE;
                    grid[3][3] = TILE_HEART; grid[3][7] = TILE_HEART_AMMO; grid[7][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa_diag', x: 2, y: 3 },
                            { type: 'turret', x: 8, y: 4, dirs: ['left'], dir: 'left' },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 3, y: 6, type: BLOCK_ALLOY },
                            { x: 7, y: 6, type: BLOCK_ICE }
                        ]
                    };
                }
            },
            12: {
                name: 'Dual Prism Deflections', size: 11,
                build: (grid, size, midX) => {
                    grid[3][2] = TILE_HEART; grid[3][8] = TILE_HEART_AMMO; grid[7][2] = TILE_HEART_AMMO; grid[7][8] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa_diag', x: 2, y: 3 },
                            { type: 'medusa_diag', x: 8, y: 3 },
                            { type: 'snake', x: 5, y: 5, dir: 'down' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_REFLECTOR, dir: 'up_right' },
                            { x: 6, y: 6, type: BLOCK_REFLECTOR, dir: 'up_left' },
                            { x: 5, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            13: {
                name: 'Dual Don Crossfire', size: 11,
                build: (grid, size, midX) => {
                    grid[6][3] = TILE_HEART; grid[6][7] = TILE_HEART_AMMO; grid[8][5] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'don_medusa', x: 3, y: 4, axis: 'horizontal', range: [2, 6] },
                            { type: 'don_medusa', x: 7, y: 6, axis: 'vertical', range: [4, 8] },
                            { type: 'snake', x: 4, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 3, y: 7, type: BLOCK_ALLOY },
                            { x: 5, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            14: {
                name: 'Alma Buzzsaw Pursuit', size: 11,
                build: (grid, size, midX) => {
                    grid[3][3] = TILE_HEART_AMMO; grid[3][7] = TILE_HEART_AMMO; grid[7][3] = TILE_HEART_AMMO; grid[7][7] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'alma', x: 7, y: 3 },
                            { type: 'turret', x: 2, y: 5, dirs: ['right'], dir: 'right' },
                            { type: 'snake', x: 5, y: 5, dir: 'down' }
                        ],
                        blocks: [
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_HEAVY }
                        ]
                    };
                }
            },
            15: {
                name: 'Quantum Portal Gateway', size: 11,
                build: (grid, size, midX) => {
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' },
                            { type: 'medusa', x: 5, y: 5 },
                            { type: 'snake', x: 8, y: 7, dir: 'left' }
                        ],
                        blocks: [
                            { x: 3, y: 6, type: BLOCK_ALLOY },
                            { x: 5, y: 7, type: BLOCK_ALLOY },
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_ALLOY },
                            { x: 7, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            16: {
                name: 'Neon Reflector Array', size: 11,
                build: (grid, size, midX) => {
                    grid[3][3] = TILE_TREE; grid[3][7] = TILE_TREE; grid[7][3] = TILE_TREE; grid[7][7] = TILE_TREE;
                    grid[2][2] = TILE_HEART_AMMO; grid[2][8] = TILE_HEART; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 5, dirs: ['right'], dir: 'right' },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 5, type: BLOCK_REFLECTOR, dir: 'up_right' },
                            { x: 6, y: 5, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            17: {
                name: 'Gorgon Sentry Box', size: 11,
                build: (grid, size, midX) => {
                    grid[4][2] = TILE_TREE; grid[4][8] = TILE_TREE;
                    grid[4][4] = TILE_TREE; grid[4][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART; grid[7][2] = TILE_HEART_AMMO; grid[7][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa', x: 3, y: 4 },
                            { type: 'medusa', x: 7, y: 4 },
                            { type: 'snake', x: 5, y: 6, dir: 'down' }
                        ],
                        blocks: [
                            { x: 3, y: 6, type: BLOCK_ALLOY },
                            { x: 7, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            18: {
                name: 'Molten Magma Ferry', size: 11,
                build: (grid, size, midX) => {
                    grid[5][2] = TILE_TREE; grid[5][8] = TILE_TREE;
                    for (let c = 3; c <= 7; c++) grid[5][c] = (c === midX) ? TILE_FLOOR : TILE_LAVA;
                    grid[3][3] = TILE_HEART; grid[3][7] = TILE_HEART; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 3, dirs: ['down'], dir: 'down' },
                            { type: 'turret', x: 8, y: 3, dirs: ['down'], dir: 'down' },
                            { type: 'snake', x: midX, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_ALLOY },
                            { x: 6, y: 6, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            19: {
                name: 'Sokoban Alloy Lock', size: 11,
                build: (grid, size, midX) => {
                    grid[3][4] = TILE_TREE; grid[3][6] = TILE_TREE; grid[7][4] = TILE_TREE; grid[7][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' },
                            { type: 'skull', x: 8, y: 4 },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 5, type: BLOCK_ALLOY },
                            { x: 6, y: 5, type: BLOCK_ALLOY },
                            { x: 5, y: 6, type: BLOCK_HEAVY }
                        ]
                    };
                }
            },
            20: {
                name: 'Sector 2 Apex Fortress', size: 11,
                build: (grid, size, midX) => {
                    grid[4][3] = TILE_TREE; grid[4][7] = TILE_TREE; grid[6][3] = TILE_TREE; grid[6][7] = TILE_TREE;
                    grid[2][3] = TILE_HEART; grid[2][7] = TILE_HEART_AMMO; grid[8][3] = TILE_HEART_AMMO; grid[8][7] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'don_medusa', x: 3, y: 4, axis: 'horizontal', range: [2, 5] },
                            { type: 'don_medusa', x: 7, y: 6, axis: 'horizontal', range: [5, 8] },
                            { type: 'medusa_diag', x: 2, y: 2 },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_ALLOY },
                            { x: 5, y: 5, type: BLOCK_REFLECTOR, dir: 'up_right' }
                        ]
                    };
                }
            },
            21: {
                name: 'Vector Matrix Hub', size: 11,
                build: (grid, size, midX) => {
                    grid[5][4] = TILE_ONE_WAY_RIGHT; grid[5][6] = TILE_ONE_WAY_LEFT;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'turret', x: 5, y: 3, dirs: ['down'], dir: 'down' },
                            { type: 'skull', x: 2, y: 4 },
                            { type: 'skull', x: 8, y: 4 },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 6, type: BLOCK_ALLOY },
                            { x: 6, y: 6, type: BLOCK_ALLOY },
                            { x: 5, y: 4, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            22: {
                name: 'Demolition Blast Nexus', size: 11,
                build: (grid, size, midX) => {
                    grid[4][3] = TILE_CRACKED_WALL; grid[4][7] = TILE_CRACKED_WALL;
                    grid[2][3] = TILE_HEART; grid[2][7] = TILE_HEART; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'gol', x: 2, y: 4, dir: 'right', dirs: ['right'] },
                            { type: 'gol', x: 8, y: 4, dir: 'left', dirs: ['left'] },
                            { type: 'snake', x: 5, y: 6, dir: 'down' }
                        ],
                        blocks: [
                            { x: 3, y: 6, type: BLOCK_BOMB },
                            { x: 7, y: 6, type: BLOCK_BOMB },
                            { x: 5, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            23: {
                name: 'Moby Vortex Channel', size: 11,
                build: (grid, size, midX) => {
                    for (let c = 3; c <= 7; c++) grid[5][c] = TILE_WATER;
                    grid[3][3] = TILE_HEART; grid[3][7] = TILE_HEART; grid[7][3] = TILE_HEART_AMMO; grid[7][7] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'moby', x: 2, y: 5, dir: 'right' },
                            { type: 'turret', x: 8, y: 3, dirs: ['down'], dir: 'down' },
                            { type: 'snake', x: 5, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_ALLOY },
                            { x: 5, y: 4, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            24: {
                name: 'Leeper Slumber Chokepoint', size: 11,
                build: (grid, size, midX) => {
                    grid[4][3] = TILE_TREE; grid[4][7] = TILE_TREE; grid[6][4] = TILE_TREE; grid[6][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa', x: 5, y: 4 },
                            { type: 'leeper', x: 3, y: 6 },
                            { type: 'snake', x: 7, y: 6, dir: 'left' }
                        ],
                        blocks: [
                            { x: 5, y: 7, type: BLOCK_ALLOY },
                            { x: 4, y: 7, type: BLOCK_ALLOY },
                            { x: 6, y: 7, type: BLOCK_ALLOY }
                        ]
                    };
                }
            },
            25: {
                name: 'Sector 3 Citadel Gate', size: 11,
                build: (grid, size, midX) => {
                    grid[3][5] = TILE_TREE;
                    grid[4][3] = TILE_TREE; grid[4][7] = TILE_TREE; grid[6][3] = TILE_TREE; grid[6][7] = TILE_TREE;
                    grid[2][3] = TILE_HEART_AMMO; grid[2][7] = TILE_HEART_AMMO; grid[8][3] = TILE_HEART; grid[8][7] = TILE_HEART;
                    return {
                        lolo: { x: midX, y: size - 2 },
                        enemies: [
                            { type: 'medusa', x: 5, y: 5 },
                            { type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' },
                            { type: 'turret', x: 8, y: 6, dirs: ['left'], dir: 'left' },
                            { type: 'snake', x: 3, y: 7, dir: 'up' }
                        ],
                        blocks: [
                            { x: 5, y: 6, type: BLOCK_ALLOY },
                            { x: 4, y: 5, type: BLOCK_ALLOY },
                            { x: 6, y: 5, type: BLOCK_ALLOY }
                        ]
                    };
                }
            }
        };

        function buildCampaignLevel(stageIndex) {
            const sector = Math.ceil(stageIndex / 10);
            const sectorNames = [
                'Infiltration Perimeter',
                'Laser Prism Deflection',
                'Patrol Corridor Sweeps',
                'Sub-Space Quantum Matrix',
                'Omni-Sentry Containment',
                'Hydraulic Vortex Systems',
                'High-Velocity Drone Core',
                'Labyrinthine Multi-Vault',
                'Mastermind Security Gauntlet',
                'Grand Cyber Citadel Apex'
            ];
            const sectorTitle = sectorNames[sector - 1] || 'Security Matrix';

            // Handcrafted Master Templates for Stages 1 to 15 (Escalating lethal threats from Stage 2 onwards)
            if (HANDCRAFTED_CAMPAIGN_STAGES[stageIndex]) {
                const tmpl = HANDCRAFTED_CAMPAIGN_STAGES[stageIndex];
                const size = tmpl.size;
                const grid = Array(size).fill(0).map(() => Array(size).fill(TILE_FLOOR));
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (r === 0 || r === size - 1 || c === 0 || c === size - 1) grid[r][c] = TILE_WALL;
                    }
                }
                const midX = Math.floor(size / 2);
                grid[0][midX] = TILE_DOOR_CLOSED;
                grid[2][midX] = TILE_CHEST_CLOSED;
                grid[1][midX - 1] = TILE_WALL;
                grid[1][midX + 1] = TILE_WALL;

                const built = tmpl.build(grid, size, midX);
                const level = {
                    id: stageIndex,
                    name: `Stage ${stageIndex}: ${tmpl.name}`,
                    gridSize: size,
                    grid,
                    lolo: built.lolo,
                    blocks: built.blocks,
                    enemies: built.enemies
                };
                sanitizeLevelEntities(level);
                level.solverResult = LoloMathSolver.solve(level, 15000);
                const sig = getLevelLayoutSignature(level);
                CAMPAIGN_SIGNATURES.add(sig);
                return level;
            }

            const size = getGridSizeForStage(stageIndex);
            const difficulty = getCampaignDifficultyForStage(stageIndex);
            const allowedEnemies = getEnemyRosterForStage(stageIndex);
            const campaignOptions = {
                allowedEnemies: allowedEnemies,
                includePortals: stageIndex >= 20,
                includeIce: stageIndex >= 14,
                includeArrows: stageIndex >= 18,
                includeCracked: stageIndex >= 22,
                blockDensity: stageIndex >= 25 ? 'heavy' : 'balanced'
            };

            for (let attempt = 0; attempt < 30; attempt++) {
                const seed = `CAMPAIGN-STG${stageIndex}-A${attempt}-V${(stageIndex * 9973 + attempt * 389 + 17) % 100000}`;
                const rng = new SeededRNG(seed);
                const level = LoloRandomGenerator.buildCandidate(difficulty, rng, attempt, size, stageIndex, campaignOptions);
                if (!level || !Array.isArray(level.grid) || !Array.isArray(level.enemies)) continue;
                sanitizeLevelEntities(level);
                if (level.enemies.length === 0) continue;

                const sig = getLevelLayoutSignature(level);
                if (CAMPAIGN_SIGNATURES.has(sig)) continue;

                const solverResult = LoloMathSolver.solve(level, 8000);
                if (!solverResult || !solverResult.solvable) continue;

                const bespokeName = (typeof CAMPAIGN_STAGE_NAMES !== 'undefined' && CAMPAIGN_STAGE_NAMES[stageIndex - 1]) || sectorTitle;
                level.id = stageIndex;
                level.name = `Stage ${stageIndex}: ${bespokeName}`;
                level.gridSize = size;
                level.solverResult = solverResult;
                CAMPAIGN_SIGNATURES.add(sig);
                return sanitizeLevelEntities(level);
            }

            const fallbackSeed = `CAMPAIGN-SAFE-${stageIndex}-P${(stageIndex * 43) % 97}`;
            let fallback = LoloRandomGenerator.buildGuaranteedFallback(difficulty, fallbackSeed, size, stageIndex, campaignOptions);
            const fallbackBespokeName = (typeof CAMPAIGN_STAGE_NAMES !== 'undefined' && CAMPAIGN_STAGE_NAMES[stageIndex - 1]) || sectorTitle;
            fallback.id = stageIndex;
            fallback.name = `Stage ${stageIndex}: ${fallbackBespokeName}`;
            fallback.gridSize = size;
            fallback.solverResult = LoloMathSolver.solve(fallback, 15000);

            if (!fallback.solverResult || !fallback.solverResult.solvable) {
                fallback.enemies.forEach(e => {
                    if (e.type !== 'snake') {
                        e.type = 'snake';
                        e.dir = 'down';
                        delete e.dirs;
                        delete e.axis;
                    }
                });
                fallback.solverResult = LoloMathSolver.solve(fallback, 15000);
            }

            let fallbackSig = getLevelLayoutSignature(fallback);
            let perturbAttempt = 0;
            while (CAMPAIGN_SIGNATURES.has(fallbackSig) && perturbAttempt < 10) {
                perturbAttempt++;
                if (fallback.blocks.length > 0) {
                    fallback.blocks[0].x = ((fallback.blocks[0].x + perturbAttempt) % Math.max(1, size - 4)) + 2;
                } else {
                    fallback.blocks.push({ x: 2 + (perturbAttempt % Math.max(1, size - 4)), y: size - 4, type: BLOCK_ALLOY });
                }
                fallbackSig = getLevelLayoutSignature(fallback);
            }

            CAMPAIGN_SIGNATURES.add(fallbackSig);
            return sanitizeLevelEntities(fallback);
        }

        function ensureCampaignLevel(stageIndex) {
            if (stageIndex < 1 || stageIndex > 100) return null;
            if (!ALL_100_LEVELS[stageIndex - 1]) {
                ALL_100_LEVELS[stageIndex - 1] = sanitizeLevelEntities(buildCampaignLevel(stageIndex));
            }
            return ALL_100_LEVELS[stageIndex - 1];
        }

        function generate100Levels() {
            for (let i = 1; i <= 100; i++) {
                ensureCampaignLevel(i);
            }
            return ALL_100_LEVELS;
        }
        window.ALL_100_LEVELS = ALL_100_LEVELS;
        window.ensureCampaignLevel = ensureCampaignLevel;
        window.buildCampaignLevel = buildCampaignLevel;
        window.generate100Levels = generate100Levels;
        window.LoloMathSolver = LoloMathSolver;
        window.LoloRandomGenerator = LoloRandomGenerator;
        window.getLevelLayoutSignature = getLevelLayoutSignature;
        window.sanitizeLevelEntities = sanitizeLevelEntities;
        window.TILE_FLOOR = TILE_FLOOR;
        window.TILE_WALL = TILE_WALL;
        window.TILE_TREE = TILE_TREE;
        window.TILE_WATER = TILE_WATER;
        window.TILE_GRASS = TILE_GRASS;
        window.TILE_SAND = TILE_SAND;
        window.TILE_HEART = TILE_HEART;
        window.TILE_HEART_AMMO = TILE_HEART_AMMO;
        window.TILE_CHEST_CLOSED = TILE_CHEST_CLOSED;
        window.TILE_CHEST_OPENED = TILE_CHEST_OPENED;
        window.TILE_DOOR_CLOSED = TILE_DOOR_CLOSED;
        window.TILE_DOOR_OPEN = TILE_DOOR_OPEN;
        window.TILE_ONE_WAY_UP = TILE_ONE_WAY_UP;
        window.TILE_ONE_WAY_DOWN = TILE_ONE_WAY_DOWN;
        window.TILE_ONE_WAY_LEFT = TILE_ONE_WAY_LEFT;
        window.TILE_ONE_WAY_RIGHT = TILE_ONE_WAY_RIGHT;
        window.TILE_PORTAL_A = TILE_PORTAL_A;
        window.TILE_PORTAL_B = TILE_PORTAL_B;
        window.TILE_ICE = TILE_ICE;
        window.TILE_CRACKED_WALL = TILE_CRACKED_WALL;
        window.TILE_LAVA = TILE_LAVA;
        window.TILE_SLIME = TILE_SLIME;
        window.TILE_HIGH_GRASS = TILE_HIGH_GRASS;
        window.TILE_PRESSURE_PLATE_CYAN = TILE_PRESSURE_PLATE_CYAN;
        window.TILE_PRESSURE_PLATE_MAGENTA = TILE_PRESSURE_PLATE_MAGENTA;
        window.TILE_LASER_GATE_CYAN = TILE_LASER_GATE_CYAN;
        window.TILE_LASER_GATE_MAGENTA = TILE_LASER_GATE_MAGENTA;
        window.TILE_BLINK_FLOOR = TILE_BLINK_FLOOR;
        window.TILE_SHATTER_GLASS = TILE_SHATTER_GLASS;
        window.TILE_TURRET_SOCKET = TILE_TURRET_SOCKET;
        window.isWalkableTerrain = isWalkableTerrain;
        window.DIFFICULTY_EASY = DIFFICULTY_EASY;
        window.DIFFICULTY_MEDIUM = DIFFICULTY_MEDIUM;
        window.DIFFICULTY_HARD = DIFFICULTY_HARD;
        window.BLOCK_ALLOY = BLOCK_ALLOY;
        window.BLOCK_HEAVY = BLOCK_HEAVY;
        window.BLOCK_REFLECTOR = BLOCK_REFLECTOR;
        window.BLOCK_HOLO = BLOCK_HOLO;
        window.BLOCK_BOMB = BLOCK_BOMB;
        window.BLOCK_MAGNETIC = BLOCK_MAGNETIC;
        window.BLOCK_STICKY = BLOCK_STICKY;
        window.BLOCK_FRAGILE = BLOCK_FRAGILE;

        class ParticleSystem {
            constructor() {
                this.particles = [];
            }

            spawn(x, y, color, size = 4, vx = 0, vy = 0, life = 30, type = 'glow', extra = {}) {
                this.particles.push({
                    x, y, color, size, vx, vy, life, maxLife: life,
                    type: type, // 'glow' | 'spark' | 'ring' | 'dust' | 'smoke' | 'fire' | 'star' | 'diamond' | 'matrix' | 'rays' | 'scorch'
                    radius: extra.radius || 0,
                    maxRadius: extra.maxRadius || (size * 3),
                    rot: Math.random() * Math.PI * 2,
                    vRot: (Math.random() - 0.5) * 0.2,
                    gravity: extra.gravity || 0,
                    drag: extra.drag !== undefined ? extra.drag : 0.96,
                    rayCount: extra.rayCount || 8
                });
            }

            burst(x, y, color, count = 16, type = 'glow') {
                for (let i = 0; i < count; i++) {
                    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
                    const speed = 1.5 + Math.random() * 4.0;
                    this.spawn(
                        x, y, color,
                        2.5 + Math.random() * 3.5,
                        Math.cos(angle) * speed,
                        Math.sin(angle) * speed,
                        18 + Math.floor(Math.random() * 18),
                        type
                    );
                }
            }

            ring(x, y, color, maxRadius = 30, life = 20) {
                this.spawn(x, y, color, 2, 0, 0, life, 'ring', { radius: 2, maxRadius: maxRadius });
            }

            sparkle(x, y, color, count = 4) {
                for (let i = 0; i < count; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const speed = 0.5 + Math.random() * 1.5;
                    this.spawn(
                        x + (Math.random() - 0.5) * 10,
                        y + (Math.random() - 0.5) * 10,
                        color,
                        1.5 + Math.random() * 2,
                        Math.cos(angle) * speed,
                        Math.sin(angle) * speed,
                        12 + Math.random() * 10,
                        'spark'
                    );
                }
            }

            impactDiamondSparks(x, y, color = '#00f0ff', count = 20, speed = 4.0) {
                for (let i = 0; i < count; i++) {
                    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
                    const spd = speed * (0.6 + Math.random() * 0.8);
                    this.spawn(
                        x, y, color,
                        2.5 + Math.random() * 2.5,
                        Math.cos(angle) * spd,
                        Math.sin(angle) * spd,
                        16 + Math.floor(Math.random() * 16),
                        'diamond',
                        { drag: 0.92 }
                    );
                }
            }

            matrixBrackets(x, y, color = '#00f0ff') {
                this.spawn(x, y, color, 4, 0, 0, 22, 'matrix', { radius: 8, maxRadius: 28 });
            }

            lightRays(x, y, color = '#ffd700', rayCount = 8) {
                this.spawn(x, y, color, 3, 0, 0, 36, 'rays', { rayCount: rayCount, maxRadius: 65 });
            }

            muzzleFlash(x, y, dir = 'down', color = '#ff007f') {
                let vx = 0, vy = 0;
                if (dir === 'left') vx = -3;
                if (dir === 'right') vx = 3;
                if (dir === 'up') vy = -3;
                if (dir === 'down') vy = 3;
                this.spawn(x + vx * 2, y + vy * 2, color, 6, vx, vy, 8, 'glow', { drag: 0.8 });
                this.shockwave(x, y, color, 18);
            }

            plasmaBlast(x, y, color = '#f97316', count = 32) {
                this.burst(x, y, color, count, 'fire');
                this.shockwave(x, y, '#ff3300', 55);
                this.impactDiamondSparks(x, y, '#ffd700', 18, 5.5);
            }

            liquidMetalBurst(x, y, count = 24) {
                for (let i = 0; i < count; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const speed = 1.0 + Math.random() * 5.5;
                    this.spawn(
                        x, y, '#94a3b8', // Silver metal color
                        4 + Math.random() * 6,
                        Math.cos(angle) * speed,
                        Math.sin(angle) * speed,
                        40 + Math.floor(Math.random() * 20),
                        'liquid_metal',
                        { drag: 0.94, gravity: 0.15 }
                    );
                }
            }

            prismSpark(x, y, dir = 'up_right') {
                for (let i = 0; i < 4; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    this.spawn(x, y, '#10b981', 1.8, Math.cos(angle) * 2.5, Math.sin(angle) * 2.5, 12, 'spark');
                }
            }

            scorchMark(x, y, radius = 24) {
                this.spawn(x, y, 'rgba(0,0,0,0.65)', radius, 0, 0, 360, 'scorch');
            }

            celebrationConfetti(x, y) {
                const colors = ['#00f0ff', '#ff007f', '#ffd700', '#10b981', '#a855f7'];
                for (let i = 0; i < 50; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const speed = 2.0 + Math.random() * 6.0;
                    this.spawn(
                        x + (Math.random() - 0.5) * 80,
                        y + (Math.random() - 0.5) * 80,
                        colors[i % colors.length],
                        3 + Math.random() * 3,
                        Math.cos(angle) * speed,
                        Math.sin(angle) * speed - 1.5,
                        45 + Math.floor(Math.random() * 30),
                        'star',
                        { gravity: 0.08, drag: 0.95 }
                    );
                }
            }

            floatingText(x, y, text, color = '#00f0ff') {
                this.particles.push({
                    x, y, color, text,
                    type: 'text',
                    vx: (Math.random() - 0.5) * 0.4,
                    vy: -0.85,
                    life: 48,
                    maxLife: 48,
                    drag: 0.98,
                    gravity: 0
                });
            }

            ripple(x, y, color = '#00f0ff') {
                this.spawn(x, y, color, 1.5, 0, 0, 24, 'ripple', { radius: 2, maxRadius: 28 });
            }

            shockwave(x, y, color = '#ff007f', maxRadius = 45) {
                this.spawn(x, y, color, 3, 0, 0, 20, 'ring', { radius: 3, maxRadius: maxRadius });
            }

            updateAndDraw(ctx) {
                for (let i = this.particles.length - 1; i >= 0; i--) {
                    const p = this.particles[i];
                    p.x += p.vx;
                    p.y += p.vy;
                    p.vx *= p.drag;
                    p.vy *= p.drag;
                    p.vy += p.gravity;
                    if (p.vRot) p.rot += p.vRot;
                    p.life--;

                    const progress = 1 - (p.life / p.maxLife);
                    const alpha = Math.max(0, p.life / p.maxLife);

                    ctx.save();
                    if (p.type === 'text') {
                        ctx.globalAlpha = alpha;
                        ctx.font = 'bold 11px "Orbitron", monospace';
                        ctx.textAlign = 'center';
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 10;
                        ctx.fillStyle = p.color;
                        ctx.fillText(p.text, p.x, p.y);
                    } else if (p.type === 'ripple') {
                        const curR = p.radius + (p.maxRadius - p.radius) * progress;
                        ctx.globalAlpha = alpha * 0.7;
                        ctx.strokeStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 8;
                        ctx.lineWidth = Math.max(0.8, 2 * (1 - progress));
                        ctx.beginPath();
                        ctx.ellipse(p.x, p.y, curR, curR * 0.45, 0, 0, Math.PI * 2);
                        ctx.stroke();
                    } else if (p.type === 'ring') {
                        const curR = p.radius + (p.maxRadius - p.radius) * progress;
                        ctx.globalAlpha = alpha * 0.85;
                        ctx.strokeStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 14;
                        ctx.lineWidth = Math.max(1, p.size * (1 - progress));
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
                        ctx.stroke();
                    } else if (p.type === 'diamond') {
                        ctx.globalAlpha = alpha;
                        ctx.fillStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 10;
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.rot);
                        const s = p.size * (1 - progress * 0.4);
                        ctx.beginPath();
                        ctx.moveTo(0, -s);
                        ctx.lineTo(s * 0.7, 0);
                        ctx.lineTo(0, s);
                        ctx.lineTo(-s * 0.7, 0);
                        ctx.closePath();
                        ctx.fill();
                    } else if (p.type === 'matrix') {
                        const curR = p.radius + (p.maxRadius - p.radius) * progress;
                        ctx.globalAlpha = alpha * 0.9;
                        ctx.strokeStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 12;
                        ctx.lineWidth = 1.5;
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.rot + progress * 2);
                        // 4 corner brackets
                        const bSize = curR * 0.6;
                        ctx.strokeRect(-bSize / 2, -bSize / 2, bSize, bSize);
                    } else if (p.type === 'rays') {
                        const curR = (p.maxRadius) * Math.sin(progress * Math.PI);
                        ctx.globalAlpha = alpha * 0.75;
                        ctx.strokeStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 16;
                        ctx.lineWidth = 2.0;
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.rot);
                        for (let k = 0; k < p.rayCount; k++) {
                            const a = (Math.PI * 2 * k) / p.rayCount;
                            ctx.beginPath();
                            ctx.moveTo(0, 0);
                            ctx.lineTo(Math.cos(a) * curR, Math.sin(a) * curR);
                            ctx.stroke();
                        }
                    } else if (p.type === 'scorch') {
                        ctx.globalAlpha = alpha * 0.55;
                        ctx.fillStyle = '#000000';
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (p.type === 'liquid_metal') {
                        ctx.globalAlpha = alpha * 0.9;
                        const grad = ctx.createRadialGradient(p.x - p.size * 0.2, p.y - p.size * 0.2, 0.5, p.x, p.y, p.size);
                        grad.addColorStop(0, '#ffffff'); // Glint
                        grad.addColorStop(0.3, p.color); // Base silver
                        grad.addColorStop(0.8, '#475569'); // Dark shadow edge
                        grad.addColorStop(1, 'rgba(71, 85, 105, 0)');
                        
                        ctx.fillStyle = grad;
                        ctx.shadowColor = '#0f172a';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        // Flatten slightly vertically as it falls (simulating viscous liquid)
                        ctx.ellipse(p.x, p.y, p.size * 1.1, p.size * 0.9, p.rot || 0, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (p.type === 'spark') {
                        ctx.globalAlpha = alpha;
                        ctx.strokeStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 8;
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(p.x - p.vx * 2, p.y - p.vy * 2);
                        ctx.lineTo(p.x + p.vx * 2, p.y + p.vy * 2);
                        ctx.stroke();
                    } else if (p.type === 'fire') {
                        ctx.globalAlpha = alpha * 0.9;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 14;
                        ctx.fillStyle = p.color;
                        const curSize = p.size * (1 - progress * 0.6);
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, curSize, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (p.type === 'star') {
                        ctx.globalAlpha = alpha;
                        ctx.fillStyle = p.color;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 10;
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.rot);
                        const s = p.size * (1 - progress * 0.5);
                        ctx.fillRect(-s, -s * 0.2, s * 2, s * 0.4);
                        ctx.fillRect(-s * 0.2, -s, s * 0.4, s * 2);
                    } else { // default 'glow' / 'dust'
                        ctx.globalAlpha = alpha;
                        ctx.shadowColor = p.color;
                        ctx.shadowBlur = 10;
                        ctx.fillStyle = p.color;
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - progress * 0.4)), 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();

                    if (p.life <= 0) {
                        this.particles.splice(i, 1);
                    }
                }
            }
        }

        class TraumaCamera {
            constructor() {
                this.trauma = 0;
                this.maxOffset = 16;
                this.maxAngle = 0; // Pure translational vibration - zero crooked rotation
                this.decay = 0.85;
                this.time = 0;
                this.offsetX = 0;
                this.offsetY = 0;
                this.angle = 0;
                this.chromaticShift = 0;
            }

            reset() {
                this.trauma = 0;
                this.offsetX = 0;
                this.offsetY = 0;
                this.angle = 0;
                this.chromaticShift = 0;
            }

            addTrauma(amount, chromatic = 0) {
                this.trauma = Math.min(1.0, this.trauma + amount);
                if (chromatic > 0) this.chromaticShift = Math.max(this.chromaticShift, chromatic);
            }

            update(dt = 1) {
                this.time += 0.25;
                if (this.trauma > 0) {
                    const shake = this.trauma * this.trauma;
                    this.offsetX = (Math.sin(this.time * 28) + (Math.random() - 0.5) * 0.5) * this.maxOffset * shake;
                    this.offsetY = (Math.cos(this.time * 32) + (Math.random() - 0.5) * 0.5) * this.maxOffset * shake;
                    this.angle = 0; // Never tilt the camera
                    this.trauma *= Math.pow(this.decay, dt);
                    if (this.trauma < 0.005) {
                        this.trauma = 0;
                        this.offsetX = 0;
                        this.offsetY = 0;
                        this.angle = 0;
                    }
                } else {
                    this.offsetX = 0;
                    this.offsetY = 0;
                    this.angle = 0;
                }

                if (this.chromaticShift > 0) {
                    this.chromaticShift *= 0.82;
                    if (this.chromaticShift < 0.2) this.chromaticShift = 0;
                }
            }
        }

        class HitStopManager {
            constructor() {
                this.freezeFrames = 0;
                this.flashFrames = 0;
                this.flashColor = '#ffffff';
            }

            reset() {
                this.freezeFrames = 0;
                this.flashFrames = 0;
            }

            trigger(frames = 3, flashColor = null) {
                this.freezeFrames = Math.max(this.freezeFrames, frames);
                if (flashColor) {
                    this.flashFrames = 2;
                    this.flashColor = flashColor;
                }
            }

            shouldFreeze() {
                if (this.freezeFrames > 0) {
                    this.freezeFrames--;
                    return true;
                }
                return false;
            }

            drawFlash(ctx, width, height) {
                if (this.flashFrames > 0) {
                    ctx.save();
                    ctx.fillStyle = this.flashColor;
                    ctx.globalAlpha = this.flashFrames === 2 ? 0.35 : 0.18;
                    ctx.fillRect(0, 0, width, height);
                    ctx.restore();
                    this.flashFrames--;
                }
            }
        }

        class SquashStretchRig {
            constructor() {
                this.scaleX = 1.0;
                this.scaleY = 1.0;
                this.vx = 0;
                this.vy = 0;
                this.stiffness = 320;
                this.damping = 18;
            }

            impulse(dir, amount = 0.32) {
                if (dir === 'up' || dir === 'down') {
                    this.scaleY = Math.max(0.65, 1.0 - amount);
                    this.scaleX = Math.min(1.4, 1.0 + amount * 0.65);
                } else {
                    this.scaleX = Math.max(0.65, 1.0 - amount);
                    this.scaleY = Math.min(1.4, 1.0 + amount * 0.65);
                }
            }

            wobble(amount = 0.25) {
                this.scaleX = 1.0 + amount;
                this.scaleY = 1.0 - amount * 0.5;
            }

            update(dt = 0.016) {
                const fx = -this.stiffness * (this.scaleX - 1.0) - this.damping * this.vx;
                const fy = -this.stiffness * (this.scaleY - 1.0) - this.damping * this.vy;
                this.vx += fx * dt;
                this.vy += fy * dt;
                this.scaleX += this.vx * dt;
                this.scaleY += this.vy * dt;
            }
        }

        class AtmosphereEngine {
            constructor() {
                this.weatherMode = 'neon_motes'; // 'neon_motes' | 'cyber_rain' | 'magma_embers' | 'bio_spores'
                this.particles = [];
                this.ripples = [];
                this.init(800, 800);
            }

            init(width, height) {
                this.width = width;
                this.height = height;
                this.particles = [];
                this.ripples = [];

                if (this.weatherMode === 'cyber_rain') {
                    // 42 Angled Neon Rain Streaks
                    for (let i = 0; i < 42; i++) {
                        this.particles.push({
                            x: Math.random() * (width + 120) - 60,
                            y: Math.random() * height,
                            len: 12 + Math.random() * 16,
                            vy: 14 + Math.random() * 8,
                            vx: -2.2,
                            alpha: 0.28 + Math.random() * 0.45,
                            hue: Math.random() > 0.3 ? '#38bdf8' : '#c084fc'
                        });
                    }
                } else if (this.weatherMode === 'magma_embers') {
                    // 40 Rising Buoyant Magma Embers
                    for (let i = 0; i < 40; i++) {
                        this.particles.push({
                            x: Math.random() * width,
                            y: Math.random() * height,
                            size: 1.2 + Math.random() * 2.5,
                            vy: -0.6 - Math.random() * 1.4,
                            vx: (Math.random() - 0.5) * 0.6,
                            wobbleSpeed: 0.05 + Math.random() * 0.05,
                            phase: Math.random() * Math.PI * 2,
                            alpha: 0.3 + Math.random() * 0.6,
                            hue: Math.random() > 0.4 ? '#f97316' : (Math.random() > 0.5 ? '#fbbf24' : '#ef4444')
                        });
                    }
                } else if (this.weatherMode === 'bio_spores') {
                    // 35 Swirling Bioluminescent Spores
                    for (let i = 0; i < 35; i++) {
                        this.particles.push({
                            x: Math.random() * width,
                            y: Math.random() * height,
                            size: 1.4 + Math.random() * 2.2,
                            vy: -0.2 - Math.random() * 0.35,
                            vx: (Math.random() - 0.5) * 0.4,
                            pulseSpeed: 0.03 + Math.random() * 0.05,
                            phase: Math.random() * Math.PI * 2,
                            alpha: 0.25 + Math.random() * 0.5,
                            hue: Math.random() > 0.3 ? '#10b981' : '#06b6d4'
                        });
                    }
                } else {
                    // Default: Cyber Bokeh Motes
                    for (let i = 0; i < 36; i++) {
                        this.particles.push({
                            x: Math.random() * width,
                            y: Math.random() * height,
                            size: 1.2 + Math.random() * 2.4,
                            vy: -0.25 - Math.random() * 0.45,
                            vx: (Math.random() - 0.5) * 0.25,
                            alpha: 0.15 + Math.random() * 0.4,
                            pulseSpeed: 0.04 + Math.random() * 0.06,
                            phase: Math.random() * Math.PI * 2,
                            hue: Math.random() > 0.75 ? '#ff007f' : '#00f0ff'
                        });
                    }
                }
            }

            detectStageWeather(grid) {
                if (!grid || !Array.isArray(grid)) return;
                let hasLava = false;
                let hasSlimeOrCover = false;

                for (let r = 0; r < grid.length; r++) {
                    const row = grid[r] || [];
                    for (let c = 0; c < row.length; c++) {
                        if (row[c] === TILE_LAVA) hasLava = true;
                        if (row[c] === TILE_SLIME || row[c] === TILE_HIGH_GRASS) hasSlimeOrCover = true;
                    }
                }

                let newMode = 'neon_motes';
                if (hasLava) newMode = 'magma_embers';
                else if (hasSlimeOrCover) newMode = 'bio_spores';

                if (newMode !== this.weatherMode) {
                    this.weatherMode = newMode;
                    this.init(this.width || 800, this.height || 800);
                }
            }

            updateAndDraw(ctx, width, height, animTick) {
                ctx.save();

                if (this.weatherMode === 'cyber_rain') {
                    // Render Angled Neon Rain Streaks & Ground Micro-Splashes
                    for (const p of this.particles) {
                        p.x += p.vx;
                        p.y += p.vy;

                        if (p.y > height) {
                            // Ground micro-splash ring
                            if (Math.random() < 0.35 && this.ripples.length < 25) {
                                this.ripples.push({ x: p.x, y: height - 6, r: 1, maxR: 6 + Math.random() * 6, alpha: 0.5, hue: p.hue });
                            }
                            p.y = -p.len;
                            p.x = Math.random() * (width + 120) - 60;
                        }

                        ctx.globalAlpha = p.alpha;
                        ctx.strokeStyle = p.hue;
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.moveTo(p.x, p.y);
                        ctx.lineTo(p.x + p.vx * (p.len / 10), p.y + p.len);
                        ctx.stroke();
                    }

                    // Draw Ripples
                    for (let i = this.ripples.length - 1; i >= 0; i--) {
                        const r = this.ripples[i];
                        r.r += 0.6;
                        r.alpha *= 0.88;
                        if (r.r >= r.maxR || r.alpha <= 0.02) {
                            this.ripples.splice(i, 1);
                            continue;
                        }
                        ctx.globalAlpha = r.alpha;
                        ctx.strokeStyle = r.hue;
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.ellipse(r.x, r.y, r.r, r.r * 0.45, 0, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                } else if (this.weatherMode === 'magma_embers') {
                    // Render Buoyant Glowing Magma Embers with Convection Wobble
                    for (const p of this.particles) {
                        p.y += p.vy;
                        p.x += p.vx + Math.sin(animTick * p.wobbleSpeed + p.phase) * 0.6;

                        if (p.y < 0) {
                            p.y = height;
                            p.x = Math.random() * width;
                        }

                        const a = p.alpha * (0.65 + 0.35 * Math.sin(animTick * 0.08 + p.phase));
                        ctx.globalAlpha = a;
                        ctx.fillStyle = p.hue;
                        ctx.shadowColor = p.hue;
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else if (this.weatherMode === 'bio_spores') {
                    // Render Bioluminescent Spores with Pulsing Halos
                    for (const p of this.particles) {
                        p.y += p.vy;
                        p.x += p.vx + Math.sin(animTick * p.pulseSpeed + p.phase) * 0.4;

                        if (p.y < 0) {
                            p.y = height;
                            p.x = Math.random() * width;
                        }

                        const a = p.alpha * (0.6 + 0.4 * Math.sin(animTick * p.pulseSpeed + p.phase));
                        ctx.globalAlpha = a;
                        ctx.fillStyle = p.hue;
                        ctx.shadowColor = p.hue;
                        ctx.shadowBlur = 10;
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else {
                    // Render Cyber Bokeh Motes
                    for (const m of this.particles) {
                        m.y += m.vy;
                        m.x += m.vx + Math.sin(animTick * 0.03 + m.phase) * 0.25;
                        if (m.y < 0) {
                            m.y = height;
                            m.x = Math.random() * width;
                        }
                        if (m.x < 0) m.x = width;
                        if (m.x > width) m.x = 0;

                        const a = m.alpha * (0.6 + 0.4 * Math.sin(animTick * m.pulseSpeed + m.phase));
                        ctx.globalAlpha = a;
                        ctx.fillStyle = m.hue;
                        ctx.shadowColor = m.hue;
                        ctx.shadowBlur = 6;
                        ctx.beginPath();
                        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                ctx.restore();
            }
        }

        /* =========================================================================
           INTERACTIVE FLUID WAVE DYNAMICS ENGINE (Water & Magma Wave Equations)
           ========================================================================= */
        class FluidDynamicsEngine {
            constructor() {
                this.boardSize = 11;
                this.subGrid = 4; // 4x4 simulation cells per board tile
                this.w = 44;
                this.h = 44;
                this.u = new Float32Array(this.w * this.h);
                this.v = new Float32Array(this.w * this.h);
                this.isLiquid = new Uint8Array(this.w * this.h); // 0: solid, 1: water, 2: lava
                this.damping = 0.958;
                this.c2 = 0.20;
            }

            init(boardSize, grid) {
                this.boardSize = boardSize || 11;
                this.subGrid = 4;
                this.w = this.boardSize * this.subGrid;
                this.h = this.boardSize * this.subGrid;
                const total = this.w * this.h;
                this.u = new Float32Array(total);
                this.v = new Float32Array(total);
                this.isLiquid = new Uint8Array(total);

                if (grid && Array.isArray(grid)) {
                    for (let r = 0; r < this.boardSize; r++) {
                        const row = grid[r] || [];
                        for (let c = 0; c < this.boardSize; c++) {
                            const t = row[c];
                            const isLiq = (t === TILE_WATER || t === TILE_LAVA);
                            if (isLiq) {
                                for (let sy = 0; sy < this.subGrid; sy++) {
                                    for (let sx = 0; sx < this.subGrid; sx++) {
                                        const fy = r * this.subGrid + sy;
                                        const fx = c * this.subGrid + sx;
                                        this.isLiquid[fy * this.w + fx] = (t === TILE_LAVA) ? 2 : 1;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            disturb(gridX, gridY, impulse = 1.0, radius = 2.4) {
                const fx = Math.floor(gridX * this.subGrid);
                const fy = Math.floor(gridY * this.subGrid);
                const rInt = Math.ceil(radius);
                for (let dy = -rInt; dy <= rInt; dy++) {
                    const py = fy + dy;
                    if (py <= 0 || py >= this.h - 1) continue;
                    for (let dx = -rInt; dx <= rInt; dx++) {
                        const px = fx + dx;
                        if (px <= 0 || px >= this.w - 1) continue;
                        const dist = Math.hypot(dx, dy);
                        if (dist <= radius) {
                            const idx = py * this.w + px;
                            if (this.isLiquid[idx]) {
                                const factor = (1 - dist / radius) * impulse;
                                this.v[idx] += factor * 0.35;
                                this.u[idx] += factor * 0.45;
                            }
                        }
                    }
                }
            }

            update() {
                const w = this.w;
                const h = this.h;
                const u = this.u;
                const v = this.v;
                const isLiq = this.isLiquid;
                const c2 = this.c2;
                const damping = this.damping;

                for (let y = 1; y < h - 1; y++) {
                    const rowOffset = y * w;
                    for (let x = 1; x < w - 1; x++) {
                        const idx = rowOffset + x;
                        if (!isLiq[idx]) continue;
                        const laplacian = u[idx - 1] + u[idx + 1] + u[idx - w] + u[idx + w] - 4 * u[idx];
                        v[idx] = (v[idx] + laplacian * c2) * damping;
                        u[idx] += v[idx];
                    }
                }
            }

            renderFluidEffects(ctx, cellSize, boardSize) {
                const subSize = cellSize / this.subGrid;
                const w = this.w;
                const h = this.h;
                const u = this.u;
                const isLiq = this.isLiquid;

                ctx.save();
                for (let y = 1; y < h - 1; y++) {
                    const rowOffset = y * w;
                    for (let x = 1; x < w - 1; x++) {
                        const idx = rowOffset + x;
                        const liqType = isLiq[idx];
                        if (!liqType) continue;

                        const val = u[idx];
                        if (Math.abs(val) > 0.08) {
                            const cx = (x + 0.5) * subSize;
                            const cy = (y + 0.5) * subSize;
                            const r = Math.min(subSize * 1.6, Math.abs(val) * subSize * 0.95);

                            if (liqType === 2) {
                                // Magma fissure wave crest
                                ctx.globalAlpha = Math.min(0.85, Math.abs(val) * 0.95);
                                ctx.fillStyle = val > 0 ? '#fef08a' : '#ef4444';
                                ctx.shadowColor = '#f97316';
                                ctx.shadowBlur = 8;
                                ctx.beginPath();
                                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                                ctx.fill();
                            } else {
                                // Water caustic specular crest
                                ctx.globalAlpha = Math.min(0.75, Math.abs(val) * 0.85);
                                ctx.fillStyle = '#ffffff';
                                ctx.shadowColor = '#00f0ff';
                                ctx.shadowBlur = 6;
                                ctx.beginPath();
                                ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        }
                    }
                }
                ctx.restore();
            }
        }

        /* =========================================================================
           HOLOGRAPHIC GHOST RUNNER & VISUAL PATH TRACE ENGINE (AI Solver Avatar)
           ========================================================================= */
        class HolographicGhostEngine {
            constructor() {
                this.active = false;
                this.showConduit = true;
                this.waypoints = [];
                this.mode = 'full';
                this.currentIndex = 0;
                this.progress = 0;
                this.speed = 3.6; // waypoints per second
                this.ghost = {
                    renderX: 0,
                    renderY: 0,
                    dir: 'down',
                    isShooting: false
                };
                this.loopHoldTimer = 0;
                this.trails = [];
            }

            reset() {
                this.active = false;
                this.waypoints = [];
                this.currentIndex = 0;
                this.progress = 0;
                this.loopHoldTimer = 0;
                this.trails = [];
            }

            start(levelData, currentLolo, currentBlocks, currentEnemies, currentGrid, options = {}) {
                return this.applySolution(levelData, currentLolo, currentBlocks, currentEnemies, currentGrid, null, options);
            }

            applySolution(levelData, currentLolo, currentBlocks, currentEnemies, currentGrid, precomputedSol = null, options = {}) {
                if (!levelData || !currentLolo) return { success: false, reason: 'Invalid level data' };

                let sol = precomputedSol || LoloMathSolver.solve({
                    grid: currentGrid || levelData.grid,
                    lolo: currentLolo,
                    blocks: currentBlocks || levelData.blocks || [],
                    enemies: currentEnemies || levelData.enemies || [],
                    ammo: currentLolo.ammo || 0
                }, 30000);

                let startPos = { x: currentLolo.x, y: currentLolo.y };
                let startDir = currentLolo.dir || 'down';

                if (!sol || !sol.solvable) {
                    sol = LoloMathSolver.solve(levelData, 35000);
                    if (levelData.lolo) {
                        startPos = { x: levelData.lolo.x, y: levelData.lolo.y };
                    }
                }

                if (!sol || !sol.solvable || !sol.path || sol.path.length === 0) {
                    return { success: false, reason: sol ? sol.reason : 'No solution path found' };
                }

                const boardSize = (levelData.grid && levelData.grid.length) || GRID_SIZE;
                let portalA = null, portalB = null;
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        if (levelData.grid[r][c] === TILE_PORTAL_A) portalA = { x: c, y: r };
                        if (levelData.grid[r][c] === TILE_PORTAL_B) portalB = { x: c, y: r };
                    }
                }

                let cx = startPos.x;
                let cy = startPos.y;
                this.waypoints = [{
                    x: cx,
                    y: cy,
                    action: 'start',
                    dir: startDir,
                    isShoot: false
                }];

                for (let i = 0; i < sol.path.length; i++) {
                    const step = sol.path[i];
                    let nextDir = 'down';
                    let isShoot = false;
                    let shootDir = null;

                    if (typeof step === 'string' && step.startsWith('S_')) {
                        isShoot = true;
                        shootDir = step.substring(2).toLowerCase();
                        this.waypoints.push({
                            x: cx,
                            y: cy,
                            action: 'shoot',
                            dir: shootDir,
                            isShoot: true,
                            shootDir: shootDir
                        });
                    } else {
                        if (step === 'U') { cy--; nextDir = 'up'; }
                        else if (step === 'D') { cy++; nextDir = 'down'; }
                        else if (step === 'L') { cx--; nextDir = 'left'; }
                        else if (step === 'R') { cx++; nextDir = 'right'; }

                        if (portalA && portalB) {
                            if (cx === portalA.x && cy === portalA.y) { cx = portalB.x; cy = portalB.y; }
                            else if (cx === portalB.x && cy === portalB.y) { cx = portalA.x; cy = portalA.y; }
                        }

                        this.waypoints.push({
                            x: cx,
                            y: cy,
                            action: 'move',
                            dir: nextDir,
                            isShoot: false
                        });
                    }
                }

                const mode = (options && options.mode) || 'full';
                const maxSteps = (options && Number.isFinite(options.maxSteps)) ? options.maxSteps : Infinity;
                this.mode = mode;
                if (Number.isFinite(maxSteps) && this.waypoints.length > maxSteps + 1) {
                    this.waypoints = this.waypoints.slice(0, maxSteps + 1);
                }
                this.currentIndex = 0;
                this.progress = 0;
                this.ghost.renderX = this.waypoints[0].x;
                this.ghost.renderY = this.waypoints[0].y;
                this.ghost.dir = this.waypoints[0].dir;
                this.active = true;
                this.loopHoldTimer = 0;
                this.trails = [];

                return { success: true, moves: sol.moves || sol.path.length };
            }

            stop() {
                this.active = false;
                this.trails = [];
            }

            toggle(game, options = {}) {
                const reqMode = (options && options.mode) || 'full';
                if (this.active && this.mode === reqMode) {
                    this.stop();
                    return { active: false };
                } else {
                    const res = this.start(
                        game.activeLevelData || ALL_100_LEVELS[game.currentLevelIndex],
                        game.lolo,
                        game.blocks,
                        game.enemies,
                        game.grid,
                        options
                    );
                    return { active: res.success, res, mode: reqMode };
                }
            }

            async toggleAsync(game, options = {}) {
                const reqMode = (options && options.mode) || 'full';
                if (this.active && this.mode === reqMode) {
                    this.stop();
                    return { active: false };
                }
                const levelData = game.activeLevelData || ALL_100_LEVELS[game.currentLevelIndex];
                let sol = null;
                try {
                    sol = await LoloSolverWorkerClient.solve({
                        grid: game.grid || levelData.grid,
                        lolo: { x: game.lolo.x, y: game.lolo.y, dir: game.lolo.dir, ammo: game.lolo.ammo || 0 },
                        blocks: (game.blocks || []).map(b => ({ x: b.x, y: b.y, type: b.type || BLOCK_ALLOY, dir: b.dir })),
                        enemies: (game.enemies || []).map(e => ({
                            type: e.type, x: e.x, y: e.y, dir: e.dir || 'down',
                            dirs: e.dirs ? [...e.dirs] : null, axis: e.axis, range: e.range,
                            isEgg: !!e.isEgg, isVaporized: !!e.isVaporized
                        })),
                        ammo: game.lolo.ammo || 0
                    }, 35000, 'ghost');
                    if (!sol || !sol.solvable) {
                        sol = await LoloSolverWorkerClient.solve(levelData, 45000, 'ghost');
                        if (sol && sol.solvable && levelData && levelData.lolo) {
                            // Apply against initial layout if current board became deadlocked
                            const fallbackRes = this.applySolution(levelData, levelData.lolo, levelData.blocks, levelData.enemies, levelData.grid, sol, options);
                            return { active: fallbackRes.success, res: fallbackRes, mode: reqMode };
                        }
                    }
                } catch (e) {
                    sol = null;
                }
                const res = this.applySolution(levelData, game.lolo, game.blocks, game.enemies, game.grid, sol, options);
                return { active: res.success, res, mode: reqMode };
            }

            update(dt, animTick) {
                if (!this.active || this.waypoints.length < 2) return;

                if (this.loopHoldTimer > 0) {
                    this.loopHoldTimer -= dt;
                    if (this.loopHoldTimer <= 0) {
                        this.currentIndex = 0;
                        this.progress = 0;
                        this.ghost.renderX = this.waypoints[0].x;
                        this.ghost.renderY = this.waypoints[0].y;
                    }
                    return;
                }

                this.progress += dt * this.speed;

                const currWP = this.waypoints[this.currentIndex];
                const nextWP = this.waypoints[this.currentIndex + 1];

                if (!nextWP) {
                    this.loopHoldTimer = 1.6;
                    return;
                }

                const t = Math.min(1, this.progress);
                this.ghost.renderX = currWP.x + (nextWP.x - currWP.x) * t;
                this.ghost.renderY = currWP.y + (nextWP.y - currWP.y) * t;
                this.ghost.dir = nextWP.dir || currWP.dir;
                this.ghost.isShooting = nextWP.isShoot;

                if (animTick % 4 === 0) {
                    this.trails.push({
                        x: this.ghost.renderX,
                        y: this.ghost.renderY,
                        dir: this.ghost.dir,
                        alpha: 0.45
                    });
                    if (this.trails.length > 8) this.trails.shift();
                }

                if (this.progress >= 1) {
                    this.progress = 0;
                    this.currentIndex++;
                    if (this.currentIndex >= this.waypoints.length - 1) {
                        this.loopHoldTimer = 1.6;
                    }
                }

                this.trails.forEach(tr => { tr.alpha *= 0.88; });
            }

            drawPathConduit(ctx, cellSize, animTick) {
                if (!this.active || !this.showConduit || this.waypoints.length < 2) return;

                ctx.save();
                // 1. Glowing Neon Outer Aura Conduit
                ctx.strokeStyle = this.mode === 'nudge' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(0, 240, 255, 0.22)';
                ctx.lineWidth = 6.0;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                for (let i = 0; i < this.waypoints.length; i++) {
                    const wp = this.waypoints[i];
                    const px = (wp.x + 0.5) * cellSize;
                    const py = (wp.y + 0.5) * cellSize;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();

                // 2. Animated Flowing Core Laser with Chevrons
                ctx.strokeStyle = this.mode === 'nudge' ? '#fbbf24' : '#00f0ff';
                ctx.lineWidth = 2.2;
                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 10;
                ctx.setLineDash([7, 5]);
                ctx.lineDashOffset = -animTick * 0.9;
                ctx.beginPath();
                for (let i = 0; i < this.waypoints.length; i++) {
                    const wp = this.waypoints[i];
                    const px = (wp.x + 0.5) * cellSize;
                    const py = (wp.y + 0.5) * cellSize;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.shadowBlur = 0;

                // 3. Waypoint Interaction Nodes
                for (let i = 0; i < this.waypoints.length; i++) {
                    const wp = this.waypoints[i];
                    const px = (wp.x + 0.5) * cellSize;
                    const py = (wp.y + 0.5) * cellSize;

                    if (i === this.waypoints.length - 1) {
                        const starPulse = 1.0 + Math.sin(animTick * 0.15) * 0.3;
                        ctx.fillStyle = '#fef08a';
                        ctx.shadowColor = '#ffd700';
                        ctx.shadowBlur = 14;
                        ctx.beginPath();
                        ctx.arc(px, py, cellSize * 0.24 * starPulse, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (wp.isShoot) {
                        ctx.strokeStyle = '#ff007f';
                        ctx.lineWidth = 1.8;
                        ctx.beginPath();
                        ctx.arc(px, py, cellSize * 0.22, 0, Math.PI * 2);
                        ctx.moveTo(px - cellSize * 0.26, py); ctx.lineTo(px + cellSize * 0.26, py);
                        ctx.moveTo(px, py - cellSize * 0.26); ctx.lineTo(px, py + cellSize * 0.26);
                        ctx.stroke();
                    } else if (i % 3 === 0 || i === 0) {
                        ctx.fillStyle = '#00f0ff';
                        ctx.beginPath();
                        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                ctx.restore();
            }

            drawGhost(ctx, cellSize, animTick, drawLoloFn) {
                if (!this.active || this.waypoints.length < 2) return;

                const gx = this.ghost.renderX * cellSize;
                const gy = this.ghost.renderY * cellSize;
                const cx = (this.ghost.renderX + 0.5) * cellSize;

                ctx.save();

                // 1. Holographic After-Image Trails
                this.trails.forEach(tr => {
                    ctx.save();
                    ctx.globalAlpha = tr.alpha * 0.45;
                    ctx.fillStyle = '#00f0ff';
                    ctx.beginPath();
                    ctx.arc((tr.x + 0.5) * cellSize, (tr.y + 0.5) * cellSize, cellSize * 0.32, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                });

                // 2. Chromatic Aberration Hologram
                const glitchShift = Math.sin(animTick * 0.25) * 2.0;

                // Magenta Shift Shadow
                ctx.save();
                ctx.globalAlpha = 0.28;
                ctx.translate(glitchShift, 0);
                if (typeof drawLoloFn === 'function') {
                    drawLoloFn(ctx, gx + glitchShift, gy, cellSize);
                }
                ctx.restore();

                // Cyan Core Hologram
                ctx.save();
                ctx.globalAlpha = 0.65 + Math.sin(animTick * 0.12) * 0.18;
                ctx.translate(-glitchShift * 0.5, 0);
                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 15;
                if (typeof drawLoloFn === 'function') {
                    drawLoloFn(ctx, gx, gy, cellSize);
                }

                // 3. Scanline Hologram Overlay
                ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
                for (let sl = 0; sl < cellSize; sl += 4) {
                    ctx.fillRect(gx, gy + sl, cellSize, 1.2);
                }

                // 4. Floating Holographic HUD Tag: [AI GHOST // SOLVER]
                ctx.font = 'bold 9px "Rajdhani", sans-serif';
                ctx.fillStyle = '#00f0ff';
                ctx.textAlign = 'center';
                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 6;
                ctx.fillText(this.mode === 'nudge' ? '◈ NUDGE // NEXT 3 STEPS ◈' : '◈ AI GHOST // CAINE ◈', cx, gy - 6);

                ctx.restore();
                ctx.restore();
            }
        }

        class GameEngine {
            constructor() {
                this.canvas = document.getElementById('gameCanvas');
                this.ctx = this.canvas.getContext('2d');
                this.particles = new ParticleSystem();
                this.camera = new TraumaCamera();
                this.hitStop = new HitStopManager();
                this.loloSquash = new SquashStretchRig();
                this.defaultBlockSquash = new SquashStretchRig();
                this.atmosphere = new AtmosphereEngine();
                this.fluid = new FluidDynamicsEngine();
                this.ghost = new HolographicGhostEngine();

                this.currentMode = MODE_CAMPAIGN; // 'campaign' | 'random' | 'daily'
                this.currentLevelIndex = 0;
                this.activeLevelData = null;
                this.randomDifficulty = DIFFICULTY_MEDIUM;
                this.randomSeed = `${RANDOM_SEED_PREFIX}7749`;
                this.dailyDate = '';

                this.speedrunEnabled = false;
                this.stageStartTime = Date.now();
                this.campaignSpeedrunStart = null;
                this.shotsFiredInStage = 0;
                this.laserDeflectCount = 0;
                this.maxMaglevDistance = 0;
                this.pushStrainTimer = 0;
                this.lastMoveTick = 0;
                this.visorPinned = false;
                this.visorShiftHeld = false;
                this.viewedBriefings = {};
                this.briefingInterval = null;

                this.unlockedLevel = 1;
                this.activeSkin = (typeof localStorage !== 'undefined' && localStorage.getItem('lolo_active_skin')) || 'infiltrator';
                this.movesCount = 0;
                this.grid = [];
                this.lolo = { x: 5, y: 9, dir: 'down', ammo: 0, renderX: 5, renderY: 9 };
                this.blocks = [];
                this.enemies = [];
                this.projectiles = [];
                this.pressurePlates = { cyan: false, magenta: false };
                this.shatteredTiles = {};
                this.blinkTimer = 0;
                this.blinkPhase = true;
                this.electrifiedWater = new Set();
                this.turretSockets = {};
                this.specterFlicker = {};
                this.undoStack = [];

                this.animTick = 0;
                this.shakeIntensity = 0;
                this.isEditorMode = false;
                this.selectedPaletteTile = TILE_WALL;
                this.hoverTile = { x: -1, y: -1 };

                this.loadProgress();
                this.loadLevel(this.currentLevelIndex);
            }

            setSkin(skinKey) {
                this.activeSkin = skinKey;
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem('lolo_active_skin', skinKey);
                }
            }

            loadProgress() {
                if (typeof localStorage === 'undefined') return;
                const saved = localStorage.getItem('lolo_cyber_unlocked');
                if (saved) {
                    this.unlockedLevel = Math.max(1, parseInt(saved, 10));
                }
                const savedStage = localStorage.getItem('lolo_cyber_current_stage');
                if (savedStage) {
                    const parsed = parseInt(savedStage, 10);
                    if (!isNaN(parsed) && parsed >= 1 && parsed <= 100) {
                        this.currentLevelIndex = parsed - 1;
                    }
                }
                const savedSkin = localStorage.getItem('lolo_active_skin');
                if (savedSkin) {
                    this.activeSkin = savedSkin;
                }
            }

            saveProgress() {
                if (typeof localStorage === 'undefined') return;
                localStorage.setItem('lolo_cyber_unlocked', (this.unlockedLevel || 1).toString());
                if (this.currentMode === MODE_CAMPAIGN) {
                    localStorage.setItem('lolo_cyber_current_stage', (this.currentLevelIndex + 1).toString());
                }
            }

            loadLevel(index) {
                const requestedIndex = ((index % 100) + 100) % 100;
                const levelData = ensureCampaignLevel(requestedIndex + 1) || ALL_100_LEVELS[requestedIndex];
                if (!levelData) return;

                this.currentMode = MODE_CAMPAIGN;
                this.currentLevelIndex = requestedIndex;
                this.unlockedLevel = Math.max(this.unlockedLevel || 1, requestedIndex + 1);
                this.saveProgress();
                this.activeLevelData = levelData;
                this.initLevelFromData(levelData);
                this.checkSectorBriefingTrigger(requestedIndex + 1);
                this.updatePrevNextButtons();
            }

            loadDailyLevel(dateStr = null) {
                const today = dateStr || DailyHackManager.getTodayUTCString();
                const seed = DailyHackManager.getDailySeed(today);
                const gridSize = DailyHackManager.getDailyGridSize(today);
                const levelData = LoloRandomGenerator.generate(DIFFICULTY_MEDIUM, seed, gridSize);
                if (!levelData) return;

                this.currentMode = MODE_DAILY;
                this.dailyDate = today;
                this.randomDifficulty = DIFFICULTY_MEDIUM;
                this.randomSeed = seed;
                this.activeLevelData = levelData;
                this.initLevelFromData(levelData);

                // Highlight canvas wrapper with visual amber flash
                const wrapper = document.getElementById('canvas-container-wrapper');
                if (wrapper) {
                    wrapper.classList.add('ring-4', 'ring-amber-500', 'shadow-2xl', 'shadow-amber-500/40');
                    setTimeout(() => {
                        wrapper.classList.remove('ring-4', 'ring-amber-500', 'shadow-2xl', 'shadow-amber-500/40');
                    }, 1000);
                }

                // Show prominent toast notification banner
                if (typeof achievements !== 'undefined' && achievements && typeof achievements.showCustomToast === 'function') {
                    achievements.showCustomToast(
                        'fa-fire',
                        'DAILY PROTOCOL INFILTRATED',
                        `Chamber Seed: ${seed}`,
                        `Grid Scale: ${gridSize}×${gridSize} • Date: ${today}`,
                        'from-amber-600 to-orange-500',
                        'border-amber-500/60'
                    );
                }

                // Burst particles on canvas
                if (this.particles && this.canvas && this.lolo) {
                    const cellSize = this.canvas.width / (this.grid.length || GRID_SIZE);
                    const cx = (this.lolo.renderX + 0.5) * cellSize;
                    const cy = (this.lolo.renderY + 0.5) * cellSize;
                    this.particles.floatingText(this.canvas.width / 2, 45, `DAILY PROTOCOL: [${seed}]`, '#f59e0b');
                    this.particles.ripple(cx, cy, '#f59e0b', 70);
                }
            }

            checkSectorBriefingTrigger(stageNum) {
                // Sector briefings are available on-demand via the Tactical Dossier "Sector Briefing" button
            }

            showSectorBriefing(stageNum = null) {
                const num = stageNum || (this.currentLevelIndex + 1);
                const isDaily = this.currentMode === 'daily';
                const isRandom = this.currentMode === 'random';

                let tierTag = 'SECURITY TIER 1 • SECTOR ALPHA';
                let sectorTitle = `STAGE ${num}: INFILTRATION PERIMETER`;
                let threatRating = 'STANDARD';
                let mechanicsSummary = 'Push-Blocks • Laser Avoidance • Core Extraction';
                let briefingText = '';

                // Analyze active chamber elements
                const enemyCounts = {};
                (this.enemies || []).forEach(e => {
                    if (!e.isVaporized) {
                        const t = e.type || 'sentry';
                        enemyCounts[t] = (enemyCounts[t] || 0) + 1;
                    }
                });

                const enemyNames = {
                    'snake': 'Serpent Drone',
                    'medusa': 'Cardinal Medusa Sentry',
                    'medusa_diag': 'Diagonal Medusa-X',
                    'medusa_omni': 'Omni 360° Sentry',
                    'don_medusa': 'Don Medusa Patrol',
                    'skull': 'Slumbering Skull Mech',
                    'alma': 'Alma Buzzsaw Chaser',
                    'rocky': 'Rocky Bruiser',
                    'leeper': 'EMP Leeper Nanobot',
                    'gol': 'Cyber Dragon Gol',
                    'turret': 'Multi-Vector Turret'
                };

                const enemyThreatList = Object.keys(enemyCounts).map(t => `${enemyCounts[t]}× ${enemyNames[t] || t.toUpperCase()}`).join(', ');

                // Analyze tiles & blocks
                let hasWater = false, hasIce = false, hasPortals = false, hasPrisms = false, hasBombs = false, hasHolo = false;
                if (this.grid) {
                    for (let r = 0; r < this.grid.length; r++) {
                        for (let c = 0; c < this.grid[r].length; c++) {
                            const tile = this.grid[r][c];
                            if (tile === TILE_WATER) hasWater = true;
                            if (tile === TILE_ICE) hasIce = true;
                            if (tile === TILE_PORTAL_A || tile === TILE_PORTAL_B) hasPortals = true;
                        }
                    }
                }
                (this.blocks || []).forEach(b => {
                    if (b.type === BLOCK_REFLECTOR) hasPrisms = true;
                    if (b.type === BLOCK_BOMB) hasBombs = true;
                    if (b.type === BLOCK_HOLO) hasHolo = true;
                });

                const specialMechanics = [];
                if (this.blocks && this.blocks.length > 0) specialMechanics.push(`${this.blocks.length}× Alloy Push-Blocks`);
                if (hasPrisms) specialMechanics.push('90° Optical Laser Prisms');
                if (hasWater) specialMechanics.push('Plasma Coolant Streams');
                if (hasIce) specialMechanics.push('Frictionless Mag-Lev Ice');
                if (hasPortals) specialMechanics.push('Quantum Warp Portals');
                if (hasBombs) specialMechanics.push('Plasma Detonator Bombs');
                if (hasHolo) specialMechanics.push('Phasing Holo-Barriers');
                if (specialMechanics.length === 0) specialMechanics.push('Standard Security Floor');

                mechanicsSummary = specialMechanics.join(' • ');

                if (isDaily) {
                    const todayStr = this.dailyDate || DailyHackManager.getTodayUTCString();
                    tierTag = `DAILY PROTOCOL • UTC ${todayStr}`;
                    sectorTitle = `SYNCHRONIZED CHAMBER: ${this.randomSeed || 'DAILY MATRIX'}`;
                    threatRating = (this.enemies && this.enemies.length >= 4) ? 'SEVERE' : (this.enemies && this.enemies.length >= 2 ? 'ELEVATED' : 'STANDARD');
                    briefingText = `Operative Caine, intelligence telemetry for today's globally synchronized Daily Protocol [${this.randomSeed || 'DAILY'}]. `
                        + `This adaptive ${(this.grid && this.grid.length) || 11}×${(this.grid && this.grid.length) || 11} chamber is armed with ${enemyThreatList || 'Automated Defenses'} and ${mechanicsSummary}. `
                        + `Extract all Cyber Cores to release the vault payload and secure today's streak verification token.`;
                } else if (isRandom) {
                    const diffName = (this.randomDifficulty || 'MEDIUM').toUpperCase();
                    tierTag = `RANDOM LAB SIMULATION • ${diffName} DIFFICULTY`;
                    sectorTitle = `SYNTHETIC PROTOCOL [${this.randomSeed || 'PROTOTYPE'}]`;
                    threatRating = diffName === 'MASTER' ? 'APEX LETHAL' : (diffName === 'HARD' ? 'HIGH' : 'STANDARD');
                    briefingText = `Procedural simulation chamber initialized. Threat telemetry reports: ${enemyThreatList || 'Minimal Hostiles'}. `
                        + `Environmental configuration: ${mechanicsSummary}. Formulate your move sequence, shield laser sightlines, and decrypt the extraction gateway.`;
                } else {
                    // Campaign Stage (1 to 100)
                    const stageNames = [
                        // Sector 1: 1-10
                        "INFILTRATION PERIMETER", "CARDINAL CROSSFIRE", "SERPENT EGG FERRY", "OPTIC SHIELDING CORRIDOR", "DOUBLE ALLOY BARRIER",
                        "LEEPER INTERCEPT MATRIX", "PLASMA WATERWAY PASS", "QUAD SENTRY ALLEY", "TACTICAL REPOSITIONING", "SECTOR ALPHA FINALE",
                        // Sector 2: 11-20
                        "COOLANT CANAL INGRESS", "MAG-LEV ICE SLIPSTREAM", "SUB-ZERO LABYRINTH", "DUAL SERPENT BRIDGING", "GLACIAL RECOIL ARENA",
                        "TURRET FAN FIREWALL", "CHILLING PATROL VECTOR", "FROZEN PRISM ARRAY", "DEEP CANAL CROSSING", "SECTOR BETA FINALE",
                        // Sector 3: 21-40
                        "PRISM OPTICAL REFRACTION", "DIAGONAL MEDUSA SENTRY", "HEXAGONAL DEFLECTION LAB", "MIRROR MATRIX CROSSING", "LASER PINBALL CORRIDOR",
                        "ANGLE OF INCIDENCE", "SPLIT-BEAM PERIMETER", "PRISM MAZE RUNNER", "TWIN SENTRY REFLECTION", "SECTOR GAMMA MIDPOINT",
                        "OPTICAL TRAP ENCLOSURE", "OCTAGONAL LASER WEB", "REFRACTIVE PUZZLE LAB", "HIGH-FREQUENCY INTERCEPT", "MIRRORED GAUNTLET",
                        "LASER WEAPONS TESTING", "CORNER DEFLECTOR WING", "PRISM RUNNER ESCAPE", "CONVERGENT BEAM MATRIX", "SECTOR GAMMA FINALE",
                        // Sector 4: 41-60
                        "DON MEDUSA PATROL ROUTE", "MOBILE SENTINEL GAUNTLET", "PLASMA BOMB DETONATION", "CRACKED BULKHEAD BREACH", "TIMED DEMOLITION RUN",
                        "INTERSECTING PATROLS", "HOLO-BARRIER PHASING", "MOBILE CROSSFIRE LAB", "BLAST RADIUS PROTOCOL", "SECTOR DELTA MIDPOINT",
                        "BOMB CHAIN REACTION", "TRIPLE PATROL CORRIDOR", "HOLO-SHIELD DECEPTION", "HEAVY ARTILLERY ROW", "SPEED DEMOLITION RUN",
                        "DYNAMIC SENTRY CHASE", "TACTICAL CONFINEMENT", "BREACH & EXTRACT", "PATROL CONVERGENCE", "SECTOR DELTA FINALE",
                        // Sector 5: 61-80
                        "QUANTUM PORTAL ALPHA", "WARP MATRIX ENTRANCE", "AWAKENING SKULL VAULT", "INSTANT ACCELERATION CHASE", "DUAL WORMHOLE ROUTE",
                        "PORTAL FLANKING ACTION", "SKULL AMBUSH CHAMBER", "WORMHOLE RELAY GAUNTLET", "SLEEPING DRAGON LAIR", "SECTOR EPSILON MIDPOINT",
                        "CHRONO-WARP ESCAPE", "MULTI-TURRET CROSSROADS", "SKULL HORDE CONTAINMENT", "WORMHOLE SOKOBAN WING", "RAPID EXTRACTION DRILL",
                        "QUANTUM MAZE DISRUPTION", "SLEEP-STATE INTERCEPT", "PORTAL INTERLOCK HUB", "WARP GAUNTLET RUN", "SECTOR EPSILON FINALE",
                        // Sector 6: 81-100
                        "OMNI SENTRY INGRESS", "360-DEGREE CROSSFIRE", "HYDRAULIC GOLEM SANCTUM", "THE BRUISER GAUNTLET", "GRANDMASTER APEX LAB",
                        "OCTA-BEAM NIGHTMARE", "GOLEM PUSH CRUCIBLE", "THE OVERLORD BARRICADE", "CYBER MATRIX APEX", "SECTOR OMEGA MIDPOINT",
                        "ULTIMATE SENTRY NEXUS", "THE 19x19 COLOSSEUM", "TITANIC DEFLECTION LAB", "CYBER DRAGON ASCENSION", "CHAOS VECTOR OVERLOAD",
                        "THE MASTER PARADOX", "APEX SOKOBAN CITADEL", "THE GAUNTLET OF CHAMPIONS", "CORE OVERLORD ANTECHAMBER", "THE FINAL SYNDICATE MAINFRAME"
                    ];

                    const sName = stageNames[num - 1] || `CYBER PUZZLE CHAMBER ${num}`;
                    const sec = (typeof getSectorForStage === 'function') ? getSectorForStage(num) : SECTORS_DATA[Math.min(4, Math.floor((num - 1) / 20))];
                    tierTag = `SECURITY TIER ${sec.id} • SECTOR ${sec.code} (${sec.name.toUpperCase()})`;
                    sectorTitle = `STAGE ${num}: ${sName}`;

                    const threatLevels = ['STANDARD', 'MODERATE', 'ELEVATED', 'HIGH', 'SEVERE', 'APEX MAXIMUM'];
                    threatRating = threatLevels[Math.min(threatLevels.length - 1, Math.floor((num - 1) / 18))];

                    // Generate stage-specific directive
                    let directive = '';
                    if (enemyCounts['medusa'] || enemyCounts['medusa_diag'] || enemyCounts['medusa_omni'] || enemyCounts['turret']) {
                        directive += `Active laser sentries have line-of-sight locks. Manually reposition push-blocks into firing lanes before stepping into exposed corridors. `;
                    }
                    if (enemyCounts['don_medusa']) {
                        directive += `Mobile Don Medusa sentinels are patrolling on continuous loops. Time your movements to cross corridors while their back is turned. `;
                    }
                    if (enemyCounts['skull'] || enemyCounts['gol']) {
                        directive += `Slumbering hostiles in this chamber will awaken instantly when the final core is collected. Ensure a clear pathway to the exit door before taking the last core. `;
                    }
                    if (enemyCounts['snake']) {
                        directive += `Serpent drones can be shot to form Bio-Eggs, which can be shoved into plasma channels or used as temporary barriers. `;
                    }
                    if (enemyCounts['leeper']) {
                        directive += `EMP Leeper nanobots will follow your position and permanently lock down upon contact. Lead them to an unneeded tile so they do not block critical routes. `;
                    }
                    if (enemyCounts['alma'] || enemyCounts['rocky']) {
                        directive += `Aggressive chasers are actively hunting. Use obstructions and quick turns to outmaneuver them. `;
                    }
                    if (hasPrisms) {
                        directive += `Optical 90° prisms redirect laser beams. Align them to shield your transit corridors or redirect fire. `;
                    }
                    if (hasWater && !enemyCounts['snake']) {
                        directive += `Navigate carefully around superheated plasma waterways. `;
                    }
                    if (hasIce) {
                        directive += `Mag-Lev ice tracks will accelerate pushed blocks until they impact a solid obstruction. `;
                    }
                    if (hasPortals) {
                        directive += `Step into Quantum Portals to teleport between Alpha and Beta node positions. `;
                    }
                    if (hasBombs) {
                        directive += `Detonate plasma bombs to shatter cracked security barriers. `;
                    }

                    if (!directive) {
                        directive = `Extract all Cyber Energy Cores in this chamber to decrypt the Data Vault, retrieve the Great Jewel, and reach the exit portal.`;
                    }

                    briefingText = `Operative Caine, tactical dossier for Stage ${num} [${sName}]. `
                        + `Hostiles detected: ${enemyThreatList || 'None (Automated Puzzle Room)'}. `
                        + `Chamber modules: ${mechanicsSummary}. `
                        + `Tactical directive: ${directive}`;
                }

                const modal = document.getElementById('modal-sector-briefing');
                if (!modal) return;

                const tagEl = document.getElementById('briefing-sector-tag');
                if (tagEl) tagEl.innerText = tierTag;

                const titleEl = document.getElementById('briefing-sector-title');
                if (titleEl) titleEl.innerText = sectorTitle;

                const threatEl = document.getElementById('briefing-threat-level');
                if (threatEl) threatEl.innerText = `THREAT: ${threatRating}`;

                const mechEl = document.getElementById('briefing-mechanics-summary');
                if (mechEl) mechEl.innerText = mechanicsSummary;

                const textEl = document.getElementById('briefing-terminal-text');
                if (textEl) {
                    textEl.innerText = '';
                    let charIndex = 0;
                    const fullText = briefingText;
                    if (this.briefingInterval) clearInterval(this.briefingInterval);
                    this.briefingInterval = setInterval(() => {
                        if (charIndex < fullText.length) {
                            textEl.innerText += fullText[charIndex];
                            if (charIndex % 3 === 0 && typeof audio !== 'undefined' && audio && audio.playTerminalBeep) {
                                audio.playTerminalBeep();
                            }
                            charIndex++;
                        } else {
                            clearInterval(this.briefingInterval);
                            this.briefingInterval = null;
                        }
                    }, 14);
                }

                showModal(modal);
            }

            isLaserBlocker(cx, cy, vec) {
                if (!this.grid || !this.grid[cy]) return true;
                const tile = this.grid[cy][cx];
                if (tile === TILE_WALL || tile === TILE_TREE || tile === TILE_WATER || tile === TILE_CHEST_CLOSED || tile === TILE_CHEST_OPENED || tile === TILE_DOOR_CLOSED || tile === TILE_CRACKED_WALL) {
                    return true;
                }
                const block = this.getBlockAt(cx, cy);
                if (block && block.type !== BLOCK_HOLO) {
                    return true;
                }
                const otherEnemy = this.getEnemyAt(cx, cy);
                if (otherEnemy && !otherEnemy.isVaporized) {
                    return true;
                }
                return false;
            }

            isLoloInDanger() {
                if (this.isDead) return false;
                for (const e of this.enemies) {
                    if (e.isEgg || e.isVaporized) continue;
                    if (e.type === 'leeper' || e.type === 'skull' || e.type === 'alma' || e.type === 'rocky') {
                        const dist = Math.hypot(e.x - this.lolo.x, e.y - this.lolo.y);
                        if (dist <= 2.2) return true;
                    }
                    if (e.type === 'medusa' || e.type === 'medusa_diag' || e.type === 'medusa_omni' || e.type === 'don_medusa' || e.type === 'turret' || (e.type === 'gol' && this.countRemainingHearts() === 0) || ['striker', 'orbiter', 'wisp'].includes(e.type)) {
                        const vectors = getEnemyDirectionVectors(e);
                        for (const vec of vectors) {
                            let cx = e.x + vec.dx;
                            let cy = e.y + vec.dy;
                            const bSize = this.grid ? this.grid.length : GRID_SIZE;
                            while (cx >= 0 && cx < bSize && cy >= 0 && cy < bSize) {
                                if (cx === this.lolo.x && cy === this.lolo.y) return true;
                                if (this.isLaserBlocker(cx, cy, vec)) break;
                                cx += vec.dx;
                                cy += vec.dy;
                            }
                        }
                    }
                }
                return false;
            }

            updatePrevNextButtons() {
                const btnNext = document.getElementById('btn-stage-next');
                const btnPrev = document.getElementById('btn-stage-prev');
                if (btnNext) {
                    btnNext.disabled = false;
                    btnNext.style.opacity = '1';
                    btnNext.style.cursor = 'pointer';
                }
                if (btnPrev) {
                    btnPrev.disabled = false;
                    btnPrev.style.opacity = '1';
                    btnPrev.style.cursor = 'pointer';
                }
            }

            loadRandomLevel(difficulty, seed, precomputedData = null, fromHistory = false) {
                const levelData = precomputedData || LoloRandomGenerator.generate(difficulty, seed);
                if (!levelData || !Array.isArray(levelData.grid) || !Array.isArray(levelData.grid[0])) {
                    return;
                }
                this.currentMode = MODE_RANDOM;
                this.randomDifficulty = difficulty;
                this.randomSeed = seed || levelData.seed;
                this.activeLevelData = levelData;
                this.initLevelFromData(levelData);

                if (!fromHistory && typeof window !== 'undefined') {
                    if (!window.randomSessionHistory) window.randomSessionHistory = [];
                    if (window.randomSessionIndex === undefined || window.randomSessionIndex === null) {
                        window.randomSessionIndex = -1;
                    }

                    const curEntry = window.randomSessionHistory[window.randomSessionIndex];
                    if (!curEntry || curEntry.seed !== this.randomSeed) {
                        if (window.randomSessionIndex >= 0 && window.randomSessionIndex < window.randomSessionHistory.length - 1) {
                            window.randomSessionHistory = window.randomSessionHistory.slice(0, window.randomSessionIndex + 1);
                        }
                        window.randomSessionHistory.push({
                            difficulty: this.randomDifficulty,
                            seed: this.randomSeed,
                            levelData: JSON.parse(JSON.stringify(levelData))
                        });
                        window.randomSessionIndex = window.randomSessionHistory.length - 1;
                    }
                }

                // Visual flash and particle notification on canvas for clear feedback
                const wrapper = document.getElementById('canvas-container-wrapper');
                if (wrapper) {
                    wrapper.classList.add('ring-4', 'ring-purple-500', 'shadow-2xl', 'shadow-purple-500/40');
                    setTimeout(() => {
                        wrapper.classList.remove('ring-4', 'ring-purple-500', 'shadow-2xl', 'shadow-purple-500/40');
                    }, 600);
                }

                if (this.particles && this.canvas && this.lolo) {
                    const cellSize = this.canvas.width / (this.grid.length || GRID_SIZE);
                    const cx = (this.lolo.renderX + 0.5) * cellSize;
                    const cy = (this.lolo.renderY + 0.5) * cellSize;
                    this.particles.floatingText(this.canvas.width / 2, 45, `PROTOCOL: [${this.randomSeed}]`, '#00f0ff');
                    this.particles.ripple(cx, cy, '#00f0ff', 60);
                }
            }

            initLevelFromData(levelData) {
                if (!levelData) {
                    return;
                }
                this.spawnBeamTimer = 22; // Cinematic orbital materialization beam
                if (typeof audio !== 'undefined' && audio.playStageWarp) {
                    audio.playStageWarp();
                }
                if (this.atmosphere && typeof this.atmosphere.detectStageWeather === 'function') {
                    this.atmosphere.detectStageWeather(levelData.grid);
                }

                const rawGrid = Array.isArray(levelData.grid) ? levelData.grid : [];
                const boardSize = rawGrid.length ? rawGrid.length : GRID_SIZE;
                const safeBoardSize = setGridSize(boardSize);
                const normalizedGrid = Array.from({ length: safeBoardSize }, (_, r) => {
                    const row = Array.isArray(rawGrid[r]) ? rawGrid[r] : [];
                    return Array.from({ length: safeBoardSize }, (_, c) => row[c] ?? TILE_FLOOR);
                });

                this.grid = normalizedGrid;

                if (this.fluid && typeof this.fluid.init === 'function') {
                    this.fluid.init(safeBoardSize, this.grid);
                }
                if (this.ghost && typeof this.ghost.reset === 'function') {
                    this.ghost.reset();
                }

                const lolo = levelData.lolo || { x: Math.floor(safeBoardSize / 2), y: safeBoardSize - 2 };
                this.lolo = {
                    x: Math.max(0, Math.min(safeBoardSize - 1, Number(lolo.x) || 0)),
                    y: Math.max(0, Math.min(safeBoardSize - 1, Number(lolo.y) || 0)),
                    renderX: Math.max(0, Math.min(safeBoardSize - 1, Number(lolo.x) || 0)),
                    renderY: Math.max(0, Math.min(safeBoardSize - 1, Number(lolo.y) || 0)),
                    dir: 'down',
                    ammo: 0
                };

                if (this.grid[this.lolo.y] && this.grid[this.lolo.y][this.lolo.x] === TILE_WALL) {
                    this.grid[this.lolo.y][this.lolo.x] = TILE_FLOOR;
                }

                // Strict De-duplication: Ensure no two entities ever occupy the same coordinate
                const blockMap = new Map();
                (levelData.blocks || []).forEach(b => {
                    if (b && typeof b.x === 'number' && typeof b.y === 'number') {
                        blockMap.set(`${b.x},${b.y}`, {
                            ...b,
                            renderX: b.x,
                            renderY: b.y,
                            squashRig: new SquashStretchRig()
                        });
                    }
                });

                const enemyMap = new Map();
                (levelData.enemies || []).forEach(e => {
                    if (e && typeof e.x === 'number' && typeof e.y === 'number') {
                        // If an enemy is placed on the same spot as a block, enemy overrides block
                        blockMap.delete(`${e.x},${e.y}`);
                        enemyMap.set(`${e.x},${e.y}`, {
                            ...e,
                            renderX: e.x,
                            renderY: e.y,
                            isEgg: false,
                            eggTimer: 0,
                            isVaporized: false,
                            respawnTimer: 0,
                            originX: e.x,
                            originY: e.y
                        });
                    }
                });

                // Clear any block or enemy that coincides with Lolo start
                blockMap.delete(`${this.lolo.x},${this.lolo.y}`);
                enemyMap.delete(`${this.lolo.x},${this.lolo.y}`);

                this.blocks = Array.from(blockMap.values());
                this.enemies = Array.from(enemyMap.values());

                this.projectiles = [];
                this.undoStack = [];
                this.movesCount = 0;
                this.pressurePlates = { cyan: false, magenta: false };
                this.shatteredTiles = {};
                this.blinkTimer = 0;
                this.blinkPhase = true;
                this.electrifiedWater = new Set();
                this.turretSockets = {};
                this.specterFlicker = {};
                this.shotsFiredInStage = 0;
                this.laserDeflectCount = 0;
                this.pushStrainTimer = 0;
                this.lastMoveTick = this.animTick;

                this.isDead = false;
                this.isStageCompleted = false;
                this.killer = null;
                this.stageStartTime = Date.now();

                // Clean Slate Guarantee: Completely reset trauma camera, hitstop, and lingering particle state
                if (this.camera) this.camera.reset();
                if (this.hitStop) this.hitStop.reset();
                if (this.particles && typeof this.particles.clear === 'function') this.particles.clear();

                if (typeof window.hideAllModals === 'function') {
                    window.hideAllModals();
                }

                this.updateHUD();
                this.updatePrevNextButtons();
            }

            saveSnapshot() {
                const snapshot = {
                    grid: this.grid.map(row => [...row]),
                    lolo: { ...this.lolo },
                    blocks: this.blocks.map(b => ({ ...b })),
                    enemies: this.enemies.map(e => ({ ...e })),
                    movesCount: this.movesCount,
                    pressurePlates: { ...this.pressurePlates },
                    shatteredTiles: { ...this.shatteredTiles },
                    turretSockets: { ...this.turretSockets }
                };
                this.undoStack.push(snapshot);
                if (this.undoStack.length > 50) this.undoStack.shift();
            }

            undo() {
                if (this.isDead || this.isStageCompleted) return;
                if (this.undoStack.length === 0) return;
                const state = this.undoStack.pop();
                this.grid = state.grid.map(row => [...row]);
                this.lolo = { ...state.lolo };
                this.blocks = state.blocks.map(b => ({ ...b }));
                this.enemies = state.enemies.map(e => ({ ...e }));
                this.movesCount = state.movesCount;
                this.pressurePlates = state.pressurePlates ? { ...state.pressurePlates } : { cyan: false, magenta: false };
                this.shatteredTiles = state.shatteredTiles ? { ...state.shatteredTiles } : {};
                this.turretSockets = state.turretSockets ? { ...state.turretSockets } : {};
                if (typeof this.updatePressurePlates === 'function') this.updatePressurePlates();
                this.updateHUD();

                if (typeof achievements !== 'undefined' && achievements) {
                    achievements.undoCount = (achievements.undoCount || 0) + 1;
                    if (achievements.undoCount >= 15) {
                        achievements.unlock('quantum_rewind');
                    }
                }
            }

            countRemainingHearts() {
                const boardSize = this.grid.length || GRID_SIZE;
                let count = 0;
                for (let r = 0; r < boardSize; r++) {
                    const row = this.grid[r] || [];
                    for (let c = 0; c < boardSize; c++) {
                        if (row[c] === TILE_HEART || row[c] === TILE_HEART_AMMO) count++;
                    }
                }
                return count;
            }

            countTotalHearts() {
                const lvl = this.activeLevelData || ALL_100_LEVELS[this.currentLevelIndex];
                if (!lvl) return 0;
                const boardSize = Array.isArray(lvl.grid) ? lvl.grid.length || GRID_SIZE : GRID_SIZE;
                let count = 0;
                for (let r = 0; r < boardSize; r++) {
                    const row = lvl.grid[r] || [];
                    for (let c = 0; c < boardSize; c++) {
                        if (row[c] === TILE_HEART || row[c] === TILE_HEART_AMMO) count++;
                    }
                }
                return count;
            }

            updateHUD() {
                const lvlNumEl = document.getElementById('hud-level-num');
                if (lvlNumEl) {
                    if (this.currentMode === MODE_RANDOM) {
                        const dShort = this.randomDifficulty ? this.randomDifficulty.charAt(0).toUpperCase() : 'R';
                        lvlNumEl.innerText = `RND-${dShort}`;
                    } else if (this.currentMode === MODE_DAILY) {
                        lvlNumEl.innerText = 'DAILY';
                    } else {
                        lvlNumEl.innerText = this.currentLevelIndex + 1;
                    }
                }
                const remaining = this.countRemainingHearts();
                const total = this.countTotalHearts();
                const heartsEl = document.getElementById('hud-hearts');
                if (heartsEl) heartsEl.innerText = `${total - remaining}/${total}`;
                const ammoEl = document.getElementById('hud-ammo');
                if (ammoEl) ammoEl.innerText = this.lolo.ammo;
                const movesEl = document.getElementById('hud-moves');
                if (movesEl) movesEl.innerText = this.movesCount;

                const levelKey = this.currentMode === 'campaign'
                    ? `campaign_${this.currentLevelIndex + 1}`
                    : (this.currentMode === MODE_DAILY ? `daily_${this.dailyDate}` : `random_${this.randomSeed}`);
                const stats = typeof getLevelStats === 'function' ? getLevelStats(levelKey) : { stars: 0 };
                const hudStarsEl = document.getElementById('hud-stars');
                if (hudStarsEl) {
                    hudStarsEl.innerText = stats.stars > 0 ? ('★'.repeat(stats.stars) + '☆'.repeat(3 - stats.stars)) : '☆☆☆';
                }

                if (typeof updateTotalStarsDisplay === 'function') {
                    updateTotalStarsDisplay();
                }

                // Update Left Tactical Intel Panel
                const modeBadge = document.getElementById('intel-mode-badge');
                if (modeBadge) {
                    if (this.currentMode === MODE_DAILY) {
                        modeBadge.innerText = 'DAILY PROTOCOL';
                        modeBadge.className = 'bg-amber-950 text-amber-300 border border-amber-500/40 text-[10px] font-bold px-2 py-0.5 rounded-md orbitron-font';
                    } else if (this.currentMode === MODE_RANDOM) {
                        modeBadge.innerText = 'RANDOM PROTOCOL';
                        modeBadge.className = 'bg-purple-950 text-purple-300 border border-purple-500/40 text-[10px] font-bold px-2 py-0.5 rounded-md orbitron-font';
                    } else {
                        modeBadge.innerText = 'CAMPAIGN';
                        modeBadge.className = 'bg-cyan-950 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold px-2 py-0.5 rounded-md orbitron-font';
                    }
                }

                const btnReturnCampaign = document.getElementById('btn-return-campaign');
                const btnReturnText = document.getElementById('btn-return-campaign-text');
                if (btnReturnCampaign) {
                    if (this.currentMode !== MODE_CAMPAIGN) {
                        btnReturnCampaign.classList.remove('hidden');
                        if (btnReturnText) {
                            btnReturnText.innerText = `Return to Main Game (Stage ${this.currentLevelIndex + 1})`;
                        }
                    } else {
                        btnReturnCampaign.classList.add('hidden');
                    }
                }

                const stageNameEl = document.getElementById('intel-stage-name');
                if (stageNameEl) {
                    if (this.currentMode === MODE_DAILY) {
                        stageNameEl.innerText = `Daily [${this.dailyDate}]`;
                    } else if (this.currentMode === MODE_RANDOM) {
                        stageNameEl.innerText = (this.activeLevelData && this.activeLevelData.seed) ? `Seed [${this.activeLevelData.seed}]` : 'Random Chamber';
                    } else {
                        stageNameEl.innerText = `Stage ${this.currentLevelIndex + 1} / 100`;
                    }
                }

                const sectorNameEl = document.getElementById('intel-sector-name');
                if (sectorNameEl) {
                    if (this.currentMode === MODE_DAILY) {
                        sectorNameEl.innerText = 'Daily Protocol Matrix';
                        sectorNameEl.className = 'font-bold text-amber-400 orbitron-font text-[11px]';
                    } else if (this.currentMode === MODE_RANDOM) {
                        sectorNameEl.innerText = 'Synthetic Lab Chamber';
                        sectorNameEl.className = 'font-bold text-pink-400 orbitron-font text-[11px]';
                    } else {
                        const sec = (typeof getSectorForStage === 'function')
                            ? getSectorForStage(this.currentLevelIndex + 1)
                            : (typeof SECTORS_DATA !== 'undefined' ? SECTORS_DATA[Math.min(4, Math.floor(this.currentLevelIndex / 20))] : null);
                        if (sec) {
                            sectorNameEl.innerText = `Sec ${sec.id}: ${sec.name}`;
                            sectorNameEl.className = `font-bold ${sec.textColor} orbitron-font text-[11px]`;
                        } else {
                            sectorNameEl.innerText = `Sector ${Math.floor(this.currentLevelIndex / 20) + 1}`;
                            sectorNameEl.className = 'font-bold text-cyan-400 orbitron-font text-[11px]';
                        }
                    }
                }

                const diffEl = document.getElementById('intel-difficulty');
                if (diffEl) {
                    const diff = this.currentMode === MODE_DAILY
                        ? 'Medium'
                        : (this.currentMode === MODE_RANDOM
                            ? (this.randomDifficulty || 'Medium')
                            : getCampaignDifficultyForStage(this.currentLevelIndex + 1));
                    diffEl.innerText = diff.charAt(0).toUpperCase() + diff.slice(1);
                    diffEl.className = diff === 'easy' ? 'font-bold text-emerald-400' : diff === 'medium' ? 'font-bold text-amber-400' : 'font-bold text-pink-400';
                }

                const optMovesEl = document.getElementById('intel-optimal-moves');
                if (optMovesEl) {
                    const lvl = this.activeLevelData || ALL_100_LEVELS[this.currentLevelIndex];
                    if (lvl && lvl.solverResult && lvl.solverResult.moves) {
                        optMovesEl.innerText = `~${lvl.solverResult.moves} Moves`;
                    } else {
                        optMovesEl.innerText = `Solvable`;
                    }
                }

                const gridScaleEl = document.getElementById('intel-grid-scale');
                if (gridScaleEl) {
                    const size = (this.grid && this.grid.length) || GRID_SIZE;
                    gridScaleEl.innerText = `${size} × ${size}`;
                }

                const pbEl = document.getElementById('intel-personal-best');
                if (pbEl) {
                    const levelKey = this.currentMode === 'campaign'
                        ? `campaign_${this.currentLevelIndex + 1}`
                        : (this.currentMode === MODE_DAILY ? `daily_${this.dailyDate}` : `random_${this.randomSeed}`);
                    const stats = getLevelStats(levelKey);
                    if (stats && stats.stars > 0) {
                        const starStr = '★'.repeat(stats.stars) + '☆'.repeat(3 - stats.stars);
                        const timeSec = (stats.bestTime / 1000).toFixed(1);
                        pbEl.innerText = `${starStr} (${stats.bestMoves}m / ${timeSec}s)`;
                    } else {
                        pbEl.innerText = '☆☆☆ (None)';
                    }
                }

                // Update Hazard Scanner Threat Roster
                const hazardCountEl = document.getElementById('intel-hazard-count');
                const hazardListEl = document.getElementById('intel-hazard-list');
                if (hazardListEl) {
                    const activeEnemies = (this.enemies || []).filter(e => !e.isVaporized);
                    if (hazardCountEl) hazardCountEl.innerText = `${activeEnemies.length} Active`;

                    if (activeEnemies.length === 0) {
                        hazardListEl.innerHTML = '<div class="text-xs text-emerald-400 font-bold p-2 bg-emerald-950/40 border border-emerald-500/30 rounded-xl flex items-center gap-2"><i class="fa-solid fa-shield-check"></i> Grid Cleared of Active Threats</div>';
                    } else {
                        const enemyInfoMap = {
                            snake: { name: 'Serpent Drone', icon: 'fa-worm', color: 'text-emerald-400', desc: 'Pushable Bio-Egg', dirBadge: 'DOCILE', shootable: true },
                            medusa: { name: 'Medusa Sentinel (+)', icon: 'fa-plus', color: 'text-pink-400', desc: '4-Way Cardinal Laser (N, S, E, W)', dirBadge: '+ CARDINAL', shootable: false },
                            medusa_diag: { name: 'Diag Sentinel (✕)', icon: 'fa-xmark', color: 'text-purple-400', desc: '45° Diagonal Ray (NW, NE, SW, SE)', dirBadge: '✕ DIAGONAL', shootable: false },
                            medusa_omni: { name: 'Omni Star Sentinel (★)', icon: 'fa-asterisk', color: 'text-amber-400', desc: '8-Way 360° Omnidirectional Ray', dirBadge: '★ 8-WAY OMNI', shootable: false },
                            turret: { name: 'Laser Turret', icon: 'fa-bullseye', color: 'text-pink-500', desc: 'Conduit Sentry (1-8D Barrels)', dirBadge: 'DIRECTED', shootable: false },
                            gol: { name: 'Dragon (Gol)', icon: 'fa-dragon', color: 'text-red-400', desc: 'Awakened Fireball Incinerator', dirBadge: 'CARDINAL', shootable: true },
                            don_medusa: { name: 'Patrol Sentinel (+)', icon: 'fa-arrows-left-right', color: 'text-cyan-400', desc: 'Mobile 4-Way Laser Patrol', dirBadge: '+ PATROL', shootable: false },
                            leeper: { name: 'Leeper EMP', icon: 'fa-bolt', color: 'text-yellow-400', desc: 'EMP Discharger (Sleeps on Contact)', dirBadge: 'CHASER', shootable: true },
                            skull: { name: 'Mech Skull', icon: 'fa-skull', color: 'text-amber-300', desc: 'Dormant Relic (Awakens to Rocket Hunter)', dirBadge: 'CHASER', shootable: true },
                            alma: { name: 'Alma Buzzsaw', icon: 'fa-circle-notch', color: 'text-blue-400', desc: 'Rolling Sawblade Hunter', dirBadge: 'CHASER', shootable: true },
                            rocky: { name: 'Rocky Golem', icon: 'fa-hand-back-fist', color: 'text-slate-400', desc: 'Hydraulic Stomper / Push Bully', dirBadge: 'STOMPER', shootable: true },
                            moby: { name: 'Moby Vortex', icon: 'fa-water', color: 'text-sky-400', desc: 'Hydrodynamic Suction Vacuum', dirBadge: 'SIPHON', shootable: true },
                            hopper: { name: 'Hopper Beetle', icon: 'fa-bug', color: 'text-lime-400', desc: 'Spring-Tension Obstacle Leaper', dirBadge: 'LEAPER', shootable: true },
                            striker: { name: 'Striker Drone', icon: 'fa-location-crosshairs', color: 'text-rose-400', desc: 'Precision Strike Hover Drone', dirBadge: 'DIRECTED', shootable: true },
                            wisp: { name: 'Wisp Specter', icon: 'fa-ghost', color: 'text-violet-400', desc: 'Phasing Ethereal Specter', dirBadge: 'PHASING', shootable: true },
                            orbiter: { name: 'Orbiter Node', icon: 'fa-circle-nodes', color: 'text-cyan-400', desc: 'Quantum Sentry with Satellites', dirBadge: 'ORBITAL', shootable: true }
                        };

                        // Group enemies by type
                        const counts = {};
                        activeEnemies.forEach(e => { counts[e.type] = (counts[e.type] || 0) + 1; });

                        hazardListEl.innerHTML = Object.entries(counts).map(([type, count]) => {
                            const info = enemyInfoMap[type] || { name: type, icon: 'fa-triangle-exclamation', color: 'text-pink-400', desc: 'Threat', dirBadge: 'UNKNOWN', shootable: false };
                            const statusBadge = info.shootable
                                ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 flex items-center gap-1"><i class="fa-solid fa-egg text-[8px]"></i> SHOOTABLE</span>`
                                : `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-300 border border-purple-500/40 flex items-center gap-1"><i class="fa-solid fa-shield text-[8px]"></i> SHIELDED</span>`;

                            let dirBadgeStyle = 'bg-slate-800 text-slate-300 border-slate-700';
                            if (info.dirBadge.includes('DIAGONAL')) dirBadgeStyle = 'bg-purple-900/90 text-purple-200 border-purple-400/60 shadow-sm shadow-purple-500/30';
                            else if (info.dirBadge.includes('OMNI')) dirBadgeStyle = 'bg-amber-900/90 text-amber-200 border-amber-400/60 shadow-sm shadow-amber-500/30';
                            else if (info.dirBadge.includes('CARDINAL') || info.dirBadge.includes('PATROL')) dirBadgeStyle = 'bg-rose-900/90 text-rose-200 border-rose-400/60 shadow-sm shadow-rose-500/30';

                            const dirBadge = info.dirBadge
                                ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${dirBadgeStyle} font-mono tracking-wider">${info.dirBadge}</span>`
                                : '';

                            return `
                                <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs gap-2">
                                    <div class="flex items-center gap-2 min-w-0">
                                        <div class="w-6 h-6 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center shrink-0">
                                            <i class="fa-solid ${info.icon} ${info.color} text-xs"></i>
                                        </div>
                                        <div class="min-w-0">
                                            <div class="font-bold text-slate-200 truncate flex items-center gap-1.5">
                                                <span>${info.name}</span>
                                                ${count > 1 ? `<span class="text-[10px] text-cyan-400 font-mono">×${count}</span>` : ''}
                                            </div>
                                            <div class="text-[10px] text-slate-500 truncate">${info.desc}</div>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        ${dirBadge}
                                        ${statusBadge}
                                    </div>
                                </div>
                            `;
                        }).join('');
                    }
                }
            }

            moveLolo(dx, dy) {
                if (this.isDead || this.isStageCompleted) return false;
                if (dx === 0 && dy === 0) return false;

                const size = this.grid ? this.grid.length : GRID_SIZE;

                if (dx < 0) this.lolo.dir = 'left';
                if (dx > 0) this.lolo.dir = 'right';
                if (dy < 0) this.lolo.dir = 'up';
                if (dy > 0) this.lolo.dir = 'down';

                let targetX = this.lolo.x + dx;
                let targetY = this.lolo.y + dy;

                if (targetX < 0 || targetX >= size || targetY < 0 || targetY >= size) return false;

                const tile = this.grid[targetY][targetX];
                const block = this.getBlockAt(targetX, targetY);
                const enemy = this.getEnemyAt(targetX, targetY);

                // Check static obstructions & active laser gates
                if (
                    tile === TILE_WALL ||
                    tile === TILE_TREE ||
                    tile === TILE_CRACKED_WALL ||
                    tile === TILE_WATER ||
                    tile === TILE_LAVA ||
                    tile === TILE_CHEST_CLOSED ||
                    tile === TILE_DOOR_CLOSED
                ) return false;

                // Armed Laser Gates block passage
                if (tile === TILE_LASER_GATE_CYAN && !this.pressurePlates.cyan) {
                    audio.playDryFire();
                    if (this.particles) {
                        const cs = this.canvas.width / size;
                        this.particles.burst((targetX + 0.5) * cs, (targetY + 0.5) * cs, '#00f0ff', 12);
                        this.particles.floatingText((targetX + 0.5) * cs, targetY * cs, 'GATE ARMED', '#00f0ff');
                    }
                    return false;
                }
                if (tile === TILE_LASER_GATE_MAGENTA && !this.pressurePlates.magenta) {
                    audio.playDryFire();
                    if (this.particles) {
                        const cs = this.canvas.width / size;
                        this.particles.burst((targetX + 0.5) * cs, (targetY + 0.5) * cs, '#ff007f', 12);
                        this.particles.floatingText((targetX + 0.5) * cs, targetY * cs, 'GATE ARMED', '#ff007f');
                    }
                    return false;
                }

                // De-phased Blink Floors block entry
                if (tile === TILE_BLINK_FLOOR && !this.blinkPhase) {
                    audio.playDryFire();
                    return false;
                }

                // Check One-Way Arrow Gates
                if (tile === TILE_ONE_WAY_UP && dy > 0) return false;
                if (tile === TILE_ONE_WAY_DOWN && dy < 0) return false;
                if (tile === TILE_ONE_WAY_LEFT && dx > 0) return false;
                if (tile === TILE_ONE_WAY_RIGHT && dx < 0) return false;

                // Check Quantum Portals for Lolo
                if (tile === TILE_PORTAL_A || tile === TILE_PORTAL_B) {
                    const targetPortalTile = tile === TILE_PORTAL_A ? TILE_PORTAL_B : TILE_PORTAL_A;
                    let pDest = null;
                    for (let r = 0; r < size; r++) {
                        for (let c = 0; c < size; c++) {
                            if (this.grid[r][c] === targetPortalTile) {
                                pDest = { x: c, y: r };
                                break;
                            }
                        }
                        if (pDest) break;
                    }
                    if (pDest && !this.getBlockAt(pDest.x, pDest.y) && !this.getEnemyAt(pDest.x, pDest.y)) {
                        this.saveSnapshot();
                        const cellSize = this.canvas.width / size;
                        this.particles.ring((targetX + 0.5) * cellSize, (targetY + 0.5) * cellSize, '#00f0ff', 35);
                        this.particles.ring((pDest.x + 0.5) * cellSize, (pDest.y + 0.5) * cellSize, '#ff007f', 35);
                        this.particles.floatingText((pDest.x + 0.5) * cellSize, pDest.y * cellSize, 'QUANTUM WARP', '#00f0ff');
                        audio.playPortalWarp();
                        this.lolo.x = pDest.x;
                        this.lolo.y = pDest.y;
                        this.lolo.renderX = pDest.x;
                        this.lolo.renderY = pDest.y;
                        this.movesCount++;
                        this.postMoveCheck();
                        return true;
                    } else {
                        return false;
                    }
                }

                // Push Block (Supports all 9 Cyberpunk Block Archetypes)
                if (block) {
                    // Immovable / Unpushable check:
                    if (block.type === BLOCK_HEAVY || (block.type === BLOCK_STICKY && block.bonded) || block.type === BLOCK_HOLO) {
                        audio.playHit();
                        return false;
                    }

                    let pushX = targetX + dx;
                    let pushY = targetY + dy;
                    if (pushX < 0 || pushX >= size || pushY < 0 || pushY >= size) return false;

                    let pushTile = this.grid[pushY][pushX];
                    let pushBlock = this.getBlockAt(pushX, pushY);
                    let pushEnemy = this.getEnemyAt(pushX, pushY);

                    // Check portal for pushed block
                    if ((pushTile === TILE_PORTAL_A || pushTile === TILE_PORTAL_B) && !pushBlock && !pushEnemy) {
                        const targetPortalTile = pushTile === TILE_PORTAL_A ? TILE_PORTAL_B : TILE_PORTAL_A;
                        let pDest = null;
                        for (let r = 0; r < size; r++) {
                            for (let c = 0; c < size; c++) {
                                if (this.grid[r][c] === targetPortalTile) { pDest = { x: c, y: r }; break; }
                            }
                            if (pDest) break;
                        }
                        if (pDest && !this.getBlockAt(pDest.x, pDest.y) && !this.getEnemyAt(pDest.x, pDest.y)) {
                            pushX = pDest.x;
                            pushY = pDest.y;
                            block.renderX = pushX;
                            block.renderY = pushY;
                            audio.playPortalWarp();
                        } else {
                            return false;
                        }
                    }

                    // Check one-way gate for block push
                    if (pushTile === TILE_ONE_WAY_UP && dy > 0) return false;
                    if (pushTile === TILE_ONE_WAY_DOWN && dy < 0) return false;
                    if (pushTile === TILE_ONE_WAY_LEFT && dx > 0) return false;
                    if (pushTile === TILE_ONE_WAY_RIGHT && dx < 0) return false;

                    const isOpenLaserGate = (pushTile === TILE_LASER_GATE_CYAN && this.pressurePlates.cyan) || (pushTile === TILE_LASER_GATE_MAGENTA && this.pressurePlates.magenta);
                    const isSolidBlink = (pushTile === TILE_BLINK_FLOOR && this.blinkPhase);
                    const isFreeFloor = (pushTile === TILE_FLOOR || pushTile === TILE_GRASS || pushTile === TILE_DIRT || pushTile === TILE_WOOD_FLOOR || pushTile === TILE_GRAVEL || pushTile === TILE_SAND || pushTile === TILE_ICE || pushTile === TILE_SLIME || pushTile === TILE_HIGH_GRASS || pushTile === TILE_PORTAL_A || pushTile === TILE_PORTAL_B || pushTile === TILE_PRESSURE_PLATE_CYAN || pushTile === TILE_PRESSURE_PLATE_MAGENTA || pushTile === TILE_SHATTER_GLASS || pushTile === TILE_TURRET_SOCKET || isSolidBlink || isOpenLaserGate);

                    if (isFreeFloor && !pushBlock && !pushEnemy) {
                        let shattered = false;
                        let slideDistance = 0;
                        this.pushStrainTimer = 18;

                        // Mag-Lev Ice continuous gliding for pushed block
                        if (pushTile === TILE_ICE) {
                            audio.playIceSlide();
                            while (true) {
                                const nextX = pushX + dx;
                                const nextY = pushY + dy;
                                if (nextX < 1 || nextX >= size - 1 || nextY < 1 || nextY >= size - 1) {
                                    if (block.type === BLOCK_FRAGILE) shattered = true;
                                    break;
                                }
                                const nextTile = this.grid[nextY][nextX];
                                const nextBlock = this.blocks.some(b => b !== block && b.x === nextX && b.y === nextY);
                                const nextEnemy = this.getEnemyAt(nextX, nextY);
                                if (nextTile === TILE_WALL || nextTile === TILE_TREE || nextTile === TILE_WATER || nextTile === TILE_CRACKED_WALL || nextBlock || nextEnemy) {
                                    if (block.type === BLOCK_FRAGILE) shattered = true;
                                    break;
                                }
                                pushX = nextX;
                                pushY = nextY;
                                slideDistance++;
                                if (nextTile !== TILE_ICE) break;
                            }
                        }

                        if (slideDistance >= 4 && typeof achievements !== 'undefined' && achievements) {
                            achievements.unlock('maglev_slide');
                        }

                        this.saveSnapshot();

                        if (shattered && block.type === BLOCK_FRAGILE) {
                            const cellSize = this.canvas.width / size;
                            this.blocks = this.blocks.filter(b => b !== block);
                            this.lolo.x = targetX;
                            this.lolo.y = targetY;
                            this.movesCount++;
                            audio.playCrystalShatter();
                            this.hitStop.trigger(3, '#38bdf8');
                            this.camera.addTrauma(0.28);
                            this.particles.impactDiamondSparks((pushX + 0.5) * cellSize, (pushY + 0.5) * cellSize, '#38bdf8', 24, 4.5);
                            this.particles.floatingText((pushX + 0.5) * cellSize, pushY * cellSize, 'CRYSTAL SHATTERED', '#38bdf8');
                            this.postMoveCheck();
                            return true;
                        }

                        block.x = pushX;
                        block.y = pushY;
                        if (this.fluid) {
                            const pTile = this.grid[pushY] && this.grid[pushY][pushX];
                            if (pTile === TILE_WATER || pTile === TILE_LAVA) {
                                this.fluid.disturb(pushX, pushY, 2.2);
                            }
                        }

                        // Apply spring squash & camera feedback to block & Lolo
                        if (block.squashRig) block.squashRig.impulse(this.lolo.dir, 0.35);
                        this.loloSquash.impulse(this.lolo.dir, 0.38);
                        this.camera.addTrauma(0.14);
                        this.hitStop.trigger(2);

                        // Nanite sticky block locks into floor after 1 push
                        if (block.type === BLOCK_STICKY) {
                            block.bonded = true;
                            const cellSize = this.canvas.width / size;
                            audio.playNaniteBond();
                            this.particles.burst((pushX + 0.5) * cellSize, (pushY + 0.5) * cellSize, '#f59e0b', 18);
                            this.particles.floatingText((pushX + 0.5) * cellSize, pushY * cellSize, 'NANITE BONDED', '#f59e0b');
                        } else if (block.type === BLOCK_MAGNETIC) {
                            const cellSize = this.canvas.width / size;
                            audio.playPush();
                            this.particles.shockwave((pushX + 0.5) * cellSize, (pushY + 0.5) * cellSize, '#a855f7', 28);
                        } else {
                            audio.playPush();
                        }

                        this.lolo.x = targetX;
                        this.lolo.y = targetY;
                        this.movesCount++;
                        this.postMoveCheck();
                        return true;
                    }
                    return false;
                }

                // Push Egg Sphere
                if (enemy && enemy.isEgg) {
                    let pushX = targetX + dx;
                    let pushY = targetY + dy;
                    if (pushX >= 0 && pushX < size && pushY >= 0 && pushY < size) {
                        let pushTile = this.grid[pushY][pushX];
                        let pushBlock = this.getBlockAt(pushX, pushY);
                        let pushEnemy = this.getEnemyAt(pushX, pushY);

                        const isEggOpenGate = (pushTile === TILE_LASER_GATE_CYAN && this.pressurePlates.cyan) || (pushTile === TILE_LASER_GATE_MAGENTA && this.pressurePlates.magenta);
                        const isEggSolidBlink = (pushTile === TILE_BLINK_FLOOR && this.blinkPhase);
                        const isEggFreeTile = (pushTile === TILE_FLOOR || pushTile === TILE_GRASS || pushTile === TILE_DIRT || pushTile === TILE_WOOD_FLOOR || pushTile === TILE_GRAVEL || pushTile === TILE_SAND || pushTile === TILE_ICE || pushTile === TILE_SLIME || pushTile === TILE_HIGH_GRASS || pushTile === TILE_PRESSURE_PLATE_CYAN || pushTile === TILE_PRESSURE_PLATE_MAGENTA || pushTile === TILE_SHATTER_GLASS || pushTile === TILE_TURRET_SOCKET || isEggSolidBlink || isEggOpenGate);
                        if (isEggFreeTile && !pushBlock && !pushEnemy) {
                            this.pushStrainTimer = 18;
                            if (pushTile === TILE_ICE) {
                                audio.playIceSlide();
                                while (true) {
                                    const nextX = pushX + dx;
                                    const nextY = pushY + dy;
                                    if (nextX < 1 || nextX >= size - 1 || nextY < 1 || nextY >= size - 1) break;
                                    const nextTile = this.grid[nextY][nextX];
                                    const nextBlock = this.getBlockAt(nextX, nextY);
                                    const nextEnemy = this.enemies.some(e => e !== enemy && !e.isVaporized && e.x === nextX && e.y === nextY);
                                    if (nextTile === TILE_WALL || nextTile === TILE_TREE || nextTile === TILE_WATER || nextTile === TILE_CRACKED_WALL || nextBlock || nextEnemy) break;
                                    pushX = nextX;
                                    pushY = nextY;
                                    if (nextTile !== TILE_ICE) break;
                                }
                            }

                            this.saveSnapshot();
                            enemy.x = pushX;
                            enemy.y = pushY;
                            if (pushTile === TILE_TURRET_SOCKET) {
                                this.turretSockets[`${pushX},${pushY}`] = { dir: this.lolo.dir, active: true, timer: 0 };
                                audio.playUiClick('high');
                                if (this.particles) {
                                    const cs = this.canvas.width / size;
                                    this.particles.ring((pushX + 0.5) * cs, (pushY + 0.5) * cs, '#f59e0b', 32);
                                    this.particles.floatingText((pushX + 0.5) * cs, pushY * cs, 'TURRET LOCKED', '#f59e0b');
                                }
                            }
                            this.lolo.x = targetX;
                            this.lolo.y = targetY;
                            this.movesCount++;
                            this.loloSquash.impulse(this.lolo.dir, 0.32);
                            this.camera.addTrauma(0.08);
                            this.hitStop.trigger(1);
                            audio.playStep();
                            this.postMoveCheck();
                            return true;
                        } else if ((pushTile === TILE_WATER || pushTile === TILE_LAVA) && !pushBlock && !pushEnemy) {
                            // Push egg into plasma water or magma -> Bridge!
                            this.saveSnapshot();
                            if (this.fluid) this.fluid.disturb(pushX, pushY, 2.8);
                            this.grid[pushY][pushX] = pushTile === TILE_LAVA ? TILE_SAND : TILE_GRASS;
                            this.enemies.splice(this.enemies.indexOf(enemy), 1);
                            this.lolo.x = targetX;
                            this.lolo.y = targetY;
                            this.movesCount++;
                            this.loloSquash.impulse(this.lolo.dir, 0.35);
                            this.camera.addTrauma(0.16);
                            this.hitStop.trigger(2);
                            audio.playStep();
                            const bColor = pushTile === TILE_LAVA ? '#f97316' : '#00f0ff';
                            this.particles.ripple((pushX + 0.5) * (this.canvas.width / size), (pushY + 0.5) * (this.canvas.width / size), bColor);
                            this.particles.floatingText((pushX + 0.5) * (this.canvas.width / size), pushY * (this.canvas.width / size), pushTile === TILE_LAVA ? 'BASALT BRIDGE' : 'PLASMA BRIDGE', pushTile === TILE_LAVA ? '#f59e0b' : '#00ff9d');
                            if (typeof achievements !== 'undefined' && achievements) {
                                achievements.unlock('egg_ferry');
                            }
                            this.postMoveCheck();
                            return true;
                        }
                    }
                    return false;
                }

                if (enemy && !enemy.isEgg) return false;

                // Mag-Lev Ice continuous slide for Lolo
                if (tile === TILE_ICE) {
                    audio.playIceSlide();
                    while (true) {
                        const nextX = targetX + dx;
                        const nextY = targetY + dy;
                        if (nextX < 1 || nextX >= size - 1 || nextY < 1 || nextY >= size - 1) break;
                        const nextTile = this.grid[nextY][nextX];
                        const nextBlock = this.getBlockAt(nextX, nextY);
                        const nextEnemy = this.getEnemyAt(nextX, nextY);
                        if (nextTile === TILE_WALL || nextTile === TILE_TREE || nextTile === TILE_WATER || nextTile === TILE_CRACKED_WALL || nextTile === TILE_CHEST_CLOSED || nextTile === TILE_DOOR_CLOSED || nextBlock || nextEnemy) break;
                        targetX = nextX;
                        targetY = nextY;
                        if (nextTile !== TILE_ICE) break;
                    }
                }

                // Standard Step with kinematic spring deformation & camera feel
                this.saveSnapshot();
                this.lolo.x = targetX;
                this.lolo.y = targetY;
                this.movesCount++;
                this.loloSquash.impulse(this.lolo.dir, 0.22);
                this.camera.addTrauma(0.03);
                audio.playStep();

                const landTile = this.grid[targetY][targetX];
                if (landTile === TILE_HEART || landTile === TILE_HEART_AMMO) {
                    this.grid[targetY][targetX] = TILE_FLOOR;
                    audio.playHeart();
                    const cellSize = this.canvas.width / size;
                    this.camera.addTrauma(0.18);
                    this.particles.impactDiamondSparks((targetX + 0.5) * cellSize, (targetY + 0.5) * cellSize, '#ff007f', 16, 3.5);

                    if (landTile === TILE_HEART_AMMO) {
                        this.lolo.ammo += 2;
                        this.particles.floatingText((targetX + 0.5) * cellSize, targetY * cellSize, '+2 AMMO', '#ff007f');
                    } else {
                        this.particles.floatingText((targetX + 0.5) * cellSize, targetY * cellSize, 'CORE SECURED', '#ffb700');
                    }

                    if (this.countRemainingHearts() === 0) {
                        this.openChest();
                    }
                }

                if (landTile === TILE_CHEST_OPENED) {
                    this.grid[targetY][targetX] = TILE_FLOOR;
                    this.collectPearl();
                }

                if (landTile === TILE_DOOR_OPEN) {
                    if (!this.isSimulatingInEditor) {
                        this.nextLevel();
                    }
                    return true;
                }

                // Shatter-Glass Physics on Step
                if (landTile === TILE_SHATTER_GLASS) {
                    const sKey = `${targetX},${targetY}`;
                    if (!this.shatteredTiles[sKey]) {
                        this.shatteredTiles[sKey] = 1; // Step 1: Cracks
                        audio.playGlassCrack();
                        if (this.particles) {
                            const cs = this.canvas.width / size;
                            this.particles.burst((targetX + 0.5) * cs, (targetY + 0.5) * cs, '#2dd4bf', 15);
                            this.particles.floatingText((targetX + 0.5) * cs, targetY * cs, 'GLASS CRACKED', '#2dd4bf');
                        }
                    } else if (this.shatteredTiles[sKey] === 1) {
                        this.shatteredTiles[sKey] = 2; // Step 2: Shatters into abyss
                        this.grid[targetY][targetX] = TILE_WATER;
                        audio.playGlassShatter();
                        if (this.particles) {
                            const cs = this.canvas.width / size;
                            this.particles.burst((targetX + 0.5) * cs, (targetY + 0.5) * cs, '#5eead4', 30);
                            this.particles.floatingText((targetX + 0.5) * cs, targetY * cs, 'SHATTERED!', '#2dd4bf');
                        }
                        this.killLolo('SHATTERED GLASS PIT');
                        return true;
                    }
                }

                // Dispatch Mirror Movement to Doppelgängers
                this.dispatchDoppelganger(dx, dy);

                this.postMoveCheck();
                return true;
            }

            openChest() {
                const size = this.grid ? this.grid.length : GRID_SIZE;
                const cellSize = this.canvas.width / size;
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (this.grid[r][c] === TILE_CHEST_CLOSED) {
                            this.grid[r][c] = TILE_CHEST_OPENED;
                            this.hitStop.trigger(4, '#ffd700');
                            this.camera.addTrauma(0.35, 4.0);
                            this.particles.lightRays((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#ffd700', 8);
                            this.particles.burst((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#ffb700', 30);
                            this.particles.floatingText((c + 0.5) * cellSize, r * cellSize, 'VAULT UNLOCKED', '#ffb700');
                        }
                    }
                }
                audio.playChest();
            }

            collectPearl() {
                if (this.isStageCompleted) return;
                const size = this.grid ? this.grid.length : GRID_SIZE;
                const cellSize = this.canvas.width / size;

                // Blast away the pearl visually
                this.hitStop.trigger(5, '#00f0ff');
                this.camera.addTrauma(0.45, 5.0);
                this.particles.celebrationConfetti(this.canvas.width / 2, this.canvas.height / 2);
                this.particles.burst((this.lolo.x + 0.5) * cellSize, (this.lolo.y + 0.5) * cellSize, '#00f0ff', 40);
                this.particles.floatingText((this.lolo.x + 0.5) * cellSize, this.lolo.y * cellSize, 'PEARL SECURED', '#00f0ff');

                // Vaporize all enemies (Clears the Stage hazards)
                this.enemies.forEach(e => {
                    e.isVaporized = true;
                    e.respawnTimer = 999999;
                    this.particles.liquidMetalBurst((e.renderX + 0.5) * cellSize, (e.renderY + 0.5) * cellSize, 35);
                    this.particles.burst((e.renderX + 0.5) * cellSize, (e.renderY + 0.5) * cellSize, '#ff0055', 24);
                    this.camera.addTrauma(0.5, 4.0);
                    this.hitStop.trigger(6, '#ff0055');
                });

                // Open the exit door
                let hasOpenDoor = false;
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (this.grid[r][c] === TILE_DOOR_CLOSED) {
                            this.grid[r][c] = TILE_DOOR_OPEN;
                            hasOpenDoor = true;
                            this.particles.burst((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#ffffff', 25);
                            this.particles.floatingText((c + 0.5) * cellSize, r * cellSize, 'EXIT PORTAL ACTIVE', '#ffffff');
                        } else if (this.grid[r][c] === TILE_DOOR_OPEN) {
                            hasOpenDoor = true;
                        }
                    }
                }

                audio.playClear();
                if (!hasOpenDoor && !this.isSimulatingInEditor) {
                    this.nextLevel();
                }
            }

            detonateBomb(bomb) {
                const bx = bomb.x;
                const by = bomb.y;
                const boardSize = (this.grid && this.grid.length) || GRID_SIZE;
                const cellSize = this.canvas.width / boardSize;
                const px = (bx + 0.5) * cellSize;
                const py = (by + 0.5) * cellSize;

                audio.playBombExplode();
                this.hitStop.trigger(5, '#ff5500');
                this.camera.addTrauma(0.85, 8.0);
                this.particles.plasmaBlast(px, py, '#f97316', 36);
                this.particles.scorchMark(px, py, cellSize * 1.5);
                this.particles.floatingText(px, py - 10, 'NITRO DETONATION', '#ff5500');

                if (typeof achievements !== 'undefined' && achievements) {
                    achievements.unlock('bomb_maestro');
                }

                // Remove the bomb block
                this.blocks = this.blocks.filter(b => b !== bomb);

                // 3x3 Blast Radius
                for (let r = by - 1; r <= by + 1; r++) {
                    for (let c = bx - 1; c <= bx + 1; c++) {
                        if (r < 0 || r >= boardSize || c < 0 || c >= boardSize) continue;

                        // Destroy cracked barriers
                        if (this.grid[r][c] === TILE_CRACKED_WALL) {
                            this.grid[r][c] = TILE_FLOOR;
                            this.particles.burst((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#00f0ff', 16);
                        }

                        // Thermal Slime Combustion Synergy: Blast combusts toxic slime into clean floor!
                        if (this.grid[r][c] === TILE_SLIME) {
                            this.grid[r][c] = TILE_FLOOR;
                            this.particles.plasmaBlast((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#f97316', 16);
                            this.particles.floatingText((c + 0.5) * cellSize, r * cellSize, 'SLIME COMBUSTED', '#f97316');
                        }

                        // Destroy fragile crystal blocks
                        const fBlock = this.blocks.find(b => b.x === c && b.y === r && b.type === BLOCK_FRAGILE);
                        if (fBlock) {
                            this.blocks = this.blocks.filter(b => b !== fBlock);
                            this.particles.burst((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#38bdf8', 16, 'spark');
                        }

                        // Vaporize non-immune enemies in blast radius
                        const enemy = this.getEnemyAt(c, r);
                        if (enemy && !enemy.isVaporized) {
                            enemy.isVaporized = true;
                            enemy.respawnTimer = 720;
                            this.particles.liquidMetalBurst((c + 0.5) * cellSize, (r + 0.5) * cellSize, 25);
                            this.particles.burst((c + 0.5) * cellSize, (r + 0.5) * cellSize, '#ff007f', 32);
                            this.particles.floatingText((c + 0.5) * cellSize, r * cellSize, 'VAPORIZED', '#ff007f');
                            this.hitStop.trigger(5, '#ff007f');
                            this.camera.addTrauma(0.4, 3.5);
                        }

                        // Kill Lolo if within blast radius
                        if (this.lolo.x === c && this.lolo.y === r && !this.isDead) {
                            this.killLolo({ type: 'bomb', renderX: bx, renderY: by });
                        }
                    }
                }
            }

            getEnemyTarget(enemy) {
                let target = { x: this.lolo.x, y: this.lolo.y, isDecoy: false };
                const decoys = this.blocks.filter(b => b.type === BLOCK_DECOY);
                if (decoys.length > 0) {
                    let loloDist = Math.abs(this.lolo.x - enemy.x) + Math.abs(this.lolo.y - enemy.y);
                    for (const decoy of decoys) {
                        let decoyDist = Math.abs(decoy.x - enemy.x) + Math.abs(decoy.y - enemy.y);
                        if (decoyDist <= loloDist) {
                            target = { x: decoy.x, y: decoy.y, isDecoy: true };
                            loloDist = decoyDist;
                        }
                    }
                }
                return target;
            }

            shoot() {
                if (this.isDead || this.isStageCompleted) return;
                if (this.lolo.ammo <= 0) {
                    if (typeof audio !== 'undefined' && audio.playDryFire) {
                        audio.playDryFire();
                    }
                    const boardSize = (this.grid && this.grid.length) || GRID_SIZE;
                    const cellSize = this.canvas.width / boardSize;
                    if (this.particles) {
                        this.particles.floatingText((this.lolo.renderX + 0.5) * cellSize, this.lolo.renderY * cellSize, 'EMPTY CHAMBER', '#ef4444');
                    }
                    const ammoPill = document.getElementById('hud-ammo-pill');
                    if (ammoPill) {
                        ammoPill.classList.add('ring-2', 'ring-red-500', 'animate-pulse');
                        setTimeout(() => ammoPill.classList.remove('ring-2', 'ring-red-500', 'animate-pulse'), 500);
                    }
                    return;
                }
                this.lolo.ammo--;
                this.shotsFiredInStage = (this.shotsFiredInStage || 0) + 1;
                audio.playShoot();
                this.updateHUD();

                let dx = 0, dy = 0;
                if (this.lolo.dir === 'left') dx = -1;
                if (this.lolo.dir === 'right') dx = 1;
                if (this.lolo.dir === 'up') dy = -1;
                if (this.lolo.dir === 'down') dy = 1;

                const boardSize = (this.grid && this.grid.length) || GRID_SIZE;
                const cellSize = this.canvas.width / boardSize;

                // Muzzle flash particle burst & recoil impulse
                this.loloSquash.impulse(this.lolo.dir, 0.30);
                this.camera.addTrauma(0.14);
                this.particles.muzzleFlash((this.lolo.renderX + 0.5 + dx * 0.4) * cellSize, (this.lolo.renderY + 0.5 + dy * 0.4) * cellSize, this.lolo.dir);

                this.projectiles.push({
                    currX: this.lolo.x,
                    currY: this.lolo.y,
                    dx: dx,
                    dy: dy,
                    speed: 0.45
                });
            }

            getBlockAt(x, y) {
                return this.blocks.find(b => b.x === x && b.y === y);
            }

            getEnemyAt(x, y) {
                return this.enemies.find(e => !e.isVaporized && e.x === x && e.y === y);
            }

            killLolo(killer = null) {
                if (this.isDead || this.isSimulatingInEditor || this.isEditorMode) return;
                this.isDead = true;
                this.killer = killer;

                audio.playDeath();
                this.hitStop.trigger(6, '#ff0055');
                this.camera.addTrauma(0.95, 8.0);
                const size = (this.grid && this.grid.length) || GRID_SIZE;
                const cellSize = this.canvas.width / size;

                // Initial Blood/Energy Burst
                this.particles.impactDiamondSparks((this.lolo.x + 0.5) * cellSize, (this.lolo.y + 0.5) * cellSize, '#ff0055', 30, 5.5);

                // Wait 1.2 seconds for dramatic effect before respawning
                setTimeout(() => {
                    if (this.currentMode === 'daily') {
                        this.loadDailyLevel(this.dailyDate);
                    } else if (this.currentMode === 'random' && this.activeLevelData) {
                        this.initLevelFromData(this.activeLevelData);
                    } else {
                        this.loadLevel(this.currentLevelIndex);
                    }
                }, 1200);
            }

            nextLevel() {
                if (this.isStageCompleted) return;
                this.isStageCompleted = true;

                if (this.currentMode === MODE_CAMPAIGN) {
                    if (this.currentLevelIndex + 2 > this.unlockedLevel) {
                        this.unlockedLevel = Math.min(100, this.currentLevelIndex + 2);
                        this.saveProgress();
                    }
                }

                if (typeof window.showVictoryModal === 'function') {
                    window.showVictoryModal(this);
                } else if (this.currentMode === 'campaign') {
                    if (this.currentLevelIndex < 99) {
                        this.loadLevel(this.currentLevelIndex + 1);
                    } else {
                        alert('CONGRATULATIONS! You completed all 100 Cyber Stages of Lolo!');
                        this.loadLevel(0);
                    }
                }
            }

            updateAndRender() {
                if (!this.grid || !Array.isArray(this.grid) || this.grid.length === 0) return;

                this.animTick++;
                const boardSize = this.grid.length || GRID_SIZE;
                const cellSize = this.canvas.width / boardSize;

                // Update Live Speedrun HUD Timer
                if (this.animTick % 3 === 0) {
                    const timerEl = document.getElementById('hud-timer');
                    if (timerEl) {
                        const elapsed = Math.max(0, Date.now() - (this.stageStartTime || Date.now()));
                        const mins = Math.floor(elapsed / 60000);
                        const secs = Math.floor((elapsed % 60000) / 1000);
                        const msTenth = Math.floor((elapsed % 1000) / 100);
                        timerEl.innerText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${msTenth}`;
                    }
                }

                // Update Blink floors rhythm & Turret sockets
                this.updateBlinkFloors();
                this.updateTurretSockets(cellSize);

                // Blink Floor hazard: if Lolo stands on de-phased blink floor, fall into abyss
                if (this.grid[this.lolo.y] && this.grid[this.lolo.y][this.lolo.x] === TILE_BLINK_FLOOR && !this.blinkPhase && !this.isDead) {
                    this.killLolo('PHASE DISSOLUTION');
                }

                // Electrified Water hazard: if Lolo is in electrified water, shock
                const loloPosKey = `${this.lolo.x},${this.lolo.y}`;
                if (this.electrifiedWater && this.electrifiedWater.has(loloPosKey) && !this.isDead) {
                    this.killLolo('HIGH VOLTAGE SHOCK');
                }

                // Update Camera Trauma & Squash Physics
                this.camera.update();
                this.loloSquash.update(0.016);
                if (this.fluid) this.fluid.update();
                if (this.ghost) this.ghost.update(0.016, this.animTick);
                this.blocks.forEach(b => {
                    if (b.squashRig) b.squashRig.update(0.016);
                });

                // Hit-Stop Micro-Freeze Engine (Pauses simulation for tangible impact weight)
                if (this.hitStop.shouldFreeze()) {
                    this.renderCurrentFrame(cellSize, boardSize);
                    this.hitStop.drawFlash(this.ctx, this.canvas.width, this.canvas.height);
                    return;
                }

                // Smooth Interpolation
                const loloPrevX = this.lolo.renderX;
                const loloPrevY = this.lolo.renderY;
                this.lolo.renderX += (this.lolo.x - this.lolo.renderX) * 0.35;
                this.lolo.renderY += (this.lolo.y - this.lolo.renderY) * 0.35;
                if (this.fluid && Math.random() < 0.25) {
                    const lTile = this.grid[this.lolo.y] && this.grid[this.lolo.y][this.lolo.x];
                    if (lTile === TILE_WATER || lTile === TILE_LAVA) {
                        this.fluid.disturb(this.lolo.x, this.lolo.y, 0.7);
                    }
                }

                // Dust particles on movement
                const loloDistMoved = Math.hypot(this.lolo.renderX - loloPrevX, this.lolo.renderY - loloPrevY);
                if (loloDistMoved > 0.05 && Math.random() < 0.4) {
                    this.particles.spawn(
                        (this.lolo.renderX + 0.5) * cellSize + (Math.random() - 0.5) * 12,
                        (this.lolo.renderY + 0.8) * cellSize,
                        'rgba(0, 240, 255, 0.4)',
                        2, 0, -0.5, 15
                    );
                }

                this.blocks.forEach(b => {
                    b.renderX += (b.x - b.renderX) * 0.35;
                    b.renderY += (b.y - b.renderY) * 0.35;
                });

                this.enemies.forEach(e => {
                    e.renderX += (e.x - e.renderX) * 0.35;
                    e.renderY += (e.y - e.renderY) * 0.35;

                    if (e.isEgg) {
                        e.eggTimer--;
                        if (e.eggTimer <= 0) e.isEgg = false;
                    }

                    if (e.isVaporized) {
                        e.respawnTimer--;
                        if (e.respawnTimer <= 0) {
                            e.isVaporized = false;
                            e.x = e.originX;
                            e.y = e.originY;
                            e.renderX = e.originX;
                            e.renderY = e.originY;
                        }
                    }
                });

                // Update Projectiles
                for (let i = this.projectiles.length - 1; i >= 0; i--) {
                    const p = this.projectiles[i];
                    p.currX += p.dx * p.speed;
                    p.currY += p.dy * p.speed;

                    // Sparkle trail for shots
                    this.particles.spawn((p.currX + 0.5) * cellSize, (p.currY + 0.5) * cellSize, '#ff007f', 3, (Math.random() - 0.5), (Math.random() - 0.5), 10);
                    if (this.fluid && Math.random() < 0.35) {
                        const gx = Math.floor(p.currX + 0.5);
                        const gy = Math.floor(p.currY + 0.5);
                        if (this.grid[gy] && (this.grid[gy][gx] === TILE_WATER || this.grid[gy][gx] === TILE_LAVA)) {
                            this.fluid.disturb(p.currX, p.currY, 0.55);
                        }
                    }

                    const gridX = Math.floor(p.currX + 0.5);
                    const gridY = Math.floor(p.currY + 0.5);

                    if (gridX < 0 || gridX >= boardSize || gridY < 0 || gridY >= boardSize || !this.grid[gridY]) {
                        this.projectiles.splice(i, 1);
                        continue;
                    }

                    if (this.grid[gridY][gridX] === TILE_CRACKED_WALL) {
                        this.grid[gridY][gridX] = TILE_FLOOR;
                        audio.playWallCrack();
                        this.hitStop.trigger(3, '#00f0ff');
                        this.camera.addTrauma(0.35, 3.0);
                        this.particles.burst((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#00f0ff', 24);
                        this.particles.scorchMark((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, cellSize * 0.7);
                        this.particles.floatingText((gridX + 0.5) * cellSize, gridY * cellSize, 'BARRIER SHATTERED', '#00f0ff');
                        this.projectiles.splice(i, 1);
                        continue;
                    }

                    if (this.grid[gridY][gridX] === TILE_WALL) {
                        this.projectiles.splice(i, 1);
                        continue;
                    }

                    // Interactive Block projectile collision
                    const hitBlock = this.getBlockAt(gridX, gridY);
                    if (hitBlock) {
                        if (hitBlock.type === BLOCK_HOLO) {
                            // Laser/shots pass straight through holo-phasing barriers!
                        } else if (hitBlock.type === BLOCK_BOMB) {
                            this.projectiles.splice(i, 1);
                            this.detonateBomb(hitBlock);
                            continue;
                        } else if (hitBlock.type === BLOCK_FRAGILE) {
                            this.projectiles.splice(i, 1);
                            this.blocks = this.blocks.filter(b => b !== hitBlock);
                            audio.playCrystalShatter();
                            this.hitStop.trigger(2, '#38bdf8');
                            this.camera.addTrauma(0.25);
                            this.particles.impactDiamondSparks((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#38bdf8', 24, 4.5);
                            this.particles.floatingText((gridX + 0.5) * cellSize, gridY * cellSize, 'CRYSTAL SHATTERED', '#38bdf8');
                            continue;
                        } else {
                            this.projectiles.splice(i, 1);
                            audio.playHit();
                            this.hitStop.trigger(1);
                            this.camera.addTrauma(0.12);
                            this.particles.impactDiamondSparks((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#38bdf8', 14, 3.5);
                            continue;
                        }
                    }

                    const enemy = this.getEnemyAt(gridX, gridY);
                    if (enemy) {
                        const immuneTypes = new Set(['medusa', 'medusa_diag', 'medusa_omni', 'turret', 'don_medusa']);
                        if (immuneTypes.has(enemy.type)) {
                            // Heavy Deflector Shield Ricochet
                            audio.playHit();
                            this.hitStop.trigger(2, '#c084fc');
                            this.camera.addTrauma(0.22);
                            this.particles.burst((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#c084fc', 16, 'spark');
                            this.particles.floatingText((gridX + 0.5) * cellSize, gridY * cellSize, 'SHIELD DEFLECTED', '#c084fc');
                        } else {
                            if (!enemy.isEgg) {
                                enemy.isEgg = true;
                                enemy.eggTimer = 900;
                                audio.playEggify();
                                this.hitStop.trigger(3, '#ffffff');
                                this.camera.addTrauma(0.30, 3.0);
                                this.particles.impactDiamondSparks((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#00f0ff', 24, 4.5);
                                this.particles.matrixBrackets((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#00f0ff');
                                this.particles.floatingText((gridX + 0.5) * cellSize, gridY * cellSize, 'CRYO-STASIS EGG', '#00f0ff');
                            } else {
                                enemy.isVaporized = true;
                                enemy.respawnTimer = 720;
                                audio.playEggify();
                                this.hitStop.trigger(8, '#ff007f'); // Enhanced hit-stop
                                this.camera.addTrauma(0.50, 4.0);
                                this.particles.liquidMetalBurst((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, 30);
                                this.particles.impactDiamondSparks((gridX + 0.5) * cellSize, (gridY + 0.5) * cellSize, '#ff007f', 32, 5.0);
                                this.particles.floatingText((gridX + 0.5) * cellSize, gridY * cellSize, 'VAPORIZED', '#ff007f');
                            }
                        }
                        this.projectiles.splice(i, 1);
                    }
                }

                this.renderCurrentFrame(cellSize, boardSize);
            }

            renderCurrentFrame(cellSize, boardSize) {
                const ctx = this.ctx;
                // Guaranteed Identity Reset: Prevents any matrix skew, tilt, or crooked canvas accumulation
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.save();

                // Pure Translational Camera Vibration (Zero roll tilt or crooked rotation)
                if (this.camera.offsetX !== 0 || this.camera.offsetY !== 0) {
                    ctx.translate(this.camera.offsetX, this.camera.offsetY);
                }

                ctx.clearRect(-50, -50, this.canvas.width + 100, this.canvas.height + 100);

                // 1. Render Base Tiles
                for (let r = 0; r < boardSize; r++) {
                    const row = this.grid[r] || [];
                    for (let c = 0; c < boardSize; c++) {
                        this.drawFuturisticTile(ctx, row[c] ?? TILE_FLOOR, c * cellSize, r * cellSize, cellSize, r, c);
                    }
                }

                // 1b. Render Interactive Fluid Wave Caustic Ripples (Water & Magma)
                if (this.fluid) this.fluid.renderFluidEffects(ctx, cellSize, boardSize);

                // 1c. Render Holographic Solution Path Conduit (Breadcrumbs)
                if (this.ghost) this.ghost.drawPathConduit(ctx, cellSize, this.animTick);

                // 2. Render Ambient Environmental Weather & Dust Motes
                this.atmosphere.updateAndDraw(ctx, this.canvas.width, this.canvas.height, this.animTick);

                // 3. Render Enemy Aim Beams
                this.drawEnemyAimBeams(ctx, cellSize);

                // 4. Render Blocks (with spring squash scaling)
                this.blocks.forEach(b => {
                    this.drawFuturisticBlock(ctx, b, b.renderX * cellSize, b.renderY * cellSize, cellSize);
                });

                // 5. Render Enemies
                this.enemies.forEach(e => {
                    if (!e.isVaporized) {
                        if (e.isEgg) {
                            this.drawFuturisticEgg(ctx, e.renderX * cellSize, e.renderY * cellSize, cellSize, e.eggTimer);
                        } else {
                            this.drawFuturisticEnemy(ctx, e, e.renderX * cellSize, e.renderY * cellSize, cellSize);
                        }
                    }
                });

                // 6. Render Realistic Kinetic Plasma Blaster Bolts
                this.projectiles.forEach(p => {
                    const px = (p.currX + 0.5) * cellSize;
                    const py = (p.currY + 0.5) * cellSize;
                    const pAngle = Math.atan2(p.dy || 0, p.dx || 1);
                    const pLen = cellSize * 0.48;
                    const pRadius = cellSize * 0.16;

                    ctx.save();
                    ctx.translate(px, py);
                    ctx.rotate(pAngle);

                    // 1. Trailing Ionized Wake Ripples (Concentric expansion wake)
                    for (let w = 1; w <= 3; w++) {
                        const wakeX = -w * (cellSize * 0.18);
                        const wakeAlpha = 0.45 / w;
                        ctx.strokeStyle = `rgba(255, 0, 127, ${wakeAlpha})`;
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.ellipse(wakeX, 0, pRadius * (0.8 + w * 0.3), pRadius * (0.4 + w * 0.2), 0, 0, Math.PI * 2);
                        ctx.stroke();
                    }

                    // 2. High-Intensity Volumetric Plasma Bloom Aura
                    ctx.shadowColor = '#ff007f';
                    ctx.shadowBlur = 22;

                    // 3. Aerodynamic Incandescent Plasma Slug Body
                    const slugGrad = ctx.createLinearGradient(-pLen, 0, pLen * 0.4, 0);
                    slugGrad.addColorStop(0, 'rgba(255, 0, 127, 0)');
                    slugGrad.addColorStop(0.3, '#ff007f');
                    slugGrad.addColorStop(0.7, '#f472b6');
                    slugGrad.addColorStop(1, '#ffffff');
                    ctx.fillStyle = slugGrad;

                    ctx.beginPath();
                    ctx.moveTo(pLen * 0.4, 0);
                    ctx.quadraticCurveTo(0, pRadius, -pLen, 0);
                    ctx.quadraticCurveTo(0, -pRadius, pLen * 0.4, 0);
                    ctx.closePath();
                    ctx.fill();

                    // 4. Blinding Incandescent White Thermal Core
                    const coreGrad = ctx.createRadialGradient(pLen * 0.15, 0, 1, pLen * 0.15, 0, pRadius * 0.8);
                    coreGrad.addColorStop(0, '#ffffff');
                    coreGrad.addColorStop(0.5, '#fef08a');
                    coreGrad.addColorStop(0.8, '#ff007f');
                    coreGrad.addColorStop(1, 'rgba(255, 0, 127, 0)');
                    ctx.fillStyle = coreGrad;
                    ctx.beginPath();
                    ctx.ellipse(pLen * 0.15, 0, pLen * 0.28, pRadius * 0.55, 0, 0, Math.PI * 2);
                    ctx.fill();

                    // 5. Frontal Aerodynamic Bow-Shock Wave Ring
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.arc(pLen * 0.25, 0, pRadius * 0.75, -Math.PI * 0.45, Math.PI * 0.45);
                    ctx.stroke();

                    // 6. Dynamic Energy Micro-Motes
                    const moteShift = (this.animTick * 0.4) % 1;
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(-pLen * 0.4 * moteShift, (Math.sin(this.animTick * 0.5) * pRadius * 0.4), 1.5, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                });

                // 7. Render Lolo (with spring squash scaling)
                this.drawFuturisticLolo(ctx, this.lolo.renderX * cellSize, this.lolo.renderY * cellSize, cellSize);

                // 7a. Render Holographic Ghost Runner Avatar
                if (this.ghost) {
                    this.ghost.drawGhost(ctx, cellSize, this.animTick, (c, gx, gy, sz) => {
                        this.drawFuturisticLolo(c, gx, gy, sz);
                    });
                }

                // 7b. Cinematic Orbital Teleportation Beam Effect
                if (this.spawnBeamTimer && this.spawnBeamTimer > 0) {
                    this.spawnBeamTimer--;
                    const progress = this.spawnBeamTimer / 22;
                    const lx = (this.lolo.renderX + 0.5) * cellSize;
                    const ly = (this.lolo.renderY + 0.5) * cellSize;
                    ctx.save();
                    ctx.globalCompositeOperation = 'screen';

                    // Vertical high-energy laser column
                    const beamW = cellSize * (0.35 + progress * 0.75);
                    const beamGrad = ctx.createLinearGradient(lx - beamW/2, 0, lx + beamW/2, 0);
                    beamGrad.addColorStop(0, 'rgba(0, 240, 255, 0)');
                    beamGrad.addColorStop(0.5, `rgba(255, 255, 255, ${progress * 0.85})`);
                    beamGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
                    ctx.fillStyle = beamGrad;
                    ctx.fillRect(lx - beamW/2, 0, beamW, ly);

                    // Expanding ground ionization rings
                    ctx.strokeStyle = `rgba(0, 240, 255, ${progress * 0.9})`;
                    ctx.lineWidth = 2.2;
                    ctx.beginPath();
                    ctx.ellipse(lx, ly, cellSize * (1.0 - progress * 0.5), cellSize * 0.45 * (1.0 - progress * 0.5), 0, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // 7c. Render Tactical Threat Sightline Visor Overlay (Shift or Toggle)
                if (this.visorPinned || this.visorShiftHeld) {
                    this.drawTacticalVisorOverlay(ctx, cellSize, boardSize);
                }

                // 8. Render Dynamic Radial Point-Lighting Pass
                this.renderLightingPass(ctx, cellSize, boardSize);

                // 9. Death Execution Laser / Fire Effects
                if (this.isDead && this.killer) {
                    ctx.save();
                    const startX = (this.killer.renderX + 0.5) * cellSize;
                    const startY = (this.killer.renderY + 0.5) * cellSize;
                    const endX = (this.lolo.renderX + 0.5) * cellSize;
                    const endY = (this.lolo.renderY + 0.5) * cellSize;

                    if (this.killer.type === 'gol') {
                        // Gol Fireball Blast
                        ctx.shadowColor = '#ff5500';
                        ctx.shadowBlur = 20;

                        // Trailing Fire Beam
                        ctx.strokeStyle = 'rgba(255, 100, 0, 0.7)';
                        ctx.lineWidth = 14 + Math.random() * 6;
                        ctx.beginPath();
                        ctx.moveTo(startX, startY);
                        ctx.lineTo(endX, endY);
                        ctx.stroke();

                        // Exploding Fireball Head on Lolo
                        ctx.fillStyle = '#ff3300';
                        ctx.beginPath();
                        ctx.arc(endX, endY, cellSize / 2.2 + Math.random() * 6, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffff00';
                        ctx.beginPath();
                        ctx.arc(endX, endY, cellSize / 4 + Math.random() * 4, 0, Math.PI * 2);
                        ctx.fill();

                        // Continual Flame Particles
                        for (let p = 0; p < 2; p++) {
                            this.particles.spawn(endX + (Math.random() - 0.5) * 30, endY + (Math.random() - 0.5) * 30, '#ffb700', 3 + Math.random() * 3, (Math.random() - 0.5) * 3, -1 - Math.random() * 2, 20);
                        }
                    } else {
                        // Medusa / Don Medusa Searing Laser
                        ctx.shadowColor = '#ff0055';
                        ctx.shadowBlur = 25;

                        // Core White Laser
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 8 + Math.random() * 4;
                        ctx.beginPath();
                        ctx.moveTo(startX, startY);
                        ctx.lineTo(endX, endY);
                        ctx.stroke();

                        // Searing Pink Outer Aura
                        ctx.strokeStyle = '#ff0055';
                        ctx.lineWidth = 18 + Math.random() * 6;
                        ctx.globalCompositeOperation = 'screen';
                        ctx.stroke();

                        // Continual Zap Particles
                        for (let p = 0; p < 2; p++) {
                            this.particles.spawn(endX + (Math.random() - 0.5) * 30, endY + (Math.random() - 0.5) * 30, '#ffffff', 2, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 15);
                        }
                    }
                    ctx.restore();
                }
                if (this.isEditorMode && this.hoverTile.x >= 0 && this.hoverTile.y >= 0) {
                    ctx.strokeStyle = '#00f0ff';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(this.hoverTile.x * cellSize, this.hoverTile.y * cellSize, cellSize, cellSize);
                }

                // 11. Render Particles
                this.particles.updateAndDraw(ctx);

                // 12. Hit-Stop Flash Overlay
                this.hitStop.drawFlash(ctx, this.canvas.width, this.canvas.height);

                ctx.restore();
            }

            drawTacticalVisorOverlay(ctx, cellSize, boardSize) {
                ctx.save();
                const pulse = 0.72 + Math.sin(this.animTick * 0.16) * 0.25;
                const dangerSet = new Set();
                const dormantSet = new Set();

                // Compute active lethal lines + dormant Gol wake lines + active Skull alert rings
                const remainingHearts = this.countRemainingHearts();
                for (const enemy of (this.enemies || [])) {
                    if (enemy.isEgg || enemy.isVaporized) continue;
                    const isDormantGol = (enemy.type === 'gol' && remainingHearts > 0);
                    const dirs = getEnemyDirectionVectors(enemy);
                    if (enemy.type === 'gol' && dirs.length === 0) {
                        const d = DIR_MAP[enemy.dir || 'down'] || { dx: 0, dy: 1 };
                        dirs.push(d);
                    }
                    for (const initD of dirs) {
                        let curX = enemy.x;
                        let curY = enemy.y;
                        let curDx = initD.dx;
                        let curDy = initD.dy;
                        let reflections = 4;
                        while (reflections-- >= 0) {
                            let cx = curX + curDx;
                            let cy = curY + curDy;
                            let px = curX;
                            let py = curY;
                            let bounced = false;
                            while (cx >= 0 && cx < boardSize && cy >= 0 && cy < boardSize) {
                                if (curDx !== 0 && curDy !== 0 && isSealedDiagonalCorner(px, py, curDx, curDy, this.grid, this.blocks, this.enemies, null)) break;
                                const tile = this.grid[cy] && this.grid[cy][cx];
                                if (tile === TILE_WALL || tile === TILE_TREE || tile === TILE_WATER || tile === TILE_LAVA || tile === TILE_CRACKED_WALL || tile === TILE_CHEST_CLOSED || tile === TILE_CHEST_OPENED || tile === TILE_DOOR_CLOSED) break;
                                const blk = this.getBlockAt(cx, cy);
                                if (blk) {
                                    if (blk.type === BLOCK_REFLECTOR) {
                                        const ref = computeLaserReflection(curDx, curDy, blk.dir || 'up_right');
                                        curX = cx; curY = cy; curDx = ref.dx; curDy = ref.dy;
                                        bounced = true;
                                        break;
                                    } else if (blk.type !== BLOCK_HOLO) {
                                        break;
                                    }
                                }
                                const other = this.getEnemyAt(cx, cy);
                                if (other && (other.x !== enemy.x || other.y !== enemy.y)) break;

                                (isDormantGol ? dormantSet : dangerSet).add(`${cx},${cy}`);
                                px = cx; py = cy; cx += curDx; cy += curDy;
                            }
                            if (!bounced) break;
                        }
                    }

                    // Wake-up badge on sleeping Gol / Skull
                    if ((enemy.type === 'gol' || enemy.type === 'skull') && remainingHearts > 0) {
                        const ex = (enemy.renderX + 0.5) * cellSize;
                        const ey = enemy.renderY * cellSize + Math.max(8, cellSize * 0.2);
                        ctx.font = 'bold 9px "Orbitron", sans-serif';
                        ctx.textAlign = 'center';
                        ctx.fillStyle = '#fbbf24';
                        ctx.fillText('WAIT:' + remainingHearts, ex, ey);
                    }
                }

                // Draw active lethal cells
                for (const key of dangerSet) {
                    const [x, y] = key.split(',').map(Number);
                    const px = x * cellSize + 2;
                    const py = y * cellSize + 2;
                    const sz = cellSize - 4;
                    ctx.fillStyle = `rgba(255, 0, 127, ${0.18 * pulse})`;
                    ctx.fillRect(px, py, sz, sz);
                    ctx.strokeStyle = `rgba(255, 0, 127, ${0.72 * pulse})`;
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(px, py, sz, sz);
                }

                // Draw dormant wake-on-final-core cells
                ctx.setLineDash([4, 3]);
                for (const key of dormantSet) {
                    const [x, y] = key.split(',').map(Number);
                    const px = x * cellSize + 3;
                    const py = y * cellSize + 3;
                    const sz = cellSize - 6;
                    ctx.fillStyle = `rgba(245, 158, 11, ${0.14 * pulse})`;
                    ctx.fillRect(px, py, sz, sz);
                    ctx.strokeStyle = `rgba(251, 191, 36, ${0.78 * pulse})`;
                    ctx.lineWidth = 1.25;
                    ctx.strokeRect(px, py, sz, sz);
                }
                ctx.setLineDash([]);

                // Highlight electrified water hazard tiles
                if (this.electrifiedWater && this.electrifiedWater.size > 0) {
                    for (const key of this.electrifiedWater) {
                        const [x, y] = key.split(',').map(Number);
                        ctx.strokeStyle = `rgba(56, 189, 248, ${0.85 * pulse})`;
                        ctx.lineWidth = 2;
                        ctx.strokeRect(x * cellSize + 2, y * cellSize + 2, cellSize - 4, cellSize - 4);
                    }
                }
                ctx.restore();
            }

            renderLightingPass(ctx, cellSize, boardSize) {
                if (!this.lightingEnabled) return; // Clean, fully-lit retro mode when OFF!

                ctx.save();
                const w = this.canvas.width;
                const h = this.canvas.height;

                // Offscreen Lighting Mask Buffer
                if (!this._lightCanvas) {
                    this._lightCanvas = (typeof document !== 'undefined' && document.createElement) ? document.createElement('canvas') : null;
                }
                if (this._lightCanvas) {
                    if (this._lightCanvas.width !== w || this._lightCanvas.height !== h) {
                        this._lightCanvas.width = w;
                        this._lightCanvas.height = h;
                    }
                    const lctx = this._lightCanvas.getContext('2d');
                    if (lctx) {
                        // 1. Fill shadow buffer with deep dark cyber gloom
                        lctx.globalCompositeOperation = 'source-over';
                        lctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
                        lctx.fillRect(0, 0, w, h);

                        // 2. Cut out radial light apertures using destination-out
                        lctx.globalCompositeOperation = 'destination-out';

                        // Lolo's 360° flashlight / suit aura
                        const lx = (this.lolo.renderX + 0.5) * cellSize;
                        const ly = (this.lolo.renderY + 0.5) * cellSize;
                        const loloRad = cellSize * 3.4;
                        const lGrad = lctx.createRadialGradient(lx, ly, cellSize * 0.4, lx, ly, loloRad);
                        lGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
                        lGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.75)');
                        lGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        lctx.fillStyle = lGrad;
                        lctx.beginPath();
                        lctx.arc(lx, ly, loloRad, 0, Math.PI * 2);
                        lctx.fill();

                        // Hearts / Ammo / Chest / Portals cutouts
                        for (let r = 0; r < boardSize; r++) {
                            for (let c = 0; c < boardSize; c++) {
                                const tile = this.grid[r][c];
                                const tx = (c + 0.5) * cellSize;
                                const ty = (r + 0.5) * cellSize;
                                if (tile === TILE_HEART || tile === TILE_HEART_AMMO) {
                                    const pulse = 1.0 + Math.sin(this.animTick * 0.12 + (r * 3 + c)) * 0.2;
                                    const hRad = cellSize * 2.0 * pulse;
                                    const hGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.2, tx, ty, hRad);
                                    hGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                                    hGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.45)');
                                    hGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = hGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, hRad, 0, Math.PI * 2);
                                    lctx.fill();
                                } else if (tile === TILE_CHEST_OPENED || tile === TILE_CHEST_CLOSED) {
                                    const cRad = cellSize * (tile === TILE_CHEST_OPENED ? 3.0 : 1.8);
                                    const cGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.2, tx, ty, cRad);
                                    cGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                                    cGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = cGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, cRad, 0, Math.PI * 2);
                                    lctx.fill();
                                } else if (tile === TILE_DOOR_OPEN) {
                                    const dRad = cellSize * 3.2;
                                    const dGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.3, tx, ty, dRad);
                                    dGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
                                    dGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = dGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, dRad, 0, Math.PI * 2);
                                    lctx.fill();
                                } else if (tile === TILE_PORTAL_A || tile === TILE_PORTAL_B) {
                                    const pRad = cellSize * 2.4;
                                    const pGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.2, tx, ty, pRad);
                                    pGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                                    pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = pGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, pRad, 0, Math.PI * 2);
                                    lctx.fill();
                                } else if (tile === TILE_LAVA) {
                                    const lPulse = 1.0 + Math.sin(this.animTick * 0.14 + (r * 2 + c)) * 0.25;
                                    const lavaRad = cellSize * 2.2 * lPulse;
                                    const lavaGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.3, tx, ty, lavaRad);
                                    lavaGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                                    lavaGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.6)');
                                    lavaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = lavaGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, lavaRad, 0, Math.PI * 2);
                                    lctx.fill();
                                } else if (tile === TILE_SLIME) {
                                    const sRad = cellSize * 1.8;
                                    const sGrad = lctx.createRadialGradient(tx, ty, cellSize * 0.2, tx, ty, sRad);
                                    sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
                                    sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                    lctx.fillStyle = sGrad;
                                    lctx.beginPath();
                                    lctx.arc(tx, ty, sRad, 0, Math.PI * 2);
                                    lctx.fill();
                                }
                            }
                        }

                        // Interactive Blocks Light Cutouts
                        this.blocks.forEach(b => {
                            const bx = (b.renderX + 0.5) * cellSize;
                            const by = (b.renderY + 0.5) * cellSize;
                            if (b.type === BLOCK_BOMB) {
                                const bPulse = 1.0 + Math.sin(this.animTick * 0.2) * 0.3;
                                const bRad = cellSize * 2.0 * bPulse;
                                const bGrad = lctx.createRadialGradient(bx, by, cellSize * 0.2, bx, by, bRad);
                                bGrad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
                                bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                lctx.fillStyle = bGrad;
                                lctx.beginPath();
                                lctx.arc(bx, by, bRad, 0, Math.PI * 2);
                                lctx.fill();
                            } else if (b.type === BLOCK_WARP) {
                                const wRad = cellSize * 2.4;
                                const wGrad = lctx.createRadialGradient(bx, by, cellSize * 0.2, bx, by, wRad);
                                wGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                                wGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                lctx.fillStyle = wGrad;
                                lctx.beginPath();
                                lctx.arc(bx, by, wRad, 0, Math.PI * 2);
                                lctx.fill();
                            }
                        });

                        // Enemies cutouts
                        this.enemies.forEach(e => {
                            if (!e.isVaporized && !e.isEgg) {
                                const ex = (e.renderX + 0.5) * cellSize;
                                const ey = (e.renderY + 0.5) * cellSize;
                                const eRad = cellSize * 1.8;
                                const eGrad = lctx.createRadialGradient(ex, ey, cellSize * 0.1, ex, ey, eRad);
                                eGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
                                eGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                lctx.fillStyle = eGrad;
                                lctx.beginPath();
                                lctx.arc(ex, ey, eRad, 0, Math.PI * 2);
                                lctx.fill();
                            }
                        });

                        // 3. Composite dark shadow shroud over board
                        ctx.drawImage(this._lightCanvas, 0, 0);
                    }
                }

                // 4. Luminous Screen Blooms over illuminated hotspots
                ctx.globalCompositeOperation = 'screen';

                // Lolo Skin Bloom
                const activeSkin = this.activeSkin || (typeof localStorage !== 'undefined' && localStorage.getItem('lolo_active_skin')) || 'infiltrator';
                let skinBloom = 'rgba(0, 240, 255, 0.38)';
                if (activeSkin === 'synthwave') skinBloom = 'rgba(236, 72, 153, 0.42)';
                else if (activeSkin === 'vanguard') skinBloom = 'rgba(250, 204, 21, 0.42)';
                else if (activeSkin === 'berserker') skinBloom = 'rgba(255, 45, 85, 0.42)';
                else if (activeSkin === 'matrix') skinBloom = 'rgba(16, 185, 129, 0.42)';

                const lx = (this.lolo.renderX + 0.5) * cellSize;
                const ly = (this.lolo.renderY + 0.5) * cellSize;
                const loloRad = cellSize * 2.8;
                const lBloom = ctx.createRadialGradient(lx, ly, 2, lx, ly, loloRad);
                lBloom.addColorStop(0, skinBloom);
                lBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = lBloom;
                ctx.beginPath();
                ctx.arc(lx, ly, loloRad, 0, Math.PI * 2);
                ctx.fill();

                // Open Chest & Portal Blooms
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        const tile = this.grid[r][c];
                        const tx = (c + 0.5) * cellSize;
                        const ty = (r + 0.5) * cellSize;
                        if (tile === TILE_HEART || tile === TILE_HEART_AMMO) {
                            const isAmmo = tile === TILE_HEART_AMMO;
                            const col = isAmmo ? 'rgba(245, 158, 11, 0.45)' : 'rgba(236, 72, 153, 0.45)';
                            const rad = cellSize * 1.4;
                            const bg = ctx.createRadialGradient(tx, ty, 2, tx, ty, rad);
                            bg.addColorStop(0, col);
                            bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
                            ctx.fillStyle = bg;
                            ctx.beginPath();
                            ctx.arc(tx, ty, rad, 0, Math.PI * 2);
                            ctx.fill();
                        } else if (tile === TILE_CHEST_OPENED) {
                            const rad = cellSize * 2.2;
                            const bg = ctx.createRadialGradient(tx, ty, 2, tx, ty, rad);
                            bg.addColorStop(0, 'rgba(255, 183, 0, 0.55)');
                            bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
                            ctx.fillStyle = bg;
                            ctx.beginPath();
                            ctx.arc(tx, ty, rad, 0, Math.PI * 2);
                            ctx.fill();
                        } else if (tile === TILE_DOOR_OPEN) {
                            const rad = cellSize * 2.5;
                            const bg = ctx.createRadialGradient(tx, ty, 2, tx, ty, rad);
                            bg.addColorStop(0, 'rgba(0, 240, 255, 0.45)');
                            bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
                            ctx.fillStyle = bg;
                            ctx.beginPath();
                            ctx.arc(tx, ty, rad, 0, Math.PI * 2);
                            ctx.fill();
                        } else if (tile === TILE_LAVA) {
                            const lavaRad = cellSize * 2.2;
                            const lb = ctx.createRadialGradient(tx, ty, 2, tx, ty, lavaRad);
                            lb.addColorStop(0, 'rgba(255, 120, 0, 0.35)');
                            lb.addColorStop(0.6, 'rgba(239, 68, 68, 0.16)');
                            lb.addColorStop(1, 'rgba(0, 0, 0, 0)');
                            ctx.fillStyle = lb;
                            ctx.beginPath();
                            ctx.arc(tx, ty, lavaRad, 0, Math.PI * 2);
                            ctx.fill();
                        } else if (tile === TILE_SLIME) {
                            const slimeRad = cellSize * 1.8;
                            const sb = ctx.createRadialGradient(tx, ty, 2, tx, ty, slimeRad);
                            sb.addColorStop(0, 'rgba(16, 185, 129, 0.30)');
                            sb.addColorStop(1, 'rgba(0, 0, 0, 0)');
                            ctx.fillStyle = sb;
                            ctx.beginPath();
                            ctx.arc(tx, ty, slimeRad, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                }

                // Interactive Blocks Blooms (Bomb & Warp)
                this.blocks.forEach(b => {
                    const bx = (b.renderX + 0.5) * cellSize;
                    const by = (b.renderY + 0.5) * cellSize;
                    if (b.type === BLOCK_WARP) {
                        const warpBloom = ctx.createRadialGradient(bx, by, 2, bx, by, cellSize * 2.4);
                        warpBloom.addColorStop(0, 'rgba(168, 85, 247, 0.45)');
                        warpBloom.addColorStop(0.5, 'rgba(6, 182, 212, 0.22)');
                        warpBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = warpBloom;
                        ctx.beginPath();
                        ctx.arc(bx, by, cellSize * 2.4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                });

                // Bomb Block Pulse Blooms
                this.blocks.forEach(b => {
                    if (b.type === BLOCK_BOMB) {
                        const bx = (b.renderX + 0.5) * cellSize;
                        const by = (b.renderY + 0.5) * cellSize;
                        const bPulse = 0.8 + Math.sin(this.animTick * 0.15) * 0.2;
                        const bRad = cellSize * 1.8 * bPulse;
                        const bGrad = ctx.createRadialGradient(bx, by, 2, bx, by, bRad);
                        bGrad.addColorStop(0, 'rgba(239, 68, 68, 0.38)');
                        bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = bGrad;
                        ctx.beginPath();
                        ctx.arc(bx, by, bRad, 0, Math.PI * 2);
                        ctx.fill();
                    }
                });

                ctx.restore();
            }

            updatePressurePlates() {
                if (!this.grid) return;
                const size = this.grid.length;
                let cyanDown = false;
                let magentaDown = false;

                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        const t = this.grid[r][c];
                        if (t === TILE_PRESSURE_PLATE_CYAN || t === TILE_PRESSURE_PLATE_MAGENTA) {
                            const isLoloOn = (this.lolo.x === c && this.lolo.y === r);
                            const hasBlock = this.getBlockAt(c, r);
                            const hasEnemy = this.getEnemyAt(c, r);
                            const isDepressed = Boolean(isLoloOn || hasBlock || hasEnemy);

                            if (t === TILE_PRESSURE_PLATE_CYAN && isDepressed) cyanDown = true;
                            if (t === TILE_PRESSURE_PLATE_MAGENTA && isDepressed) magentaDown = true;
                        }
                    }
                }

                if (cyanDown !== this.pressurePlates.cyan) {
                    audio.playPlateClick(cyanDown);
                    this.pressurePlates.cyan = cyanDown;
                    if (this.particles) {
                        this.particles.floatingText(this.canvas.width * 0.5, 40, cyanDown ? 'CYAN GATE DEACTIVATED' : 'CYAN GATE ARMED', '#00f0ff');
                    }
                }
                if (magentaDown !== this.pressurePlates.magenta) {
                    audio.playPlateClick(magentaDown);
                    this.pressurePlates.magenta = magentaDown;
                    if (this.particles) {
                        this.particles.floatingText(this.canvas.width * 0.5, 60, magentaDown ? 'MAGENTA GATE DEACTIVATED' : 'MAGENTA GATE ARMED', '#ff007f');
                    }
                }
            }

            updateTurretSockets(cellSize) {
                if (!this.turretSockets) return;
                for (let posKey in this.turretSockets) {
                    const socket = this.turretSockets[posKey];
                    if (!socket || !socket.active) continue;
                    const [sx, sy] = posKey.split(',').map(Number);

                    // Check if an encased egg is seated on the socket
                    const seated = this.enemies.find(e => !e.isVaporized && e.isEgg && e.x === sx && e.y === sy);
                    if (!seated) {
                        delete this.turretSockets[posKey];
                        continue;
                    }

                    socket.timer = (socket.timer || 0) + 1;
                    if (socket.timer % 70 === 0) { // Automated defensive cannon pulse
                        const d = DIR_MAP[socket.dir || 'up'] || { dx: 0, dy: -1 };
                        audio.playShoot();
                        if (this.particles) {
                            this.particles.muzzleFlash((sx + 0.5 + d.dx * 0.4) * cellSize, (sy + 0.5 + d.dy * 0.4) * cellSize, socket.dir || 'up');
                        }
                        this.projectiles.push({
                            currX: sx,
                            currY: sy,
                            dx: d.dx,
                            dy: d.dy,
                            speed: 0.5,
                            isTurretShot: true
                        });
                    }
                }
            }

            updateBlinkFloors() {
                this.blinkTimer = (this.blinkTimer || 0) + 1;
                // 120 tick cycle (approx 2s): 70 ticks solid, 50 ticks phased out
                const cycle = this.blinkTimer % 120;
                this.blinkPhase = (cycle < 70);
            }

            dispatchDoppelganger(dx, dy) {
                if (!this.enemies || (dx === 0 && dy === 0)) return;
                const size = this.grid.length;

                for (let e of this.enemies) {
                    if (e.type === 'doppelganger' && !e.isEgg && !e.isVaporized) {
                        const mx = e.x + dx;
                        const my = e.y + dy;

                        // Cannot occupy Lolo's tile
                        if (mx === this.lolo.x && my === this.lolo.y) continue;

                        if (mx >= 1 && mx < size - 1 && my >= 1 && my < size - 1) {
                            const mTile = this.grid[my][mx];
                            const mBlock = this.getBlockAt(mx, my);
                            const mOther = this.enemies.some(oe => oe !== e && !oe.isVaporized && oe.x === mx && oe.y === my);

                            if (mBlock) {
                                // Doppelgänger can push alloy blocks!
                                const pushX = mx + dx;
                                const pushY = my + dy;
                                if (pushX >= 1 && pushX < size - 1 && pushY >= 1 && pushY < size - 1) {
                                    const pTile = this.grid[pushY][pushX];
                                    const pBlock = this.getBlockAt(pushX, pushY);
                                    const pEnemy = this.getEnemyAt(pushX, pushY);
                                    const pLolo = (this.lolo.x === pushX && this.lolo.y === pushY);
                                    if (isWalkableTerrain(pTile) && !pBlock && !pEnemy && !pLolo) {
                                        mBlock.x = pushX;
                                        mBlock.y = pushY;
                                        e.x = mx;
                                        e.y = my;
                                        audio.playPush();
                                        if (this.particles) {
                                            const cs = this.canvas.width / size;
                                            this.particles.burst((mx + 0.5) * cs, (my + 0.5) * cs, '#8b5cf6', 12);
                                        }
                                    }
                                }
                            } else if (isWalkableTerrain(mTile) && !mOther) {
                                e.x = mx;
                                e.y = my;
                                if (this.particles) {
                                    const cs = this.canvas.width / size;
                                    this.particles.ghostTrail((mx + 0.5) * cs, (my + 0.5) * cs, '#8b5cf6');
                                }
                            }
                        }
                    }
                }
            }

            postMoveCheck() {
                this.updatePressurePlates();
                this.updateHUD();
                this.updateEnemies();
            }

            isEnemyPassable(x, y, selfEnemy = null) {
                const size = this.grid ? this.grid.length : GRID_SIZE;
                if (x < 1 || x >= size - 1 || y < 1 || y >= size - 1) return false;
                const tile = this.grid[y][x];
                if (
                    tile === TILE_WALL ||
                    tile === TILE_TREE ||
                    tile === TILE_CRACKED_WALL ||
                    tile === TILE_WATER ||
                    tile === TILE_LAVA ||
                    tile === TILE_DOOR_CLOSED ||
                    tile === TILE_DOOR_OPEN ||
                    tile === TILE_CHEST_CLOSED ||
                    tile === TILE_CHEST_OPENED ||
                    tile === TILE_HEART ||
                    tile === TILE_HEART_AMMO
                ) {
                    return false;
                }
                if (this.getBlockAt(x, y)) return false;
                if (this.enemies && this.enemies.some(e => e !== selfEnemy && !e.isVaporized && e.x === x && e.y === y)) return false;
                return true;
            }

            isDiagonalPassable(fromX, fromY, toX, toY, selfEnemy = null) {
                if (!this.isEnemyPassable(toX, toY, selfEnemy)) return false;
                const dx = toX - fromX;
                const dy = toY - fromY;
                if (dx !== 0 && dy !== 0) {
                    const sideA = this.isEnemyPassable(fromX + dx, fromY, selfEnemy);
                    const sideB = this.isEnemyPassable(fromX, fromY + dy, selfEnemy);
                    if (!sideA && !sideB) return false; // Sealed corner
                }
                return true;
            }

            updateEnemies() {
                if (this.isSimulatingInEditor || this.isEditorMode) return;
                const remainingHearts = this.countRemainingHearts();
                const size = this.grid.length;

                for (let enemy of this.enemies) {
                    if (enemy.type === 'don_medusa' && !enemy.isEgg && !enemy.isVaporized) {
                        if (!enemy.patrolDir) enemy.patrolDir = 1;
                        const range = enemy.range || [1, size - 2];
                        let nextX = enemy.x;
                        let nextY = enemy.y;

                        if (enemy.axis === 'horizontal') {
                            nextX += enemy.patrolDir;
                            if (nextX < range[0] || nextX > range[1] || !this.isEnemyPassable(nextX, enemy.y, enemy)) {
                                enemy.patrolDir *= -1;
                                nextX = enemy.x + enemy.patrolDir;
                            }
                        } else {
                            nextY += enemy.patrolDir;
                            if (nextY < range[0] || nextY > range[1] || !this.isEnemyPassable(enemy.x, nextY, enemy)) {
                                enemy.patrolDir *= -1;
                                nextY = enemy.y + enemy.patrolDir;
                            }
                        }

                        if (this.isEnemyPassable(nextX, nextY, enemy)) {
                            enemy.x = nextX;
                            enemy.y = nextY;
                        }
                    }

                    // 2. Leeper EMP Chaser (pursues Lolo and sleeps on contact)
                    if (enemy.type === 'leeper' && !enemy.isAsleep && !enemy.isEgg && !enemy.isVaporized) {
                        const dx = Math.sign(this.lolo.x - enemy.x);
                        const dy = Math.sign(this.lolo.y - enemy.y);
                        let nx = enemy.x + dx;
                        let ny = enemy.y;
                        if (dx !== 0 && (this.isEnemyPassable(nx, ny, enemy) || (nx === this.lolo.x && ny === this.lolo.y))) {
                            enemy.x = nx;
                        } else if (dy !== 0) {
                            ny = enemy.y + dy;
                            if (this.isEnemyPassable(enemy.x, ny, enemy) || (enemy.x === this.lolo.x && ny === this.lolo.y)) {
                                enemy.y = ny;
                            }
                        }

                        if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                            enemy.isAsleep = true;
                            enemy.isEgg = true; // Treats as solid blocking cover
                            audio.playEggify();
                            this.particles.burst((enemy.x + 0.5) * (this.canvas.width / size), (enemy.y + 0.5) * (this.canvas.width / size), '#00f0ff', 20);
                        }
                    }

                    // 3. Skull Awakened Charge
                    if (enemy.type === 'skull' && remainingHearts === 0 && !enemy.isEgg && !enemy.isVaporized) {
                        if (enemy.x === this.lolo.x || enemy.y === this.lolo.y) {
                            const dx = Math.sign(this.lolo.x - enemy.x);
                            const dy = Math.sign(this.lolo.y - enemy.y);
                            const nx = enemy.x + dx;
                            const ny = enemy.y + dy;
                            if (this.isEnemyPassable(nx, ny, enemy) || (nx === this.lolo.x && ny === this.lolo.y)) {
                                enemy.x = nx;
                                enemy.y = ny;
                            }
                            if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                                this.killLolo(enemy);
                                return;
                            }
                        }
                    }

                    // 4. Alma Rolling Armadillo (Rolls when Lolo enters direct unblocked line of sight)
                    if (enemy.type === 'alma' && !enemy.isEgg && !enemy.isVaporized) {
                        if (enemy.x === this.lolo.x) {
                            let blocked = false;
                            const step = Math.sign(this.lolo.y - enemy.y);
                            for (let cy = enemy.y + step; cy !== this.lolo.y; cy += step) {
                                if (!this.isEnemyPassable(enemy.x, cy, enemy)) { blocked = true; break; }
                            }
                            if (!blocked) {
                                enemy.y += step;
                                if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                                    this.killLolo(enemy);
                                    return;
                                }
                            }
                        } else if (enemy.y === this.lolo.y) {
                            let blocked = false;
                            const step = Math.sign(this.lolo.x - enemy.x);
                            for (let cx = enemy.x + step; cx !== this.lolo.x; cx += step) {
                                if (!this.isEnemyPassable(cx, enemy.y, enemy)) { blocked = true; break; }
                            }
                            if (!blocked) {
                                enemy.x += step;
                                if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                                    this.killLolo(enemy);
                                    return;
                                }
                            }
                        }
                    }

                    // 5. Rocky Hydraulic Shover
                    if (enemy.type === 'rocky' && !enemy.isEgg && !enemy.isVaporized) {
                        const dx = Math.sign(this.lolo.x - enemy.x);
                        const dy = Math.sign(this.lolo.y - enemy.y);
                        if (Math.abs(this.lolo.x - enemy.x) + Math.abs(this.lolo.y - enemy.y) === 1) {
                            // Adjacent: Shove Lolo back 1 tile only if the destination tile is free floor
                            const pushX = this.lolo.x + dx;
                            const pushY = this.lolo.y + dy;
                            if (pushX >= 1 && pushX < size - 1 && pushY >= 1 && pushY < size - 1) {
                                const tile = this.grid[pushY][pushX];
                                if (tile === TILE_FLOOR || tile === TILE_GRASS || tile === TILE_DIRT || tile === TILE_WOOD_FLOOR || tile === TILE_GRAVEL || tile === TILE_SAND || tile === TILE_ICE) {
                                    if (!this.getBlockAt(pushX, pushY) && !this.enemies.some(e => !e.isVaporized && e.x === pushX && e.y === pushY)) {
                                        this.lolo.x = pushX;
                                        this.lolo.y = pushY;
                                        audio.playPush();
                                        this.shakeIntensity = 8;
                                    }
                                }
                            }
                        }
                    }

                    // 6. Moby Cyber Vortex Siphon
                    if (enemy.type === 'moby' && !enemy.isEgg && !enemy.isVaporized) {
                        const d = DIR_MAP[enemy.dir || 'down'] || { dx: 0, dy: 1 };
                        let cx = enemy.x + d.dx;
                        let cy = enemy.y + d.dy;
                        let inLine = false;
                        while (cx >= 1 && cx < size - 1 && cy >= 1 && cy < size - 1) {
                            if (cx === this.lolo.x && cy === this.lolo.y) {
                                inLine = true;
                                break;
                            }
                            const tile = this.grid[cy][cx];
                            if (tile === TILE_WALL || tile === TILE_TREE || tile === TILE_CRACKED_WALL || this.getBlockAt(cx, cy)) break;
                            cx += d.dx;
                            cy += d.dy;
                        }
                        if (inLine) {
                            const pullX = this.lolo.x - d.dx;
                            const pullY = this.lolo.y - d.dy;
                            if (pullX >= 1 && pullX < size - 1 && pullY >= 1 && pullY < size - 1) {
                                const pTile = this.grid[pullY][pullX];
                                if (pTile === TILE_FLOOR || pTile === TILE_GRASS || pTile === TILE_DIRT || pTile === TILE_WOOD_FLOOR || pTile === TILE_GRAVEL || pTile === TILE_SAND || pTile === TILE_ICE) {
                                    if (!this.getBlockAt(pullX, pullY) && (pullX !== enemy.x || pullY !== enemy.y)) {
                                        this.lolo.x = pullX;
                                        this.lolo.y = pullY;
                                        audio.playVortexPull();
                                        this.particles.ring((this.lolo.x + 0.5) * (this.canvas.width / size), (this.lolo.y + 0.5) * (this.canvas.width / size), '#38bdf8', 22);
                                    }
                                }
                            }
                        }
                    }

                    // 7. Hopper Cyber Spring Beetle (hops 1-tile obstacles on line-of-sight approach)
                    if (enemy.type === 'hopper' && !enemy.isEgg && !enemy.isVaporized) {
                        if (enemy.x === this.lolo.x || enemy.y === this.lolo.y) {
                            const dx = Math.sign(this.lolo.x - enemy.x);
                            const dy = Math.sign(this.lolo.y - enemy.y);
                            let nx = enemy.x + dx;
                            let ny = enemy.y + dy;

                            if (dx !== 0 && this.isEnemyPassable(nx, ny, enemy)) {
                                enemy.x = nx;
                            } else if (dx !== 0 && this.isEnemyPassable(enemy.x + dx * 2, enemy.y, enemy)) {
                                enemy.x += dx * 2;
                                this.particles.burst((enemy.x + 0.5) * (this.canvas.width / size), (enemy.y + 0.5) * (this.canvas.width / size), '#a3e635', 12);
                            } else if (dy !== 0 && this.isEnemyPassable(enemy.x, ny, enemy)) {
                                enemy.y = ny;
                            } else if (dy !== 0 && this.isEnemyPassable(enemy.x, enemy.y + dy * 2, enemy)) {
                                enemy.y += dy * 2;
                                this.particles.burst((enemy.x + 0.5) * (this.canvas.width / size), (enemy.y + 0.5) * (this.canvas.width / size), '#a3e635', 12);
                            }

                            if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                                enemy.isAsleep = true;
                                enemy.isEgg = true;
                                audio.playEggify();
                                this.particles.burst((enemy.x + 0.5) * (this.canvas.width / size), (enemy.y + 0.5) * (this.canvas.width / size), '#a3e635', 20);
                            }
                        }
                    }

                    // 8. Tactical combat drones: striker, wisp, orbiter
                    if (['striker', 'wisp', 'orbiter'].includes(enemy.type) && !enemy.isEgg && !enemy.isVaporized) {
                        if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                            this.killLolo(enemy);
                            return;
                        }
                    }

                    // 9. Magnetron Gravity Drone (Pulls/Pushes blocks along corridor)
                    if (enemy.type === 'magnetron' && !enemy.isEgg && !enemy.isVaporized) {
                        enemy.pulseTimer = (enemy.pulseTimer || 0) + 1;
                        if (enemy.pulseTimer % 2 === 0) {
                            const d = DIR_MAP[enemy.dir || 'down'] || { dx: 0, dy: 1 };
                            let cx = enemy.x + d.dx;
                            let cy = enemy.y + d.dy;
                            let targetBlock = null;

                            while (cx >= 1 && cx < size - 1 && cy >= 1 && cy < size - 1) {
                                const b = this.getBlockAt(cx, cy);
                                if (b && b.type !== BLOCK_HEAVY) { targetBlock = b; break; }
                                const t = this.grid[cy][cx];
                                if (t === TILE_WALL || t === TILE_TREE || t === TILE_CRACKED_WALL) break;
                                cx += d.dx;
                                cy += d.dy;
                            }

                            if (targetBlock) {
                                // Pull block 1 tile closer if space is clear
                                const pullX = targetBlock.x - d.dx;
                                const pullY = targetBlock.y - d.dy;
                                if ((pullX !== enemy.x || pullY !== enemy.y) && isWalkableTerrain(this.grid[pullY][pullX]) && !this.getBlockAt(pullX, pullY) && !this.getEnemyAt(pullX, pullY)) {
                                    targetBlock.x = pullX;
                                    targetBlock.y = pullY;
                                    audio.playMagnetPulse();
                                    if (this.particles) {
                                        const cs = this.canvas.width / size;
                                        this.particles.ring((pullX + 0.5) * cs, (pullY + 0.5) * cs, '#a855f7', 22);
                                    }
                                }
                            }
                        }
                    }

                    // 10. Phase Weaver Quantum Teleporter (Dynamic shifting cover)
                    if (enemy.type === 'phase_weaver' && !enemy.isEgg && !enemy.isVaporized) {
                        enemy.hopTimer = (enemy.hopTimer || 0) + 1;
                        if (enemy.hopTimer >= 3) {
                            enemy.hopTimer = 0;
                            // Find free walkable floor tiles
                            const candidates = [];
                            for (let r = 2; r < size - 2; r++) {
                                for (let c = 2; c < size - 2; c++) {
                                    if (isWalkableTerrain(this.grid[r][c]) && !this.getBlockAt(c, r) && !this.getEnemyAt(c, r) && (c !== this.lolo.x || r !== this.lolo.y)) {
                                        candidates.push({ x: c, y: r });
                                    }
                                }
                            }
                            if (candidates.length > 0) {
                                const dest = candidates[Math.floor(Math.random() * candidates.length)];
                                if (this.particles) {
                                    const cs = this.canvas.width / size;
                                    this.particles.burst((enemy.x + 0.5) * cs, (enemy.y + 0.5) * cs, '#c084fc', 18);
                                    this.particles.ring((dest.x + 0.5) * cs, (dest.y + 0.5) * cs, '#c084fc', 28);
                                }
                                audio.playPortalWarp();
                                enemy.x = dest.x;
                                enemy.y = dest.y;
                            }
                        }
                    }

                    // 11. Stealth Specter Cloaked Stalker
                    if (enemy.type === 'stealth_specter' && !enemy.isEgg && !enemy.isVaporized) {
                        enemy.stepTimer = (enemy.stepTimer || 0) + 1;
                        if (enemy.stepTimer % 2 === 0) {
                            const dx = Math.sign(this.lolo.x - enemy.x);
                            const dy = Math.sign(this.lolo.y - enemy.y);
                            let nx = enemy.x + dx;
                            let ny = enemy.y;
                            if (dx !== 0 && this.isEnemyPassable(nx, ny, enemy)) {
                                enemy.x = nx;
                            } else if (dy !== 0) {
                                ny = enemy.y + dy;
                                if (this.isEnemyPassable(enemy.x, ny, enemy)) enemy.y = ny;
                            }
                        }

                        // Environmental Reveals
                        const curT = this.grid[enemy.y] && this.grid[enemy.y][enemy.x];
                        if (curT === TILE_WATER || curT === TILE_LAVA) {
                            enemy.revealedTimer = 120;
                            if (this.fluid) this.fluid.disturb(enemy.x, enemy.y, 2.0);
                        }
                        if (curT === TILE_SLIME) {
                            enemy.revealedTimer = 120;
                            if (this.particles) {
                                const cs = this.canvas.width / size;
                                this.particles.floatingText((enemy.x + 0.5) * cs, enemy.y * cs, 'FOOTPRINT', '#84cc16');
                            }
                        }

                        if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                            this.killLolo(enemy);
                            return;
                        }
                    }

                    // 12. Enemy Raft Hijacking: Almas and Skulls can step onto floating eggs in water
                    if ((enemy.type === 'alma' || (enemy.type === 'skull' && remainingHearts === 0)) && !enemy.isEgg && !enemy.isVaporized) {
                        for (let d of [{dx:0,dy:1},{dx:0,dy:-1},{dx:1,dy:0},{dx:-1,dy:0}]) {
                            const wx = enemy.x + d.dx;
                            const wy = enemy.y + d.dy;
                            if (wx >= 1 && wx < size - 1 && wy >= 1 && wy < size - 1) {
                                if (this.grid[wy][wx] === TILE_WATER) {
                                    const raftEgg = this.enemies.find(e => e.isEgg && e.x === wx && e.y === wy);
                                    if (raftEgg && (this.lolo.x === wx || this.lolo.y === wy)) {
                                        // Enemy hijacks the raft!
                                        enemy.x = wx;
                                        enemy.y = wy;
                                        if (this.particles) {
                                            const cs = this.canvas.width / size;
                                            this.particles.floatingText((wx + 0.5) * cs, wy * cs, 'RAFT HIJACKED', '#ef4444');
                                        }
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }

                this.checkEnemyLineOfSight();
            }

            checkEnemyLineOfSight() {
                if (this.isEditorMode || this.isSimulatingInEditor) return;
                const remainingHearts = this.countRemainingHearts();
                const boardSize = (this.grid && this.grid.length) || GRID_SIZE;

                // Clear electrified water set before re-calculating active arcs
                if (this.electrifiedWater) this.electrifiedWater.clear();

                for (let enemy of this.enemies) {
                    if (enemy.isEgg || enemy.isVaporized) continue;
                    if (enemy.type === 'snake' || enemy.type === 'hopper' || enemy.type === 'leeper') continue;

                    // Contact kill for active deadly chasers (Alma and awakened Skulls)
                    if ((enemy.type === 'skull' && remainingHearts === 0) || enemy.type === 'alma') {
                        if (enemy.x === this.lolo.x && enemy.y === this.lolo.y) {
                            this.killLolo(enemy);
                            return;
                        }
                    }

                    // Multi-Directional Shooting & Laser Threats (1-8 Directions)
                    let dirs = [];
                    if (enemy.type === 'gol') {
                        if (remainingHearts === 0) {
                            dirs = getEnemyDirectionVectors(enemy);
                        }
                    } else {
                        dirs = getEnemyDirectionVectors(enemy);
                    }

                    for (let initD of dirs) {
                        let curX = enemy.x;
                        let curY = enemy.y;
                        let curDx = initD.dx;
                        let curDy = initD.dy;
                        let maxReflections = 4;

                        while (maxReflections >= 0) {
                            maxReflections--;
                            let cx = curX + curDx;
                            let cy = curY + curDy;
                            let px = curX;
                            let py = curY;
                            let deflected = false;
                            let terminated = false;

                            while (cx >= 0 && cx < boardSize && cy >= 0 && cy < boardSize) {
                                // Sealed diagonal corner check
                                if (curDx !== 0 && curDy !== 0) {
                                    if (isSealedDiagonalCorner(px, py, curDx, curDy, this.grid, this.blocks, this.enemies, null)) {
                                        terminated = true;
                                        break;
                                    }
                                }

                                if (cx === this.lolo.x && cy === this.lolo.y) {
                                    this.killLolo(enemy);
                                    return;
                                }

                                const tile = this.grid[cy][cx];

                                // Tesla Sentinel electrifies water moats!
                                if (enemy.type === 'tesla_sentinel' && tile === TILE_WATER) {
                                    if (this.electrifiedWater) {
                                        this.electrifiedWater.add(`${cx},${cy}`);
                                        // Also electrify adjacent water tiles
                                        for (let wd of [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]) {
                                            const ax = cx + wd.dx;
                                            const ay = cy + wd.dy;
                                            if (ax >= 0 && ax < boardSize && ay >= 0 && ay < boardSize && this.grid[ay][ax] === TILE_WATER) {
                                                this.electrifiedWater.add(`${ax},${ay}`);
                                            }
                                        }
                                    }
                                    terminated = true;
                                    break;
                                }

                                // Stealth Specter revealed when crossing laser rays
                                const specter = this.getEnemyAt(cx, cy);
                                if (specter && specter.type === 'stealth_specter') {
                                    specter.revealedTimer = 120;
                                }

                                if (tile === TILE_WALL || tile === TILE_TREE || tile === TILE_WATER || tile === TILE_LAVA || tile === TILE_CRACKED_WALL || tile === TILE_CHEST_CLOSED || tile === TILE_CHEST_OPENED || tile === TILE_DOOR_CLOSED) {
                                    terminated = true;
                                    break;
                                }

                                const block = this.getBlockAt(cx, cy);
                                if (block) {
                                    if (block.type === BLOCK_HOLO) {
                                        // Laser passes straight through holo-phasing barriers!
                                    } else if (block.type === BLOCK_REFLECTOR) {
                                        const rReflect = computeLaserReflection(curDx, curDy, block.dir || 'up_right');
                                        curX = cx;
                                        curY = cy;
                                        curDx = rReflect.dx;
                                        curDy = rReflect.dy;
                                        deflected = true;
                                        break;
                                    } else {
                                        terminated = true;
                                        break;
                                    }
                                }

                                const otherEnemy = this.getEnemyAt(cx, cy);
                                if (otherEnemy && otherEnemy !== enemy) {
                                    terminated = true;
                                    break;
                                }

                                px = cx;
                                py = cy;
                                cx += curDx;
                                cy += curDy;
                            }

                            if (terminated || !deflected) break;
                        }
                    }
                }
            }

            drawMedusaBeams(ctx, size) {
                this.drawEnemyAimBeams(ctx, size);
            }

            drawEnemyAimBeams(ctx, size) {
                const remainingHearts = this.countRemainingHearts();
                const boardSize = (this.grid && this.grid.length) || GRID_SIZE;

                for (let enemy of this.enemies) {
                    if (enemy.isEgg || enemy.isVaporized) continue;

                    let dirs = [];
                    if (enemy.type === 'gol') {
                        if (remainingHearts === 0) dirs = getEnemyDirectionVectors(enemy);
                    } else {
                        dirs = getEnemyDirectionVectors(enemy);
                    }

                    for (let initD of dirs) {
                        let curX = enemy.x;
                        let curY = enemy.y;
                        let curDx = initD.dx;
                        let curDy = initD.dy;
                        let maxReflections = 4;
                        let step = 0;

                        while (maxReflections >= 0) {
                            maxReflections--;
                            let startSegX = curX;
                            let startSegY = curY;
                            let cx = curX + curDx;
                            let cy = curY + curDy;
                            let px = curX;
                            let py = curY;
                            let deflected = false;
                            let terminated = false;
                            let segEndX = startSegX;
                            let segEndY = startSegY;

                            while (cx >= 0 && cx < boardSize && cy >= 0 && cy < boardSize) {
                                // Sealed diagonal corner check
                                if (curDx !== 0 && curDy !== 0) {
                                    if (isSealedDiagonalCorner(px, py, curDx, curDy, this.grid, this.blocks, this.enemies, null)) {
                                        terminated = true;
                                        break;
                                    }
                                }

                                const tile = this.grid[cy][cx];
                                if (tile === TILE_WALL || tile === TILE_TREE || tile === TILE_WATER || tile === TILE_LAVA || tile === TILE_CRACKED_WALL || tile === TILE_CHEST_CLOSED || tile === TILE_CHEST_OPENED || tile === TILE_DOOR_CLOSED) {
                                    segEndX = cx;
                                    segEndY = cy;
                                    terminated = true;
                                    break;
                                }

                                const block = this.getBlockAt(cx, cy);
                                if (block) {
                                    if (block.type === BLOCK_HOLO) {
                                        // Laser passes through holo
                                    } else if (block.type === BLOCK_REFLECTOR) {
                                        segEndX = cx;
                                        segEndY = cy;
                                        const rReflect = computeLaserReflection(curDx, curDy, block.dir || 'up_right');
                                        curX = cx;
                                        curY = cy;
                                        curDx = rReflect.dx;
                                        curDy = rReflect.dy;
                                        deflected = true;
                                        if (typeof achievements !== 'undefined' && achievements) {
                                            achievements.unlock('laser_weaver');
                                            if (maxReflections <= 2) achievements.unlock('laser_multi');
                                        }
                                        break;
                                    } else {
                                        segEndX = cx;
                                        segEndY = cy;
                                        terminated = true;
                                        break;
                                    }
                                }

                                const otherEnemy = this.getEnemyAt(cx, cy);
                                if (otherEnemy && (otherEnemy.x !== enemy.x || otherEnemy.y !== enemy.y)) {
                                    segEndX = cx;
                                    segEndY = cy;
                                    terminated = true;
                                    break;
                                }

                                segEndX = cx;
                                segEndY = cy;
                                px = cx;
                                py = cy;
                                cx += curDx;
                                cy += curDy;
                                step++;
                            }

                            // Render laser segment with distinct archetype telegraphing
                            ctx.save();
                            const isGol = enemy.type === 'gol';
                            const isDiag = (curDx !== 0 && curDy !== 0);

                            let beamColor, coreColor, shadowClr;
                            if (isGol) {
                                beamColor = 'rgba(249, 115, 22, 0.55)';
                                coreColor = 'rgba(254, 240, 138, 0.95)';
                                shadowClr = '#f97316';
                            } else if (isDiag) {
                                beamColor = 'rgba(192, 132, 252, 0.65)';
                                coreColor = 'rgba(244, 114, 182, 0.95)';
                                shadowClr = '#c084fc';
                            } else {
                                beamColor = 'rgba(255, 0, 127, 0.48)';
                                coreColor = 'rgba(0, 240, 255, 0.92)';
                                shadowClr = '#ff007f';
                            }

                            const pulse = Math.sin(this.animTick * 0.2 - step * 0.5);

                            if (startSegX !== segEndX || startSegY !== segEndY) {
                                // Outer laser glow
                                ctx.shadowColor = shadowClr;
                                ctx.shadowBlur = isDiag ? 14 : 10;
                                ctx.strokeStyle = beamColor;
                                ctx.lineWidth = (isDiag ? 3.5 : 3) + pulse * 1.5;
                                ctx.beginPath();
                                ctx.moveTo((startSegX + 0.5) * size, (startSegY + 0.5) * size);
                                ctx.lineTo((segEndX + 0.5) * size, (segEndY + 0.5) * size);
                                ctx.stroke();

                                // Inner laser core beam
                                ctx.strokeStyle = coreColor;
                                ctx.lineWidth = isDiag ? 1.5 : 1.2;
                                ctx.setLineDash(isDiag ? [6, 4] : [4, 6]);
                                ctx.lineDashOffset = -this.animTick * 0.6;
                                ctx.stroke();
                            }

                            // Directional Muzzle Threat Node (clearly telegraphs firing vector even if blocked point-blank)
                            ctx.fillStyle = isDiag ? '#f0abfc' : (isGol ? '#fde047' : '#00f0ff');
                            ctx.shadowColor = ctx.fillStyle;
                            ctx.shadowBlur = 8;
                            ctx.beginPath();
                            ctx.arc((startSegX + 0.5 + curDx * 0.36) * size, (startSegY + 0.5 + curDy * 0.36) * size, isDiag ? 2.5 : 2, 0, Math.PI * 2);
                            ctx.fill();

                            if (deflected) {
                                // Prism refraction spark node
                                ctx.fillStyle = '#10b981';
                                ctx.shadowColor = '#10b981';
                                ctx.shadowBlur = 10;
                                ctx.beginPath();
                                ctx.arc((curX + 0.5) * size, (curY + 0.5) * size, 3.5, 0, Math.PI * 2);
                                ctx.fill();
                            }
                            ctx.restore();

                            if (terminated || !deflected) break;
                        }
                    }
                }

                // Render Electrified Water high-voltage arcs & ripples
                if (this.electrifiedWater && this.electrifiedWater.size > 0) {
                    ctx.save();
                    for (let posKey of this.electrifiedWater) {
                        const [wx, wy] = posKey.split(',').map(Number);
                        const ex = (wx + 0.5) * size;
                        const ey = (wy + 0.5) * size;
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 14;
                        ctx.strokeStyle = '#38bdf8';
                        ctx.lineWidth = 1.6;
                        ctx.beginPath();
                        const sparkPhase = (this.animTick * 0.25 + wx * 4 + wy * 6);
                        for (let sp = 0; sp < 4; sp++) {
                            const ang = sparkPhase + sp * Math.PI / 2;
                            const r = size * 0.36 + Math.sin(sparkPhase * 2 + sp) * 4;
                            ctx.moveTo(ex, ey);
                            ctx.lineTo(ex + Math.cos(ang) * r, ey + Math.sin(ang) * r);
                        }
                        ctx.stroke();
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                }
            }

            drawFuturisticTile(ctx, tile, x, y, size, r = null, c = null) {
                const cellR = (r !== null && r !== undefined) ? r : Math.floor((y + 1) / size);
                const cellC = (c !== null && c !== undefined) ? c : Math.floor((x + 1) / size);
                const cx = x + size / 2;
                const cy = y + size / 2;

                switch (tile) {
                    case TILE_FLOOR: {
                        // 1. Realistic Dark Carbon-Composite Ceramic Floor Tile
                        const floorGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        floorGrad.addColorStop(0, '#090e1a');
                        floorGrad.addColorStop(0.5, '#060a14');
                        floorGrad.addColorStop(1, '#04070e');
                        ctx.fillStyle = floorGrad;
                        ctx.fillRect(x, y, size, size);

                        // 2. Subtle Top-Left Ambient Bevel Light
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

                        // 3. Recessed Nano-Grid Seams
                        ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);

                        // 4. Animated Micro-Circuit Energy Pulse traveling along floor grid
                        const circuitPulse = Math.sin(this.animTick * 0.04 + cellR * 0.8 + cellC * 1.2);
                        if (circuitPulse > 0.72) {
                            const cAlpha = (circuitPulse - 0.72) * 2.8;
                            ctx.strokeStyle = `rgba(0, 240, 255, ${cAlpha * 0.4})`;
                            ctx.lineWidth = 1.2;
                            ctx.beginPath();
                            ctx.moveTo(x + 2, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, y + size - 2);
                            ctx.stroke();

                            // Flowing circuit spark node
                            ctx.fillStyle = `rgba(56, 189, 248, ${cAlpha * 0.8})`;
                            ctx.fillRect(cx - 1, cy - 1, 2, 2);
                        }

                        // 5. Micro Hex-Bolts with Specular Glints
                        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
                        ctx.fillRect(x + 3, y + 3, 1.5, 1.5);
                        ctx.fillRect(x + size - 4.5, y + 3, 1.5, 1.5);
                        ctx.fillRect(x + 3, y + size - 4.5, 1.5, 1.5);
                        ctx.fillRect(x + size - 4.5, y + size - 4.5, 1.5, 1.5);
                        break;
                    }

                    case TILE_WALL: {
                        // 1. 3D Volumetric Reinforced Titanium/Obsidian Blast Block Ground Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
                        ctx.fillRect(x + 2, y + 4, size - 2, size - 4);

                        // 2. Main Fortified Beveled Body
                        const wallGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        wallGrad.addColorStop(0, '#0f172a');
                        wallGrad.addColorStop(0.5, '#020617');
                        wallGrad.addColorStop(1, '#000000');
                        ctx.fillStyle = wallGrad;
                        ctx.fillRect(x, y, size, size);

                        // 3. Faceted Tech Geometric Plating
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
                        ctx.beginPath();
                        ctx.moveTo(x, y); ctx.lineTo(x + size, y); ctx.lineTo(x + size * 0.8, y + size * 0.2); ctx.lineTo(x + size * 0.2, y + size * 0.2);
                        ctx.fill();

                        ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
                        ctx.beginPath();
                        ctx.moveTo(x, y); ctx.lineTo(x + size * 0.2, y + size * 0.2); ctx.lineTo(x + size * 0.2, y + size * 0.8); ctx.lineTo(x, y + size);
                        ctx.fill();
                        
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
                        ctx.beginPath();
                        ctx.moveTo(x + size, y + size); ctx.lineTo(x + size, y); ctx.lineTo(x + size * 0.8, y + size * 0.2); ctx.lineTo(x + size * 0.8, y + size * 0.8);
                        ctx.fill();

                        // 4. Center Holographic Circuit Grid
                        ctx.save();
                        ctx.beginPath();
                        ctx.rect(x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6);
                        ctx.clip();

                        const cPulse = (this.animTick * 0.05 + cellR * 0.1 + cellC * 0.1) % 1;
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.strokeStyle = `rgba(56, 189, 248, ${0.1 + cPulse * 0.3})`;
                        ctx.lineWidth = 1;
                        
                        for(let i = 0; i <= size * 0.6; i += 6) {
                            ctx.beginPath();
                            ctx.moveTo(x + size * 0.2, y + size * 0.2 + i);
                            ctx.lineTo(x + size * 0.8, y + size * 0.2 + i);
                            ctx.stroke();
                            ctx.beginPath();
                            ctx.moveTo(x + size * 0.2 + i, y + size * 0.2);
                            ctx.lineTo(x + size * 0.2 + i, y + size * 0.8);
                            ctx.stroke();
                        }
                        ctx.restore();

                        // 5. Overcharged Neon Power Core
                        const corePulse = 0.5 + Math.sin(this.animTick * 0.1 + cellR + cellC) * 0.5;
                        ctx.globalCompositeOperation = 'lighter';
                        const coreGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.4);
                        coreGlow.addColorStop(0, `rgba(56, 189, 248, ${0.4 + corePulse * 0.4})`);
                        coreGlow.addColorStop(1, 'rgba(2, 132, 199, 0)');
                        ctx.fillStyle = coreGlow;
                        ctx.fillRect(x, y, size, size);

                        ctx.globalCompositeOperation = 'source-over';
                        
                        ctx.fillStyle = '#bae6fd';
                        ctx.shadowColor = '#38bdf8';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.arc(cx, cy, 2 + corePulse, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.shadowBlur = 0;
                        break;
                    }

                    case TILE_TREE: {
                        const boardSize = (this.grid && this.grid.length) ? this.grid.length : GRID_SIZE;
                        const hasTop = cellR > 0 && this.grid[cellR - 1] && this.grid[cellR - 1][cellC] === TILE_TREE;
                        const hasBot = cellR < boardSize - 1 && this.grid[cellR + 1] && this.grid[cellR + 1][cellC] === TILE_TREE;
                        const hasLeft = cellC > 0 && this.grid[cellR] && this.grid[cellR][cellC - 1] === TILE_TREE;
                        const hasRight = cellC < boardSize - 1 && this.grid[cellR] && this.grid[cellR][cellC + 1] === TILE_TREE;

                        ctx.fillStyle = '#060c18';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // Gentle natural multi-frequency wind sway
                        const sway = Math.sin(this.animTick * 0.04 + x * 0.08 + y * 0.05) * (size * 0.035);
                        const swaySecondary = Math.cos(this.animTick * 0.06 + y * 0.1) * (size * 0.02);
                        const tcx = cx + sway;
                        const tcy = cy;

                        // 1. Soft Ambient Ground Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.75)';
                        ctx.beginPath();
                        ctx.ellipse(cx, cy + size * 0.36, size * 0.42, size * 0.16, 0, 0, Math.PI * 2);
                        ctx.fill();

                        // 2. Seamless Hedge / Forest Canopy Interconnectors
                        if (hasTop || hasBot || hasLeft || hasRight) {
                            ctx.fillStyle = '#08331d';
                            if (hasTop) ctx.fillRect(cx - size * 0.32, y, size * 0.64, size * 0.52);
                            if (hasBot) ctx.fillRect(cx - size * 0.32, cy, size * 0.64, size * 0.52);
                            if (hasLeft) ctx.fillRect(x, cy - size * 0.32, size * 0.52, size * 0.64);
                            if (hasRight) ctx.fillRect(cx, cy - size * 0.32, size * 0.52, size * 0.64);

                            // Interconnector foliage highlight bridges
                            ctx.fillStyle = '#14532d';
                            if (hasTop) ctx.fillRect(cx - size * 0.22, y, size * 0.44, size * 0.45);
                            if (hasBot) ctx.fillRect(cx - size * 0.22, cy, size * 0.44, size * 0.45);
                            if (hasLeft) ctx.fillRect(x, cy - size * 0.22, size * 0.45, size * 0.44);
                            if (hasRight) ctx.fillRect(cx, cy - size * 0.22, size * 0.45, size * 0.44);
                        }

                        // 3. Hardwood Trunk & Root Flare Base
                        const trunkW = size * 0.22;
                        const trunkH = size * 0.38;
                        const trunkX = cx - trunkW / 2;
                        const trunkY = cy + size * 0.08;

                        // Roots flaring outward into soil
                        ctx.fillStyle = '#2b180d';
                        ctx.beginPath();
                        ctx.moveTo(trunkX - size * 0.1, trunkY + trunkH);
                        ctx.quadraticCurveTo(trunkX, trunkY + trunkH * 0.5, trunkX + trunkW * 0.2, trunkY);
                        ctx.lineTo(trunkX + trunkW * 0.8, trunkY);
                        ctx.quadraticCurveTo(trunkX + trunkW, trunkY + trunkH * 0.5, trunkX + trunkW + size * 0.1, trunkY + trunkH);
                        ctx.closePath();
                        ctx.fill();

                        // Main textured hardwood trunk
                        const trunkGrad = ctx.createLinearGradient(trunkX, 0, trunkX + trunkW, 0);
                        trunkGrad.addColorStop(0, '#22130a');
                        trunkGrad.addColorStop(0.35, '#4a2814');
                        trunkGrad.addColorStop(0.7, '#381e0f');
                        trunkGrad.addColorStop(1, '#1b0e07');
                        ctx.fillStyle = trunkGrad;
                        ctx.fillRect(trunkX, trunkY, trunkW, trunkH);

                        // Vertical bark texture grooves
                        ctx.strokeStyle = 'rgba(10, 5, 2, 0.6)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(trunkX + trunkW * 0.32, trunkY);
                        ctx.lineTo(trunkX + trunkW * 0.28, trunkY + trunkH);
                        ctx.moveTo(trunkX + trunkW * 0.68, trunkY);
                        ctx.lineTo(trunkX + trunkW * 0.72, trunkY + trunkH);
                        ctx.stroke();

                        // 4. Volumetric Organic Canopy (Layered Multi-Lobe Foliage)
                        ctx.fillStyle = '#062816';
                        ctx.beginPath();
                        ctx.arc(tcx, tcy - size * 0.04, size * 0.44, 0, Math.PI * 2);
                        ctx.fill();

                        // Leaf cluster definitions (offset organic lobes)
                        const clusters = [
                            { dx: -size * 0.18, dy: size * 0.06, r: size * 0.24, color1: '#0e4425', color2: '#166534', hi: '#22c55e' },
                            { dx: size * 0.18, dy: size * 0.06, r: size * 0.24, color1: '#0e4425', color2: '#166534', hi: '#22c55e' },
                            { dx: -size * 0.16, dy: -size * 0.14, r: size * 0.26, color1: '#14532d', color2: '#15803d', hi: '#4ade80' },
                            { dx: size * 0.16, dy: -size * 0.14, r: size * 0.26, color1: '#14532d', color2: '#15803d', hi: '#4ade80' },
                            { dx: 0, dy: -size * 0.22, r: size * 0.28, color1: '#166534', color2: '#22c55e', hi: '#86efac' },
                            { dx: 0, dy: -size * 0.02, r: size * 0.30, color1: '#15803d', color2: '#22c55e', hi: '#bbf7d0' }
                        ];

                        // Render each volumetric leaf lobe with spherical lighting
                        for (let i = 0; i < clusters.length; i++) {
                            const c = clusters[i];
                            const lx = tcx + c.dx + (i % 2 === 0 ? swaySecondary : -swaySecondary);
                            const ly = tcy + c.dy;

                            // Lobe drop shadow
                            ctx.fillStyle = 'rgba(3, 20, 10, 0.45)';
                            ctx.beginPath();
                            ctx.arc(lx, ly + 2, c.r, 0, Math.PI * 2);
                            ctx.fill();

                            // Spherical top-lit foliage gradient
                            const lobeGrad = ctx.createRadialGradient(lx - c.r * 0.3, ly - c.r * 0.35, c.r * 0.1, lx, ly, c.r);
                            lobeGrad.addColorStop(0, c.hi);
                            lobeGrad.addColorStop(0.35, c.color2);
                            lobeGrad.addColorStop(1, c.color1);

                            ctx.fillStyle = lobeGrad;
                            ctx.beginPath();
                            ctx.arc(lx, ly, c.r, 0, Math.PI * 2);
                            ctx.fill();

                            // Micro-leaf contour scalloping on upper clusters
                            ctx.strokeStyle = 'rgba(74, 222, 128, 0.25)';
                            ctx.lineWidth = 1;
                            ctx.beginPath();
                            ctx.arc(lx - c.r * 0.2, ly - c.r * 0.2, c.r * 0.55, -Math.PI * 0.8, -Math.PI * 0.1);
                            ctx.stroke();
                        }

                        // 5. Ambient Bioluminescent Canopy Sparkles
                        const pollenBob = Math.sin(this.animTick * 0.08 + x) * 1.5;
                        ctx.fillStyle = 'rgba(187, 247, 208, 0.85)';
                        ctx.beginPath();
                        ctx.arc(tcx - size * 0.08, tcy - size * 0.26 + pollenBob, 2, 0, Math.PI * 2);
                        ctx.arc(tcx + size * 0.1, tcy - size * 0.18 - pollenBob, 1.5, 0, Math.PI * 2);
                        ctx.arc(tcx - size * 0.14, tcy - size * 0.06 + pollenBob, 1.5, 0, Math.PI * 2);
                        ctx.fill();

                        // Soft top-canopy glow rim
                        ctx.strokeStyle = 'rgba(134, 239, 172, 0.45)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.arc(tcx, tcy - size * 0.22, size * 0.26, -Math.PI * 0.85, -Math.PI * 0.15);
                        ctx.stroke();

                        ctx.restore();
                        break;
                    }

                    case TILE_WATER: {
                        const boardSize = (this.grid && this.grid.length) ? this.grid.length : GRID_SIZE;
                        const hasTop = cellR > 0 && this.grid[cellR - 1] && this.grid[cellR - 1][cellC] === TILE_WATER;
                        const hasBot = cellR < boardSize - 1 && this.grid[cellR + 1] && this.grid[cellR + 1][cellC] === TILE_WATER;
                        const hasLeft = cellC > 0 && this.grid[cellR] && this.grid[cellR][cellC - 1] === TILE_WATER;
                        const hasRight = cellC < boardSize - 1 && this.grid[cellR] && this.grid[cellR][cellC + 1] === TILE_WATER;

                        ctx.save();
                        // 1. Deep Oceanic Abyss Bed Gradient
                        const bedGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.75);
                        bedGrad.addColorStop(0, '#0a4f78');
                        bedGrad.addColorStop(0.4, '#042f4b');
                        bedGrad.addColorStop(0.8, '#02182b');
                        bedGrad.addColorStop(1, '#010c17');
                        ctx.fillStyle = bedGrad;
                        ctx.fillRect(x, y, size, size);

                        const wTick = this.animTick * 0.04;
                        const wavePhase = (x * 0.12) + (y * 0.09);

                        // 2. Rising Micro-Bubbles
                        for (let b = 0; b < 2; b++) {
                            const bSeed = (x * 7 + y * 13 + b * 19);
                            const bYOffset = (wTick * 15 + bSeed) % size;
                            const bXOffset = size * 0.25 + (bSeed % Math.floor(size * 0.5)) + Math.sin(wTick * 2 + b) * 2;
                            ctx.fillStyle = 'rgba(186, 230, 253, 0.4)';
                            ctx.beginPath();
                            ctx.arc(x + bXOffset, y + size - bYOffset, 1.2, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        // 3. Fluid Multi-Frequency Caustic Wave Nets
                        const wave1 = Math.sin(wTick * 1.8 + wavePhase) * (size * 0.09);
                        const wave2 = Math.cos(wTick * 1.4 - wavePhase) * (size * 0.09);
                        const wave3 = Math.sin(wTick * 2.2 + (x * 0.15)) * (size * 0.06);

                        // Primary Caustic Light Ribbons
                        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 8;
                        ctx.lineWidth = 1.8;
                        ctx.beginPath();
                        ctx.moveTo(x + size * 0.15 + wave1, y + size * 0.3 + wave2);
                        ctx.bezierCurveTo(cx - wave2, cy - size * 0.2 + wave1, cx + wave1, cy + size * 0.2 - wave2, x + size * 0.85 + wave1, y + size * 0.35 + wave2);
                        ctx.moveTo(x + size * 0.15 - wave2, y + size * 0.7 - wave1);
                        ctx.bezierCurveTo(cx + wave1, cy + size * 0.25 - wave2, cx - wave2, cy - size * 0.15 + wave1, x + size * 0.85 - wave2, y + size * 0.65 - wave1);
                        ctx.stroke();

                        // Secondary Micro-Ripple Network
                        ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
                        ctx.lineWidth = 1.0;
                        ctx.beginPath();
                        ctx.moveTo(x + size * 0.3 + wave3, y + size * 0.5 - wave1);
                        ctx.quadraticCurveTo(cx + wave2, cy + wave3, x + size * 0.7 - wave3, y + size * 0.5 + wave1);
                        ctx.stroke();

                        // 4. Shoreline Wetness, Ambient Shading & Dynamic Foamy Wave Crests
                        const foamLap = Math.sin(wTick * 2.5 + wavePhase) * 1.5;
                        ctx.shadowBlur = 0;

                        // Deep shoreline drop shadow
                        ctx.fillStyle = 'rgba(1, 10, 20, 0.5)';
                        if (!hasTop) ctx.fillRect(x, y, size, 3);
                        if (!hasBot) ctx.fillRect(x, y + size - 3, size, 3);
                        if (!hasLeft) ctx.fillRect(x, y, 3, size);
                        if (!hasRight) ctx.fillRect(x + size - 3, y, 3, size);

                        // Cyan Shoreline Foam Lapping Crests
                        ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
                        ctx.lineWidth = 1.5;
                        if (!hasTop) {
                            ctx.beginPath();
                            ctx.moveTo(x, y + 2 + foamLap);
                            ctx.lineTo(x + size, y + 2 + foamLap);
                            ctx.stroke();
                        }
                        if (!hasBot) {
                            ctx.beginPath();
                            ctx.moveTo(x, y + size - 2 - foamLap);
                            ctx.lineTo(x + size, y + size - 2 - foamLap);
                            ctx.stroke();
                        }
                        if (!hasLeft) {
                            ctx.beginPath();
                            ctx.moveTo(x + 2 + foamLap, y);
                            ctx.lineTo(x + 2 + foamLap, y + size);
                            ctx.stroke();
                        }
                        if (!hasRight) {
                            ctx.beginPath();
                            ctx.moveTo(x + size - 2 - foamLap, y);
                            ctx.lineTo(x + size - 2 - foamLap, y + size);
                            ctx.stroke();
                        }

                        // 5. Specular Sunlight Sparkle Glints
                        const glintX1 = cx + Math.sin(wTick * 2.5 + x * 0.5) * (size * 0.28);
                        const glintY1 = cy + Math.cos(wTick * 2.1 + y * 0.5) * (size * 0.28);
                        const glintX2 = cx + Math.cos(wTick * 1.7 + y * 0.3) * (size * 0.2);
                        const glintY2 = cy + Math.sin(wTick * 1.9 + x * 0.3) * (size * 0.2);

                        ctx.fillStyle = '#ffffff';
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 10;
                        ctx.beginPath();
                        ctx.arc(glintX1, glintY1, 1.8, 0, Math.PI * 2);
                        ctx.arc(glintX2, glintY2, 1.2, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_GRASS: {
                        ctx.save();

                        // 1. Dark Fertile Loam Base Soil
                        const soilGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        soilGrad.addColorStop(0, '#061a10');
                        soilGrad.addColorStop(0.5, '#04120a');
                        soilGrad.addColorStop(1, '#020a06');
                        ctx.fillStyle = soilGrad;
                        ctx.fillRect(x, y, size, size);

                        // Organic soil substrate flecks
                        ctx.fillStyle = 'rgba(20, 83, 45, 0.25)';
                        ctx.fillRect(x + 3, y + 4, 2, 2);
                        ctx.fillRect(x + size - 5, y + 6, 2, 2);
                        ctx.fillRect(x + 6, y + size - 6, 2, 2);
                        ctx.fillRect(x + size - 8, y + size - 5, 2, 2);

                        // 2. Dynamic Synchronized Wind Gust Physics Wave
                        const windWave = Math.sin(this.animTick * 0.04 + cellR * 0.45 + cellC * 0.65);
                        const windBend = windWave * (size * 0.09);
                        const windBendSecondary = Math.cos(this.animTick * 0.06 + cellR * 0.3) * (size * 0.05);

                        // 3. Multi-Cluster Volumetric Blade Tufts
                        const tuftLocations = [
                            { bx: cx - size * 0.22, by: cy + size * 0.18, scale: 0.85 },
                            { bx: cx + size * 0.20, by: cy + size * 0.22, scale: 0.90 },
                            { bx: cx - size * 0.04, by: cy - size * 0.12, scale: 1.05 },
                            { bx: cx + size * 0.26, by: cy - size * 0.16, scale: 0.75 }
                        ];

                        tuftLocations.forEach((tuft, tIdx) => {
                            const { bx, by, scale } = tuft;
                            const tBend = windBend * scale + (tIdx % 2 === 0 ? windBendSecondary : -windBendSecondary);

                            // Undergrowth Base Shadow
                            ctx.fillStyle = 'rgba(2, 20, 10, 0.6)';
                            ctx.beginPath();
                            ctx.ellipse(bx, by + 1, size * 0.18 * scale, size * 0.06 * scale, 0, 0, Math.PI * 2);
                            ctx.fill();

                            // Layer 1: Dark Deep Green Background Blades
                            ctx.strokeStyle = '#14532d';
                            ctx.lineWidth = 1.8 * scale;
                            ctx.beginPath();
                            ctx.moveTo(bx - 4 * scale, by); ctx.quadraticCurveTo(bx - 7 * scale + tBend, by - 8 * scale, bx - 9 * scale + tBend * 1.3, by - 12 * scale);
                            ctx.moveTo(bx + 4 * scale, by); ctx.quadraticCurveTo(bx + 7 * scale + tBend, by - 8 * scale, bx + 9 * scale + tBend * 1.3, by - 11 * scale);
                            ctx.stroke();

                            // Layer 2: Vibrant Emerald Midground Blades
                            ctx.strokeStyle = '#16a34a';
                            ctx.lineWidth = 1.4 * scale;
                            ctx.beginPath();
                            ctx.moveTo(bx - 2 * scale, by); ctx.quadraticCurveTo(bx - 3 * scale + tBend, by - 9 * scale, bx - 4 * scale + tBend * 1.2, by - 14 * scale);
                            ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + tBend * 0.5, by - 10 * scale, bx + tBend * 1.1, by - 16 * scale);
                            ctx.moveTo(bx + 2 * scale, by); ctx.quadraticCurveTo(bx + 3 * scale + tBend, by - 9 * scale, bx + 5 * scale + tBend * 1.2, by - 13 * scale);
                            ctx.stroke();

                            // Layer 3: Sunlit Chartreuse Foreground Blade Highlights
                            ctx.strokeStyle = '#4ade80';
                            ctx.lineWidth = 1.0 * scale;
                            ctx.beginPath();
                            ctx.moveTo(bx - 1 * scale, by - 2 * scale); ctx.quadraticCurveTo(bx - 2 * scale + tBend, by - 9 * scale, bx - 3 * scale + tBend * 1.2, by - 13 * scale);
                            ctx.moveTo(bx + 1 * scale, by - 2 * scale); ctx.quadraticCurveTo(bx + 1 * scale + tBend * 0.6, by - 10 * scale, bx + tBend * 1.1, by - 15 * scale);
                            ctx.stroke();

                            // Glowing Tip Dewdrops
                            if (tIdx === 2 || tIdx === 0) {
                                const dewGlint = 0.5 + Math.sin(this.animTick * 0.1 + tIdx * 2) * 0.4;
                                ctx.fillStyle = `rgba(187, 247, 208, ${dewGlint})`;
                                ctx.beginPath();
                                ctx.arc(bx + tBend * 1.1, by - 16 * scale, 1.2, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        });

                        // 4. Subtle Wild Meadow Flower Accent
                        const flowerX = cx - size * 0.28;
                        const flowerY = cy - size * 0.22;
                        ctx.fillStyle = 'rgba(244, 114, 182, 0.75)';
                        ctx.beginPath();
                        ctx.arc(flowerX, flowerY, 1.8, 0, Math.PI * 2);
                        ctx.arc(flowerX + 2.5, flowerY, 1.8, 0, Math.PI * 2);
                        ctx.arc(flowerX + 1.2, flowerY - 2.2, 1.8, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.fillStyle = '#fef08a';
                        ctx.beginPath();
                        ctx.arc(flowerX + 1.2, flowerY - 0.7, 1.2, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_DIRT: {
                        ctx.save();
                        // Worn Dirt Pathway
                        const dirtGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        dirtGrad.addColorStop(0, '#3f2a14');
                        dirtGrad.addColorStop(0.5, '#352210');
                        dirtGrad.addColorStop(1, '#2c1c0c');
                        ctx.fillStyle = dirtGrad;
                        ctx.fillRect(x, y, size, size);

                        // Texture flecks
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                        ctx.fillRect(x + size * 0.2, y + size * 0.3, 2, 2);
                        ctx.fillRect(x + size * 0.7, y + size * 0.2, 1.5, 1.5);
                        ctx.fillRect(x + size * 0.4, y + size * 0.7, 2, 2);
                        ctx.fillRect(x + size * 0.8, y + size * 0.8, 1.5, 1.5);

                        // Subtle pathway wear in center
                        const wearGrad = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.5);
                        wearGrad.addColorStop(0, 'rgba(120, 80, 40, 0.15)');
                        wearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = wearGrad;
                        ctx.fillRect(x, y, size, size);

                        ctx.restore();
                        break;
                    }
                    
                    case TILE_WOOD_FLOOR: {
                        ctx.save();
                        ctx.fillStyle = '#4a2f18';
                        ctx.fillRect(x, y, size, size);
                        
                        ctx.strokeStyle = '#2d1b0d';
                        ctx.lineWidth = 1;
                        // Wood planks
                        const plankCount = 4;
                        const plankW = size / plankCount;
                        for (let i = 0; i < plankCount; i++) {
                            const px = x + i * plankW;
                            ctx.beginPath();
                            ctx.moveTo(px, y);
                            ctx.lineTo(px, y + size);
                            ctx.stroke();
                            
                            // Nails
                            ctx.fillStyle = '#1a0f07';
                            ctx.beginPath();
                            ctx.arc(px + plankW / 2, y + 4, 1, 0, Math.PI * 2);
                            ctx.arc(px + plankW / 2, y + size - 4, 1, 0, Math.PI * 2);
                            ctx.fill();
                            
                            // Subtle grain
                            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
                            ctx.beginPath();
                            ctx.moveTo(px + plankW * 0.3, y + 2);
                            ctx.lineTo(px + plankW * 0.3, y + size - 2);
                            ctx.moveTo(px + plankW * 0.7, y + 2);
                            ctx.lineTo(px + plankW * 0.7, y + size - 2);
                            ctx.stroke();
                        }
                        ctx.restore();
                        break;
                    }
                    
                    case TILE_GRAVEL: {
                        ctx.save();
                        // Base stone color
                        ctx.fillStyle = '#475569';
                        ctx.fillRect(x, y, size, size);
                        
                        // Render lots of little stones
                        const randomSeed = (cellR * 13 + cellC * 17);
                        for(let i = 0; i < 20; i++) {
                            const rx = x + 2 + ((randomSeed * (i+1) * 3) % (size - 4));
                            const ry = y + 2 + ((randomSeed * (i+2) * 7) % (size - 4));
                            const rSize = 1 + ((randomSeed * i) % 2.5);
                            
                            // Stone highlight and shadow
                            ctx.fillStyle = (i % 3 === 0) ? '#64748b' : (i % 2 === 0 ? '#334155' : '#1e293b');
                            ctx.beginPath();
                            ctx.arc(rx, ry, rSize, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        ctx.restore();
                        break;
                    }

                    case TILE_SAND: {
                        // Realistic Warm Wind-Swept Dune Sand
                        const sandGrad = ctx.createLinearGradient(x, y, x, y + size);
                        sandGrad.addColorStop(0, '#261e0c');
                        sandGrad.addColorStop(0.5, '#1e1608');
                        sandGrad.addColorStop(1, '#171105');
                        ctx.fillStyle = sandGrad;
                        ctx.fillRect(x, y, size, size);

                        // Curved Sand Dune Ripple Ridges
                        ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + 2, cy - size * 0.15);
                        ctx.quadraticCurveTo(cx, cy - size * 0.28, x + size - 2, cy - size * 0.15);
                        ctx.moveTo(x + 2, cy + size * 0.2);
                        ctx.quadraticCurveTo(cx, cy + size * 0.08, x + size - 2, cy + size * 0.2);
                        ctx.stroke();

                        // Sparkling Quartz Sand Grains with dynamic twinkle
                        const sGlint = (this.animTick % 60 < 30) ? 0.7 : 0.35;
                        ctx.fillStyle = `rgba(254, 240, 138, ${sGlint})`;
                        ctx.fillRect(cx - 4, cy - 3, 1.5, 1.5);
                        ctx.fillRect(cx + 5, cy + 4, 1.5, 1.5);
                        break;
                    }

                    case TILE_LAVA: {
                        ctx.save();
                        // 1. Deep Basalt Magma Bed Gradient with Convection Heating
                        const lTick = this.animTick * 0.04;
                        const lPhase = (cellC * 0.4) + (cellR * 0.35);
                        const magmaGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.7);
                        magmaGrad.addColorStop(0, '#fef08a'); // Superheated incandescent core
                        magmaGrad.addColorStop(0.25, '#f97316'); // Radiant orange lava
                        magmaGrad.addColorStop(0.65, '#dc2626'); // Molten red
                        magmaGrad.addColorStop(0.9, '#450a0a');  // Cooling basalt crust
                        magmaGrad.addColorStop(1, '#1c0505');
                        ctx.fillStyle = magmaGrad;
                        ctx.fillRect(x, y, size, size);

                        // 2. Convection Heat Wave Currents
                        const heatWave1 = Math.sin(lTick * 2.2 + lPhase) * (size * 0.08);
                        const heatWave2 = Math.cos(lTick * 1.6 - lPhase) * (size * 0.08);
                        ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
                        ctx.shadowColor = '#f97316';
                        ctx.shadowBlur = 10;
                        ctx.lineWidth = 1.6;
                        ctx.beginPath();
                        ctx.moveTo(x + 3, cy + heatWave1);
                        ctx.bezierCurveTo(cx - heatWave2, cy - size * 0.25, cx + heatWave1, cy + size * 0.25, x + size - 3, cy - heatWave2);
                        ctx.stroke();

                        // 3. Bubbling Magma Blisters with expansion & glow
                        for (let b = 0; b < 2; b++) {
                            const bPhase = (lTick * 2.5 + b * 2.1 + (cellC * 3 + cellR * 5)) % Math.PI;
                            const bRad = Math.sin(bPhase) * (size * 0.14);
                            if (bRad > 0.5) {
                                const bx = cx + (b === 0 ? -size * 0.22 : size * 0.20) + Math.cos(lTick + b) * 2;
                                const by = cy + (b === 0 ? size * 0.15 : -size * 0.18);
                                ctx.fillStyle = '#fef08a';
                                ctx.shadowColor = '#f59e0b';
                                ctx.shadowBlur = 8;
                                ctx.beginPath();
                                ctx.arc(bx, by, bRad, 0, Math.PI * 2);
                                ctx.fill();
                                ctx.fillStyle = '#ffffff';
                                ctx.beginPath();
                                ctx.arc(bx - bRad * 0.3, by - bRad * 0.3, bRad * 0.35, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        }

                        // 4. Dark Cooling Basalt Border Crags
                        ctx.shadowBlur = 0;
                        ctx.strokeStyle = 'rgba(28, 5, 5, 0.85)';
                        ctx.lineWidth = 2.5;
                        ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);

                        // 5. Rising Ember Sparks
                        const emberY = (lTick * 22 + cellC * 7 + cellR * 11) % size;
                        const emberX = size * 0.3 + ((cellC * 13 + cellR * 17) % Math.floor(size * 0.4));
                        ctx.fillStyle = '#fef08a';
                        ctx.shadowColor = '#f97316';
                        ctx.shadowBlur = 6;
                        ctx.beginPath();
                        ctx.arc(x + emberX, y + size - emberY, 1.2, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_SLIME: {
                        ctx.save();
                        // 1. Viscous Toxic Nanite Sludge Basin
                        const sTick = this.animTick * 0.05;
                        const sPhase = cellR * 0.4 + cellC * 0.5;
                        const slimeGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.72);
                        slimeGrad.addColorStop(0, '#15803d'); // Glowing toxic green core
                        slimeGrad.addColorStop(0.4, '#166534');
                        slimeGrad.addColorStop(0.75, '#052e16');
                        slimeGrad.addColorStop(1, '#021a0d');
                        ctx.fillStyle = slimeGrad;
                        ctx.fillRect(x, y, size, size);

                        // 2. Sub-surface Bioluminescent Nanite Cells
                        const cellPulse = 0.5 + Math.sin(sTick * 2 + sPhase) * 0.35;
                        ctx.strokeStyle = `rgba(132, 204, 22, ${cellPulse})`;
                        ctx.shadowColor = '#84cc16';
                        ctx.shadowBlur = 8;
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.ellipse(cx, cy, size * 0.32, size * 0.24, Math.sin(sTick) * 0.2, 0, Math.PI * 2);
                        ctx.stroke();

                        // 3. Translucent Viscous Slime Blisters
                        const bSize = (Math.sin(sTick * 2.5 + sPhase) + 1) * 0.5;
                        const bx = cx + Math.cos(sPhase) * (size * 0.18);
                        const by = cy + Math.sin(sPhase) * (size * 0.18);
                        ctx.fillStyle = 'rgba(74, 222, 128, 0.7)';
                        ctx.beginPath();
                        ctx.arc(bx, by, size * 0.12 + bSize * 2, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(bx - 1.5, by - 1.5, 1.5, 0, Math.PI * 2);
                        ctx.fill();

                        // 4. Acidic Foam Boundary
                        ctx.shadowBlur = 0;
                        ctx.strokeStyle = 'rgba(132, 204, 22, 0.35)';
                        ctx.lineWidth = 1.0;
                        ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);

                        ctx.restore();
                        break;
                    }

                    case TILE_HIGH_GRASS: {
                        ctx.save();
                        // 1. Deep Rich Forest Loam Soil Bed
                        const soilGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        soilGrad.addColorStop(0, '#04170d');
                        soilGrad.addColorStop(0.5, '#020e07');
                        soilGrad.addColorStop(1, '#010804');
                        ctx.fillStyle = soilGrad;
                        ctx.fillRect(x, y, size, size);

                        // 2. Synchronized Wind Wave Dynamics
                        const windWave = Math.sin(this.animTick * 0.04 + cellR * 0.5 + cellC * 0.6);
                        const windBend = windWave * (size * 0.14);
                        const windSecondary = Math.cos(this.animTick * 0.06 + cellR * 0.35) * (size * 0.07);

                        // 3. Volumetric Three-Tier Dense Tall Reed Blades
                        const clusters = [
                            { ox: cx - size * 0.28, oy: y + size - 2, h: size * 0.88, scale: 0.9 },
                            { ox: cx - size * 0.08, oy: y + size - 1, h: size * 0.94, scale: 1.05 },
                            { ox: cx + size * 0.14, oy: y + size - 2, h: size * 0.90, scale: 0.95 },
                            { ox: cx + size * 0.30, oy: y + size - 1, h: size * 0.82, scale: 0.85 }
                        ];

                        clusters.forEach((c, idx) => {
                            const { ox, oy, h, scale } = c;
                            const bend = windBend * scale + (idx % 2 === 0 ? windSecondary : -windSecondary);

                            // Layer 1: Dark Deep Jungle Stalks
                            ctx.strokeStyle = '#064e3b';
                            ctx.lineWidth = 2.4 * scale;
                            ctx.beginPath();
                            ctx.moveTo(ox - 3, oy);
                            ctx.quadraticCurveTo(ox - 6 + bend * 0.6, oy - h * 0.5, ox - 10 + bend * 1.2, oy - h * 0.85);
                            ctx.moveTo(ox + 3, oy);
                            ctx.quadraticCurveTo(ox + 6 + bend * 0.6, oy - h * 0.5, ox + 9 + bend * 1.2, oy - h * 0.8);
                            ctx.stroke();

                            // Layer 2: Vibrant Jade Tall Reeds
                            ctx.strokeStyle = '#059669';
                            ctx.lineWidth = 1.8 * scale;
                            ctx.beginPath();
                            ctx.moveTo(ox - 1, oy);
                            ctx.quadraticCurveTo(ox + bend * 0.5, oy - h * 0.5, ox - 3 + bend * 1.1, oy - h * 0.95);
                            ctx.moveTo(ox + 1, oy);
                            ctx.quadraticCurveTo(ox + 3 + bend * 0.6, oy - h * 0.5, ox + 4 + bend * 1.15, oy - h * 0.9);
                            ctx.stroke();

                            // Layer 3: Sunlit Chartreuse Tips
                            ctx.strokeStyle = '#a3e635';
                            ctx.lineWidth = 1.2 * scale;
                            ctx.beginPath();
                            ctx.moveTo(ox, oy - h * 0.2);
                            ctx.quadraticCurveTo(ox + 1 + bend * 0.7, oy - h * 0.6, ox + bend * 1.25, oy - h);
                            ctx.stroke();

                            // Dewdrop glint at the tallest tip
                            if (idx === 1) {
                                const dew = 0.5 + Math.sin(this.animTick * 0.12) * 0.5;
                                ctx.fillStyle = `rgba(217, 249, 157, ${dew})`;
                                ctx.beginPath();
                                ctx.arc(ox + bend * 1.25, oy - h, 1.4, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        });

                        // 4. Floating Forest Spore Particles
                        const sporeBob = Math.sin(this.animTick * 0.08 + cellC * 2) * 2;
                        ctx.fillStyle = 'rgba(163, 230, 53, 0.75)';
                        ctx.beginPath();
                        ctx.arc(cx - size * 0.2, cy - size * 0.25 + sporeBob, 1.2, 0, Math.PI * 2);
                        ctx.arc(cx + size * 0.22, cy - size * 0.15 - sporeBob, 1.0, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_HEART:
                    case TILE_HEART_AMMO: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        const isAmmo = tile === TILE_HEART_AMMO;
                        const coreColor = isAmmo ? '#f43f5e' : '#f59e0b';
                        const glowColor = isAmmo ? '#fb7185' : '#fef08a';
                        
                        // Ultra-smooth floating animation
                        const hover = Math.sin(this.animTick * 0.05 + x + y) * (size * 0.12);
                        const hx = cx;
                        const hy = cy + hover - size * 0.05;

                        // Soft Ground Shadow
                        const shadowScale = 1 - hover / (size * 0.2);
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.8)';
                        ctx.beginPath();
                        ctx.ellipse(cx, y + size * 0.85, (size * 0.3) * shadowScale, (size * 0.1) * shadowScale, 0, 0, Math.PI * 2);
                        ctx.fill();

                        // Holographic Tech Pedestal
                        ctx.fillStyle = '#0f172a';
                        ctx.strokeStyle = coreColor;
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.ellipse(cx, y + size * 0.85, size * 0.25, size * 0.08, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();

                        ctx.globalCompositeOperation = 'lighter';
                        
                        // Pulsing Core Aura
                        const pulse = 0.6 + Math.sin(this.animTick * 0.1) * 0.4;
                        const auraGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, size * 0.6);
                        auraGrad.addColorStop(0, isAmmo ? `rgba(251, 113, 133, ${pulse * 0.6})` : `rgba(253, 230, 138, ${pulse * 0.6})`);
                        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = auraGrad;
                        ctx.beginPath();
                        ctx.arc(hx, hy, size * 0.6, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.globalCompositeOperation = 'source-over';

                        // Multi-Layered Rotating 3D Crystal
                        ctx.save();
                        ctx.translate(hx, hy);
                        ctx.rotate(this.animTick * 0.03);
                        
                        // Base Crystal Shape
                        const grad = ctx.createLinearGradient(-size*0.2, -size*0.3, size*0.2, size*0.3);
                        grad.addColorStop(0, '#ffffff');
                        grad.addColorStop(0.3, glowColor);
                        grad.addColorStop(0.7, coreColor);
                        grad.addColorStop(1, isAmmo ? '#881337' : '#78350f');
                        
                        ctx.shadowColor = glowColor;
                        ctx.shadowBlur = 15;
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.moveTo(0, -size * 0.28);
                        ctx.lineTo(size * 0.22, 0);
                        ctx.lineTo(0, size * 0.28);
                        ctx.lineTo(-size * 0.22, 0);
                        ctx.closePath();
                        ctx.fill();
                        
                        // Facet Highlights
                        ctx.shadowBlur = 0;
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                        ctx.beginPath();
                        ctx.moveTo(0, -size * 0.28);
                        ctx.lineTo(size * 0.22, 0);
                        ctx.lineTo(0, 0);
                        ctx.fill();
                        
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
                        ctx.beginPath();
                        ctx.moveTo(0, -size * 0.28);
                        ctx.lineTo(-size * 0.22, 0);
                        ctx.lineTo(0, 0);
                        ctx.fill();
                        
                        ctx.restore();

                        // Orbiting Energy Motes
                        ctx.globalCompositeOperation = 'lighter';
                        for(let i=0; i<3; i++) {
                            const angle = this.animTick * 0.08 + (i * Math.PI * 2 / 3);
                            const orbitX = hx + Math.cos(angle) * (size * 0.35);
                            const orbitY = hy + Math.sin(angle) * (size * 0.1) * Math.cos(this.animTick * 0.02);
                            
                            ctx.fillStyle = glowColor;
                            ctx.shadowColor = glowColor;
                            ctx.shadowBlur = 8;
                            ctx.beginPath();
                            ctx.arc(orbitX, orbitY, 1.5, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        // Ammo Specific Tech Details
                        if (isAmmo) {
                            ctx.globalCompositeOperation = 'source-over';
                            ctx.shadowBlur = 0;
                            ctx.fillStyle = '#0ea5e9';
                            ctx.fillRect(hx - 4, hy - size * 0.35, 2, 4);
                            ctx.fillRect(hx + 2, hy - size * 0.35, 2, 4);
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(hx - 3.5, hy - size * 0.37, 1, 1.5);
                            ctx.fillRect(hx + 2.5, hy - size * 0.37, 1, 1.5);
                        }
                        
                        ctx.restore();
                        break;
                    }

                    case TILE_CHEST_CLOSED: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // Advanced Ambient Ground Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
                        ctx.beginPath();
                        ctx.ellipse(cx, y + size * 0.85, size * 0.45, size * 0.15, 0, 0, Math.PI * 2);
                        ctx.fill();

                        // Titanium/Gold High-Tech Vault Body
                        const vaultGrad = ctx.createLinearGradient(x + 2, y + 4, x + size - 2, y + size - 4);
                        vaultGrad.addColorStop(0, '#f59e0b');
                        vaultGrad.addColorStop(0.3, '#d97706');
                        vaultGrad.addColorStop(0.6, '#92400e');
                        vaultGrad.addColorStop(1, '#451a03');
                        ctx.fillStyle = vaultGrad;
                        ctx.shadowColor = '#000';
                        ctx.shadowBlur = 4;
                        ctx.fillRect(x + 4, y + 6, size - 8, size - 12);
                        
                        // Cyber-Line Glowing Trim
                        ctx.shadowBlur = 0;
                        ctx.strokeStyle = '#fef08a';
                        ctx.lineWidth = 1.5;
                        ctx.strokeRect(x + 4, y + 6, size - 8, size - 12);

                        // Top Lid Bevel with Intense Sheen
                        const lidGrad = ctx.createLinearGradient(x + 4, y + 6, x + 4, y + 12);
                        lidGrad.addColorStop(0, '#fef08a');
                        lidGrad.addColorStop(1, '#d97706');
                        ctx.fillStyle = lidGrad;
                        ctx.fillRect(x + 4, y + 6, size - 8, 5);

                        // Heavy Corner Clamps
                        const clampOffsets = [[5, 7], [size - 8, 7], [5, size - 9], [size - 8, size - 9]];
                        clampOffsets.forEach(([bx, by]) => {
                            ctx.fillStyle = '#0f172a';
                            ctx.fillRect(x + bx - 1, y + by - 1, 4, 4);
                            ctx.fillStyle = '#38bdf8';
                            ctx.fillRect(x + bx, y + by, 2, 2);
                        });

                        // Central Holographic Lock Interface
                        ctx.fillStyle = '#0f172a';
                        ctx.beginPath();
                        ctx.arc(cx, cy + 2, size * 0.22, 0, Math.PI * 2);
                        ctx.fill();
                        
                        // Additive Glowing Scanner
                        ctx.globalCompositeOperation = 'lighter';
                        const scanPulse = 0.5 + Math.sin(this.animTick * 0.1) * 0.5;
                        ctx.strokeStyle = `rgba(56, 189, 248, ${scanPulse})`;
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(cx, cy + 2, size * 0.22, 0, Math.PI * 2);
                        ctx.stroke();

                        // Rotating Tumbler UI
                        ctx.save();
                        ctx.translate(cx, cy + 2);
                        ctx.rotate(this.animTick * 0.05);
                        ctx.strokeStyle = '#38bdf8';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.12, 0, Math.PI * 1.5);
                        ctx.stroke();
                        
                        ctx.rotate(-this.animTick * 0.1);
                        ctx.strokeStyle = '#0ea5e9';
                        ctx.beginPath();
                        ctx.moveTo(size * 0.15, 0); ctx.lineTo(size * 0.22, 0);
                        ctx.moveTo(-size * 0.15, 0); ctx.lineTo(-size * 0.22, 0);
                        ctx.stroke();
                        ctx.restore();

                        // Sweeping Biometric Laser Scanner
                        const scanY = cy + 2 + Math.sin(this.animTick * 0.12) * (size * 0.2);
                        ctx.strokeStyle = '#f43f5e';
                        ctx.shadowColor = '#f43f5e';
                        ctx.shadowBlur = 10;
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(cx - size * 0.2, scanY);
                        ctx.lineTo(cx + size * 0.2, scanY);
                        ctx.stroke();

                        ctx.restore();
                        break;
                    }

                    case TILE_CHEST_OPENED: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // Dark Ground Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
                        ctx.beginPath();
                        ctx.ellipse(cx, y + size * 0.85, size * 0.45, size * 0.15, 0, 0, Math.PI * 2);
                        ctx.fill();

                        // Retracted Vault Hinge
                        ctx.fillStyle = '#451a03';
                        ctx.fillRect(x + 4, y + 3, size - 8, 4);
                        ctx.fillStyle = '#94a3b8';
                        ctx.fillRect(x + 6, y + 4, 3, 3);
                        ctx.fillRect(x + size - 9, y + 4, 3, 3);

                        // Open Vault Cavity (High Tech Interior)
                        ctx.fillStyle = '#020617';
                        ctx.strokeStyle = '#38bdf8';
                        ctx.lineWidth = 1.5;
                        ctx.fillRect(x + 4, y + 7, size - 8, size - 13);
                        ctx.strokeRect(x + 4, y + 7, size - 8, size - 13);

                        // Glorious Additive Glowing Ascension Pillar
                        ctx.globalCompositeOperation = 'lighter';
                        const beamGrad = ctx.createLinearGradient(x, y + size, x, y - size * 0.5);
                        beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0.6)');
                        beamGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.3)');
                        beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
                        ctx.fillStyle = beamGrad;
                        ctx.fillRect(x + size * 0.15, y - size * 0.2, size * 0.7, size * 1.2);

                        // Levitating Quantum Pearl
                        const orbY = y + size * 0.4 + Math.sin(this.animTick * 0.08) * (size * 0.05);
                        
                        // Energy Shockwave Rings
                        ctx.save();
                        ctx.translate(cx, orbY);
                        ctx.rotate(this.animTick * 0.04);
                        ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.ellipse(0, 0, size * 0.35, size * 0.12, 0, 0, Math.PI * 2);
                        ctx.stroke();
                        
                        ctx.rotate(-this.animTick * 0.07);
                        ctx.strokeStyle = 'rgba(253, 230, 138, 0.7)';
                        ctx.beginPath();
                        ctx.ellipse(0, 0, size * 0.25, size * 0.08, 0, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.restore();

                        // Radiant Core Orb
                        const pearlGrad = ctx.createRadialGradient(cx - 2, orbY - 2, 0, cx, orbY, size * 0.2);
                        pearlGrad.addColorStop(0, '#ffffff');
                        pearlGrad.addColorStop(0.3, '#7dd3fc');
                        pearlGrad.addColorStop(1, '#0284c7');
                        
                        ctx.globalCompositeOperation = 'source-over';
                        ctx.shadowColor = '#38bdf8';
                        ctx.shadowBlur = 15;
                        ctx.fillStyle = pearlGrad;
                        ctx.beginPath();
                        ctx.arc(cx, orbY, size * 0.2, 0, Math.PI * 2);
                        ctx.fill();
                        
                        // Specular Glint
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowBlur = 0;
                        ctx.beginPath();
                        ctx.arc(cx - 2, orbY - 3, 2.5, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_DOOR_CLOSED: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // Advanced Ambient Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
                        ctx.beginPath();
                        ctx.ellipse(cx, y + size * 0.85, size * 0.45, size * 0.15, 0, 0, Math.PI * 2);
                        ctx.fill();

                        // 1. Heavy Pneumatic Reinforced Bulkhead Frame
                        const doorGrad = ctx.createLinearGradient(x + 2, y + 2, x + size - 2, y + size - 2);
                        doorGrad.addColorStop(0, '#312e81');
                        doorGrad.addColorStop(0.4, '#1e1b4b');
                        doorGrad.addColorStop(0.85, '#0f0e26');
                        doorGrad.addColorStop(1, '#080718');
                        ctx.fillStyle = doorGrad;
                        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

                        // Outer frame bevel and glow
                        ctx.shadowColor = '#4338ca';
                        ctx.shadowBlur = 10;
                        ctx.strokeStyle = '#818cf8';
                        ctx.lineWidth = 1.6;
                        ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
                        ctx.shadowBlur = 0;

                        // 2. High-Contrast Hazard Caution Chevron Stripes with additive blend
                        ctx.save();
                        ctx.rect(x + 4, y + 4, size - 8, size - 8);
                        ctx.clip();
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
                        ctx.lineWidth = 3.5;
                        for (let s = -size; s < size * 2; s += 10) {
                            ctx.beginPath();
                            ctx.moveTo(x + s, y + size);
                            ctx.lineTo(x + s + size, y);
                            ctx.stroke();
                        }
                        ctx.restore();

                        // 3. Interlocking Carbon-Steel Hydraulic Teeth (Center Joint)
                        ctx.strokeStyle = '#4338ca';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(cx, y + 4);
                        ctx.lineTo(cx - 4, cy - 6);
                        ctx.lineTo(cx + 4, cy + 6);
                        ctx.lineTo(cx, y + size - 4);
                        ctx.stroke();

                        // 4. Center Hydraulic Locking Piston Clamp with Pulsing Status Core
                        const dPulse = 0.5 + Math.sin(this.animTick * 0.1) * 0.5;
                        
                        ctx.fillStyle = '#0f172a';
                        ctx.fillRect(cx - 10, cy - 6, 20, 12);
                        ctx.strokeStyle = '#818cf8';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(cx - 10, cy - 6, 20, 12);

                        ctx.globalCompositeOperation = 'lighter';
                        const lockGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 15);
                        lockGrad.addColorStop(0, `rgba(244, 63, 94, ${dPulse})`);
                        lockGrad.addColorStop(1, 'rgba(159, 18, 57, 0)');
                        ctx.fillStyle = lockGrad;
                        ctx.fillRect(cx - 15, cy - 10, 30, 20);

                        ctx.globalCompositeOperation = 'source-over';
                        ctx.fillStyle = '#f43f5e';
                        ctx.fillRect(cx - 6, cy - 2, 12, 4);
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(cx - 2, cy - 1, 4, 2);

                        // Pneumatic Side Cylinders
                        ctx.fillStyle = '#94a3b8';
                        ctx.fillRect(x + 4, cy - 5, 4, 10);
                        ctx.fillRect(x + size - 8, cy - 5, 4, 10);

                        ctx.restore();
                        break;
                    }

                    case TILE_DOOR_OPEN: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // 1. Pulsing Emerald/Cyan Exit Beacon Frame so open portal is unmistakable
                        const exitPulse = 0.65 + Math.sin(this.animTick * 0.16) * 0.35;
                        ctx.save();
                        ctx.shadowColor = '#10b981';
                        ctx.shadowBlur = 12 * exitPulse;
                        ctx.strokeStyle = `rgba(52, 211, 153, ${0.75 + 0.25 * exitPulse})`;
                        ctx.lineWidth = 2.2;
                        ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
                        ctx.restore();

                        // 2. Swirling Dimensional Hyperspace Vortex (Multi-Speed Particle Rings)
                        ctx.globalCompositeOperation = 'lighter';
                        
                        // Deep Space Core Glow
                        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.45);
                        coreGrad.addColorStop(0, '#ffffff');
                        coreGrad.addColorStop(0.2, '#c084fc');
                        coreGrad.addColorStop(0.5, '#7e22ce');
                        coreGrad.addColorStop(1, 'rgba(88, 28, 135, 0)');
                        ctx.fillStyle = coreGrad;
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.save();
                        ctx.translate(cx, cy);
                        
                        // Outer Violet Accretion Disk (Particles)
                        ctx.rotate(this.animTick * 0.04);
                        ctx.strokeStyle = 'rgba(168, 85, 247, 0.8)';
                        ctx.lineWidth = 3;
                        ctx.setLineDash([8, 6, 2, 6]);
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
                        ctx.stroke();

                        // Mid Magenta Swirl Ring
                        ctx.rotate(-this.animTick * 0.08);
                        ctx.strokeStyle = 'rgba(236, 72, 153, 0.9)';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([12, 8, 4, 10]);
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
                        ctx.stroke();

                        // Inner Brilliant Pure White Event Horizon
                        ctx.rotate(this.animTick * 0.12);
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 2.5;
                        ctx.setLineDash([4, 4]);
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        ctx.restore();

                        // Floating Void Sparks being pulled into the center
                        const numSparks = 4;
                        ctx.fillStyle = '#e879f9';
                        for (let i = 0; i < numSparks; i++) {
                            const angle = this.animTick * 0.05 + (i * Math.PI * 2 / numSparks);
                            const dist = size * 0.4 - ((this.animTick * 0.5 + i * 10) % (size * 0.4));
                            const sx = cx + Math.cos(angle) * dist;
                            const sy = cy + Math.sin(angle) * dist;
                            ctx.beginPath();
                            ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        // 3. Glowing White Singularity Center + Upward "EXIT" Directional Beacon
                        const corePulse = Math.sin(this.animTick * 0.2) * 1.5;
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 10;
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.08 + corePulse, 0, Math.PI * 2);
                        ctx.fill();

                        const bobY = Math.sin(this.animTick * 0.18) * (size * 0.05);
                        ctx.fillStyle = `rgba(110, 231, 183, ${0.78 + 0.22 * exitPulse})`;
                        ctx.shadowColor = '#10b981';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.moveTo(cx, y + size * 0.12 + bobY);
                        ctx.lineTo(cx - size * 0.16, y + size * 0.28 + bobY);
                        ctx.lineTo(cx + size * 0.16, y + size * 0.28 + bobY);
                        ctx.closePath();
                        ctx.fill();

                        ctx.fillStyle = '#ecfdf5';
                        ctx.font = `bold ${Math.max(8, Math.round(size * 0.19))}px Orbitron, monospace`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'bottom';
                        ctx.fillText('EXIT', cx, y + size - Math.max(2, size * 0.06));

                        ctx.restore();
                        break;
                    }

                    case TILE_ONE_WAY_UP:
                    case TILE_ONE_WAY_DOWN:
                    case TILE_ONE_WAY_LEFT:
                    case TILE_ONE_WAY_RIGHT: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        // 1. Heavy Machined Conveyor Bed with Recessed Channel
                        const bedGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        bedGrad.addColorStop(0, '#0f172a');
                        bedGrad.addColorStop(0.5, '#090d16');
                        bedGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = bedGrad;
                        ctx.fillRect(x + 1, y + 1, size - 2, size - 2);

                        // Precision Beveled Steel Frame
                        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
                        ctx.lineWidth = 1.2;
                        ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);

                        let angle = 0;
                        if (tile === TILE_ONE_WAY_UP) angle = -Math.PI / 2;
                        if (tile === TILE_ONE_WAY_DOWN) angle = Math.PI / 2;
                        if (tile === TILE_ONE_WAY_LEFT) angle = Math.PI;
                        if (tile === TILE_ONE_WAY_RIGHT) angle = 0;

                        ctx.translate(cx, cy);
                        ctx.rotate(angle);

                        // 2. Dual Lateral Mechanical Roller Rails (Top and Bottom Guides)
                        const rollerCount = 4;
                        const rollerStep = (size - 8) / rollerCount;
                        ctx.fillStyle = '#1e293b';
                        for (let r = 0; r < rollerCount; r++) {
                            const rx = -size * 0.44 + r * rollerStep;
                            // Top Roller Guide
                            ctx.fillRect(rx, -size * 0.42, rollerStep * 0.65, 3);
                            // Bottom Roller Guide
                            ctx.fillRect(rx, size * 0.42 - 3, rollerStep * 0.65, 3);
                        }

                        // 3. Pulsing Kinetic Laser Arrow Chevrons with Volumetric Bloom
                        const pulseShift = (this.animTick * 0.08) % 1;
                        for (let c = -1; c <= 1; c++) {
                            const offset = (c + pulseShift) * (size * 0.26);
                            const alpha = Math.max(0.15, 1 - Math.abs(offset) / (size * 0.44));
                            ctx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
                            ctx.shadowColor = '#00f0ff';
                            ctx.shadowBlur = 10 * alpha;
                            ctx.lineWidth = 2.4;
                            ctx.beginPath();
                            ctx.moveTo(offset - size * 0.14, -size * 0.22);
                            ctx.lineTo(offset + size * 0.10, 0);
                            ctx.lineTo(offset - size * 0.14, size * 0.22);
                            ctx.stroke();

                            // Specular Arrow Core Highlight
                            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
                            ctx.lineWidth = 1.0;
                            ctx.beginPath();
                            ctx.moveTo(offset - size * 0.10, -size * 0.16);
                            ctx.lineTo(offset + size * 0.07, 0);
                            ctx.lineTo(offset - size * 0.10, size * 0.16);
                            ctx.stroke();
                        }

                        // 4. Flowing Linear Electron Spark Mote
                        const sparkPos = ((this.animTick * 1.5) % size) - size / 2;
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.arc(sparkPos, 0, 1.6, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_PORTAL_A:
                    case TILE_PORTAL_B: {
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        ctx.save();

                        const isA = tile === TILE_PORTAL_A;
                        const mainColor = isA ? '#00f0ff' : '#f43f5e';
                        const secColor = isA ? '#7928ca' : '#00f0ff';
                        const coreColor = isA ? '#cffafe' : '#fecdd3';

                        // 1. Recessed Teleport Socket Ring with Titanium Hex Mounts
                        const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * 0.48);
                        baseGrad.addColorStop(0, '#090d16');
                        baseGrad.addColorStop(0.7, '#0f172a');
                        baseGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = baseGrad;
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                        ctx.lineWidth = 1;
                        ctx.stroke();

                        ctx.translate(cx, cy);

                        // 2. Gravitational Lensing Distortion Ring
                        const lensPulse = Math.sin(this.animTick * 0.1) * 2;
                        ctx.shadowColor = mainColor;
                        ctx.shadowBlur = 20;
                        ctx.strokeStyle = mainColor;
                        ctx.lineWidth = 2.2;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.38 + lensPulse * 0.3, 0, Math.PI * 2);
                        ctx.stroke();

                        // 3. Multi-Tier Rotating Particle Accretion Rings
                        ctx.save();
                        // Outer Accretion Ring
                        ctx.rotate(this.animTick * (isA ? 0.05 : -0.05));
                        ctx.strokeStyle = secColor;
                        ctx.lineWidth = 1.8;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.30, 0, Math.PI * 1.5);
                        ctx.stroke();

                        // Mid Elliptical Chronal Warp Ring
                        ctx.rotate(this.animTick * (isA ? -0.08 : 0.08));
                        ctx.strokeStyle = mainColor;
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.ellipse(0, 0, size * 0.24, size * 0.12, Math.PI / 4, 0, Math.PI * 2);
                        ctx.stroke();

                        // Swirling Inward Accretion Stream Motes
                        for (let s = 0; s < 3; s++) {
                            const sAngle = (this.animTick * (isA ? 0.1 : -0.1)) + (s * Math.PI * 2 / 3);
                            const sDist = size * 0.22 + Math.sin(this.animTick * 0.15 + s) * (size * 0.06);
                            ctx.fillStyle = '#ffffff';
                            ctx.beginPath();
                            ctx.arc(Math.cos(sAngle) * sDist, Math.sin(sAngle) * sDist, 1.4, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        ctx.restore();

                        // 4. Brilliant Pure White Singular Horizon Core
                        const coreR = size * 0.14 + Math.sin(this.animTick * 0.2) * 1.5;
                        const cGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, coreR);
                        cGrad.addColorStop(0, '#ffffff');
                        cGrad.addColorStop(0.5, coreColor);
                        cGrad.addColorStop(1, mainColor);
                        ctx.fillStyle = cGrad;
                        ctx.beginPath();
                        ctx.arc(0, 0, coreR, 0, Math.PI * 2);
                        ctx.fill();

                        // 5. Crisp Cybernetic Channel Stencil ('α' or 'β')
                        ctx.fillStyle = '#0f172a';
                        ctx.font = '900 11px "Orbitron", monospace';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(isA ? 'α' : 'β', 0, 0.5);

                        ctx.restore();
                        break;
                    }

                    case TILE_ICE: {
                        const boardSize = (this.grid && this.grid.length) ? this.grid.length : GRID_SIZE;
                        const hasTop = cellR > 0 && this.grid[cellR - 1] && this.grid[cellR - 1][cellC] === TILE_ICE;
                        const hasBot = cellR < boardSize - 1 && this.grid[cellR + 1] && this.grid[cellR + 1][cellC] === TILE_ICE;
                        const hasLeft = cellC > 0 && this.grid[cellR] && this.grid[cellR][cellC - 1] === TILE_ICE;
                        const hasRight = cellC < boardSize - 1 && this.grid[cellR] && this.grid[cellR][cellC + 1] === TILE_ICE;

                        ctx.save();
                        // Glacial Sub-Surface Ice Sheet
                        const iceGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        iceGrad.addColorStop(0, '#0c4a6e');
                        iceGrad.addColorStop(0.4, '#075985');
                        iceGrad.addColorStop(1, '#032a42');
                        ctx.fillStyle = iceGrad;
                        ctx.fillRect(x, y, size, size);

                        // Surface Frosted Border
                        ctx.strokeStyle = 'rgba(186, 230, 253, 0.4)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

                        // Internal Cryo-Fracture Fissures
                        ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
                        ctx.lineWidth = 1.2;
                        ctx.shadowColor = '#38bdf8';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.moveTo(x + 3, y + size * 0.35);
                        ctx.lineTo(x + size * 0.4, y + size * 0.45);
                        ctx.lineTo(x + size * 0.7, y + size * 0.25);
                        ctx.lineTo(x + size - 3, y + size * 0.55);
                        ctx.stroke();

                        // Glossy Mirror Glare Sheen with dynamic sweeping light reflection
                        const glareShift = Math.sin(this.animTick * 0.04) * (size * 0.1);
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
                        ctx.beginPath();
                        ctx.moveTo(x + size * 0.2 + glareShift, y + 2);
                        ctx.lineTo(x + size * 0.6 + glareShift, y + 2);
                        ctx.lineTo(x + size * 0.4 + glareShift, y + size * 0.4);
                        ctx.closePath();
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case TILE_CRACKED_WALL: {
                        ctx.save();
                        // Dark base
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);

                        // 1. Shattered High-Tech Body
                        const cWallGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        cWallGrad.addColorStop(0, '#1e293b');
                        cWallGrad.addColorStop(0.5, '#0f172a');
                        cWallGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = cWallGrad;
                        ctx.fillRect(x, y, size, size);
                        
                        // 2. Beveled shards
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
                        ctx.beginPath();
                        ctx.moveTo(x, y); ctx.lineTo(x + size * 0.4, y); ctx.lineTo(x + size * 0.2, y + size * 0.4);
                        ctx.fill();
                        
                        ctx.beginPath();
                        ctx.moveTo(x + size, y); ctx.lineTo(x + size * 0.7, y + size * 0.5); ctx.lineTo(x + size, y + size * 0.4);
                        ctx.fill();

                        // 3. Volatile Additive Energy Seepage
                        const rPulse = 0.5 + Math.sin(this.animTick * 0.2) * 0.5;
                        ctx.globalCompositeOperation = 'lighter';
                        
                        const seepGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
                        seepGrad.addColorStop(0, `rgba(244, 63, 94, ${0.5 + rPulse * 0.5})`);
                        seepGrad.addColorStop(0.5, `rgba(159, 18, 57, ${0.2 + rPulse * 0.2})`);
                        seepGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = seepGrad;
                        ctx.fillRect(x, y, size, size);

                        // 4. Overheated Plasma Fissures
                        ctx.strokeStyle = `rgba(255, 100, 150, ${0.8 + rPulse * 0.2})`;
                        ctx.lineWidth = 3;
                        ctx.lineJoin = 'round';
                        ctx.shadowColor = '#f43f5e';
                        ctx.shadowBlur = 15;
                        
                        ctx.beginPath();
                        ctx.moveTo(x + size * 0.1, y + size * 0.9);
                        ctx.lineTo(cx - size * 0.1, cy + size * 0.1);
                        ctx.lineTo(cx + size * 0.15, cy - size * 0.15);
                        ctx.lineTo(x + size * 0.9, y + size * 0.1);
                        
                        ctx.moveTo(cx - size * 0.1, cy + size * 0.1);
                        ctx.lineTo(x + size * 0.2, y + size * 0.1);
                        
                        ctx.moveTo(cx + size * 0.15, cy - size * 0.15);
                        ctx.lineTo(x + size * 0.85, y + size * 0.85);
                        ctx.stroke();

                        // 5. Incandescent Magma Core Lines
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 1.2;
                        ctx.shadowBlur = 0;
                        ctx.stroke();

                        // 6. Scattered Energy Embers
                        for(let i = 0; i < 4; i++) {
                            const ex = cx + Math.cos(this.animTick * 0.05 + i * 2) * size * 0.3;
                            const ey = cy + Math.sin(this.animTick * 0.07 + i * 2) * size * 0.3;
                            ctx.fillStyle = '#fca5a5';
                            ctx.beginPath();
                            ctx.arc(ex, ey, 1, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        ctx.restore();
                        break;
                    }

                    case TILE_PRESSURE_PLATE_CYAN:
                    case TILE_PRESSURE_PLATE_MAGENTA: {
                        ctx.save();
                        const isCyan = (tile === TILE_PRESSURE_PLATE_CYAN);
                        const isDepressed = isCyan ? !!this.pressurePlates.cyan : !!this.pressurePlates.magenta;
                        const mainColor = isCyan ? '#00f0ff' : '#ff007f';
                        const secColor = isCyan ? '#0284c7' : '#be185d';
                        const glowColor = isCyan ? 'rgba(0, 240, 255, 0.45)' : 'rgba(255, 0, 127, 0.45)';

                        // 1. Dark Recessed Floor Basin
                        ctx.fillStyle = '#040711';
                        ctx.fillRect(x, y, size, size);

                        // 2. Beveled Heavy Carbon Steel Outer Rim
                        const rimGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        rimGrad.addColorStop(0, '#1e293b');
                        rimGrad.addColorStop(0.5, '#0f172a');
                        rimGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = rimGrad;
                        ctx.beginPath();
                        ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 4);
                        ctx.fill();

                        ctx.strokeStyle = isDepressed ? mainColor : 'rgba(255, 255, 255, 0.15)';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 3. Four Corner Suspension Springs
                        const sPad = 5;
                        ctx.fillStyle = '#475569';
                        ctx.fillRect(x + sPad, y + sPad, 3, 3);
                        ctx.fillRect(x + size - sPad - 3, y + sPad, 3, 3);
                        ctx.fillRect(x + sPad, y + size - sPad - 3, 3, 3);
                        ctx.fillRect(x + size - sPad - 3, y + size - sPad - 3, 3, 3);

                        // 4. Center Movable Pressure Pad (Lowers when stepped on)
                        const padInset = isDepressed ? 7 : 5;
                        const padSize = size - padInset * 2;
                        const padGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, padSize * 0.7);
                        padGrad.addColorStop(0, isDepressed ? mainColor : '#1e293b');
                        padGrad.addColorStop(0.7, isDepressed ? secColor : '#0f172a');
                        padGrad.addColorStop(1, '#090d16');
                        ctx.fillStyle = padGrad;
                        ctx.beginPath();
                        ctx.roundRect(x + padInset, y + padInset, padSize, padSize, 3);
                        ctx.fill();

                        // Active Neon Channel Circuit Ring
                        ctx.shadowColor = mainColor;
                        ctx.shadowBlur = isDepressed ? 16 : 6;
                        ctx.strokeStyle = isDepressed ? mainColor : glowColor;
                        ctx.lineWidth = isDepressed ? 2.0 : 1.2;
                        ctx.beginPath();
                        ctx.roundRect(x + padInset + 2, y + padInset + 2, padSize - 4, padSize - 4, 2);
                        ctx.stroke();

                        // Engraved Channel Glyphs ('CYN' or 'MAG')
                        ctx.fillStyle = isDepressed ? '#ffffff' : (isCyan ? 'rgba(0, 240, 255, 0.7)' : 'rgba(255, 0, 127, 0.7)');
                        ctx.font = '900 8px "Orbitron", monospace';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(isCyan ? 'CYN' : 'MAG', cx, cy);

                        ctx.restore();
                        break;
                    }

                    case TILE_LASER_GATE_CYAN:
                    case TILE_LASER_GATE_MAGENTA: {
                        ctx.save();
                        const isCyan = (tile === TILE_LASER_GATE_CYAN);
                        const isDisarmed = isCyan ? !!this.pressurePlates.cyan : !!this.pressurePlates.magenta;
                        const mainColor = isCyan ? '#00f0ff' : '#ff007f';
                        const secColor = isCyan ? '#38bdf8' : '#f43f5e';

                        // 1. Dark Sub-Gate Floor
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);

                        // 2. Left & Right Heavy Emitter Pylons
                        const pylonW = Math.max(5, Math.floor(size * 0.18));
                        const pGrad = ctx.createLinearGradient(x, y, x + pylonW, y);
                        pGrad.addColorStop(0, '#334155');
                        pGrad.addColorStop(0.5, '#1e293b');
                        pGrad.addColorStop(1, '#0f172a');

                        // Left pylon
                        ctx.fillStyle = pGrad;
                        ctx.fillRect(x + 1, y + 2, pylonW, size - 4);
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(x + 1, y + 2, pylonW, size - 4);

                        // Right pylon
                        ctx.fillRect(x + size - pylonW - 1, y + 2, pylonW, size - 4);
                        ctx.strokeRect(x + size - pylonW - 1, y + 2, pylonW, size - 4);

                        // 3. Emitter Lens Diodes
                        ctx.fillStyle = isDisarmed ? '#22c55e' : mainColor;
                        ctx.shadowColor = ctx.fillStyle;
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.arc(x + pylonW * 0.6, cy, 2, 0, Math.PI * 2);
                        ctx.arc(x + size - pylonW * 0.6, cy, 2, 0, Math.PI * 2);
                        ctx.fill();

                        // 4. Laser Energy Barrier (When Armed)
                        if (!isDisarmed) {
                            const lPulse = Math.sin(this.animTick * 0.25 + cellR * 2 + cellC) * 0.25 + 0.75;
                            ctx.shadowColor = mainColor;
                            ctx.shadowBlur = 18;

                            // 3 High-Energy Plasma Laser Strands
                            const beams = [cy - size * 0.22, cy, cy + size * 0.22];
                            beams.forEach(by => {
                                // Outer Glow
                                ctx.strokeStyle = mainColor;
                                ctx.lineWidth = 2.4 * lPulse;
                                ctx.beginPath();
                                ctx.moveTo(x + pylonW, by);
                                ctx.lineTo(x + size - pylonW, by);
                                ctx.stroke();

                                // Intense White-Hot Core
                                ctx.strokeStyle = '#ffffff';
                                ctx.lineWidth = 1.0;
                                ctx.beginPath();
                                ctx.moveTo(x + pylonW, by);
                                ctx.lineTo(x + size - pylonW, by);
                                ctx.stroke();
                            });

                            // Electric Arc Sparks between emitters
                            if (Math.sin(this.animTick * 0.4 + cellC * 3) > 0.5) {
                                ctx.strokeStyle = '#ffffff';
                                ctx.lineWidth = 1.2;
                                ctx.beginPath();
                                ctx.moveTo(x + pylonW, cy);
                                ctx.lineTo(cx, cy + (Math.random() - 0.5) * 8);
                                ctx.lineTo(x + size - pylonW, cy);
                                ctx.stroke();
                            }
                        } else {
                            // Disarmed: Safe Walkable Floor with Standby Grid
                            ctx.strokeStyle = 'rgba(34, 197, 94, 0.25)';
                            ctx.setLineDash([2, 4]);
                            ctx.beginPath();
                            ctx.moveTo(x + pylonW + 2, cy);
                            ctx.lineTo(x + size - pylonW - 2, cy);
                            ctx.stroke();
                            ctx.setLineDash([]);
                        }

                        ctx.restore();
                        break;
                    }

                    case TILE_BLINK_FLOOR: {
                        ctx.save();
                        const isSolid = !!this.blinkPhase;
                        const cycle = (this.blinkTimer || 0) % 120;
                        const warningPulse = (cycle > 50 && isSolid) ? (Math.sin(this.animTick * 0.4) > 0) : false;

                        if (isSolid) {
                            // Solid Phased Hologram Grid
                            const bGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                            bGrad.addColorStop(0, '#0e1726');
                            bGrad.addColorStop(0.5, '#0b1320');
                            bGrad.addColorStop(1, '#050914');
                            ctx.fillStyle = bGrad;
                            ctx.fillRect(x, y, size, size);

                            // Breathing Holographic Scanline
                            const scanY = y + ((this.animTick * 1.2) % size);
                            ctx.strokeStyle = warningPulse ? 'rgba(239, 68, 68, 0.6)' : 'rgba(0, 240, 255, 0.45)';
                            ctx.shadowColor = warningPulse ? '#ef4444' : '#00f0ff';
                            ctx.shadowBlur = 10;
                            ctx.lineWidth = 1.5;
                            ctx.beginPath();
                            ctx.moveTo(x + 2, scanY);
                            ctx.lineTo(x + size - 2, scanY);
                            ctx.stroke();

                            // Hex-Grid Mesh
                            ctx.strokeStyle = warningPulse ? 'rgba(239, 68, 68, 0.3)' : 'rgba(56, 189, 248, 0.2)';
                            ctx.lineWidth = 1;
                            ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);

                            // Circular Stability Arc Countdown
                            const arcRatio = Math.max(0, 1 - (cycle / 70));
                            ctx.strokeStyle = warningPulse ? '#ef4444' : '#00f0ff';
                            ctx.lineWidth = 1.8;
                            ctx.beginPath();
                            ctx.arc(cx, cy, size * 0.32, -Math.PI / 2, -Math.PI / 2 + arcRatio * Math.PI * 2);
                            ctx.stroke();
                        } else {
                            // De-phased Bottomless Hologram Pit
                            ctx.fillStyle = '#020409';
                            ctx.fillRect(x, y, size, size);

                            // Wireframe Depth Grid
                            ctx.strokeStyle = 'rgba(168, 85, 247, 0.2)';
                            ctx.lineWidth = 1;
                            ctx.strokeRect(x + 4, y + 4, size - 8, size - 8);

                            // De-phased Warning Reticle
                            ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
                            ctx.setLineDash([2, 4]);
                            ctx.beginPath();
                            ctx.arc(cx, cy, size * 0.28, 0, Math.PI * 2);
                            ctx.stroke();
                            ctx.setLineDash([]);
                        }

                        ctx.restore();
                        break;
                    }

                    case TILE_SHATTER_GLASS: {
                        ctx.save();
                        const sKey = `${cellC},${cellR}`;
                        const stepCount = (this.shatteredTiles && this.shatteredTiles[sKey]) || 0;

                        // 1. Deep Oceanic Cyan Crystalline Base
                        const gGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        gGrad.addColorStop(0, '#042f2e');
                        gGrad.addColorStop(0.5, '#0f766e');
                        gGrad.addColorStop(1, '#042f2e');
                        ctx.fillStyle = gGrad;
                        ctx.fillRect(x, y, size, size);

                        // 2. Diagonal Specular Glass Reflection Sheen
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + 4, y + size - 4);
                        ctx.lineTo(x + size - 4, y + 4);
                        ctx.stroke();

                        // 3. Beveled Glass Border
                        ctx.strokeStyle = '#2dd4bf';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);

                        // 4. Spiderweb Fractures (If Step 1 Cracked)
                        if (stepCount >= 1) {
                            ctx.shadowColor = '#5eead4';
                            ctx.shadowBlur = 8;
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = 1.4;
                            ctx.beginPath();
                            // Radiating spiderweb cracks
                            ctx.moveTo(cx, cy); ctx.lineTo(x + 4, y + 6);
                            ctx.moveTo(cx, cy); ctx.lineTo(x + size - 5, y + 5);
                            ctx.moveTo(cx, cy); ctx.lineTo(x + size - 4, y + size - 7);
                            ctx.moveTo(cx, cy); ctx.lineTo(x + 6, y + size - 5);
                            ctx.moveTo(cx - 3, cy - 2); ctx.lineTo(cx - 7, cy + 4);
                            ctx.moveTo(cx + 2, cy + 3); ctx.lineTo(cx + 8, cy - 2);
                            ctx.stroke();

                            // Crack impact epicenter
                            ctx.fillStyle = '#ffffff';
                            ctx.beginPath();
                            ctx.arc(cx, cy, 2, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        ctx.restore();
                        break;
                    }

                    case TILE_TURRET_SOCKET: {
                        ctx.save();
                        const sKey = `${cellC},${cellR}`;
                        const isMounted = !!(this.turretSockets && this.turretSockets[sKey] && this.turretSockets[sKey].active);

                        // 1. Dark Recessed Chassis
                        ctx.fillStyle = '#090d16';
                        ctx.fillRect(x, y, size, size);

                        // 2. Heavy Titanium Weapon Flange Ring
                        const rGrad = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * 0.46);
                        rGrad.addColorStop(0, '#1e293b');
                        rGrad.addColorStop(0.8, '#0f172a');
                        rGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = rGrad;
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = isMounted ? '#f59e0b' : 'rgba(255, 255, 255, 0.2)';
                        ctx.lineWidth = 1.5;
                        ctx.stroke();

                        // 3. Four Mechanical Locking Clamps
                        ctx.fillStyle = isMounted ? '#f59e0b' : '#64748b';
                        const cDist = size * 0.36;
                        for (let a = 0; a < 4; a++) {
                            const ang = a * Math.PI / 2;
                            ctx.fillRect(cx + Math.cos(ang) * cDist - 2, cy + Math.sin(ang) * cDist - 2, 4, 4);
                        }

                        // 4. Center Weapon Mount Well & Targeting Reticle
                        ctx.fillStyle = '#020617';
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
                        ctx.fill();

                        if (isMounted) {
                            // Active targeting laser sight
                            const sDir = this.turretSockets[sKey].dir || 'up';
                            ctx.shadowColor = '#f59e0b';
                            ctx.shadowBlur = 12;
                            ctx.strokeStyle = '#f59e0b';
                            ctx.lineWidth = 2;
                            ctx.beginPath();
                            ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
                            ctx.stroke();

                            // Aiming Direction Arrow
                            const dMap = { up: -Math.PI/2, down: Math.PI/2, left: Math.PI, right: 0 };
                            const dAng = dMap[sDir] ?? -Math.PI/2;
                            ctx.fillStyle = '#fbbf24';
                            ctx.beginPath();
                            ctx.arc(cx + Math.cos(dAng) * (size * 0.28), cy + Math.sin(dAng) * (size * 0.28), 2.5, 0, Math.PI * 2);
                            ctx.fill();
                        } else {
                            ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
                            ctx.setLineDash([2, 3]);
                            ctx.beginPath();
                            ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
                            ctx.stroke();
                            ctx.setLineDash([]);
                        }

                        ctx.restore();
                        break;
                    }

                    default:
                        ctx.fillStyle = '#060a14';
                        ctx.fillRect(x, y, size, size);
                        break;
                }
            }

            drawFuturisticBlock(ctx, blockObjOrX, yOrSize, sizeOrNull, maybeSize) {
                let block = { type: BLOCK_ALLOY, dir: 'up_right' };
                let x = 0, y = 0, size = 32;

                if (typeof blockObjOrX === 'object' && blockObjOrX !== null) {
                    block = blockObjOrX;
                    x = yOrSize;
                    y = sizeOrNull;
                    size = maybeSize || yOrSize;
                } else {
                    x = blockObjOrX;
                    y = yOrSize;
                    size = sizeOrNull;
                }

                const type = block.type || BLOCK_ALLOY;
                const dir = block.dir || 'up_right';
                const bonded = !!block.bonded;
                const cx = x + size / 2;
                const cy = y + size / 2;

                const squash = block.squashRig || this.defaultBlockSquash;
                ctx.save();
                if (squash && (squash.scaleX !== 1.0 || squash.scaleY !== 1.0)) {
                    ctx.translate(cx, cy);
                    ctx.scale(squash.scaleX, squash.scaleY);
                    ctx.translate(-cx, -cy);
                }

                // Global Tactile Block Ground Drop Shadow
                ctx.fillStyle = 'rgba(2, 6, 18, 0.65)';
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(x + 2, y + 2, size - 2, size - 2, 4);
                } else {
                    ctx.rect(x + 2, y + 2, size - 2, size - 2);
                }
                ctx.fill();

                switch (type) {
                    case BLOCK_HEAVY: {
                        // 1. Drop Shadow under heavy mass
                        ctx.save();
                        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
                        ctx.shadowBlur = 6;
                        ctx.shadowOffsetY = 2;

                        // 2. Main Machined Titanium Ingot Body (Brushed Titanium Gradient)
                        const tiGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        tiGrad.addColorStop(0, '#94a3b8');    // Brushed titanium highlight
                        tiGrad.addColorStop(0.2, '#64748b');  // Steel midtone
                        tiGrad.addColorStop(0.5, '#475569');  // Solid titanium core
                        tiGrad.addColorStop(0.8, '#334155');  // Deep alloy
                        tiGrad.addColorStop(1, '#1e293b');    // Shadow edge
                        ctx.fillStyle = tiGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();
                        ctx.restore();

                        // 3. Precision CNC Machined Outer Bevel (Top-Left Light, Bottom-Right Dark)
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + 2, y + size - 3);
                        ctx.lineTo(x + 2, y + 2);
                        ctx.lineTo(x + size - 3, y + 2);
                        ctx.stroke();

                        ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + size - 2, y + 3);
                        ctx.lineTo(x + size - 2, y + size - 2);
                        ctx.lineTo(x + 3, y + size - 2);
                        ctx.stroke();

                        // 4. Subtle Anodized Titanium Heat-Tint Sheen Arc
                        const sheenGrad = ctx.createLinearGradient(x + 4, y + 4, x + size - 4, y + 4);
                        sheenGrad.addColorStop(0, 'rgba(192, 132, 252, 0.35)'); // Violet oxide
                        sheenGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)'); // Cyan oxide
                        sheenGrad.addColorStop(1, 'rgba(250, 204, 21, 0.25)'); // Golden oxide
                        ctx.strokeStyle = sheenGrad;
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(x + 4, y + 5);
                        ctx.lineTo(x + size - 4, y + 5);
                        ctx.stroke();

                        // 5. Recessed Heavy Armor Plate Inset
                        const insetPad = size * 0.16;
                        const insetW = size - insetPad * 2;
                        const inGrad = ctx.createLinearGradient(x + insetPad, y + insetPad, x + size - insetPad, y + size - insetPad);
                        inGrad.addColorStop(0, '#1e293b');
                        inGrad.addColorStop(0.5, '#0f172a');
                        inGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = inGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + insetPad, y + insetPad, insetW, insetW, 3);
                        } else {
                            ctx.rect(x + insetPad, y + insetPad, insetW, insetW);
                        }
                        ctx.fill();

                        // Inset Bevel Shadow
                        ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
                        ctx.lineWidth = 1;
                        ctx.stroke();

                        // 6. Heavy Diagonal Cross-Rib Structural Reinforcement
                        ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(x + insetPad + 2, y + insetPad + 2);
                        ctx.lineTo(x + size - insetPad - 2, y + size - insetPad - 2);
                        ctx.moveTo(x + size - insetPad - 2, y + insetPad + 2);
                        ctx.lineTo(x + insetPad + 2, y + size - insetPad - 2);
                        ctx.stroke();

                        // 7. Center "Ti-22" Stencil with hydraulic pulse LED
                        const tiPulse = 0.6 + Math.sin(this.animTick * 0.1) * 0.4;
                        ctx.fillStyle = '#1e293b';
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = `rgba(148, 163, 184, ${tiPulse})`;
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // Laser-etched "Ti"
                        ctx.fillStyle = '#f8fafc';
                        ctx.font = `900 ${Math.max(8, Math.floor(size * 0.16))}px sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.shadowColor = '#000000';
                        ctx.shadowBlur = 2;
                        ctx.fillText('Ti', cx, cy - 0.5);

                        // 8. Hexagonal Industrial Titanium Corner Bolts
                        const boltOffsets = [
                            [size * 0.10, size * 0.10],
                            [size * 0.90, size * 0.10],
                            [size * 0.10, size * 0.90],
                            [size * 0.90, size * 0.90]
                        ];
                        boltOffsets.forEach(([bx, by]) => {
                            const bX = x + bx;
                            const bY = y + by;
                            // Counter-bore ring
                            ctx.fillStyle = '#0f172a';
                            ctx.beginPath();
                            ctx.arc(bX, bY, 3, 0, Math.PI * 2);
                            ctx.fill();

                            // Hex Bolt Head
                            ctx.fillStyle = '#cbd5e1';
                            ctx.beginPath();
                            ctx.arc(bX, bY, 2, 0, Math.PI * 2);
                            ctx.fill();

                            // Specular glint
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(bX - 0.5, bY - 0.5, 1, 1);
                        });

                        break;
                    }

                    case BLOCK_REFLECTOR: {
                        // 1. Polished Brass/Emerald Precision Housing Chassis
                        const prismGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        prismGrad.addColorStop(0, '#064e3b');
                        prismGrad.addColorStop(0.5, '#022c22');
                        prismGrad.addColorStop(1, '#011c15');
                        ctx.fillStyle = prismGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        ctx.strokeStyle = '#10b981';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. Multi-Faceted Optical Quartz Crystal Glass Wedge
                        ctx.save();
                        ctx.beginPath();
                        if (dir === 'up_right' || dir === 'down_left') {
                            ctx.moveTo(x + 3, y + size - 3);
                            ctx.lineTo(x + size - 3, y + 3);
                            ctx.lineTo(x + size - 3, y + size - 3);
                        } else {
                            ctx.moveTo(x + 3, y + 3);
                            ctx.lineTo(x + size - 3, y + size - 3);
                            ctx.lineTo(x + 3, y + size - 3);
                        }
                        ctx.closePath();

                        // Internal Rainbow Dispersion Gradient
                        const pGrad = ctx.createLinearGradient(x + 3, y + 3, x + size - 3, y + size - 3);
                        pGrad.addColorStop(0, 'rgba(52, 211, 153, 0.65)');
                        pGrad.addColorStop(0.35, 'rgba(56, 189, 248, 0.55)');
                        pGrad.addColorStop(0.7, 'rgba(168, 85, 247, 0.65)');
                        pGrad.addColorStop(1, 'rgba(236, 72, 153, 0.55)');
                        ctx.fillStyle = pGrad;
                        ctx.fill();

                        // Sub-surface Crystal Facet Lines
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                        ctx.lineWidth = 0.8;
                        ctx.stroke();
                        ctx.restore();

                        // 3. Mirror Hypotenuse Silvering with moving chromatic laser sheen
                        const sheenPos = (this.animTick * 0.06) % 1;
                        ctx.save();
                        ctx.shadowColor = '#6ee7b7';
                        ctx.shadowBlur = 10;
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 2.4;
                        ctx.beginPath();
                        if (dir === 'up_right' || dir === 'down_left') {
                            ctx.moveTo(x + 3, y + size - 3);
                            ctx.lineTo(x + size - 3, y + 3);
                        } else {
                            ctx.moveTo(x + 3, y + 3);
                            ctx.lineTo(x + size - 3, y + size - 3);
                        }
                        ctx.stroke();

                        // Moving Specular Laser Glint along mirror edge
                        let sx, sy;
                        if (dir === 'up_right' || dir === 'down_left') {
                            sx = (x + 3) + (size - 6) * sheenPos;
                            sy = (y + size - 3) - (size - 6) * sheenPos;
                        } else {
                            sx = (x + 3) + (size - 6) * sheenPos;
                            sy = (y + 3) + (size - 6) * sheenPos;
                        }
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 12;
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.restore();

                        // 4. Optical Alignment Pivot Dot in center
                        ctx.fillStyle = '#34d399';
                        ctx.beginPath();
                        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                        break;
                    }

                    case BLOCK_HOLO: {
                        // 1. Quantum Emitter Pedestal Housing
                        const pedGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        pedGrad.addColorStop(0, '#0f172a');
                        pedGrad.addColorStop(0.5, '#020617');
                        pedGrad.addColorStop(1, '#082f49');
                        ctx.fillStyle = pedGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 3);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        // 2. Volumetric 3D Forcefield Barrier Projection
                        const pAlpha = 0.45 + Math.sin(this.animTick * 0.15) * 0.25;
                        ctx.save();
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 14;
                        ctx.fillStyle = `rgba(0, 240, 255, ${pAlpha * 0.35})`;
                        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

                        // Animated Phasing Cyan Wireframe
                        ctx.strokeStyle = `rgba(0, 240, 255, ${pAlpha})`;
                        ctx.lineWidth = 1.5;
                        if (ctx.setLineDash) {
                            ctx.setLineDash([3, 3]);
                            ctx.lineDashOffset = -this.animTick * 0.6;
                        }
                        ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
                        if (ctx.setLineDash) ctx.setLineDash([]);

                        // 3. Vertical Laser Scanline Sweep
                        const scanY = y + 3 + ((this.animTick * 1.2) % (size - 6));
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(x + 3, scanY);
                        ctx.lineTo(x + size - 3, scanY);
                        ctx.stroke();

                        // Secondary subtle scanlines
                        ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
                        ctx.lineWidth = 0.8;
                        for (let sy = y + 4; sy < y + size - 3; sy += 4) {
                            ctx.beginPath();
                            ctx.moveTo(x + 3, sy);
                            ctx.lineTo(x + size - 3, sy);
                            ctx.stroke();
                        }

                        // 4. Central Emitter Core Lens & Corner Laser Diodes
                        ctx.fillStyle = '#00f0ff';
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.06, 0, Math.PI * 2);
                        ctx.fill();

                        // 4 Corner Laser Lenses
                        const lensOffsets = [
                            [x + 3.5, y + 3.5],
                            [x + size - 3.5, y + 3.5],
                            [x + 3.5, y + size - 3.5],
                            [x + size - 3.5, y + size - 3.5]
                        ];
                        ctx.fillStyle = '#38bdf8';
                        lensOffsets.forEach(([lx, ly]) => {
                            ctx.beginPath();
                            ctx.arc(lx, ly, 1.8, 0, Math.PI * 2);
                            ctx.fill();
                        });
                        ctx.restore();
                        break;
                    }

                    case BLOCK_BOMB: {
                        // 1. Cast-Tungsten Tactical Ordnance Cylindrical Canister
                        const bPulse = 1 + Math.sin(this.animTick * 0.35) * 0.10;
                        const bombGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        bombGrad.addColorStop(0, '#44403c');
                        bombGrad.addColorStop(0.3, '#292524');
                        bombGrad.addColorStop(0.7, '#1c1917');
                        bombGrad.addColorStop(1, '#0c0a09');
                        ctx.fillStyle = bombGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 5);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        // CNC Machined Steel Bevel Rim
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. High-Contrast Yellow/Black Industrial Hazard Chevrons (Top & Bottom Collars)
                        ctx.save();
                        ctx.rect(x + 2, y + 2, size - 4, 5);
                        ctx.rect(x + 2, y + size - 7, size - 4, 5);
                        ctx.clip();
                        ctx.fillStyle = '#eab308';
                        ctx.fillRect(x + 2, y, size - 4, size);
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 3.5;
                        for (let s = -size; s < size * 2; s += 8) {
                            ctx.beginPath();
                            ctx.moveTo(x + s, y + size);
                            ctx.lineTo(x + s + size, y);
                            ctx.stroke();
                        }
                        ctx.restore();

                        // 3. Radioactive Isotope Core Chamber (Liquid Plasma Fuel Viewport)
                        const corePad = size * 0.22;
                        const coreW = size - corePad * 2;
                        ctx.fillStyle = '#0c0a09';
                        ctx.beginPath();
                        ctx.arc(cx, cy, coreW * 0.65, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#f97316';
                        ctx.lineWidth = 1.5;
                        ctx.stroke();

                        // Pulsing Molten Thermonuclear Fuel
                        ctx.save();
                        ctx.translate(cx, cy);
                        ctx.scale(bPulse, bPulse);
                        ctx.shadowColor = '#ea580c';
                        ctx.shadowBlur = 18;

                        const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 0.22);
                        coreGrad.addColorStop(0, '#ffffff');
                        coreGrad.addColorStop(0.35, '#fef08a');
                        coreGrad.addColorStop(0.7, '#ea580c');
                        coreGrad.addColorStop(1, 'rgba(154, 52, 18, 0)');
                        ctx.fillStyle = coreGrad;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
                        ctx.fill();

                        // Center White Hot Ignition Singularity
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.08, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.restore();

                        // 4. Volatile Arcing Sparks from Detonator Cap
                        const sparkTick = this.animTick * 0.25;
                        const sRad = size * 0.28;
                        ctx.strokeStyle = '#fef08a';
                        ctx.shadowColor = '#f59e0b';
                        ctx.shadowBlur = 8;
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(cx + Math.cos(sparkTick) * (sRad * 0.6), cy + Math.sin(sparkTick) * (sRad * 0.6));
                        ctx.lineTo(cx + Math.cos(sparkTick + 0.5) * sRad, cy + Math.sin(sparkTick + 0.5) * sRad);
                        ctx.stroke();

                        // Digital Hazard Status Diode (Flashes red when volatile)
                        const warnBlink = (this.animTick % 20 < 10);
                        ctx.fillStyle = warnBlink ? '#ef4444' : '#7f1d1d';
                        ctx.shadowColor = '#ef4444';
                        ctx.shadowBlur = warnBlink ? 8 : 2;
                        ctx.fillRect(x + 4, cy - 1.5, 3, 3);
                        ctx.fillRect(x + size - 7, cy - 1.5, 3, 3);

                        break;
                    }

                    case BLOCK_MAGNETIC: {
                        // 1. Mag-Lev Anti-Gravity Ambient Hover Glow
                        ctx.save();
                        const levPulse = Math.sin(this.animTick * 0.1) * 2;
                        const magGlow = ctx.createRadialGradient(cx, cy + size * 0.15, size * 0.1, cx, cy + size * 0.15, size * 0.45);
                        magGlow.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
                        magGlow.addColorStop(0.6, 'rgba(168, 85, 247, 0.20)');
                        magGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = magGlow;
                        ctx.beginPath();
                        ctx.arc(cx, cy + size * 0.15, size * 0.45, 0, Math.PI * 2);
                        ctx.fill();

                        // 2. Beveled Dark Alloy Base Container Frame
                        const baseGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        baseGrad.addColorStop(0, '#1e1b4b');
                        baseGrad.addColorStop(0.5, '#0f172a');
                        baseGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = baseGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 6);
                        } else {
                            ctx.rect(x + 2, y + 2, size - 4, size - 4);
                        }
                        ctx.fill();

                        ctx.strokeStyle = '#6366f1';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 3. REALISTIC HORSESHOE MAGNET GEOMETRY
                        const mWidth = size * 0.72;
                        const mHeight = size * 0.72;
                        const mx = cx - mWidth / 2;
                        const my = cy - mHeight / 2 - 1 + levPulse * 0.5;
                        const legW = size * 0.20;
                        const archR = mWidth / 2;

                        ctx.save();
                        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
                        ctx.shadowBlur = 8;
                        ctx.shadowOffsetY = 3;

                        // DRAW RED NORTH PRONG (Left Side)
                        const nGrad = ctx.createLinearGradient(mx, my, mx + legW, my);
                        nGrad.addColorStop(0, '#f87171');
                        nGrad.addColorStop(0.3, '#ef4444');
                        nGrad.addColorStop(0.7, '#dc2626');
                        nGrad.addColorStop(1, '#991b1b');
                        ctx.fillStyle = nGrad;

                        ctx.beginPath();
                        ctx.moveTo(mx, my + size * 0.12);
                        ctx.lineTo(mx + legW, my + size * 0.12);
                        ctx.lineTo(mx + legW, my + mHeight - archR);
                        ctx.bezierCurveTo(mx + legW, my + mHeight - legW, mx, my + mHeight - legW, mx, my + mHeight - archR);
                        ctx.closePath();
                        ctx.fill();

                        // DRAW BLUE SOUTH PRONG (Right Side)
                        const sGrad = ctx.createLinearGradient(mx + mWidth - legW, my, mx + mWidth, my);
                        sGrad.addColorStop(0, '#60a5fa');
                        sGrad.addColorStop(0.3, '#3b82f6');
                        sGrad.addColorStop(0.7, '#2563eb');
                        sGrad.addColorStop(1, '#1d4ed8');
                        ctx.fillStyle = sGrad;

                        ctx.beginPath();
                        ctx.moveTo(mx + mWidth - legW, my + size * 0.12);
                        ctx.lineTo(mx + mWidth, my + size * 0.12);
                        ctx.lineTo(mx + mWidth, my + mHeight - archR);
                        ctx.bezierCurveTo(mx + mWidth, my + mHeight - legW, mx + mWidth - legW, my + mHeight - legW, mx + mWidth - legW, my + mHeight - archR);
                        ctx.closePath();
                        ctx.fill();

                        // DRAW BOTTOM METALLIC HORSESHOE ARCH
                        const archGrad = ctx.createLinearGradient(mx, my + mHeight - archR, mx + mWidth, my + mHeight);
                        archGrad.addColorStop(0, '#dc2626');
                        archGrad.addColorStop(0.35, '#475569');
                        archGrad.addColorStop(0.5, '#64748b');
                        archGrad.addColorStop(0.65, '#475569');
                        archGrad.addColorStop(1, '#2563eb');
                        ctx.fillStyle = archGrad;

                        ctx.beginPath();
                        ctx.arc(cx, my + mHeight - archR, archR, 0, Math.PI, false);
                        ctx.arc(cx, my + mHeight - archR, Math.max(0.1, archR - legW), Math.PI, 0, true);
                        ctx.closePath();
                        ctx.fill();

                        // 4. POLISHED SILVER STEEL POLE TIPS (North & South Caps)
                        const steelGrad = ctx.createLinearGradient(mx, my, mx + mWidth, my + size * 0.12);
                        steelGrad.addColorStop(0, '#f8fafc');
                        steelGrad.addColorStop(0.5, '#cbd5e1');
                        steelGrad.addColorStop(1, '#64748b');
                        ctx.fillStyle = steelGrad;

                        // Left Silver Pole Tip (North)
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(mx, my, legW, size * 0.12, [3, 3, 0, 0]);
                        } else {
                            ctx.rect(mx, my, legW, size * 0.12);
                        }
                        ctx.fill();
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 0.8;
                        ctx.stroke();

                        // Right Silver Pole Tip (South)
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(mx + mWidth - legW, my, legW, size * 0.12, [3, 3, 0, 0]);
                        } else {
                            ctx.rect(mx + mWidth - legW, my, legW, size * 0.12);
                        }
                        ctx.fill();
                        ctx.stroke();

                        // Metallic Specular Bevel Highlights
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(mx + 2, my + size * 0.14);
                        ctx.lineTo(mx + 2, my + mHeight * 0.55);
                        ctx.moveTo(mx + mWidth - legW + 2, my + size * 0.14);
                        ctx.lineTo(mx + mWidth - legW + 2, my + mHeight * 0.55);
                        ctx.stroke();

                        // 5. CRISP BOLD "N" AND "S" POLE LABELS
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `900 ${Math.max(9, Math.floor(size * 0.20))}px sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.shadowColor = '#000000';
                        ctx.shadowBlur = 4;
                        ctx.fillText('N', mx + legW / 2, my + size * 0.28);
                        ctx.fillText('S', mx + mWidth - legW / 2, my + size * 0.28);

                        // 6. ANIMATED MAGNETIC FLUX ARCS (Between N and S)
                        const fluxAnim = (this.animTick * 0.08) % 1;
                        const arcGap = mWidth - legW * 2;

                        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
                        ctx.lineWidth = 1.2;
                        if (ctx.setLineDash) {
                            ctx.setLineDash([3, 3]);
                            ctx.lineDashOffset = -this.animTick * 0.5;
                        }

                        // Upper Magnetic Flux Loop
                        ctx.beginPath();
                        ctx.moveTo(mx + legW * 0.7, my + 2);
                        ctx.quadraticCurveTo(cx, my - size * 0.18, mx + mWidth - legW * 0.7, my + 2);
                        ctx.stroke();

                        // Mid-Gap Magnetic Flux Loop
                        ctx.beginPath();
                        ctx.moveTo(mx + legW * 0.9, my + size * 0.08);
                        ctx.quadraticCurveTo(cx, my - size * 0.06, mx + mWidth - legW * 0.9, my + size * 0.08);
                        ctx.stroke();
                        if (ctx.setLineDash) ctx.setLineDash([]);

                        // Flowing Plasma Sparkle between poles
                        const sparkX = mx + legW + (arcGap) * fluxAnim;
                        const sparkY = my - Math.sin(fluxAnim * Math.PI) * (size * 0.18);
                        ctx.shadowColor = '#38bdf8';
                        ctx.shadowBlur = 10;
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(sparkX, sparkY, 1.8, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                        break;
                    }

                    case BLOCK_STICKY: {
                        // 1. High-Tech Bio-Nanite Adhesive Matrix Reservoir
                        const bColor = bonded ? '#f59e0b' : '#84cc16';
                        const gelGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.65);
                        if (bonded) {
                            gelGrad.addColorStop(0, '#fef3c7');
                            gelGrad.addColorStop(0.3, '#f59e0b');
                            gelGrad.addColorStop(0.7, '#b45309');
                            gelGrad.addColorStop(1, '#451a03');
                        } else {
                            gelGrad.addColorStop(0, '#ecfccb');
                            gelGrad.addColorStop(0.3, '#84cc16');
                            gelGrad.addColorStop(0.7, '#4d7c0f');
                            gelGrad.addColorStop(1, '#14532d');
                        }
                        ctx.fillStyle = gelGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 5);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        // 2. Glossy Fluid Surface Meniscus & Wet Specular Arc
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + 3, y + size * 0.4);
                        ctx.quadraticCurveTo(x + 3, y + 3, x + size * 0.4, y + 3);
                        ctx.stroke();

                        ctx.strokeStyle = bColor;
                        ctx.lineWidth = 1.5;
                        ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);

                        // 3. Perimeter Pneumatic Micro-Suction Adhesion Pads (4 Cardinal Faces)
                        const padOffsets = [
                            [x + size * 0.15, y], [x + size * 0.85 - 5, y],
                            [x + size * 0.15, y + size - 3], [x + size * 0.85 - 5, y + size - 3],
                            [x, y + size * 0.15], [x, y + size * 0.85 - 5],
                            [x + size - 3, y + size * 0.15], [x + size - 3, y + size * 0.85 - 5]
                        ];
                        ctx.fillStyle = bonded ? '#fbbf24' : '#a3e635';
                        padOffsets.forEach(([px, py]) => {
                            ctx.fillRect(px, py, 4, 3);
                        });

                        // 4. Living Fluid Suspended Nanite Cells & Rising Micro-Bubbles
                        const bTick = this.animTick * 0.12;
                        ctx.fillStyle = bonded ? '#fef08a' : '#bef264';
                        for (let ox = -1; ox <= 1; ox++) {
                            for (let oy = -1; oy <= 1; oy++) {
                                const bRadius = 1.8 + Math.sin(bTick + ox * 2 + oy * 3) * 0.7;
                                const bFloat = Math.cos(bTick + ox * 1.5 + oy) * 2;
                                ctx.beginPath();
                                ctx.arc(cx + ox * (size * 0.22), cy + oy * (size * 0.22) + bFloat, bRadius, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        }

                        // 5. Interlocking Titanium Anchor Teeth if Bonded
                        if (bonded) {
                            ctx.fillStyle = '#fde68a';
                            ctx.shadowColor = '#f59e0b';
                            ctx.shadowBlur = 8;
                            ctx.fillRect(x, cy - 3, 4, 6);
                            ctx.fillRect(x + size - 4, cy - 3, 4, 6);
                            ctx.fillRect(cx - 3, y, 6, 4);
                            ctx.fillRect(cx - 3, y + size - 4, 6, 4);

                            // Center amber lock ring
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = 1.5;
                            ctx.beginPath();
                            ctx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
                            ctx.stroke();
                        }
                        break;
                    }

                    case BLOCK_FRAGILE: {
                        // 1. Cryo-Tempered Crystalline Glass Prism Block
                        const fGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        fGrad.addColorStop(0, '#7dd3fc');
                        fGrad.addColorStop(0.25, '#38bdf8');
                        fGrad.addColorStop(0.65, '#0284c7');
                        fGrad.addColorStop(1, '#082f49');
                        ctx.fillStyle = fGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        // 2. Frosted Chamfered Bevel Outer Border with Sub-Zero Sheen
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 3. Multi-Planar Internal Spiderweb Stress Fracture Network
                        const fPulse = 0.5 + Math.sin(this.animTick * 0.1) * 0.35;
                        ctx.strokeStyle = `rgba(224, 242, 254, ${fPulse})`;
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + size - 2, y + size - 2);
                        ctx.moveTo(x + size - 2, y + 2); ctx.lineTo(x + 2, y + size - 2);
                        ctx.moveTo(cx, y + 2); ctx.lineTo(x + size - 2, cy);
                        ctx.moveTo(x + size - 2, cy); ctx.lineTo(cx, y + size - 2);
                        ctx.moveTo(cx, y + size - 2); ctx.lineTo(x + 2, cy);
                        ctx.moveTo(x + 2, cy); ctx.lineTo(cx, y + 2);
                        ctx.stroke();

                        // 4. Central Diamond Specular Refraction Glint
                        const cGlint = Math.sin(this.animTick * 0.15) * 1.5;
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 8;
                        ctx.beginPath();
                        ctx.arc(cx + cGlint, cy - cGlint, size * 0.10, 0, Math.PI * 2);
                        ctx.fill();

                        // 4 Corner Sub-Zero Frost Crystal Nodes
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(x + 3, y + 3, 2.5, 2.5);
                        ctx.fillRect(x + size - 5.5, y + 3, 2.5, 2.5);
                        ctx.fillRect(x + 3, y + size - 5.5, 2.5, 2.5);
                        ctx.fillRect(x + size - 5.5, y + size - 5.5, 2.5, 2.5);
                        break;
                    }

                    case BLOCK_DECOY: {
                        // 1. Carbon-Chassis Projector Pedestal Base
                        const dGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        dGrad.addColorStop(0, '#0c4a6e');
                        dGrad.addColorStop(0.5, '#082f49');
                        dGrad.addColorStop(1, '#02182b');
                        ctx.fillStyle = dGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        ctx.strokeStyle = '#0ea5e9';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. Projected 3D Miniature Holographic Lolo Avatar (Floating Bob)
                        const projA = 0.65 + Math.sin(this.animTick * 0.2) * 0.25;
                        const projBob = Math.sin(this.animTick * 0.1) * 2;
                        ctx.save();
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 12;
                        ctx.fillStyle = `rgba(0, 240, 255, ${projA})`;
                        ctx.beginPath();
                        ctx.arc(cx, cy + projBob, size * 0.22, 0, Math.PI * 2);
                        ctx.fill();

                        // Hologram Eyes & Visor
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(cx - 3, cy - 2 + projBob, 2, 3);
                        ctx.fillRect(cx + 1, cy - 2 + projBob, 2, 3);
                        ctx.restore();

                        // 3. 360° Rotating Radar Sweep Radar Cone
                        ctx.save();
                        ctx.translate(cx, cy);
                        ctx.rotate(this.animTick * 0.08);
                        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(0, 0); ctx.lineTo(0, -size * 0.38);
                        ctx.stroke();

                        // Trailing radar arc
                        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.arc(0, 0, size * 0.38, -Math.PI / 2 - 0.6, -Math.PI / 2);
                        ctx.closePath();
                        ctx.fill();
                        ctx.restore();
                        break;
                    }

                    case BLOCK_ICE: {
                        // 1. Chiseled Glacial Ice Block Body
                        const iceGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        iceGrad.addColorStop(0, '#7dd3fc');
                        iceGrad.addColorStop(0.3, '#0284c7');
                        iceGrad.addColorStop(0.7, '#0369a1');
                        iceGrad.addColorStop(1, '#082f49');
                        ctx.fillStyle = iceGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        // Frosted Edge Crystal Bevel
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. Chiseled Geometric Crystal Facets
                        ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
                        ctx.lineWidth = 1.0;
                        ctx.beginPath();
                        ctx.moveTo(x + 3, y + size * 0.35);
                        ctx.lineTo(x + size * 0.45, y + size * 0.45);
                        ctx.lineTo(x + size * 0.75, y + size * 0.25);
                        ctx.lineTo(x + size - 3, y + size * 0.6);
                        ctx.stroke();

                        // 3. Frozen Internal Air Bubble Inclusions
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
                        ctx.beginPath();
                        ctx.arc(cx - size * 0.15, cy - size * 0.12, 1.8, 0, Math.PI * 2);
                        ctx.arc(cx + size * 0.18, cy + size * 0.15, 2.2, 0, Math.PI * 2);
                        ctx.arc(cx - size * 0.08, cy + size * 0.20, 1.4, 0, Math.PI * 2);
                        ctx.fill();

                        // 4. Sweeping Specular Glacial Glare Reflection
                        const glareShift = Math.sin(this.animTick * 0.05) * (size * 0.1);
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                        ctx.beginPath();
                        ctx.moveTo(x + size * 0.2 + glareShift, y + 2);
                        ctx.lineTo(x + size * 0.6 + glareShift, y + 2);
                        ctx.lineTo(x + size * 0.4 + glareShift, y + size * 0.45);
                        ctx.closePath();
                        ctx.fill();
                        break;
                    }

                    case BLOCK_CRACKED: {
                        // 1. Heavy Ballistic Composite Slab with Fracture
                        const crGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        crGrad.addColorStop(0, '#475569');
                        crGrad.addColorStop(0.35, '#334155');
                        crGrad.addColorStop(0.7, '#1e293b');
                        crGrad.addColorStop(1, '#0f172a');
                        ctx.fillStyle = crGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. Jagged Structural Stress Fissure
                        ctx.strokeStyle = '#00f0ff';
                        ctx.shadowColor = '#00f0ff';
                        ctx.shadowBlur = 10;
                        ctx.lineWidth = 1.8;
                        ctx.beginPath();
                        ctx.moveTo(x + 4, y + 6);
                        ctx.lineTo(cx - 2, cy - 3);
                        ctx.lineTo(cx + 4, cy + 3);
                        ctx.lineTo(x + size - 4, y + size - 6);
                        ctx.stroke();

                        // Exposed internal steel rebar pin
                        ctx.strokeStyle = '#cbd5e1';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(cx - 5, cy + 3);
                        ctx.lineTo(cx + 5, cy - 3);
                        ctx.stroke();
                        break;
                    }

                    case BLOCK_WARP: {
                        // 1. Quantum Displacement Teleporter Housing (Obsidian + Gold)
                        const wGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        wGrad.addColorStop(0, '#1e1b4b');
                        wGrad.addColorStop(0.5, '#0f172a');
                        wGrad.addColorStop(1, '#020617');
                        ctx.fillStyle = wGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) {
                            ctx.roundRect(x + 1.5, y + 1.5, size - 3, size - 3, 4);
                        } else {
                            ctx.rect(x + 1.5, y + 1.5, size - 3, size - 3);
                        }
                        ctx.fill();

                        ctx.strokeStyle = '#c084fc';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();

                        // 2. Central Swirling Quantum Singularity
                        ctx.save();
                        ctx.translate(cx, cy);
                        ctx.rotate(this.animTick * 0.08);
                        ctx.shadowColor = '#c084fc';
                        ctx.shadowBlur = 14;
                        ctx.strokeStyle = '#a855f7';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.25, 0, Math.PI * 1.6);
                        ctx.stroke();

                        ctx.rotate(-this.animTick * 0.16);
                        ctx.strokeStyle = '#00f0ff';
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.15, 0, Math.PI * 1.8);
                        ctx.stroke();

                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(0, 0, size * 0.07, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.restore();
                        break;
                    }

                    case BLOCK_ALLOY:
                    default: {
                        // 1. High-Tech Anti-Gravity Hover Shadow
                        ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
                        ctx.beginPath();
                        if (ctx.roundRect) ctx.roundRect(x + 2, y + 4, size - 4, size - 4, 6);
                        else ctx.rect(x + 2, y + 4, size - 4, size - 4);
                        ctx.fill();

                        // 2. Quantum Glass / Crystal Alloy Body
                        const bodyPulse = 0.5 + Math.sin(this.animTick * 0.1) * 0.5;
                        const alloyGrad = ctx.createLinearGradient(x, y, x + size, y + size);
                        alloyGrad.addColorStop(0, '#7dd3fc');
                        alloyGrad.addColorStop(0.3, '#0284c7');
                        alloyGrad.addColorStop(0.7, '#0f172a');
                        alloyGrad.addColorStop(1, '#020617');
                        
                        ctx.shadowColor = '#0284c7';
                        ctx.shadowBlur = 10;
                        ctx.fillStyle = alloyGrad;
                        ctx.beginPath();
                        if (ctx.roundRect) ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 5);
                        else ctx.rect(x + 2, y + 2, size - 4, size - 4);
                        ctx.fill();
                        ctx.shadowBlur = 0;

                        // Additive Core Energy Glow
                        ctx.globalCompositeOperation = 'lighter';
                        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.6);
                        coreGrad.addColorStop(0, `rgba(56, 189, 248, ${0.4 + bodyPulse * 0.4})`);
                        coreGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
                        ctx.fillStyle = coreGrad;
                        ctx.beginPath();
                        ctx.arc(cx, cy, size * 0.6, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.globalCompositeOperation = 'source-over';

                        // 3. Faceted Glass Bevel Highlights (3D Volume)
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
                        ctx.beginPath();
                        ctx.moveTo(x + 2, y + 2);
                        ctx.lineTo(x + size - 2, y + 2);
                        ctx.lineTo(x + size - 6, y + 6);
                        ctx.lineTo(x + 6, y + 6);
                        ctx.closePath();
                        ctx.fill();

                        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
                        ctx.beginPath();
                        ctx.moveTo(x + 2, y + 2);
                        ctx.lineTo(x + 6, y + 6);
                        ctx.lineTo(x + 6, y + size - 6);
                        ctx.lineTo(x + 2, y + size - 2);
                        ctx.closePath();
                        ctx.fill();

                        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
                        ctx.beginPath();
                        ctx.moveTo(x + size - 2, y + size - 2);
                        ctx.lineTo(x + 6, y + size - 2);
                        ctx.lineTo(x + size - 6, y + size - 6);
                        ctx.lineTo(x + size - 2, y + size - 6);
                        ctx.closePath();
                        ctx.fill();

                        // 4. Central Energy Matrix Symbol / Core
                        ctx.save();
                        ctx.translate(cx, cy);
                        ctx.rotate(this.animTick * 0.02);
                        
                        ctx.strokeStyle = '#bae6fd';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.rect(-size * 0.15, -size * 0.15, size * 0.3, size * 0.3);
                        ctx.stroke();

                        ctx.rotate(-this.animTick * 0.04);
                        ctx.strokeStyle = '#38bdf8';
                        ctx.beginPath();
                        ctx.moveTo(-size * 0.2, 0); ctx.lineTo(size * 0.2, 0);
                        ctx.moveTo(0, -size * 0.2); ctx.lineTo(0, size * 0.2);
                        ctx.stroke();
                        
                        ctx.restore();

                        // 5. Corner Plasma Rivets
                        const rivetOffsets = [[x + 6, y + 6], [x + size - 6, y + 6], [x + 6, y + size - 6], [x + size - 6, y + size - 6]];
                        rivetOffsets.forEach(([rx, ry]) => {
                            ctx.fillStyle = '#0ea5e9';
                            ctx.beginPath();
                            ctx.arc(rx, ry, 2, 0, Math.PI * 2);
                            ctx.fill();
                            ctx.fillStyle = '#ffffff';
                            ctx.beginPath();
                            ctx.arc(rx - 0.5, ry - 0.5, 0.8, 0, Math.PI * 2);
                            ctx.fill();
                        });
                        break;
                    }
                }

                ctx.restore();
            }

            drawFuturisticEgg(ctx, x, y, size, timer) {
                const pulse = 1 + Math.sin(this.animTick * 0.22) * 0.05;
                const isExpiring = timer < 180;
                const eggColor = isExpiring && (this.animTick % 10 < 5) ? '#f43f5e' : '#00f0ff';
                const eggCore = isExpiring ? '#fda4af' : '#cffafe';
                const eWidth = size * 0.30;
                const eHeight = size * 0.40;

                ctx.save();
                ctx.translate(x + size / 2, y + size / 2);
                ctx.scale(pulse, pulse);

                // 1. Soft Ambient Volumetric Ground Contact Shadow
                ctx.fillStyle = 'rgba(2, 6, 18, 0.65)';
                ctx.beginPath();
                ctx.ellipse(0, size * 0.38, size * 0.32, size * 0.10, 0, 0, Math.PI * 2);
                ctx.fill();

                // 2. High-Tech Polycarbonate Bio-Stasis Capsule Chamber
                ctx.shadowColor = eggColor;
                ctx.shadowBlur = 20;

                const stasisGrad = ctx.createRadialGradient(-eWidth * 0.3, -eHeight * 0.3, 2, 0, 0, eHeight);
                if (isExpiring) {
                    stasisGrad.addColorStop(0, 'rgba(254, 205, 211, 0.85)');
                    stasisGrad.addColorStop(0.35, 'rgba(244, 63, 94, 0.65)');
                    stasisGrad.addColorStop(0.75, 'rgba(190, 18, 60, 0.45)');
                    stasisGrad.addColorStop(1, 'rgba(76, 5, 25, 0.35)');
                } else {
                    stasisGrad.addColorStop(0, 'rgba(207, 250, 254, 0.85)');
                    stasisGrad.addColorStop(0.35, 'rgba(56, 189, 248, 0.65)');
                    stasisGrad.addColorStop(0.75, 'rgba(2, 132, 199, 0.45)');
                    stasisGrad.addColorStop(1, 'rgba(8, 47, 73, 0.35)');
                }
                ctx.fillStyle = stasisGrad;
                ctx.beginPath();
                ctx.ellipse(0, 0, eWidth, eHeight, 0, 0, Math.PI * 2);
                ctx.fill();

                // Outer Cryo-Barrier Rim
                ctx.strokeStyle = eggColor;
                ctx.lineWidth = 1.8;
                ctx.stroke();

                // 3. Top & Bottom Titanium Containment Bulkhead Collars
                const collarW = eWidth * 1.5;
                const collarH = size * 0.09;
                const collarGrad = ctx.createLinearGradient(-collarW / 2, 0, collarW / 2, 0);
                collarGrad.addColorStop(0, '#64748b');
                collarGrad.addColorStop(0.5, '#cbd5e1');
                collarGrad.addColorStop(1, '#475569');
                ctx.fillStyle = collarGrad;

                // Top Collar
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(-collarW / 2, -eHeight - 2, collarW, collarH, 2);
                } else {
                    ctx.rect(-collarW / 2, -eHeight - 2, collarW, collarH);
                }
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 0.8;
                ctx.stroke();

                // Bottom Collar
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(-collarW / 2, eHeight - collarH + 2, collarW, collarH, 2);
                } else {
                    ctx.rect(-collarW / 2, eHeight - collarH + 2, collarW, collarH);
                }
                ctx.fill();
                ctx.stroke();

                // Collar Hex Bolts & Pressure Status LEDs
                ctx.fillStyle = isExpiring ? '#f43f5e' : '#38bdf8';
                ctx.fillRect(-collarW * 0.35, -eHeight, 2.5, 2.5);
                ctx.fillRect(collarW * 0.35 - 2.5, -eHeight, 2.5, 2.5);
                ctx.fillRect(-collarW * 0.35, eHeight - 2, 2.5, 2.5);
                ctx.fillRect(collarW * 0.35 - 2.5, eHeight - 2, 2.5, 2.5);

                // 4. Trapped Organic Creature Embryo Silhouette with Fluid Breathing Bob
                const creatureBreath = Math.sin(this.animTick * 0.15) * 1.5;
                ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
                ctx.beginPath();
                ctx.arc(0, creatureBreath, size * 0.15, 0, Math.PI * 2);
                ctx.fill();

                // Embryo eye sensor glint
                ctx.fillStyle = isExpiring ? '#ffffff' : '#fef08a';
                ctx.fillRect(-size * 0.05, -2 + creatureBreath, 2.5, 2);
                ctx.fillRect(size * 0.02, -2 + creatureBreath, 2.5, 2);

                // 5. Rising Cryo-Fluid Suspension Micro-Bubbles
                const bTick = this.animTick * 0.1;
                ctx.fillStyle = eggCore;
                for (let b = 0; b < 3; b++) {
                    const bx = Math.sin(bTick + b * 2) * (eWidth * 0.5);
                    const by = ((bTick * 8 + b * 12) % (eHeight * 1.6)) - (eHeight * 0.8);
                    ctx.beginPath();
                    ctx.arc(bx, -by, 1.3, 0, Math.PI * 2);
                    ctx.fill();
                }

                // 6. Equatorial Gyroscopic Magnetic Confinement Rings
                ctx.save();
                const bandRot = Math.sin(this.animTick * 0.08) * (eHeight * 0.35);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.ellipse(0, bandRot, eWidth * 0.85, size * 0.07, 0, 0, Math.PI * 2);
                ctx.stroke();

                // Counter magnetic flux band
                ctx.strokeStyle = isExpiring ? '#f43f5e' : '#38bdf8';
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.ellipse(0, -bandRot, eWidth * 0.75, size * 0.05, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();

                // 7. Dynamic Curved Glass Specular Highlight Arc
                ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
                ctx.beginPath();
                ctx.ellipse(-eWidth * 0.45, -eHeight * 0.35, eWidth * 0.25, size * 0.06, -Math.PI / 4, 0, Math.PI * 2);
                ctx.fill();

                ctx.restore();
            }

            drawFuturisticEnemy(ctx, enemy, x, y, size) {
                const cx = x + size / 2;
                const cy = y + size / 2;
                const type = enemy.type || 'medusa';
                const remainingHearts = this.countRemainingHearts();
                ctx.save();

                // --- 1. SNAKEY (Docile Bio-Serpent Drone / Pushable Egg Creature) ---
                if (type === 'snake') {
                    const dir = enemy.dir || 'down';
                    ctx.save();
                    ctx.translate(cx, cy);
                    let sAngle = 0;
                    if (dir === 'up') sAngle = Math.PI;
                    else if (dir === 'left') sAngle = Math.PI / 2;
                    else if (dir === 'right') sAngle = -Math.PI / 2;
                    else sAngle = 0; // down
                    ctx.rotate(sAngle);

                    // Undulating 5-segment tail coils with fluid sinusoidal kinematics
                    const t = this.animTick * 0.12;
                    for (let s = 4; s >= 1; s--) {
                        const sx = Math.sin(t + s * 0.9) * (size * 0.15);
                        const sy = (s * size * 0.085) - size * 0.04;
                        ctx.fillStyle = '#065f46';
                        ctx.beginPath();
                        ctx.arc(sx, sy, size * (0.24 - s * 0.025), 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#34d399';
                        ctx.lineWidth = 1;
                        ctx.stroke();
                    }

                    // Serpent Armored Head with Breathing Bob
                    const headBob = Math.sin(t) * 2.5;
                    const hx = 0;
                    const hy = -size * 0.08 + headBob;

                    // Bio-Stasis Hexagon Aura (Indicates it can be egged/pushed)
                    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
                    ctx.lineWidth = 1;
                    ctx.setLineDash([2, 4]);
                    ctx.strokeRect(-size * 0.32, -size * 0.32, size * 0.64, size * 0.64);
                    ctx.setLineDash([]);

                    ctx.shadowColor = '#00ff9d';
                    ctx.shadowBlur = 14;
                    ctx.fillStyle = '#059669';
                    ctx.beginPath();
                    ctx.arc(hx, hy, size * 0.22, 0, Math.PI * 2);
                    ctx.fill();

                    // Emerald Scaled Armor Crown
                    ctx.fillStyle = '#34d399';
                    ctx.beginPath();
                    ctx.arc(hx, hy - size * 0.04, size * 0.14, 0, Math.PI * 2);
                    ctx.fill();

                    // Docile Green Cyber Eyes (Soft Glow)
                    ctx.fillStyle = '#00ff9d';
                    ctx.fillRect(hx - size * 0.12, hy - size * 0.04, 3.5, 4);
                    ctx.fillRect(hx + size * 0.08, hy - size * 0.04, 3.5, 4);

                    // Extending/Retracting Infrared Sensor Tongue
                    if (this.animTick % 60 < 25) {
                        ctx.strokeStyle = '#ff0055';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(hx, hy + size * 0.16);
                        ctx.lineTo(hx, hy + size * 0.28);
                        ctx.lineTo(hx - 2.5, hy + size * 0.33);
                        ctx.moveTo(hx, hy + size * 0.28);
                        ctx.lineTo(hx + 2.5, hy + size * 0.33);
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                // --- 2. CARDINAL MEDUSA SENTINEL (`medusa` - 4-Way Anti-Grav Death Ray) ---
                else if (type === 'medusa') {
                    const bob = Math.sin(this.animTick * 0.08) * 3;
                    const my = cy + bob;

                    // 1. Anti-Gravity Magnetic Repulsion Ground Rings (Physics Tell)
                    const gravPulse = (this.animTick * 0.05) % 1;
                    ctx.strokeStyle = 'rgba(255, 0, 127, 0.45)';
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.ellipse(cx, y + size * 0.88, (size * 0.35) * (0.6 + gravPulse * 0.4), (size * 0.1) * (0.6 + gravPulse * 0.4), 0, 0, Math.PI * 2);
                    ctx.stroke();

                    // 2. High-Contrast Cardinal Hazard Brackets (North, South, East, West)
                    ctx.save();
                    ctx.strokeStyle = 'rgba(255, 0, 127, 0.8)';
                    ctx.lineWidth = 1.8;
                    const nDist = size * 0.42;
                    // North Bracket [^]
                    ctx.beginPath();
                    ctx.moveTo(cx - 5, my - nDist); ctx.lineTo(cx, my - nDist - 3); ctx.lineTo(cx + 5, my - nDist);
                    // South Bracket [v]
                    ctx.moveTo(cx - 5, my + nDist); ctx.lineTo(cx, my + nDist + 3); ctx.lineTo(cx + 5, my + nDist);
                    // West Bracket [<]
                    ctx.moveTo(cx - nDist, my - 5); ctx.lineTo(cx - nDist - 3, my); ctx.lineTo(cx - nDist, my + 5);
                    // East Bracket [>]
                    ctx.moveTo(cx + nDist, my - 5); ctx.lineTo(cx + nDist + 3, my); ctx.lineTo(cx + nDist, my + 5);
                    ctx.stroke();
                    ctx.restore();

                    // 3. 4 Heavy Cardinal Rail Collimators (N, S, E, W)
                    ctx.save();
                    ctx.translate(cx, my);
                    for (let a = 0; a < 4; a++) {
                        ctx.save();
                        ctx.rotate(a * Math.PI / 2);
                        // Heavy Cardinal Rail Block
                        ctx.fillStyle = '#831843';
                        ctx.strokeStyle = '#f43f5e';
                        ctx.lineWidth = 1.2;
                        ctx.fillRect(-4, -size * 0.41, 8, size * 0.18);
                        ctx.strokeRect(-4, -size * 0.41, 8, size * 0.18);

                        // Neon Plasma Collimator Core
                        ctx.fillStyle = '#ff007f';
                        ctx.shadowColor = '#ff007f';
                        ctx.shadowBlur = 10;
                        ctx.fillRect(-2, -size * 0.39, 4, 6);

                        // Muzzle Spark Node
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(-1.5, -size * 0.42, 3, 3);
                        ctx.restore();
                    }

                    // 4. Heavy Spherical Armored Core Hull
                    ctx.shadowColor = '#ff0055';
                    ctx.shadowBlur = 18;
                    ctx.fillStyle = '#1e1b4b';
                    ctx.strokeStyle = '#ff007f';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // Concentric Crimson Inner Shield
                    ctx.fillStyle = '#500724';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.18, 0, Math.PI * 2);
                    ctx.fill();

                    // 5. Bold Animated Cardinal Crosshair Reticle [+] in Core
                    ctx.shadowColor = '#ff007f';
                    ctx.shadowBlur = 12;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2.4;
                    const cr = size * 0.12;
                    ctx.beginPath();
                    ctx.moveTo(0, -cr); ctx.lineTo(0, cr);
                    ctx.moveTo(-cr, 0); ctx.lineTo(cr, 0);
                    ctx.stroke();

                    // Pulsing Cardinal Laser Eye
                    ctx.fillStyle = '#ff0055';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.07 + Math.sin(this.animTick * 0.15) * 1.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- 3. DIAGONAL MEDUSA SENTINEL (`medusa_diag` - 45° X-Ray Interceptor Sentry) ---
                else if (type === 'medusa_diag') {
                    const bob = Math.sin(this.animTick * 0.08) * 3;
                    const my = cy + bob;

                    // 1. High-Contrast 4-Corner Diagonal Hazard Chevrons (Clear Visual Warning of 45° Threat)
                    ctx.save();
                    ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
                    ctx.lineWidth = 1.8;
                    const cDist = size * 0.44;
                    const cArm = 6;
                    // Top-Left (NW ↖)
                    ctx.beginPath();
                    ctx.moveTo(cx - cDist, my - cDist + cArm);
                    ctx.lineTo(cx - cDist, my - cDist);
                    ctx.lineTo(cx - cDist + cArm, my - cDist);
                    // Top-Right (NE ↗)
                    ctx.moveTo(cx + cDist - cArm, my - cDist);
                    ctx.lineTo(cx + cDist, my - cDist);
                    ctx.lineTo(cx + cDist, my - cDist + cArm);
                    // Bottom-Left (SW ↙)
                    ctx.moveTo(cx - cDist, my + cDist - cArm);
                    ctx.lineTo(cx - cDist, my + cDist);
                    ctx.lineTo(cx - cDist + cArm, my + cDist);
                    // Bottom-Right (SE ↘)
                    ctx.moveTo(cx + cDist - cArm, my + cDist);
                    ctx.lineTo(cx + cDist, my + cDist);
                    ctx.lineTo(cx + cDist, my + cDist - cArm);
                    ctx.stroke();

                    // Subtle pulsating diagonal hazard guide vectors
                    ctx.strokeStyle = `rgba(216, 70, 239, ${0.25 + Math.sin(this.animTick * 0.1) * 0.12})`;
                    ctx.lineWidth = 1.2;
                    ctx.setLineDash([2, 4]);
                    ctx.beginPath();
                    ctx.moveTo(cx - size * 0.15, my - size * 0.15); ctx.lineTo(cx - cDist, my - cDist);
                    ctx.moveTo(cx + size * 0.15, my - size * 0.15); ctx.lineTo(cx + cDist, my - cDist);
                    ctx.moveTo(cx - size * 0.15, my + size * 0.15); ctx.lineTo(cx - cDist, my + cDist);
                    ctx.moveTo(cx + size * 0.15, my + size * 0.15); ctx.lineTo(cx + cDist, my + cDist);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.restore();

                    // 2. 4 Heavy Diagonal Rail-Cannon Pylons (Fixed at 45°, 135°, 225°, 315°)
                    // Forming an unmistakable "✕" Cross-Frame Silhouette!
                    ctx.save();
                    ctx.translate(cx, my);
                    for (let a = 0; a < 4; a++) {
                        const ang = (Math.PI / 4) + (a * Math.PI / 2); // 45°, 135°, 225°, 315°
                        ctx.save();
                        ctx.rotate(ang);

                        // Heavy Armored Rail Cannon Strut
                        ctx.fillStyle = '#2e1065';
                        ctx.strokeStyle = '#c084fc';
                        ctx.lineWidth = 1.3;
                        ctx.beginPath();
                        ctx.moveTo(size * 0.1, -3.5);
                        ctx.lineTo(size * 0.35, -5.5);
                        ctx.lineTo(size * 0.42, -2.5);
                        ctx.lineTo(size * 0.42, 2.5);
                        ctx.lineTo(size * 0.35, 5.5);
                        ctx.lineTo(size * 0.1, 3.5);
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();

                        // Amethyst Rail Super-Capacitor Glow
                        ctx.fillStyle = '#c084fc';
                        ctx.fillRect(size * 0.22, -2, size * 0.14, 4);

                        // Firing Muzzle Emitter & Capacitor Spark Tip
                        ctx.shadowColor = '#d946ef';
                        ctx.shadowBlur = 12;
                        ctx.fillStyle = '#fae8ff';
                        ctx.fillRect(size * 0.40 - 1, -3, 4.5, 6);

                        // Diagonal Ionic Back-Thruster Plume
                        const tPulse = 3.5 + Math.sin(this.animTick * 0.3 + a) * 2;
                        ctx.fillStyle = '#d946ef';
                        ctx.fillRect(size * 0.43, -1.5, tPulse, 3);

                        ctx.restore();
                    }

                    // 3. Central Obsidian-Amethyst Shield Matrix Chassis (Distinct 8-sided polygon)
                    ctx.shadowColor = '#a855f7';
                    ctx.shadowBlur = 18;
                    ctx.fillStyle = '#1e1b4b';
                    ctx.strokeStyle = '#c084fc';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    for (let i = 0; i < 8; i++) {
                        const r = (i % 2 === 1) ? (size * 0.26) : (size * 0.21);
                        const a = i * Math.PI / 4;
                        const px = Math.cos(a) * r;
                        const py = Math.sin(a) * r;
                        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();

                    // Inner Amethyst Energy Core
                    ctx.fillStyle = '#3b0764';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
                    ctx.fill();

                    // 4. Bold Static Diagonal Crosshair Reticle [✕] in Core
                    ctx.shadowColor = '#f0abfc';
                    ctx.shadowBlur = 12;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2.4;
                    const rx = size * 0.11;
                    ctx.beginPath();
                    ctx.moveTo(-rx, -rx); ctx.lineTo(rx, rx);
                    ctx.moveTo(rx, -rx); ctx.lineTo(-rx, rx);
                    ctx.stroke();

                    // Center Radiant Violet Lens
                    ctx.fillStyle = '#f472b6';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.06 + Math.sin(this.animTick * 0.2) * 1.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- 4. OMNI STAR SENTINEL (`medusa_omni` - 360° 8-Way Hyper-Matter Fortress) ---
                else if (type === 'medusa_omni') {
                    const bob = Math.sin(this.animTick * 0.08) * 3;
                    const my = cy + bob;

                    // 1. Spinning 8-Point Star Corona & Focal Array
                    ctx.save();
                    ctx.translate(cx, my);

                    // 8 Perimeter Firing Collimators (Alternating Cyan Cardinal & Pink Diagonal)
                    for (let a = 0; a < 8; a++) {
                        const ang = (Math.PI * 2 * a) / 8;
                        const isDiag = a % 2 !== 0;
                        const colColor = isDiag ? '#ff007f' : '#00f0ff';
                        const colBg = isDiag ? '#831843' : '#0369a1';

                        ctx.save();
                        ctx.rotate(ang);
                        ctx.fillStyle = colBg;
                        ctx.strokeStyle = colColor;
                        ctx.lineWidth = 1.2;
                        ctx.fillRect(-3, -size * 0.42, 6, size * 0.18);
                        ctx.strokeRect(-3, -size * 0.42, 6, size * 0.18);

                        // Glowing Firing Tip
                        ctx.fillStyle = colColor;
                        ctx.shadowColor = colColor;
                        ctx.shadowBlur = 8;
                        ctx.fillRect(-1.5, -size * 0.43, 3, 4);
                        ctx.restore();
                    }

                    // Rotating Dual-Color Halo Rings
                    ctx.rotate(this.animTick * 0.05);
                    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
                    ctx.lineWidth = 1.2;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.rotate(-this.animTick * 0.1);

                    // 2. Heavy Octagonal Apex Fortress Shell
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 20;
                    ctx.fillStyle = '#090d16';
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    for (let a = 0; a < 8; a++) {
                        const ang = (Math.PI * 2 * a) / 8;
                        const px = Math.cos(ang) * (size * 0.27);
                        const py = Math.sin(ang) * (size * 0.27);
                        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();

                    // 3. Bold 8-Way Star Reticle [★] in Core
                    ctx.shadowColor = '#facc15';
                    ctx.shadowBlur = 14;
                    ctx.strokeStyle = '#fde047';
                    ctx.lineWidth = 2;
                    const sr = size * 0.14;
                    ctx.beginPath();
                    // Cardinal +
                    ctx.moveTo(0, -sr); ctx.lineTo(0, sr);
                    ctx.moveTo(-sr, 0); ctx.lineTo(sr, 0);
                    // Diagonal ✕
                    const sdr = sr * 0.72;
                    ctx.moveTo(-sdr, -sdr); ctx.lineTo(sdr, sdr);
                    ctx.moveTo(sdr, -sdr); ctx.lineTo(-sdr, sdr);
                    ctx.stroke();

                    // Hyper-Matter Dual-Color Swirling Core
                    ctx.fillStyle = '#00f0ff';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.08 + Math.sin(this.animTick * 0.2) * 1.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, 3, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- 5. DIRECTIONAL CYBER TURRET (`turret` - Heavy Fixed Railgun Battery) ---
                else if (type === 'turret') {
                    // Fortified Hexagonal Base Anchored to Ground
                    ctx.fillStyle = '#1e293b';
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    for (let a = 0; a < 6; a++) {
                        const ang = (Math.PI * 2 * a) / 6;
                        const px = cx + Math.cos(ang) * (size * 0.34);
                        const py = cy + Math.sin(ang) * (size * 0.34);
                        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();

                    // Directional Railgun Barrels + Direction Chevrons (Clear Visual Tell for all 1-8 directions)
                    const dirs = enemy.dirs || (enemy.dir ? [enemy.dir] : ['down']);
                    dirs.forEach(dName => {
                        const v = (typeof dName === 'string' ? DIR_MAP[dName] : dName) || { dx: 0, dy: 1 };
                        const isDiag = v.dx !== 0 && v.dy !== 0;
                        const barrelColor = isDiag ? '#c084fc' : '#38bdf8';
                        const barrelBg = isDiag ? '#3b0764' : '#0369a1';
                        const sparkColor = isDiag ? '#f0abfc' : '#00f0ff';

                        // Firing Chevron on Base
                        ctx.fillStyle = barrelColor;
                        ctx.fillRect(cx + v.dx * (size * 0.16) - 2, cy + v.dy * (size * 0.16) - 2, 4, 4);

                        // Extended Heavy Plasma Railgun Barrel
                        ctx.fillStyle = barrelBg;
                        ctx.strokeStyle = isDiag ? '#e879f9' : '#ff007f';
                        ctx.lineWidth = 1.2;
                        const bx = cx + v.dx * (size * 0.26) - 3.5;
                        const by = cy + v.dy * (size * 0.26) - 3.5;
                        ctx.fillRect(bx, by, 7, 7);
                        ctx.strokeRect(bx, by, 7, 7);

                        // Glowing Muzzle Capacitor Spark
                        ctx.fillStyle = sparkColor;
                        ctx.shadowColor = sparkColor;
                        ctx.shadowBlur = 8;
                        ctx.fillRect(cx + v.dx * (size * 0.33) - 2, cy + v.dy * (size * 0.33) - 2, 4, 4);
                        ctx.shadowBlur = 0;
                    });

                    // Subtle Holographic Danger Guidelines along Firing Vectors
                    ctx.save();
                    dirs.forEach(dName => {
                        const v = (typeof dName === 'string' ? DIR_MAP[dName] : dName) || { dx: 0, dy: 1 };
                        const isDiag = v.dx !== 0 && v.dy !== 0;
                        ctx.strokeStyle = isDiag ? 'rgba(192, 132, 252, 0.45)' : 'rgba(255, 0, 127, 0.35)';
                        ctx.lineWidth = 1.2;
                        ctx.setLineDash([2, 4]);
                        ctx.beginPath();
                        ctx.moveTo(cx + v.dx * (size * 0.35), cy + v.dy * (size * 0.35));
                        ctx.lineTo(cx + v.dx * (size * 0.65), cy + v.dy * (size * 0.65));
                        ctx.stroke();
                    });
                    ctx.restore();

                    // Center Targeting Turret Dome with Hazard LED
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = '#0284c7';
                    ctx.beginPath();
                    ctx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ff007f';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 6. DON MEDUSA PATROL SENTINEL (`don_medusa` - Mobile Boss Patrol Craft) ---
                else if (type === 'don_medusa') {
                    const bob = Math.sin(this.animTick * 0.1) * 3;
                    const dy = cy + bob;

                    // Dual High-Power Anti-Gravity Repulsor Thrusters (Hover Physics)
                    const thrustPulse = Math.sin(this.animTick * 0.6) * 3;
                    ctx.fillStyle = '#00f0ff';
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 16;
                    ctx.beginPath();
                    ctx.arc(cx - size * 0.2, dy + size * 0.24 + thrustPulse, 5, 0, Math.PI * 2);
                    ctx.arc(cx + size * 0.2, dy + size * 0.24 + thrustPulse, 5, 0, Math.PI * 2);
                    ctx.fill();

                    // Heavy Armored Hull with Spiked Blast Wings
                    ctx.shadowColor = '#ff0055';
                    ctx.shadowBlur = 20;
                    ctx.fillStyle = '#1e1b4b';
                    ctx.beginPath();
                    ctx.moveTo(cx, dy - size * 0.34);
                    ctx.lineTo(cx + size * 0.38, dy - size * 0.1);
                    ctx.lineTo(cx + size * 0.3, dy + size * 0.22);
                    ctx.lineTo(cx - size * 0.3, dy + size * 0.22);
                    ctx.lineTo(cx - size * 0.38, dy - size * 0.1);
                    ctx.closePath();
                    ctx.fill();

                    // Patrol Axis Motion Vector Chevrons (Tell: Horizontal vs Vertical)
                    const isVert = enemy.axis === 'vertical' || enemy.axis === 'y';
                    ctx.fillStyle = '#38bdf8';
                    if (isVert) {
                        // Up/Down Arrows on Wings
                        ctx.fillRect(cx - size * 0.28, dy - 6, 3, 12);
                        ctx.fillRect(cx + size * 0.25, dy - 6, 3, 12);
                    } else {
                        // Left/Right Arrows on Wings
                        ctx.fillRect(cx - size * 0.32, dy - 1.5, 12, 3);
                        ctx.fillRect(cx + size * 0.2, dy - 1.5, 12, 3);
                    }

                    // Sweeping Red Laser Radar Scanner Visor (Real-Time Sweep Tell)
                    ctx.fillStyle = '#0f172a';
                    ctx.fillRect(cx - size * 0.24, dy - size * 0.08, size * 0.48, 8);
                    const scanX = cx + Math.sin(this.animTick * 0.15) * (size * 0.18);
                    ctx.shadowColor = '#ff0055';
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = '#ff0055';
                    ctx.fillRect(scanX - 3.5, dy - size * 0.08, 7, 8);
                }

                // --- 7. GOL MECH-DRAGON (`gol` - Dormant Gargoyle / Awakened Incinerator) ---
                else if (type === 'gol') {
                    const isAwake = remainingHearts === 0;
                    const dragonColor = isAwake ? '#f97316' : '#64748b';
                    const glowColor = isAwake ? '#ff5500' : '#334155';
                    const dir = enemy.dir || 'down';

                    ctx.save();
                    ctx.translate(cx, cy);
                    let gAngle = 0;
                    if (dir === 'up') gAngle = Math.PI;
                    else if (dir === 'left') gAngle = Math.PI / 2;
                    else if (dir === 'right') gAngle = -Math.PI / 2;
                    else gAngle = 0; // down
                    ctx.rotate(gAngle);

                    // Dragon Head Chassis
                    ctx.shadowColor = glowColor;
                    ctx.shadowBlur = isAwake ? 24 : 6;
                    ctx.fillStyle = isAwake ? '#ea580c' : '#334155';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 0.34);
                    ctx.lineTo(size * 0.34, size * 0.05);
                    ctx.lineTo(size * 0.22, size * 0.32);
                    ctx.lineTo(-size * 0.22, size * 0.32);
                    ctx.lineTo(-size * 0.34, size * 0.05);
                    ctx.closePath();
                    ctx.fill();

                    // Dragon Horns
                    ctx.fillStyle = dragonColor;
                    ctx.beginPath();
                    ctx.moveTo(-size * 0.2, -size * 0.15);
                    ctx.lineTo(-size * 0.36, -size * 0.36);
                    ctx.lineTo(-size * 0.12, -size * 0.22);
                    ctx.moveTo(size * 0.2, -size * 0.15);
                    ctx.lineTo(size * 0.36, -size * 0.36);
                    ctx.lineTo(size * 0.12, -size * 0.22);
                    ctx.fill();

                    if (isAwake) {
                        // AWAKENED: Blazing Solar Magma Veins & Incinerator Maw
                        ctx.fillStyle = '#fef08a';
                        ctx.shadowColor = '#ffff00';
                        ctx.shadowBlur = 14;
                        ctx.beginPath();
                        ctx.arc(-size * 0.12, -size * 0.06, 4, 0, Math.PI * 2);
                        ctx.arc(size * 0.12, -size * 0.06, 4, 0, Math.PI * 2);
                        ctx.fill();

                        // Open Incinerator Maw Charging a Boiling Fireball Sphere
                        ctx.fillStyle = '#b91c1c';
                        ctx.fillRect(-size * 0.14, size * 0.08, size * 0.28, size * 0.18);

                        // Swirling Plasma Fireball Core
                        const fBallSize = size * 0.09 + Math.sin(this.animTick * 0.3) * 1.5;
                        ctx.shadowColor = '#ffea00';
                        ctx.shadowBlur = 16;
                        ctx.fillStyle = '#ffea00';
                        ctx.beginPath();
                        ctx.arc(0, size * 0.17, fBallSize, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(0, size * 0.17, fBallSize * 0.5, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        // DORMANT: Cute Sleeping Dragon with Closed Eyes & Floating Snooze zZz
                        ctx.strokeStyle = '#94a3b8';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(-size * 0.14, -size * 0.04);
                        ctx.lineTo(-size * 0.06, -size * 0.04);
                        ctx.moveTo(size * 0.06, -size * 0.04);
                        ctx.lineTo(size * 0.14, -size * 0.04);
                        ctx.stroke();

                        // Soft cooling chest pulse
                        ctx.fillStyle = 'rgba(255, 120, 0, 0.25)';
                        ctx.beginPath();
                        ctx.arc(0, size * 0.14, size * 0.1, 0, Math.PI * 2);
                        ctx.fill();

                        // Cute Floating Neon Snooze zZz
                        const zFloat = (this.animTick * 0.04) % 1;
                        ctx.font = 'bold 8px "Orbitron", sans-serif';
                        ctx.fillStyle = `rgba(251, 191, 36, ${1 - zFloat})`;
                        ctx.fillText('z', size * 0.18 + zFloat * 4, -size * 0.15 - zFloat * 10);
                        ctx.font = 'bold 6px "Orbitron", sans-serif';
                        ctx.fillText('z', size * 0.12 + zFloat * 3, -size * 0.08 - zFloat * 8);
                    }
                    ctx.restore();
                }

                // --- 8. LEEPER DISRUPTOR NANOBOT (`leeper` - Bouncing EMP Hare / Discharged Cover Block) ---
                else if (type === 'leeper') {
                    if (enemy.isAsleep) {
                        // ASLEEP: Heavy Solid Hexagonal EMP Ground Cover Block (0% Battery)
                        ctx.fillStyle = '#334155';
                        ctx.strokeStyle = '#64748b';
                        ctx.lineWidth = 1.8;
                        ctx.fillRect(cx - size * 0.28, cy - size * 0.28, size * 0.56, size * 0.56);
                        ctx.strokeRect(cx - size * 0.28, cy - size * 0.28, size * 0.56, size * 0.56);

                        // Cooling vent lines
                        ctx.strokeStyle = '#1e293b';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.moveTo(cx - size * 0.18, cy - 4); ctx.lineTo(cx + size * 0.18, cy - 4);
                        ctx.moveTo(cx - size * 0.18, cy + 4); ctx.lineTo(cx + size * 0.18, cy + 4);
                        ctx.stroke();

                        // Sleeping Electric Zaps & Snooze Text
                        const lzFloat = (this.animTick * 0.05) % 1;
                        ctx.font = 'bold 7px "Orbitron", sans-serif';
                        ctx.fillStyle = `rgba(56, 189, 248, ${1 - lzFloat})`;
                        ctx.fillText('zZ', cx + size * 0.12 + lzFloat * 3, cy - size * 0.2 - lzFloat * 8);

                        // Residual blue discharge micro-arc
                        if (this.animTick % 45 < 6) {
                            ctx.strokeStyle = '#00f0ff';
                            ctx.lineWidth = 1.5;
                            ctx.beginPath();
                            ctx.moveTo(cx - size * 0.12, cy);
                            ctx.lineTo(cx, cy - 3);
                            ctx.lineTo(cx + size * 0.12, cy + 2);
                            ctx.stroke();
                        }
                    } else {
                        // ACTIVE: Bouncing Spring-Hare with Electrostatic Lightning Arcs
                        const hop = Math.abs(Math.sin(this.animTick * 0.28)) * 5;
                        const ly = cy - hop;

                        // Twin Spring Radar Ears
                        ctx.strokeStyle = '#facc15';
                        ctx.lineWidth = 2.2;
                        ctx.beginPath();
                        ctx.moveTo(cx - size * 0.1, ly - size * 0.18);
                        ctx.lineTo(cx - size * 0.2, ly - size * 0.38);
                        ctx.moveTo(cx + size * 0.1, ly - size * 0.18);
                        ctx.lineTo(cx + size * 0.2, ly - size * 0.38);
                        ctx.stroke();

                        // Electrostatic Lightning Bolt between ears (EMP Hazard Tell)
                        ctx.strokeStyle = '#fef08a';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(cx - size * 0.18, ly - size * 0.34);
                        ctx.lineTo(cx, ly - size * 0.26 + (Math.random() - 0.5) * 3);
                        ctx.lineTo(cx + size * 0.18, ly - size * 0.34);
                        ctx.stroke();

                        // Body Sphere
                        ctx.shadowColor = '#facc15';
                        ctx.shadowBlur = 16;
                        ctx.fillStyle = '#ca8a04';
                        ctx.beginPath();
                        ctx.arc(cx, ly, size * 0.24, 0, Math.PI * 2);
                        ctx.fill();

                        // Flashing High-Voltage EMP Warning Visor
                        ctx.fillStyle = '#fef08a';
                        ctx.fillRect(cx - size * 0.14, ly - size * 0.06, size * 0.28, 6);
                    }
                }

                // --- 9. SKULLY MECH-SKULL (`skull` - Dormant Relic / Rocket Hunter) ---
                else if (type === 'skull') {
                    const isAwake = remainingHearts === 0;
                    const skBob = isAwake ? Math.sin(this.animTick * 0.35) * 3 : 0;
                    const sky = cy + skBob;

                    if (isAwake) {
                        // AWAKENED: Dual Roaring Rocket Booster Thruster Flames
                        const flameH = 6 + Math.sin(this.animTick * 0.8) * 3;
                        ctx.fillStyle = '#ff5500';
                        ctx.shadowColor = '#ff3300';
                        ctx.shadowBlur = 14;
                        ctx.beginPath();
                        ctx.moveTo(cx - size * 0.16, sky + size * 0.24);
                        ctx.lineTo(cx - size * 0.1, sky + size * 0.24 + flameH);
                        ctx.lineTo(cx - size * 0.04, sky + size * 0.24);
                        ctx.moveTo(cx + size * 0.04, sky + size * 0.24);
                        ctx.lineTo(cx + size * 0.1, sky + size * 0.24 + flameH);
                        ctx.lineTo(cx + size * 0.16, sky + size * 0.24);
                        ctx.fill();
                    } else {
                        // DORMANT: Ground Mounting Pedestal
                        ctx.fillStyle = '#334155';
                        ctx.fillRect(cx - size * 0.2, cy + size * 0.22, size * 0.4, 4);
                    }

                    // Titanium Cranium
                    ctx.shadowColor = isAwake ? '#38bdf8' : '#64748b';
                    ctx.shadowBlur = isAwake ? 18 : 6;
                    ctx.fillStyle = '#f1f5f9';
                    ctx.beginPath();
                    ctx.arc(cx, sky - size * 0.04, size * 0.26, 0, Math.PI * 2);
                    ctx.fill();

                    // Mechanical Jaw & Razor Teeth
                    ctx.fillStyle = '#cbd5e1';
                    ctx.fillRect(cx - size * 0.14, sky + size * 0.12, size * 0.28, size * 0.14);

                    // Piercing Laser Optic Sockets
                    ctx.fillStyle = isAwake ? '#00f0ff' : '#0f172a';
                    ctx.fillRect(cx - size * 0.16, sky - size * 0.06, 6.5, 8);
                    ctx.fillRect(cx + size * 0.05, sky - size * 0.06, 6.5, 8);

                    if (isAwake) {
                        // Chattering Teeth Motion
                        const jawOpen = (this.animTick % 12 < 6) ? 3 : 0;
                        ctx.fillStyle = '#0f172a';
                        ctx.fillRect(cx - size * 0.12, sky + size * 0.16, size * 0.24, 2 + jawOpen);
                    }
                }

                // --- 10. ALMA ARMADILLO BUZZSAW (`alma` - High-Speed Rolling Sawblade) ---
                else if (type === 'alma') {
                    // Rapidly Spinning Monowheel Buzzsaw Chassis
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(this.animTick * 0.25);
                    ctx.shadowColor = '#60a5fa';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#1e40af';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
                    ctx.fill();

                    // Tungsten Gear Teeth / Saw Perimeter
                    ctx.fillStyle = '#93c5fd';
                    for (let a = 0; a < 8; a++) {
                        const ang = (Math.PI * 2 * a) / 8;
                        ctx.fillRect(Math.cos(ang) * (size * 0.26) - 2.5, Math.sin(ang) * (size * 0.26) - 2.5, 5, 5);
                    }
                    ctx.restore();

                    // Ground Friction Sparks (Rolling Motion Tell)
                    if (Math.random() < 0.6) {
                        ctx.fillStyle = '#fbbf24';
                        ctx.shadowColor = '#f59e0b';
                        ctx.shadowBlur = 6;
                        ctx.beginPath();
                        ctx.arc(cx + (Math.random() - 0.5) * 8, y + size * 0.84, 1.5, 0, Math.PI * 2);
                        ctx.fill();
                    }

                    // Gyro-Stabilized Center Eye (Stays Upright and Tilts in Roll Velocity)
                    ctx.fillStyle = '#dbeafe';
                    ctx.beginPath();
                    ctx.arc(cx, cy, size * 0.12, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ef4444';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 11. ROCKY CYBER-GOLEM (`rocky` - Heavy Hydraulic Stomper) ---
                else if (type === 'rocky') {
                    const stepSway = Math.sin(this.animTick * 0.16) * 3;
                    const stepLift = Math.abs(Math.sin(this.animTick * 0.32)) * 3;

                    // Heavy Industrial Chassis Body
                    ctx.shadowColor = '#94a3b8';
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = '#475569';
                    ctx.fillRect(cx - size * 0.3 + stepSway, cy - size * 0.26 - stepLift, size * 0.6, size * 0.52);

                    // Bold Industrial Yellow & Black Hazard Stripes on Shoulders
                    ctx.fillStyle = '#eab308';
                    ctx.fillRect(cx - size * 0.3 + stepSway, cy - size * 0.26 - stepLift, size * 0.6, 5);
                    ctx.fillStyle = '#0f172a';
                    for (let h = 0; h < 5; h++) {
                        ctx.fillRect(cx - size * 0.26 + stepSway + h * 8, cy - size * 0.26 - stepLift, 4, 5);
                    }

                    // Hydraulic Piston Arm Cylinders on Sides
                    ctx.fillStyle = '#cbd5e1';
                    ctx.fillRect(cx - size * 0.36 + stepSway, cy - size * 0.1 - stepLift, 4, size * 0.28);
                    ctx.fillRect(cx + size * 0.32 + stepSway, cy - size * 0.1 - stepLift, 4, size * 0.28);

                    // Glowing Red Horizontal Scanning Optic Visor
                    ctx.fillStyle = '#ef4444';
                    ctx.fillRect(cx - size * 0.16 + stepSway, cy - size * 0.08 - stepLift, size * 0.32, 5);

                    // Illuminated Stasis Target Core on Chest (Indicates Shootable -> Eggifiable)
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = '#00f0ff';
                    ctx.beginPath();
                    ctx.arc(cx + stepSway, cy + size * 0.08 - stepLift, size * 0.1, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = '#e0f2fe';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();

                    // Bio-Stasis Target Crosshair Core
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(cx + stepSway - 1, cy + size * 0.08 - stepLift - 3, 2, 6);
                    ctx.fillRect(cx + stepSway - 3, cy + size * 0.08 - stepLift - 1, 6, 2);

                    // Tactical Shootable Stasis Brackets (Clear Visual Tell)
                    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
                    ctx.lineWidth = 1;
                    ctx.setLineDash([2, 3]);
                    ctx.strokeRect(cx - size * 0.34 + stepSway, cy - size * 0.3 - stepLift, size * 0.68, size * 0.6);
                    ctx.setLineDash([]);

                    // Ground Impact Shockwave Rings on Stomp
                    if (stepLift < 0.5) {
                        ctx.strokeStyle = 'rgba(234, 179, 8, 0.4)';
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.ellipse(cx + stepSway, y + size * 0.86, size * 0.35, size * 0.1, 0, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }

                // --- 12. MOBY VORTEX SIPHON (`moby` - Directional Vacuum Siphon) ---
                else if (type === 'moby') {
                    const bob = Math.sin(this.animTick * 0.1) * 2;
                    const my = cy + bob;
                    const dir = enemy.dir || 'down';

                    // Aqua Cyber-Whale Core Body
                    ctx.shadowColor = '#0ea5e9';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#0284c7';
                    ctx.beginPath();
                    ctx.arc(cx, my, size * 0.28, 0, Math.PI * 2);
                    ctx.fill();

                    // Directional Intake Siphon Cone
                    ctx.save();
                    ctx.translate(cx, my);
                    let angle = 0;
                    if (dir === 'up') angle = -Math.PI / 2;
                    if (dir === 'down') angle = Math.PI / 2;
                    if (dir === 'left') angle = Math.PI;
                    if (dir === 'right') angle = 0;
                    ctx.rotate(angle);

                    // Siphon Turbine Exhaust Cone
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.moveTo(size * 0.15, -size * 0.18);
                    ctx.lineTo(size * 0.38, -size * 0.28);
                    ctx.lineTo(size * 0.38, size * 0.28);
                    ctx.lineTo(size * 0.15, size * 0.18);
                    ctx.closePath();
                    ctx.fill();

                    // Rotating Vortex Rings in Siphon Intake
                    const spinAngle = this.animTick * 0.2;
                    ctx.strokeStyle = '#e0f2fe';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.ellipse(size * 0.36, 0, 3, size * 0.24, spinAngle, 0, Math.PI * 2);
                    ctx.stroke();

                    // Dynamic suction wind flow particles entering siphon mouth
                    ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
                    ctx.lineWidth = 1.2;
                    const vShift = (this.animTick * 0.08) % 1;
                    for (let p = 0; p < 3; p++) {
                        const pOffset = ((p / 3) + vShift) % 1;
                        const dist = size * (0.8 - pOffset * 0.45);
                        const spread = (1 - pOffset) * (size * 0.28);
                        ctx.beginPath();
                        ctx.moveTo(dist, spread);
                        ctx.lineTo(dist - size * 0.12, spread * 0.4);
                        ctx.moveTo(dist, -spread);
                        ctx.lineTo(dist - size * 0.12, -spread * 0.4);
                        ctx.stroke();
                    }

                    // Glowing Cyan Optic Eye
                    ctx.fillStyle = '#38bdf8';
                    ctx.shadowColor = '#38bdf8';
                    ctx.shadowBlur = 8;
                    ctx.beginPath();
                    ctx.arc(-size * 0.08, -size * 0.1, 3.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }

                // --- 13. HOPPER SPRING BEETLE (`hopper` - High-Tension Cyber Beetle) ---
                else if (type === 'hopper') {
                    const hop = Math.abs(Math.sin(this.animTick * 0.3)) * 6;
                    const hy = cy - hop;

                    // Dual High-Tension Coiled Spring Legs
                    ctx.strokeStyle = '#a3e635';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    // Left leg coil
                    ctx.moveTo(cx - size * 0.2, hy + size * 0.14);
                    ctx.lineTo(cx - size * 0.28, hy + size * 0.26 + hop * 0.5);
                    ctx.lineTo(cx - size * 0.2, hy + size * 0.34 + hop);
                    // Right leg coil
                    ctx.moveTo(cx + size * 0.2, hy + size * 0.14);
                    ctx.lineTo(cx + size * 0.28, hy + size * 0.26 + hop * 0.5);
                    ctx.lineTo(cx + size * 0.2, hy + size * 0.34 + hop);
                    ctx.stroke();

                    // Armored Lime Beetle Carapace
                    ctx.shadowColor = '#84cc16';
                    ctx.shadowBlur = 14;
                    ctx.fillStyle = '#4d7c0f';
                    ctx.beginPath();
                    ctx.arc(cx, hy, size * 0.26, 0, Math.PI * 2);
                    ctx.fill();

                    // Emerald Wing Shell Plates with Neon Seam
                    ctx.fillStyle = '#65a30d';
                    ctx.beginPath();
                    ctx.arc(cx - 2, hy - 2, size * 0.2, 0, Math.PI * 2);
                    ctx.fill();

                    // Glowing Amber Sensor Antennae
                    ctx.strokeStyle = '#facc15';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(cx - size * 0.1, hy - size * 0.18);
                    ctx.quadraticCurveTo(cx - size * 0.25, hy - size * 0.38, cx - size * 0.32, hy - size * 0.35);
                    ctx.moveTo(cx + size * 0.1, hy - size * 0.18);
                    ctx.quadraticCurveTo(cx + size * 0.25, hy - size * 0.38, cx + size * 0.32, hy - size * 0.35);
                    ctx.stroke();

                    // Optic Cluster
                    ctx.fillStyle = '#fef08a';
                    ctx.beginPath();
                    ctx.arc(cx - size * 0.1, hy - size * 0.04, 3, 0, Math.PI * 2);
                    ctx.arc(cx + size * 0.1, hy - size * 0.04, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 14. STRIKER DRONE (`striker` - Rose-Red Precision Combat Hover Drone) ---
                else if (type === 'striker') {
                    const bob = Math.sin(this.animTick * 0.14) * 3;
                    const sy = cy + bob;

                    // Hover Repulsion Flare
                    ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.ellipse(cx, y + size * 0.85, size * 0.3, size * 0.08, 0, 0, Math.PI * 2);
                    ctx.stroke();

                    // Rotating 8-Way Combat Targeting Ring
                    ctx.save();
                    ctx.translate(cx, sy);
                    ctx.rotate(this.animTick * 0.06);
                    ctx.strokeStyle = '#f43f5e';
                    ctx.lineWidth = 1.2;
                    ctx.strokeRect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56);
                    for (let i = 0; i < 4; i++) {
                        ctx.rotate(Math.PI / 2);
                        ctx.fillStyle = '#fda4af';
                        ctx.fillRect(-2, -size * 0.32, 4, 6);
                    }
                    ctx.restore();

                    // Sleek Angular Drone Core
                    ctx.shadowColor = '#f43f5e';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#881337';
                    ctx.beginPath();
                    ctx.moveTo(cx, sy - size * 0.26);
                    ctx.lineTo(cx + size * 0.26, sy);
                    ctx.lineTo(cx, sy + size * 0.26);
                    ctx.lineTo(cx - size * 0.26, sy);
                    ctx.closePath();
                    ctx.fill();

                    // Crimson Laser Optic Visor
                    ctx.fillStyle = '#ffe4e6';
                    ctx.beginPath();
                    ctx.arc(cx, sy, size * 0.1, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#e11d48';
                    ctx.beginPath();
                    ctx.arc(cx, sy, 3.5, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 15. WISP SPECTER (`wisp` - Violet Phasing Spectral Entity) ---
                else if (type === 'wisp') {
                    const wave = Math.sin(this.animTick * 0.12) * 4;
                    const wy = cy + wave;

                    // Undulating Spectral Particle Trail
                    ctx.shadowColor = '#8b5cf6';
                    ctx.shadowBlur = 20;
                    ctx.fillStyle = 'rgba(139, 92, 246, 0.25)';
                    ctx.beginPath();
                    ctx.arc(cx, wy + size * 0.15, size * 0.28, 0, Math.PI * 2);
                    ctx.fill();

                    // Ethereal Ghost Shell
                    ctx.fillStyle = '#6d28d9';
                    ctx.beginPath();
                    ctx.arc(cx, wy, size * 0.24, Math.PI, 0, false);
                    for (let f = 0; f < 4; f++) {
                        const fx = cx + size * 0.24 - (f * size * 0.16);
                        const fy = wy + size * (0.24 + Math.sin(this.animTick * 0.2 + f) * 0.08);
                        ctx.lineTo(fx, fy);
                    }
                    ctx.closePath();
                    ctx.fill();

                    // Dual Glowing Violet Eyes
                    ctx.fillStyle = '#ede9fe';
                    ctx.beginPath();
                    ctx.arc(cx - size * 0.09, wy - size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.arc(cx + size * 0.09, wy - size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#a78bfa';
                    ctx.beginPath();
                    ctx.arc(cx - size * 0.09, wy - size * 0.04, 1.5, 0, Math.PI * 2);
                    ctx.arc(cx + size * 0.09, wy - size * 0.04, 1.5, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 16. ORBITER NODE (`orbiter` - Cyan Gyroscopic Satellites & Power Core) ---
                else if (type === 'orbiter') {
                    const rot = this.animTick * 0.08;

                    // Central Quantum Power Sphere
                    ctx.shadowColor = '#06b6d4';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#0891b2';
                    ctx.beginPath();
                    ctx.arc(cx, cy, size * 0.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#cffafe';
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    // 3 Orbiting Satellites along inclined ellipse
                    for (let s = 0; s < 3; s++) {
                        const ang = rot + (s * (Math.PI * 2 / 3));
                        const ox = cx + Math.cos(ang) * (size * 0.34);
                        const oy = cy + Math.sin(ang) * (size * 0.2);

                        ctx.shadowColor = '#22d3ee';
                        ctx.shadowBlur = 10;
                        ctx.fillStyle = '#06b6d4';
                        ctx.beginPath();
                        ctx.arc(ox, oy, 4, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(ox, oy, 1.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // --- 15. DOPPELGÄNGER (`doppelganger` - Holographic Mirror Operative) ---
                else if (type === 'doppelganger') {
                    ctx.save();
                    ctx.translate(cx, cy);

                    // Dual Ghost Holographic Offset Echoes
                    for (let g = 1; g <= 2; g++) {
                        const gx = Math.sin(this.animTick * 0.15 + g) * 3;
                        ctx.strokeStyle = `rgba(139, 92, 246, ${0.35 / g})`;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(-size * 0.26 + gx, -size * 0.26, size * 0.52, size * 0.52);
                    }

                    // Main Hologram Body with Shifting Cyan/Violet Wireframe
                    ctx.shadowColor = '#8b5cf6';
                    ctx.shadowBlur = 18;
                    ctx.fillStyle = 'rgba(139, 92, 246, 0.35)';
                    ctx.beginPath();
                    ctx.roundRect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56, 5);
                    ctx.fill();

                    ctx.strokeStyle = '#00f0ff';
                    ctx.lineWidth = 1.6;
                    ctx.stroke();

                    // Horizontal Digital Scanlines
                    ctx.strokeStyle = 'rgba(0, 240, 255, 0.6)';
                    ctx.lineWidth = 1;
                    const scanShift = (this.animTick * 2) % 12;
                    for (let sy = -size * 0.24 + scanShift; sy < size * 0.24; sy += 6) {
                        ctx.beginPath();
                        ctx.moveTo(-size * 0.22, sy);
                        ctx.lineTo(size * 0.22, sy);
                        ctx.stroke();
                    }

                    // Cybernetic Visor Bar
                    ctx.fillStyle = '#00f0ff';
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 10;
                    ctx.fillRect(-size * 0.18, -size * 0.08, size * 0.36, 4);

                    // Diamond Cursor Emblem
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 0.35);
                    ctx.lineTo(4, -size * 0.35 - 4);
                    ctx.lineTo(0, -size * 0.35 - 8);
                    ctx.lineTo(-4, -size * 0.35 - 4);
                    ctx.closePath();
                    ctx.fill();

                    ctx.restore();
                }

                // --- 16. TESLA SENTINEL (`tesla_sentinel` - High-Voltage EMP Conduit) ---
                else if (type === 'tesla_sentinel') {
                    ctx.save();
                    ctx.translate(cx, cy);

                    // Heavy Bronze/Obsidian Chassis
                    const sGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.32);
                    sGrad.addColorStop(0, '#0284c7');
                    sGrad.addColorStop(0.6, '#0f172a');
                    sGrad.addColorStop(1, '#020617');
                    ctx.fillStyle = sGrad;
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    // Rotating Electrostatic Inductor Ring
                    ctx.save();
                    ctx.rotate(this.animTick * 0.08);
                    ctx.strokeStyle = '#f59e0b';
                    ctx.lineWidth = 2;
                    for (let c = 0; c < 4; c++) {
                        ctx.rotate(Math.PI / 2);
                        ctx.beginPath();
                        ctx.arc(size * 0.22, 0, 3.5, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.restore();

                    // Supercharged Plasma Core with Lightning Flashes
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 22;
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.14 + Math.sin(this.animTick * 0.3) * 2, 0, Math.PI * 2);
                    ctx.fill();

                    // Crackling Micro-Sparks
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.5;
                    for (let i = 0; i < 3; i++) {
                        const sAng = Math.random() * Math.PI * 2;
                        const sRad = size * 0.30;
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(Math.cos(sAng) * sRad * 0.5, Math.sin(sAng) * sRad * 0.5);
                        ctx.lineTo(Math.cos(sAng) * sRad, Math.sin(sAng) * sRad);
                        ctx.stroke();
                    }

                    ctx.restore();
                }

                // --- 17. MAGNETRON (`magnetron` - Gravity Drone) ---
                else if (type === 'magnetron') {
                    const mBob = Math.sin(this.animTick * 0.15) * 3;
                    ctx.save();
                    ctx.translate(cx, cy + mBob);

                    // Dual Neodymium Horseshoe Magnet Arms
                    const dir = enemy.dir || 'down';
                    const dAng = { up: -Math.PI/2, down: Math.PI/2, left: Math.PI, right: 0 }[dir] ?? Math.PI/2;
                    ctx.rotate(dAng);

                    // Magnetic Field Waves
                    const fPhase = (this.animTick * 0.08) % 1;
                    ctx.strokeStyle = `rgba(168, 85, 247, ${1 - fPhase})`;
                    ctx.lineWidth = 1.4;
                    ctx.beginPath();
                    ctx.arc(size * 0.3 + fPhase * size * 0.35, 0, size * 0.24, -Math.PI / 3, Math.PI / 3);
                    ctx.stroke();

                    // Central Levitating Drone Core
                    ctx.shadowColor = '#a855f7';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#1e1b4b';
                    ctx.beginPath();
                    ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = '#c084fc';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    // Dual North/South Magnetic Poles
                    ctx.fillStyle = '#ef4444'; // North (Red)
                    ctx.fillRect(-size * 0.18, -size * 0.24, size * 0.12, 6);
                    ctx.fillStyle = '#3b82f6'; // South (Blue)
                    ctx.fillRect(-size * 0.18, size * 0.24 - 6, size * 0.12, 6);

                    // Core Flux Eye
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(size * 0.05, 0, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- 18. PHASE WEAVER (`phase_weaver` - Quantum Teleporter) ---
                else if (type === 'phase_weaver') {
                    ctx.save();
                    ctx.translate(cx, cy);

                    // Outer Quantum Warp Distortion Ellipse
                    ctx.shadowColor = '#c084fc';
                    ctx.shadowBlur = 18;
                    ctx.strokeStyle = '#c084fc';
                    ctx.lineWidth = 1.2;
                    ctx.rotate(this.animTick * 0.06);
                    ctx.strokeRect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56);

                    // Counter-Rotating Inner Prism
                    ctx.rotate(-this.animTick * 0.12);
                    ctx.fillStyle = 'rgba(192, 132, 252, 0.45)';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 0.26);
                    ctx.lineTo(size * 0.24, size * 0.18);
                    ctx.lineTo(-size * 0.24, size * 0.18);
                    ctx.closePath();
                    ctx.fill();

                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.8;
                    ctx.stroke();

                    // Singularity Point
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- 19. STEALTH SPECTER (`stealth_specter` - Cloaked Stalker) ---
                else if (type === 'stealth_specter') {
                    ctx.save();
                    const isRevealed = (enemy.revealedTimer && enemy.revealedTimer > 0);
                    if (isRevealed) enemy.revealedTimer--;

                    // Cloak Opacity Transition
                    ctx.globalAlpha = isRevealed ? 1.0 : 0.12;

                    // Heat-Haze Refraction Jitter
                    const jx = isRevealed ? 0 : (Math.random() - 0.5) * 2;
                    const jy = isRevealed ? 0 : (Math.random() - 0.5) * 2;
                    ctx.translate(cx + jx, cy + jy);

                    // Menacing Spectral Carapace
                    ctx.shadowColor = isRevealed ? '#ff0055' : 'rgba(0, 240, 255, 0.3)';
                    ctx.shadowBlur = isRevealed ? 22 : 6;
                    ctx.fillStyle = isRevealed ? '#881337' : 'rgba(15, 23, 42, 0.6)';
                    ctx.beginPath();
                    ctx.moveTo(0, -size * 0.3);
                    ctx.lineTo(size * 0.26, 0);
                    ctx.lineTo(size * 0.18, size * 0.28);
                    ctx.lineTo(0, size * 0.18);
                    ctx.lineTo(-size * 0.18, size * 0.28);
                    ctx.lineTo(-size * 0.26, 0);
                    ctx.closePath();
                    ctx.fill();

                    ctx.strokeStyle = isRevealed ? '#ff0055' : 'rgba(0, 240, 255, 0.4)';
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    // Glowing Predatory Optics
                    ctx.fillStyle = isRevealed ? '#ff0055' : '#38bdf8';
                    ctx.shadowColor = ctx.fillStyle;
                    ctx.shadowBlur = 12;
                    ctx.beginPath();
                    ctx.arc(-size * 0.1, -size * 0.08, isRevealed ? 3.5 : 2, 0, Math.PI * 2);
                    ctx.arc(size * 0.1, -size * 0.08, isRevealed ? 3.5 : 2, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }

                // --- DEFAULT FALLBACK SENTRY ---
                else {
                    ctx.shadowColor = '#ff0055';
                    ctx.shadowBlur = 16;
                    ctx.fillStyle = '#ff0055';
                    ctx.beginPath();
                    ctx.arc(cx, cy, size * 0.25, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(cx - size * 0.12, cy - size * 0.12);
                    ctx.lineTo(cx + size * 0.12, cy + size * 0.12);
                    ctx.moveTo(cx + size * 0.12, cy - size * 0.12);
                    ctx.lineTo(cx - size * 0.12, cy + size * 0.12);
                    ctx.stroke();
                }

                ctx.restore();
            }

            drawLoloBlaster(ctx, lx, ly, angle, size, skinGlow = '#00f0ff') {
                ctx.save();
                ctx.translate(lx, ly);
                ctx.rotate(angle);

                const hasAmmo = (this.shotsRemaining > 0);
                const chargePulse = hasAmmo ? 1 + Math.sin(this.animTick * 0.45) * 0.18 : 1;
                const blastColor = hasAmmo ? skinGlow : '#64748b';
                const blastGlow = hasAmmo ? skinGlow : '#334155';

                // 1. Heavy Machined CNC Receiver Housing with Heat-Sink Slots
                const bGrad = ctx.createLinearGradient(size * 0.2, -size * 0.1, size * 0.46, size * 0.1);
                bGrad.addColorStop(0, '#334155');
                bGrad.addColorStop(0.4, '#1e293b');
                bGrad.addColorStop(1, '#0f172a');
                ctx.fillStyle = bGrad;
                ctx.fillRect(size * 0.20, -size * 0.10, size * 0.24, size * 0.20);

                ctx.strokeStyle = hasAmmo ? 'rgba(255, 255, 255, 0.6)' : '#475569';
                ctx.lineWidth = 1.0;
                ctx.strokeRect(size * 0.20, -size * 0.10, size * 0.24, size * 0.20);

                // Barrel Ventilation Slots
                ctx.fillStyle = '#020617';
                ctx.fillRect(size * 0.24, -size * 0.08, 2, size * 0.16);
                ctx.fillRect(size * 0.30, -size * 0.08, 2, size * 0.16);

                // 2. High-Conductivity Copper Accelerator Coils
                ctx.fillStyle = hasAmmo ? '#f59e0b' : '#78350f';
                ctx.fillRect(size * 0.35, -size * 0.09, 2.5, size * 0.18);
                ctx.fillRect(size * 0.40, -size * 0.09, 2.5, size * 0.18);

                // 3. Glowing Ceramic Plasma Muzzle Emitter Ring
                ctx.save();
                ctx.scale(chargePulse, chargePulse);
                ctx.shadowColor = blastGlow;
                ctx.shadowBlur = hasAmmo ? 20 : 4;
                ctx.fillStyle = blastColor;
                ctx.beginPath();
                ctx.arc(size * 0.46, 0, size * (hasAmmo ? 0.13 : 0.08), 0, Math.PI * 2);
                ctx.fill();

                // Blinding Pure White Plasma Focal Core
                ctx.fillStyle = hasAmmo ? '#ffffff' : '#94a3b8';
                ctx.beginPath();
                ctx.arc(size * 0.47, 0, size * 0.06, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                // 4. Dynamic High-Voltage Muzzle Corona Arcs if Armed
                if (hasAmmo && (this.animTick % 16 < 8)) {
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.moveTo(size * 0.48, -4); ctx.lineTo(size * 0.56, -7);
                    ctx.moveTo(size * 0.48, 4); ctx.lineTo(size * 0.56, 7);
                    ctx.stroke();
                }

                ctx.restore();
            }

            drawFuturisticLolo(ctx, x, y, size, customSkin = null) {
                ctx.save();

                // Apply glitch/burnt damage filter if Lolo is dead
                if (this.isDead) {
                    if (this.animTick % 10 < 5) {
                        ctx.filter = 'brightness(3) invert(1)';
                    } else {
                        ctx.filter = 'brightness(0.3) sepia(1) hue-rotate(-50deg) saturate(5)';
                    }
                }

                const isDanger = this.isLoloInDanger();
                const isTriumphant = this.countRemainingHearts() === 0;
                const isPushing = this.pushStrainTimer > 0;
                if (this.pushStrainTimer > 0) this.pushStrainTimer--;

                // Movement Detection for Waddling & Dynamic Stride
                const isMoving = Math.hypot(this.lolo.x - this.lolo.renderX, this.lolo.y - this.lolo.renderY) > 0.02;

                // Dynamic Skin Shader Palette Configuration
                const activeSkin = customSkin || this.activeSkin || (typeof localStorage !== 'undefined' && localStorage.getItem('lolo_active_skin')) || 'infiltrator';
                let skinConfig = {
                    grad: ['#7dd3fc', '#0284c7', '#0369a1', '#082f49'],
                    shadow: '#00f0ff',
                    boot: '#0369a1',
                    ear: '#0284c7',
                    visor: '#00f0ff',
                    rim: 'rgba(0, 240, 255, 0.45)'
                };
                if (activeSkin === 'synthwave') {
                    skinConfig = {
                        grad: ['#f472b6', '#c084fc', '#9333ea', '#3b0764'],
                        shadow: '#ec4899',
                        boot: '#7e22ce',
                        ear: '#db2777',
                        visor: '#ec4899',
                        rim: 'rgba(236, 72, 153, 0.5)'
                    };
                } else if (activeSkin === 'vanguard') {
                    skinConfig = {
                        grad: ['#fef08a', '#facc15', '#ca8a04', '#713f12'],
                        shadow: '#eab308',
                        boot: '#a16207',
                        ear: '#eab308',
                        visor: '#fef08a',
                        rim: 'rgba(250, 204, 21, 0.5)'
                    };
                } else if (activeSkin === 'berserker') {
                    skinConfig = {
                        grad: ['#fca5a5', '#ef4444', '#b91c1c', '#450a0a'],
                        shadow: '#ff2d55',
                        boot: '#991b1b',
                        ear: '#dc2626',
                        visor: '#ff2d55',
                        rim: 'rgba(255, 45, 85, 0.5)'
                    };
                } else if (activeSkin === 'matrix') {
                    skinConfig = {
                        grad: ['#86efac', '#22c55e', '#15803d', '#052e16'],
                        shadow: '#10b981',
                        boot: '#166534',
                        ear: '#15803d',
                        visor: '#00ff66',
                        rim: 'rgba(16, 185, 129, 0.5)'
                    };
                }

                // Bounce & Stepping Calculation
                const bounceY = Math.abs(Math.sin(this.animTick * 0.35)) * (isMoving ? 3.5 : 1.2);
                const legWaddle = isMoving ? Math.sin(this.animTick * 0.45) * 5.5 : 0;
                const earWiggle = Math.sin(this.animTick * 0.25) * 2.5;

                let lx = x + size / 2;
                let ly = y + size / 2 - bounceY;

                // Push exertion forward strain offset
                if (isPushing) {
                    if (this.lolo.dir === 'left') lx -= 2.5;
                    else if (this.lolo.dir === 'right') lx += 2.5;
                    else if (this.lolo.dir === 'up') ly -= 2.5;
                    else if (this.lolo.dir === 'down') ly += 2.5;
                }

                // Apply dynamic squash & stretch kinematic scaling around Lolo center
                if (this.loloSquash && (this.loloSquash.scaleX !== 1.0 || this.loloSquash.scaleY !== 1.0)) {
                    ctx.translate(lx, ly);
                    ctx.scale(this.loloSquash.scaleX, this.loloSquash.scaleY);
                    ctx.translate(-lx, -ly);
                }

                // Dynamic Thruster Motes when Moving
                if (isMoving && Math.random() < 0.45) {
                    this.particles.spawn(
                        lx + (Math.random() - 0.5) * 8,
                        y + size * 0.82,
                        isTriumphant ? '#fbbf24' : skinConfig.shadow,
                        2.5,
                        (Math.random() - 0.5) * 0.8,
                        -0.8,
                        14,
                        'dust'
                    );
                }

                // Ground Dynamic Contact Shadow (Expands/contracts smoothly)
                ctx.fillStyle = 'rgba(2, 6, 18, 0.75)';
                ctx.beginPath();
                ctx.ellipse(x + size / 2, y + size * 0.88, (size / 3) * (1 - bounceY * 0.04), (size / 9) * (1 - bounceY * 0.04), 0, 0, Math.PI * 2);
                ctx.fill();

                // Blaster Aim Angle Calculation
                let angle = 0;
                if (this.lolo.dir === 'left') angle = Math.PI;
                if (this.lolo.dir === 'right') angle = 0;
                if (this.lolo.dir === 'up') angle = -Math.PI / 2;
                if (this.lolo.dir === 'down') angle = Math.PI / 2;

                // --- 1. RENDER BACKPACK / EXHAUST OR REAR BLASTER (Facing UP) ---
                if (this.lolo.dir === 'up') {
                    const thrustPulse = Math.sin(this.animTick * 0.5) * 2;
                    ctx.shadowColor = isTriumphant ? '#fbbf24' : skinConfig.shadow;
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = isTriumphant ? '#fbbf24' : skinConfig.shadow;
                    ctx.beginPath();
                    ctx.arc(lx - size * 0.16, ly + size * 0.18 + thrustPulse, 3.5, 0, Math.PI * 2);
                    ctx.arc(lx + size * 0.16, ly + size * 0.18 + thrustPulse, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    // Micro-Thruster Backpack
                    ctx.fillStyle = '#0f172a';
                    ctx.fillRect(lx - size * 0.22, ly - size * 0.1, size * 0.44, size * 0.32);

                    // Upward Blaster Cannon
                    this.drawLoloBlaster(ctx, lx, ly, angle, size, skinConfig.shadow);
                }

                // --- 2. DYNAMIC CUTE FLOPPY CYBER-EARS / ANTENNAE ---
                ctx.save();
                ctx.strokeStyle = isTriumphant ? '#fbbf24' : (isDanger ? '#f43f5e' : skinConfig.ear);
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                // Left Ear
                ctx.beginPath();
                ctx.moveTo(lx - size * 0.18, ly - size * 0.28);
                ctx.quadraticCurveTo(lx - size * 0.3 - earWiggle, ly - size * 0.52, lx - size * 0.22 - earWiggle, ly - size * 0.56);
                ctx.stroke();
                // Right Ear
                ctx.beginPath();
                ctx.moveTo(lx + size * 0.18, ly - size * 0.28);
                ctx.quadraticCurveTo(lx + size * 0.3 + earWiggle, ly - size * 0.52, lx + size * 0.22 + earWiggle, ly - size * 0.56);
                ctx.stroke();

                // Glowing Neon Ear Tips
                ctx.shadowColor = isDanger ? '#f43f5e' : (isTriumphant ? '#fde047' : skinConfig.shadow);
                ctx.shadowBlur = 12;
                ctx.fillStyle = isDanger ? '#f43f5e' : (isTriumphant ? '#fde047' : skinConfig.shadow);
                ctx.beginPath();
                ctx.arc(lx - size * 0.22 - earWiggle, ly - size * 0.56, 3, 0, Math.PI * 2);
                ctx.arc(lx + size * 0.22 + earWiggle, ly - size * 0.56, 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                // --- 3. TACTICAL CYBER BOOTS WITH TREAD GRIP ---
                const bootColor = isTriumphant ? '#b45309' : (isDanger ? '#881337' : skinConfig.boot);
                const bootGrad = ctx.createLinearGradient(0, y + size * 0.72, 0, y + size * 0.90);
                bootGrad.addColorStop(0, '#475569');
                bootGrad.addColorStop(0.5, bootColor);
                bootGrad.addColorStop(1, '#0f172a');
                ctx.fillStyle = bootGrad;

                if (this.lolo.dir === 'left' || this.lolo.dir === 'right') {
                    ctx.beginPath();
                    ctx.arc(lx - legWaddle, y + size * 0.82, size * 0.14, 0, Math.PI * 2);
                    ctx.arc(lx + legWaddle * 0.8, y + size * 0.82, size * 0.14, 0, Math.PI * 2);
                    ctx.fill();

                    // Tactical Tread Grips
                    ctx.strokeStyle = '#020617';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                } else {
                    ctx.beginPath();
                    ctx.arc(lx - size * 0.22 + legWaddle, y + size * 0.82, size * 0.14, 0, Math.PI * 2);
                    ctx.arc(lx + size * 0.22 - legWaddle, y + size * 0.82, size * 0.14, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = '#020617';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }

                // --- 4. MAIN SPHERICAL ARMOR BODY WITH 3-POINT STUDIO LIGHTING ---
                ctx.shadowColor = isDanger ? '#f43f5e' : (isTriumphant ? '#fbbf24' : skinConfig.shadow);
                ctx.shadowBlur = 18;
                const grad = ctx.createRadialGradient(lx - size * 0.12, ly - size * 0.14, size * 0.05, lx, ly, size * 0.44);
                if (isTriumphant) {
                    grad.addColorStop(0, '#fef08a');
                    grad.addColorStop(0.35, '#fbbf24');
                    grad.addColorStop(0.7, '#d97706');
                    grad.addColorStop(1, '#78350f');
                } else if (isDanger) {
                    grad.addColorStop(0, '#ffe4e6');
                    grad.addColorStop(0.35, '#f43f5e');
                    grad.addColorStop(0.7, '#be123c');
                    grad.addColorStop(1, '#4c0519');
                } else {
                    grad.addColorStop(0, skinConfig.grad[0]);
                    grad.addColorStop(0.35, skinConfig.grad[1]);
                    grad.addColorStop(0.7, skinConfig.grad[2]);
                    grad.addColorStop(1, skinConfig.grad[3]);
                }
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(lx, ly, size * 0.42, 0, Math.PI * 2);
                ctx.fill();

                // Specular Curved Glass Sheen Arc
                ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.beginPath();
                ctx.ellipse(lx - size * 0.14, ly - size * 0.16, size * 0.12, size * 0.05, -Math.PI / 4, 0, Math.PI * 2);
                ctx.fill();

                // Outer Cyber-Rim Lighting Ring
                ctx.strokeStyle = isTriumphant ? 'rgba(254, 240, 138, 0.6)' : skinConfig.rim;
                ctx.lineWidth = 1.2;
                ctx.stroke();

                // --- 5. DIRECTIONAL VISOR, EMOTIVE EYES & BLUSHING CHEEKS ---
                const visorColor = isDanger ? '#fb7185' : (isTriumphant ? '#fde047' : skinConfig.visor);
                const isIdle = !isMoving && (this.animTick - this.lastMoveTick > 120);
                const idleLookOffset = isIdle ? Math.sin(this.animTick * 0.06) * (size * 0.06) : 0;

                if (this.lolo.dir === 'down') {
                    // 1. Curved 3D Glass Helmet Visor Frame with Chamfered Titanium Bezel
                    const vW = size * 0.56;
                    const vH = size * 0.24;
                    const vx = lx - vW / 2;
                    const vy = ly - size * 0.20;

                    ctx.fillStyle = '#090d16';
                    ctx.beginPath();
                    if (ctx.roundRect) {
                        ctx.roundRect(vx, vy, vW, vH, 4);
                    } else {
                        ctx.rect(vx, vy, vW, vH);
                    }
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
                    ctx.lineWidth = 1.0;
                    ctx.stroke();

                    // 2. Realistic Spherical Glass Screen with Horizon Specular Arc
                    const vScreenGrad = ctx.createLinearGradient(vx + 2, vy + 2, vx + 2, vy + vH - 2);
                    vScreenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
                    vScreenGrad.addColorStop(0.35, visorColor);
                    vScreenGrad.addColorStop(0.85, '#0284c7');
                    vScreenGrad.addColorStop(1, '#034164');
                    ctx.fillStyle = vScreenGrad;
                    ctx.fillRect(vx + 2, vy + 2, vW - 4, vH - 4);

                    // 3. Cybernetic HUD Scanline with Telemetry Reticle
                    const scanY = vy + 2 + ((this.animTick * 0.75) % (vH - 4));
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.moveTo(vx + 2, scanY);
                    ctx.lineTo(vx + vW - 2, scanY);
                    ctx.stroke();

                    // Mini Telemetry Dot in Visor Corner
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(vx + 3, vy + 3, 2, 2);

                    // Expressive Optic Eyes
                    if (isTriumphant) {
                        // Radiant Golden Star Eyes
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `bold ${Math.floor(size * 0.2)}px sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('★', lx - size * 0.13, ly - size * 0.08);
                        ctx.fillText('★', lx + size * 0.13, ly - size * 0.08);
                    } else if (isDanger) {
                        // Wide Alarmed Optic Rects
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(lx - size * 0.20, ly - size * 0.16, size * 0.14, size * 0.15);
                        ctx.fillRect(lx + size * 0.06, ly - size * 0.16, size * 0.14, size * 0.15);
                        ctx.fillStyle = '#f43f5e';
                        ctx.fillRect(lx - size * 0.15, ly - size * 0.11, 4, 4);
                        ctx.fillRect(lx + size * 0.11, ly - size * 0.11, 4, 4);
                    } else if (this.animTick % 120 > 8) {
                        // Happy Blinking Cyber Eyes
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(lx - size * 0.18 + idleLookOffset, ly - size * 0.14, size * 0.1, 5);
                        ctx.fillRect(lx + size * 0.08 + idleLookOffset, ly - size * 0.14, size * 0.1, 5);
                    }

                    // Cute Blushing Neon Pink Cheeks
                    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
                    ctx.beginPath();
                    ctx.arc(lx - size * 0.26, ly + size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.arc(lx + size * 0.26, ly + size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    // Pulsing Arc Reactor Chest Core
                    ctx.shadowColor = isTriumphant ? '#fbbf24' : skinConfig.shadow;
                    ctx.shadowBlur = 14;
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(lx, ly + size * 0.14, size * 0.12 + Math.sin(this.animTick * 0.1) * 1.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = isTriumphant ? '#fbbf24' : skinConfig.shadow;
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    // Forward / Downward Blaster
                    this.drawLoloBlaster(ctx, lx + size * 0.12, ly + size * 0.06, angle, size, skinConfig.shadow);
                } else if (this.lolo.dir === 'left') {
                    // Left Profile Visor
                    ctx.fillStyle = '#0f172a';
                    ctx.fillRect(lx - size * 0.38, ly - size * 0.2, size * 0.36, size * 0.24);
                    ctx.fillStyle = visorColor;
                    ctx.fillRect(lx - size * 0.36, ly - size * 0.18, size * 0.32, size * 0.2);

                    if (isTriumphant) {
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `bold ${Math.floor(size * 0.2)}px sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('★', lx - size * 0.22, ly - size * 0.08);
                    } else if (this.animTick % 120 > 8) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(lx - size * 0.32, ly - size * 0.14, size * 0.1, 5);
                    }

                    // Cheek Blush
                    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
                    ctx.beginPath();
                    ctx.arc(lx - size * 0.26, ly + size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    this.drawLoloBlaster(ctx, lx, ly, angle, size, skinConfig.shadow);
                } else if (this.lolo.dir === 'right') {
                    // Right Profile Visor
                    ctx.fillStyle = '#0f172a';
                    ctx.fillRect(lx + size * 0.02, ly - size * 0.2, size * 0.36, size * 0.24);
                    ctx.fillStyle = visorColor;
                    ctx.fillRect(lx + size * 0.04, ly - size * 0.18, size * 0.32, size * 0.2);

                    if (isTriumphant) {
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `bold ${Math.floor(size * 0.2)}px sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('★', lx + size * 0.22, ly - size * 0.08);
                    } else if (this.animTick % 120 > 8) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(lx + size * 0.22, ly - size * 0.14, size * 0.1, 5);
                    }

                    // Cheek Blush
                    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
                    ctx.beginPath();
                    ctx.arc(lx + size * 0.26, ly + size * 0.04, 3.5, 0, Math.PI * 2);
                    ctx.fill();

                    this.drawLoloBlaster(ctx, lx, ly, angle, size, skinConfig.shadow);
                } else {
                    // Back View Armor Spine Plates (Up)
                    ctx.fillStyle = '#0f172a';
                    ctx.fillRect(lx - size * 0.12, ly - size * 0.24, size * 0.24, size * 0.16);
                    ctx.fillStyle = isTriumphant ? '#fbbf24' : skinConfig.shadow;
                    ctx.fillRect(lx - size * 0.06, ly - size * 0.2, size * 0.12, 3);
                }

                // Danger Sweat Droplet Bead Animation
                if (isDanger) {
                    const drip = ((this.animTick * 1.8) % (size * 0.3));
                    ctx.fillStyle = '#38bdf8';
                    ctx.shadowColor = '#38bdf8';
                    ctx.shadowBlur = 6;
                    ctx.beginPath();
                    ctx.ellipse(lx + size * 0.28, ly - size * 0.18 + drip, 2.5, 4, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // --- 6. TOP ANTENNA & STATUS BEACON LED ---
                ctx.fillStyle = skinConfig.ear;
                ctx.fillRect(lx - 1.5, ly - size * 0.42 - 3, 3, 5);
                ctx.shadowColor = isDanger ? '#ef4444' : (isTriumphant ? '#fbbf24' : skinConfig.shadow);
                ctx.shadowBlur = isDanger ? 16 : 10;
                ctx.fillStyle = isDanger ? '#ef4444' : (isTriumphant ? '#fbbf24' : skinConfig.shadow);
                ctx.beginPath();
                ctx.arc(lx, ly - size * 0.42 - 4, 3 + (isDanger ? Math.sin(this.animTick * 0.5) * 1.5 : 0), 0, Math.PI * 2);
                ctx.fill();

                ctx.restore();
            }
        }

        // ==========================================
        // THEME & CRT SAVE STATE ENGINE (OPTION B)
        // ==========================================
        const THEMES = {
            synthwave: {
                name: 'Synthwave Cyan',
                bodyBg: 'radial-gradient(circle at 50% 10%, rgba(0, 240, 255, 0.12) 0%, transparent 60%), radial-gradient(circle at 80% 90%, rgba(255, 0, 127, 0.08) 0%, transparent 50%), linear-gradient(to bottom, #05070e, #0a0e1a)',
                primary: '#00f0ff',
                secondary: '#ff007f',
                accent: '#ffd700'
            },
            matrix: {
                name: 'Matrix Green',
                bodyBg: 'radial-gradient(circle at 50% 10%, rgba(16, 185, 129, 0.15) 0%, transparent 60%), radial-gradient(circle at 80% 90%, rgba(52, 211, 153, 0.1) 0%, transparent 50%), linear-gradient(to bottom, #020d08, #051a10)',
                primary: '#10b981',
                secondary: '#34d399',
                accent: '#a7f3d0'
            },
            vaporwave: {
                name: 'Vaporwave Sunset',
                bodyBg: 'radial-gradient(circle at 50% 10%, rgba(168, 85, 247, 0.18) 0%, transparent 60%), radial-gradient(circle at 80% 90%, rgba(244, 63, 94, 0.12) 0%, transparent 50%), linear-gradient(to bottom, #0d0614, #180927)',
                primary: '#c084fc',
                secondary: '#fb7185',
                accent: '#fde047'
            },
            obsidian: {
                name: 'Obsidian Stealth',
                bodyBg: 'radial-gradient(circle at 50% 10%, rgba(148, 163, 184, 0.1) 0%, transparent 60%), linear-gradient(to bottom, #090a0f, #11131c)',
                primary: '#38bdf8',
                secondary: '#94a3b8',
                accent: '#f8fafc'
            },
            hotline: {
                name: 'Neon Hotline',
                bodyBg: 'radial-gradient(circle at 50% 10%, rgba(236, 72, 153, 0.18) 0%, transparent 60%), radial-gradient(circle at 80% 90%, rgba(234, 179, 8, 0.12) 0%, transparent 50%), linear-gradient(to bottom, #120309, #240614)',
                primary: '#f43f5e',
                secondary: '#eab308',
                accent: '#06b6d4'
            }
        };

        function applyTheme(themeKey, isUserAction = false) {
            const theme = THEMES[themeKey] || THEMES.synthwave;
            document.body.style.backgroundImage = theme.bodyBg;
            try {
                localStorage.setItem('lolo_cyber_active_theme', themeKey);
            } catch (e) { }
            if (isUserAction && typeof achievements !== 'undefined' && achievements) {
                achievements.unlock('theme_explorer');
            }
        }

        // ==========================================
        // SCREEN SHADER FILTERS & VFX ENGINE (10 MODES)
        // ==========================================
        const SCREEN_FILTERS = [
            {
                id: 'crt-subtle',
                name: 'CRT: Subtle',
                shortLabel: 'CRT: Subtle',
                icon: 'fa-solid fa-tv',
                badgeText: 'CRT: Subtle',
                textColor: 'text-cyan-300',
                borderColor: 'border-cyan-500/40',
                bgColor: 'bg-cyan-950/80',
                accentHex: '#00f0ff',
                desc: 'Clean arcade phosphor scanlines, light vignette & subtle cyan cyber bloom'
            },
            {
                id: 'crt-heavy',
                name: 'CRT: Heavy',
                shortLabel: 'CRT: Heavy',
                icon: 'fa-solid fa-tv',
                badgeText: 'CRT: Heavy',
                textColor: 'text-pink-300',
                borderColor: 'border-pink-500/40',
                bgColor: 'bg-pink-950/80',
                accentHex: '#ec4899',
                desc: 'Authentic curved arcade cabinet CRT with heavy scanlines & RGB aperture grille'
            },
            {
                id: 'synthwave',
                name: 'Synthwave 80s',
                shortLabel: 'Synthwave',
                icon: 'fa-solid fa-wave-square',
                badgeText: 'Synthwave',
                textColor: 'text-fuchsia-300',
                borderColor: 'border-fuchsia-500/40',
                bgColor: 'bg-fuchsia-950/80',
                accentHex: '#d946ef',
                desc: '1980s retro outrun neon palette, chromatic magenta/cyan split & warm glow'
            },
            {
                id: 'gameboy',
                name: 'Game Boy DMG',
                shortLabel: 'Game Boy',
                icon: 'fa-solid fa-gamepad',
                badgeText: 'Game Boy DMG',
                textColor: 'text-lime-300',
                borderColor: 'border-lime-500/40',
                bgColor: 'bg-lime-950/80',
                accentHex: '#84cc16',
                desc: 'Nostalgic 4-shade olive green dot-matrix LCD matrix & retro handheld pixel grid'
            },
            {
                id: 'amber',
                name: 'Amber VT220',
                shortLabel: 'Amber CRT',
                icon: 'fa-solid fa-desktop',
                badgeText: 'Amber VT220',
                textColor: 'text-amber-300',
                borderColor: 'border-amber-500/40',
                bgColor: 'bg-amber-950/80',
                accentHex: '#f59e0b',
                desc: '1980s mainframe monochrome VT220 amber phosphor monitor glow & scanlines'
            },
            {
                id: 'matrix',
                name: 'Matrix Terminal',
                shortLabel: 'Matrix Code',
                icon: 'fa-solid fa-code',
                badgeText: 'Matrix Terminal',
                textColor: 'text-emerald-300',
                borderColor: 'border-emerald-500/40',
                bgColor: 'bg-emerald-950/80',
                accentHex: '#10b981',
                desc: 'Cyberpunk digital hacker green phosphor terminal with scanline data sweep'
            },
            {
                id: 'vhs',
                name: 'VHS Tape Glitch',
                shortLabel: 'VHS Tape',
                icon: 'fa-solid fa-tape',
                badgeText: 'VHS Tape Glitch',
                textColor: 'text-red-300',
                borderColor: 'border-red-500/40',
                bgColor: 'bg-red-950/80',
                accentHex: '#ef4444',
                desc: 'Analog VHS tape tracking noise, horizontal scan distortion & chromatic split'
            },
            {
                id: 'nightvision',
                name: 'Night Vision',
                shortLabel: 'Night Vision',
                icon: 'fa-solid fa-eye',
                badgeText: 'NVG Night Vision',
                textColor: 'text-teal-300',
                borderColor: 'border-teal-500/40',
                bgColor: 'bg-teal-950/80',
                accentHex: '#14b8a6',
                desc: 'Tactical military phosphor NVG lens with circular optical vignette & sensor grain'
            },
            {
                id: 'arcade-neon',
                name: 'Arcade Neon',
                shortLabel: 'Arcade Neon',
                icon: 'fa-solid fa-bolt',
                badgeText: 'Arcade Neon',
                textColor: 'text-sky-300',
                borderColor: 'border-sky-500/40',
                bgColor: 'bg-sky-950/80',
                accentHex: '#38bdf8',
                desc: 'High-saturation cyberpunk arcade laser bloom, ultra-contrast & radiant flares'
            },
            {
                id: 'off',
                name: 'Filter: Off',
                shortLabel: 'Filter: Off',
                icon: 'fa-solid fa-ban',
                badgeText: 'Clean HD (Off)',
                textColor: 'text-slate-400',
                borderColor: 'border-slate-700',
                bgColor: 'bg-slate-900',
                accentHex: '#94a3b8',
                desc: 'Crisp raw digital 4K ultra-sharp canvas rendering without screen overlays'
            }
        ];

        function getSavedCrtMode() {
            try {
                const saved = localStorage.getItem('lolo_cyber_crt_mode') || 'off';
                // Backward compatibility mapping for old 3-state values
                if (saved === 'subtle') return 'crt-subtle';
                if (saved === 'heavy') return 'crt-heavy';
                const found = SCREEN_FILTERS.find(f => f.id === saved);
                return found ? found.id : 'off';
            } catch (e) {
                return 'off';
            }
        }

        function getNextCrtMode(currentMode) {
            const idx = SCREEN_FILTERS.findIndex(f => f.id === currentMode);
            const nextIdx = (idx >= 0 && idx < SCREEN_FILTERS.length - 1) ? idx + 1 : 0;
            return SCREEN_FILTERS[nextIdx].id;
        }

        function applyCrtMode(mode, save = true) {
            const wrapper = document.getElementById('canvas-container-wrapper');
            const btnVfx = document.getElementById('btn-vfx-toggle');
            const labelVfx = document.getElementById('label-vfx');
            const iconVfx = document.getElementById('icon-vfx');
            const labelActiveFilterBadge = document.getElementById('label-active-filter-badge');

            const filterObj = SCREEN_FILTERS.find(f => f.id === mode) || SCREEN_FILTERS[0];
            const activeMode = filterObj.id;

            if (wrapper) {
                // Remove all previous filter classes
                const allFilterClasses = SCREEN_FILTERS.map(f => `filter-${f.id}`);
                wrapper.classList.remove('crt-overlay', 'crt-subtle', 'crt-heavy', 'crt-glow', ...allFilterClasses);
                wrapper.classList.add(`filter-${activeMode}`);
            }

            if (labelVfx) {
                labelVfx.innerText = filterObj.shortLabel;
            }

            if (iconVfx) {
                iconVfx.className = `${filterObj.icon} pointer-events-none`;
            }

            if (btnVfx) {
                btnVfx.className = `btn-action bg-slate-800/90 hover:bg-slate-700 ${filterObj.textColor} text-xs font-bold px-3 py-2 rounded-xl border ${filterObj.borderColor} flex items-center justify-center gap-1.5 min-w-[110px] sm:min-w-[124px] select-none shrink-0 transition-all`;
                const nextId = getNextCrtMode(activeMode);
                const nextFilter = SCREEN_FILTERS.find(f => f.id === nextId) || SCREEN_FILTERS[0];
                btnVfx.title = `Screen Shader: ${filterObj.name} (Click to switch to ${nextFilter.name})`;
            }

            if (labelActiveFilterBadge) {
                labelActiveFilterBadge.innerText = filterObj.badgeText;
                labelActiveFilterBadge.className = `text-xs font-bold ${filterObj.textColor} orbitron-font ${filterObj.bgColor} border ${filterObj.borderColor} px-3 py-1 rounded-xl`;
            }

            // Sync visual cards in Codex modal if present
            document.querySelectorAll('.filter-card').forEach(card => {
                const fId = card.dataset.filter;
                const btn = card.querySelector('.btn-equip-filter');
                if (fId === activeMode) {
                    card.classList.add('border-pink-400', 'bg-pink-950/20');
                    card.classList.remove('border-slate-800');
                    if (btn) {
                        btn.innerText = 'ACTIVE';
                        btn.className = 'btn-equip-filter w-full text-[10px] font-bold py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white orbitron-font transition-all';
                    }
                } else {
                    card.classList.remove('border-pink-400', 'bg-pink-950/20');
                    card.classList.add('border-slate-800');
                    if (btn) {
                        btn.innerText = 'SELECT';
                        btn.className = 'btn-equip-filter w-full text-[10px] font-bold py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 orbitron-font transition-all';
                    }
                }
            });

            const gmShaderMap = {
                'off': 'clean',
                'arcade-neon': 'cyber_bloom',
                'crt-heavy': 'crt_arcade',
                'crt-subtle': 'crt_arcade',
                'synthwave': 'synthwave',
                'matrix': 'matrix',
                'amber': 'golden_vip'
            };
            if (document.documentElement) {
                document.documentElement.setAttribute('data-gm-shader', gmShaderMap[activeMode] || 'clean');
            }
            if (save) {
                try {
                    localStorage.setItem('lolo_cyber_crt_mode', activeMode);
                } catch (e) { }
            }
            return activeMode;
        }

        window.applyCrtMode = applyCrtMode;
        function initCrtToggle() {
            const btnVfx = document.getElementById('btn-vfx-toggle');
            const savedMode = getSavedCrtMode();
            applyCrtMode(savedMode, false);

            if (btnVfx && !btnVfx.__crtBound) {
                btnVfx.__crtBound = true;
                btnVfx.onclick = (e) => {
                    if (e) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                    const current = getSavedCrtMode();
                    const next = getNextCrtMode(current);
                    applyCrtMode(next, true);
                    if (typeof blurButtonEvent === 'function') {
                        blurButtonEvent(e);
                    } else if (typeof btnVfx.blur === 'function') {
                        btnVfx.blur();
                    }
                };
            }
        }
        initCrtToggle();

        // ==========================================
        // 3-STAR RATING & STATS ENGINE (OPTION A)
        // ==========================================
        const LEVEL_STATS_KEY = 'lolo_cyber_level_stats';

        function getLevelStatsMap() {
            try {
                return JSON.parse(localStorage.getItem(LEVEL_STATS_KEY) || '{}');
            } catch (e) {
                return {};
            }
        }

        function getLevelStats(levelId) {
            const map = getLevelStatsMap();
            if (map[levelId]) return map[levelId];
            if (typeof levelId === 'string' && levelId.startsWith('campaign_')) {
                const stageNum = parseInt(levelId.replace('campaign_', ''), 10);
                const unlocked = parseInt(localStorage.getItem('lolo_cyber_unlocked') || '1', 10);
                if (stageNum < unlocked) {
                    return { stars: 1, bestMoves: 20, bestTime: 12000 };
                }
            }
            return { stars: 0, bestMoves: Infinity, bestTime: Infinity };
        }

        function calculateStars(moves, optimalMoves) {
            const par = optimalMoves || 15;
            if (moves <= par + 2) return 3;
            if (moves <= Math.ceil(par * 1.5)) return 2;
            return 1;
        }

        function saveLevelStats(levelId, stars, moves, timeMs) {
            const map = getLevelStatsMap();
            const prev = map[levelId] || { stars: 0, bestMoves: Infinity, bestTime: Infinity };
            map[levelId] = {
                stars: Math.max(prev.stars || 0, stars),
                bestMoves: Math.min(prev.bestMoves || Infinity, moves),
                bestTime: Math.min(prev.bestTime || Infinity, timeMs),
                lastCleared: Date.now()
            };
            try {
                localStorage.setItem(LEVEL_STATS_KEY, JSON.stringify(map));
            } catch (e) { }
            updateTotalStarsDisplay();
        }

        function getTotalStars() {
            let total = 0;
            for (let i = 1; i <= 100; i++) {
                const stats = getLevelStats(`campaign_${i}`);
                if (stats && stats.stars) {
                    total += stats.stars;
                }
            }
            return total;
        }

        function updateTotalStarsDisplay() {
            const total = getTotalStars();
            const badge = document.getElementById('header-stars-text');
            if (badge) badge.innerText = `${total} / 300`;
        }

        function isModalElementOpen(idOrEl) {
            const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
            if (!el) return false;
            if (el.tagName === 'DIALOG') return Boolean(el.open || el.hasAttribute('open'));
            return !el.classList.contains('hidden') && el.style.display !== 'none';
        }
        window.isModalElementOpen = isModalElementOpen;

        function showModal(idOrEl) {
            const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
            if (!el) return;
            if (el.tagName === 'DIALOG') {
                el.__openedAt = Date.now();
                if (!el.open && !el.hasAttribute('open')) {
                    if (typeof el.showModal === 'function') {
                        try { el.showModal(); } catch (_) { el.setAttribute('open', ''); }
                    } else {
                        el.setAttribute('open', '');
                    }
                }
            } else {
                el.classList.remove('hidden', 'modal-hidden');
                el.classList.add('modal-active');
                el.style.setProperty('display', 'flex', 'important');
            }
        }
        window.showModal = showModal;

        function hideModal(idOrEl) {
            const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
            if (!el) return;
            if (el.tagName === 'DIALOG') {
                if (el.open && typeof el.close === 'function') el.close();
                else el.removeAttribute('open');
            } else {
                el.classList.remove('modal-active');
                el.classList.add('hidden', 'modal-hidden');
                el.style.setProperty('display', 'none', 'important');
            }
        }
        window.hideModal = hideModal;

        function hideAllModals() {
            const allModalIds = ['modal-daily-hack', 'modal-achievements', 'modal-sector-map', 'modal-sector-briefing', 'modal-levels', 'modal-random', 'modal-victory-random', 'modal-editor-json', 'modal-instructions'];
            allModalIds.forEach(id => hideModal(id));
        }
        window.hideAllModals = hideAllModals;

        function isAnyModalOpen() {
            const allModalIds = ['modal-daily-hack', 'modal-achievements', 'modal-sector-map', 'modal-sector-briefing', 'modal-levels', 'modal-random', 'modal-victory-random', 'modal-editor-json', 'modal-instructions'];
            return allModalIds.some(id => isModalElementOpen(id));
        }
        window.isAnyModalOpen = isAnyModalOpen;

        function bindDialogLightDismiss(dialog) {
            if (!dialog || dialog.dataset.lightDismissBound) return;
            dialog.dataset.lightDismissBound = 'true';
            const isVictory = dialog.id === 'modal-victory-random';
            if (!('closedBy' in HTMLDialogElement.prototype)) {
                const outside = (e) => {
                    const card = dialog.firstElementChild || dialog;
                    const r = card.getBoundingClientRect();
                    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
                };
                let pressedOutside = false;
                dialog.addEventListener('pointerdown', (e) => {
                    pressedOutside = outside(e) && (!isVictory || (Date.now() - (dialog.__openedAt || 0) >= 450));
                });
                dialog.addEventListener('pointerup', (e) => {
                    if (!pressedOutside || !outside(e) || !isModalElementOpen(dialog)) return;
                    if (isVictory) {
                        if (Date.now() - (dialog.__openedAt || 0) < 450) return;
                        if (typeof window.handleVictoryClose === 'function') {
                            window.handleVictoryClose();
                            return;
                        }
                    }
                    if (typeof dialog.close === 'function') dialog.close();
                    else dialog.removeAttribute('open');
                });
            }
            if (isVictory) {
                dialog.addEventListener('cancel', (e) => {
                    if (typeof window.handleVictoryClose === 'function') {
                        e.preventDefault();
                        window.handleVictoryClose();
                    }
                });
            }
            dialog.addEventListener('close', () => {
                dialog.returnValue = '';
                if (isVictory && window.game && window.game.isStageCompleted && typeof window.handleVictoryClose === 'function') {
                    window.handleVictoryClose();
                }
            });
        }
        document.querySelectorAll('dialog[closedby="any"], #modal-victory-random').forEach(bindDialogLightDismiss);


        /* =========================================================================
           HIGH-FIDELITY CYBERPUNK TOOLTIP SYSTEM (Interactive Hover HUD)
           ========================================================================= */
        class CyberTooltipSystem {
            constructor() {
                this.tooltip = document.getElementById('cyber-tooltip');
                this.textEl = document.getElementById('cyber-tooltip-text');
                this.iconEl = document.getElementById('cyber-tooltip-icon');
                this.keyEl = document.getElementById('cyber-tooltip-key');
                this.descEl = document.getElementById('cyber-tooltip-desc');
                this.arrowEl = document.getElementById('cyber-tooltip-arrow');
                this.currentTarget = null;
                this.showTimer = null;
                this.hideTimer = null;
                this.init();
            }

            init() {
                if (!this.tooltip) return;
                this.bindAll();
                if (typeof MutationObserver !== 'undefined' && document.body) {
                    const observer = new MutationObserver(() => this.bindAll());
                    observer.observe(document.body, { childList: true, subtree: true });
                }
            }

            bindAll() {
                const selector = '[data-tooltip-title], [data-tooltip-desc], button[title], a[title], select[title], .btn-action[title]';
                const elements = document.querySelectorAll(selector);

                elements.forEach(el => {
                    if (el.dataset.cyberTooltipBound) return;
                    el.dataset.cyberTooltipBound = 'true';

                    const nativeTitle = el.getAttribute('title');
                    if (nativeTitle && !el.dataset.tooltipDesc) {
                        el.dataset.tooltipDesc = nativeTitle;
                        el.removeAttribute('title');
                        el.dataset.storedTitle = nativeTitle;
                    }

                    el.addEventListener('mouseenter', (e) => this.onEnter(e, el));
                    el.addEventListener('mousemove', (e) => this.onMove(e, el));
                    el.addEventListener('mouseleave', () => this.onLeave());
                    el.addEventListener('click', () => this.hide());
                });
            }

            onEnter(e, el) {
                clearTimeout(this.hideTimer);
                clearTimeout(this.showTimer);
                this.currentTarget = el;

                this.showTimer = setTimeout(() => {
                    if (this.currentTarget !== el) return;
                    this.show(el);
                }, 100);
            }

            onMove(e, el) {
                if (this.currentTarget === el && this.tooltip.classList.contains('tooltip-visible')) {
                    this.position(el);
                }
            }

            onLeave() {
                clearTimeout(this.showTimer);
                this.currentTarget = null;
                this.hideTimer = setTimeout(() => {
                    this.hide();
                }, 60);
            }

            show(el) {
                if (!this.tooltip || !el) return;

                if (window.audio && typeof window.audio.playUiHover === 'function') {
                    window.audio.playUiHover();
                }

                const title = el.dataset.tooltipTitle || el.innerText.trim() || el.getAttribute('aria-label') || 'Action';
                const desc = el.dataset.tooltipDesc || el.dataset.storedTitle || '';
                const key = el.dataset.tooltipKey || '';
                const icon = el.dataset.tooltipIcon || 'fa-circle-info';

                if (!title && !desc) return;

                if (this.textEl) this.textEl.textContent = title;
                if (this.descEl) {
                    this.descEl.textContent = desc;
                    this.descEl.style.display = desc ? 'block' : 'none';
                }

                if (this.iconEl) {
                    this.iconEl.className = `fa-solid ${icon} text-cyan-400 text-[10px]`;
                }

                if (this.keyEl) {
                    if (key) {
                        this.keyEl.textContent = key;
                        this.keyEl.classList.remove('hidden');
                    } else {
                        this.keyEl.classList.add('hidden');
                    }
                }

                // Render invisible first to measure true bounds
                this.tooltip.classList.remove('hidden', 'tooltip-visible');
                this.tooltip.style.opacity = '0';
                this.position(el);
                void this.tooltip.offsetWidth;
                this.tooltip.style.opacity = '';
                this.tooltip.classList.add('tooltip-visible');
            }

            position(el) {
                if (!this.tooltip || !el) return;

                const rect = el.getBoundingClientRect();
                const tooltipRect = this.tooltip.getBoundingClientRect();

                let x = rect.left + rect.width / 2;
                const margin = 16;
                const halfWidth = (tooltipRect.width || 140) / 2;
                if (x - halfWidth < margin) x = halfWidth + margin;
                if (x + halfWidth > window.innerWidth - margin) x = window.innerWidth - halfWidth - margin;

                const h = tooltipRect.height || 60;
                let isBottom = false;
                let y = rect.top - 8;

                if (y - h < 12) {
                    y = rect.bottom + 8;
                    isBottom = true;
                }

                this.tooltip.style.left = `${Math.round(x)}px`;
                this.tooltip.style.top = `${Math.round(y)}px`;

                if (isBottom) {
                    this.tooltip.classList.add('tooltip-bottom');
                    if (this.arrowEl) {
                        this.arrowEl.className = "absolute left-1/2 -top-1.5 -translate-x-1/2 w-3 h-3 bg-slate-950 border-l border-t border-cyan-500/50 rotate-45";
                    }
                } else {
                    this.tooltip.classList.remove('tooltip-bottom');
                    if (this.arrowEl) {
                        this.arrowEl.className = "absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 bg-slate-950 border-r border-b border-cyan-500/50 rotate-45";
                    }
                }
            }

            hide() {
                if (!this.tooltip) return;
                this.tooltip.classList.remove('tooltip-visible');
                setTimeout(() => {
                    if (!this.tooltip.classList.contains('tooltip-visible')) {
                        this.tooltip.classList.add('hidden');
                    }
                }, 140);
            }
        }
        window.CyberTooltipSystem = CyberTooltipSystem;

        /* =========================================================================
           OPERATIVE FIELD MANUAL CONTROLLER (Tab Switching & Search Filtering)
           ========================================================================= */
        let __fieldManualFetchPromise = null;
        async function ensureFieldManualLoaded() {
            const modal = document.getElementById('modal-instructions');
            if (!modal || modal.dataset.loaded === 'true') return modal;
            if (!__fieldManualFetchPromise) {
                __fieldManualFetchPromise = fetch('chunks/modal-instructions.html')
                    .then(r => r.text())
                    .then(html => {
                        const doc = new DOMParser().parseFromString(html, 'text/html');
                        modal.replaceChildren(...doc.body.childNodes);
                        modal.dataset.loaded = 'true';
                        bindDialogLightDismiss(modal);
                        if (typeof window.__scrubDemoText === 'function') window.__scrubDemoText();
                    });
            }
            await __fieldManualFetchPromise;
            return modal;
        }
        window.ensureFieldManualLoaded = ensureFieldManualLoaded;

        function initFieldManual() {
            const modal = document.getElementById('modal-instructions');
            const btnOpenHeader = document.getElementById('btn-manual-modal');
            const btnOpenSidebar = document.getElementById('btn-open-manual-sidebar');
            const btnClose = document.getElementById('btn-close-instructions');
            const btnCloseBottom = document.getElementById('btn-close-instructions-bottom');
            const searchInput = document.getElementById('input-manual-search');

            const tabs = [
                { btn: document.getElementById('btn-tab-man-keys'), pane: document.getElementById('view-tab-man-keys') },
                { btn: document.getElementById('btn-tab-man-objectives'), pane: document.getElementById('view-tab-man-objectives') },
                { btn: document.getElementById('btn-tab-man-threats'), pane: document.getElementById('view-tab-man-threats') },
                { btn: document.getElementById('btn-tab-man-terrain'), pane: document.getElementById('view-tab-man-terrain') },
                { btn: document.getElementById('btn-tab-man-secrets'), pane: document.getElementById('view-tab-man-secrets') }
            ];

            const switchTab = (index) => {
                tabs.forEach((tab, i) => {
                    if (!tab.btn || !tab.pane) return;
                    if (i === index) {
                        tab.btn.className = "flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white border border-cyan-400 shadow-md shadow-blue-500/30 flex items-center justify-center gap-1.5 transition-all text-xs font-bold orbitron-font shrink-0";
                        tab.pane.classList.remove('hidden');
                    } else {
                        tab.btn.className = "flex-1 py-2 px-2.5 rounded-xl bg-slate-900/90 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 transition-all text-xs font-bold orbitron-font shrink-0";
                        tab.pane.classList.add('hidden');
                    }
                });
                if (window.audio && typeof window.audio.playTabSwitch === 'function') {
                    window.audio.playTabSwitch();
                }
            };

            tabs.forEach((tab, i) => {
                if (tab.btn) {
                    tab.btn.onclick = () => switchTab(i);
                }
            });

            const openManual = async (tabIndex = 0) => {
                const hadLoaded = modal && modal.dataset.loaded === 'true';
                await ensureFieldManualLoaded();
                if (!hadLoaded) {
                    // Re-bind freshly injected inner controls
                    initFieldManual();
                }
                const liveModal = document.getElementById('modal-instructions');
                const liveTabs = [
                    { btn: document.getElementById('btn-tab-man-keys'), pane: document.getElementById('view-tab-man-keys') },
                    { btn: document.getElementById('btn-tab-man-objectives'), pane: document.getElementById('view-tab-man-objectives') },
                    { btn: document.getElementById('btn-tab-man-threats'), pane: document.getElementById('view-tab-man-threats') },
                    { btn: document.getElementById('btn-tab-man-terrain'), pane: document.getElementById('view-tab-man-terrain') },
                    { btn: document.getElementById('btn-tab-man-secrets'), pane: document.getElementById('view-tab-man-secrets') }
                ];
                liveTabs.forEach((tab, i) => {
                    if (!tab.btn || !tab.pane) return;
                    if (i === tabIndex) {
                        tab.btn.className = "flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white border border-cyan-400 shadow-md shadow-blue-500/30 flex items-center justify-center gap-1.5 transition-all text-xs font-bold orbitron-font shrink-0";
                        tab.pane.classList.remove('hidden');
                    } else {
                        tab.btn.className = "flex-1 py-2 px-2.5 rounded-xl bg-slate-900/90 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 transition-all text-xs font-bold orbitron-font shrink-0";
                        tab.pane.classList.add('hidden');
                    }
                });
                showModal(liveModal);
                if (window.audio && typeof window.audio.playModalOpen === 'function') {
                    window.audio.playModalOpen();
                }
                const liveSearch = document.getElementById('input-manual-search');
                if (liveSearch) {
                    liveSearch.value = '';
                    filterSearch('');
                    setTimeout(() => liveSearch.focus(), 80);
                }
            };

            const closeManual = () => {
                hideModal(modal);
                if (window.audio && typeof window.audio.playModalClose === 'function') {
                    window.audio.playModalClose();
                }
            };

            if (btnOpenHeader) btnOpenHeader.onclick = () => openManual(0);
            if (btnOpenSidebar) btnOpenSidebar.onclick = () => openManual(0);
            if (btnClose) btnClose.onclick = closeManual;
            if (btnCloseBottom) btnCloseBottom.onclick = closeManual;

            const filterSearch = (query) => {
                const q = (query || '').toLowerCase().trim();
                const filterableCards = modal.querySelectorAll('.manual-card');
                filterableCards.forEach(card => {
                    const text = card.textContent.toLowerCase();
                    if (!q || text.includes(q)) {
                        card.style.display = '';
                    } else {
                        card.style.display = 'none';
                    }
                });
            };

            if (searchInput) {
                searchInput.addEventListener('input', (e) => filterSearch(e.target.value));
            }

            window.openFieldManual = openManual;
            window.closeFieldManual = closeManual;
        }
        window.initFieldManual = initFieldManual;

        function bootCyberGame() {
            if (window.__loloCyberBooted) return;
            window.__loloCyberBooted = true;

            const game = new GameEngine();
            window.game = game;
            window.GameEngine = GameEngine;

            // Initialize High-Fidelity Cyberpunk Tooltip System
            window.cyberTooltip = new CyberTooltipSystem();

            // Initialize Operative Field Manual
            initFieldManual();

            const blurButtonEvent = (e) => {
                const btn = e.currentTarget || (e.target && e.target.closest ? e.target.closest('button') : null);
                if (btn && typeof btn.blur === 'function') {
                    btn.blur();
                }
            };

            // Touch Gamepad Listeners
            const bindPad = (id, fn) => {
                const el = document.getElementById(id);
                if (el) {
                    el.onclick = (e) => { e.preventDefault(); fn(); blurButtonEvent(e); };
                }
            };

            const restartActiveLevel = () => {
                if ((game.currentMode === 'random' || game.currentMode === 'daily') && game.activeLevelData) {
                    game.initLevelFromData(game.activeLevelData);
                } else {
                    game.loadLevel(game.currentLevelIndex);
                }
            };

            const goToNextLevel = () => {
                // 1. If Victory modal is currently open, trigger its next action
                const modalVictory = document.getElementById('modal-victory-random');
                if (isModalElementOpen(modalVictory)) {
                    const btnVictoryNext = document.getElementById('btn-victory-next-random');
                    if (btnVictoryNext) {
                        btnVictoryNext.click();
                        return;
                    }
                }

                // 2. If Sector Briefing modal is currently open, dismiss it
                const modalBriefing = document.getElementById('modal-sector-briefing');
                if (isModalElementOpen(modalBriefing)) {
                    hideModal(modalBriefing);
                    return;
                }

                // 3. Otherwise, normal in-game next stage navigation
                if (game.currentMode === 'campaign') {
                    game.loadLevel(game.currentLevelIndex + 1);
                } else if (game.currentMode === 'random') {
                    if (typeof window.nextRandomProtocol === 'function') {
                        window.nextRandomProtocol();
                    } else {
                        game.loadRandomLevel(game.randomDifficulty || DIFFICULTY_HARD);
                    }
                } else if (game.currentMode === 'daily') {
                    game.loadDailyLevel();
                } else {
                    game.loadLevel(game.currentLevelIndex + 1);
                }
            };
            window.goToNextLevel = goToNextLevel;

            const goToPrevLevel = () => {
                const modalVictory = document.getElementById('modal-victory-random');
                if (isModalElementOpen(modalVictory)) {
                    hideModal(modalVictory);
                }
                const modalBriefing = document.getElementById('modal-sector-briefing');
                if (isModalElementOpen(modalBriefing)) {
                    hideModal(modalBriefing);
                    return;
                }
                if (game.currentMode === 'campaign') {
                    game.loadLevel(game.currentLevelIndex - 1);
                } else if (game.currentMode === 'random') {
                    if (typeof window.prevRandomProtocol === 'function') {
                        window.prevRandomProtocol();
                    } else if (game.activeLevelData) {
                        game.initLevelFromData(game.activeLevelData);
                    }
                } else if (game.currentMode === 'daily') {
                    game.loadDailyLevel();
                } else {
                    game.loadLevel(game.currentLevelIndex - 1);
                }
            };
            window.goToPrevLevel = goToPrevLevel;

            // Tactile Gamepad Button State Helper
            const setPadActive = (id, active) => {
                const el = document.getElementById(id);
                if (!el) return;
                if (active) {
                    el.classList.add('ring-2', 'ring-cyan-400', 'bg-cyan-900/80', 'scale-95', 'shadow-[0_0_15px_#00f0ff]');
                } else {
                    el.classList.remove('ring-2', 'ring-cyan-400', 'bg-cyan-900/80', 'scale-95', 'shadow-[0_0_15px_#00f0ff]');
                }
            };

            // ==========================================
            // HTML5 GAMEPAD API INTEGRATION
            // ==========================================
            let prevGamepadState = {};
            let gamepadLoopId = null;
            let lastAxisMove = 0;

            function processGamepad() {
                const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
                let gp = null;
                for (let i = 0; i < gamepads.length; i++) {
                    if (gamepads[i]) { gp = gamepads[i]; break; }
                }
                if (!gp) {
                    gamepadLoopId = requestAnimationFrame(processGamepad);
                    return;
                }

                // If any modal is currently displayed, do not process character movement
                if (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) {
                    gamepadLoopId = requestAnimationFrame(processGamepad);
                    return;
                }

                const state = {
                    up: gp.buttons[12]?.pressed || gp.axes[1] < -0.5,
                    down: gp.buttons[13]?.pressed || gp.axes[1] > 0.5,
                    left: gp.buttons[14]?.pressed || gp.axes[0] < -0.5,
                    right: gp.buttons[15]?.pressed || gp.axes[0] > 0.5,
                    shoot: gp.buttons[0]?.pressed || gp.buttons[2]?.pressed, // A or X
                    undo: gp.buttons[1]?.pressed || gp.buttons[4]?.pressed, // B or L1
                    restart: gp.buttons[8]?.pressed || gp.buttons[5]?.pressed, // Select or R1
                    next: gp.buttons[9]?.pressed // Start
                };

                const now = Date.now();
                const axisCooldown = 180; // ms between continuous axis movements

                const move = (dx, dy, key) => {
                    if (state[key] && !prevGamepadState[key]) {
                        setPadActive('btn-pad-' + key, true);
                        game.moveLolo(dx, dy);
                        lastAxisMove = now;
                    } else if (state[key] && prevGamepadState[key] && (now - lastAxisMove > axisCooldown)) {
                        setPadActive('btn-pad-' + key, true);
                        game.moveLolo(dx, dy);
                        lastAxisMove = now;
                    } else if (!state[key] && prevGamepadState[key]) {
                        setPadActive('btn-pad-' + key, false);
                    }
                };

                move(0, -1, 'up');
                move(0, 1, 'down');
                move(-1, 0, 'left');
                move(1, 0, 'right');

                if (state.shoot && !prevGamepadState.shoot) { setPadActive('btn-pad-shoot', true); game.shoot(); }
                else if (!state.shoot && prevGamepadState.shoot) { setPadActive('btn-pad-shoot', false); }

                if (state.undo && !prevGamepadState.undo) { setPadActive('btn-undo', true); game.undo(); }
                else if (!state.undo && prevGamepadState.undo) { setPadActive('btn-undo', false); }

                if (state.restart && !prevGamepadState.restart) restartActiveLevel();
                if (state.next && !prevGamepadState.next) goToNextLevel();

                prevGamepadState = state;
                gamepadLoopId = requestAnimationFrame(processGamepad);
            }

            window.addEventListener("gamepadconnected", (e) => {
                console.log("Gamepad connected at index %d: %s.", e.gamepad.index, e.gamepad.id);
                if (!gamepadLoopId) gamepadLoopId = requestAnimationFrame(processGamepad);
            });
            window.addEventListener("gamepaddisconnected", (e) => {
                console.log("Gamepad disconnected from index %d: %s", e.gamepad.index, e.gamepad.id);
            });

            // Keyboard Listeners with Gamepad Visual Mirroring
            window.addEventListener('keyup', (e) => {
                if (e.key === 'Shift') { game.visorShiftHeld = false; }
                if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setPadActive('btn-pad-up', false);
                if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setPadActive('btn-pad-down', false);
                if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setPadActive('btn-pad-left', false);
                if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setPadActive('btn-pad-right', false);
                if (e.key === ' ' || e.key === 'x' || e.key === 'X') setPadActive('btn-pad-shoot', false);
                if (e.key === 'z' || e.key === 'Z') setPadActive('btn-undo', false);
            });

            window.addEventListener('keydown', (e) => {
                if (e.key === 'Shift') { game.visorShiftHeld = true; }
                const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
                const isTyping = (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select');

                if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && !isTyping) {
                    e.preventDefault();
                }

                unlockAudio();

                if (isTyping) return;
                if (e.repeat && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                    e.preventDefault();
                    return;
                }

                // Enter / Space Progression on Open Victory Modal
                if (isModalElementOpen('modal-victory-random') && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    const mv = document.getElementById('modal-victory-random');
                    const focused = document.activeElement;
                    if (e.key === ' ' && focused && focused.tagName === 'BUTTON' && mv && mv.contains(focused)) {
                        focused.click();
                    } else {
                        goToNextLevel();
                    }
                    return;
                }

                // Enter Key Fast Level Progression
                if (e.key === 'Enter') {
                    e.preventDefault();
                    goToNextLevel();
                    return;
                }

                // If any modal is currently displayed, do not process character movement
                if (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) {
                    return;
                }

                if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { setPadActive('btn-pad-up', true); game.moveLolo(0, -1); }
                if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { setPadActive('btn-pad-down', true); game.moveLolo(0, 1); }
                if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { setPadActive('btn-pad-left', true); game.moveLolo(-1, 0); }
                if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { setPadActive('btn-pad-right', true); game.moveLolo(1, 0); }
                if (e.key === ' ' || e.key === 'x' || e.key === 'X') { setPadActive('btn-pad-shoot', true); game.shoot(); }
                if (e.key === 'z' || e.key === 'Z') { setPadActive('btn-undo', true); game.undo(); }
                if (e.key === 'r' || e.key === 'R') restartActiveLevel();
                if (e.key === 'h' || e.key === 'H') {
                    const btnHint = document.getElementById('btn-solve-hint');
                    if (btnHint) btnHint.click();
                }

                // Global Field Manual hotkey (F1 or ?)
                if (e.key === 'F1' || e.key === '?' || (e.key === '/' && e.shiftKey)) {
                    e.preventDefault();
                    const modal = document.getElementById('modal-instructions');
                    if (isModalElementOpen(modal)) {
                        if (typeof window.closeFieldManual === 'function') window.closeFieldManual();
                        else hideModal(modal);
                    } else {
                        if (typeof window.openFieldManual === 'function') window.openFieldManual();
                        else showModal(modal);
                    }
                    return;
                }

                // Sub-system hotkeys when not typing
                if (e.key === 'm' || e.key === 'M') {
                    const btn = document.getElementById('btn-sector-map');
                    if (btn) btn.click();
                } else if (e.key === 'l' || e.key === 'L') {
                    const btn = document.getElementById('btn-level-grid');
                    if (btn) btn.click();
                } else if (e.key === 'g' || e.key === 'G' || e.key === 'o' || e.key === 'O') {
                    const btn = document.getElementById('btn-random-modal');
                    if (btn) btn.click();
                } else if (e.key === 'd' || e.key === 'D') {
                    const btn = document.getElementById('btn-daily-hack');
                    if (btn) btn.click();
                } else if (e.key === 'n' || e.key === 'N') {
                    const btn = document.getElementById('btn-nudge-hint');
                    if (btn) btn.click();
                } else if (e.key === 'p' || e.key === 'P') {
                    const btn = document.getElementById('btn-music-toggle');
                    if (btn) btn.click();
                } else if (e.key === 'c' || e.key === 'C') {
                    const btn = document.getElementById('btn-achievements');
                    if (btn) btn.click();
                } else if (e.key === 'e' || e.key === 'E') {
                    const btn = document.getElementById('btn-editor-toggle');
                    if (btn) btn.click();
                } else if (e.key === 'v' || e.key === 'V') {
                    const btn = document.getElementById('btn-vfx-toggle');
                    if (btn) btn.click();
                } else if (e.key === 't' || e.key === 'T') {
                    const btn = document.getElementById('btn-lighting-toggle');
                    if (btn) btn.click();
                } else if (e.key === '[') {
                    goToPrevLevel();
                } else if (e.key === ']') {
                    goToNextLevel();
                }
            });

            bindPad('btn-pad-up', () => game.moveLolo(0, -1));
            bindPad('btn-pad-down', () => game.moveLolo(0, 1));
            bindPad('btn-pad-left', () => game.moveLolo(-1, 0));
            bindPad('btn-pad-right', () => game.moveLolo(1, 0));
            bindPad('btn-pad-shoot', () => game.shoot());
            bindPad('btn-undo', () => game.undo());
            bindPad('btn-reset', restartActiveLevel);
            bindPad('btn-stage-prev', goToPrevLevel);
            bindPad('btn-stage-next', goToNextLevel);

            const triggerGhostOrNudge = async (mode, maxSteps) => {
                const cellSize = game.canvas ? (game.canvas.width / (game.grid.length || GRID_SIZE)) : 30;
                const lx = game.lolo ? (game.lolo.renderX + 0.5) * cellSize : 150;
                const ly = game.lolo ? (game.lolo.renderY + 0.5) * cellSize : 150;
                if (!game.ghost) return;
                const toggleRes = await game.ghost.toggleAsync(game, { mode, maxSteps });
                if (toggleRes.active) {
                    audio.playPowerUp();
                    if (game.particles) {
                        const msg = mode === 'nudge'
                            ? 'NEXT 3 MOVES NUDGE'
                            : `AI GHOST ACTIVE [${(toggleRes.res && toggleRes.res.moves) || 'OPTIMAL'} MOVES]`;
                        const clr = mode === 'nudge' ? '#fbbf24' : '#00f0ff';
                        game.particles.floatingText(lx, ly - 35, msg, clr);
                        game.particles.ripple(lx, ly, clr, 65);
                    }
                } else if (toggleRes.res && !toggleRes.res.success) {
                    audio.playHit();
                    if (game.particles) {
                        game.particles.floatingText(lx, ly - 35, 'STUCK: PRESS (R) TO RESET', '#ff007f');
                        game.particles.ripple(lx, ly, '#ff007f', 40);
                    }
                } else {
                    audio.playHit();
                    if (game.particles) {
                        game.particles.floatingText(lx, ly - 35, mode === 'nudge' ? 'NUDGE HIDDEN' : 'AI GHOST DISMISSED', '#ff007f');
                    }
                }
            };

            bindPad('btn-solve-hint', () => triggerGhostOrNudge('full', Infinity));
            bindPad('btn-nudge-hint', () => triggerGhostOrNudge('nudge', 3));

            bindPad('btn-visor-toggle', () => {
                game.visorPinned = !game.visorPinned;
                const btnVisor = document.getElementById('btn-visor-toggle');
                if (btnVisor) {
                    btnVisor.classList.toggle('ring-2', game.visorPinned);
                    btnVisor.classList.toggle('ring-pink-400', game.visorPinned);
                    btnVisor.classList.toggle('text-pink-200', game.visorPinned);
                }
            });

            // Direct Canvas Click / Tap / Swipe Play Controls (1 pointer gesture = 1 move or 1 blaster shot)
            (() => {
                const playCanvas = document.getElementById('gameCanvas');
                if (!playCanvas) return;
                let activePtr = null;
                playCanvas.addEventListener('pointerdown', (e) => {
                    if (game.isEditorMode || isAnyModalOpen() || window.__gmGamePaused) return;
                    activePtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
                });
                playCanvas.addEventListener('pointerup', (e) => {
                    if (!activePtr || e.pointerId !== activePtr.id) return;
                    const start = activePtr;
                    activePtr = null;
                    if (game.isEditorMode || isAnyModalOpen() || window.__gmGamePaused) return;

                    const dxPx = e.clientX - start.x;
                    const dyPx = e.clientY - start.y;
                    const dist = Math.hypot(dxPx, dyPx);

                    if (dist >= 24) {
                        if (Math.abs(dxPx) > Math.abs(dyPx)) {
                            game.moveLolo(Math.sign(dxPx), 0);
                        } else {
                            game.moveLolo(0, Math.sign(dyPx));
                        }
                        return;
                    }

                    const rect = playCanvas.getBoundingClientRect();
                    if (!rect.width || !rect.height) return;
                    const boardSize = (game.grid && game.grid.length) || GRID_SIZE;
                    const cellX = Math.floor(((e.clientX - rect.left) / rect.width) * boardSize);
                    const cellY = Math.floor(((e.clientY - rect.top) / rect.height) * boardSize);
                    const dx = cellX - game.lolo.x;
                    const dy = cellY - game.lolo.y;
                    if (dx === 0 && dy === 0) {
                        game.shoot();
                    } else if (dx === 0 || dy === 0) {
                        game.moveLolo(Math.sign(dx), Math.sign(dy));
                    }
                });
                playCanvas.addEventListener('pointercancel', () => { activePtr = null; });
                playCanvas.addEventListener('touchend', (e) => {
                    if (!game.isEditorMode && game.isStageCompleted && e.cancelable) {
                        e.preventDefault();
                    }
                }, { passive: false });
            })();

            // Header AV & FX popover & Pause button
            (() => {
                const btnAv = document.getElementById('btn-av-settings');
                const popAv = document.getElementById('popover-av-settings');
                if (btnAv && popAv && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
                    btnAv.addEventListener('click', (e) => {
                        e.stopPropagation();
                        popAv.classList.toggle(':popover-open');
                    });
                    document.addEventListener('click', (e) => {
                        if (!popAv.contains(e.target) && e.target !== btnAv) {
                            popAv.classList.remove(':popover-open');
                        }
                    });
                }
                const btnHeaderPause = document.getElementById('btn-header-pause');
                if (btnHeaderPause) {
                    btnHeaderPause.addEventListener('click', () => {
                        if (window.CodecaineGameMaster && typeof window.CodecaineGameMaster.togglePause === 'function') {
                            window.CodecaineGameMaster.togglePause();
                        }
                    });
                }
            })();

            // Theme Switcher Listener
            const themeSelect = document.getElementById('select-theme');
            if (themeSelect) {
                const savedTheme = localStorage.getItem('lolo_cyber_active_theme') || 'synthwave';
                themeSelect.value = savedTheme;
                applyTheme(savedTheme);
                themeSelect.onchange = (e) => {
                    applyTheme(e.target.value, true);
                    e.target.blur();
                };
            }

            // CRT Preset Toggle Listener (Subtle -> Off -> Heavy) with persistent save state
            initCrtToggle();

            // Music Controls & Save State Persistence
            const bgmSelect = document.getElementById('select-bgm');
            const iconMusic = document.getElementById('icon-music');
            const iconHeaderMusic = document.getElementById('icon-header-music');
            const bgmMetaEl = document.getElementById('bgm-live-meta');
            const sliderBgmVol = document.getElementById('slider-bgm-volume');
            const labelBgmVol = document.getElementById('label-bgm-volume');

            const syncMusicUi = () => {
                const iconClass = audio.bgmEnabled ? 'fa-solid fa-pause' : 'fa-solid fa-play';
                if (iconMusic) iconMusic.className = iconClass;
                if (iconHeaderMusic) iconHeaderMusic.className = iconClass;
                if (bgmSelect) bgmSelect.value = String(audio.currentBgmTrack);
                if (bgmMetaEl && typeof audio.getCurrentTrackMeta === 'function') {
                    const meta = audio.getCurrentTrackMeta();
                    bgmMetaEl.textContent = `${meta.bpm} BPM • ${meta.section}`;
                }
            };

            const toggleMusicPlayback = (e) => {
                audio.bgmEnabled = !audio.bgmEnabled;
                if (audio.bgmEnabled) {
                    audio.startBGM(bgmSelect ? bgmSelect.value : audio.currentBgmTrack);
                    if (typeof window.__kickAudioVisualizer === 'function') window.__kickAudioVisualizer();
                } else {
                    audio.stopBGM();
                }
                audio.saveSettings();
                syncMusicUi();
                if (e) blurButtonEvent(e);
            };

            const switchTrackBy = (delta, e) => {
                if (delta > 0 && typeof audio.nextTrack === 'function') {
                    audio.nextTrack();
                } else if (delta < 0 && typeof audio.prevTrack === 'function') {
                    audio.prevTrack();
                }
                if (typeof window.__kickAudioVisualizer === 'function') window.__kickAudioVisualizer();
                if (typeof achievements !== 'undefined' && achievements) {
                    achievements.unlock('synth_dj');
                }
                syncMusicUi();
                if (e) blurButtonEvent(e);
            };

            if (bgmSelect) {
                bgmSelect.value = String(audio.currentBgmTrack);
                bgmSelect.onchange = function (e) {
                    audio.startBGM(e.target.value);
                    audio.saveSettings();
                    if (typeof window.__kickAudioVisualizer === 'function') window.__kickAudioVisualizer();
                    if (typeof achievements !== 'undefined' && achievements) {
                        achievements.unlock('synth_dj');
                    }
                    syncMusicUi();
                    e.target.blur();
                };
            }

            if (sliderBgmVol) {
                const initPct = Math.round((typeof audio.bgmVolume === 'number' ? audio.bgmVolume : 0.78) * 100);
                sliderBgmVol.value = String(initPct);
                if (labelBgmVol) labelBgmVol.textContent = `${initPct}%`;
                sliderBgmVol.oninput = function (e) {
                    const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    if (typeof audio.setMusicVolume === 'function') {
                        audio.setMusicVolume(pct / 100);
                    }
                    if (labelBgmVol) labelBgmVol.textContent = `${pct}%`;
                };
                sliderBgmVol.onchange = function () {
                    audio.saveSettings();
                };
            }

            const btnMusic = document.getElementById('btn-music-toggle');
            if (btnMusic) btnMusic.onclick = toggleMusicPlayback;

            const btnHeaderMusic = document.getElementById('btn-header-music-toggle');
            if (btnHeaderMusic) btnHeaderMusic.onclick = toggleMusicPlayback;

            const btnHeaderMusicNext = document.getElementById('btn-header-music-next');
            if (btnHeaderMusicNext) btnHeaderMusicNext.onclick = (e) => switchTrackBy(1, e);

            const btnBgmPrev = document.getElementById('btn-bgm-prev');
            if (btnBgmPrev) btnBgmPrev.onclick = (e) => switchTrackBy(-1, e);

            const btnBgmNext = document.getElementById('btn-bgm-next');
            if (btnBgmNext) btnBgmNext.onclick = (e) => switchTrackBy(1, e);

            syncMusicUi();

            // Unlock AudioContext & start BGM on first user interaction
            let audioUnlocked = false;
            const unlockAudio = () => {
                if (!audioUnlocked) {
                    audioUnlocked = true;
                    audio.init();
                    if (typeof audio.initUiSoundHooks === 'function') {
                        audio.initUiSoundHooks();
                    }
                    if (audio.bgmEnabled) {
                        audio.startBGM(bgmSelect ? bgmSelect.value : audio.currentBgmTrack);
                        if (typeof window.__kickAudioVisualizer === 'function') window.__kickAudioVisualizer();
                    }
                    syncMusicUi();
                    const prompt = document.getElementById('audio-unlock-prompt');
                    if (prompt) prompt.classList.add('hidden');
                }
            };
            window.addEventListener('keydown', unlockAudio, { once: true });
            window.addEventListener('pointerdown', unlockAudio, { once: true });

            // Real-Time Web Audio Equalizer Spectrum Render Loop
            (() => {
                const visCanvas = document.getElementById('audio-visualizer-canvas');
                if (!visCanvas) return;
                const vctx = visCanvas.getContext('2d');
                if (!vctx) return;

                let visRafRunning = false;
                const drawVisualizer = () => {
                    const w = visCanvas.width;
                    const h = visCanvas.height;
                    vctx.clearRect(0, 0, w, h);

                    if (typeof audio !== 'undefined' && typeof audio.getCurrentTrackMeta === 'function') {
                        const metaEl = document.getElementById('bgm-live-meta');
                        if (metaEl) {
                            const meta = audio.getCurrentTrackMeta();
                            metaEl.textContent = `${meta.bpm} BPM • ${meta.section}`;
                        }
                    }

                    const freqData = (typeof audio !== 'undefined' && audio.getFrequencyData) ? audio.getFrequencyData() : null;
                    const isMuted = !audio || !audio.bgmEnabled;

                    const numBars = 16;
                    const barWidth = 3.5;
                    const gap = 1.5;
                    const startX = Math.floor((w - (numBars * barWidth + (numBars - 1) * gap)) / 2);

                    for (let i = 0; i < numBars; i++) {
                        let val = 0;
                        if (!isMuted && freqData && freqData.length > 0) {
                            const dataIdx = Math.min(freqData.length - 1, Math.floor((i / numBars) * (freqData.length * 0.85)));
                            val = (freqData[dataIdx] || 0) / 255;
                        } else {
                            val = 0.12;
                        }

                        const barHeight = Math.max(2, Math.floor(val * (h - 2)));
                        const x = startX + i * (barWidth + gap);
                        const y = h - barHeight - 1;

                        const grad = vctx.createLinearGradient(0, h, 0, 0);
                        grad.addColorStop(0, '#00f0ff');
                        grad.addColorStop(0.55, '#f472b6');
                        grad.addColorStop(1, '#ff007f');

                        vctx.fillStyle = grad;
                        vctx.fillRect(x, y, barWidth, barHeight);

                        if (barHeight > 4) {
                            vctx.fillStyle = '#ffffff';
                            vctx.fillRect(x, y, barWidth, 1);
                        }
                    }
                    if (!isMuted) {
                        requestAnimationFrame(drawVisualizer);
                    } else {
                        visRafRunning = false;
                    }
                };
                window.__kickAudioVisualizer = () => {
                    if (!visRafRunning) {
                        visRafRunning = true;
                        requestAnimationFrame(drawVisualizer);
                    }
                };
                drawVisualizer();
            })();

            const btnSound = document.getElementById('btn-sound');
            if (btnSound) {
                const iconSound = document.getElementById('icon-sound');
                if (iconSound) iconSound.className = audio.sfxEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
                btnSound.onclick = function (e) {
                    audio.sfxEnabled = !audio.sfxEnabled;
                    audio.saveSettings();
                    if (iconSound) iconSound.className = audio.sfxEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
                    blurButtonEvent(e);
                };
            }

            // 100 Levels Modal Grid & Star Badges
            const modalLevels = document.getElementById('modal-levels');
            const grid100 = document.getElementById('grid-100-levels');

            const btnUnlockAll = document.getElementById('btn-unlock-all');
            if (btnUnlockAll) {
                btnUnlockAll.onclick = (e) => {
                    game.unlockedLevel = 100;
                    game.saveProgress();
                    render100Grid();
                    blurButtonEvent(e);
                };
            }

            function render100Grid() {
                window.render100GridGlobal = render100Grid;
                updateTotalStarsDisplay();
                if (!grid100) return;

                grid100.innerHTML = '';
                for (let i = 1; i <= 100; i++) {
                    const btn = document.createElement('button');
                    const isUnlocked = i <= game.unlockedLevel;
                    const stats = getLevelStats(`campaign_${i}`);
                    const stars = stats.stars || 0;

                    let starStr = '';
                    if (isUnlocked) {
                        if (stars === 3) starStr = '<span class="text-amber-400 text-[9px] font-mono leading-none mt-0.5">★★★</span>';
                        else if (stars === 2) starStr = '<span class="text-amber-300/80 text-[9px] font-mono leading-none mt-0.5">★★☆</span>';
                        else if (stars === 1) starStr = '<span class="text-cyan-300/80 text-[9px] font-mono leading-none mt-0.5">★☆☆</span>';
                        else starStr = '<span class="text-slate-600 text-[9px] font-mono leading-none mt-0.5">☆☆☆</span>';
                    }

                    let btnStyle = 'bg-slate-900/60 text-slate-600 cursor-not-allowed border border-slate-800';
                    if (isUnlocked) {
                        if (stars === 3) {
                            btnStyle = 'bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-500/50 shadow-md shadow-amber-500/20';
                        } else {
                            btnStyle = 'bg-cyan-600/80 hover:bg-cyan-500 text-white border border-cyan-400/50 shadow-md shadow-cyan-500/20';
                        }
                    }

                    btn.className = `p-1.5 rounded-xl font-bold text-xs flex flex-col items-center justify-center transition-all ${btnStyle}`;
                    btn.innerHTML = isUnlocked ? `<span>${i}</span>${starStr}` : `<i class="fa-solid fa-lock text-[10px]"></i>`;
                    btn.disabled = !isUnlocked;

                    if (isUnlocked) {
                        btn.onclick = () => {
                            game.loadLevel(i - 1);
                            hideModal(modalLevels);
                            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                document.activeElement.blur();
                            }
                        };
                    }
                    grid100.appendChild(btn);
                }

                const progressText = document.getElementById('levels-progress-text');
                if (progressText) {
                    const totalStars = getTotalStars();
                    progressText.innerText = `Unlocked: ${game.unlockedLevel} / 100 • ⭐ Campaign Stars: ${totalStars} / 300`;
                }
            }

            render100Grid();

            document.getElementById('btn-level-grid').onclick = (e) => {
                showModal(modalLevels);
                blurButtonEvent(e);
            };

            document.getElementById('btn-close-levels').onclick = () => {
                hideModal(modalLevels);
            };

            // ==========================================
            // DAILY HACK PROTOCOL MODAL BINDINGS
            // ==========================================
            const modalDaily = document.getElementById('modal-daily-hack');
            const btnDaily = document.getElementById('btn-daily-hack');
            const btnCloseDaily = document.getElementById('btn-close-daily');
            const btnLaunchDaily = document.getElementById('btn-launch-daily');
            const btnReplayDaily = document.getElementById('btn-replay-daily');

            if (btnDaily && modalDaily) {
                btnDaily.onclick = (e) => {
                    DailyHackManager.renderModalUI();
                    showModal(modalDaily);
                    blurButtonEvent(e);
                };
            }

            const handleDailyModalClose = () => {
                hideModal(modalDaily);
                if (game) {
                    if (game.isStageCompleted) {
                        game.isStageCompleted = false;
                        if (game.currentMode === 'daily') {
                            game.loadDailyLevel(game.dailyDate);
                        } else {
                            game.loadLevel(game.currentLevelIndex);
                        }
                    }
                }
                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                    document.activeElement.blur();
                }
            };

            if (btnCloseDaily && modalDaily) {
                btnCloseDaily.onclick = handleDailyModalClose;
            }

            if (btnLaunchDaily && modalDaily) {
                btnLaunchDaily.onclick = (e) => {
                    hideModal(modalDaily);
                    game.loadDailyLevel();
                    if (audio && audio.playWarp) audio.playWarp();
                    if (game.particles) {
                        const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                        const cx = (game.lolo.renderX + 0.5) * cellSize;
                        const cy = (game.lolo.renderY + 0.5) * cellSize;
                        game.particles.floatingText(game.canvas.width / 2, 45, "DAILY PROTOCOL INFILTRATED", '#f59e0b');
                        game.particles.ripple(cx, cy, '#f59e0b');
                    }
                    blurButtonEvent(e);
                };
            }

            const btnDailyReturn = document.getElementById('btn-daily-return-campaign');
            if (btnDailyReturn && modalDaily) {
                btnDailyReturn.onclick = (e) => {
                    hideModal(modalDaily);
                    game.loadLevel(game.currentLevelIndex);
                    blurButtonEvent(e);
                };
            }

            const btnReturnCampaign = document.getElementById('btn-return-campaign');
            if (btnReturnCampaign) {
                btnReturnCampaign.onclick = (e) => {
                    game.loadLevel(game.currentLevelIndex);
                    blurButtonEvent(e);
                };
            }

            // Sync daily streak badge in header
            const headerDailyStreak = document.getElementById('header-daily-streak');
            if (headerDailyStreak) headerDailyStreak.innerText = DailyHackManager.getStreak();

            // ==========================================
            // CYBER ACHIEVEMENTS MATRIX MODAL BINDINGS
            // ==========================================
            const modalAchievements = document.getElementById('modal-achievements');
            const btnAchievements = document.getElementById('btn-achievements');
            const btnCloseAchievements = document.getElementById('btn-close-achievements');

            if (btnAchievements && modalAchievements) {
                btnAchievements.onclick = (e) => {
                    achievements.renderGrid();
                    showModal(modalAchievements);
                    blurButtonEvent(e);
                };
            }

            if (btnCloseAchievements && modalAchievements) {
                btnCloseAchievements.onclick = () => hideModal(modalAchievements);
            }

            document.querySelectorAll('.btn-ach-filter').forEach(btn => {
                btn.onclick = () => {
                    document.querySelectorAll('.btn-ach-filter').forEach(b => {
                        b.classList.remove('active', 'bg-cyan-950', 'text-cyan-300', 'border-cyan-500/60');
                        b.classList.add('bg-slate-900', 'text-slate-400', 'border-slate-800');
                    });
                    btn.classList.add('active', 'bg-cyan-950', 'text-cyan-300', 'border-cyan-500/60');
                    btn.classList.remove('bg-slate-900', 'text-slate-400', 'border-slate-800');
                    achievements.renderGrid(btn.dataset.category || 'all');
                };
            });

            // Initial achievement badge sync
            achievements.updateHeaderBadge();

            // ==========================================
            // OPERATIVE CODEX & SKINS WARDROBE BINDINGS
            // ==========================================
            function initCodexSkinsWardrobe() {
                const btnTabTrophies = document.getElementById('btn-tab-trophies');
                const btnTabSkins = document.getElementById('btn-tab-skins');
                const btnTabFilters = document.getElementById('btn-tab-filters');
                const viewTabTrophies = document.getElementById('view-tab-trophies');
                const viewTabSkins = document.getElementById('view-tab-skins');
                const viewTabFilters = document.getElementById('view-tab-filters');
                const labelActiveSkin = document.getElementById('label-active-skin-badge');
                const filtersContainer = document.getElementById('filters-container');

                function switchTab(active) {
                    // Reset tab buttons
                    if (btnTabTrophies) btnTabTrophies.className = 'flex-1 py-2 rounded-xl bg-slate-900 text-slate-400 hover:text-emerald-300 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-2 transition-all';
                    if (btnTabSkins) btnTabSkins.className = 'flex-1 py-2 rounded-xl bg-slate-900 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-2 transition-all';
                    if (btnTabFilters) btnTabFilters.className = 'flex-1 py-2 rounded-xl bg-slate-900 text-slate-400 hover:text-pink-300 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-2 transition-all';

                    // Hide all tab views
                    if (viewTabTrophies) viewTabTrophies.classList.add('hidden');
                    if (viewTabSkins) viewTabSkins.classList.add('hidden');
                    if (viewTabFilters) viewTabFilters.classList.add('hidden');

                    if (active === 'trophies') {
                        if (btnTabTrophies) btnTabTrophies.className = 'flex-1 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white border border-emerald-400 shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all';
                        if (viewTabTrophies) viewTabTrophies.classList.remove('hidden');
                    } else if (active === 'skins') {
                        if (btnTabSkins) btnTabSkins.className = 'flex-1 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white border border-cyan-400 shadow-md shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all';
                        if (viewTabSkins) viewTabSkins.classList.remove('hidden');
                        renderSkinPreviews();
                    } else if (active === 'filters') {
                        if (btnTabFilters) btnTabFilters.className = 'flex-1 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 text-white border border-pink-400 shadow-md shadow-pink-500/20 flex items-center justify-center gap-2 transition-all';
                        if (viewTabFilters) viewTabFilters.classList.remove('hidden');
                        renderFilterCards();
                    }
                }

                if (btnTabTrophies) btnTabTrophies.onclick = () => switchTab('trophies');
                if (btnTabSkins) btnTabSkins.onclick = () => switchTab('skins');
                if (btnTabFilters) btnTabFilters.onclick = () => switchTab('filters');

                const skins = ['infiltrator', 'synthwave', 'vanguard', 'berserker', 'matrix'];
                const skinNames = {
                    infiltrator: 'Cyber Infiltrator',
                    synthwave: 'Neon Synthwave',
                    vanguard: 'Auric Vanguard',
                    berserker: 'Crimson Berserk',
                    matrix: 'Matrix Phantom'
                };

                function renderSkinPreviews() {
                    skins.forEach(s => {
                        const cvs = document.getElementById(`preview-skin-${s}`);
                        if (!cvs) return;
                        const pctx = cvs.getContext('2d');
                        if (!pctx) return;
                        const w = cvs.width || 80;
                        const h = cvs.height || 80;
                        pctx.clearRect(0, 0, w, h);
                        const dummyGame = Object.create(game);
                        dummyGame.activeSkin = s;
                        dummyGame.animTick = 20;
                        dummyGame.isDead = false;
                        dummyGame.isLoloInDanger = () => false;
                        dummyGame.countRemainingHearts = () => 1;
                        dummyGame.lolo = { x: 0, y: 0, dir: 'down', renderX: 0, renderY: 0 };
                        dummyGame.lastMoveTick = 0;
                        dummyGame.drawFuturisticLolo(pctx, 8, 8, 64, s);
                    });
                    updateEquipUI();
                }

                function updateEquipUI() {
                    const curSkin = localStorage.getItem('lolo_active_skin') || 'infiltrator';
                    game.activeSkin = curSkin;
                    if (labelActiveSkin) labelActiveSkin.innerText = skinNames[curSkin] || 'Cyber Infiltrator';

                    document.querySelectorAll('.skin-card').forEach(card => {
                        const sk = card.dataset.skin;
                        const btn = card.querySelector('.btn-equip-skin');
                        if (sk === curSkin) {
                            card.classList.add('border-cyan-400', 'bg-cyan-950/20');
                            card.classList.remove('border-slate-800');
                            if (btn) {
                                btn.innerText = 'EQUIPPED';
                                btn.className = 'btn-equip-skin w-full text-[10px] font-bold py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white orbitron-font transition-all';
                            }
                        } else {
                            card.classList.remove('border-cyan-400', 'bg-cyan-950/20');
                            if (btn) {
                                btn.innerText = 'EQUIP';
                                btn.className = 'btn-equip-skin w-full text-[10px] font-bold py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 orbitron-font transition-all';
                            }
                        }
                    });
                }

                document.querySelectorAll('.skin-card').forEach(card => {
                    card.onclick = () => {
                        const sk = card.dataset.skin;
                        if (sk) {
                            game.setSkin(sk);
                            updateEquipUI();
                            audio.playPowerUp();
                            if (game.particles) {
                                const cellSize = game.canvas ? (game.canvas.width / (game.grid.length || GRID_SIZE)) : 30;
                                game.particles.floatingText(game.canvas.width / 2, 100, `SKIN EQUIPPED: ${skinNames[sk].toUpperCase()}`, '#00f0ff');
                            }
                        }
                    };
                });

                function renderFilterCards() {
                    if (!filtersContainer) return;
                    const curFilter = getSavedCrtMode();
                    filtersContainer.innerHTML = '';

                    SCREEN_FILTERS.forEach(f => {
                        const isActive = (f.id === curFilter);
                        const card = document.createElement('div');
                        card.className = `filter-card cyber-glass p-3 rounded-2xl border ${isActive ? 'border-pink-400 bg-pink-950/20' : 'border-slate-800 hover:border-pink-500/40'} flex flex-col items-center text-center gap-2 cursor-pointer transition-all group select-none`;
                        card.dataset.filter = f.id;

                        card.innerHTML = `
                            <div class="w-16 h-16 rounded-2xl bg-slate-950/90 border ${f.borderColor} flex items-center justify-center relative overflow-hidden shadow-inner text-2xl ${f.textColor} group-hover:scale-105 transition-transform">
                                <i class="${f.icon}"></i>
                            </div>
                            <div class="space-y-0.5 w-full">
                                <h4 class="text-xs font-bold ${f.textColor} orbitron-font truncate">${f.name}</h4>
                                <p class="text-[9px] text-slate-400 line-clamp-2 h-7 leading-tight">${f.desc}</p>
                            </div>
                            <button class="btn-equip-filter w-full text-[10px] font-bold py-1.5 rounded-xl ${isActive ? 'bg-pink-600 hover:bg-pink-500 text-white' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'} orbitron-font transition-all">
                                ${isActive ? 'ACTIVE' : 'SELECT'}
                            </button>
                        `;

                        card.onclick = () => {
                            applyCrtMode(f.id, true);
                            renderFilterCards();
                            audio.playPowerUp();
                            if (game.particles) {
                                game.particles.floatingText(game.canvas.width / 2, 100, `FILTER: ${f.name.toUpperCase()}`, f.accentHex || '#ec4899');
                            }
                        };

                        filtersContainer.appendChild(card);
                    });
                }

                renderSkinPreviews();
                renderFilterCards();
            }
            initCodexSkinsWardrobe();

            // ==========================================
            // 2D DYNAMIC RAYCAST LIGHTING TOGGLE
            // ==========================================
            function initLightingToggle() {
                const btnLight = document.getElementById('btn-lighting-toggle');
                const labelLight = document.getElementById('label-lighting');
                const iconLight = document.getElementById('icon-lighting');
                if (!btnLight) return;

                const saved = localStorage.getItem('lolo_lighting_enabled');
                game.lightingEnabled = (saved === 'true');

                const updateUI = () => {
                    if (labelLight) labelLight.innerText = game.lightingEnabled ? 'Light: ON' : 'Light: OFF';
                    if (iconLight) iconLight.className = game.lightingEnabled ? 'fa-solid fa-lightbulb text-amber-400 pointer-events-none' : 'fa-regular fa-lightbulb text-slate-500 pointer-events-none';
                    if (btnLight) {
                        btnLight.className = game.lightingEnabled
                            ? 'btn-action bg-slate-800/90 hover:bg-slate-700 text-amber-300 text-xs font-bold px-3 py-2 rounded-xl border border-amber-500/40 flex items-center justify-center gap-1.5 select-none shrink-0 shadow-sm'
                            : 'btn-action bg-slate-900/90 hover:bg-slate-800 text-slate-400 text-xs font-bold px-3 py-2 rounded-xl border border-slate-700 flex items-center justify-center gap-1.5 select-none shrink-0';
                    }
                };
                updateUI();

                btnLight.onclick = (e) => {
                    game.lightingEnabled = !game.lightingEnabled;
                    localStorage.setItem('lolo_lighting_enabled', String(game.lightingEnabled));
                    updateUI();
                    blurButtonEvent(e);
                };
            }
            initLightingToggle();

            // ==========================================
            // SECTOR OVERWORLD MAP MODAL BINDINGS
            // ==========================================
            // ==========================================
            // SECTOR OVERWORLD MAP & CHAMBER MATRIX ENGINE
            // ==========================================
            let activeSectorDrawerId = 1;
            let sectorOverrideUnlocked = (localStorage.getItem('lolo_sector_override_unlocked') === 'true');

            function launchSectorStage(stageNum) {
                const num = parseInt(stageNum, 10);
                if (num >= 1 && num <= 100) {
                    const modalSector = document.getElementById('modal-sector-map');
                    if (modalSector) hideModal(modalSector);
                    game.loadLevel(num - 1);
                    if (game.particles && game.canvas) {
                        game.particles.floatingText(game.canvas.width / 2, 75, `SECTOR INFILTRATION: STAGE ${num}`, '#38bdf8');
                    }
                    if (typeof audio !== 'undefined' && audio && audio.playDoorOpened) {
                        audio.playDoorOpened();
                    }
                }
            }
            window.launchSectorStage = launchSectorStage;

            function launchSectorBoss(stageNum, bossName) {
                const num = parseInt(stageNum, 10);
                if (num >= 1 && num <= 100) {
                    const modalSector = document.getElementById('modal-sector-map');
                    if (modalSector) hideModal(modalSector);
                    game.loadLevel(num - 1);
                    if (game.particles && game.canvas) {
                        game.particles.floatingText(game.canvas.width / 2, 75, `⚡ APEX GUARDIAN #${num}: ${bossName.toUpperCase()} ⚡`, '#f43f5e');
                    }
                    if (typeof audio !== 'undefined' && audio && audio.playDailyFanfare) {
                        audio.playDailyFanfare();
                    }
                }
            }
            window.launchSectorBoss = launchSectorBoss;

            function renderSectorMap() {
                const modalSector = document.getElementById('modal-sector-map');
                const cardsContainer = document.getElementById('sector-map-cards-container');
                const progressBadge = document.getElementById('sector-map-progress-badge');
                const overrideBtn = document.getElementById('btn-sector-override-unlock');
                const overrideLabel = document.getElementById('label-sector-override-unlock');
                if (!cardsContainer) return;

                // Sync Override Button UI
                if (overrideLabel) {
                    overrideLabel.innerText = sectorOverrideUnlocked ? 'Locks: OVERRIDDEN' : 'Override Locks';
                }
                if (overrideBtn) {
                    overrideBtn.className = sectorOverrideUnlocked
                        ? 'text-[10px] bg-amber-950/80 border border-amber-500/60 text-amber-300 font-bold px-2.5 py-1.5 rounded-xl font-mono flex items-center gap-1.5 shadow-sm'
                        : 'text-[10px] bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 px-2.5 py-1.5 rounded-xl font-mono flex items-center gap-1.5 transition-all shadow-sm';
                }

                const currentStage = game.currentLevelIndex + 1;
                const currentSectorId = Math.min(5, Math.floor(game.currentLevelIndex / 20) + 1);

                // Default drawer to player's current sector if not manually set
                if (!activeSectorDrawerId || activeSectorDrawerId < 1 || activeSectorDrawerId > 5) {
                    activeSectorDrawerId = currentSectorId;
                }

                // Global telemetry aggregation
                let totalCampaignCleared = 0;
                let totalStars = 0;
                for (let i = 1; i <= 100; i++) {
                    const st = getLevelStats(`campaign_${i}`);
                    if (st && st.stars > 0) {
                        totalCampaignCleared++;
                        totalStars += st.stars;
                    } else if (i < game.unlockedLevel) {
                        totalCampaignCleared++;
                        totalStars += 1;
                    }
                }

                if (progressBadge) {
                    progressBadge.innerText = `${totalCampaignCleared}/100 Cleared • ⭐ ${totalStars}/300 Stars • Current: Sec ${currentSectorId}`;
                }

                // Render 5 Sector Cards
                cardsContainer.innerHTML = '';
                SECTORS_DATA.forEach(sec => {
                    let clearedInSec = 0;
                    let starsInSec = 0;
                    let nextUncleared = sec.startStage;
                    let foundUncleared = false;

                    for (let s = sec.startStage; s <= sec.endStage; s++) {
                        const st = getLevelStats(`campaign_${s}`);
                        const isCleared = (st && st.stars > 0) || (s < game.unlockedLevel);
                        if (isCleared) {
                            clearedInSec++;
                            starsInSec += (st.stars || 1);
                        } else if (!foundUncleared) {
                            nextUncleared = s;
                            foundUncleared = true;
                        }
                    }

                    const isUnlocked = sectorOverrideUnlocked || (game.unlockedLevel >= sec.startStage);
                    const isCurrent = (currentStage >= sec.startStage && currentStage <= sec.endStage);
                    const isSecured = clearedInSec >= 20;
                    const bossStats = getLevelStats(`campaign_${sec.bossStage}`);
                    const bossCleared = (bossStats && bossStats.stars > 0) || (game.unlockedLevel > sec.bossStage);
                    const progressPercent = Math.round((clearedInSec / 20) * 100);

                    // Card wrapper styles
                    let cardBorder = sec.borderClass;
                    let cardBg = sec.gradient;
                    let cardRing = '';
                    if (isCurrent) {
                        cardBorder = 'border-cyan-400';
                        cardRing = 'ring-2 ring-cyan-400/60 shadow-xl shadow-cyan-500/20';
                    } else if (!isUnlocked) {
                        cardBorder = 'border-slate-800';
                        cardBg = 'from-slate-950 to-slate-900/40 opacity-75';
                    }

                    const card = document.createElement('div');
                    card.className = `cyber-glass p-3.5 rounded-2xl border ${cardBorder} ${cardRing} flex flex-col justify-between gap-2.5 bg-gradient-to-b ${cardBg} shadow-lg relative overflow-hidden transition-all duration-200`;

                    // Status Pill
                    let statusBadge = '';
                    if (isCurrent) {
                        statusBadge = `<span class="text-[9px] font-bold text-emerald-300 bg-emerald-950 border border-emerald-500/60 px-2 py-0.5 rounded-full orbitron-font flex items-center gap-1 animate-pulse"><i class="fa-solid fa-crosshairs text-[8px]"></i> ACTIVE</span>`;
                    } else if (isSecured) {
                        statusBadge = `<span class="text-[9px] font-bold text-amber-300 bg-amber-950 border border-amber-500/60 px-2 py-0.5 rounded-full orbitron-font flex items-center gap-1"><i class="fa-solid fa-circle-check text-[8px]"></i> SECURED</span>`;
                    } else if (isUnlocked) {
                        statusBadge = `<span class="text-[9px] font-bold text-cyan-300 bg-cyan-950/80 border border-cyan-500/40 px-2 py-0.5 rounded-full orbitron-font">UNLOCKED</span>`;
                    } else {
                        statusBadge = `<span class="text-[9px] font-bold text-slate-500 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-full orbitron-font flex items-center gap-1"><i class="fa-solid fa-lock text-[8px]"></i> LOCKED</span>`;
                    }

                    card.innerHTML = `
                        <div class="space-y-1.5">
                            <div class="flex justify-between items-center">
                                <span class="text-[10px] font-bold ${sec.badgeBg} px-2 py-0.5 rounded orbitron-font">SECTOR ${sec.id} [${sec.code}]</span>
                                <div class="flex items-center gap-1.5">
                                    <span class="text-[10px] text-amber-300 font-mono">${sec.startStage}–${sec.endStage}</span>
                                    ${statusBadge}
                                </div>
                            </div>
                            <h3 class="text-sm font-bold text-white orbitron-font tracking-wide">${sec.name}</h3>
                            <p class="text-[11px] text-slate-400 leading-snug line-clamp-2">${sec.desc}</p>

                            <!-- Progress & Star Bar -->
                            <div class="space-y-1 pt-1">
                                <div class="flex justify-between items-center text-[10px] font-mono">
                                    <span class="text-slate-400">${clearedInSec}/20 Cleared (${progressPercent}%)</span>
                                    <span class="text-amber-300 font-bold">⭐ ${starsInSec}/60</span>
                                </div>
                                <div class="w-full bg-slate-950/80 h-1.5 rounded-full overflow-hidden border border-slate-800">
                                    <div class="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300" style="width: ${progressPercent}%"></div>
                                </div>
                            </div>
                        </div>

                        <!-- Guardian Telemetry Box & Action Buttons -->
                        <div class="space-y-2 pt-1 border-t border-slate-800/80">
                            <div class="bg-slate-950/90 p-2 rounded-xl border border-slate-800 text-[10px] font-mono flex items-center justify-between">
                                <div>
                                    <span class="text-slate-500 block text-[9px]">APEX GUARDIAN:</span>
                                    <span class="${sec.textColor} font-bold flex items-center gap-1 text-[10px]">
                                        <i class="fa-solid ${sec.bossIcon}"></i> ${sec.bossName}
                                    </span>
                                </div>
                                <div>
                                    ${bossCleared 
                                        ? `<span class="text-amber-400 font-bold text-[9px] bg-amber-950/80 border border-amber-500/40 px-1.5 py-0.5 rounded flex items-center gap-1"><i class="fa-solid fa-trophy text-[8px]"></i> DEFEATED</span>`
                                        : `<span class="text-rose-400 font-bold text-[9px] bg-rose-950/80 border border-rose-500/40 px-1.5 py-0.5 rounded flex items-center gap-1"><i class="fa-solid fa-skull text-[8px]"></i> ACTIVE</span>`
                                    }
                                </div>
                            </div>

                            <!-- Buttons Row -->
                            <div class="grid grid-cols-2 gap-1.5">
                                <button class="btn-card-infiltrate py-1.5 px-2 rounded-xl font-bold text-[10px] orbitron-font flex items-center justify-center gap-1 shadow-sm transition-all ${
                                    isUnlocked 
                                        ? `bg-gradient-to-r ${sec.btnGradient}` 
                                        : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                                }" data-stage="${nextUncleared}" ${isUnlocked ? '' : 'disabled'}>
                                    <i class="fa-solid ${isUnlocked ? 'fa-play' : 'fa-lock'} text-[9px]"></i>
                                    <span>${isUnlocked ? (clearedInSec > 0 ? `Resume (${nextUncleared})` : `Infiltrate (${sec.startStage})`) : `Req Stg ${sec.startStage}`}</span>
                                </button>
                                <button class="btn-card-boss py-1.5 px-2 rounded-xl font-bold text-[10px] orbitron-font flex items-center justify-center gap-1 shadow-sm transition-all ${
                                    isUnlocked 
                                        ? 'bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-300' 
                                        : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                                }" data-stage="${sec.bossStage}" data-boss="${sec.bossName}" ${isUnlocked ? '' : 'disabled'}>
                                    <i class="fa-solid fa-skull text-yellow-300 text-[9px]"></i>
                                    <span>Boss ${sec.bossStage}</span>
                                </button>
                            </div>

                            <!-- View Chambers Quick Selector Button -->
                            <button class="btn-card-view-chambers w-full py-1 rounded-lg text-[9px] font-mono border ${
                                activeSectorDrawerId === sec.id
                                    ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-300 font-bold'
                                    : 'bg-slate-900/60 hover:bg-slate-800 border-slate-800 text-slate-400'
                            } flex items-center justify-center gap-1 transition-all" data-sector="${sec.id}">
                                <i class="fa-solid fa-grip text-[8px]"></i>
                                <span>Chamber Matrix (1–20)</span>
                            </button>
                        </div>
                    `;

                    // Button Click Handlers
                    const btnInfiltrate = card.querySelector('.btn-card-infiltrate');
                    if (btnInfiltrate && isUnlocked) {
                        btnInfiltrate.onclick = (e) => {
                            launchSectorStage(nextUncleared);
                            blurButtonEvent(e);
                        };
                    }

                    const btnBoss = card.querySelector('.btn-card-boss');
                    if (btnBoss && isUnlocked) {
                        btnBoss.onclick = (e) => {
                            launchSectorBoss(sec.bossStage, sec.bossName);
                            blurButtonEvent(e);
                        };
                    }

                    const btnViewChambers = card.querySelector('.btn-card-view-chambers');
                    if (btnViewChambers) {
                        btnViewChambers.onclick = (e) => {
                            activeSectorDrawerId = sec.id;
                            renderSectorDrawer();
                            blurButtonEvent(e);
                        };
                    }

                    cardsContainer.appendChild(card);
                });

                // Render the interactive Sector Chamber Matrix Drawer below the cards
                renderSectorDrawer();
            }
            window.renderSectorMap = renderSectorMap;

            function renderSectorDrawer() {
                const sec = SECTORS_DATA.find(s => s.id === activeSectorDrawerId) || SECTORS_DATA[0];
                const drawerTitle = document.getElementById('drawer-sector-title');
                const drawerMechanics = document.getElementById('drawer-sector-mechanics');
                const tabsContainer = document.getElementById('sector-drawer-tabs');
                const gridContainer = document.getElementById('sector-chambers-grid');
                const btnQuickResume = document.getElementById('btn-drawer-quick-resume');
                const labelQuickResume = document.getElementById('label-drawer-quick-resume');
                const btnLaunchBoss = document.getElementById('btn-drawer-launch-boss');
                const labelLaunchBoss = document.getElementById('label-drawer-launch-boss');

                if (drawerTitle) {
                    drawerTitle.innerText = `Sector ${sec.id}: ${sec.name} (Stages ${sec.startStage}–${sec.endStage})`;
                    drawerTitle.className = `text-xs font-bold ${sec.textColor} orbitron-font`;
                }
                if (drawerMechanics) {
                    drawerMechanics.innerText = sec.mechanics;
                }

                // Render Drawer Tabs
                if (tabsContainer) {
                    tabsContainer.innerHTML = '';
                    SECTORS_DATA.forEach(s => {
                        const isUnlocked = sectorOverrideUnlocked || (game.unlockedLevel >= s.startStage);
                        const isSelected = s.id === activeSectorDrawerId;
                        const tabBtn = document.createElement('button');
                        tabBtn.className = `px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1 ${
                            isSelected
                                ? `${s.badgeBg} font-bold shadow-sm`
                                : (isUnlocked 
                                    ? 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-400' 
                                    : 'bg-slate-950 border-slate-900 text-slate-600 opacity-60')
                        }`;
                        tabBtn.innerHTML = `<span>Sec ${s.id}</span> <span class="text-[8px] font-mono opacity-70">(${s.startStage}–${s.endStage})</span>`;
                        tabBtn.onclick = (e) => {
                            activeSectorDrawerId = s.id;
                            renderSectorMap();
                            blurButtonEvent(e);
                        };
                        tabsContainer.appendChild(tabBtn);
                    });
                }

                // Calculate next uncleared in this drawer sector
                let nextUncompleted = sec.startStage;
                let foundUncompleted = false;
                for (let s = sec.startStage; s <= sec.endStage; s++) {
                    const st = getLevelStats(`campaign_${s}`);
                    const isCleared = (st && st.stars > 0) || (s < game.unlockedLevel);
                    if (!isCleared && !foundUncompleted) {
                        nextUncompleted = s;
                        foundUncompleted = true;
                    }
                }

                const isDrawerSecUnlocked = sectorOverrideUnlocked || (game.unlockedLevel >= sec.startStage);

                if (btnQuickResume) {
                    if (labelQuickResume) {
                        labelQuickResume.innerText = isDrawerSecUnlocked
                            ? `Infiltrate Stage ${nextUncompleted}`
                            : `Locked (Reach Stg ${sec.startStage})`;
                    }
                    btnQuickResume.disabled = !isDrawerSecUnlocked;
                    btnQuickResume.className = isDrawerSecUnlocked
                        ? `px-3 py-1.5 rounded-lg bg-gradient-to-r ${sec.btnGradient} font-bold text-[11px] orbitron-font flex items-center gap-1.5 shadow-md transition-all cursor-pointer`
                        : 'px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-500 font-bold text-[11px] orbitron-font flex items-center gap-1.5 cursor-not-allowed';
                    btnQuickResume.onclick = (e) => {
                        if (isDrawerSecUnlocked) launchSectorStage(nextUncompleted);
                        blurButtonEvent(e);
                    };
                }

                if (btnLaunchBoss) {
                    if (labelLaunchBoss) {
                        labelLaunchBoss.innerText = `Apex Boss ${sec.bossStage}`;
                    }
                    btnLaunchBoss.disabled = !isDrawerSecUnlocked;
                    btnLaunchBoss.className = isDrawerSecUnlocked
                        ? 'px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] orbitron-font flex items-center gap-1.5 shadow-md shadow-rose-500/20 transition-all cursor-pointer'
                        : 'px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-500 font-bold text-[11px] orbitron-font flex items-center gap-1.5 cursor-not-allowed';
                    btnLaunchBoss.onclick = (e) => {
                        if (isDrawerSecUnlocked) launchSectorBoss(sec.bossStage, sec.bossName);
                        blurButtonEvent(e);
                    };
                }

                // Render 20 Chambers Grid
                if (gridContainer) {
                    gridContainer.innerHTML = '';
                    for (let sNum = sec.startStage; sNum <= sec.endStage; sNum++) {
                        const isStageUnlocked = sectorOverrideUnlocked || (sNum <= game.unlockedLevel);
                        const isCurrentStage = (game.currentLevelIndex + 1 === sNum);
                        const stats = getLevelStats(`campaign_${sNum}`);
                        const stars = stats.stars || 0;
                        const isCleared = (stars > 0) || (sNum < game.unlockedLevel);

                        let starMarkup = '';
                        if (stars === 3) starMarkup = '<span class="text-amber-400 text-[8px] font-mono leading-none">★★★</span>';
                        else if (stars === 2) starMarkup = '<span class="text-amber-300 text-[8px] font-mono leading-none">★★☆</span>';
                        else if (stars === 1) starMarkup = '<span class="text-cyan-300 text-[8px] font-mono leading-none">★☆☆</span>';
                        else if (isCleared) starMarkup = '<span class="text-emerald-400 text-[8px] font-mono leading-none">✓</span>';
                        else starMarkup = '<span class="text-slate-600 text-[8px] font-mono leading-none">☆☆☆</span>';

                        let stageBtnStyle = 'bg-slate-900/60 text-slate-600 border-slate-800 cursor-not-allowed';
                        if (isCurrentStage) {
                            stageBtnStyle = 'bg-cyan-950 text-cyan-300 border-cyan-400 ring-2 ring-cyan-400 shadow-md shadow-cyan-500/30 scale-[1.05] z-10';
                        } else if (isStageUnlocked) {
                            if (stars === 3) {
                                stageBtnStyle = 'bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/10 hover:scale-105';
                            } else if (isCleared) {
                                stageBtnStyle = 'bg-slate-900 hover:bg-slate-800 text-emerald-300 border-emerald-500/40 hover:scale-105';
                            } else {
                                stageBtnStyle = 'bg-slate-900 hover:bg-cyan-950 text-cyan-200 border-slate-700 hover:border-cyan-500 hover:scale-105';
                            }
                        }

                        const stageBtn = document.createElement('button');
                        stageBtn.className = `p-1.5 rounded-xl border flex flex-col items-center justify-center transition-all ${stageBtnStyle}`;
                        stageBtn.disabled = !isStageUnlocked;
                        stageBtn.innerHTML = isStageUnlocked
                            ? `<div class="flex items-center gap-1 font-bold text-xs"><span>${sNum}</span>${isCurrentStage ? '<span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping"></span>' : ''}</div>${starMarkup}`
                            : `<span class="text-xs font-bold opacity-40">${sNum}</span><i class="fa-solid fa-lock text-[8px] mt-0.5"></i>`;

                        if (isStageUnlocked) {
                            stageBtn.onclick = (e) => {
                                launchSectorStage(sNum);
                                blurButtonEvent(e);
                            };
                        }

                        gridContainer.appendChild(stageBtn);
                    }
                }
            }

            function initSectorMapModal() {
                const modalSector = document.getElementById('modal-sector-map');
                const btnSector = document.getElementById('btn-sector-map');
                const btnCloseSector = document.getElementById('btn-close-sector-map');
                const btnOverride = document.getElementById('btn-sector-override-unlock');

                if (btnSector && modalSector) {
                    btnSector.onclick = (e) => {
                        // Set drawer focus to player's current sector
                        activeSectorDrawerId = Math.min(5, Math.floor(game.currentLevelIndex / 20) + 1);
                        renderSectorMap();
                        showModal(modalSector);
                        blurButtonEvent(e);
                    };
                }

                if (btnCloseSector && modalSector) {
                    btnCloseSector.onclick = () => hideModal(modalSector);
                }

                if (btnOverride) {
                    btnOverride.onclick = (e) => {
                        sectorOverrideUnlocked = !sectorOverrideUnlocked;
                        localStorage.setItem('lolo_sector_override_unlocked', String(sectorOverrideUnlocked));
                        renderSectorMap();
                        blurButtonEvent(e);
                    };
                }
            }
            initSectorMapModal();

            // ==========================================
            // SECTOR BRIEFING NARRATIVE MODAL BINDINGS
            // ==========================================
            const modalBriefing = document.getElementById('modal-sector-briefing');
            const btnOpenBriefing = document.getElementById('btn-open-sector-briefing');
            const btnCloseBriefing = document.getElementById('btn-close-briefing');
            const btnStartMission = document.getElementById('btn-start-briefing-mission');

            if (btnOpenBriefing) {
                btnOpenBriefing.onclick = (e) => {
                    game.showSectorBriefing();
                    blurButtonEvent(e);
                };
            }

            if (btnCloseBriefing && modalBriefing) {
                btnCloseBriefing.onclick = () => hideModal(modalBriefing);
            }

            if (btnStartMission && modalBriefing) {
                btnStartMission.onclick = () => hideModal(modalBriefing);
            }

            // Modal backdrop dismiss handler for all overlay modals
            const allModalIds = ['modal-daily-hack', 'modal-achievements', 'modal-sector-map', 'modal-sector-briefing', 'modal-levels', 'modal-random', 'modal-victory-random', 'modal-editor-json', 'modal-instructions'];
            allModalIds.forEach(id => {
                const m = document.getElementById(id);
                if (m) {
                    m.addEventListener('click', (e) => {
                        if (e.target === m) {
                            if (id === 'modal-victory-random') {
                                if (Date.now() - (m.__openedAt || 0) < 450) return;
                                if (typeof window.handleVictoryClose === 'function') {
                                    window.handleVictoryClose();
                                } else {
                                    hideModal(m);
                                }
                            } else if (id === 'modal-daily-hack') {
                                handleDailyModalClose();
                            } else {
                                hideModal(m);
                            }
                        }
                    });
                }
            });

            // Global Escape key dismiss for open modals
            window.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    if (isModalElementOpen('modal-victory-random')) {
                        e.preventDefault();
                        if (typeof window.handleVictoryClose === 'function') {
                            window.handleVictoryClose();
                        } else {
                            hideModal('modal-victory-random');
                        }
                        return;
                    }
                    if (isModalElementOpen('modal-daily-hack')) {
                        e.preventDefault();
                        handleDailyModalClose();
                        return;
                    }
                    allModalIds.forEach(id => {
                        if (isModalElementOpen(id)) {
                            hideModal(id);
                        }
                    });
                }
            });

            // ==========================================
            // SPEEDRUN TIMER HUD TOGGLE
            // ==========================================
            const timerContainer = document.getElementById('hud-timer-container');
            if (timerContainer) {
                timerContainer.onclick = () => {
                    game.speedrunEnabled = !game.speedrunEnabled;
                    if (game.speedrunEnabled) {
                        timerContainer.classList.add('speedrun-active');
                        achievements.unlock('speedrun_mode');
                        if (game.particles) {
                            const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                            game.particles.floatingText(game.canvas.width / 2, 40, 'SPEEDRUN SPLIT TIMER ACTIVE', '#00f0ff');
                        }
                    } else {
                        timerContainer.classList.remove('speedrun-active');
                    }
                };
            }

            // ==========================================
            // RANDOM LEVEL GENERATOR LAB MODAL LOGIC
            // ==========================================
            // RANDOM LEVEL GENERATOR LAB MODAL LOGIC
            // ==========================================
            const modalRandom = document.getElementById('modal-random');
            const previewCanvas = document.getElementById('randomPreviewCanvas');
            const previewCtx = previewCanvas.getContext('2d');
            const inputSeed = document.getElementById('input-random-seed');
            const gridSizeSelect = document.getElementById('select-random-grid-size');
            const blockDensitySelect = document.getElementById('select-random-block-density');
            const biomeSelect = document.getElementById('select-random-biome');
            const btnRollSeed = document.getElementById('btn-roll-seed');
            const btnGenPreview = document.getElementById('btn-gen-preview');
            const btnPlayRandom = document.getElementById('btn-play-random');
            const btnSelectAllEnemies = document.getElementById('btn-random-select-all-enemies');
            const enemyChips = document.querySelectorAll('.btn-rnd-enemy-chip');
            const btnSelectAllBlocks = document.getElementById('btn-random-select-all-blocks');
            const btnClearBlocks = document.getElementById('btn-random-clear-blocks');
            const blockChips = document.querySelectorAll('.btn-rnd-block-chip');
            const btnSelectAllPrefabs = document.getElementById('btn-random-select-all-prefabs');
            const btnClearPrefabs = document.getElementById('btn-random-clear-prefabs');
            const prefabChips = document.querySelectorAll('.btn-rnd-prefab-chip');
            const diffButtons = document.querySelectorAll('.btn-diff-card');
            let selectedGridSize = Number(gridSizeSelect?.value || 11);

            inputSeed.dataset.userEdited = 'false';
            inputSeed.addEventListener('input', () => {
                inputSeed.dataset.userEdited = 'true';
            });
            inputSeed.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    generateAndDisplayLevel(false);
                }
            });

            const usedRandomSeeds = new Set();
            const usedRandomLayouts = new Set();
            let selectedDifficulty = DIFFICULTY_EASY;
            let currentGeneratedLevel = null;

            function getRandomArchitectOptions() {
                const activeEnemies = [];
                enemyChips.forEach(chip => {
                    if (chip.classList.contains('active')) {
                        activeEnemies.push(chip.dataset.enemy);
                    }
                });

                const activeBlocks = [];
                const bChips = document.querySelectorAll('.btn-rnd-block-chip');
                bChips.forEach(chip => {
                    if (chip.classList.contains('active')) {
                        activeBlocks.push(chip.dataset.block);
                    }
                });

                const activePrefabs = [];
                const pChips = document.querySelectorAll('.btn-rnd-prefab-chip');
                pChips.forEach(chip => {
                    if (chip.classList.contains('active')) {
                        activePrefabs.push(chip.dataset.prefab);
                    }
                });

                const archSelect = document.getElementById('select-random-archetype');
                const preferredArchetype = archSelect ? archSelect.value : 'all';
                const activeGenreChip = document.querySelector('.btn-rnd-genre-chip.active');
                const preferredGenre = activeGenreChip ? activeGenreChip.dataset.genre : 'all';

                const hasEnemyRestriction = activeEnemies.length > 0 && activeEnemies.length < enemyChips.length;
                const hasBlockRestriction = activeBlocks.length > 0 && activeBlocks.length < bChips.length;
                const hasPrefabRestriction = activePrefabs.length > 0 && activePrefabs.length < pChips.length;

                return {
                    allowedEnemies: hasEnemyRestriction ? activeEnemies : null,
                    allowedBlocks: hasBlockRestriction ? activeBlocks : null,
                    allowedPrefabs: hasPrefabRestriction ? activePrefabs : null,
                    preferredArchetype: preferredArchetype,
                    preferredGenre: preferredGenre,
                    blockDensity: blockDensitySelect ? blockDensitySelect.value : 'balanced',
                    biome: biomeSelect ? biomeSelect.value : 'all',
                    includeGrass: document.getElementById('chk-random-grass')?.checked ?? true,
                    includeSand: document.getElementById('chk-random-sand')?.checked ?? true,
                    includeWater: document.getElementById('chk-random-water')?.checked ?? true,
                    includeTrees: document.getElementById('chk-random-trees')?.checked ?? true,
                    includePortals: document.getElementById('chk-random-portals')?.checked ?? true,
                    includeIce: document.getElementById('chk-random-ice')?.checked ?? true,
                    includeArrows: document.getElementById('chk-random-arrows')?.checked ?? true,
                    includeCracked: document.getElementById('chk-random-cracked')?.checked ?? true
                };
            }

            function getLevelLayoutSignature(level) {
                if (!level) return 'empty';

                const gridSignature = (level.grid || []).map(row => row.join('')).join('|');
                const blocksSignature = (level.blocks || [])
                    .map(b => `${b.type || 'alloy'}:${b.dir || ''}:${b.x}:${b.y}`)
                    .sort()
                    .join(';');
                const enemiesSignature = (level.enemies || [])
                    .map(e => `${e.type}:${e.x}:${e.y}:${e.dir || ''}:${e.axis || ''}:${(e.dirs || []).join(',')}`)
                    .sort()
                    .join(';');

                return `${gridSignature}|${blocksSignature}|${enemiesSignature}|${level.lolo ? `${level.lolo.x},${level.lolo.y}` : 'na'}`;
            }

            function generateUniqueSeed() {
                if (usedRandomSeeds.size > 150) {
                    const arr = [...usedRandomSeeds].slice(-50);
                    usedRandomSeeds.clear();
                    arr.forEach(s => usedRandomSeeds.add(s));
                }
                let nextSeed = '';
                let attempts = 0;
                do {
                    nextSeed = createRandomSeed();
                    attempts++;
                    if (attempts > RANDOM_SEED_ATTEMPT_LIMIT) {
                        nextSeed = createFallbackRandomSeed();
                    }
                } while (usedRandomSeeds.has(nextSeed));

                usedRandomSeeds.add(nextSeed);
                return nextSeed;
            }

            function generateUniqueRandomLevel(difficulty, preferredSeed = '') {
                if (usedRandomLayouts.size > 150) {
                    const arr = [...usedRandomLayouts].slice(-50);
                    usedRandomLayouts.clear();
                    arr.forEach(s => usedRandomLayouts.add(s));
                }
                const requestedSeed = preferredSeed.trim();
                const options = getRandomArchitectOptions();
                if (requestedSeed) {
                    usedRandomSeeds.add(requestedSeed);
                    const level = LoloRandomGenerator.generate(difficulty, requestedSeed, selectedGridSize, null, options);
                    usedRandomLayouts.add(getLevelLayoutSignature(level));
                    return { seed: requestedSeed, level };
                }

                let attempts = 0;
                while (attempts < RANDOM_LEVEL_ATTEMPT_LIMIT) {
                    const seed = generateUniqueSeed();
                    const level = LoloRandomGenerator.generate(difficulty, seed, selectedGridSize, null, options);
                    const signature = getLevelLayoutSignature(level);

                    if (!usedRandomLayouts.has(signature)) {
                        usedRandomLayouts.add(signature);
                        return { seed, level };
                    }

                    attempts++;
                }

                const fallbackSeed = createFallbackRandomSeed();
                const fallbackLevel = LoloRandomGenerator.generate(difficulty, fallbackSeed, selectedGridSize, null, options);
                usedRandomSeeds.add(fallbackSeed);
                usedRandomLayouts.add(getLevelLayoutSignature(fallbackLevel));
                return { seed: fallbackSeed, level: fallbackLevel };
            }

            function applyGeneratedLevel(generated) {
                if (!generated || !generated.level) return null;

                inputSeed.dataset.userEdited = 'false';
                inputSeed.value = generated.seed;
                currentGeneratedLevel = generated.level;
                renderMiniPreview(currentGeneratedLevel);
                updateRandomTelemetry(currentGeneratedLevel);
                if (generated.seed && generated.level.solverResult?.moves) {
                    addSeedToHistory(generated.seed, selectedDifficulty, generated.level.solverResult.moves);
                }
                return currentGeneratedLevel;
            }

            let simulationInterval = null;

            function renderMiniPreview(lvl, options = {}) {
                if (!lvl) return;
                const targetGrid = options.simGrid || lvl.grid;
                const targetBlocks = options.simBlocks || lvl.blocks || [];
                const targetEnemies = options.simEnemies || lvl.enemies || [];
                const boardSize = (targetGrid && targetGrid.length) || GRID_SIZE;
                const size = previewCanvas.width / boardSize;
                previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);

                // 1. Draw Grid Tiles
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        const t = targetGrid[r][c];
                        const x = c * size;
                        const y = r * size;

                        if (t === TILE_WALL) {
                            previewCtx.fillStyle = '#0f172a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#00f0ff';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
                        } else if (t === TILE_TREE) {
                            previewCtx.fillStyle = '#060c18';
                            previewCtx.fillRect(x, y, size, size);
                            // Mini trunk
                            previewCtx.fillStyle = '#381e0f';
                            previewCtx.fillRect(x + size * 0.4, y + size * 0.5, size * 0.2, size * 0.4);
                            // Mini layered canopy
                            previewCtx.fillStyle = '#14532d';
                            previewCtx.beginPath();
                            previewCtx.arc(x + size * 0.5, y + size * 0.45, size * 0.38, 0, Math.PI * 2);
                            previewCtx.fill();
                            previewCtx.fillStyle = '#22c55e';
                            previewCtx.beginPath();
                            previewCtx.arc(x + size * 0.5, y + size * 0.38, size * 0.28, 0, Math.PI * 2);
                            previewCtx.fill();
                            previewCtx.fillStyle = '#86efac';
                            previewCtx.beginPath();
                            previewCtx.arc(x + size * 0.45, y + size * 0.32, size * 0.12, 0, Math.PI * 2);
                            previewCtx.fill();
                        } else if (t === TILE_WATER) {
                            previewCtx.fillStyle = '#031438';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.fillStyle = '#0284c7';
                            previewCtx.fillRect(x + size * 0.2, y + size * 0.45, size * 0.6, size * 0.1);
                        } else if (t === TILE_SAND) {
                            previewCtx.fillStyle = '#1f1b0c';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = 'rgba(234, 179, 8, 0.15)';
                            previewCtx.strokeRect(x, y, size, size);
                        } else if (t === TILE_GRASS) {
                            previewCtx.fillStyle = '#081c15';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = 'rgba(16, 185, 129, 0.15)';
                            previewCtx.strokeRect(x, y, size, size);
                        } else if (t === TILE_HEART || t === TILE_HEART_AMMO) {
                            previewCtx.fillStyle = '#0a0e1a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.fillStyle = (t === TILE_HEART_AMMO) ? '#ff007f' : '#ffb700';
                            previewCtx.beginPath();
                            previewCtx.arc(x + size / 2, y + size / 2, size / 3, 0, Math.PI * 2);
                            previewCtx.fill();
                        } else if (t === TILE_CHEST_CLOSED) {
                            const inset = Math.max(1, size * 0.1);
                            previewCtx.fillStyle = '#1e293b';
                            previewCtx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                            previewCtx.strokeStyle = '#ffb700';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                        } else if (t === TILE_CHEST_OPENED) {
                            const inset = Math.max(1, size * 0.1);
                            previewCtx.fillStyle = '#451a03';
                            previewCtx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                            previewCtx.strokeStyle = '#f59e0b';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                            previewCtx.fillStyle = '#fbbf24';
                            previewCtx.beginPath();
                            previewCtx.arc(x + size / 2, y + size / 2, size / 4, 0, Math.PI * 2);
                            previewCtx.fill();
                        } else if (t === TILE_DOOR_CLOSED) {
                            const inset = Math.max(0.5, size * 0.08);
                            previewCtx.fillStyle = '#1e1b4b';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#4338ca';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                        } else if (t === TILE_DOOR_OPEN) {
                            const inset = Math.max(0.5, size * 0.08);
                            previewCtx.fillStyle = '#064e3b';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#10b981';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
                            previewCtx.fillStyle = '#34d399';
                            previewCtx.fillRect(x + size * 0.25, y + size * 0.25, size * 0.5, size * 0.5);
                        } else if (t === TILE_ICE) {
                            previewCtx.fillStyle = '#051829';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#38bdf8';
                            previewCtx.lineWidth = 0.8;
                            previewCtx.strokeRect(x, y, size, size);
                        } else if (t === TILE_LAVA) {
                            previewCtx.fillStyle = '#450a0a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.fillStyle = '#ea580c';
                            previewCtx.fillRect(x + size * 0.15, y + size * 0.35, size * 0.7, size * 0.3);
                        } else if (t === TILE_SLIME) {
                            previewCtx.fillStyle = '#052e16';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.fillStyle = '#84cc16';
                            previewCtx.fillRect(x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6);
                        } else if (t === TILE_HIGH_GRASS) {
                            previewCtx.fillStyle = '#022c22';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#22c55e';
                            previewCtx.lineWidth = 1;
                            previewCtx.beginPath();
                            previewCtx.moveTo(x + size * 0.25, y + size); previewCtx.lineTo(x + size * 0.35, y + size * 0.2);
                            previewCtx.moveTo(x + size * 0.75, y + size); previewCtx.lineTo(x + size * 0.65, y + size * 0.2);
                            previewCtx.stroke();
                        } else if (t === TILE_CRACKED_WALL) {
                            previewCtx.fillStyle = '#0f172a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#0284c7';
                            previewCtx.lineWidth = 1;
                            previewCtx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
                            previewCtx.strokeStyle = '#00f0ff';
                            previewCtx.beginPath();
                            previewCtx.moveTo(x + 2, y + 2); previewCtx.lineTo(x + size - 2, y + size - 2);
                            previewCtx.stroke();
                        } else if (t === TILE_PORTAL_A || t === TILE_PORTAL_B) {
                            previewCtx.fillStyle = '#080d1a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = (t === TILE_PORTAL_A) ? '#00f0ff' : '#ff007f';
                            previewCtx.lineWidth = 1.2;
                            previewCtx.beginPath();
                            previewCtx.arc(x + size / 2, y + size / 2, size / 3, 0, Math.PI * 2);
                            previewCtx.stroke();
                        } else if (t >= TILE_ONE_WAY_UP && t <= TILE_ONE_WAY_RIGHT) {
                            previewCtx.fillStyle = '#080d1a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = '#00f0ff';
                            previewCtx.lineWidth = 1;
                            previewCtx.beginPath();
                            const cx = x + size / 2, cy = y + size / 2;
                            if (t === TILE_ONE_WAY_UP) { previewCtx.moveTo(cx - 3, cy + 2); previewCtx.lineTo(cx, cy - 3); previewCtx.lineTo(cx + 3, cy + 2); }
                            else if (t === TILE_ONE_WAY_DOWN) { previewCtx.moveTo(cx - 3, cy - 2); previewCtx.lineTo(cx, cy + 3); previewCtx.lineTo(cx + 3, cy - 2); }
                            else if (t === TILE_ONE_WAY_LEFT) { previewCtx.moveTo(cx + 2, cy - 3); previewCtx.lineTo(cx - 3, cy); previewCtx.lineTo(cx + 2, cy + 3); }
                            else { previewCtx.moveTo(cx - 2, cy - 3); previewCtx.lineTo(cx + 3, cy); previewCtx.lineTo(cx - 2, cy + 3); }
                            previewCtx.stroke();
                        } else {
                            previewCtx.fillStyle = '#0a0e1a';
                            previewCtx.fillRect(x, y, size, size);
                            previewCtx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
                            previewCtx.lineWidth = 0.5;
                            previewCtx.strokeRect(x, y, size, size);
                        }
                    }
                }

                // 2. Draw Push Blocks (All 9 Specialized Archetypes)
                targetBlocks.forEach(b => {
                    const inset = Math.max(1, size * 0.1);
                    const bx = b.x * size + inset;
                    const by = b.y * size + inset;
                    const bSize = size - inset * 2;
                    const bType = b.type || BLOCK_ALLOY;

                    if (bType === BLOCK_REFLECTOR) {
                        previewCtx.fillStyle = '#831843';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#f43f5e';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        // Draw angled prism mirror line
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1.5;
                        previewCtx.beginPath();
                        const rDir = b.dir || 'up_right';
                        if (rDir === 'up_right' || rDir === 'down_left') {
                            previewCtx.moveTo(bx, by + bSize); previewCtx.lineTo(bx + bSize, by);
                        } else {
                            previewCtx.moveTo(bx, by); previewCtx.lineTo(bx + bSize, by + bSize);
                        }
                        previewCtx.stroke();
                    } else if (bType === BLOCK_HEAVY) {
                        previewCtx.fillStyle = '#1e293b';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#64748b';
                        previewCtx.lineWidth = 2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                    } else if (bType === BLOCK_HOLO) {
                        previewCtx.fillStyle = '#083344';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#06b6d4';
                        previewCtx.lineWidth = 1;
                        previewCtx.setLineDash([2, 2]);
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.setLineDash([]);
                    } else if (bType === BLOCK_BOMB) {
                        previewCtx.fillStyle = '#450a0a';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#ef4444';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.fillStyle = '#f87171';
                        previewCtx.beginPath();
                        previewCtx.arc(bx + bSize * 0.5, by + bSize * 0.5, bSize * 0.25, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else if (bType === BLOCK_MAGNETIC) {
                        previewCtx.fillStyle = '#172554';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#3b82f6';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.fillStyle = '#60a5fa';
                        previewCtx.fillRect(bx + bSize * 0.3, by + bSize * 0.3, bSize * 0.4, bSize * 0.4);
                    } else if (bType === BLOCK_STICKY) {
                        previewCtx.fillStyle = '#451a03';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#f59e0b';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                    } else if (bType === BLOCK_FRAGILE) {
                        previewCtx.fillStyle = '#064e3b';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#10b981';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#34d399';
                        previewCtx.beginPath();
                        previewCtx.moveTo(bx + 2, by + 2); previewCtx.lineTo(bx + bSize - 2, by + bSize - 2);
                        previewCtx.stroke();
                    } else if (bType === BLOCK_DECOY) {
                        previewCtx.fillStyle = '#3b0764';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#c084fc';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.fillStyle = '#e879f9';
                        previewCtx.beginPath();
                        previewCtx.arc(bx + bSize * 0.5, by + bSize * 0.5, bSize * 0.25, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else if (bType === BLOCK_ICE) {
                        previewCtx.fillStyle = '#075985';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#7dd3fc';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = 'rgba(255,255,255,0.7)';
                        previewCtx.beginPath();
                        previewCtx.moveTo(bx + 2, by + bSize * 0.4); previewCtx.lineTo(bx + bSize - 2, by + bSize * 0.6);
                        previewCtx.stroke();
                    } else if (bType === BLOCK_CRACKED) {
                        previewCtx.fillStyle = '#334155';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#94a3b8';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#00f0ff';
                        previewCtx.beginPath();
                        previewCtx.moveTo(bx + 2, by + 2); previewCtx.lineTo(bx + bSize - 2, by + bSize - 2);
                        previewCtx.stroke();
                    } else if (bType === BLOCK_WARP) {
                        previewCtx.fillStyle = '#1e1b4b';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#c084fc';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                        previewCtx.fillStyle = '#a855f7';
                        previewCtx.beginPath();
                        previewCtx.arc(bx + bSize * 0.5, by + bSize * 0.5, bSize * 0.25, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else {
                        // Standard Alloy Block
                        previewCtx.fillStyle = '#0284c7';
                        previewCtx.fillRect(bx, by, bSize, bSize);
                        previewCtx.strokeStyle = '#38bdf8';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(bx, by, bSize, bSize);
                    }
                });

                // 3. Draw All 16 Enemy Archetypes with Unique Aesthetics
                targetEnemies.forEach(e => {
                    if (e.isVaporized) return;
                    const cx = (e.x + 0.5) * size;
                    const cy = (e.y + 0.5) * size;
                    const rad = size * 0.38;

                    if (e.isEgg) {
                        previewCtx.fillStyle = '#fef08a';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#eab308';
                        previewCtx.lineWidth = 1.5;
                        previewCtx.stroke();
                        return;
                    }

                    if (e.type === 'snake') {
                        previewCtx.fillStyle = '#10b981';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#047857';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad * 0.4, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else if (e.type === 'medusa') {
                        previewCtx.fillStyle = '#f43f5e';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.beginPath();
                        previewCtx.moveTo(cx - rad * 0.7, cy); previewCtx.lineTo(cx + rad * 0.7, cy);
                        previewCtx.moveTo(cx, cy - rad * 0.7); previewCtx.lineTo(cx, cy + rad * 0.7);
                        previewCtx.stroke();
                    } else if (e.type === 'medusa_diag') {
                        previewCtx.fillStyle = '#a855f7';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.beginPath();
                        previewCtx.moveTo(cx - rad * 0.5, cy - rad * 0.5); previewCtx.lineTo(cx + rad * 0.5, cy + rad * 0.5);
                        previewCtx.moveTo(cx + rad * 0.5, cy - rad * 0.5); previewCtx.lineTo(cx - rad * 0.5, cy + rad * 0.5);
                        previewCtx.stroke();
                    } else if (e.type === 'medusa_omni') {
                        previewCtx.fillStyle = '#f59e0b';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1;
                        previewCtx.beginPath();
                        previewCtx.moveTo(cx - rad * 0.7, cy); previewCtx.lineTo(cx + rad * 0.7, cy);
                        previewCtx.moveTo(cx, cy - rad * 0.7); previewCtx.lineTo(cx, cy + rad * 0.7);
                        previewCtx.moveTo(cx - rad * 0.5, cy - rad * 0.5); previewCtx.lineTo(cx + rad * 0.5, cy + rad * 0.5);
                        previewCtx.moveTo(cx + rad * 0.5, cy - rad * 0.5); previewCtx.lineTo(cx - rad * 0.5, cy + rad * 0.5);
                        previewCtx.stroke();
                    } else if (e.type === 'turret') {
                        previewCtx.fillStyle = '#ec4899';
                        previewCtx.fillRect(cx - rad * 0.7, cy - rad * 0.7, rad * 1.4, rad * 1.4);
                        previewCtx.fillStyle = '#ffffff';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad * 0.35, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else if (e.type === 'gol') {
                        previewCtx.fillStyle = '#ef4444';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#fbbf24';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad * 0.3, 0, Math.PI * 2);
                        previewCtx.fill();
                    } else if (e.type === 'don_medusa') {
                        previewCtx.fillStyle = '#06b6d4';
                        previewCtx.fillRect(cx - rad * 0.8, cy - rad * 0.6, rad * 1.6, rad * 1.2);
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1;
                        previewCtx.beginPath();
                        if (e.axis === 'vertical') {
                            previewCtx.moveTo(cx, cy - rad * 0.5); previewCtx.lineTo(cx, cy + rad * 0.5);
                        } else {
                            previewCtx.moveTo(cx - rad * 0.5, cy); previewCtx.lineTo(cx + rad * 0.5, cy);
                        }
                        previewCtx.stroke();
                    } else if (e.type === 'leeper') {
                        previewCtx.fillStyle = '#eab308';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#000000';
                        previewCtx.fillRect(cx - 1, cy - rad * 0.5, 2, rad);
                    } else if (e.type === 'skull') {
                        previewCtx.fillStyle = '#f97316';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#ffffff';
                        previewCtx.fillRect(cx - rad * 0.4, cy - rad * 0.2, rad * 0.25, rad * 0.25);
                        previewCtx.fillRect(cx + rad * 0.15, cy - rad * 0.2, rad * 0.25, rad * 0.25);
                    } else if (e.type === 'alma') {
                        previewCtx.fillStyle = '#3b82f6';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#ffffff';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(cx - rad * 0.4, cy - rad * 0.4, rad * 0.8, rad * 0.8);
                    } else if (e.type === 'rocky') {
                        previewCtx.fillStyle = '#64748b';
                        previewCtx.fillRect(cx - rad * 0.75, cy - rad * 0.75, rad * 1.5, rad * 1.5);
                        previewCtx.strokeStyle = '#94a3b8';
                        previewCtx.lineWidth = 1;
                        previewCtx.strokeRect(cx - rad * 0.75, cy - rad * 0.75, rad * 1.5, rad * 1.5);
                    } else if (e.type === 'moby') {
                        previewCtx.fillStyle = '#0284c7';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#38bdf8';
                        previewCtx.fillRect(cx, cy - 2, rad * 0.8, 4);
                    } else if (e.type === 'hopper') {
                        previewCtx.fillStyle = '#4d7c0f';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#a3e635';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.stroke();
                    } else if (e.type === 'striker') {
                        previewCtx.fillStyle = '#db2777';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.fillStyle = '#f472b6';
                        previewCtx.fillRect(cx - rad * 0.4, cy - rad * 0.4, rad * 0.8, rad * 0.8);
                    } else if (e.type === 'wisp') {
                        previewCtx.fillStyle = '#818cf8';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad * 0.8, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#c7d2fe';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.stroke();
                    } else if (e.type === 'orbiter') {
                        previewCtx.fillStyle = '#38bdf8';
                        previewCtx.beginPath();
                        previewCtx.arc(cx, cy, rad * 0.6, 0, Math.PI * 2);
                        previewCtx.fill();
                        previewCtx.strokeStyle = '#bae6fd';
                        previewCtx.lineWidth = 1.2;
                        previewCtx.strokeRect(cx - rad * 0.7, cy - rad * 0.7, rad * 1.4, rad * 1.4);
                    }
                });

                // 4. Draw Lolo Spawn (or Simulated Lolo)
                const loloPos = options.simLolo || lvl.lolo;
                previewCtx.fillStyle = options.simLolo ? '#ff007f' : '#00f0ff';
                previewCtx.beginPath();
                previewCtx.arc((loloPos.x + 0.5) * size, (loloPos.y + 0.5) * size, size / 2.3, 0, Math.PI * 2);
                previewCtx.fill();
                if (options.simLolo) {
                    previewCtx.strokeStyle = '#ffffff';
                    previewCtx.lineWidth = 1.5;
                    previewCtx.stroke();
                }
            }

            const SEED_HISTORY_KEY = 'cyber_lolo_seed_history';

            function getSeedHistory() {
                try {
                    const raw = localStorage.getItem(SEED_HISTORY_KEY);
                    return raw ? JSON.parse(raw) : [];
                } catch (e) {
                    return [];
                }
            }

            function addSeedToHistory(seed, diff, moves) {
                const history = getSeedHistory().filter(item => item.seed !== seed);
                history.unshift({ seed, diff, moves, timestamp: Date.now() });
                if (history.length > 8) history.pop();
                try {
                    localStorage.setItem(SEED_HISTORY_KEY, JSON.stringify(history));
                } catch (e) { }
                renderSeedHistoryUI();
            }

            function renderSeedHistoryUI() {
                const listEl = document.getElementById('random-seed-history-list');
                if (!listEl) return;
                const history = getSeedHistory();
                if (history.length === 0) {
                    listEl.innerHTML = '<span class="text-slate-600 italic text-[9px]">No previous seeds</span>';
                    return;
                }
                listEl.innerHTML = history.map(item => `
                    <button type="button" class="btn-history-seed shrink-0 px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-cyan-950 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300 font-mono text-[9px] flex items-center gap-1 transition-all" data-seed="${item.seed}" data-diff="${item.diff}">
                        <span class="text-pink-400 font-bold">${item.diff ? item.diff.charAt(0).toUpperCase() : 'R'}:</span>
                        <span>${item.seed}</span>
                        <span class="text-slate-500">(${item.moves}m)</span>
                    </button>
                `).join('');

                listEl.querySelectorAll('.btn-history-seed').forEach(btn => {
                    btn.onclick = () => {
                        inputSeed.value = btn.dataset.seed;
                        inputSeed.dataset.userEdited = 'true';
                        if (btn.dataset.diff) {
                            selectedDifficulty = btn.dataset.diff;
                            diffButtons.forEach(b => {
                                b.classList.remove('ring-2', 'ring-emerald-400', 'ring-amber-400', 'ring-pink-400', 'border-emerald-500/60', 'border-amber-500/60', 'border-pink-500/60', 'bg-emerald-950/40', 'bg-amber-950/40', 'bg-pink-950/40');
                                b.classList.add('bg-slate-900/70', 'border-slate-700');
                                if (b.dataset.diff === selectedDifficulty) {
                                    b.classList.remove('bg-slate-900/70', 'border-slate-700');
                                    b.classList.add(selectedDifficulty === 'easy' ? 'bg-emerald-950/40' : selectedDifficulty === 'medium' ? 'bg-amber-950/40' : 'bg-pink-950/40', 'ring-2');
                                }
                            });
                        }
                        generateAndDisplayLevel();
                    };
                });
            }

            function simulateSolution() {
                if (!currentGeneratedLevel) return;
                const solver = currentGeneratedLevel.solverResult;
                if (!solver || !solver.solvable || !solver.path || solver.path.length === 0) return;

                if (simulationInterval) {
                    clearInterval(simulationInterval);
                    simulationInterval = null;
                    const btnSim = document.getElementById('btn-simulate-solution');
                    if (btnSim) btnSim.innerHTML = '<i class="fa-solid fa-play text-amber-300"></i> Simulate Path';
                    renderMiniPreview(currentGeneratedLevel);
                    return;
                }

                const size = (currentGeneratedLevel.grid && currentGeneratedLevel.grid.length) || GRID_SIZE;
                const simGrid = currentGeneratedLevel.grid.map(row => [...row]);
                const simBlocks = (currentGeneratedLevel.blocks || []).map(b => ({ ...b }));
                const simEnemies = (currentGeneratedLevel.enemies || []).map(e => ({ ...e }));
                const simLolo = { x: currentGeneratedLevel.lolo.x, y: currentGeneratedLevel.lolo.y, dir: 'down', ammo: 0 };
                let stepIdx = 0;

                const dirDeltas = {
                    'U': { dx: 0, dy: -1 },
                    'D': { dx: 0, dy: 1 },
                    'L': { dx: -1, dy: 0 },
                    'R': { dx: 1, dy: 0 }
                };

                // Find portals
                let portalA = null, portalB = null;
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (simGrid[r][c] === TILE_PORTAL_A) portalA = { x: c, y: r };
                        if (simGrid[r][c] === TILE_PORTAL_B) portalB = { x: c, y: r };
                    }
                }

                const btnSim = document.getElementById('btn-simulate-solution');
                if (btnSim) btnSim.innerHTML = '<i class="fa-solid fa-stop text-pink-400 animate-pulse"></i> Stop Sim';

                const tapeEl = document.getElementById('random-path-tape');

                simulationInterval = setInterval(() => {
                    if (stepIdx >= solver.path.length) {
                        clearInterval(simulationInterval);
                        simulationInterval = null;
                        if (btnSim) btnSim.innerHTML = '<i class="fa-solid fa-rotate-right text-amber-300"></i> Replay Path';
                        setTimeout(() => {
                            if (!simulationInterval) {
                                renderMiniPreview(currentGeneratedLevel);
                                if (tapeEl) {
                                    tapeEl.querySelectorAll('.random-tape-badge').forEach(b => {
                                        b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2');
                                        b.classList.add('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                                    });
                                }
                            }
                        }, 800);
                        return;
                    }

                    const step = solver.path[stepIdx];
                    let isShoot = false;
                    let moveDir = step;
                    if (step.startsWith('S_') || step.startsWith('E_')) {
                        isShoot = true;
                        moveDir = step.slice(2);
                    }

                    const delta = dirDeltas[moveDir] || { dx: 0, dy: 0 };

                    if (isShoot) {
                        // Raycast shot in moveDir
                        let sx = simLolo.x + delta.dx;
                        let sy = simLolo.y + delta.dy;
                        while (sx >= 0 && sx < size && sy >= 0 && sy < size) {
                            const tile = simGrid[sy][sx];
                            const block = simBlocks.find(b => b.x === sx && b.y === sy);
                            if (block || tile === TILE_WALL || tile === TILE_TREE || tile === TILE_CRACKED_WALL) break;
                            const hitEnemy = simEnemies.find(e => e.x === sx && e.y === sy && !e.isVaporized);
                            if (hitEnemy) {
                                if (hitEnemy.isEgg) {
                                    hitEnemy.isVaporized = true;
                                    hitEnemy.isEgg = false;
                                } else {
                                    hitEnemy.isEgg = true;
                                }
                                break;
                            }
                            sx += delta.dx;
                            sy += delta.dy;
                        }
                    } else {
                        // Regular Move Action
                        let targetX = simLolo.x + delta.dx;
                        let targetY = simLolo.y + delta.dy;

                        // Check Push Block
                        const blockIdx = simBlocks.findIndex(b => b.x === targetX && b.y === targetY);
                        // Check Push Egg Enemy
                        const pushEgg = simEnemies.find(e => e.x === targetX && e.y === targetY && e.isEgg && !e.isVaporized);

                        if (blockIdx !== -1 || pushEgg) {
                            const pushedObj = blockIdx !== -1 ? simBlocks[blockIdx] : pushEgg;
                            let pushX = targetX + delta.dx;
                            let pushY = targetY + delta.dy;

                            // Portal warp for pushed object
                            if (portalA && portalB) {
                                if (pushX === portalA.x && pushY === portalA.y) {
                                    pushX = portalB.x; pushY = portalB.y;
                                } else if (pushX === portalB.x && pushY === portalB.y) {
                                    pushX = portalA.x; pushY = portalA.y;
                                }
                            }

                            // Ice slide for pushed object
                            if (pushX >= 0 && pushX < size && pushY >= 0 && pushY < size && simGrid[pushY][pushX] === TILE_ICE) {
                                while (true) {
                                    const nx = pushX + delta.dx;
                                    const ny = pushY + delta.dy;
                                    if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) break;
                                    const nt = simGrid[ny][nx];
                                    const nb = simBlocks.some(b => b !== pushedObj && b.x === nx && b.y === ny);
                                    const ne = simEnemies.some(e => e !== pushedObj && e.x === nx && e.y === ny && !e.isVaporized);
                                    if (nt === TILE_WALL || nt === TILE_TREE || nt === TILE_WATER || nt === TILE_CRACKED_WALL || nb || ne) break;
                                    pushX = nx; pushY = ny;
                                    if (nt !== TILE_ICE) break;
                                }
                            }

                            // Water interaction for egg (creates raft / bridge)
                            if (pushEgg && pushX >= 0 && pushX < size && pushY >= 0 && pushY < size && simGrid[pushY][pushX] === TILE_WATER) {
                                simGrid[pushY][pushX] = TILE_BRIDGE;
                                pushEgg.isVaporized = true;
                            } else {
                                pushedObj.x = pushX;
                                pushedObj.y = pushY;
                            }
                        }

                        // Portal warp for Lolo
                        if (portalA && portalB) {
                            if (targetX === portalA.x && targetY === portalA.y) {
                                targetX = portalB.x; targetY = portalB.y;
                            } else if (targetX === portalB.x && targetY === portalB.y) {
                                targetX = portalA.x; targetY = portalA.y;
                            }
                        }

                        // Ice slide for Lolo
                        if (targetX >= 0 && targetX < size && targetY >= 0 && targetY < size && simGrid[targetY][targetX] === TILE_ICE) {
                            while (true) {
                                const nx = targetX + delta.dx;
                                const ny = targetY + delta.dy;
                                if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) break;
                                const nt = simGrid[ny][nx];
                                const nb = simBlocks.some(b => b.x === nx && b.y === ny);
                                const ne = simEnemies.some(e => e.x === nx && e.y === ny && !e.isVaporized && !e.isEgg);
                                if (nt === TILE_WALL || nt === TILE_TREE || nt === TILE_WATER || nt === TILE_CRACKED_WALL || nt === TILE_CHEST_CLOSED || nt === TILE_DOOR_CLOSED || nb || ne) break;
                                targetX = nx; targetY = ny;
                                if (nt !== TILE_ICE) break;
                            }
                        }

                        simLolo.x = targetX;
                        simLolo.y = targetY;

                        // Core collection & door / chest opening
                        if (targetY >= 0 && targetY < size && targetX >= 0 && targetX < size) {
                            const cell = simGrid[targetY][targetX];
                            if (cell === TILE_HEART || cell === TILE_HEART_AMMO) {
                                simGrid[targetY][targetX] = TILE_FLOOR;
                                let heartsLeft = 0;
                                for (let r = 0; r < size; r++) {
                                    for (let c = 0; c < size; c++) {
                                        if (simGrid[r][c] === TILE_HEART || simGrid[r][c] === TILE_HEART_AMMO) heartsLeft++;
                                    }
                                }
                                if (heartsLeft === 0) {
                                    for (let r = 0; r < size; r++) {
                                        for (let c = 0; c < size; c++) {
                                            if (simGrid[r][c] === TILE_CHEST_CLOSED) simGrid[r][c] = TILE_CHEST_OPENED;
                                        }
                                    }
                                }
                            } else if (cell === TILE_CHEST_OPENED) {
                                simGrid[targetY][targetX] = TILE_FLOOR;
                                for (let r = 0; r < size; r++) {
                                    for (let c = 0; c < size; c++) {
                                        if (simGrid[r][c] === TILE_DOOR_CLOSED) simGrid[r][c] = TILE_DOOR_OPEN;
                                    }
                                }
                            }
                        }
                    }

                    // Highlight badge tape
                    if (tapeEl) {
                        const badges = tapeEl.querySelectorAll('.random-tape-badge');
                        badges.forEach((b, i) => {
                            if (i === stepIdx) {
                                b.classList.add('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50');
                                b.classList.remove('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300', 'bg-slate-900', 'border-slate-700', 'text-slate-500');
                                b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                            } else if (i < stepIdx) {
                                b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50', 'bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                                b.classList.add('bg-slate-900', 'border-slate-700', 'text-slate-500');
                            } else {
                                b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50', 'bg-slate-900', 'border-slate-700', 'text-slate-500');
                                b.classList.add('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                            }
                        });
                    }

                    renderMiniPreview(currentGeneratedLevel, { simLolo, simGrid, simBlocks, simEnemies });
                    stepIdx++;
                }, (solver.path.length > 80 ? 55 : (solver.path.length > 40 ? 85 : 130)));
            }

            function updateRandomTelemetry(level) {
                if (!level) return;

                if (simulationInterval) {
                    clearInterval(simulationInterval);
                    simulationInterval = null;
                    const btnSim = document.getElementById('btn-simulate-solution');
                    if (btnSim) btnSim.innerHTML = '<i class="fa-solid fa-play text-amber-300"></i> Simulate Path';
                }

                const solver = level.solverResult || { solvable: false, moves: 0, path: [] };
                const elMoves = document.getElementById('telemetry-moves');
                if (elMoves) elMoves.innerText = solver.solvable ? `${solver.moves} Moves` : 'N/A';

                // Update Active Archetype Banner
                const elArchName = document.getElementById('telemetry-archetype-name');
                const elArchGenre = document.getElementById('telemetry-archetype-genre');
                const elArchDesc = document.getElementById('telemetry-archetype-desc');
                const elArchIcon = document.getElementById('telemetry-archetype-icon');
                if (elArchName) elArchName.innerText = level.archetypeName || 'DYNAMIC MATRIX';
                if (elArchGenre) elArchGenre.innerText = level.archetypeGenreName || 'Dynamic Mix';
                if (elArchDesc) elArchDesc.innerText = level.archetypeDesc || 'Procedural multi-threat cyber chamber';
                if (elArchIcon && level.archetypeIcon) {
                    elArchIcon.className = `fa-solid ${level.archetypeIcon}`;
                }

                const boardSize = (level.grid && level.grid.length) || GRID_SIZE;
                let heartCount = 0, ammoCount = 0;
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        if (level.grid[r][c] === TILE_HEART) heartCount++;
                        if (level.grid[r][c] === TILE_HEART_AMMO) { heartCount++; ammoCount += 2; }
                    }
                }
                const elHearts = document.getElementById('telemetry-hearts') || document.getElementById('telemetry-cores');
                if (elHearts) elHearts.innerText = `${heartCount} Cores (${ammoCount} Ammo)`;

                const enemies = level.enemies || [];
                const nameMap = {
                    snake: 'Serpent', medusa: 'Medusa(+)', medusa_diag: 'Diag(✕)', medusa_omni: 'Omni(★)',
                    turret: 'Turret', gol: 'Dragon', don_medusa: 'Patrol', leeper: 'Leeper',
                    skull: 'Skull', alma: 'Alma', rocky: 'Rocky', moby: 'Moby', hopper: 'Hopper',
                    striker: 'Striker', wisp: 'Wisp', orbiter: 'Orbiter'
                };
                const enemySummary = enemies.map(e => nameMap[e.type] || e.type).join(', ') || 'None';
                const elHazards = document.getElementById('telemetry-hazards') || document.getElementById('telemetry-threats');
                if (elHazards) elHazards.innerText = `${enemies.length} (${enemySummary})`;

                const blocks = level.blocks || [];
                const elBlocks = document.getElementById('telemetry-blocks');
                if (elBlocks) elBlocks.innerText = `${blocks.length} Push Blocks`;

                // Update Step-by-Step Path Tape
                const tapeEl = document.getElementById('random-path-tape');
                if (tapeEl) {
                    if (solver.solvable && solver.path && solver.path.length > 0) {
                        const dirSymbols = { 'U': '↑', 'D': '↓', 'L': '←', 'R': '→', 'S_U': '⚡↑', 'S_D': '⚡↓', 'S_L': '⚡←', 'S_R': '⚡→', 'E_U': '🥚↑', 'E_D': '🥚↓', 'E_L': '🥚←', 'E_R': '🥚→' };
                        tapeEl.innerHTML = solver.path.map((step, idx) => `
                            <span class="random-tape-badge inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/50 text-cyan-300 font-bold shrink-0 cursor-pointer">
                                <span class="text-[8px] text-slate-500 mr-1">${idx + 1}.</span>${dirSymbols[step] || step}
                            </span>
                        `).join('');
                    } else {
                        tapeEl.innerHTML = '<span class="text-slate-500 italic">No solution path available</span>';
                    }
                }

                // Add to Seed History Log in LocalStorage
                const seedVal = inputSeed?.value?.trim() || level.seed;
                if (seedVal) {
                    addSeedToHistory(seedVal, selectedDifficulty, solver.moves);
                }

                // Keep Sticky Persistent Footer Telemetry in Sync
                const elFooterSeed = document.getElementById('footer-seed-text');
                if (elFooterSeed) elFooterSeed.innerText = seedVal || '--';
                const elFooterMoves = document.getElementById('footer-moves-text');
                if (elFooterMoves) elFooterMoves.innerText = solver.solvable ? `${solver.moves} Moves` : 'Unsolved';
                const elFooterGrid = document.getElementById('footer-grid-text');
                if (elFooterGrid) elFooterGrid.innerText = `${boardSize}×${boardSize}`;
            }

            let randomUpdateDebounceTimer = null;
            let isSynthesizingRandom = false;
            let randomReqSeq = 0;

            function scheduleRandomUpdate(forceNew = false) {
                if (randomUpdateDebounceTimer) {
                    clearTimeout(randomUpdateDebounceTimer);
                }
                randomUpdateDebounceTimer = setTimeout(() => {
                    generateAndDisplayLevel(forceNew);
                }, 40);
            }

            function generateAndDisplayLevel(forceNew = false) {
                const mySeq = ++randomReqSeq;
                isSynthesizingRandom = true;

                // Animate buttons & icons
                const btnRoll = document.getElementById('btn-roll-seed');
                const btnFooterRoll = document.getElementById('btn-footer-roll');
                const btnGen = document.getElementById('btn-gen-preview');
                const diceIcon = btnRoll ? btnRoll.querySelector('i.fa-dice') : null;
                const footerDiceIcon = btnFooterRoll ? btnFooterRoll.querySelector('i.fa-dice') : null;
                if (forceNew) {
                    if (diceIcon) diceIcon.classList.add('animate-spin');
                    if (footerDiceIcon) footerDiceIcon.classList.add('animate-spin');
                } else {
                    if (btnGen) btnGen.classList.add('scale-95', 'ring-2', 'ring-pink-500');
                }

                // Instant UI feedback to eliminate any perceived lag
                const elMoves = document.getElementById('telemetry-moves');
                if (elMoves) elMoves.innerHTML = '<span class="text-pink-400 font-bold animate-pulse">⚡ SYNTHESIZING...</span>';
                const elFooterMoves = document.getElementById('footer-moves-text');
                if (elFooterMoves) elFooterMoves.innerHTML = '<span class="text-pink-400 font-bold animate-pulse">SYNTHESIZING...</span>';
                const elHazards = document.getElementById('telemetry-hazards') || document.getElementById('telemetry-threats');
                if (elHazards) elHazards.innerText = 'Calculating routes...';

                (async () => {
                    try {
                        let targetSeed = '';
                        if (forceNew) {
                            targetSeed = generateUniqueSeed();
                        } else {
                            const entered = inputSeed ? inputSeed.value.trim() : '';
                            targetSeed = entered.length > 0 ? entered : generateUniqueSeed();
                        }
                        const options = getRandomArchitectOptions();
                        const level = await LoloSolverWorkerClient.generateRandom(
                            selectedDifficulty, targetSeed, selectedGridSize, options, 'random_preview'
                        );
                        if (mySeq !== randomReqSeq) return;
                        applyGeneratedLevel({ seed: targetSeed, level });
                    } catch (err) {
                        console.error('Error generating random chamber:', err);
                    } finally {
                        if (mySeq === randomReqSeq) {
                            isSynthesizingRandom = false;
                            if (diceIcon) diceIcon.classList.remove('animate-spin');
                            if (footerDiceIcon) footerDiceIcon.classList.remove('animate-spin');
                            if (btnGen) btnGen.classList.remove('scale-95', 'ring-2', 'ring-pink-500');
                        }
                    }
                })();
            }

            // Open Random Lab Modal
            document.getElementById('btn-random-modal').onclick = (e) => {
                generateAndDisplayLevel(true);
                renderSeedHistoryUI();
                showModal(modalRandom);
                blurButtonEvent(e);
            };

            document.getElementById('btn-close-random').onclick = () => {
                if (simulationInterval) {
                    clearInterval(simulationInterval);
                    simulationInterval = null;
                }
                hideModal(modalRandom);
            };

            if (gridSizeSelect) {
                gridSizeSelect.onchange = () => {
                    selectedGridSize = Number(gridSizeSelect.value) || 11;
                    scheduleRandomUpdate();
                };
            }

            if (blockDensitySelect) {
                blockDensitySelect.onchange = () => {
                    scheduleRandomUpdate();
                };
            }

            if (biomeSelect) {
                biomeSelect.onchange = () => {
                    scheduleRandomUpdate();
                };
            }

            // Interactive Tile & Terrain Checkbox Handlers
            ['chk-random-grass', 'chk-random-sand', 'chk-random-water', 'chk-random-trees', 'chk-random-portals', 'chk-random-ice', 'chk-random-arrows', 'chk-random-cracked'].forEach(chkId => {
                const chk = document.getElementById(chkId);
                if (chk) {
                    chk.onchange = () => scheduleRandomUpdate();
                }
            });

            // Simulate Solution Button
            const btnSimulateSolution = document.getElementById('btn-simulate-solution');
            if (btnSimulateSolution) {
                btnSimulateSolution.onclick = () => simulateSolution();
            }

            // Archetype Fast Preset Buttons
            document.querySelectorAll('.btn-rnd-preset').forEach(btn => {
                btn.onclick = () => {
                    // Visual active feedback on clicked preset
                    document.querySelectorAll('.btn-rnd-preset').forEach(b => {
                        b.classList.remove('bg-purple-900', 'border-purple-400', 'text-white', 'ring-2', 'ring-purple-400', 'shadow-purple-500/40');
                        b.classList.add('bg-slate-900/90', 'border-slate-800', 'text-slate-300');
                    });
                    btn.classList.remove('bg-slate-900/90', 'border-slate-800', 'text-slate-300');
                    btn.classList.add('bg-purple-900', 'border-purple-400', 'text-white', 'ring-2', 'ring-purple-400', 'shadow-purple-500/40');

                    const preset = btn.dataset.preset;
                    if (preset === 'speedrun') {
                        selectedDifficulty = DIFFICULTY_EASY;
                        selectedGridSize = 9;
                        if (gridSizeSelect) gridSizeSelect.value = '9';
                        if (blockDensitySelect) blockDensitySelect.value = 'light';
                        setPresetEnemies(['snake', 'turret', 'leeper']);
                        setPresetBlocks([BLOCK_ALLOY]);
                    } else if (preset === 'sokoban') {
                        selectedDifficulty = DIFFICULTY_MEDIUM;
                        selectedGridSize = 11;
                        if (gridSizeSelect) gridSizeSelect.value = '11';
                        if (blockDensitySelect) blockDensitySelect.value = 'heavy';
                        if (biomeSelect) biomeSelect.value = 'canals';
                        setPresetEnemies(['snake', 'leeper', 'rocky']);
                        setPresetBlocks([BLOCK_ALLOY, BLOCK_HEAVY, BLOCK_MAGNETIC, BLOCK_STICKY]);
                    } else if (preset === 'laser') {
                        selectedDifficulty = DIFFICULTY_HARD;
                        selectedGridSize = 13;
                        if (gridSizeSelect) gridSizeSelect.value = '13';
                        const chkA = document.getElementById('chk-random-arrows'); if (chkA) chkA.checked = true;
                        setPresetEnemies(['medusa', 'medusa_diag', 'medusa_omni', 'turret']);
                        setPresetBlocks([BLOCK_REFLECTOR, BLOCK_ALLOY, BLOCK_HOLO]);
                    } else if (preset === 'cryo') {
                        selectedDifficulty = DIFFICULTY_MEDIUM;
                        selectedGridSize = 13;
                        if (gridSizeSelect) gridSizeSelect.value = '13';
                        const chkI = document.getElementById('chk-random-ice'); if (chkI) chkI.checked = true;
                        const chkA = document.getElementById('chk-random-arrows'); if (chkA) chkA.checked = true;
                        setPresetEnemies(['moby', 'hopper', 'turret']);
                        setPresetBlocks([BLOCK_MAGNETIC, BLOCK_ALLOY, BLOCK_FRAGILE]);
                    } else if (preset === 'quantum') {
                        selectedDifficulty = DIFFICULTY_MEDIUM;
                        selectedGridSize = 13;
                        if (gridSizeSelect) gridSizeSelect.value = '13';
                        const chkP = document.getElementById('chk-random-portals'); if (chkP) chkP.checked = true;
                        if (biomeSelect) biomeSelect.value = 'canals';
                        setPresetEnemies(['wisp', 'orbiter', 'turret', 'medusa']);
                        setPresetBlocks([BLOCK_ALLOY, BLOCK_REFLECTOR, BLOCK_HOLO]);
                    } else if (preset === 'demolition') {
                        selectedDifficulty = DIFFICULTY_MEDIUM;
                        selectedGridSize = 11;
                        if (gridSizeSelect) gridSizeSelect.value = '11';
                        setPresetEnemies(['striker', 'skull', 'snake']);
                        setPresetBlocks([BLOCK_BOMB, BLOCK_FRAGILE, BLOCK_HEAVY, BLOCK_ALLOY]);
                    } else if (preset === 'emp_swarm') {
                        selectedDifficulty = DIFFICULTY_HARD;
                        selectedGridSize = 11;
                        if (gridSizeSelect) gridSizeSelect.value = '11';
                        setPresetEnemies(['leeper', 'alma', 'rocky', 'hopper']);
                        setPresetBlocks([BLOCK_STICKY, BLOCK_DECOY, BLOCK_ALLOY]);
                    } else if (preset === 'mega') {
                        selectedDifficulty = DIFFICULTY_HARD;
                        selectedGridSize = 17;
                        if (gridSizeSelect) gridSizeSelect.value = '17';
                        if (btnSelectAllEnemies) btnSelectAllEnemies.click();
                        if (btnSelectAllBlocks) btnSelectAllBlocks.click();
                        if (btnSelectAllPrefabs) btnSelectAllPrefabs.click();
                    }

                    // Sync difficulty cards
                    diffButtons.forEach(b => {
                        b.classList.remove('ring-2', 'ring-emerald-400', 'ring-amber-400', 'ring-pink-400', 'border-emerald-500/60', 'border-amber-500/60', 'border-pink-500/60', 'bg-emerald-950/40', 'bg-amber-950/40', 'bg-pink-950/40');
                        b.classList.add('bg-slate-900/70', 'border-slate-700');
                        if (b.dataset.diff === selectedDifficulty) {
                            b.classList.remove('bg-slate-900/70', 'border-slate-700');
                            b.classList.add(selectedDifficulty === 'easy' ? 'bg-emerald-950/40' : selectedDifficulty === 'medium' ? 'bg-amber-950/40' : 'bg-pink-950/40', 'ring-2');
                        }
                    });

                    scheduleRandomUpdate(true);
                };
            });

            // Sub-system tab switcher (Hostiles, Blocks, Prefabs, Terrain)
            const rndTabs = document.querySelectorAll('.btn-rnd-tab');
            rndTabs.forEach(tab => {
                tab.onclick = () => {
                    rndTabs.forEach(t => {
                        t.classList.remove('active', 'bg-pink-950/70', 'border-pink-500/60', 'text-pink-300');
                        t.classList.add('bg-slate-900', 'border-slate-700', 'text-slate-300');
                    });
                    tab.classList.add('active', 'bg-pink-950/70', 'border-pink-500/60', 'text-pink-300');
                    tab.classList.remove('bg-slate-900', 'border-slate-700', 'text-slate-300');
                    const targetTab = tab.dataset.tab;
                    document.querySelectorAll('.rnd-tab-pane').forEach(pane => pane.classList.add('hidden'));
                    const activePane = document.getElementById(`tab-pane-${targetTab}`);
                    if (activePane) activePane.classList.remove('hidden');
                };
            });

            // Sticky Persistent Footer Roll Button
            const btnFooterRoll = document.getElementById('btn-footer-roll');
            if (btnFooterRoll) {
                btnFooterRoll.onclick = () => {
                    if (btnRollSeed) btnRollSeed.click();
                };
            }

            function setPresetEnemies(activeList) {
                const activeSet = new Set(activeList);
                enemyChips.forEach(chip => {
                    const eType = chip.dataset.enemy;
                    if (activeSet.has(eType)) {
                        chip.classList.add('active');
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    } else {
                        chip.classList.remove('active');
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    }
                });
            }

            function setPresetBlocks(activeList) {
                const activeSet = new Set(activeList);
                const bChips = document.querySelectorAll('.btn-rnd-block-chip');
                bChips.forEach(chip => {
                    const bType = chip.dataset.block;
                    if (activeSet.has(bType)) {
                        chip.classList.add('active');
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    } else {
                        chip.classList.remove('active');
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    }
                });
            }

            // Developer Sharing & Clipboard Tools
            function flashShareToast(msg = 'Copied!') {
                const toast = document.getElementById('share-toast-msg');
                if (toast) {
                    toast.innerText = msg;
                    toast.classList.remove('hidden');
                    setTimeout(() => toast.classList.add('hidden'), 2200);
                }
            }

            const btnShareUrl = document.getElementById('btn-share-seed-url');
            if (btnShareUrl) {
                btnShareUrl.onclick = () => {
                    const seed = inputSeed.value.trim();
                    const url = new URL(window.location.href);
                    url.searchParams.set('seed', seed);
                    url.searchParams.set('diff', selectedDifficulty);
                    url.searchParams.set('grid', selectedGridSize);
                    navigator.clipboard.writeText(url.toString()).then(() => {
                        flashShareToast('URL Copied!');
                    }).catch(() => {
                        prompt('Copy Seed URL:', url.toString());
                    });
                };
            }

            const btnExportJson = document.getElementById('btn-export-seed-json');
            if (btnExportJson) {
                btnExportJson.onclick = () => {
                    if (currentGeneratedLevel) {
                        const jsonStr = JSON.stringify(currentGeneratedLevel, null, 2);
                        navigator.clipboard.writeText(jsonStr).then(() => {
                            flashShareToast('JSON Copied!');
                        }).catch(() => {
                            prompt('Copy Level JSON:', jsonStr);
                        });
                    }
                };
            }

            const btnSendToArch = document.getElementById('btn-send-to-architect');
            if (btnSendToArch) {
                btnSendToArch.onclick = () => {
                    if (currentGeneratedLevel) {
                        const levelData = currentGeneratedLevel;
                        const boardSize = levelData.gridSize || levelData.grid.length || 11;
                        setGridSize(boardSize);
                        const selectSize = document.getElementById('select-editor-grid-size');
                        if (selectSize) selectSize.value = String(boardSize);
                        game.grid = levelData.grid.map(row => [...row]);
                        game.lolo = { ...levelData.lolo, renderX: levelData.lolo.x, renderY: levelData.lolo.y, dir: 'down', ammo: 0 };
                        game.blocks = (levelData.blocks || []).map(b => ({ ...b, renderX: b.x, renderY: b.y }));
                        game.enemies = (levelData.enemies || []).map(e => ({ ...e, renderX: e.x, renderY: e.y, isEgg: false, eggTimer: 0, isVaporized: false, respawnTimer: 0, originX: e.x, originY: e.y }));
                        if (window.__gmGamePaused && window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === 'function') {
                            window.CodecaineGameMaster.startGame();
                        }
                        if (game.ghost && game.ghost.active) game.ghost.stop();
                        game.isEditorMode = true;
                        if (panelEditor) panelEditor.classList.remove('hidden');
                        const edBtn = document.getElementById('btn-editor-toggle');
                        if (edBtn) edBtn.classList.add('ring-2', 'ring-cyan-400', 'bg-cyan-950/90');
                        hideModal(modalRandom);
                        updatePaletteUI();
                        syncDirectionToggles();
                        updateEditorTelemetry();
                        flashShareToast('Sent to Architect!');
                    }
                };
            }

            // Enemy Chips Toggle Handlers
            enemyChips.forEach(chip => {
                chip.onclick = () => {
                    chip.classList.toggle('active');
                    if (chip.classList.contains('active')) {
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    } else {
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    }
                    scheduleRandomUpdate();
                };
            });

            if (btnSelectAllEnemies) {
                btnSelectAllEnemies.onclick = () => {
                    enemyChips.forEach(chip => {
                        chip.classList.add('active');
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            const btnClearEnemies = document.getElementById('btn-random-clear-enemies');
            if (btnClearEnemies) {
                btnClearEnemies.onclick = () => {
                    enemyChips.forEach(chip => {
                        chip.classList.remove('active');
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            // Block Chips Toggle Handlers
            document.querySelectorAll('.btn-rnd-block-chip').forEach(chip => {
                chip.onclick = () => {
                    chip.classList.toggle('active');
                    if (chip.classList.contains('active')) {
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    } else {
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    }
                    scheduleRandomUpdate();
                };
            });

            if (btnSelectAllBlocks) {
                btnSelectAllBlocks.onclick = () => {
                    document.querySelectorAll('.btn-rnd-block-chip').forEach(chip => {
                        chip.classList.add('active');
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            if (btnClearBlocks) {
                btnClearBlocks.onclick = () => {
                    document.querySelectorAll('.btn-rnd-block-chip').forEach(chip => {
                        chip.classList.remove('active');
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            // Prefab Chips Toggle Handlers
            document.querySelectorAll('.btn-rnd-prefab-chip').forEach(chip => {
                chip.onclick = () => {
                    chip.classList.toggle('active');
                    if (chip.classList.contains('active')) {
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    } else {
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    }
                    scheduleRandomUpdate();
                };
            });

            if (btnSelectAllPrefabs) {
                btnSelectAllPrefabs.onclick = () => {
                    document.querySelectorAll('.btn-rnd-prefab-chip').forEach(chip => {
                        chip.classList.add('active');
                        chip.classList.remove('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            if (btnClearPrefabs) {
                btnClearPrefabs.onclick = () => {
                    document.querySelectorAll('.btn-rnd-prefab-chip').forEach(chip => {
                        chip.classList.remove('active');
                        chip.classList.add('opacity-40', 'line-through', 'border-slate-800', 'bg-slate-950');
                    });
                    scheduleRandomUpdate();
                };
            }

            // Quick Genre Chips 1-Click Generator Handlers
            document.querySelectorAll('.btn-rnd-genre-chip').forEach(chip => {
                chip.onclick = () => {
                    document.querySelectorAll('.btn-rnd-genre-chip').forEach(c => {
                        c.classList.remove('active', 'border-cyan-500/40', 'text-cyan-200');
                        c.classList.add('border-slate-700', 'text-slate-300');
                    });
                    chip.classList.add('active', 'border-cyan-500/40', 'text-cyan-200');
                    chip.classList.remove('border-slate-700', 'text-slate-300');

                    const genre = chip.dataset.genre;
                    const archSelect = document.getElementById('select-random-archetype');
                    if (archSelect) {
                        if (genre === 'all') {
                            archSelect.value = 'all';
                        } else {
                            const firstMatch = CHAMBER_ARCHETYPES.find(a => a.genre === genre);
                            if (firstMatch) archSelect.value = firstMatch.id;
                        }
                    }
                    scheduleRandomUpdate(true);
                };
            });

            // Archetype dropdown change handler
            const selectArchetype = document.getElementById('select-random-archetype');
            if (selectArchetype) {
                selectArchetype.onchange = () => {
                    const archId = selectArchetype.value;
                    if (archId !== 'all') {
                        const targetArch = CHAMBER_ARCHETYPES.find(a => a.id === archId);
                        if (targetArch) {
                            document.querySelectorAll('.btn-rnd-genre-chip').forEach(c => {
                                if (c.dataset.genre === targetArch.genre) {
                                    c.classList.add('active', 'border-cyan-500/40', 'text-cyan-200');
                                    c.classList.remove('border-slate-700', 'text-slate-300');
                                } else {
                                    c.classList.remove('active', 'border-cyan-500/40', 'text-cyan-200');
                                    c.classList.add('border-slate-700', 'text-slate-300');
                                }
                            });
                        }
                    }
                    scheduleRandomUpdate(true);
                };
            }

            // Difficulty Cards Selection
            diffButtons.forEach(btn => {
                btn.onclick = () => {
                    selectedDifficulty = btn.dataset.diff;
                    diffButtons.forEach(b => {
                        b.classList.remove('ring-2', 'ring-emerald-400', 'ring-amber-400', 'ring-pink-400', 'border-emerald-500/60', 'border-amber-500/60', 'border-pink-500/60', 'bg-emerald-950/40', 'bg-amber-950/40', 'bg-pink-950/40');
                        b.classList.add('bg-slate-900/70', 'border-slate-700');
                    });

                    btn.classList.remove('bg-slate-900/70', 'border-slate-700');
                    if (selectedDifficulty === DIFFICULTY_EASY) {
                        btn.classList.add('bg-emerald-950/40', 'border-emerald-500/60', 'ring-2', 'ring-emerald-400');
                    } else if (selectedDifficulty === DIFFICULTY_MEDIUM) {
                        btn.classList.add('bg-amber-950/40', 'border-amber-500/60', 'ring-2', 'ring-amber-400');
                    } else {
                        btn.classList.add('bg-pink-950/40', 'border-pink-500/60', 'ring-2', 'ring-pink-400');
                    }

                    scheduleRandomUpdate();
                };
            });

            // Prev / Next Seed in Modal
            const btnRndPrevSeed = document.getElementById('btn-rnd-prev-seed');
            const btnRndNextSeed = document.getElementById('btn-rnd-next-seed');
            if (btnRndPrevSeed) {
                btnRndPrevSeed.onclick = () => {
                    const res = window.prevRandomProtocol();
                    if (res && (res.levelData || res.level)) {
                        applyGeneratedLevel({ seed: res.seed, level: res.levelData || res.level });
                    }
                };
            }
            if (btnRndNextSeed) {
                btnRndNextSeed.onclick = () => {
                    const res = window.nextRandomProtocol();
                    if (res && (res.levelData || res.level)) {
                        applyGeneratedLevel({ seed: res.seed, level: res.levelData || res.level });
                    }
                };
            }

            // Roll Seed Button
            btnRollSeed.onclick = () => {
                generateAndDisplayLevel(true);
            };

            // Generate / Synthesize Button
            btnGenPreview.onclick = () => {
                generateAndDisplayLevel(false);
            };

            // Play Generated Stage Button
            btnPlayRandom.onclick = async () => {
                if (!currentGeneratedLevel) {
                    const targetSeed = (inputSeed && inputSeed.value.trim()) || generateUniqueSeed();
                    const level = await LoloSolverWorkerClient.generateRandom(
                        selectedDifficulty, targetSeed, selectedGridSize, getRandomArchitectOptions(), 'play_now'
                    );
                    applyGeneratedLevel({ seed: targetSeed, level });
                }
                if (window.__gmGamePaused && window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === 'function') {
                    window.CodecaineGameMaster.startGame();
                }
                if (currentGeneratedLevel) {
                    game.loadRandomLevel(selectedDifficulty, inputSeed.value.trim(), currentGeneratedLevel);
                }
                hideModal(modalRandom);
            };

            // ==========================================
            // VICTORY MODAL & 3-STAR RATING SYSTEM (OPTION A)
            // ==========================================
            const modalVictory = document.getElementById('modal-victory-random');

            window.showVictoryModal = function (gameInstance) {
                if (!modalVictory) return;

                const isCampaign = gameInstance.currentMode === MODE_CAMPAIGN;
                const isDaily = gameInstance.currentMode === MODE_DAILY;
                const levelKey = isCampaign
                    ? `campaign_${gameInstance.currentLevelIndex + 1}`
                    : (isDaily ? `daily_${gameInstance.dailyDate}` : `random_${gameInstance.randomSeed}`);
                const levelData = gameInstance.activeLevelData || ALL_100_LEVELS[gameInstance.currentLevelIndex];
                const optimalMoves = (levelData && levelData.solverResult && levelData.solverResult.moves) ? levelData.solverResult.moves : (gameInstance.movesCount || 15);
                const playerMoves = gameInstance.movesCount;
                const elapsedMs = Math.max(500, Date.now() - (gameInstance.stageStartTime || Date.now()));

                const starsEarned = calculateStars(playerMoves, optimalMoves);
                saveLevelStats(levelKey, starsEarned, playerMoves, elapsedMs);

                // Handle Daily Hack recording
                if (isDaily) {
                    DailyHackManager.recordDailyClear(playerMoves, optimalMoves, starsEarned, elapsedMs);
                    const streak = DailyHackManager.getStreak();
                    const streakEl = document.getElementById('header-daily-streak');
                    if (streakEl) streakEl.innerText = streak;
                    if (typeof achievements !== 'undefined' && achievements) {
                        achievements.unlock('daily_first');
                        if (streak >= 7) achievements.unlock('daily_streak_7');
                    }
                }

                // Check Metagame Progression Achievements
                if (typeof achievements !== 'undefined' && achievements) {
                    if (isCampaign) {
                        achievements.unlock('first_clear');
                        const stageNum = gameInstance.currentLevelIndex + 1;
                        if (stageNum >= 10) achievements.unlock('sector_10');
                        if (stageNum >= 25) achievements.unlock('sector_25');
                        if (stageNum >= 50) achievements.unlock('sector_50');
                        if (stageNum >= 75) achievements.unlock('sector_75');
                        if (stageNum >= 100) achievements.unlock('sector_100');
                    }

                    const totalStars = getTotalStars();
                    if (totalStars >= 25) achievements.unlock('stars_25');
                    if (totalStars >= 50) achievements.unlock('stars_50');
                    if (totalStars >= 100) achievements.unlock('stars_100');
                    if (totalStars >= 300) achievements.unlock('stars_300');

                    if (playerMoves <= optimalMoves) achievements.unlock('par_beat');
                    if (elapsedMs < 5000) achievements.unlock('fast_fingers');
                    if (gameInstance.shotsFiredInStage === 0 && (gameInstance.enemies || []).length >= 2) {
                        achievements.unlock('pacifist_ghost');
                    }
                    if (gameInstance.speedrunEnabled) achievements.unlock('speedrun_mode');
                }

                const subtitle = document.getElementById('victory-random-subtitle');
                if (subtitle) {
                    if (isDaily) {
                        subtitle.innerText = `Daily Protocol [${gameInstance.dailyDate}] Cleared!`;
                    } else if (isCampaign) {
                        subtitle.innerText = `Sector Stage ${gameInstance.currentLevelIndex + 1} Cleared!`;
                    } else {
                        subtitle.innerText = `${(gameInstance.randomDifficulty || 'MEDIUM').toUpperCase()} Protocol [${gameInstance.randomSeed}] Cleared!`;
                    }
                }

                const pMovesEl = document.getElementById('victory-player-moves');
                if (pMovesEl) pMovesEl.innerText = playerMoves;

                const optMovesEl = document.getElementById('victory-optimal-moves');
                if (optMovesEl) optMovesEl.innerText = optimalMoves;

                const timeEl = document.getElementById('victory-time-taken');
                if (timeEl) {
                    const sec = (elapsedMs / 1000).toFixed(1);
                    timeEl.innerText = `${sec}s`;
                }

                // Render Earned Stars
                const star1 = document.getElementById('victory-star-1');
                const star2 = document.getElementById('victory-star-2');
                const star3 = document.getElementById('victory-star-3');
                const ratingText = document.getElementById('victory-rating-text');

                if (star1) star1.className = starsEarned >= 1 ? 'fa-solid fa-star text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]' : 'fa-regular fa-star text-slate-600';
                if (star2) star2.className = starsEarned >= 2 ? 'fa-solid fa-star text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]' : 'fa-regular fa-star text-slate-600';
                if (star3) star3.className = starsEarned >= 3 ? 'fa-solid fa-star text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]' : 'fa-regular fa-star text-slate-600';

                if (ratingText) {
                    if (starsEarned === 3) ratingText.innerText = '★★★ GOLD CYBER MASTER ★★★';
                    else if (starsEarned === 2) ratingText.innerText = '★★☆ SILVER OPERATIVE ★★☆';
                    else ratingText.innerText = '★☆☆ BRONZE RECON CLEAR ★☆☆';
                }

                const btnNext = document.getElementById('btn-victory-next-random');
                if (btnNext) {
                    if (isDaily) {
                        btnNext.innerHTML = `<i class="fa-solid fa-calendar-check"></i> VIEW DAILY CALENDAR`;
                        btnNext.onclick = () => {
                            gameInstance.isStageCompleted = false;
                            hideModal(modalVictory);
                            DailyHackManager.renderModalUI();
                            showModal('modal-daily-hack');
                        };
                    } else if (isCampaign) {
                        btnNext.innerHTML = `<i class="fa-solid fa-forward-step"></i> NEXT CAMPAIGN STAGE`;
                        btnNext.onclick = () => {
                            gameInstance.isStageCompleted = false;
                            hideModal(modalVictory);
                            if (gameInstance.currentLevelIndex < 99) {
                                gameInstance.loadLevel(gameInstance.currentLevelIndex + 1);
                            } else {
                                alert('CONGRATULATIONS! You completed all 100 Cyber Stages of Lolo!');
                                gameInstance.loadLevel(0);
                            }
                        };
                    } else {
                        btnNext.innerHTML = `<i class="fa-solid fa-forward-step"></i> NEXT RANDOM PROTOCOL`;
                        btnNext.onclick = () => {
                            gameInstance.isStageCompleted = false;
                            window.nextRandomProtocol();
                        };
                    }
                }

                const btnVictoryReturn = document.getElementById('btn-victory-return-campaign');
                const btnVictoryReturnText = document.getElementById('btn-victory-return-campaign-text');
                if (btnVictoryReturn) {
                    if (isDaily || !isCampaign) {
                        btnVictoryReturn.classList.remove('hidden');
                        if (btnVictoryReturnText) {
                            btnVictoryReturnText.innerText = `Return to Main Campaign (Stage ${gameInstance.currentLevelIndex + 1})`;
                        }
                    } else {
                        btnVictoryReturn.classList.add('hidden');
                    }
                }

                if (typeof window.render100GridGlobal === 'function') {
                    window.render100GridGlobal();
                }
                if (typeof window.renderSectorMap === 'function') {
                    window.renderSectorMap();
                }

                showModal(modalVictory);
                if (btnNext && typeof btnNext.focus === 'function') {
                    try { btnNext.focus({ preventScroll: true }); } catch (_) { btnNext.focus(); }
                }
                if (audio && audio.playWin) audio.playWin();
            };

            const btnVictoryReturn = document.getElementById('btn-victory-return-campaign');
            if (btnVictoryReturn && modalVictory) {
                btnVictoryReturn.onclick = (e) => {
                    game.isStageCompleted = false;
                    hideModal(modalVictory);
                    game.loadLevel(game.currentLevelIndex);
                    blurButtonEvent(e);
                };
            }

            window.prevRandomProtocol = function () {
                if (modalVictory) hideModal(modalVictory);
                if (window.randomSessionHistory && window.randomSessionIndex > 0) {
                    window.randomSessionIndex--;
                    const prevEntry = window.randomSessionHistory[window.randomSessionIndex];
                    if (prevEntry && prevEntry.levelData) {
                        applyGeneratedLevel({ seed: prevEntry.seed, level: prevEntry.levelData });
                        game.loadRandomLevel(prevEntry.difficulty, prevEntry.seed, prevEntry.levelData, true);
                        if (audio && audio.playWarp) audio.playWarp();
                        return prevEntry;
                    }
                }
                // If at the beginning of history or no history exists, replay the current level
                if (game.activeLevelData) {
                    game.initLevelFromData(game.activeLevelData);
                    if (audio && audio.playWarp) audio.playWarp();
                }
                return null;
            };

            window.nextRandomProtocol = function () {
                if (game) game.isStageCompleted = false;
                if (modalVictory) hideModal(modalVictory);
                if (inputSeed) {
                    inputSeed.dataset.userEdited = 'false';
                    inputSeed.value = '';
                }

                // If traversing forward through previously visited history
                if (window.randomSessionHistory && window.randomSessionIndex < window.randomSessionHistory.length - 1) {
                    window.randomSessionIndex++;
                    const nextEntry = window.randomSessionHistory[window.randomSessionIndex];
                    if (nextEntry && nextEntry.levelData) {
                        applyGeneratedLevel({ seed: nextEntry.seed, level: nextEntry.levelData });
                        game.loadRandomLevel(nextEntry.difficulty, nextEntry.seed, nextEntry.levelData, true);
                        if (audio && audio.playWarp) audio.playWarp();
                        return nextEntry;
                    }
                }

                // Generate fresh new random stage
                const nextDiff = game.randomDifficulty || selectedDifficulty || DIFFICULTY_MEDIUM;
                const nextGrid = (game.activeLevelData && game.activeLevelData.gridSize) || selectedGridSize || GRID_SIZE;
                const options = (typeof getRandomArchitectOptions === 'function') ? getRandomArchitectOptions() : null;
                const nextSeed = createRandomSeed();
                const nextLevel = LoloRandomGenerator.generate(nextDiff, nextSeed, nextGrid, null, options);
                applyGeneratedLevel({ seed: nextSeed, level: nextLevel });
                game.loadRandomLevel(nextDiff, nextSeed, nextLevel);
                if (audio && audio.playWarp) audio.playWarp();
                return { seed: nextSeed, level: nextLevel };
            };

            document.getElementById('btn-victory-replay-random').onclick = () => {
                game.isStageCompleted = false;
                hideModal(modalVictory);
                if (game.currentMode === 'daily') {
                    game.loadDailyLevel(game.dailyDate);
                } else if (game.activeLevelData) {
                    game.initLevelFromData(game.activeLevelData);
                }
            };

            const handleVictoryClose = () => {
                const wasCompleted = game.isStageCompleted;
                game.isStageCompleted = false;
                hideModal(modalVictory);
                if (wasCompleted) {
                    if (game.currentMode === 'campaign') {
                        if (game.currentLevelIndex < 99) {
                            game.loadLevel(game.currentLevelIndex + 1);
                        } else {
                            game.initLevelFromData(game.activeLevelData);
                        }
                    } else if (game.currentMode === 'daily') {
                        game.loadDailyLevel(game.dailyDate);
                    } else if (game.currentMode === 'random') {
                        window.nextRandomProtocol();
                    } else {
                        game.loadLevel(game.currentLevelIndex);
                    }
                }
            };
            window.handleVictoryClose = handleVictoryClose;
            if (modalVictory) bindDialogLightDismiss(modalVictory);

            // ==========================================
            // LEVEL EDITOR (CYBER ARCHITECT) LOGIC
            // ==========================================
            const panelEditor = document.getElementById('panel-editor');
            const paletteContainer = document.getElementById('editor-palette');
            const labelBrushDesc = document.getElementById('label-brush-desc');
            const directionConfig = document.getElementById('editor-direction-config');
            const reflectorConfig = document.getElementById('editor-reflector-config');
            const labelReflectorAngle = document.getElementById('label-reflector-angle');
            const activeDirsCount = document.getElementById('label-active-dirs-count');
            const dirToggles = document.querySelectorAll('.btn-dir-toggle');
            const presetButtons = document.querySelectorAll('.btn-dir-preset');
            const reflectorAngleButtons = document.querySelectorAll('.btn-reflector-angle');

            const tabTiles = document.getElementById('tab-brush-tiles');
            const tabBlocks = document.getElementById('tab-brush-blocks');
            const tabItems = document.getElementById('tab-brush-items');
            const tabEnemies = document.getElementById('tab-brush-enemies');
            const tabPrefabs = document.getElementById('tab-brush-prefabs');

            const btnToolPencil = document.getElementById('btn-tool-pencil');
            const btnToolBucket = document.getElementById('btn-tool-bucket');
            const btnToolRect = document.getElementById('btn-tool-rect');
            const btnToolEraser = document.getElementById('btn-tool-eraser');
            const selectSymmetry = document.getElementById('select-editor-symmetry');
            const selectGridSize = document.getElementById('select-editor-grid-size');
            const btnClearGrid = document.getElementById('btn-editor-clear-grid');

            // Telemetry HUD Elements
            const statBlocks = document.getElementById('editor-count-blocks');
            const statCores = document.getElementById('editor-count-cores');
            const statEnemies = document.getElementById('editor-count-enemies');
            const statPortals = document.getElementById('editor-count-portals');
            const statSolvability = document.getElementById('editor-telemetry-solvability');

            let activeBrushCategory = 'tiles';
            let activeBrush = { type: 'tile', id: TILE_WALL, name: 'Wall', desc: 'Standard indestructible perimeter barrier' };
            let activeEditorTool = 'pencil'; // pencil, bucket, rect, eraser
            let activeEditorDirs = ['up', 'down', 'left', 'right'];
            let activeReflectorAngle = 'up_right'; // up_right, down_right, down_left, up_left
            let rectDragStart = null;

            const PALETTES = {
                tiles: [
                    { type: 'tile', id: TILE_FLOOR, name: 'Floor', icon: 'fa-square', color: 'text-slate-400', desc: 'Walkable standard floor tile' },
                    { type: 'tile', id: TILE_WALL, name: 'Wall', icon: 'fa-border-all', color: 'text-cyan-400', desc: 'Reinforced perimeter wall' },
                    { type: 'tile', id: TILE_TREE, name: 'Tree', icon: 'fa-tree', color: 'text-emerald-400', desc: 'Dense obstacle tree' },
                    { type: 'tile', id: TILE_WATER, name: 'Water', icon: 'fa-water', color: 'text-blue-400', desc: 'Water hazard passable via egg raft' },
                    { type: 'tile', id: TILE_LAVA, name: 'Molten Magma', icon: 'fa-fire-flame-curved', color: 'text-orange-500', desc: 'Deadly magma pool; raftable with egg & blocks' },
                    { type: 'tile', id: TILE_GRASS, name: 'Meadow Grass', icon: 'fa-seedling', color: 'text-emerald-300', desc: 'Organic lush meadow turf' },
                    { type: 'tile', id: TILE_DIRT, name: 'Dirt Path', icon: 'fa-shoe-prints', color: 'text-yellow-700', desc: 'Worn dirt pathway' },
                    { type: 'tile', id: TILE_WOOD_FLOOR, name: 'Wood Floor', icon: 'fa-layer-group', color: 'text-amber-700', desc: 'Wooden plank flooring' },
                    { type: 'tile', id: TILE_GRAVEL, name: 'Gravel', icon: 'fa-braille', color: 'text-slate-400', desc: 'Crushed stone path' },
                    { type: 'tile', id: TILE_HIGH_GRASS, name: 'Tall Reeds / Cover', icon: 'fa-feather-pointed', color: 'text-emerald-400', desc: 'Dense tall foliage; walkable stealth cover where enemies can spawn' },
                    { type: 'tile', id: TILE_SLIME, name: 'Nanite Sludge', icon: 'fa-biohazard', color: 'text-lime-400', desc: 'Viscous nanite mud; walkable terrain where enemies can spawn' },
                    { type: 'tile', id: TILE_SAND, name: 'Dune Sand', icon: 'fa-mountain-sun', color: 'text-amber-300', desc: 'Warm wind-swept sand dunes' },
                    { type: 'tile', id: TILE_ICE, name: 'Mag-Lev Ice', icon: 'fa-snowflake', color: 'text-sky-300', desc: 'Frictionless slide track' },
                    { type: 'tile', id: TILE_CRACKED_WALL, name: 'Cracked Barrier', icon: 'fa-burst', color: 'text-cyan-300', desc: 'Vulnerable barrier destroyed by plasma blasts' },
                    { type: 'tile', id: TILE_ONE_WAY_UP, name: 'Gate (▲)', icon: 'fa-arrow-up', color: 'text-cyan-400', desc: 'One-way upward directional gate' },
                    { type: 'tile', id: TILE_ONE_WAY_DOWN, name: 'Gate (▼)', icon: 'fa-arrow-down', color: 'text-cyan-400', desc: 'One-way downward directional gate' },
                    { type: 'tile', id: TILE_ONE_WAY_LEFT, name: 'Gate (◀)', icon: 'fa-arrow-left', color: 'text-cyan-400', desc: 'One-way leftward directional gate' },
                    { type: 'tile', id: TILE_ONE_WAY_RIGHT, name: 'Gate (▶)', icon: 'fa-arrow-right', color: 'text-cyan-400', desc: 'One-way rightward directional gate' },
                    { type: 'tile', id: TILE_PORTAL_A, name: 'Portal Alpha', icon: 'fa-atom', color: 'text-cyan-400', desc: 'Quantum portal entry/exit node A' },
                    { type: 'tile', id: TILE_PORTAL_B, name: 'Portal Beta', icon: 'fa-atom', color: 'text-pink-400', desc: 'Quantum portal entry/exit node B' },
                    { type: 'tile', id: TILE_PRESSURE_PLATE_CYAN, name: 'Plate (Cyan)', icon: 'fa-circle-dot', color: 'text-cyan-400', desc: 'Step/weigh down to disarm Cyan Laser Gates' },
                    { type: 'tile', id: TILE_PRESSURE_PLATE_MAGENTA, name: 'Plate (Magenta)', icon: 'fa-circle-dot', color: 'text-pink-400', desc: 'Step/weigh down to disarm Magenta Laser Gates' },
                    { type: 'tile', id: TILE_LASER_GATE_CYAN, name: 'Gate (Cyan)', icon: 'fa-bars', color: 'text-cyan-300', desc: 'Lethal laser gate disarmed by Cyan Plate' },
                    { type: 'tile', id: TILE_LASER_GATE_MAGENTA, name: 'Gate (Magenta)', icon: 'fa-bars', color: 'text-pink-300', desc: 'Lethal laser gate disarmed by Magenta Plate' },
                    { type: 'tile', id: TILE_BLINK_FLOOR, name: 'Blink Floor', icon: 'fa-cubes-stacked', color: 'text-purple-400', desc: 'Rhythmically phases between floor and abyss' },
                    { type: 'tile', id: TILE_SHATTER_GLASS, name: 'Shatter Glass', icon: 'fa-gem', color: 'text-teal-300', desc: 'Cracks on 1st step, shatters on 2nd' },
                    { type: 'tile', id: TILE_TURRET_SOCKET, name: 'Turret Socket', icon: 'fa-crosshairs', color: 'text-amber-400', desc: 'Push an encased egg here to create a gun turret' }
                ],
                blocks: [
                    { type: 'block', id: BLOCK_ALLOY, name: 'Alloy Shield', icon: 'fa-cube', color: 'text-sky-400', desc: 'Standard pushable laser-barrier alloy block' },
                    { type: 'block', id: BLOCK_HEAVY, name: 'Heavy Titanium', icon: 'fa-weight-hanging', color: 'text-slate-400', desc: 'Double-weight dense block for high security' },
                    { type: 'block', id: BLOCK_REFLECTOR, name: 'Prism Reflector', icon: 'fa-clone', color: 'text-emerald-400', desc: 'Reflects laser and aim beams 90 degrees' },
                    { type: 'block', id: BLOCK_HOLO, name: 'Holo Barrier', icon: 'fa-eye', color: 'text-purple-400', desc: 'Transparent to beams, solid to Lolo and enemies' },
                    { type: 'block', id: BLOCK_BOMB, name: 'Plasma Bomb', icon: 'fa-bomb', color: 'text-red-400', desc: 'Explosive core destroys adjacent obstacles on hit' },
                    { type: 'block', id: BLOCK_MAGNETIC, name: 'Mag-Lev Polar', icon: 'fa-magnet', color: 'text-cyan-400', desc: 'Polarized pushable block with mag-lev glow' },
                    { type: 'block', id: BLOCK_STICKY, name: 'Adhesive Gel', icon: 'fa-biohazard', color: 'text-lime-400', desc: 'Slow high-friction adhesive hazard block' },
                    { type: 'block', id: BLOCK_FRAGILE, name: 'Glass Crystal', icon: 'fa-diamond', color: 'text-teal-300', desc: 'Fragile crystal breaks after 2 hard pushes' },
                    { type: 'block', id: BLOCK_DECOY, name: 'Decoy Hologram', icon: 'fa-robot', color: 'text-amber-400', desc: 'Draws enemy targeting and laser attention' },
                    { type: 'block', id: BLOCK_ICE, name: 'Glacial Ice', icon: 'fa-snowflake', color: 'text-sky-300', desc: 'Crystalline carved glacial ice block' },
                    { type: 'block', id: BLOCK_CRACKED, name: 'Cracked Slab', icon: 'fa-burst', color: 'text-slate-300', desc: 'Ballistic composite slab with stress cracks' },
                    { type: 'block', id: BLOCK_WARP, name: 'Warp Cube', icon: 'fa-atom', color: 'text-purple-400', desc: 'Quantum displacement teleporter block' }
                ],
                items: [
                    { type: 'tile', id: TILE_HEART, name: 'Energy Core', icon: 'fa-gem', color: 'text-amber-400', desc: 'Collect all cores to unlock data chest' },
                    { type: 'tile', id: TILE_HEART_AMMO, name: 'Ammo Core (+2)', icon: 'fa-diamond', color: 'text-pink-400', desc: 'Grants +2 plasma shots on pickup' },
                    { type: 'tile', id: TILE_CHEST_CLOSED, name: 'Data Chest', icon: 'fa-box', color: 'text-amber-500', desc: 'Opens when all cores are gathered' },
                    { type: 'tile', id: TILE_DOOR_CLOSED, name: 'Exit Gateway', icon: 'fa-door-closed', color: 'text-indigo-400', desc: 'Chamber escape route' },
                    { type: 'lolo', id: 'lolo', name: 'Lolo Spawn', icon: 'fa-user-astronaut', color: 'text-cyan-300', desc: 'Starting coordinates for operative Lolo' }
                ],
                enemies: [
                    { type: 'enemy', id: 'snake', name: 'Serpent', icon: 'fa-worm', color: 'text-emerald-400', desc: 'Static serpent; egg raft when shot' },
                    { type: 'enemy', id: 'medusa', name: 'Medusa (+)', icon: 'fa-crosshairs', color: 'text-pink-400', desc: 'Fires line-of-sight laser orthogonally' },
                    { type: 'enemy', id: 'medusa_diag', name: 'Diag (✕)', icon: 'fa-times', color: 'text-purple-400', desc: 'Fires laser along diagonal diagonals' },
                    { type: 'enemy', id: 'medusa_omni', name: 'Omni (★)', icon: 'fa-star', color: 'text-amber-400', desc: 'Fires 8-way omnidirectional laser' },
                    { type: 'enemy', id: 'turret', name: 'Turret (1-8D)', icon: 'fa-bullseye', color: 'text-pink-500', desc: 'Configurable multi-directional laser turret' },
                    { type: 'enemy', id: 'gol', name: 'Dragon (Gol)', icon: 'fa-dragon', color: 'text-red-400', desc: 'Awakens and shoots fireball when cores collected' },
                    { type: 'enemy', id: 'don_medusa', name: 'Patrol Sentinel', icon: 'fa-arrows-left-right', color: 'text-cyan-400', desc: 'Patrols on track; shoots instant kill laser' },
                    { type: 'enemy', id: 'leeper', name: 'Leeper EMP', icon: 'fa-bolt', color: 'text-yellow-400', desc: 'Chases Lolo and falls asleep to block tile' },
                    { type: 'enemy', id: 'skull', name: 'Skull', icon: 'fa-skull', color: 'text-amber-300', desc: 'Awakens and charges Lolo after cores cleared' },
                    { type: 'enemy', id: 'alma', name: 'Alma Buzzsaw', icon: 'fa-circle-notch', color: 'text-blue-400', desc: 'Continuously hunts Lolo in real time' },
                    { type: 'enemy', id: 'rocky', name: 'Rocky Golem', icon: 'fa-hand-back-fist', color: 'text-slate-400', desc: 'Aggressively charges and shoves Lolo' },
                    { type: 'enemy', id: 'moby', name: 'Moby Vortex', icon: 'fa-water', color: 'text-sky-400', desc: 'Pulls Lolo across corridor with magnetic vortex' },
                    { type: 'enemy', id: 'hopper', name: 'Hopper Beetle', icon: 'fa-bug', color: 'text-lime-400', desc: 'Leaps over obstacles and alloy blocks' },
                    { type: 'enemy', id: 'striker', name: 'Striker Drone', icon: 'fa-location-crosshairs', color: 'text-rose-400', desc: '8-way omnidirectional precision combat striker' },
                    { type: 'enemy', id: 'wisp', name: 'Wisp Specter', icon: 'fa-ghost', color: 'text-violet-400', desc: 'Phases along all vectors toward Caine' },
                    { type: 'enemy', id: 'orbiter', name: 'Orbiter Node', icon: 'fa-circle-nodes', color: 'text-cyan-400', desc: 'Multi-vector kinetic orbiter sentinel' },
                    { type: 'enemy', id: 'doppelganger', name: 'Doppelgänger', icon: 'fa-user-ninja', color: 'text-cyan-300', desc: 'Mirrors Lolo moves; triggers plates and pushes' },
                    { type: 'enemy', id: 'tesla_sentinel', name: 'Tesla Sentinel', icon: 'fa-bolt-lightning', color: 'text-blue-400', desc: 'Continuous lightning arc; severed by blocks' },
                    { type: 'enemy', id: 'magnetron', name: 'Magnetron Drone', icon: 'fa-magnet', color: 'text-purple-400', desc: 'Pulls & pushes metallic blocks along line of sight' },
                    { type: 'enemy', id: 'phase_weaver', name: 'Phase Weaver', icon: 'fa-ghost', color: 'text-pink-400', desc: 'Quantum-teleports across nodes; dynamic laser cover' },
                    { type: 'enemy', id: 'stealth_specter', name: 'Stealth Specter', icon: 'fa-eye-slash', color: 'text-emerald-400', desc: 'Cloaked stalker; revealed in liquid ripples & slime' }
                ],
                prefabs: [
                    { type: 'prefab', id: 'laser_bunker', name: 'Laser Bunker', icon: 'fa-shield-halved', color: 'text-pink-400', desc: 'Central turret protected by dual alloy blocks' },
                    { type: 'prefab', id: 'reflector_loop', name: 'Prism Loop', icon: 'fa-clone', color: 'text-emerald-400', desc: '4-way 90° optical laser deflection ring' },
                    { type: 'prefab', id: 'sokoban_box', name: 'Sokoban 4-Box', icon: 'fa-cubes', color: 'text-cyan-400', desc: 'Sokoban multi-block puzzle chamber layout' },
                    { type: 'prefab', id: 'quantum_gate', name: 'Portal Gate', icon: 'fa-atom', color: 'text-purple-400', desc: 'Dual quantum portals with tree shields' },
                    { type: 'prefab', id: 'dragon_nest', name: 'Dragon Nest', icon: 'fa-dragon', color: 'text-red-400', desc: 'Gol dragon guarded by defensive barriers' },
                    { type: 'prefab', id: 'vortex_channel', name: 'Vortex Channel', icon: 'fa-water', color: 'text-sky-400', desc: 'Moby vortex flanked by mag-lev ice track' },
                    { type: 'prefab', id: 'hopper_arena', name: 'Hopper Pit', icon: 'fa-bug', color: 'text-lime-400', desc: 'Hopper beetle arena with jumping obstacles' },
                    { type: 'prefab', id: 'reflector_deflection_bunker', name: 'Deflector Bunker', icon: 'fa-microchip', color: 'text-pink-500', desc: 'Turret with optical deflection prism block' }
                ]
            };



            let editorSimulationInterval = null;
            let editorSimSavedState = null;
            let currentEditorSolverResult = null;
            const editorPathTape = document.getElementById('editor-path-tape');
            const btnEditorSimulateSolution = document.getElementById('btn-editor-simulate-solution');
            const btnEditorSimAction = document.getElementById('btn-editor-sim-action');

            function resetEditorSimButtonUI() {
                const text = '<i class="fa-solid fa-play text-amber-300"></i> Simulate Play';
                const actionText = '<i class="fa-solid fa-play text-amber-300"></i> Simulate';
                if (btnEditorSimulateSolution) btnEditorSimulateSolution.innerHTML = text;
                if (btnEditorSimAction) btnEditorSimAction.innerHTML = actionText;
            }

            function stopEditorSimulation(restoreState = true) {
                if (editorSimulationInterval) {
                    clearInterval(editorSimulationInterval);
                    editorSimulationInterval = null;
                }
                if (game) {
                    game.isSimulatingInEditor = false;
                }
                if (restoreState && editorSimSavedState) {
                    game.lolo.x = editorSimSavedState.lolo.x;
                    game.lolo.y = editorSimSavedState.lolo.y;
                    game.lolo.dir = editorSimSavedState.lolo.dir;
                    game.lolo.renderX = editorSimSavedState.lolo.x;
                    game.lolo.renderY = editorSimSavedState.lolo.y;
                    game.grid = editorSimSavedState.grid.map(r => [...r]);
                    game.blocks = editorSimSavedState.blocks.map(b => ({ ...b, renderX: b.x, renderY: b.y }));
                    if (editorSimSavedState.enemies) {
                        game.enemies = editorSimSavedState.enemies.map(e => ({ ...e, renderX: e.x, renderY: e.y }));
                    }
                    editorSimSavedState = null;
                }
                resetEditorSimButtonUI();
                if (editorPathTape) {
                    editorPathTape.querySelectorAll('.editor-tape-badge').forEach(b => {
                        b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50', 'bg-slate-900', 'border-slate-700', 'text-slate-500');
                        b.classList.add('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                    });
                }
            }

            function updateEditorTelemetry() {
                if (!game) return;
                if (editorSimulationInterval) {
                    stopEditorSimulation(true);
                }

                const bCount = (game.blocks || []).length;
                let cCount = 0;
                let pCount = 0;
                const size = game.grid.length;

                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (game.grid[r][c] === TILE_HEART || game.grid[r][c] === TILE_HEART_AMMO) cCount++;
                        if (game.grid[r][c] === TILE_PORTAL_A || game.grid[r][c] === TILE_PORTAL_B) pCount++;
                    }
                }
                const eCount = (game.enemies || []).length;

                if (statBlocks) statBlocks.innerText = bCount;
                if (statCores) statCores.innerText = cCount;
                if (statEnemies) statEnemies.innerText = eCount;
                if (statPortals) statPortals.innerText = pCount;

                if (cCount === 0) {
                    if (statSolvability) {
                        statSolvability.innerText = 'NO CORES';
                        statSolvability.className = 'text-amber-400 font-bold';
                    }
                    if (editorPathTape) {
                        editorPathTape.innerHTML = '<span class="text-slate-500 italic">Place Energy Cores to calculate optimal path</span>';
                    }
                    currentEditorSolverResult = null;
                } else {
                    const check = LoloMathSolver.solve({ grid: game.grid, lolo: game.lolo, blocks: game.blocks, enemies: game.enemies }, 35000);
                    currentEditorSolverResult = check;
                    if (check.solvable) {
                        if (statSolvability) {
                            statSolvability.innerText = `BEATABLE (${check.moves}m)`;
                            statSolvability.className = 'text-emerald-400 font-bold';
                        }
                        if (editorPathTape) {
                            const dirSymbols = { 'U': '↑', 'D': '↓', 'L': '←', 'R': '→' };
                            editorPathTape.innerHTML = (check.path || []).map((step, idx) => `
                                <span id="editor-tape-step-${idx}" class="editor-tape-badge inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/50 text-cyan-300 font-bold shrink-0 transition-all cursor-pointer">
                                    <span class="text-[8px] text-slate-500 mr-1">${idx + 1}.</span>${dirSymbols[step] || step}
                                </span>
                            `).join('');
                        }
                    } else {
                        if (statSolvability) {
                            statSolvability.innerText = 'UNSOLVABLE';
                            statSolvability.className = 'text-red-400 font-bold';
                        }
                        if (editorPathTape) {
                            editorPathTape.innerHTML = '<span class="text-slate-500 italic">No solution path available (Unsolvable)</span>';
                        }
                    }
                }
                resetEditorSimButtonUI();
            }

            async function simulateEditorSolution() {
                if (editorSimulationInterval) {
                    stopEditorSimulation(true);
                    return;
                }

                if (!currentEditorSolverResult || !currentEditorSolverResult.solvable) {
                    const check = await LoloSolverWorkerClient.solve({ grid: game.grid.map(r => [...r]), lolo: { x: game.lolo.x, y: game.lolo.y, ammo: game.lolo.ammo || 0 }, blocks: game.blocks.map(b => ({ x: b.x, y: b.y, type: b.type || BLOCK_ALLOY, dir: b.dir })), enemies: game.enemies.map(e => ({ type: e.type, x: e.x, y: e.y, dir: e.dir || 'down', dirs: e.dirs, axis: e.axis, range: e.range })) }, 75000, 'editor_sim');
                    currentEditorSolverResult = check;
                    if (!check.solvable || !check.path || check.path.length === 0) {
                        alert(`❌ UNSOLVABLE STAGE FOR SIMULATION\n\nReason: ${check.reason || 'No valid path found'}\n\nTip: Make sure all energy cores are accessible, blocks shield laser beams, and data chest / gateway path is clear.`);
                        return;
                    }
                }

                const solver = currentEditorSolverResult;
                if (!solver || !solver.path || solver.path.length === 0) return;

                const boardSize = game.grid.length || GRID_SIZE;
                const simGrid = game.grid.map(row => [...row]);
                const simBlocks = game.blocks.map(b => ({ ...b }));
                const simEnemies = game.enemies.map(e => ({ ...e }));
                const simLolo = { x: game.lolo.x, y: game.lolo.y };

                editorSimSavedState = {
                    lolo: { x: game.lolo.x, y: game.lolo.y, dir: game.lolo.dir },
                    grid: game.grid.map(row => [...row]),
                    blocks: game.blocks.map(b => ({ ...b })),
                    enemies: game.enemies.map(e => ({ ...e }))
                };
                game.isSimulatingInEditor = true;

                const runningText = '<i class="fa-solid fa-stop text-pink-400 animate-pulse"></i> Stop Sim';
                if (btnEditorSimulateSolution) btnEditorSimulateSolution.innerHTML = runningText;
                if (btnEditorSimAction) btnEditorSimAction.innerHTML = runningText;

                const dirDeltas = {
                    'U': { dx: 0, dy: -1, dir: 'up' },
                    'D': { dx: 0, dy: 1, dir: 'down' },
                    'L': { dx: -1, dy: 0, dir: 'left' },
                    'R': { dx: 1, dy: 0, dir: 'right' }
                };

                let portalA = null, portalB = null;
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        if (simGrid[r][c] === TILE_PORTAL_A) portalA = { x: c, y: r };
                        if (simGrid[r][c] === TILE_PORTAL_B) portalB = { x: c, y: r };
                    }
                }

                let stepIdx = 0;
                const path = solver.path;

                editorSimulationInterval = setInterval(() => {
                    if (stepIdx >= path.length) {
                        clearInterval(editorSimulationInterval);
                        editorSimulationInterval = null;

                        const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                        game.particles.floatingText((simLolo.x + 0.5) * cellSize, simLolo.y * cellSize - 10, 'SIMULATION COMPLETE ✓', '#10b981');
                        if (audio && audio.playPowerUp) audio.playPowerUp();

                        const replayText = '<i class="fa-solid fa-rotate-right text-amber-300"></i> Replay Sim';
                        if (btnEditorSimulateSolution) btnEditorSimulateSolution.innerHTML = replayText;
                        if (btnEditorSimAction) btnEditorSimAction.innerHTML = replayText;

                        setTimeout(() => {
                            if (!editorSimulationInterval && editorSimSavedState) {
                                stopEditorSimulation(true);
                                if (btnEditorSimulateSolution) btnEditorSimulateSolution.innerHTML = replayText;
                                if (btnEditorSimAction) btnEditorSimAction.innerHTML = replayText;
                            }
                        }, 800);
                        return;
                    }

                    const step = path[stepIdx];
                    const delta = dirDeltas[step] || { dx: 0, dy: 0, dir: 'down' };
                    let targetX = simLolo.x + delta.dx;
                    let targetY = simLolo.y + delta.dy;

                    const blockIdx = simBlocks.findIndex(b => b.x === targetX && b.y === targetY);
                    if (blockIdx !== -1) {
                        const block = simBlocks[blockIdx];
                        let pushX = targetX + delta.dx;
                        let pushY = targetY + delta.dy;

                        if (portalA && portalB) {
                            if (pushX === portalA.x && pushY === portalA.y) {
                                pushX = portalB.x; pushY = portalB.y;
                            } else if (pushX === portalB.x && pushY === portalB.y) {
                                pushX = portalA.x; pushY = portalA.y;
                            }
                        }

                        if (pushX >= 0 && pushX < boardSize && pushY >= 0 && pushY < boardSize && simGrid[pushY][pushX] === TILE_ICE) {
                            while (true) {
                                const nx = pushX + delta.dx;
                                const ny = pushY + delta.dy;
                                if (nx < 1 || nx >= boardSize - 1 || ny < 1 || ny >= boardSize - 1) break;
                                const nt = simGrid[ny][nx];
                                const hasBlock = simBlocks.some(b => b !== block && b.x === nx && b.y === ny);
                                if (nt === TILE_WALL || nt === TILE_TREE || nt === TILE_WATER || nt === TILE_CRACKED_WALL || nt === TILE_CHEST_CLOSED || nt === TILE_DOOR_CLOSED || hasBlock) break;
                                pushX = nx; pushY = ny;
                                if (nt !== TILE_ICE) break;
                            }
                        }

                        block.x = pushX;
                        block.y = pushY;
                    }

                    if (portalA && portalB) {
                        if (targetX === portalA.x && targetY === portalA.y) {
                            targetX = portalB.x; targetY = portalB.y;
                        } else if (targetX === portalB.x && targetY === portalB.y) {
                            targetX = portalA.x; targetY = portalA.y;
                        }
                    }

                    if (targetX >= 0 && targetX < boardSize && targetY >= 0 && targetY < boardSize && simGrid[targetY][targetX] === TILE_ICE) {
                        while (true) {
                            const nx = targetX + delta.dx;
                            const ny = targetY + delta.dy;
                            if (nx < 1 || nx >= boardSize - 1 || ny < 1 || ny >= boardSize - 1) break;
                            const nt = simGrid[ny][nx];
                            const hasBlock = simBlocks.some(b => b.x === nx && b.y === ny);
                            if (nt === TILE_WALL || nt === TILE_TREE || nt === TILE_WATER || nt === TILE_CRACKED_WALL || nt === TILE_CHEST_CLOSED || nt === TILE_DOOR_CLOSED || hasBlock) break;
                            targetX = nx; targetY = ny;
                            if (nt !== TILE_ICE) break;
                        }
                    }

                    simLolo.x = targetX;
                    simLolo.y = targetY;
                    game.lolo.dir = delta.dir;
                    game.lolo.x = simLolo.x;
                    game.lolo.y = simLolo.y;
                    game.lolo.renderX = simLolo.x;
                    game.lolo.renderY = simLolo.y;
                    game.grid = simGrid.map(row => [...row]);
                    game.blocks = simBlocks.map(b => ({ ...b, renderX: b.x, renderY: b.y }));
                    game.enemies = simEnemies.map(e => ({ ...e, renderX: e.x, renderY: e.y }));

                    if (targetY >= 0 && targetY < boardSize && targetX >= 0 && targetX < boardSize) {
                        const cell = simGrid[targetY][targetX];
                        if (cell === TILE_HEART || cell === TILE_HEART_AMMO) {
                            simGrid[targetY][targetX] = TILE_FLOOR;
                            const remainingHearts = [];
                            for (let r = 0; r < boardSize; r++) {
                                for (let c = 0; c < boardSize; c++) {
                                    if (simGrid[r][c] === TILE_HEART || simGrid[r][c] === TILE_HEART_AMMO) remainingHearts.push({ x: c, y: r });
                                }
                            }
                            if (remainingHearts.length === 0) {
                                for (let r = 0; r < boardSize; r++) {
                                    for (let c = 0; c < boardSize; c++) {
                                        if (simGrid[r][c] === TILE_CHEST_CLOSED) simGrid[r][c] = TILE_CHEST_OPENED;
                                    }
                                }
                            }
                        } else if (cell === TILE_CHEST_OPENED) {
                            simGrid[targetY][targetX] = TILE_FLOOR;
                            for (let r = 0; r < boardSize; r++) {
                                for (let c = 0; c < boardSize; c++) {
                                    if (simGrid[r][c] === TILE_DOOR_CLOSED) simGrid[r][c] = TILE_DOOR_OPEN;
                                }
                            }
                        }
                    }

                    game.grid = simGrid.map(row => [...row]);

                    if (editorPathTape) {
                        const badges = editorPathTape.querySelectorAll('.editor-tape-badge');
                        badges.forEach((b, i) => {
                            if (i === stepIdx) {
                                b.classList.add('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50');
                                b.classList.remove('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300', 'bg-slate-900', 'border-slate-700', 'text-slate-500');
                                b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                            } else if (i < stepIdx) {
                                b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50', 'bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                                b.classList.add('bg-slate-900', 'border-slate-700', 'text-slate-500');
                            } else {
                                b.classList.remove('bg-pink-950', 'border-pink-400', 'text-pink-300', 'ring-2', 'ring-pink-500/50', 'bg-slate-900', 'border-slate-700', 'text-slate-500');
                                b.classList.add('bg-cyan-950', 'border-cyan-500/50', 'text-cyan-300');
                            }
                        });
                    }

                    const cellSize = game.canvas.width / boardSize;
                    if (typeof game.renderCurrentFrame === 'function') {
                        game.renderCurrentFrame(cellSize, boardSize);
                    }

                    stepIdx++;
                }, 160);
            }

            function updatePaletteUI() {
                paletteContainer.innerHTML = '';
                const items = PALETTES[activeBrushCategory] || PALETTES.tiles;
                items.forEach(item => {
                    const btn = document.createElement('button');
                    const isSelected = activeBrush && activeBrush.type === item.type && activeBrush.id === item.id;
                    btn.className = `p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-grab active:cursor-grabbing select-none ${isSelected
                        ? 'bg-cyan-950/80 border-cyan-400 ring-2 ring-cyan-400/50 shadow-md shadow-cyan-500/30'
                        : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/80 text-slate-400'
                        }`;
                    btn.innerHTML = `<i class="fa-solid ${item.icon} ${item.color} text-sm pointer-events-none"></i><span class="text-[9px] font-bold tracking-tight text-center leading-tight pointer-events-none">${item.name}</span>`;
                    btn.draggable = true;
                    btn.ondragstart = (e) => {
                        e.dataTransfer.setData('text/plain', JSON.stringify(item));
                        activeBrush = item;
                        if (labelBrushDesc) labelBrushDesc.innerText = item.desc || item.name;
                        updatePaletteUI();
                    };
                    btn.onclick = () => {
                        activeBrush = item;
                        if (labelBrushDesc) labelBrushDesc.innerText = item.desc || item.name;
                        updatePaletteUI();
                    };
                    paletteContainer.appendChild(btn);
                });

                if (labelBrushDesc && activeBrush) {
                    labelBrushDesc.innerText = activeBrush.desc || activeBrush.name;
                }

                // Show/hide direction config
                if (activeBrushCategory === 'enemies' && ['turret', 'medusa', 'medusa_diag', 'medusa_omni', 'gol', 'moby', 'striker', 'wisp', 'orbiter'].includes(activeBrush.id)) {
                    directionConfig.classList.remove('hidden');
                } else {
                    directionConfig.classList.add('hidden');
                }

                // Show/hide reflector angle config
                if (activeBrushCategory === 'blocks' && activeBrush.id === BLOCK_REFLECTOR) {
                    reflectorConfig.classList.remove('hidden');
                } else {
                    reflectorConfig.classList.add('hidden');
                }
            }

            function syncDirectionToggles() {
                activeDirsCount.innerText = `${activeEditorDirs.length} Active`;
                dirToggles.forEach(btn => {
                    const d = btn.dataset.dir;
                    if (activeEditorDirs.includes(d)) {
                        btn.classList.remove('bg-slate-900', 'border-slate-800', 'text-slate-400');
                        btn.classList.add('bg-pink-950', 'border-pink-500', 'text-pink-300');
                    } else {
                        btn.classList.remove('bg-pink-950', 'border-pink-500', 'text-pink-300');
                        btn.classList.add('bg-slate-900', 'border-slate-800', 'text-slate-400');
                    }
                });
            }

            // Direction presets
            const PRESET_MAP = {
                '1-up': ['up'],
                '2-horiz': ['left', 'right'],
                '3-tup': ['left', 'right', 'up'],
                '4-cross': ['up', 'down', 'left', 'right'],
                '4-diag': ['up_left', 'up_right', 'down_left', 'down_right'],
                '5-fan': ['up_left', 'up', 'up_right', 'left', 'right'],
                '6-hex': ['up_left', 'up', 'up_right', 'down_left', 'down', 'down_right'],
                '8-omni': ['up', 'up_right', 'right', 'down_right', 'down', 'down_left', 'left', 'up_left']
            };

            presetButtons.forEach(btn => {
                btn.onclick = () => {
                    const p = btn.dataset.preset;
                    if (PRESET_MAP[p]) {
                        activeEditorDirs = [...PRESET_MAP[p]];
                        presetButtons.forEach(b => {
                            b.classList.remove('bg-pink-950/80', 'border-pink-500/60', 'text-pink-300', 'font-bold');
                            b.classList.add('bg-slate-900', 'border-slate-800', 'text-slate-300');
                        });
                        btn.classList.remove('bg-slate-900', 'border-slate-800', 'text-slate-300');
                        btn.classList.add('bg-pink-950/80', 'border-pink-500/60', 'text-pink-300', 'font-bold');
                        syncDirectionToggles();
                    }
                };
            });

            dirToggles.forEach(btn => {
                btn.onclick = () => {
                    const d = btn.dataset.dir;
                    if (activeEditorDirs.includes(d)) {
                        if (activeEditorDirs.length > 1) {
                            activeEditorDirs = activeEditorDirs.filter(x => x !== d);
                        }
                    } else {
                        activeEditorDirs.push(d);
                    }
                    syncDirectionToggles();
                };
            });

            // Reflector Angle Selector Handlers
            reflectorAngleButtons.forEach(btn => {
                btn.onclick = () => {
                    activeReflectorAngle = btn.dataset.angle || 'up_right';
                    reflectorAngleButtons.forEach(b => {
                        b.classList.remove('bg-emerald-950', 'border-emerald-500', 'text-emerald-300', 'font-bold');
                        b.classList.add('bg-slate-900', 'border-slate-800', 'text-slate-400');
                    });
                    btn.classList.remove('bg-slate-900', 'border-slate-800', 'text-slate-400');
                    btn.classList.add('bg-emerald-950', 'border-emerald-500', 'text-emerald-300', 'font-bold');
                    if (labelReflectorAngle) {
                        const symbol = (activeReflectorAngle === 'up_right' || activeReflectorAngle === 'down_left') ? '/' : '\\';
                        labelReflectorAngle.innerText = `${btn.innerText} (${symbol})`;
                    }
                };
            });

            // Drawing Tool Buttons
            const toolButtons = [btnToolPencil, btnToolBucket, btnToolRect, btnToolEraser].filter(Boolean);
            const selectTool = (toolName, activeBtn) => {
                activeEditorTool = toolName;
                toolButtons.forEach(b => {
                    b.classList.remove('active', 'bg-cyan-950/80', 'border-cyan-400', 'text-cyan-300', 'font-bold');
                    b.classList.add('bg-slate-900', 'border-slate-800', 'text-slate-400');
                });
                activeBtn.classList.remove('bg-slate-900', 'border-slate-800', 'text-slate-400');
                activeBtn.classList.add('active', 'bg-cyan-950/80', 'border-cyan-400', 'text-cyan-300', 'font-bold');
            };

            if (btnToolPencil) btnToolPencil.onclick = () => selectTool('pencil', btnToolPencil);
            if (btnToolBucket) btnToolBucket.onclick = () => selectTool('bucket', btnToolBucket);
            if (btnToolRect) btnToolRect.onclick = () => selectTool('rect', btnToolRect);
            if (btnToolEraser) btnToolEraser.onclick = () => selectTool('eraser', btnToolEraser);

            // Tabs Switcher
            const allEditorTabs = [tabTiles, tabBlocks, tabItems, tabEnemies, tabPrefabs].filter(Boolean);
            const selectTab = (cat, tabEl) => {
                activeBrushCategory = cat;
                allEditorTabs.forEach(t => {
                    t.classList.remove('text-cyan-300', 'bg-cyan-950/60', 'border-cyan-500/50', 'shadow-sm', 'shadow-cyan-500/20');
                    t.classList.add('text-slate-400', 'border-transparent');
                });
                tabEl.classList.remove('text-slate-400', 'border-transparent');
                tabEl.classList.add('text-cyan-300', 'bg-cyan-950/60', 'border-cyan-500/50', 'shadow-sm', 'shadow-cyan-500/20');
                activeBrush = (PALETTES[cat] && PALETTES[cat][0]) ? PALETTES[cat][0] : PALETTES.tiles[0];
                updatePaletteUI();
            };

            if (tabTiles) tabTiles.onclick = () => selectTab('tiles', tabTiles);
            if (tabBlocks) tabBlocks.onclick = () => selectTab('blocks', tabBlocks);
            if (tabItems) tabItems.onclick = () => selectTab('items', tabItems);
            if (tabEnemies) tabEnemies.onclick = () => selectTab('enemies', tabEnemies);
            if (tabPrefabs) tabPrefabs.onclick = () => selectTab('prefabs', tabPrefabs);

            // Grid Size Selector
            if (selectGridSize) {
                selectGridSize.onchange = () => {
                    stopEditorSimulation(true);
                    const newSize = parseInt(selectGridSize.value, 10) || 11;
                    setGridSize(newSize);
                    game.grid = Array(newSize).fill(0).map(() => Array(newSize).fill(TILE_FLOOR));
                    for (let r = 0; r < newSize; r++) {
                        for (let c = 0; c < newSize; c++) {
                            if (r === 0 || r === newSize - 1 || c === 0 || c === newSize - 1) game.grid[r][c] = TILE_WALL;
                        }
                    }
                    const midX = Math.floor(newSize / 2);
                    game.grid[0][midX] = TILE_DOOR_CLOSED;
                    game.grid[2][midX] = TILE_CHEST_CLOSED;
                    game.lolo = { x: midX, y: newSize - 2, renderX: midX, renderY: newSize - 2, dir: 'up', ammo: 0 };
                    game.blocks = [];
                    game.enemies = [];
                    updateEditorTelemetry();
                };
            }

            // Clear Inner Grid
            if (btnClearGrid) {
                btnClearGrid.onclick = () => {
                    stopEditorSimulation(true);
                    if (confirm('🧹 CLEAR CHAMBER INTERIOR?\n\nThis will reset all interior tiles to floor and clear blocks and hostiles.')) {
                        const size = game.grid.length;
                        for (let r = 1; r < size - 1; r++) {
                            for (let c = 1; c < size - 1; c++) {
                                game.grid[r][c] = TILE_FLOOR;
                            }
                        }
                        const midX = Math.floor(size / 2);
                        game.grid[2][midX] = TILE_CHEST_CLOSED;
                        game.blocks = [];
                        game.enemies = [];
                        updateEditorTelemetry();
                        if (audio && audio.playHit) audio.playHit();
                    }
                };
            }

            // Helper to relocate Lolo if displaced by a new object/tile
            const relocateLoloIfBlocked = (displacedX, displacedY) => {
                if (game.lolo.x === displacedX && game.lolo.y === displacedY) {
                    const size = game.grid.length;
                    let found = false;
                    for (let r = size - 2; r >= 1 && !found; r--) {
                        for (let c = 1; c <= size - 2 && !found; c++) {
                            if (c === displacedX && r === displacedY) continue;
                            if (isWalkableTerrain(game.grid[r][c])) {
                                const hasB = game.blocks.some(b => b.x === c && b.y === r);
                                const hasE = game.enemies.some(e => e.x === c && e.y === r);
                                if (!hasB && !hasE) {
                                    game.lolo.x = c;
                                    game.lolo.y = r;
                                    game.lolo.renderX = c;
                                    game.lolo.renderY = r;
                                    found = true;
                                }
                            }
                        }
                    }
                }
            };

            // Single Cell Painting Primitive (Strict Override - Prevents Nested Items)
            const paintSingleCell = (cellX, cellY) => {
                if (editorSimulationInterval) stopEditorSimulation(true);
                const size = game.grid.length;
                if (cellX < 0 || cellX >= size || cellY < 0 || cellY >= size) return;
                if (cellX === 0 || cellX === size - 1 || cellY === 0 || cellY === size - 1) {
                    if (activeBrush.id !== TILE_DOOR_CLOSED && activeBrush.id !== TILE_WALL) return;
                }

                // 1. Strict Purge: Always remove blocks on this coordinate
                game.blocks = game.blocks.filter(b => !(b.x === cellX && b.y === cellY));

                // Eraser Tool Mode
                if (activeEditorTool === 'eraser') {
                    game.enemies = game.enemies.filter(e => !(e.x === cellX && e.y === cellY));
                    if (cellX > 0 && cellX < size - 1 && cellY > 0 && cellY < size - 1) {
                        game.grid[cellY][cellX] = TILE_FLOOR;
                    }
                    return;
                }

                // If placing non-walkable tile, remove enemies; if placing walkable tile, PRESERVE existing enemies!
                if (activeBrush.type === 'tile') {
                    if (!isWalkableTerrain(activeBrush.id)) {
                        game.enemies = game.enemies.filter(e => !(e.x === cellX && e.y === cellY));
                    }
                } else if (activeBrush.type === 'block' || activeBrush.type === 'lolo') {
                    game.enemies = game.enemies.filter(e => !(e.x === cellX && e.y === cellY));
                } else if (activeBrush.type === 'enemy') {
                    // Replace previous enemy on cell
                    game.enemies = game.enemies.filter(e => !(e.x === cellX && e.y === cellY));
                }

                // 2. Strict Entity Application
                if (activeBrush.type === 'tile') {
                    // Override terrain tile
                    game.grid[cellY][cellX] = activeBrush.id;
                    // If placing an impassable tile over Lolo, relocate Lolo
                    if (!isWalkableTerrain(activeBrush.id)) {
                        relocateLoloIfBlocked(cellX, cellY);
                    }
                } else if (activeBrush.type === 'block') {
                    // Force underlying tile to clean floor
                    game.grid[cellY][cellX] = TILE_FLOOR;
                    relocateLoloIfBlocked(cellX, cellY);

                    const blockObj = {
                        x: cellX,
                        y: cellY,
                        renderX: cellX,
                        renderY: cellY,
                        type: activeBrush.id || BLOCK_ALLOY
                    };
                    if (activeBrush.id === BLOCK_REFLECTOR) {
                        blockObj.dir = activeReflectorAngle;
                    }
                    game.blocks.push(blockObj);
                } else if (activeBrush.type === 'lolo') {
                    // Preserve walkable terrain under Lolo
                    if (!isWalkableTerrain(game.grid[cellY][cellX])) {
                        game.grid[cellY][cellX] = TILE_FLOOR;
                    }
                    game.lolo.x = cellX;
                    game.lolo.y = cellY;
                    game.lolo.renderX = cellX;
                    game.lolo.renderY = cellY;
                } else if (activeBrush.type === 'enemy') {
                    // Preserve walkable terrain under enemy (Grass, High Grass, Slime, Sand, etc.)!
                    if (!isWalkableTerrain(game.grid[cellY][cellX])) {
                        game.grid[cellY][cellX] = TILE_FLOOR;
                    }
                    relocateLoloIfBlocked(cellX, cellY);

                    game.enemies.push({
                        type: activeBrush.id,
                        x: cellX,
                        y: cellY,
                        renderX: cellX,
                        renderY: cellY,
                        dir: activeEditorDirs[0] || 'down',
                        dirs: [...activeEditorDirs],
                        isEgg: false,
                        eggTimer: 0,
                        isVaporized: false,
                        respawnTimer: 0,
                        originX: cellX,
                        originY: cellY
                    });
                } else if (activeBrush.type === 'prefab') {
                    applyPrefabAt(activeBrush.id, cellX, cellY);
                }
            };

            const clearCell = (x, y) => {
                if (x < 1 || x > game.grid.length - 2 || y < 1 || y > game.grid.length - 2) return;
                game.blocks = game.blocks.filter(b => !(b.x === x && b.y === y));
                game.enemies = game.enemies.filter(e => !(e.x === x && e.y === y));
                game.grid[y][x] = TILE_FLOOR;
                relocateLoloIfBlocked(x, y);
            };

            const applyPrefabAt = (prefabId, cx, cy) => {
                const size = game.grid.length;
                if (cx < 2 || cx > size - 3 || cy < 2 || cy > size - 3) return;

                const pDef = PREFABS_REGISTRY && PREFABS_REGISTRY[prefabId];
                if (pDef && typeof pDef.build === 'function') {
                    for (let dy = -1; dy <= 1; dy++) {
                        for (let dx = -1; dx <= 1; dx++) {
                            clearCell(cx + dx, cy + dy);
                        }
                    }
                    const data = pDef.build(cx, cy);
                    (data.tiles || []).forEach(t => {
                        if (t.x >= 1 && t.x <= size - 2 && t.y >= 1 && t.y <= size - 2) {
                            game.grid[t.y][t.x] = t.tile;
                        }
                    });
                    (data.blocks || []).forEach(b => {
                        if (b.x >= 1 && b.x <= size - 2 && b.y >= 1 && b.y <= size - 2) {
                            game.blocks.push({
                                ...b,
                                renderX: b.x,
                                renderY: b.y,
                                type: b.type || BLOCK_ALLOY
                            });
                        }
                    });
                    (data.enemies || []).forEach(e => {
                        if (e.x >= 1 && e.x <= size - 2 && e.y >= 1 && e.y <= size - 2) {
                            game.enemies.push({
                                ...e,
                                renderX: e.x,
                                renderY: e.y,
                                isEgg: false,
                                eggTimer: 0,
                                isVaporized: false,
                                respawnTimer: 0,
                                originX: e.x,
                                originY: e.y
                            });
                        }
                    });
                }
            };

            // Flood Fill Primitive
            const floodFillGrid = (startX, startY) => {
                const size = game.grid.length;
                if (startX < 1 || startX > size - 2 || startY < 1 || startY > size - 2) return;
                const targetTile = game.grid[startY][startX];
                const replacementTile = activeBrush.type === 'tile' ? activeBrush.id : TILE_FLOOR;
                if (targetTile === replacementTile) return;

                const q = [{ x: startX, y: startY }];
                const seen = new Set();
                seen.add(`${startX},${startY}`);

                while (q.length > 0) {
                    const { x, y } = q.pop();
                    paintSingleCell(x, y);

                    const neighbors = [
                        { x: x + 1, y }, { x: x - 1, y },
                        { x, y: y + 1 }, { x, y: y - 1 }
                    ];

                    for (const n of neighbors) {
                        if (n.x >= 1 && n.x <= size - 2 && n.y >= 1 && n.y <= size - 2) {
                            if (!seen.has(`${n.x},${n.y}`) && game.grid[n.y][n.x] === targetTile) {
                                seen.add(`${n.x},${n.y}`);
                                q.push(n);
                            }
                        }
                    }
                }
            };

            // Symmetry & Brush Application
            const applyBrushAt = (cellX, cellY) => {
                const size = game.grid.length;
                const sym = selectSymmetry ? selectSymmetry.value : 'off';

                if (activeEditorTool === 'bucket') {
                    floodFillGrid(cellX, cellY);
                    updateEditorTelemetry();
                    return;
                }

                const points = [{ x: cellX, y: cellY }];
                if (sym === 'horiz' || sym === 'quad') {
                    points.push({ x: size - 1 - cellX, y: cellY });
                }
                if (sym === 'vert' || sym === 'quad') {
                    points.push({ x: cellX, y: size - 1 - cellY });
                }
                if (sym === 'quad') {
                    points.push({ x: size - 1 - cellX, y: size - 1 - cellY });
                }

                points.forEach(p => paintSingleCell(p.x, p.y));
                updateEditorTelemetry();
            };

            // Canvas Mouse Painting in Editor Mode
            let isMouseDown = false;
            const canvas = game.canvas;

            canvas.addEventListener('mousemove', (e) => {
                const rect = canvas.getBoundingClientRect();
                const scale = canvas.width / rect.width;
                const clientX = (e.clientX - rect.left) * scale;
                const clientY = (e.clientY - rect.top) * scale;
                const cellSize = canvas.width / game.grid.length;
                const cellX = Math.floor(clientX / cellSize);
                const cellY = Math.floor(clientY / cellSize);

                game.hoverTile = { x: cellX, y: cellY };
                if (game.isEditorMode && isMouseDown) {
                    if (activeEditorTool === 'pencil' || activeEditorTool === 'eraser') {
                        applyBrushAt(cellX, cellY);
                    }
                }
            });

            canvas.addEventListener('mousedown', (e) => {
                if (!game.isEditorMode) return;
                if (editorSimulationInterval) stopEditorSimulation(true);
                isMouseDown = true;
                const rect = canvas.getBoundingClientRect();
                const scale = canvas.width / rect.width;
                const clientX = (e.clientX - rect.left) * scale;
                const clientY = (e.clientY - rect.top) * scale;
                const cellSize = canvas.width / game.grid.length;
                const cellX = Math.floor(clientX / cellSize);
                const cellY = Math.floor(clientY / cellSize);

                if (activeEditorTool === 'rect') {
                    rectDragStart = { x: cellX, y: cellY };
                } else {
                    applyBrushAt(cellX, cellY);
                }
            });

            window.addEventListener('mouseup', (e) => {
                if (!game.isEditorMode) {
                    isMouseDown = false;
                    return;
                }
                if (isMouseDown && activeEditorTool === 'rect' && rectDragStart) {
                    const rect = canvas.getBoundingClientRect();
                    const scale = canvas.width / rect.width;
                    const clientX = (e.clientX - rect.left) * scale;
                    const clientY = (e.clientY - rect.top) * scale;
                    const cellSize = canvas.width / game.grid.length;
                    const endX = Math.floor(clientX / cellSize);
                    const endY = Math.floor(clientY / cellSize);

                    const minX = Math.max(1, Math.min(rectDragStart.x, endX));
                    const maxX = Math.min(game.grid.length - 2, Math.max(rectDragStart.x, endX));
                    const minY = Math.max(1, Math.min(rectDragStart.y, endY));
                    const maxY = Math.min(game.grid.length - 2, Math.max(rectDragStart.y, endY));

                    for (let r = minY; r <= maxY; r++) {
                        for (let c = minX; c <= maxX; c++) {
                            applyBrushAt(c, r);
                        }
                    }
                    rectDragStart = null;
                }
                isMouseDown = false;
            });

            canvas.addEventListener('mouseleave', () => { game.hoverTile = { x: -1, y: -1 }; });

            // HTML5 Drag & Drop Support (Drop Hostiles/Blocks/Tiles directly from palette)
            canvas.addEventListener('dragover', (e) => {
                if (!game.isEditorMode) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                const rect = canvas.getBoundingClientRect();
                const scale = canvas.width / rect.width;
                const clientX = (e.clientX - rect.left) * scale;
                const clientY = (e.clientY - rect.top) * scale;
                const cellSize = canvas.width / game.grid.length;
                game.hoverTile = { x: Math.floor(clientX / cellSize), y: Math.floor(clientY / cellSize) };
            });

            canvas.addEventListener('dragleave', () => {
                if (!game.isEditorMode) return;
                game.hoverTile = { x: -1, y: -1 };
            });

            canvas.addEventListener('drop', (e) => {
                if (!game.isEditorMode) return;
                e.preventDefault();
                const rect = canvas.getBoundingClientRect();
                const scale = canvas.width / rect.width;
                const clientX = (e.clientX - rect.left) * scale;
                const clientY = (e.clientY - rect.top) * scale;
                const cellSize = canvas.width / game.grid.length;
                const cellX = Math.floor(clientX / cellSize);
                const cellY = Math.floor(clientY / cellSize);

                try {
                    const raw = e.dataTransfer.getData('text/plain');
                    if (raw) {
                        const item = JSON.parse(raw);
                        if (item && item.type) {
                            activeBrush = item;
                            if (labelBrushDesc) labelBrushDesc.innerText = item.desc || item.name;
                        }
                    }
                } catch (err) { }

                applyBrushAt(cellX, cellY);
                updatePaletteUI();
                if (audio && audio.playPowerUp) audio.playPowerUp();
            });

            // Mathematical Solvability Check in Editor
            document.getElementById('btn-editor-verify-math').onclick = async () => {
                stopEditorSimulation(true);
                const stageData = {
                    grid: game.grid.map(r => [...r]),
                    lolo: { x: game.lolo.x, y: game.lolo.y, ammo: game.lolo.ammo || 0 },
                    blocks: game.blocks.map(b => ({ x: b.x, y: b.y, type: b.type || BLOCK_ALLOY, dir: b.dir })),
                    enemies: game.enemies.map(e => ({ type: e.type, x: e.x, y: e.y, dir: e.dir || 'down', dirs: e.dirs, axis: e.axis, range: e.range }))
                };
                const statEl = document.getElementById('editor-telemetry-solvability');
                if (statEl) statEl.innerText = 'CHECKING...';
                const result = await LoloSolverWorkerClient.solve(stageData, 75000, 'editor_verify');
                currentEditorSolverResult = result;
                if (result && result.solvable) {
                    if (statEl) {
                        statEl.innerText = `BEATABLE (${result.moves}m)`;
                        statEl.className = 'text-emerald-400 font-bold';
                    }
                    alert(`✅ MATHEMATICALLY BEATABLE!\n\n• Optimal Moves: ${result.moves}\n• States Explored: ${result.statesChecked}\n• Path Sequence: ${result.path.slice(0, 15).join(' → ')}${result.path.length > 15 ? '...' : ''}\n\nTip: Click "Simulate Play" or "Simulate" to watch Caine execute this optimal solution path on the canvas!`);
                } else {
                    if (statEl) {
                        statEl.innerText = 'UNSOLVABLE';
                        statEl.className = 'text-red-400 font-bold';
                    }
                    alert(`❌ UNSOLVABLE STAGE DETECTED!\n\nReason: ${(result && result.reason) || 'No valid solution path found'}\n\nTip: Ensure all cores are reachable, blocks can shield line-of-sight laser beams, and the data chest / gateway path is clear.`);
                }
            };

            const copyShareUrl = () => {
                try {
                    const name = (inputCustomName && inputCustomName.value.trim()) || 'Custom Protocol';
                    const token = encodeCaineStageData({
                        name,
                        grid: game.grid,
                        lolo: game.lolo,
                        blocks: game.blocks,
                        enemies: game.enemies
                    });
                    const u = new URL(window.location.href);
                    u.searchParams.delete('stage');
                    u.searchParams.delete('seed');
                    u.searchParams.delete('daily');
                    u.searchParams.set('customData', token);
                    const urlStr = u.toString();
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(urlStr).catch(() => {});
                    }
                    const cs = game.canvas.width / (game.grid.length || GRID_SIZE);
                    if (game.particles) {
                        game.particles.floatingText((game.lolo.renderX + 0.5) * cs, game.lolo.renderY * cs - 10, 'SHARE URL COPIED!', '#00f0ff');
                    }
                    if (typeof achievements !== 'undefined' && achievements.showCustomToast) {
                        achievements.showCustomToast('fa-link', 'CHAMBER LINK COPIED', name, 'Paste the URL to share this playable chamber.');
                    }
                } catch (err) {
                    alert('Could not encode share URL: ' + err.message);
                }
            };
            ['btn-share-stage-url', 'btn-modal-share-url'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.onclick = copyShareUrl;
            });

            // Simulate Play in Editor Buttons
            if (btnEditorSimulateSolution) {
                btnEditorSimulateSolution.onclick = () => simulateEditorSolution();
            }
            if (btnEditorSimAction) {
                btnEditorSimAction.onclick = () => simulateEditorSolution();
            }

            // Playtest Custom Stage
            document.getElementById('btn-editor-test').onclick = () => {
                stopEditorSimulation(true);
                game.isEditorMode = false;
                panelEditor.classList.add('hidden');
                game.currentMode = 'random';
                game.activeLevelData = {
                    grid: game.grid.map(row => [...row]),
                    lolo: { ...game.lolo },
                    blocks: game.blocks.map(b => ({ ...b })),
                    enemies: game.enemies.map(e => ({ ...e }))
                };
                game.initLevelFromData(game.activeLevelData);
            };

            // Chamber Vault Save & Load: Curated AAA Masterclass Custom Stages
            const VAULT_STORAGE_KEY = 'lolo_cyber_vault_stages';
            const selectCustomLevels = document.getElementById('select-custom-levels');
            const inputCustomName = document.getElementById('input-custom-name');
            const vaultCountBadge = document.getElementById('vault-count-badge');

            function createCuratedMasterGrid(size) {
                const grid = Array(size).fill(0).map(() => Array(size).fill(TILE_FLOOR));
                for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (r === 0 || r === size - 1 || c === 0 || c === size - 1) grid[r][c] = TILE_WALL;
                const midX = Math.floor(size / 2);
                grid[0][midX] = TILE_DOOR_CLOSED; grid[2][midX] = TILE_CHEST_CLOSED;
                grid[1][midX - 1] = TILE_WALL; grid[1][midX + 1] = TILE_WALL;
                return { grid, midX };
            }

            function getCuratedAaaStages() {
                const stages = [];
                // 1. [AAA] Gorgon Crossfire Labyrinth (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[4][2] = TILE_TREE; grid[4][8] = TILE_TREE; grid[4][4] = TILE_TREE; grid[4][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART; grid[7][2] = TILE_HEART_AMMO; grid[7][8] = TILE_HEART_AMMO;
                    stages.push({
                        name: '[AAA] Gorgon Crossfire Labyrinth', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 3, y: 6, type: 'alloy' }, { x: 7, y: 6, type: 'alloy' }],
                        enemies: [{ type: 'medusa', x: 3, y: 4 }, { type: 'medusa', x: 7, y: 4 }, { type: 'snake', x: 5, y: 6, dir: 'down' }]
                    });
                }
                // 2. [AAA] Heavy Sokoban Terminal (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[3][4] = TILE_TREE; grid[3][6] = TILE_TREE; grid[7][4] = TILE_TREE; grid[7][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART;
                    stages.push({
                        name: '[AAA] Heavy Sokoban Terminal', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 4, y: 5, type: 'alloy' }, { x: 6, y: 5, type: 'alloy' }, { x: 5, y: 6, type: 'heavy' }],
                        enemies: [{ type: 'turret', x: 2, y: 4, dirs: ['right'], dir: 'right' }, { type: 'skull', x: 8, y: 4 }, { type: 'snake', x: 5, y: 7, dir: 'up' }]
                    });
                }
                // 3. [AAA] Laser Prism Pinball (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[3][3] = TILE_TREE; grid[3][7] = TILE_TREE; grid[7][3] = TILE_TREE; grid[7][7] = TILE_TREE;
                    grid[2][2] = TILE_HEART_AMMO; grid[2][8] = TILE_HEART; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    stages.push({
                        name: '[AAA] Laser Prism Pinball', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 4, y: 5, type: 'reflector', dir: 'up_right' }, { x: 6, y: 5, type: 'alloy' }],
                        enemies: [{ type: 'turret', x: 2, y: 5, dirs: ['right'], dir: 'right' }, { type: 'snake', x: 5, y: 7, dir: 'up' }]
                    });
                }
                // 4. [AAA] Molten Magma Ferry (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[5][2] = TILE_TREE; grid[5][8] = TILE_TREE;
                    for (let c = 3; c <= 7; c++) grid[5][c] = (c === midX) ? TILE_FLOOR : TILE_LAVA;
                    grid[3][3] = TILE_HEART; grid[3][7] = TILE_HEART; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART_AMMO;
                    stages.push({
                        name: '[AAA] Molten Magma Ferry', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 4, y: 6, type: 'alloy' }, { x: 6, y: 6, type: 'alloy' }],
                        enemies: [{ type: 'turret', x: 2, y: 3, dirs: ['down'], dir: 'down' }, { type: 'turret', x: 8, y: 3, dirs: ['down'], dir: 'down' }, { type: 'snake', x: midX, y: 7, dir: 'up' }]
                    });
                }
                // 5. [AAA] Vector Matrix Hub (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[5][4] = TILE_ONE_WAY_RIGHT; grid[5][6] = TILE_ONE_WAY_LEFT;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART;
                    stages.push({
                        name: '[AAA] Vector Matrix Hub', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 4, y: 6, type: 'alloy' }, { x: 6, y: 6, type: 'alloy' }, { x: 5, y: 4, type: 'alloy' }],
                        enemies: [{ type: 'turret', x: 5, y: 3, dirs: ['down'], dir: 'down' }, { type: 'skull', x: 2, y: 4 }, { type: 'skull', x: 8, y: 4 }, { type: 'snake', x: 5, y: 7, dir: 'up' }]
                    });
                }
                // 6. [AAA] Demolition Blast Nexus (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[4][3] = TILE_CRACKED_WALL; grid[4][7] = TILE_CRACKED_WALL;
                    grid[2][3] = TILE_HEART; grid[2][7] = TILE_HEART; grid[8][2] = TILE_HEART_AMMO; grid[8][8] = TILE_HEART_AMMO;
                    stages.push({
                        name: '[AAA] Demolition Blast Nexus', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 3, y: 6, type: 'bomb' }, { x: 7, y: 6, type: 'bomb' }, { x: 5, y: 7, type: 'alloy' }],
                        enemies: [{ type: 'gol', x: 2, y: 4, dir: 'right', dirs: ['right'] }, { type: 'gol', x: 8, y: 4, dir: 'left', dirs: ['left'] }, { type: 'snake', x: 5, y: 6, dir: 'down' }]
                    });
                }
                // 7. [AAA] Moby Vortex Channel (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    for (let c = 3; c <= 7; c++) grid[5][c] = TILE_WATER;
                    grid[3][3] = TILE_HEART; grid[3][7] = TILE_HEART; grid[7][3] = TILE_HEART_AMMO; grid[7][7] = TILE_HEART;
                    stages.push({
                        name: '[AAA] Moby Vortex Channel', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 4, y: 7, type: 'alloy' }, { x: 6, y: 7, type: 'alloy' }, { x: 5, y: 4, type: 'alloy' }],
                        enemies: [{ type: 'moby', x: 2, y: 5, dir: 'right' }, { type: 'turret', x: 8, y: 3, dirs: ['down'], dir: 'down' }, { type: 'snake', x: 5, y: 7, dir: 'up' }]
                    });
                }
                // 8. [AAA] Leeper Slumber Chokepoint (11x11)
                {
                    const { grid, midX } = createCuratedMasterGrid(11);
                    grid[4][3] = TILE_TREE; grid[4][7] = TILE_TREE; grid[6][4] = TILE_TREE; grid[6][6] = TILE_TREE;
                    grid[2][2] = TILE_HEART; grid[2][8] = TILE_HEART_AMMO; grid[8][2] = TILE_HEART; grid[8][8] = TILE_HEART_AMMO;
                    stages.push({
                        name: '[AAA] Leeper Slumber Chokepoint', gridSize: 11, grid,
                        lolo: { x: midX, y: 9 },
                        blocks: [{ x: 5, y: 7, type: 'alloy' }, { x: 4, y: 7, type: 'alloy' }, { x: 6, y: 7, type: 'alloy' }],
                        enemies: [{ type: 'medusa', x: 5, y: 4 }, { type: 'leeper', x: 3, y: 6 }, { type: 'snake', x: 7, y: 6, dir: 'left' }]
                    });
                }
                return stages;
            }

            function refreshVaultSelect() {
                if (!selectCustomLevels) return;
                selectCustomLevels.innerHTML = '';
                let saved = [];
                try {
                    saved = JSON.parse(localStorage.getItem(VAULT_STORAGE_KEY) || 'null');
                } catch (e) {
                    saved = null;
                }

                if (!saved || !Array.isArray(saved) || saved.length === 0) {
                    saved = getCuratedAaaStages();
                    try {
                        localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(saved));
                    } catch (e) {}
                }

                if (vaultCountBadge) {
                    vaultCountBadge.innerText = `${saved.length} stages`;
                }

                saved.forEach((stg, idx) => {
                    const opt = document.createElement('option');
                    opt.value = idx;
                    const isAaa = (stg.name || '').includes('[AAA]');
                    opt.textContent = `${isAaa ? '⭐ ' : ''}${stg.name || `Stage ${idx + 1}`} (${stg.gridSize || stg.grid?.length || 11}x${stg.gridSize || stg.grid?.length || 11})`;
                    selectCustomLevels.appendChild(opt);
                });
            }

            refreshVaultSelect();

            const btnRestoreVaultDefaults = document.getElementById('btn-restore-vault-defaults');
            if (btnRestoreVaultDefaults) {
                btnRestoreVaultDefaults.onclick = () => {
                    if (confirm('🔄 RESTORE AAA MASTER STAGES?\n\nThis will reload the 8 curated AAA Masterclass custom stages into your Chamber Vault.')) {
                        localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(getCuratedAaaStages()));
                        refreshVaultSelect();
                        if (typeof audio !== 'undefined' && audio.playPowerUp) audio.playPowerUp();
                        if (typeof achievements !== 'undefined' && achievements.showCustomToast) {
                            achievements.showCustomToast('fa-vault', 'VAULT RESTORED', 'AAA Master Stages', '8 curated custom puzzle stages restored to vault.');
                        }
                    }
                };
            }

            const btnSaveCustom = document.getElementById('btn-editor-save-custom');
            if (btnSaveCustom) {
                btnSaveCustom.onclick = () => {
                    stopEditorSimulation(true);
                    const name = (inputCustomName && inputCustomName.value.trim()) || `Custom Protocol ${Date.now().toString().slice(-4)}`;
                    const customStage = {
                        name: name,
                        gridSize: game.grid.length,
                        grid: game.grid.map(row => [...row]),
                        lolo: { ...game.lolo },
                        blocks: game.blocks.map(b => ({ ...b })),
                        enemies: game.enemies.map(e => ({ ...e }))
                    };

                    let saved = [];
                    try {
                        saved = JSON.parse(localStorage.getItem(VAULT_STORAGE_KEY) || '[]');
                    } catch (e) {
                        saved = [];
                    }
                    if (!Array.isArray(saved)) saved = [];
                    saved.push(customStage);
                    try {
                        localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(saved));
                    } catch (e) {
                        alert('Could not save stage: browser storage is full or unavailable.');
                        return;
                    }
                    refreshVaultSelect();
                    const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                    game.particles.floatingText((game.lolo.renderX + 0.5) * cellSize, game.lolo.renderY * cellSize - 10, 'STAGE SAVED', '#10b981');
                    if (typeof achievements !== 'undefined' && achievements) {
                        achievements.unlock('level_architect');
                    }
                    audio.playPowerUp();
                };
            }

            const btnLoadCustom = document.getElementById('btn-load-custom');
            if (btnLoadCustom) {
                btnLoadCustom.onclick = () => {
                    stopEditorSimulation(true);
                    let saved = [];
                    try {
                        saved = JSON.parse(localStorage.getItem(VAULT_STORAGE_KEY) || '[]');
                    } catch (e) {
                        saved = [];
                    }
                    const selectedIdx = selectCustomLevels ? parseInt(selectCustomLevels.value, 10) : NaN;
                    if (isNaN(selectedIdx) || !saved[selectedIdx]) {
                        alert('Please select a valid custom stage from the Vault.');
                        return;
                    }
                    const stage = saved[selectedIdx];
                    setGridSize(stage.gridSize || stage.grid.length || 11);
                    game.grid = stage.grid.map(row => [...row]);
                    game.lolo = { ...stage.lolo, renderX: stage.lolo.x, renderY: stage.lolo.y, dir: 'down', ammo: 0 };
                    game.blocks = (stage.blocks || []).map(b => ({ ...b, renderX: b.x, renderY: b.y }));
                    game.enemies = (stage.enemies || []).map(e => ({ ...e, renderX: e.x, renderY: e.y, isEgg: false, eggTimer: 0, isVaporized: false, respawnTimer: 0, originX: e.x, originY: e.y }));
                    game.updateHUD();
                    updateEditorTelemetry();
                    const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                    game.particles.floatingText((game.lolo.renderX + 0.5) * cellSize, game.lolo.renderY * cellSize - 10, 'STAGE LOADED', '#00f0ff');
                    audio.playPowerUp();
                };
            }

            const btnDeleteCustom = document.getElementById('btn-delete-custom');
            if (btnDeleteCustom) {
                btnDeleteCustom.onclick = () => {
                    stopEditorSimulation(true);
                    let saved = [];
                    try {
                        saved = JSON.parse(localStorage.getItem(VAULT_STORAGE_KEY) || '[]');
                    } catch (e) {
                        saved = [];
                    }
                    const selectedIdx = selectCustomLevels ? parseInt(selectCustomLevels.value, 10) : NaN;
                    if (isNaN(selectedIdx) || !saved[selectedIdx]) {
                        alert('Please select a valid custom stage to delete.');
                        return;
                    }
                    const stageToDelete = saved[selectedIdx];
                    const stageName = stageToDelete.name || `Stage ${selectedIdx + 1}`;
                    if (confirm(`🗑️ DELETE CUSTOM PROTOCOL?\n\nAre you sure you want to permanently delete "${stageName}" from your Chamber Vault?`)) {
                        saved.splice(selectedIdx, 1);
                        localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(saved));
                        refreshVaultSelect();
                        const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                        game.particles.floatingText((game.lolo.renderX + 0.5) * cellSize, game.lolo.renderY * cellSize - 10, 'STAGE DELETED', '#ef4444');
                        audio.playHit();
                    }
                };
            }

            // JSON Import/Export Modal Logic
            const modalJson = document.getElementById('modal-editor-json');
            const textareaJson = document.getElementById('textarea-stage-json') || document.getElementById('textarea-editor-json');
            const btnOpenJson = document.getElementById('btn-editor-json-modal');
            const btnCloseJson = document.getElementById('btn-close-json-modal');
            const btnCopyJson = document.getElementById('btn-json-copy');
            const btnApplyJson = document.getElementById('btn-json-import') || document.getElementById('btn-json-apply');

            if (btnOpenJson && modalJson && textareaJson) {
                btnOpenJson.onclick = () => {
                    const currentStageData = {
                        name: (inputCustomName && inputCustomName.value.trim()) || 'Custom Protocol',
                        gridSize: game.grid.length,
                        grid: game.grid.map(row => [...row]),
                        lolo: { x: game.lolo.x, y: game.lolo.y },
                        blocks: game.blocks.map(b => ({ x: b.x, y: b.y, type: b.type || BLOCK_ALLOY, dir: b.dir })),
                        enemies: game.enemies.map(e => ({ type: e.type, x: e.x, y: e.y, dir: e.dir, dirs: e.dirs }))
                    };
                    textareaJson.value = JSON.stringify(currentStageData, null, 2);
                    showModal(modalJson);
                };
            }

            if (btnCloseJson && modalJson) {
                btnCloseJson.onclick = () => hideModal(modalJson);
            }

            if (btnCopyJson && textareaJson) {
                btnCopyJson.onclick = () => {
                    textareaJson.select();
                    navigator.clipboard.writeText(textareaJson.value).then(() => {
                        btnCopyJson.innerHTML = '<i class="fa-solid fa-check text-emerald-400"></i> Copied!';
                        setTimeout(() => {
                            btnCopyJson.innerHTML = '<i class="fa-solid fa-copy"></i> Copy JSON';
                        }, 2000);
                    });
                };
            }

            if (btnApplyJson && textareaJson) {
                btnApplyJson.onclick = () => {
                    try {
                        const parsed = JSON.parse(textareaJson.value);
                        if (!parsed.grid || !parsed.lolo) {
                            alert('Invalid Stage JSON: Must contain "grid" and "lolo" objects.');
                            return;
                        }
                        const gridN = Array.isArray(parsed.grid) ? parsed.grid.length : 0;
                        if (gridN < 9 || gridN > 31 || !parsed.grid.every(r => Array.isArray(r) && r.length === gridN)) {
                            alert('Invalid Stage JSON: "grid" must be a square 2D array (9x9 up to 31x31).');
                            return;
                        }
                        const inRange = (v) => Number.isInteger(v) && v >= 0 && v < gridN;
                        if (!parsed.lolo || !inRange(parsed.lolo.x) || !inRange(parsed.lolo.y)) {
                            alert('Invalid Stage JSON: "lolo" must have integer x/y inside the grid.');
                            return;
                        }
                        const badEntity = [...(parsed.blocks || []), ...(parsed.enemies || [])].some(o => !o || !inRange(o.x) || !inRange(o.y));
                        if (badEntity) {
                            alert('Invalid Stage JSON: every block and enemy needs integer x/y inside the grid.');
                            return;
                        }
                        const newSize = gridN;
                        setGridSize(newSize);
                        game.grid = parsed.grid.map(row => [...row]);
                        game.lolo = { ...parsed.lolo, renderX: parsed.lolo.x, renderY: parsed.lolo.y, dir: 'down', ammo: 0 };
                        game.blocks = (parsed.blocks || []).map(b => ({ ...b, renderX: b.x, renderY: b.y }));
                        game.enemies = (parsed.enemies || []).map(e => ({
                            ...e,
                            renderX: e.x,
                            renderY: e.y,
                            isEgg: false,
                            eggTimer: 0,
                            isVaporized: false,
                            respawnTimer: 0,
                            originX: e.x,
                            originY: e.y
                        }));
                        if (inputCustomName && parsed.name) inputCustomName.value = parsed.name;
                        updateEditorTelemetry();
                        hideModal(modalJson);
                        const cellSize = game.canvas.width / (game.grid.length || GRID_SIZE);
                        game.particles.floatingText((game.lolo.renderX + 0.5) * cellSize, game.lolo.renderY * cellSize - 10, 'JSON LOADED', '#00f0ff');
                        audio.playPowerUp();
                    } catch (err) {
                        alert(`JSON Syntax Error: ${err.message}`);
                    }
                };
            }

            // Open/Close Editor
            const btnEditorToggle = document.getElementById('btn-editor-toggle');
            const syncEditorButtonHighlight = (active) => {
                if (!btnEditorToggle) return;
                btnEditorToggle.classList.toggle('ring-2', !!active);
                btnEditorToggle.classList.toggle('ring-cyan-400', !!active);
                btnEditorToggle.classList.toggle('bg-cyan-950/90', !!active);
            };
            btnEditorToggle.onclick = (e) => {
                stopEditorSimulation(true);
                game.isEditorMode = !game.isEditorMode;
                panelEditor.classList.toggle('hidden', !game.isEditorMode);
                syncEditorButtonHighlight(game.isEditorMode);
                if (game.isEditorMode) {
                    if (window.__gmGamePaused && window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === 'function') {
                        window.CodecaineGameMaster.startGame();
                    }
                    if (game.ghost && game.ghost.active) game.ghost.stop();
                    updatePaletteUI();
                    syncDirectionToggles();
                    updateEditorTelemetry();
                }
                blurButtonEvent(e);
            };

            document.getElementById('btn-close-editor').onclick = () => {
                stopEditorSimulation(true);
                game.isEditorMode = false;
                panelEditor.classList.add('hidden');
                syncEditorButtonHighlight(false);
            };

            updatePaletteUI();
            syncDirectionToggles();

            // URL Param Seed, Stage & Challenge Auto-Loader
            try {
                if (typeof window !== 'undefined' && window.location && window.location.search) {
                    const params = new URLSearchParams(window.location.search);
                    const urlStage = parseInt(params.get('stage'), 10);
                    const urlView = params.get('view');
                    const urlSeed = params.get('seed');
                    const urlUnlock = params.get('unlock');
                    const urlDiff = params.get('diff') || 'medium';
                    const urlGrid = parseInt(params.get('grid'), 10) || 11;
                    const urlDaily = params.get('daily');
                    const urlCustomData = params.get('customData');

                    if (urlUnlock) {
                        game.unlockedLevel = 100;
                        if (typeof render100Grid === 'function') render100Grid();
                    }
                    if (urlCustomData) {
                        try {
                            const sharedLvl = decodeCaineStageData(urlCustomData);
                            game.currentMode = MODE_RANDOM;
                            game.activeLevelData = sharedLvl;
                            game.initLevelFromData(sharedLvl);
                            const cs = game.canvas.width / (game.grid.length || GRID_SIZE);
                            if (game.particles) {
                                game.particles.floatingText(game.canvas.width / 2, 45, 'SHARED CHAMBER LOADED', '#00f0ff');
                            }
                        } catch (cdErr) {
                            console.warn('Invalid customData param:', cdErr);
                        }
                    } else if (urlDaily || urlView === 'daily') {
                        game.loadDailyLevel();
                    } else if (urlStage >= 1 && urlStage <= 100) {
                        game.unlockedLevel = Math.max(game.unlockedLevel || 1, urlStage);
                        game.loadLevel(urlStage - 1);
                    } else if (urlSeed) {
                        const generatedLevel = LoloRandomGenerator.generate(urlDiff, urlSeed, urlGrid);
                        if (generatedLevel) {
                            game.loadRandomLevel(urlDiff, urlSeed, generatedLevel);
                        }
                    }
                    if (urlView === 'editor') {
                        game.isEditorMode = true;
                        panelEditor.classList.remove('hidden');
                        updatePaletteUI();
                        syncDirectionToggles();
                        updateEditorTelemetry();

                        const urlCustom = params.get('custom') || params.get('loadCustom');
                        if (urlCustom !== null && urlCustom !== undefined) {
                            const customIdx = parseInt(urlCustom, 10);
                            if (selectCustomLevels && !isNaN(customIdx)) {
                                selectCustomLevels.value = customIdx;
                                const btnLoad = document.getElementById('btn-load-custom');
                                if (btnLoad) btnLoad.click();
                            }
                        }
                    } else if (urlView === 'levels') {
                        showModal(modalLevels);
                    } else if (urlView === 'random') {
                        generateAndDisplayLevel(true);
                        renderSeedHistoryUI();
                        showModal(modalRandom);
                    } else if (urlView === 'achievements') {
                        showModal(modalAchievements);
                        achievements.renderGrid();
                    }

                    const urlManual = params.get('manual') || params.get('instructions') || params.get('help');
                    if (urlManual === '1' || urlManual === 'true') {
                        const tabIdx = parseInt(params.get('tab') || '0', 10);
                        setTimeout(() => {
                            if (typeof window.openFieldManual === 'function') window.openFieldManual(tabIdx);
                            else showModal('modal-instructions');
                        }, 200);
                    }

                    const urlHover = params.get('hover');
                    if (urlHover) {
                        setTimeout(() => {
                            const el = document.getElementById(urlHover);
                            if (el && window.cyberTooltip) {
                                window.cyberTooltip.show(el);
                            }
                        }, 400);
                    }

                    const urlGhost = params.get('ghost');
                    if (urlGhost === '1' || urlGhost === 'true') {
                        setTimeout(() => {
                            if (game.ghost && !game.ghost.active) {
                                game.ghost.toggle(game);
                            }
                        }, 500);
                    }
                    const urlWave = params.get('wave');
                    if (urlWave === '1' || urlWave === 'true') {
                        setTimeout(() => {
                            if (game.fluid) {
                                game.fluid.disturb(3, 4, 3.5, 4.0);
                                game.fluid.disturb(7, 7, 2.5, 3.0);
                            }
                        }, 500);
                    }
                }
            } catch (e) {
                console.warn('URL param parse error:', e);
            }

            // Start Animation Frame Loop
            function gameLoop() {
                try {
                    game.updateAndRender();
                } catch (err) {
                    console.error('Render loop exception:', err);
                }
                requestAnimationFrame(gameLoop);
            }

            requestAnimationFrame(gameLoop);
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', bootCyberGame, { once: true });
        } else {
            bootCyberGame();
        }

(function() {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.CodecaineGameMaster) return;

    var STORAGE_KEY = "codecaine_gm_fx_config_v1";
    var state = {
      shader: "cyber_bloom",
      particles: true,
      shake: true,
      callouts: true,
      comboCount: 0,
      lastScoreTime: 0,
      fps: 60
    };

    try {
      var saved = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.shader === "string") state.shader = parsed.shader;
          if (typeof parsed.particles === "boolean") state.particles = parsed.particles;
          if (typeof parsed.shake === "boolean") state.shake = parsed.shake;
        }
      }
    } catch (_) {}

    function saveConfig() {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
            shader: state.shader,
            particles: state.particles,
            shake: state.shake
          }));
        }
      } catch (_) {}
    }

    var particles = [];
    var shockwaves = [];
    var ambientDust = [];
    var canvas = null;
    var ctx = null;
    var calloutsEl = null;
    var fpsBadgeEl = null;
    var startGateEl = null;
    var pauseBtnEl = null;

    function isStartGateApplicable() {
      if (window.__gmStartGateDisabled) return false;
      var title = (document && document.title) || "";
      if (/universal calculator|interval timer|cyberpaint/i.test(title)) return false;
      return true;
    }

    function syncPauseUi() {
      var paused = !!window.__gmGamePaused;
      if (pauseBtnEl) {
        pauseBtnEl.textContent = paused ? "▶ RESUME" : "⏸ PAUSE";
      }
      if (startGateEl) {
        startGateEl.hidden = !paused;
        if (document.documentElement) {
          if (paused) {
            document.documentElement.setAttribute("data-gm-start-open", "true");
          } else {
            document.documentElement.removeAttribute("data-gm-start-open");
          }
        }
        var playBtn = document.getElementById("gm-start-play-btn");
        var badgeTxt = document.getElementById("gm-start-badge-text");
        if (playBtn) {
          playBtn.textContent = window.__gmGameStarted
            ? "▶ RESUME GAME [SPACE / ENTER]"
            : "▶ START GAME NOW [SPACE / ENTER]";
        }
        var isDemo = /[?&](demo|screenshot)=1\b/i.test((window.location && window.location.search) || "");
        if (badgeTxt) {
          badgeTxt.textContent = window.__gmGameStarted
            ? "ARCADE ENGINE PAUSED // STANDBY"
            : (isDemo ? "CYBERSTUDIO ARCADE // READY PLAYER ONE" : "CODECAINE ARCADE // READY PLAYER ONE");
        }
      }
    }

    function startGame() {
      var wasFirstStart = !window.__gmGameStarted;
      if (typeof window.__gmSetPaused === "function") {
        window.__gmSetPaused(false);
      } else {
        window.__gmGamePaused = false;
        window.__gmGameStarted = true;
      }
      syncPauseUi();
      if (wasFirstStart) {
        try {
          var innerBtn = document.querySelector(
            "#overlay:not(.hidden) #btnOverlayAction, #startOverlay:not(.hidden) button, #start-screen:not(.hidden) button, #start-overlay:not(.hidden) #start-btn, #overlayMenu:not(.hidden) button, #gameOverlay:not(.hidden) #startBtn, #gameOverlay:not(.hidden) #startMatchBtn"
          );
          if (innerBtn && typeof innerBtn.click === "function") {
            innerBtn.click();
          }
        } catch (_) {}
        var w = window.innerWidth || 800;
        var h = window.innerHeight || 600;
        spawnBurst(w * 0.5, h * 0.5, "#00ff88", 22);
        spawnFloatingCallout("⚡ GAME ON! GOOD LUCK! ⚡", w * 0.5, h * 0.36, "#00ff88");
      }
      try { window.focus(); } catch (_) {}
    }

    function pauseGame() {
      if (!isStartGateApplicable()) return;
      if (typeof window.__gmSetPaused === "function") {
        window.__gmSetPaused(true);
      } else {
        window.__gmGamePaused = true;
      }
      syncPauseUi();
    }

    function togglePause() {
      if (window.__gmGamePaused) {
        startGame();
      } else {
        pauseGame();
      }
    }

    function applyShader(shaderId) {
      state.shader = shaderId || "cyber_bloom";
      var crtMap = {
        cyber_bloom: "arcade-neon",
        crt_arcade: "crt-heavy",
        synthwave: "synthwave",
        matrix: "matrix",
        golden_vip: "amber",
        clean: "off"
      };
      if (typeof window.applyCrtMode === "function" && crtMap[state.shader]) {
        window.applyCrtMode(crtMap[state.shader], false);
      } else if (document.documentElement) {
        document.documentElement.setAttribute("data-gm-shader", state.shader);
      }
      if (document. querySelectorAll) {
        var btns = document.querySelectorAll(".gm-fx-btn[data-gm-preset]");
        for (var i = 0; i < btns.length; i++) {
          var b = btns[i];
          var isMatch = b.getAttribute("data-gm-preset") === state.shader;
          if (b.classList) b.classList.toggle("active", isMatch);
        }
      }
      saveConfig();
    }

    function spawnBurst(x, y, color, count) {
      if (!state.particles || !ctx) return;
      var n = count || 18;
      var palette = [color || "#00f3ff", "#ff007f", "#ffd700", "#00ff88", "#a855f7"];
      for (var i = 0; i < n; i++) {
        var angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.35;
        var speed = 1.6 + Math.random() * 5.2;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          size: 1.8 + Math.random() * 3.0,
          alpha: 1,
          decay: 0.022 + Math.random() * 0.02,
          color: color || palette[i % palette.length]
        });
      }
      if (typeof window.__kickGmFxCanvas === 'function') window.__kickGmFxCanvas();
      shockwaves.push({
        x: x,
        y: y,
        radius: 4,
        maxRadius: 54 + Math.random() * 28,
        alpha: 0.78,
        color: color || "#00f3ff"
      });
    }

    function spawnFloatingCallout(text, x, y, color) {
      if (!state.callouts || !calloutsEl || !document.createElement) return;
      var el = document.createElement("div");
      el.className = "gm-floating-callout";
      el.textContent = text;
      el.style.left = Math.round(x) + "px";
      el.style.top = Math.round(y) + "px";
      if (color) {
        el.style.color = color;
        el.style.filter = "drop-shadow(0 0 10px " + color + ")";
      }
      calloutsEl.appendChild(el);
      setTimeout(function() {
        try {
          if (el && el.parentNode) el.parentNode.removeChild(el);
        } catch (_) {}
      }, 1100);
    }

    function triggerScreenShake(intensity) {
      if (!state.shake || !document.body) return;
      var mag = Math.min(12, Math.max(2, intensity || 5));
      var steps = 5;
      var step = 0;
      var iv = setInterval(function() {
        step++;
        if (!document.body) {
          clearInterval(iv);
          return;
        }
        if (step >= steps) {
          document.body.style.translate = "";
          clearInterval(iv);
        } else {
          var dx = Math.round((Math.random() - 0.5) * mag * 2);
          var dy = Math.round((Math.random() - 0.5) * mag * 2);
          document.body.style.translate = dx + "px " + dy + "px";
        }
      }, 28);
    }

    function triggerVictoryFireworks() {
      var w = window.innerWidth || 800;
      var h = window.innerHeight || 600;
      var colors = ["#00f3ff", "#ff007f", "#ffd700", "#00ff88", "#a855f7"];
      for (var i = 0; i < 5; i++) {
        (function(idx) {
          setTimeout(function() {
            var fx = w * (0.2 + Math.random() * 0.6);
            var fy = h * (0.2 + Math.random() * 0.45);
            spawnBurst(fx, fy, colors[idx % colors.length], 28);
          }, idx * 140);
        })(i);
      }
      spawnFloatingCallout("⚡ ARCADE OVERDRIVE! ⚡", w * 0.5, h * 0.28, "#ffd700");
    }

    function initDom() {
      if (!document.body || document.getElementById("gm-fx-dock")) return;

      applyShader(state.shader);

      var post = document.createElement("div");
      post.id = "gm-fx-postprocess";
      document.body.appendChild(post);

      canvas = document.createElement("canvas");
      canvas.id = "gm-fx-canvas";
      document.body.appendChild(canvas);

      calloutsEl = document.createElement("div");
      calloutsEl.id = "gm-fx-callouts";
      document.body.appendChild(calloutsEl);

      var dock = document.createElement("div");
      dock.id = "gm-fx-dock";
      dock.innerHTML =
        '<div id="gm-fx-panel" hidden>' +
          '<div class="gm-fx-header">' +
            '<span class="gm-fx-title">🕹️ Game Master FX</span>' +
            '<button type="button" class="gm-fx-close" id="gm-fx-close-btn">✕</button>' +
          '</div>' +
          '<div class="gm-fx-shader-grid">' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="cyber_bloom"><span>⚡ Cyber Bloom</span></button>' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="crt_arcade"><span>📺 CRT 1984</span></button>' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="synthwave"><span>🌆 Synthwave</span></button>' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="matrix"><span>🟢 Matrix Grid</span></button>' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="golden_vip"><span>👑 Golden VIP</span></button>' +
            '<button type="button" class="gm-fx-btn" data-gm-preset="clean"><span>🎯 Esports Raw</span></button>' +
          '</div>' +
          '<div class="gm-fx-actions">' +
            '<button type="button" class="gm-fx-action-btn active" id="gm-fx-particles-btn">✨ Sparks: ON</button>' +
            '<button type="button" class="gm-fx-action-btn active" id="gm-fx-shake-btn">💥 Shake: ON</button>' +
            '<button type="button" class="gm-fx-action-btn" id="gm-fx-fireworks-btn">🎆 Pyro</button>' +
          '</div>' +
        '</div>' +
        '<div id="gm-fx-pill-row">' +
          '<a href="/" id="gm-fx-home-pill" data-close-game="true" title="Back to Codecaine File Manager">📁 FILE MANAGER</a>' +
          '<button type="button" id="gm-fx-pause-btn" title="Pause / Resume Game (Alt+P)">⏸ PAUSE</button>' +
          '<button type="button" id="gm-fx-pill" title="Codecaine Game Master FX Suite (Alt+G)">' +
            '<span>🕹️ FX</span>' +
            '<span id="gm-fx-fps-badge">60 FPS</span>' +
          '</button>' +
        '</div>';

      /* Floating duplicate #gm-fx-dock omitted; controls live in header & AV popover */
      fpsBadgeEl = document.getElementById("gm-fx-fps-badge");
      pauseBtnEl = document.getElementById("gm-fx-pause-btn");
      applyShader(state.shader);

      if (pauseBtnEl) {
        if (!isStartGateApplicable()) {
          pauseBtnEl.style.display = "none";
        } else {
          pauseBtnEl.addEventListener("click", function(e) {
            e.stopPropagation();
            togglePause();
          });
        }
      }

      // Build Universal Arcade Start Menu & Ready Gate Overlay
      if (isStartGateApplicable() && !document.getElementById("gm-start-gate-overlay")) {
        var rawTitle = "";
        try {
          var h1 = document.querySelector("h1, .brand-title, .game-title");
          if (h1 && h1.textContent) rawTitle = h1.textContent.trim();
        } catch (_) {}
        var isDemoGate = /[?&](demo|screenshot)=1\b/i.test((window.location && window.location.search) || "");
        if (!rawTitle) {
          rawTitle = (document.title || (isDemoGate ? "CyberStudio Arcade Studio" : "Codecaine Arcade Studio")).split("—")[0].split("|")[0].trim();
        }

        var rawSub = "";
        try {
          var subNode = document.querySelector(".brand-sub, .subtitle, .tagline");
          if (subNode && subNode.textContent) rawSub = subNode.textContent.trim();
        } catch (_) {}
        if (!rawSub) {
          rawSub = "Arcade engine is paused on Frame 0 so the game never starts before you are ready!";
        }

        startGateEl = document.createElement("div");
        startGateEl.id = "gm-start-gate-overlay";
        startGateEl.innerHTML =
          '<div class="gm-start-card">' +
            '<div class="gm-start-badge">' +
              '<span class="gm-start-status-dot"></span>' +
              '<span id="gm-start-badge-text">' + (isDemoGate ? 'CYBERSTUDIO ARCADE // READY PLAYER ONE' : 'CODECAINE ARCADE // READY PLAYER ONE') + '</span>' +
            '</div>' +
            '<h2 class="gm-start-title" id="gm-start-title-text"></h2>' +
            '<p class="gm-start-sub" id="gm-start-sub-text"></p>' +
            '<div class="gm-start-modes-wrap" id="gm-start-modes-wrap" hidden>' +
              '<div class="gm-start-modes-label">🎯 Quick Mode Select</div>' +
              '<div class="gm-start-modes" id="gm-start-modes"></div>' +
            '</div>' +
            '<div class="gm-start-controls">' +
              '<span class="gm-start-ctrl-pill">⌨️ WASD / Arrows</span>' +
              '<span class="gm-start-ctrl-pill">🖱️ Click / Touch Stage</span>' +
              '<span class="gm-start-ctrl-pill">⏸️ Pause Anytime</span>' +
              '<span class="gm-start-ctrl-pill">🎛️ Alt+G Shaders</span>' +
            '</div>' +
            '<div class="gm-start-actions">' +
              '<button type="button" id="gm-start-play-btn">▶ START GAME NOW [SPACE / ENTER]</button>' +
              '<button type="button" id="gm-start-restart-btn" title="Reset / New Run">🔄 NEW RUN</button>' +
              '<a href="/" id="gm-start-home-btn" data-close-game="true" title="' + (isDemoGate ? 'Back to Studio File Manager' : 'Back to Codecaine File Manager') + '">📁 FILE MANAGER</a>' +
            '</div>' +
          '</div>';
        document.body.appendChild(startGateEl);

        var titleEl = document.getElementById("gm-start-title-text");
        var subEl = document.getElementById("gm-start-sub-text");
        if (titleEl) titleEl.textContent = rawTitle;
        if (subEl) subEl.textContent = rawSub;

        // Populate quick mode chips if the game has mode buttons or a mode select
        try {
          var modesWrap = document.getElementById("gm-start-modes-wrap");
          var modesContainer = document.getElementById("gm-start-modes");
          var modeBtns = document.querySelectorAll(".mode-tab, .mode-btn, .mode-pill, button[data-mode]");
          var modeSelect = document.querySelector("select#modeSelect, select#gameMode, select#variantSelect, select#mode-select");
          if (modesContainer && modesWrap) {
            if (modeBtns && modeBtns.length > 1) {
              modesWrap.hidden = false;
              var maxBtns = Math.min(8, modeBtns.length);
              for (var m = 0; m < maxBtns; m++) {
                (function(targetBtn) {
                  var chip = document.createElement("button");
                  chip.type = "button";
                  chip.className = "gm-start-mode-chip" + (targetBtn.classList && targetBtn.classList.contains("active") ? " active" : "");
                  chip.textContent = (targetBtn.textContent || "").trim().slice(0, 26);
                  chip.addEventListener("click", function(ev) {
                    ev.stopPropagation();
                    try { targetBtn.click(); } catch (_) {}
                    var allChips = modesContainer.querySelectorAll(".gm-start-mode-chip");
                    for (var c = 0; c < allChips.length; c++) allChips[c].classList.remove("active");
                    chip.classList.add("active");
                  });
                  modesContainer.appendChild(chip);
                })(modeBtns[m]);
              }
            } else if (modeSelect && modeSelect.options && modeSelect.options.length > 1) {
              modesWrap.hidden = false;
              var maxOpts = Math.min(8, modeSelect.options.length);
              for (var o = 0; o < maxOpts; o++) {
                (function(opt) {
                  var chip = document.createElement("button");
                  chip.type = "button";
                  chip.className = "gm-start-mode-chip" + (modeSelect.value === opt.value ? " active" : "");
                  chip.textContent = (opt.textContent || opt.value || "").trim().slice(0, 26);
                  chip.addEventListener("click", function(ev) {
                    ev.stopPropagation();
                    try {
                      modeSelect.value = opt.value;
                      modeSelect.dispatchEvent(new Event("change", { bubbles: true }));
                    } catch (_) {}
                    var allChips = modesContainer.querySelectorAll(".gm-start-mode-chip");
                    for (var c = 0; c < allChips.length; c++) allChips[c].classList.remove("active");
                    chip.classList.add("active");
                  });
                  modesContainer.appendChild(chip);
                })(modeSelect.options[o]);
              }
            }
          }
        } catch (_) {}

        var startPlayBtn = document.getElementById("gm-start-play-btn");
        var startRestartBtn = document.getElementById("gm-start-restart-btn");
        if (startPlayBtn) {
          startPlayBtn.addEventListener("click", function(e) {
            e.stopPropagation();
            startGame();
          });
        }
        if (startRestartBtn) {
          startRestartBtn.addEventListener("click", function(e) {
            e.stopPropagation();
            try {
              var resetTarget = document.querySelector(
                "#btnReset, #btnNew, #btnNewGame, #newGameBtn, #resetBtn, button[data-action='reset']"
              );
              if (resetTarget && typeof resetTarget.click === "function") {
                resetTarget.click();
              }
            } catch (_) {}
            startGame();
          });
        }
        syncPauseUi();
      }

      var pill = document.getElementById("gm-fx-pill");
      var panel = document.getElementById("gm-fx-panel");
      var closeBtn = document.getElementById("gm-fx-close-btn");
      var partBtn = document.getElementById("gm-fx-particles-btn");
      var shakeBtn = document.getElementById("gm-fx-shake-btn");
      var fwBtn = document.getElementById("gm-fx-fireworks-btn");

      function syncToggleButtons() {
        if (partBtn) {
          partBtn.textContent = state.particles ? "✨ Sparks: ON" : "✨ Sparks: OFF";
          partBtn.classList.toggle("active", state.particles);
        }
        if (shakeBtn) {
          shakeBtn.textContent = state.shake ? "💥 Shake: ON" : "💥 Shake: OFF";
          shakeBtn.classList.toggle("active", state.shake);
        }
      }
      syncToggleButtons();

      if (pill && panel) {
        pill.addEventListener("click", function(e) {
          e.stopPropagation();
          panel.hidden = !panel.hidden;
        });
      }
      if (closeBtn && panel) {
        closeBtn.addEventListener("click", function() {
          panel.hidden = true;
        });
      }
      if (partBtn) {
        partBtn.addEventListener("click", function() {
          state.particles = !state.particles;
          syncToggleButtons();
          saveConfig();
        });
      }
      if (shakeBtn) {
        shakeBtn.addEventListener("click", function() {
          state.shake = !state.shake;
          syncToggleButtons();
          saveConfig();
          if (state.shake) triggerScreenShake(5);
        });
      }
      if (fwBtn) {
        fwBtn.addEventListener("click", function() {
          triggerVictoryFireworks();
        });
      }

      var presetBtns = dock.querySelectorAll(".gm-fx-btn[data-gm-preset]");
      for (var i = 0; i < presetBtns.length; i++) {
        (function(btn) {
          btn.addEventListener("click", function() {
            var preset = btn.getAttribute("data-gm-preset");
            if (preset) applyShader(preset);
          });
        })(presetBtns[i]);
      }

      try {
        var ua = (window.navigator && window.navigator.userAgent) || "";
        if (canvas && typeof canvas.getContext === "function" && !/jsdom/i.test(ua)) {
          ctx = canvas.getContext("2d");
        }
      } catch (_) {
        ctx = null;
      }

      if (ctx) {
        var resizeCanvas = function() {
          if (!canvas) return;
          canvas.width = window.innerWidth || 1024;
          canvas.height = window.innerHeight || 768;
        };
        resizeCanvas();
        window.addEventListener("resize", resizeCanvas);

        for (var d = 0; d < 28; d++) {
          ambientDust.push({
            x: Math.random() * (canvas.width || 1024),
            y: Math.random() * (canvas.height || 768),
            vy: -0.18 - Math.random() * 0.35,
            vx: (Math.random() - 0.5) * 0.25,
            size: 1 + Math.random() * 1.8,
            alpha: 0.15 + Math.random() * 0.35,
            color: d % 3 === 0 ? "#00f3ff" : d % 3 === 1 ? "#ff007f" : "#ffd700"
          });
        }

        window.addEventListener("pointerdown", function(e) {
          if (!state.particles) return;
          if (e.clientX && e.clientY) {
            spawnBurst(e.clientX, e.clientY, "#00f3ff", 12);
          }
        }, { passive: true });

        var lastTime = (window.performance && window.performance.now) ? window.performance.now() : Date.now();
        var frames = 0;
        var canvasWasDirty = false;
        var raf = window.requestAnimationFrame;
        if (typeof raf === "function") {
          var tick = function(now) {
            frames++;
            var elapsed = now - lastTime;
            if (elapsed >= 600) {
              state.fps = Math.min(144, Math.max(1, Math.round((frames * 1000) / elapsed)));
              if (fpsBadgeEl) fpsBadgeEl.textContent = state.fps + " FPS";
              frames = 0;
              lastTime = now;
            }

            if (ctx && canvas) {
              var hasActive = shockwaves.length > 0 || particles.length > 0;
              if (hasActive || canvasWasDirty) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                canvasWasDirty = hasActive;
              }

              if (hasActive) {
                for (var s = shockwaves.length - 1; s >= 0; s--) {
                  var sw = shockwaves[s];
                  sw.radius += (sw.maxRadius - sw.radius) * 0.18 + 1.4;
                  sw.alpha *= 0.88;
                  if (sw.alpha <= 0.03) {
                    shockwaves.splice(s, 1);
                    continue;
                  }
                  ctx.save();
                  ctx.globalAlpha = sw.alpha;
                  ctx.strokeStyle = sw.color;
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
                  ctx.stroke();
                  ctx.restore();
                }

                for (var i = particles.length - 1; i >= 0; i--) {
                  var pt = particles[i];
                  pt.x += pt.vx;
                  pt.y += pt.vy;
                  pt.vy += 0.11;
                  pt.alpha -= pt.decay;
                  if (pt.alpha <= 0.02) {
                    particles.splice(i, 1);
                    continue;
                  }
                  ctx.save();
                  ctx.globalAlpha = pt.alpha;
                  ctx.fillStyle = pt.color;
                  ctx.fillRect(pt.x - pt.size, pt.y - pt.size, pt.size * 2, pt.size * 2);
                  ctx.restore();
                }
              }
            }
            if (shockwaves.length > 0 || particles.length > 0) {
              raf(tick);
            } else {
              gmRafScheduled = false;
            }
          };
          var gmRafScheduled = false;
          tick.__gmBypassPause = true;
          window.__kickGmFxCanvas = function() {
            if (!gmRafScheduled && ctx && typeof raf === "function") {
              gmRafScheduled = true;
              raf(tick);
            }
          };
        }
      }

      // Score DOM polling removed; combat callouts are triggered directly by GameEngine
    }

    // Keyboard shortcuts: Space/Enter starts when Start Menu is open; Alt+P toggles Pause; Alt+G toggles FX Panel
    window.addEventListener("keydown", function(e) {
      if (!e) return;
      if (startGateEl && !startGateEl.hidden && window.__gmGamePaused) {
        if ((e.code === "Space" || e.code === "Enter" || e.key === " " || e.key === "Enter") && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          startGame();
          return;
        }
      }
      if (e.altKey && (e.code === "KeyP" || e.key === "p" || e.key === "P")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.altKey && (e.code === "KeyG" || e.key === "g" || e.key === "G")) {
        var panel = document.getElementById("gm-fx-panel");
        if (panel) {
          e.preventDefault();
          panel.hidden = !panel.hidden;
        }
      }
    }, true);

    // Listen for parent frame messages (File Manager Codecaine Games Hub live shader & start/pause control)
    window.addEventListener("message", function(e) {
      var data = e && e.data;
      if (!data || typeof data !== "object") return;
      if (typeof data.fmGameMasterFx === "string") {
        applyShader(data.fmGameMasterFx);
      }
      if (data.fmGameMasterAction === "fireworks") {
        triggerVictoryFireworks();
      }
      if (data.fmGameMasterAction === "start") {
        startGame();
      }
      if (data.fmGameMasterAction === "pause") {
        pauseGame();
      }
      if (data.fmGameMasterAction === "togglePause") {
        togglePause();
      }
    });

    window.CodecaineGameMaster = {
      setShader: applyShader,
      getShader: function() { return state.shader; },
      spawnBurst: spawnBurst,
      spawnFloatingCallout: spawnFloatingCallout,
      triggerScreenShake: triggerScreenShake,
      triggerVictoryFireworks: triggerVictoryFireworks,
      startGame: startGame,
      pauseGame: pauseGame,
      togglePause: togglePause,
      isPaused: function() { return !!window.__gmGamePaused; }
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initDom);
    } else {
      initDom();
    }
  } catch (_) {}
})();

(function() {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.__codecaineWebSyncInitialized) return;
    window.__codecaineWebSyncInitialized = true;

    // 1. Safe LocalStorage & Mock API Fetch Guard for Static Hosting
    try {
      var testKey = "__codecaine_ls_check__";
      window.localStorage.setItem(testKey, "1");
      window.localStorage.removeItem(testKey);
    } catch (_) {
      var memStore = {};
      try {
        Object.defineProperty(window, "localStorage", {
          configurable: true,
          value: {
            getItem: function(k) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; },
            setItem: function(k, v) { memStore[k] = String(v); },
            removeItem: function(k) { delete memStore[k]; },
            clear: function() { memStore = {}; },
            key: function(i) { return Object.keys(memStore)[i] || null; },
            get length() { return Object.keys(memStore).length; }
          }
        });
      } catch (__) {}
    }

    if (typeof window.fetch === "function" && !window.__codecaineFetchWrapped) {
      window.__codecaineFetchWrapped = true;
      var origFetch = window.fetch.bind(window);
      window.fetch = function(input, init) {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (/\/(api\/(state|scores|telemetry|leaderboard|save))\b/i.test(url)) {
          return Promise.resolve(new Response(JSON.stringify({ ok: true, data: {}, scores: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }));
        }
        return origFetch(input, init).catch(function() {
          return new Response(JSON.stringify({ ok: false, offline: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        });
      };
    }

    // 2. Return to Codecaine File Manager (Embedded Iframe, Native Studio Window, or Browser Tab)
    function returnToCodecaineFileManager(e) {
      try {
        if (window.audio && typeof window.audio.stopBGM === "function") window.audio.stopBGM();
      } catch (_) {}
      try {
        if (typeof window.__fmSilenceAll === "function") window.__fmSilenceAll();
      } catch (_) {}
      if (window.parent && window.parent !== window) {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        try { window.parent.postMessage({ fmCloseGame: true }, "*"); } catch (_) {}
        return;
      }
      if (typeof window.quitApp === "function" || typeof window.closeWindow === "function") {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (typeof window.quitApp === "function") window.quitApp();
        else window.closeWindow();
        return;
      }
      if (window.opener) {
        if (e) e.preventDefault();
        try {
          window.close();
          return;
        } catch (_) {}
      }
      if (window.history && window.history.length > 1) {
        if (e) e.preventDefault();
        window.history.back();
      }
    }
    document.addEventListener("click", function(e) {
      var target = e.target && e.target.closest ? e.target.closest(".codecaine-home-btn, #btnHub, .hub-return-btn, [data-close-game], #gm-start-home-btn, #gm-fx-home-pill") : null;
      if (!target) return;
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        returnToCodecaineFileManager(e);
      }
    }, true);
    window.addEventListener("message", function(e) {
      if (e && e.data && typeof e.data === "object" && e.data.fmStopGame) {
        try {
          if (window.audio && typeof window.audio.stopBGM === "function") window.audio.stopBGM();
        } catch (_) {}
      }
    });
    window.addEventListener("pagehide", function() {
      try {
        if (window.audio && typeof window.audio.stopBGM === "function") window.audio.stopBGM();
      } catch (_) {}
    });

    // 3. Synthetic Keyboard Dispatch Helper
    var activeKeys = {};
    function dispatchKey(type, key, code) {
      try {
        if (type === "keydown" && window.__gmGamePaused && window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === "function") {
          window.CodecaineGameMaster.startGame();
        }
        var keyCodeMap = {
          ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
          " ": 32, Enter: 13, Shift: 16, Tab: 9, Escape: 27,
          w: 87, a: 65, s: 83, d: 68, z: 90, x: 88, c: 67, e: 69, r: 82, h: 72, f: 70, p: 80
        };
        var kc = keyCodeMap[key] || (key && key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
        var evInit = {
          key: key,
          code: code,
          keyCode: kc,
          which: kc,
          bubbles: true,
          cancelable: true
        };
        // Single dispatch to window so one tap equals one move/shot
        window.dispatchEvent(new KeyboardEvent(type, evInit));
      } catch (_) {}
    }

    // 4. Universal Touch-to-Mouse & Pointer Bridge for Game Canvases
    window.__codecaineTouchAltButton = false;
    function bindCanvasTouchBridge() {
      var canvases = document.querySelectorAll("canvas:not(#gm-fx-canvas)");
      for (var i = 0; i < canvases.length; i++) {
        var cv = canvases[i];
        if (cv.__codecaineTouchBound) continue;
        cv.__codecaineTouchBound = true;

        cv.addEventListener("touchstart", function(e) {
          if (!window.game || !window.game.isEditorMode) return;
          if (!e.touches || !e.touches[0]) return;
          var t = e.touches[0];
          var btn = window.__codecaineTouchAltButton ? 2 : 0;
          var mouseInit = {
            clientX: t.clientX,
            clientY: t.clientY,
            screenX: t.screenX || t.clientX,
            screenY: t.screenY || t.clientY,
            button: btn,
            buttons: btn === 2 ? 2 : 1,
            bubbles: true,
            cancelable: true
          };
          this.dispatchEvent(new MouseEvent("mousemove", mouseInit));
          this.dispatchEvent(new MouseEvent("mousedown", mouseInit));
          if (btn === 2) {
            this.dispatchEvent(new MouseEvent("contextmenu", mouseInit));
          }
        }, { passive: true });

        cv.addEventListener("touchmove", function(e) {
          if (!window.game || !window.game.isEditorMode) return;
          if (!e.touches || !e.touches[0]) return;
          var t = e.touches[0];
          var mouseInit = {
            clientX: t.clientX,
            clientY: t.clientY,
            screenX: t.screenX || t.clientX,
            screenY: t.screenY || t.clientY,
            button: 0,
            buttons: 1,
            bubbles: true,
            cancelable: true
          };
          this.dispatchEvent(new MouseEvent("mousemove", mouseInit));
        }, { passive: true });

        cv.addEventListener("touchend", function(e) {
          if (!window.game || !window.game.isEditorMode) return;
          var t = (e.changedTouches && e.changedTouches[0]) || null;
          if (!t) return;
          var btn = window.__codecaineTouchAltButton ? 2 : 0;
          var mouseInit = {
            clientX: t.clientX,
            clientY: t.clientY,
            screenX: t.screenX || t.clientX,
            screenY: t.screenY || t.clientY,
            button: btn,
            buttons: 0,
            bubbles: true,
            cancelable: true
          };
          this.dispatchEvent(new MouseEvent("mouseup", mouseInit));
          if (btn === 0) {
            this.dispatchEvent(new MouseEvent("click", mouseInit));
          }
        }, { passive: true });
      }
    }

    // 5. Build Adaptive Mobile Virtual Arcade Controller (#codecaine-mobile-pad)
    function initMobilePad() {
      if (!document.body || document.getElementById("codecaine-mobile-pad")) return;
      bindCanvasTouchBridge();

      // Check if game already has its own visible on-screen D-pad
      var existingDpad = document.querySelector(".dpad, .d-pad, #mobileDpad, .touch-dpad, .mobile-controls");
      var isTouchNative = false;
      var startCollapsed = isTouchNative || !!existingDpad;
      var actions = [{"label": "EGG SHOT", "key": " ", "code": "Space", "cls": "act-cyan"}, {"label": "UNDO", "key": "z", "code": "KeyZ", "cls": "act-gold"}, {"label": "RETRY", "key": "r", "code": "KeyR", "cls": "act-pink"}];
      var needsAltClick = false;
      var isTyping = false;

      var pad = document.createElement("div");
      pad.id = "codecaine-mobile-pad";
      pad.setAttribute("data-collapsed", startCollapsed ? "true" : "false");

      var altBtnHtml = needsAltClick
        ? '<button type="button" class="cmp-pill-btn" id="cmp-alt-click-btn" title="Toggle Right-Click / Flag / Rotate Mode">🎯 Tap: Primary</button>'
        : '';

      var actionBtnsHtml = "";
      if (isTyping) {
        actionBtnsHtml = '<input type="text" class="cmp-typing-input" id="cmp-typing-box" placeholder="Tap here to type on mobile keyboard..." autocomplete="off" autocapitalize="off" spellcheck="false">';
      } else {
        for (var i = 0; i < actions.length; i++) {
          var a = actions[i];
          actionBtnsHtml +=
            '<button type="button" class="cmp-act-btn ' + a.cls + '" data-key="' + a.key + '" data-code="' + a.code + '">' +
              a.label +
            '</button>';
        }
      }

      pad.innerHTML =
        '<div class="cmp-top-strip">' +
          altBtnHtml +
          '<button type="button" class="cmp-pill-btn" id="cmp-toggle-btn">' +
            (startCollapsed ? '🎮 Touch Pad ▴' : '🎮 Hide Pad ▾') +
          '</button>' +
        '</div>' +
        '<div class="cmp-body">' +
          (isTyping ? '' :
          '<div class="cmp-dpad">' +
            '<div></div>' +
            '<button type="button" class="cmp-dpad-btn" data-key="ArrowUp" data-code="ArrowUp" aria-label="Up">▲</button>' +
            '<div></div>' +
            '<button type="button" class="cmp-dpad-btn" data-key="ArrowLeft" data-code="ArrowLeft" aria-label="Left">◄</button>' +
            '<div class="cmp-dpad-center"></div>' +
            '<button type="button" class="cmp-dpad-btn" data-key="ArrowRight" data-code="ArrowRight" aria-label="Right">►</button>' +
            '<div></div>' +
            '<button type="button" class="cmp-dpad-btn" data-key="ArrowDown" data-code="ArrowDown" aria-label="Down">▼</button>' +
            '<div></div>' +
          '</div>') +
          '<div class="cmp-actions">' +
            actionBtnsHtml +
          '</div>' +
        '</div>';

      document.body.appendChild(pad);

      var toggleBtn = document.getElementById("cmp-toggle-btn");
      if (toggleBtn) {
        toggleBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          var isCol = pad.getAttribute("data-collapsed") === "true";
          var nextCol = !isCol;
          pad.setAttribute("data-collapsed", nextCol ? "true" : "false");
          pad.setAttribute("data-user-toggled", "true");
          toggleBtn.textContent = nextCol ? "🎮 Touch Pad ▴" : "🎮 Hide Pad ▾";
        });
      }

      var altBtn = document.getElementById("cmp-alt-click-btn");
      if (altBtn) {
        altBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          window.__codecaineTouchAltButton = !window.__codecaineTouchAltButton;
          altBtn.classList.toggle("active", window.__codecaineTouchAltButton);
          altBtn.textContent = window.__codecaineTouchAltButton ? "🚩 Tap: Flag / Alt" : "🎯 Tap: Primary";
        });
      }

      var typingBox = document.getElementById("cmp-typing-box");
      if (typingBox) {
        typingBox.addEventListener("input", function() {
          var val = typingBox.value;
          if (!val) return;
          for (var c = 0; c < val.length; c++) {
            var ch = val[c];
            dispatchKey("keydown", ch, "Key" + ch.toUpperCase());
            dispatchKey("keyup", ch, "Key" + ch.toUpperCase());
          }
          typingBox.value = "";
        });
      }

      var btns = pad.querySelectorAll(".cmp-dpad-btn, .cmp-act-btn");
      for (var b = 0; b < btns.length; b++) {
        (function(btn) {
          var key = btn.getAttribute("data-key");
          var code = btn.getAttribute("data-code");
          if (!key || !code) return;

          var press = function(ev) {
            if (ev && ev.cancelable) ev.preventDefault();
            btn.classList.add("pressed");
            dispatchKey("keydown", key, code);
          };
          var release = function(ev) {
            if (ev && ev.cancelable) ev.preventDefault();
            btn.classList.remove("pressed");
            dispatchKey("keyup", key, code);
          };

          btn.addEventListener("pointerdown", press);
          btn.addEventListener("pointerup", release);
          btn.addEventListener("pointercancel", release);
          btn.addEventListener("pointerleave", function(ev) {
            if (btn.classList.contains("pressed")) release(ev);
          });
        })(btns[b]);
      }
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initMobilePad);
    } else {
      initMobilePad();
    }
  } catch (_) {}
})();

/* === ?demo=1 Screenshot Privacy Masking === */
(() => {
    try {
        const params = new URLSearchParams(window.location.search || '');
        if (params.get('demo') !== '1' && params.get('screenshot') !== '1') return;
        const scrubStr = (s) => String(s || '')
            .replace(/Codecaine\s+Bros/gi, 'Cyber Bros')
            .replace(/Back\s+to\s+Codecaine\s+File\s+Manager/gi, 'Back to Studio File Manager')
            .replace(/Back\s+to\s+Codecaine\s+Home/gi, 'Back to Studio Home')
            .replace(/CODECAINE\s+ARCADE/gi, 'CYBERSTUDIO ARCADE')
            .replace(/codecaine/gi, 'CyberStudio');
        const scrubDom = (root) => {
            if (!root) return;
            document.title = scrubStr(document.title);
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
            let node;
            while ((node = walker.nextNode())) {
                if (/codecaine/i.test(node.nodeValue)) {
                    node.nodeValue = scrubStr(node.nodeValue);
                }
            }
            root.querySelectorAll('[title], [aria-label], [data-tooltip-desc], [data-stored-title], [data-tooltip-title]').forEach(el => {
                ['title', 'aria-label', 'data-tooltip-desc', 'data-stored-title', 'data-tooltip-title'].forEach(attr => {
                    const v = el.getAttribute(attr);
                    if (v && /codecaine/i.test(v)) el.setAttribute(attr, scrubStr(v));
                });
            });
        };
        const runScrub = () => scrubDom(document.body);
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', runScrub);
        } else {
            runScrub();
        }
        window.__scrubDemoText = runScrub;
    } catch (_) {}
})();
