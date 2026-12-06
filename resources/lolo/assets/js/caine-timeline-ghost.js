/* ============================================================================
   CAINE TIMELINE SCRUBBER, PB SHADOW GHOST & ?replay= SHARING
   Exclusive module: /apps/lolo/assets/js/caine-timeline-ghost.js
   ============================================================================ */
(() => {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__caineTimelineGhostInitialized) return;
    window.__caineTimelineGhostInitialized = true;

    const MAX_TIMELINE_FRAMES = 250;
    const PB_STORAGE_KEY = 'lolo_cyber_pb_replays';
    const CLEAN_PROD_BASE_URL = 'https://www.codefreelance.net/apps/lolo/';

    let timelineFrames = [];
    let initialFrame = null;
    let cursor = 0;
    let pendingMove = null;
    let wrappedEngineProto = false;
    let wrappedVictoryModal = false;
    let uiWired = false;
    let toastTimeout = null;

    const shadowGhost = {
        active: false,
        mode: 'pb', // 'pb' | 'replay'
        levelKey: '',
        tape: '',
        moves: 0,
        waypoints: [],
        currentIndex: 0,
        progress: 0,
        speed: 3.8,
        holdTimer: 0,
        renderX: 0,
        renderY: 0,
        dir: 'down',
        isShooting: false,
        shootFlashTimer: 0,
        trails: [],
        lastTimeMs: 0,
        lastAnimTick: -1
    };

    /* ------------------------------------------------------------------------
       Clean Base URL & Sanitization Helpers
       ------------------------------------------------------------------------ */
    function getCleanBaseUrl() {
        try {
            const loc = window.location;
            const params = new URLSearchParams(loc.search || '');
            const host = (loc.hostname || '').toLowerCase();
            const proto = (loc.protocol || '').toLowerCase();
            const path = loc.pathname || '/';
            const isDemo = params.get('demo') === '1' || params.get('screenshot') === '1';
            const isLocalHost =
                !host ||
                host === '127.0.0.1' ||
                host === 'localhost' ||
                host === '0.0.0.0' ||
                host === '[::1]' ||
                host.endsWith('.local') ||
                proto === 'file:';
            const hasLocalPath = /^\/(Users|home|var|tmp|private)\//i.test(path);
            if (isDemo || isLocalHost || hasLocalPath) {
                return CLEAN_PROD_BASE_URL;
            }
            return `${loc.origin}${path}`;
        } catch (_) {
            return CLEAN_PROD_BASE_URL;
        }
    }

    function sanitizeReplayTape(raw) {
        return String(raw || '')
            .toUpperCase()
            .replace(/[^UDLRS]/g, '');
    }

    function getLevelKey(gameInstance) {
        if (!gameInstance) return 'campaign_1';
        const mode = gameInstance.currentMode || 'campaign';
        if (mode === 'campaign') {
            return `campaign_${(Number(gameInstance.currentLevelIndex) || 0) + 1}`;
        }
        if (mode === 'daily') {
            return `daily_${gameInstance.dailyDate || 'today'}`;
        }
        if (mode === 'random') {
            return `random_${gameInstance.randomSeed || 'custom'}`;
        }
        return `${mode}_${gameInstance.randomSeed || gameInstance.currentLevelIndex || 0}`;
    }

    function loadPBStore() {
        try {
            if (typeof localStorage === 'undefined') return {};
            const raw = localStorage.getItem(PB_STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    function savePBStore(store) {
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.setItem(PB_STORAGE_KEY, JSON.stringify(store));
        } catch (_) {}
    }

    function getPBForLevel(levelKey) {
        if (!levelKey) return null;
        const store = loadPBStore();
        const entry = store[levelKey];
        if (!entry || typeof entry !== 'object') return null;
        const tape = sanitizeReplayTape(entry.tape);
        const moves = Number.isFinite(Number(entry.moves)) ? Number(entry.moves) : tape.length;
        if (!tape && moves <= 0) return null;
        return { moves, tape, updatedAt: entry.updatedAt || 0 };
    }

    function recordPBForLevel(levelKey, moves, tape) {
        const cleanTape = sanitizeReplayTape(tape);
        if (!levelKey || !cleanTape) return null;
        const cleanMoves = Number.isFinite(Number(moves)) && Number(moves) > 0
            ? Number(moves)
            : cleanTape.length;
        const store = loadPBStore();
        const prev = store[levelKey];
        const prevMoves = prev && Number.isFinite(Number(prev.moves)) ? Number(prev.moves) : Infinity;
        if (!prev || cleanMoves < prevMoves || (cleanMoves === prevMoves && !prev.tape)) {
            store[levelKey] = {
                moves: cleanMoves,
                tape: cleanTape,
                updatedAt: Date.now()
            };
            savePBStore(store);
        }
        return getPBForLevel(levelKey);
    }

    /* ------------------------------------------------------------------------
       Deep Snapshot Capture & Restore
       ------------------------------------------------------------------------ */
    function cloneTurretSockets(sockets) {
        const out = {};
        if (!sockets || typeof sockets !== 'object') return out;
        for (const key of Object.keys(sockets)) {
            const val = sockets[key];
            out[key] = val && typeof val === 'object' ? { ...val } : val;
        }
        return out;
    }

    function cloneBlock(b) {
        return { ...b };
    }

    function cloneEnemy(e) {
        const copy = { ...e };
        if (Array.isArray(e.dirs)) copy.dirs = [...e.dirs];
        if (Array.isArray(e.range)) copy.range = [...e.range];
        return copy;
    }

    function captureSnapshot(gameInstance, tapeStr = '') {
        if (!gameInstance || !Array.isArray(gameInstance.grid)) return null;
        return {
            grid: gameInstance.grid.map(row => (Array.isArray(row) ? [...row] : [])),
            lolo: gameInstance.lolo ? { ...gameInstance.lolo } : { x: 0, y: 0, renderX: 0, renderY: 0, dir: 'down', ammo: 0 },
            blocks: Array.isArray(gameInstance.blocks) ? gameInstance.blocks.map(cloneBlock) : [],
            enemies: Array.isArray(gameInstance.enemies) ? gameInstance.enemies.map(cloneEnemy) : [],
            movesCount: Number(gameInstance.movesCount) || 0,
            pressurePlates: gameInstance.pressurePlates
                ? { cyan: !!gameInstance.pressurePlates.cyan, magenta: !!gameInstance.pressurePlates.magenta }
                : { cyan: false, magenta: false },
            shatteredTiles: gameInstance.shatteredTiles ? { ...gameInstance.shatteredTiles } : {},
            turretSockets: cloneTurretSockets(gameInstance.turretSockets),
            tape: String(tapeStr || '')
        };
    }

    function snapshotToUndoEntry(frame) {
        return {
            grid: frame.grid.map(row => [...row]),
            lolo: { ...frame.lolo },
            blocks: frame.blocks.map(cloneBlock),
            enemies: frame.enemies.map(cloneEnemy),
            movesCount: frame.movesCount,
            pressurePlates: { ...frame.pressurePlates },
            shatteredTiles: { ...frame.shatteredTiles },
            turretSockets: cloneTurretSockets(frame.turretSockets)
        };
    }

    function applySnapshotToGame(gameInstance, frame) {
        if (!gameInstance || !frame) return;
        gameInstance.grid = frame.grid.map(row => [...row]);
        gameInstance.lolo = {
            ...frame.lolo,
            renderX: frame.lolo.x,
            renderY: frame.lolo.y
        };
        gameInstance.blocks = frame.blocks.map(b => {
            const copy = cloneBlock(b);
            copy.renderX = copy.x;
            copy.renderY = copy.y;
            return copy;
        });
        gameInstance.enemies = frame.enemies.map(e => {
            const copy = cloneEnemy(e);
            copy.renderX = copy.x;
            copy.renderY = copy.y;
            return copy;
        });
        gameInstance.movesCount = frame.movesCount;
        gameInstance.pressurePlates = frame.pressurePlates
            ? { cyan: !!frame.pressurePlates.cyan, magenta: !!frame.pressurePlates.magenta }
            : { cyan: false, magenta: false };
        gameInstance.shatteredTiles = frame.shatteredTiles ? { ...frame.shatteredTiles } : {};
        gameInstance.turretSockets = cloneTurretSockets(frame.turretSockets);
        gameInstance.projectiles = [];
        gameInstance.isDead = false;
        gameInstance.isStageCompleted = false;
        gameInstance.killer = null;

        if (typeof gameInstance.updatePressurePlates === 'function') {
            gameInstance.updatePressurePlates();
        }
        if (typeof gameInstance.updateHUD === 'function') {
            gameInstance.updateHUD();
        }
    }

    function getCurrentTape() {
        if (!timelineFrames.length) return '';
        const frame = timelineFrames[cursor] || timelineFrames[timelineFrames.length - 1];
        return frame ? (frame.tape || '') : '';
    }

    function pushTimelineFrame(gameInstance, actionChar) {
        if (!gameInstance || gameInstance.isEditorMode || gameInstance.isSimulatingInEditor) return;
        if (timelineFrames.length === 0) {
            const base = captureSnapshot(gameInstance, '');
            if (base) {
                initialFrame = base;
                timelineFrames = [base];
                cursor = 0;
            }
        }
        if (cursor < timelineFrames.length - 1) {
            timelineFrames = timelineFrames.slice(0, cursor + 1);
        }
        const prevTape = getCurrentTape();
        const nextTape = actionChar ? `${prevTape}${actionChar}` : prevTape;
        const snap = captureSnapshot(gameInstance, nextTape);
        if (!snap) return;

        timelineFrames.push(snap);
        if (timelineFrames.length > MAX_TIMELINE_FRAMES) {
            timelineFrames.shift();
        }
        cursor = timelineFrames.length - 1;
        syncTimelineUI(gameInstance);
    }

    function resetTimeline(gameInstance) {
        if (!gameInstance || !Array.isArray(gameInstance.grid) || gameInstance.grid.length === 0) return;
        pendingMove = null;
        const snap = captureSnapshot(gameInstance, '');
        if (!snap) return;
        initialFrame = snap;
        timelineFrames = [snap];
        cursor = 0;

        const key = getLevelKey(gameInstance);
        if (shadowGhost.active) {
            if (shadowGhost.levelKey && shadowGhost.levelKey !== key) {
                stopShadowGhost();
            } else if (shadowGhost.tape) {
                activateShadowGhost(gameInstance, shadowGhost.tape, shadowGhost.mode, shadowGhost.moves);
            }
        }
        syncTimelineUI(gameInstance);
    }

    function scrubTo(gameInstance, targetIndex) {
        if (!gameInstance || !timelineFrames.length) return;
        if (gameInstance.isEditorMode || gameInstance.isSimulatingInEditor) return;

        const clamped = Math.max(0, Math.min(timelineFrames.length - 1, Math.round(Number(targetIndex) || 0)));
        const frame = timelineFrames[clamped];
        if (!frame) return;

        cursor = clamped;
        applySnapshotToGame(gameInstance, frame);

        // Keep native undoStack aligned with the scrubbed branch point (capped at 50 like engine)
        const startIdx = Math.max(0, clamped - 50);
        gameInstance.undoStack = timelineFrames.slice(startIdx, clamped).map(snapshotToUndoEntry);

        syncTimelineUI(gameInstance);
    }

    function stepScrub(gameInstance, delta) {
        if (!timelineFrames.length) return;
        scrubTo(gameInstance, cursor + delta);
    }

    /* ------------------------------------------------------------------------
       Lightweight Shadow Simulation (Zero Mutation of Real Game Entities)
       ------------------------------------------------------------------------ */
    function simulateTapeWaypoints(baseFrame, rawTape) {
        const tape = sanitizeReplayTape(rawTape);
        if (!baseFrame || !Array.isArray(baseFrame.grid) || !baseFrame.grid.length) return [];

        const T_FLOOR = window.TILE_FLOOR ?? 0;
        const T_WALL = window.TILE_WALL ?? 1;
        const T_TREE = window.TILE_TREE ?? 2;
        const T_WATER = window.TILE_WATER ?? 3;
        const T_GRASS = window.TILE_GRASS ?? 4;
        const T_SAND = window.TILE_SAND ?? 5;
        const T_HEART = window.TILE_HEART ?? 6;
        const T_HEART_AMMO = window.TILE_HEART_AMMO ?? 7;
        const T_CHEST_CLOSED = window.TILE_CHEST_CLOSED ?? 8;
        const T_CHEST_OPENED = window.TILE_CHEST_OPENED ?? 9;
        const T_DOOR_CLOSED = window.TILE_DOOR_CLOSED ?? 10;
        const T_DOOR_OPEN = window.TILE_DOOR_OPEN ?? 11;
        const T_OW_UP = window.TILE_ONE_WAY_UP ?? 12;
        const T_OW_DOWN = window.TILE_ONE_WAY_DOWN ?? 13;
        const T_OW_LEFT = window.TILE_ONE_WAY_LEFT ?? 14;
        const T_OW_RIGHT = window.TILE_ONE_WAY_RIGHT ?? 15;
        const T_PORTAL_A = window.TILE_PORTAL_A ?? 16;
        const T_PORTAL_B = window.TILE_PORTAL_B ?? 17;
        const T_ICE = window.TILE_ICE ?? 18;
        const T_CRACKED = window.TILE_CRACKED_WALL ?? 19;
        const T_LAVA = window.TILE_LAVA ?? 20;
        const T_SLIME = window.TILE_SLIME ?? 21;
        const T_HIGH_GRASS = window.TILE_HIGH_GRASS ?? 22;
        const T_PLATE_C = window.TILE_PRESSURE_PLATE_CYAN ?? 23;
        const T_PLATE_M = window.TILE_PRESSURE_PLATE_MAGENTA ?? 24;
        const T_GATE_C = window.TILE_LASER_GATE_CYAN ?? 25;
        const T_GATE_M = window.TILE_LASER_GATE_MAGENTA ?? 26;
        const T_BLINK = window.TILE_BLINK_FLOOR ?? 27;
        const T_SHATTER = window.TILE_SHATTER_GLASS ?? 28;
        const T_TURRET = window.TILE_TURRET_SOCKET ?? 29;
        const T_DIRT = window.TILE_DIRT ?? 30;
        const T_WOOD = window.TILE_WOOD_FLOOR ?? 31;
        const T_GRAVEL = window.TILE_GRAVEL ?? 32;

        const B_HEAVY = window.BLOCK_HEAVY ?? 'heavy';
        const B_HOLO = window.BLOCK_HOLO ?? 'holo';
        const B_STICKY = window.BLOCK_STICKY ?? 'sticky';
        const B_FRAGILE = window.BLOCK_FRAGILE ?? 'fragile';

        const grid = baseFrame.grid.map(r => [...r]);
        const size = grid.length;
        let lx = baseFrame.lolo ? baseFrame.lolo.x : 0;
        let ly = baseFrame.lolo ? baseFrame.lolo.y : 0;
        let dir = (baseFrame.lolo && baseFrame.lolo.dir) || 'down';
        let blocks = (baseFrame.blocks || []).map(b => ({ ...b }));
        const enemies = (baseFrame.enemies || []).map(e => ({ ...e }));
        const plates = { cyan: false, magenta: false };

        const blockAt = (x, y) => blocks.find(b => b.x === x && b.y === y);
        const enemyAt = (x, y) => enemies.find(e => !e.isVaporized && e.x === x && e.y === y);
        const findPortalDest = (tile) => {
            const target = tile === T_PORTAL_A ? T_PORTAL_B : T_PORTAL_A;
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (grid[r][c] === target) return { x: c, y: r };
                }
            }
            return null;
        };
        const refreshPlates = () => {
            let cOn = false;
            let mOn = false;
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    const t = grid[r][c];
                    if (t !== T_PLATE_C && t !== T_PLATE_M) continue;
                    const occupied =
                        (lx === c && ly === r) ||
                        !!blockAt(c, r) ||
                        !!enemyAt(c, r);
                    if (occupied) {
                        if (t === T_PLATE_C) cOn = true;
                        if (t === T_PLATE_M) mOn = true;
                    }
                }
            }
            plates.cyan = cOn;
            plates.magenta = mOn;
        };
        const isFreeFloorForPush = (tile) => (
            tile === T_FLOOR || tile === T_GRASS || tile === T_DIRT || tile === T_WOOD ||
            tile === T_GRAVEL || tile === T_SAND || tile === T_ICE || tile === T_SLIME ||
            tile === T_HIGH_GRASS || tile === T_PORTAL_A || tile === T_PORTAL_B ||
            tile === T_PLATE_C || tile === T_PLATE_M || tile === T_SHATTER ||
            tile === T_TURRET || tile === T_BLINK ||
            (tile === T_GATE_C && plates.cyan) || (tile === T_GATE_M && plates.magenta)
        );
        const countHearts = () => {
            let h = 0;
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (grid[r][c] === T_HEART || grid[r][c] === T_HEART_AMMO) h++;
                }
            }
            return h;
        };
        const openChest = () => {
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (grid[r][c] === T_CHEST_CLOSED) grid[r][c] = T_CHEST_OPENED;
                }
            }
        };
        const openDoor = () => {
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (grid[r][c] === T_DOOR_CLOSED) grid[r][c] = T_DOOR_OPEN;
                }
            }
        };

        refreshPlates();

        const waypoints = [{ x: lx, y: ly, dir, isShoot: false, warp: false }];
        const DIR_DELTA = {
            U: { dx: 0, dy: -1, dir: 'up' },
            D: { dx: 0, dy: 1, dir: 'down' },
            L: { dx: -1, dy: 0, dir: 'left' },
            R: { dx: 1, dy: 0, dir: 'right' }
        };
        const DIR_FROM_NAME = {
            up: { dx: 0, dy: -1 },
            down: { dx: 0, dy: 1 },
            left: { dx: -1, dy: 0 },
            right: { dx: 1, dy: 0 }
        };

        for (let i = 0; i < tape.length; i++) {
            const ch = tape[i];
            if (ch === 'S') {
                const sd = DIR_FROM_NAME[dir] || { dx: 0, dy: 1 };
                let sx = lx + sd.dx;
                let sy = ly + sd.dy;
                while (sx >= 0 && sx < size && sy >= 0 && sy < size) {
                    const st = grid[sy][sx];
                    if (st === T_WALL || st === T_TREE || st === T_CRACKED || st === T_CHEST_CLOSED || st === T_DOOR_CLOSED) break;
                    const blk = blockAt(sx, sy);
                    if (blk && blk.type !== B_HOLO) break;
                    const enm = enemyAt(sx, sy);
                    if (enm) {
                        if (!enm.isEgg) enm.isEgg = true;
                        else enm.isVaporized = true;
                        break;
                    }
                    sx += sd.dx;
                    sy += sd.dy;
                }
                waypoints.push({ x: lx, y: ly, dir, isShoot: true, warp: false });
                continue;
            }

            const delta = DIR_DELTA[ch];
            if (!delta) continue;
            const { dx, dy } = delta;
            dir = delta.dir;

            let tx = lx + dx;
            let ty = ly + dy;
            if (tx < 0 || tx >= size || ty < 0 || ty >= size) continue;

            const tile = grid[ty][tx];
            if (
                tile === T_WALL || tile === T_TREE || tile === T_CRACKED ||
                tile === T_WATER || tile === T_LAVA ||
                tile === T_CHEST_CLOSED || tile === T_DOOR_CLOSED
            ) continue;
            if (tile === T_GATE_C && !plates.cyan) continue;
            if (tile === T_GATE_M && !plates.magenta) continue;
            if (tile === T_OW_UP && dy > 0) continue;
            if (tile === T_OW_DOWN && dy < 0) continue;
            if (tile === T_OW_LEFT && dx > 0) continue;
            if (tile === T_OW_RIGHT && dx < 0) continue;

            if (tile === T_PORTAL_A || tile === T_PORTAL_B) {
                const pDest = findPortalDest(tile);
                if (pDest && !blockAt(pDest.x, pDest.y) && !enemyAt(pDest.x, pDest.y)) {
                    lx = pDest.x;
                    ly = pDest.y;
                    refreshPlates();
                    waypoints.push({ x: lx, y: ly, dir, isShoot: false, warp: true });
                }
                continue;
            }

            const blk = blockAt(tx, ty);
            if (blk) {
                if (blk.type === B_HEAVY || blk.type === B_HOLO || (blk.type === B_STICKY && blk.bonded)) continue;
                let px = tx + dx;
                let py = ty + dy;
                if (px < 0 || px >= size || py < 0 || py >= size) continue;
                let pTile = grid[py][px];
                if ((pTile === T_PORTAL_A || pTile === T_PORTAL_B) && !blockAt(px, py) && !enemyAt(px, py)) {
                    const pDest = findPortalDest(pTile);
                    if (!pDest || blockAt(pDest.x, pDest.y) || enemyAt(pDest.x, pDest.y)) continue;
                    px = pDest.x;
                    py = pDest.y;
                    pTile = grid[py][px];
                }
                if (pTile === T_OW_UP && dy > 0) continue;
                if (pTile === T_OW_DOWN && dy < 0) continue;
                if (pTile === T_OW_LEFT && dx > 0) continue;
                if (pTile === T_OW_RIGHT && dx < 0) continue;
                if (!isFreeFloorForPush(pTile) || blockAt(px, py) || enemyAt(px, py)) continue;

                let shattered = false;
                if (pTile === T_ICE) {
                    while (true) {
                        const nx = px + dx;
                        const ny = py + dy;
                        if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) {
                            if (blk.type === B_FRAGILE) shattered = true;
                            break;
                        }
                        const nt = grid[ny][nx];
                        if (nt === T_WALL || nt === T_TREE || nt === T_WATER || nt === T_CRACKED || blockAt(nx, ny) || enemyAt(nx, ny)) {
                            if (blk.type === B_FRAGILE) shattered = true;
                            break;
                        }
                        px = nx;
                        py = ny;
                        if (nt !== T_ICE) break;
                    }
                }
                if (shattered && blk.type === B_FRAGILE) {
                    blocks = blocks.filter(b => b !== blk);
                } else {
                    blk.x = px;
                    blk.y = py;
                    if (blk.type === B_STICKY) blk.bonded = true;
                }
                lx = tx;
                ly = ty;
                refreshPlates();
                waypoints.push({ x: lx, y: ly, dir, isShoot: false, warp: false });
                continue;
            }

            const enm = enemyAt(tx, ty);
            if (enm) {
                if (!enm.isEgg) continue;
                let px = tx + dx;
                let py = ty + dy;
                if (px < 0 || px >= size || py < 0 || py >= size) continue;
                const pTile = grid[py][px];
                if (blockAt(px, py) || enemyAt(px, py)) continue;
                if (pTile === T_WATER || pTile === T_LAVA) {
                    grid[py][px] = pTile === T_LAVA ? T_SAND : T_GRASS;
                    enm.isVaporized = true;
                } else if (isFreeFloorForPush(pTile)) {
                    if (pTile === T_ICE) {
                        while (true) {
                            const nx = px + dx;
                            const ny = py + dy;
                            if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) break;
                            const nt = grid[ny][nx];
                            if (nt === T_WALL || nt === T_TREE || nt === T_WATER || nt === T_CRACKED || blockAt(nx, ny) || enemyAt(nx, ny)) break;
                            px = nx;
                            py = ny;
                            if (nt !== T_ICE) break;
                        }
                    }
                    enm.x = px;
                    enm.y = py;
                } else {
                    continue;
                }
                lx = tx;
                ly = ty;
                refreshPlates();
                waypoints.push({ x: lx, y: ly, dir, isShoot: false, warp: false });
                continue;
            }

            if (tile === T_ICE) {
                while (true) {
                    const nx = tx + dx;
                    const ny = ty + dy;
                    if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) break;
                    const nt = grid[ny][nx];
                    if (nt === T_WALL || nt === T_TREE || nt === T_WATER || nt === T_CRACKED || nt === T_CHEST_CLOSED || nt === T_DOOR_CLOSED || blockAt(nx, ny) || enemyAt(nx, ny)) break;
                    tx = nx;
                    ty = ny;
                    if (nt !== T_ICE) break;
                }
            }

            lx = tx;
            ly = ty;
            const landTile = grid[ly][lx];
            if (landTile === T_HEART || landTile === T_HEART_AMMO) {
                grid[ly][lx] = T_FLOOR;
                if (countHearts() === 0) openChest();
            } else if (landTile === T_CHEST_OPENED) {
                grid[ly][lx] = T_FLOOR;
                openDoor();
            }
            refreshPlates();
            waypoints.push({ x: lx, y: ly, dir, isShoot: false, warp: false });
        }

        return waypoints;
    }

    /* ------------------------------------------------------------------------
       Shadow Ghost Control & Canvas Renderer
       ------------------------------------------------------------------------ */
    function activateShadowGhost(gameInstance, tape, mode = 'pb', movesOverride = null) {
        const cleanTape = sanitizeReplayTape(tape);
        if (!cleanTape || !gameInstance) return false;

        const base = initialFrame || captureSnapshot(gameInstance, '');
        const waypoints = simulateTapeWaypoints(base, cleanTape);
        if (!waypoints.length) return false;

        shadowGhost.active = true;
        shadowGhost.mode = mode === 'replay' ? 'replay' : 'pb';
        shadowGhost.levelKey = getLevelKey(gameInstance);
        shadowGhost.tape = cleanTape;
        shadowGhost.moves = Number.isFinite(Number(movesOverride)) && Number(movesOverride) > 0
            ? Number(movesOverride)
            : cleanTape.length;
        shadowGhost.waypoints = waypoints;
        shadowGhost.currentIndex = 0;
        shadowGhost.progress = 0;
        shadowGhost.holdTimer = 0;
        shadowGhost.renderX = waypoints[0].x;
        shadowGhost.renderY = waypoints[0].y;
        shadowGhost.dir = waypoints[0].dir || 'down';
        shadowGhost.isShooting = false;
        shadowGhost.shootFlashTimer = 0;
        shadowGhost.trails = [];
        shadowGhost.lastTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        shadowGhost.lastAnimTick = gameInstance.animTick || 0;

        syncTimelineUI(gameInstance);
        return true;
    }

    function stopShadowGhost(gameInstance) {
        shadowGhost.active = false;
        shadowGhost.trails = [];
        shadowGhost.waypoints = [];
        shadowGhost.currentIndex = 0;
        shadowGhost.progress = 0;
        syncTimelineUI(gameInstance || window.game);
    }

    function togglePBGhost(gameInstance) {
        const g = gameInstance || window.game;
        if (!g) return false;
        if (shadowGhost.active) {
            stopShadowGhost(g);
            return false;
        }
        const key = getLevelKey(g);
        const pb = getPBForLevel(key);
        if (!pb || !pb.tape) {
            showTimelineToast('fa-ghost', 'NO PB RECORDED YET', 'Clear this chamber first to race your PB Shadow Ghost.');
            return false;
        }
        return activateShadowGhost(g, pb.tape, 'pb', pb.moves);
    }

    function stepShadowGhostAnimation(gameInstance) {
        if (!shadowGhost.active || shadowGhost.waypoints.length < 1) return;

        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const tick = gameInstance.animTick || 0;
        if (shadowGhost.lastAnimTick === tick) return;
        shadowGhost.lastAnimTick = tick;

        const dt = shadowGhost.lastTimeMs > 0
            ? Math.min(0.05, Math.max(0.001, (nowMs - shadowGhost.lastTimeMs) / 1000))
            : 0.016;
        shadowGhost.lastTimeMs = nowMs;

        if (shadowGhost.shootFlashTimer > 0) {
            shadowGhost.shootFlashTimer = Math.max(0, shadowGhost.shootFlashTimer - dt);
        }

        if (shadowGhost.waypoints.length < 2) {
            shadowGhost.renderX = shadowGhost.waypoints[0].x;
            shadowGhost.renderY = shadowGhost.waypoints[0].y;
            return;
        }

        if (shadowGhost.holdTimer > 0) {
            shadowGhost.holdTimer -= dt;
            if (shadowGhost.holdTimer <= 0) {
                shadowGhost.currentIndex = 0;
                shadowGhost.progress = 0;
                shadowGhost.renderX = shadowGhost.waypoints[0].x;
                shadowGhost.renderY = shadowGhost.waypoints[0].y;
                shadowGhost.dir = shadowGhost.waypoints[0].dir || 'down';
                shadowGhost.trails = [];
            }
            return;
        }

        shadowGhost.progress += dt * shadowGhost.speed;
        const curr = shadowGhost.waypoints[shadowGhost.currentIndex];
        const next = shadowGhost.waypoints[shadowGhost.currentIndex + 1];

        if (!next) {
            shadowGhost.holdTimer = 1.4;
            return;
        }

        const t = Math.min(1, shadowGhost.progress);
        const isJump = next.warp || Math.hypot(next.x - curr.x, next.y - curr.y) > 1.5;
        if (isJump) {
            shadowGhost.renderX = t >= 0.5 ? next.x : curr.x;
            shadowGhost.renderY = t >= 0.5 ? next.y : curr.y;
        } else {
            shadowGhost.renderX = curr.x + (next.x - curr.x) * t;
            shadowGhost.renderY = curr.y + (next.y - curr.y) * t;
        }
        shadowGhost.dir = next.dir || curr.dir || 'down';
        shadowGhost.isShooting = !!next.isShoot;

        if (tick % 3 === 0) {
            shadowGhost.trails.push({
                x: shadowGhost.renderX,
                y: shadowGhost.renderY,
                alpha: 0.55
            });
            if (shadowGhost.trails.length > 10) shadowGhost.trails.shift();
        }
        for (let i = 0; i < shadowGhost.trails.length; i++) {
            shadowGhost.trails[i].alpha *= 0.90;
        }

        if (shadowGhost.progress >= 1) {
            shadowGhost.progress = 0;
            shadowGhost.currentIndex++;
            if (next.isShoot) shadowGhost.shootFlashTimer = 0.22;
            if (shadowGhost.currentIndex >= shadowGhost.waypoints.length - 1) {
                shadowGhost.holdTimer = 1.4;
            }
        }
    }

    function drawShadowGhost(gameInstance, cellSize) {
        if (!shadowGhost.active || !shadowGhost.waypoints.length) return;
        const ctx = gameInstance && gameInstance.ctx;
        if (!ctx || !cellSize) return;

        stepShadowGhostAnimation(gameInstance);

        const isReplay = shadowGhost.mode === 'replay';
        const primary = isReplay ? '#10b981' : '#fbbf24';
        const bright = isReplay ? '#a7f3d0' : '#fef08a';
        const glowRgba = isReplay ? 'rgba(16, 185, 129,' : 'rgba(251, 191, 36,';
        const label = isReplay
            ? `◈ REPLAY // ${shadowGhost.moves}m ◈`
            : `◈ PB SHADOW // ${shadowGhost.moves}m ◈`;

        const tick = gameInstance.animTick || 0;
        const gx = shadowGhost.renderX * cellSize;
        const gy = shadowGhost.renderY * cellSize;
        const cx = (shadowGhost.renderX + 0.5) * cellSize;
        const cy = (shadowGhost.renderY + 0.5) * cellSize;

        ctx.save();
        if (gameInstance.camera && (gameInstance.camera.offsetX || gameInstance.camera.offsetY)) {
            ctx.translate(gameInstance.camera.offsetX, gameInstance.camera.offsetY);
        }

        // 1. Subtle holographic route path up to ghost's current progress
        if (shadowGhost.waypoints.length > 1) {
            ctx.save();
            ctx.strokeStyle = `${glowRgba} 0.24)`;
            ctx.lineWidth = Math.max(2, cellSize * 0.09);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.setLineDash([5, 5]);
            ctx.lineDashOffset = -tick * 0.7;
            ctx.beginPath();
            for (let i = 0; i < shadowGhost.waypoints.length; i++) {
                const wp = shadowGhost.waypoints[i];
                const px = (wp.x + 0.5) * cellSize;
                const py = (wp.y + 0.5) * cellSize;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 2. Fading luminous after-image trail
        for (let i = 0; i < shadowGhost.trails.length; i++) {
            const tr = shadowGhost.trails[i];
            const ratio = (i + 1) / Math.max(1, shadowGhost.trails.length);
            ctx.save();
            ctx.globalAlpha = tr.alpha * 0.48 * ratio;
            ctx.fillStyle = primary;
            ctx.shadowColor = primary;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(
                (tr.x + 0.5) * cellSize,
                (tr.y + 0.5) * cellSize,
                cellSize * (0.14 + 0.16 * ratio),
                0,
                Math.PI * 2
            );
            ctx.fill();
            ctx.restore();
        }

        // 3. Translucent Shadow Caine Avatar (Self-contained, zero entity mutation)
        const pulse = 0.72 + Math.sin(tick * 0.14) * 0.16;
        const radius = cellSize * 0.34;
        const bob = Math.sin(tick * 0.25) * 1.6;

        ctx.save();
        ctx.translate(cx, cy + bob);

        // Outer orbital ring
        ctx.globalAlpha = pulse * 0.55;
        ctx.strokeStyle = primary;
        ctx.lineWidth = 1.6;
        ctx.shadowColor = primary;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
        ctx.stroke();

        // Translucent glowing body
        const grad = typeof ctx.createRadialGradient === 'function'
            ? ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.1, 0, 0, radius)
            : null;
        if (grad && typeof grad.addColorStop === 'function') {
            grad.addColorStop(0, bright);
            grad.addColorStop(0.55, primary);
            grad.addColorStop(1, `${glowRgba} 0.35)`);
            ctx.fillStyle = grad;
        } else {
            ctx.fillStyle = primary;
        }
        ctx.globalAlpha = 0.62;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();

        // Holographic scanlines clipped to avatar
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#020617';
        for (let sl = -radius; sl <= radius; sl += 3.5) {
            ctx.fillRect(-radius * 0.85, sl, radius * 1.7, 1.1);
        }

        // Directional cyber visor eyes
        let vx = 0;
        let vy = 0;
        if (shadowGhost.dir === 'left') vx = -radius * 0.28;
        else if (shadowGhost.dir === 'right') vx = radius * 0.28;
        else if (shadowGhost.dir === 'up') vy = -radius * 0.24;
        else vy = radius * 0.20;

        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(vx - radius * 0.45, vy - radius * 0.18, radius * 0.9, radius * 0.36, 4);
        } else {
            ctx.rect(vx - radius * 0.45, vy - radius * 0.18, radius * 0.9, radius * 0.36);
        }
        ctx.fill();

        ctx.fillStyle = bright;
        ctx.shadowColor = bright;
        ctx.shadowBlur = 8;
        const eyeOffset = radius * 0.18;
        ctx.beginPath();
        ctx.arc(vx - eyeOffset, vy, Math.max(1.8, cellSize * 0.05), 0, Math.PI * 2);
        ctx.arc(vx + eyeOffset, vy, Math.max(1.8, cellSize * 0.05), 0, Math.PI * 2);
        ctx.fill();

        // Shot pulse ring if shadow fired
        if (shadowGhost.shootFlashTimer > 0) {
            ctx.globalAlpha = shadowGhost.shootFlashTimer * 3.5;
            ctx.strokeStyle = '#ff007f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();

        // 4. Floating HUD Tag above Shadow Caine
        ctx.save();
        ctx.font = 'bold 9px "Rajdhani", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = bright;
        ctx.shadowColor = primary;
        ctx.shadowBlur = 8;
        ctx.fillText(label, cx, Math.max(12, gy - 6));
        ctx.restore();

        ctx.restore();
    }

    /* ------------------------------------------------------------------------
       Shareable Replay Links & Clipboard Confirmation
       ------------------------------------------------------------------------ */
    function buildReplayShareUrl(gameInstance, tapeOverride = null) {
        const g = gameInstance || window.game;
        const tape = sanitizeReplayTape(tapeOverride || getCurrentTape());
        const base = getCleanBaseUrl();
        const params = new URLSearchParams();

        if (g) {
            if (g.currentMode === 'campaign') {
                params.set('stage', String((Number(g.currentLevelIndex) || 0) + 1));
            } else if (g.currentMode === 'daily') {
                params.set('daily', g.dailyDate || '1');
            } else {
                if (g.randomSeed) params.set('seed', String(g.randomSeed));
                params.set('diff', String(g.randomDifficulty || 'medium'));
                const gridSize = Array.isArray(g.grid) && g.grid.length ? g.grid.length : 11;
                if (gridSize !== 11) params.set('grid', String(gridSize));
            }
        }
        if (tape) {
            params.set('replay', tape);
        }
        const qs = params.toString();
        return qs ? `${base}?${qs}` : base;
    }

    function copyTextSafely(text) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
            }
        } catch (_) {}
        fallbackCopy(text);
        return Promise.resolve();
    }

    function fallbackCopy(text) {
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        } catch (_) {}
    }

    function showTimelineToast(icon, badge, message) {
        if (window.achievements && typeof window.achievements.showCustomToast === 'function') {
            window.achievements.showCustomToast(
                icon,
                badge,
                badge,
                message,
                'from-cyan-600 to-emerald-500',
                'border-cyan-500/60'
            );
            return;
        }
        let toast = document.getElementById('caine-timeline-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'caine-timeline-toast';
            toast.className = 'fixed bottom-4 right-4 z-[9999] cyber-glass px-3.5 py-2 rounded-xl border border-cyan-500/60 text-xs font-mono text-cyan-200 shadow-2xl pointer-events-none transition-opacity duration-200';
            document.body.appendChild(toast);
        }
        toast.textContent = `${badge}: ${message}`;
        toast.style.opacity = '1';
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.style.opacity = '0';
        }, 2800);
    }

    function handleShareReplayClick(sourceBtn, showPreviewBox) {
        const g = window.game;
        if (!g) return;
        let tape = sanitizeReplayTape(getCurrentTape());
        if (!tape) {
            const pb = getPBForLevel(getLevelKey(g));
            if (pb && pb.tape) tape = pb.tape;
        }
        if (!tape) {
            showTimelineToast('fa-film', 'NO MOVES RECORDED', 'Make at least 1 move before sharing a replay link.');
            return;
        }
        const url = buildReplayShareUrl(g, tape);
        copyTextSafely(url);

        if (showPreviewBox) {
            const previewEl = document.getElementById('victory-share-preview');
            if (previewEl) {
                previewEl.textContent = `✓ COPIED REPLAY LINK (${tape.length}m)\n${url}`;
                previewEl.classList.remove('hidden');
            }
        }

        if (sourceBtn) {
            const span = sourceBtn.querySelector('span') || sourceBtn;
            const origText = span.dataset.origLabel || span.textContent;
            span.dataset.origLabel = origText;
            span.textContent = '✓ Copied';
            setTimeout(() => {
                span.textContent = origText;
            }, 1500);
        }

        showTimelineToast('fa-film', 'REPLAY LINK COPIED', `${tape.length}-step replay URL copied to clipboard.`);
    }

    /* ------------------------------------------------------------------------
       Sleek Cyberpunk UI Rendering & Sync
       ------------------------------------------------------------------------ */
    function ensureStylesInjected() {
        if (document.getElementById('caine-timeline-ghost-styles')) return;
        const style = document.createElement('style');
        style.id = 'caine-timeline-ghost-styles';
        style.textContent = `
            #slider-timeline-scrub {
                -webkit-appearance: none;
                appearance: none;
                height: 6px;
                border-radius: 9999px;
                background: linear-gradient(90deg, rgba(6, 182, 212, 0.35), rgba(16, 185, 129, 0.35));
                border: 1px solid rgba(34, 211, 238, 0.35);
                outline: none;
                cursor: pointer;
            }
            #slider-timeline-scrub::-webkit-slider-thumb {
                -webkit-appearance: none;
                appearance: none;
                width: 14px;
                height: 14px;
                border-radius: 9999px;
                background: #22d3ee;
                border: 2px solid #020617;
                box-shadow: 0 0 10px rgba(34, 211, 238, 0.85);
                cursor: pointer;
                transition: transform 0.12s ease;
            }
            #slider-timeline-scrub::-webkit-slider-thumb:hover {
                transform: scale(1.18);
            }
            #slider-timeline-scrub::-moz-range-thumb {
                width: 14px;
                height: 14px;
                border-radius: 9999px;
                background: #22d3ee;
                border: 2px solid #020617;
                box-shadow: 0 0 10px rgba(34, 211, 238, 0.85);
                cursor: pointer;
            }
            #btn-scrub-prev:disabled,
            #btn-scrub-next:disabled {
                opacity: 0.38;
                cursor: not-allowed;
            }
        `;
        document.head.appendChild(style);
    }

    function renderScrubberBarUI() {
        const host = document.getElementById('timeline-scrubber-bar');
        if (!host) return;
        ensureStylesInjected();

        if (!document.getElementById('slider-timeline-scrub')) {
            host.innerHTML = `
                <div class="cyber-glass w-full rounded-xl px-2.5 py-1.5 border border-cyan-500/35 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 text-[11px] font-mono shadow-lg">
                    <button id="btn-scrub-prev" type="button"
                        class="btn-action px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 font-bold leading-none"
                        title="Scrub Back 1 Turn ( , )">◀</button>
                    <input id="slider-timeline-scrub" type="range" min="0" max="0" value="0"
                        class="flex-1 min-w-[90px]" aria-label="Branching Undo Timeline Scrubber" />
                    <button id="btn-scrub-next" type="button"
                        class="btn-action px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 font-bold leading-none"
                        title="Scrub Forward 1 Turn ( . )">▶</button>
                    <span id="label-timeline-step"
                        class="px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-cyan-200 font-bold whitespace-nowrap">Turn 0 / 0</span>
                    <button id="btn-pb-ghost-toggle" type="button" aria-pressed="false"
                        class="btn-action px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-500/35 text-amber-300 font-bold flex items-center gap-1 whitespace-nowrap"
                        title="Toggle Personal Best Shadow Ghost">
                        <i class="fa-solid fa-ghost text-[10px]"></i>
                        <span>PB Ghost: OFF</span>
                    </button>
                    <button id="btn-timeline-share-replay" type="button"
                        class="btn-action px-2 py-1 rounded-lg bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-200 font-bold flex items-center gap-1 whitespace-nowrap"
                        title="Copy Shareable Replay URL">
                        <i class="fa-solid fa-film text-[10px]"></i>
                        <span>Replay Link</span>
                    </button>
                </div>
            `;
        }
    }

    function syncTimelineUI(gameInstance) {
        const g = gameInstance || window.game;
        const maxTurn = Math.max(0, timelineFrames.length - 1);
        const clampedCursor = Math.max(0, Math.min(maxTurn, cursor));
        cursor = clampedCursor;

        const slider = document.getElementById('slider-timeline-scrub');
        if (slider) {
            slider.min = '0';
            slider.max = String(maxTurn);
            slider.value = String(clampedCursor);
        }

        const label = document.getElementById('label-timeline-step');
        if (label) {
            label.textContent = `Turn ${clampedCursor} / ${maxTurn}`;
        }

        const btnPrev = document.getElementById('btn-scrub-prev');
        if (btnPrev) btnPrev.disabled = clampedCursor <= 0;

        const btnNext = document.getElementById('btn-scrub-next');
        if (btnNext) btnNext.disabled = clampedCursor >= maxTurn;

        const levelKey = g ? getLevelKey(g) : null;
        const pb = levelKey ? getPBForLevel(levelKey) : null;

        const btnPb = document.getElementById('btn-pb-ghost-toggle');
        if (btnPb) {
            const span = btnPb.querySelector('span') || btnPb;
            btnPb.setAttribute('aria-pressed', shadowGhost.active ? 'true' : 'false');
            btnPb.classList.remove(
                'ring-1', 'ring-amber-400', 'bg-amber-950/85', 'text-amber-200',
                'ring-emerald-400', 'bg-emerald-950/85', 'text-emerald-200', 'border-emerald-400'
            );
            if (shadowGhost.active && shadowGhost.mode === 'replay') {
                span.textContent = `Replay: ${shadowGhost.moves}m`;
                btnPb.classList.add('ring-1', 'ring-emerald-400', 'bg-emerald-950/85', 'text-emerald-200', 'border-emerald-400');
            } else if (pb) {
                span.textContent = `PB: ${pb.moves}m`;
                if (shadowGhost.active) {
                    btnPb.classList.add('ring-1', 'ring-amber-400', 'bg-amber-950/85', 'text-amber-200');
                }
            } else {
                span.textContent = 'PB Ghost: OFF';
            }
        }

        const btnRacePb = document.getElementById('btn-victory-race-pb');
        if (btnRacePb) {
            const span = btnRacePb.querySelector('span');
            if (span) {
                span.textContent = pb ? `Race PB (${pb.moves}m)` : 'Race PB';
            }
            btnRacePb.disabled = !pb;
            btnRacePb.classList.toggle('opacity-50', !pb);
        }
    }

    function wireControls() {
        if (uiWired) return;
        uiWired = true;

        const blurEl = (el) => {
            if (el && typeof el.blur === 'function') el.blur();
        };

        const btnPrev = document.getElementById('btn-scrub-prev');
        if (btnPrev) {
            btnPrev.addEventListener('click', (e) => {
                e.preventDefault();
                stepScrub(window.game, -1);
                blurEl(btnPrev);
            });
        }

        const btnNext = document.getElementById('btn-scrub-next');
        if (btnNext) {
            btnNext.addEventListener('click', (e) => {
                e.preventDefault();
                stepScrub(window.game, 1);
                blurEl(btnNext);
            });
        }

        const slider = document.getElementById('slider-timeline-scrub');
        if (slider) {
            const onScrub = (e) => {
                const idx = parseInt(e.target.value, 10);
                if (!Number.isNaN(idx)) {
                    scrubTo(window.game, idx);
                }
            };
            slider.addEventListener('input', onScrub);
            slider.addEventListener('change', (e) => {
                onScrub(e);
                blurEl(slider);
            });
        }

        const btnPb = document.getElementById('btn-pb-ghost-toggle');
        if (btnPb) {
            btnPb.addEventListener('click', (e) => {
                e.preventDefault();
                togglePBGhost(window.game);
                blurEl(btnPb);
            });
        }

        const btnTimelineShare = document.getElementById('btn-timeline-share-replay');
        if (btnTimelineShare) {
            btnTimelineShare.addEventListener('click', (e) => {
                e.preventDefault();
                handleShareReplayClick(btnTimelineShare, false);
                blurEl(btnTimelineShare);
            });
        }

        const btnVictoryShare = document.getElementById('btn-victory-share-replay');
        if (btnVictoryShare) {
            btnVictoryShare.addEventListener('click', (e) => {
                e.preventDefault();
                handleShareReplayClick(btnVictoryShare, true);
                blurEl(btnVictoryShare);
            });
        }

        const btnVictoryRacePb = document.getElementById('btn-victory-race-pb');
        if (btnVictoryRacePb) {
            btnVictoryRacePb.addEventListener('click', (e) => {
                e.preventDefault();
                const g = window.game;
                if (!g) return;
                const key = getLevelKey(g);
                const pb = getPBForLevel(key);
                if (!pb || !pb.tape) {
                    showTimelineToast('fa-ghost', 'NO PB RECORDED', 'Complete this chamber first to race your PB.');
                    return;
                }
                g.isStageCompleted = false;
                if (typeof window.hideModal === 'function') {
                    window.hideModal('modal-victory-random');
                }
                if ((g.currentMode === 'random' || g.currentMode === 'daily') && g.activeLevelData) {
                    g.initLevelFromData(g.activeLevelData);
                } else if (typeof g.loadLevel === 'function') {
                    g.loadLevel(g.currentLevelIndex || 0);
                }
                activateShadowGhost(g, pb.tape, 'pb', pb.moves);
                blurEl(btnVictoryRacePb);
            });
        }

        window.addEventListener('keydown', (e) => {
            if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
            const active = document.activeElement;
            const tag = active ? active.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || (active && active.isContentEditable)) {
                return;
            }
            if (typeof window.isAnyModalOpen === 'function' && window.isAnyModalOpen()) return;
            const g = window.game;
            if (!g || g.isEditorMode || g.isSimulatingInEditor) return;

            if (e.key === ',') {
                e.preventDefault();
                stepScrub(g, -1);
            } else if (e.key === '.') {
                e.preventDefault();
                stepScrub(g, 1);
            }
        });
    }

    /* ------------------------------------------------------------------------
       GameEngine Prototype & Victory Modal Wrapping
       ------------------------------------------------------------------------ */
    function wrapEnginePrototype() {
        const Engine = window.GameEngine;
        if (!Engine || !Engine.prototype || wrappedEngineProto) return false;
        wrappedEngineProto = true;

        const proto = Engine.prototype;

        if (typeof proto.initLevelFromData === 'function') {
            const origInit = proto.initLevelFromData;
            proto.initLevelFromData = function (levelData) {
                const ret = origInit.apply(this, arguments);
                if (!this.isEditorMode && !this.isSimulatingInEditor) {
                    resetTimeline(this);
                }
                return ret;
            };
        }

        if (typeof proto.moveLolo === 'function') {
            const origMove = proto.moveLolo;
            proto.moveLolo = function (dx, dy) {
                if (this.isEditorMode || this.isSimulatingInEditor) {
                    return origMove.apply(this, arguments);
                }

                let dirChar = '';
                if (dx === 0 && dy < 0) dirChar = 'U';
                else if (dx === 0 && dy > 0) dirChar = 'D';
                else if (dx < 0 && dy === 0) dirChar = 'L';
                else if (dx > 0 && dy === 0) dirChar = 'R';

                const canAttempt = !this.isDead && !this.isStageCompleted && dirChar !== '';
                if (canAttempt) {
                    pendingMove = { game: this, char: dirChar, committed: false };
                }

                let moved = false;
                try {
                    moved = origMove.apply(this, arguments);
                } finally {
                    const activePending = pendingMove;
                    pendingMove = null;
                    if (moved && activePending && activePending.game === this && !activePending.committed) {
                        pushTimelineFrame(this, activePending.char);
                    }
                }
                return moved;
            };
        }

        if (typeof proto.shoot === 'function') {
            const origShoot = proto.shoot;
            proto.shoot = function () {
                if (this.isEditorMode || this.isSimulatingInEditor) {
                    return origShoot.apply(this, arguments);
                }
                const prevAmmo = this.lolo ? Number(this.lolo.ammo) || 0 : 0;
                const prevShots = Number(this.shotsFiredInStage) || 0;
                const ret = origShoot.apply(this, arguments);
                const nowAmmo = this.lolo ? Number(this.lolo.ammo) || 0 : 0;
                const nowShots = Number(this.shotsFiredInStage) || 0;
                if (nowAmmo < prevAmmo || nowShots > prevShots) {
                    pushTimelineFrame(this, 'S');
                }
                return ret;
            };
        }

        if (typeof proto.undo === 'function') {
            const origUndo = proto.undo;
            proto.undo = function () {
                if (this.isEditorMode || this.isSimulatingInEditor) {
                    return origUndo.apply(this, arguments);
                }
                const prevStackLen = Array.isArray(this.undoStack) ? this.undoStack.length : 0;
                const ret = origUndo.apply(this, arguments);
                const nowStackLen = Array.isArray(this.undoStack) ? this.undoStack.length : 0;
                if (nowStackLen < prevStackLen && timelineFrames.length > 0) {
                    let matchedIdx = -1;
                    for (let i = cursor - 1; i >= 0; i--) {
                        if (timelineFrames[i].movesCount === this.movesCount) {
                            matchedIdx = i;
                            break;
                        }
                    }
                    cursor = matchedIdx >= 0 ? matchedIdx : Math.max(0, cursor - 1);
                    syncTimelineUI(this);
                }
                return ret;
            };
        }

        if (typeof proto.renderCurrentFrame === 'function') {
            const origRender = proto.renderCurrentFrame;
            proto.renderCurrentFrame = function (cellSize, boardSize) {
                const ret = origRender.apply(this, arguments);
                if (!this.isEditorMode && !this.isSimulatingInEditor && shadowGhost.active) {
                    drawShadowGhost(this, cellSize);
                }
                return ret;
            };
        }

        return true;
    }

    function wrapVictoryModal() {
        if (wrappedVictoryModal || typeof window.showVictoryModal !== 'function') return false;
        wrappedVictoryModal = true;

        const origShowVictory = window.showVictoryModal;
        window.showVictoryModal = function (gameInstance) {
            const g = gameInstance || window.game;

            // If triggered synchronously inside moveLolo, commit the winning move first so PB includes it
            if (pendingMove && pendingMove.game === g && !pendingMove.committed) {
                pushTimelineFrame(g, pendingMove.char);
                pendingMove.committed = true;
            }

            if (g && !g.isEditorMode && !g.isSimulatingInEditor) {
                const key = getLevelKey(g);
                const tape = getCurrentTape();
                if (tape) {
                    recordPBForLevel(key, g.movesCount, tape);
                }
            }

            const previewEl = document.getElementById('victory-share-preview');
            if (previewEl) {
                previewEl.classList.add('hidden');
            }

            const ret = origShowVictory.apply(this, arguments);
            syncTimelineUI(g);
            return ret;
        };
        return true;
    }

    /* ------------------------------------------------------------------------
       Boot URL Parsing & Initialization
       ------------------------------------------------------------------------ */
    function unpauseGameMaster() {
        try {
            if (window.CodecaineGameMaster && typeof window.CodecaineGameMaster.setPaused === 'function') {
                window.CodecaineGameMaster.setPaused(false);
            }
            if (window.CodecaineGameMaster && typeof window.CodecaineGameMaster.startGame === 'function' && window.__gmGamePaused) {
                window.CodecaineGameMaster.startGame();
            } else if (typeof window.__gmSetPaused === 'function' && window.__gmGamePaused) {
                window.__gmSetPaused(false);
            }
        } catch (_) {}
    }

    function applyBootUrlParams(gameInstance) {
        if (!gameInstance) return;
        try {
            const params = new URLSearchParams(window.location.search || '');
            const stageRaw = params.get('stage');
            const stageNum = stageRaw !== null ? parseInt(stageRaw, 10) : NaN;
            if (!Number.isNaN(stageNum) && stageNum >= 1 && stageNum <= 100) {
                if (gameInstance.currentMode !== 'campaign' || gameInstance.currentLevelIndex !== stageNum - 1) {
                    gameInstance.unlockedLevel = Math.max(gameInstance.unlockedLevel || 1, stageNum);
                    if (typeof gameInstance.loadLevel === 'function') {
                        gameInstance.loadLevel(stageNum - 1);
                    }
                }
            }

            const replayParam = sanitizeReplayTape(params.get('replay'));
            if (replayParam) {
                activateShadowGhost(gameInstance, replayParam, 'replay', replayParam.length);
                unpauseGameMaster();
            }
        } catch (_) {}
    }

    function initializeTimelineModule() {
        renderScrubberBarUI();
        wireControls();
        wrapEnginePrototype();
        wrapVictoryModal();

        const g = window.game;
        if (g && Array.isArray(g.grid) && g.grid.length > 0 && timelineFrames.length === 0) {
            resetTimeline(g);
        }
        if (g) {
            applyBootUrlParams(g);
            syncTimelineUI(g);
        }
    }

    window.CaineTimeline = {
        getFrames: () => timelineFrames,
        getCursor: () => cursor,
        getTape: () => getCurrentTape(),
        scrubTo: (idx) => scrubTo(window.game, idx),
        stepScrub: (delta) => stepScrub(window.game, delta),
        captureSnapshot: (gameInstance, tapeStr) => captureSnapshot(gameInstance || window.game, tapeStr),
        getPB: (levelKey) => getPBForLevel(levelKey || getLevelKey(window.game)),
        getAllPBs: () => loadPBStore(),
        togglePB: () => togglePBGhost(window.game),
        activateReplay: (tape, mode, moves) => activateShadowGhost(window.game, tape, mode || 'replay', moves),
        stopGhost: () => stopShadowGhost(window.game),
        getGhostState: () => ({
            active: shadowGhost.active,
            mode: shadowGhost.mode,
            moves: shadowGhost.moves,
            tape: shadowGhost.tape,
            waypoints: shadowGhost.waypoints.length,
            renderX: shadowGhost.renderX,
            renderY: shadowGhost.renderY
        }),
        buildReplayUrl: (gameInstance, tape) => buildReplayShareUrl(gameInstance || window.game, tape),
        syncUI: () => syncTimelineUI(window.game)
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(initializeTimelineModule, 0);
        }, { once: true });
    } else {
        initializeTimelineModule();
    }
})();
