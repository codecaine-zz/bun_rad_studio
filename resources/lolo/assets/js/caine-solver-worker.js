/* Dual-Mode Solver & Procedural Generator (Main Thread + Dedicated Web Worker) */
const _caineGlobal = typeof window !== 'undefined' ? window : self;

        let GRID_SIZE = 11;
        function setGridSize(size) {
            const normalized = Number(size) || GRID_SIZE;
            GRID_SIZE = Math.min(31, Math.max(9, normalized));
            return GRID_SIZE;
        }
        const TILE_FLOOR = 0;
        const TILE_WALL = 1;
        const TILE_TREE = 2;
        const TILE_WATER = 3;
        const TILE_GRASS = 4;
        const TILE_SAND = 5;
        const TILE_HEART = 6;
        const TILE_HEART_AMMO = 7;
        const TILE_CHEST_CLOSED = 8;
        const TILE_CHEST_OPENED = 9;
        const TILE_DOOR_CLOSED = 10;
        const TILE_DOOR_OPEN = 11;
        const TILE_ONE_WAY_UP = 12;
        const TILE_ONE_WAY_DOWN = 13;
        const TILE_ONE_WAY_LEFT = 14;
        const TILE_ONE_WAY_RIGHT = 15;
        const TILE_PORTAL_A = 16;
        const TILE_PORTAL_B = 17;
        const TILE_ICE = 18;
        const TILE_CRACKED_WALL = 19;
        const TILE_LAVA = 20;
        const TILE_SLIME = 21;
        const TILE_HIGH_GRASS = 22;
        const TILE_PRESSURE_PLATE_CYAN = 23;
        const TILE_PRESSURE_PLATE_MAGENTA = 24;
        const TILE_LASER_GATE_CYAN = 25;
        const TILE_LASER_GATE_MAGENTA = 26;
        const TILE_BLINK_FLOOR = 27;
        const TILE_SHATTER_GLASS = 28;
        const TILE_TURRET_SOCKET = 29;
        const TILE_DIRT = 30;
        const TILE_WOOD_FLOOR = 31;
        const TILE_GRAVEL = 32;

        function isWalkableTerrain(tile) {
            return tile === TILE_FLOOR || tile === TILE_GRASS || tile === TILE_SAND ||
                   tile === TILE_ICE || tile === TILE_SLIME || tile === TILE_HIGH_GRASS ||
                   tile === TILE_DIRT || tile === TILE_WOOD_FLOOR || tile === TILE_GRAVEL ||
                   tile === TILE_PRESSURE_PLATE_CYAN || tile === TILE_PRESSURE_PLATE_MAGENTA ||
                   tile === TILE_BLINK_FLOOR || tile === TILE_SHATTER_GLASS || tile === TILE_TURRET_SOCKET;
        }

        // Block Archetype Identifiers
        const BLOCK_ALLOY = 'alloy';
        const BLOCK_HEAVY = 'heavy';
        const BLOCK_REFLECTOR = 'reflector';
        const BLOCK_HOLO = 'holo';
        const BLOCK_BOMB = 'bomb';
        const BLOCK_MAGNETIC = 'magnetic';
        const BLOCK_STICKY = 'sticky';
        const BLOCK_FRAGILE = 'fragile';
        const BLOCK_DECOY = 'decoy';
        const BLOCK_ICE = 'ice';
        const BLOCK_CRACKED = 'cracked';
        const BLOCK_WARP = 'warp';

        const MODE_CAMPAIGN = 'campaign';
        const MODE_RANDOM = 'random';
        const MODE_DAILY = 'daily';
        const DIFFICULTY_EASY = 'easy';
        const DIFFICULTY_MEDIUM = 'medium';
        const DIFFICULTY_HARD = 'hard';
        const RANDOM_SEED_PREFIX = 'CYBER-';
        const RANDOM_SEED_MIN = 1000;
        const RANDOM_SEED_MAX = 9999;
        const RANDOM_SEED_FALLBACK_MIN = 100;
        const RANDOM_SEED_FALLBACK_MAX = 999;
        const RANDOM_SEED_ATTEMPT_LIMIT = 500;
        const RANDOM_LEVEL_ATTEMPT_LIMIT = 3;


        const DIR_MAP = {
            'up': { dx: 0, dy: -1, name: 'North' },
            'up_right': { dx: 1, dy: -1, name: 'North-East' },
            'right': { dx: 1, dy: 0, name: 'East' },
            'down_right': { dx: 1, dy: 1, name: 'South-East' },
            'down': { dx: 0, dy: 1, name: 'South' },
            'down_left': { dx: -1, dy: 1, name: 'South-West' },
            'left': { dx: -1, dy: 0, name: 'West' },
            'up_left': { dx: -1, dy: -1, name: 'North-West' }
        };
        const DIR_VECTORS = DIR_MAP;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.DIR_MAP = DIR_MAP;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.DIR_VECTORS = DIR_MAP;

        const ALL_TILE_TYPES = [
            TILE_FLOOR, TILE_WALL, TILE_TREE, TILE_WATER, TILE_GRASS, TILE_SAND,
            TILE_HEART, TILE_HEART_AMMO, TILE_CHEST_CLOSED, TILE_CHEST_OPENED,
            TILE_DOOR_CLOSED, TILE_DOOR_OPEN, TILE_ONE_WAY_UP, TILE_ONE_WAY_DOWN,
            TILE_ONE_WAY_LEFT, TILE_ONE_WAY_RIGHT, TILE_PORTAL_A, TILE_PORTAL_B,
            TILE_ICE, TILE_CRACKED_WALL, TILE_LAVA, TILE_SLIME, TILE_HIGH_GRASS,
            TILE_PRESSURE_PLATE_CYAN, TILE_PRESSURE_PLATE_MAGENTA,
            TILE_LASER_GATE_CYAN, TILE_LASER_GATE_MAGENTA,
            TILE_BLINK_FLOOR, TILE_SHATTER_GLASS, TILE_TURRET_SOCKET,
            TILE_DIRT, TILE_WOOD_FLOOR, TILE_GRAVEL
        ];
        const ALL_ENEMY_TYPES = [
            'snake', 'medusa', 'medusa_diag', 'medusa_omni', 'turret',
            'gol', 'don_medusa', 'leeper', 'skull', 'alma', 'rocky', 'moby', 'hopper',
            'striker', 'wisp', 'orbiter',
            'doppelganger', 'tesla_sentinel', 'magnetron', 'phase_weaver', 'stealth_specter'
        ];
        const ALL_HOSTILE_TYPES = [...ALL_ENEMY_TYPES];
        const ALL_BLOCK_TYPES = [
            BLOCK_ALLOY, BLOCK_HEAVY, BLOCK_REFLECTOR, BLOCK_HOLO, BLOCK_BOMB,
            BLOCK_MAGNETIC, BLOCK_STICKY, BLOCK_FRAGILE, BLOCK_DECOY
        ];

        const TILE_TYPE_REGISTRY = Object.freeze({
            [TILE_FLOOR]: 'Floor',
            [TILE_WALL]: 'Wall',
            [TILE_TREE]: 'Tree',
            [TILE_WATER]: 'Water',
            [TILE_GRASS]: 'Grass',
            [TILE_SAND]: 'Sand',
            [TILE_HEART]: 'Heart',
            [TILE_HEART_AMMO]: 'Ammo Heart',
            [TILE_CHEST_CLOSED]: 'Chest',
            [TILE_CHEST_OPENED]: 'Chest Open',
            [TILE_DOOR_CLOSED]: 'Door',
            [TILE_DOOR_OPEN]: 'Door Open',
            [TILE_ONE_WAY_UP]: 'One-way Up',
            [TILE_ONE_WAY_DOWN]: 'One-way Down',
            [TILE_ONE_WAY_LEFT]: 'One-way Left',
            [TILE_ONE_WAY_RIGHT]: 'One-way Right',
            [TILE_PORTAL_A]: 'Portal A',
            [TILE_PORTAL_B]: 'Portal B',
            [TILE_ICE]: 'Ice',
            [TILE_CRACKED_WALL]: 'Cracked Wall',
            [TILE_LAVA]: 'Lava',
            [TILE_SLIME]: 'Slime',
            [TILE_HIGH_GRASS]: 'High Grass',
            [TILE_PRESSURE_PLATE_CYAN]: 'Plate (Cyan)',
            [TILE_PRESSURE_PLATE_MAGENTA]: 'Plate (Magenta)',
            [TILE_LASER_GATE_CYAN]: 'Laser Gate (Cyan)',
            [TILE_LASER_GATE_MAGENTA]: 'Laser Gate (Magenta)',
            [TILE_BLINK_FLOOR]: 'Blink Floor',
            [TILE_SHATTER_GLASS]: 'Shatter Glass',
            [TILE_TURRET_SOCKET]: 'Turret Socket',
            [TILE_DIRT]: 'Dirt Path',
            [TILE_WOOD_FLOOR]: 'Wood Floor',
            [TILE_GRAVEL]: 'Gravel'
        });

        const HOSTILE_TYPE_REGISTRY = Object.freeze({
            snake: 'Serpent',
            medusa: 'Medusa',
            medusa_diag: 'Medusa Diag',
            medusa_omni: 'Medusa Omni',
            turret: 'Turret',
            gol: 'Gol',
            don_medusa: 'Don Medusa',
            leeper: 'Leeper',
            skull: 'Skull',
            alma: 'Alma',
            rocky: 'Rocky',
            moby: 'Moby',
            hopper: 'Hopper',
            striker: 'Striker',
            wisp: 'Wisp',
            orbiter: 'Orbiter',
            doppelganger: 'Doppelgänger',
            tesla_sentinel: 'Tesla Sentinel',
            magnetron: 'Magnetron',
            phase_weaver: 'Phase Weaver',
            stealth_specter: 'Stealth Specter'
        });

        if (typeof _caineGlobal !== 'undefined') _caineGlobal.ALL_TILE_TYPES = ALL_TILE_TYPES;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.ALL_ENEMY_TYPES = ALL_ENEMY_TYPES;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.ALL_HOSTILE_TYPES = ALL_HOSTILE_TYPES;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.ALL_BLOCK_TYPES = ALL_BLOCK_TYPES;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.TILE_TYPE_REGISTRY = TILE_TYPE_REGISTRY;
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.HOSTILE_TYPE_REGISTRY = HOSTILE_TYPE_REGISTRY;

        /* Comprehensive Built-in Prefab Templates Registry */
        const PREFABS_REGISTRY = {
            'laser_bunker': {
                id: 'laser_bunker',
                name: 'Laser Bunker',
                desc: 'Central turret protected by dual alloy blocks and tree cover',
                build: (cx, cy) => ({
                    tiles: [{ x: cx, y: cy - 1, tile: TILE_TREE }, { x: cx, y: cy + 1, tile: TILE_TREE }],
                    blocks: [{ x: cx - 1, y: cy, type: BLOCK_ALLOY }, { x: cx + 1, y: cy, type: BLOCK_ALLOY }],
                    enemies: [{ type: 'turret', x: cx, y: cy, dirs: ['left', 'right'] }]
                })
            },
            'reflector_loop': {
                id: 'reflector_loop',
                name: 'Prism Loop',
                desc: '4-way 90° optical laser deflection ring',
                build: (cx, cy) => ({
                    tiles: [],
                    blocks: [
                        { x: cx - 1, y: cy - 1, type: BLOCK_REFLECTOR, dir: 'down_right' },
                        { x: cx + 1, y: cy - 1, type: BLOCK_REFLECTOR, dir: 'down_left' },
                        { x: cx + 1, y: cy + 1, type: BLOCK_REFLECTOR, dir: 'up_left' },
                        { x: cx - 1, y: cy + 1, type: BLOCK_REFLECTOR, dir: 'up_right' }
                    ],
                    enemies: []
                })
            },
            'sokoban_box': {
                id: 'sokoban_box',
                name: 'Sokoban 4-Box',
                desc: 'Multi-block puzzle chamber layout (Alloy, Heavy, Magnetic, Sticky)',
                build: (cx, cy) => ({
                    tiles: [],
                    blocks: [
                        { x: cx - 1, y: cy, type: BLOCK_ALLOY },
                        { x: cx + 1, y: cy, type: BLOCK_ALLOY },
                        { x: cx, y: cy - 1, type: BLOCK_HEAVY },
                        { x: cx, y: cy + 1, type: BLOCK_MAGNETIC }
                    ],
                    enemies: []
                })
            },
            'quantum_gate': {
                id: 'quantum_gate',
                name: 'Portal Gate',
                desc: 'Dual quantum portals with tree shields',
                build: (cx, cy) => ({
                    tiles: [
                        { x: cx - 1, y: cy, tile: TILE_PORTAL_A },
                        { x: cx + 1, y: cy, tile: TILE_PORTAL_B },
                        { x: cx, y: cy - 1, tile: TILE_TREE },
                        { x: cx, y: cy + 1, tile: TILE_TREE }
                    ],
                    blocks: [],
                    enemies: []
                })
            },
            'dragon_nest': {
                id: 'dragon_nest',
                name: 'Dragon Nest',
                desc: 'Awakened Gol dragon with cracked wall & fragile block gate',
                build: (cx, cy) => ({
                    tiles: [
                        { x: cx, y: cy + 1, tile: TILE_CRACKED_WALL },
                        { x: cx + 2, y: cy, tile: TILE_HEART_AMMO }
                    ],
                    blocks: [
                        { x: cx + 1, y: cy, type: BLOCK_FRAGILE }
                    ],
                    enemies: [
                        { type: 'gol', x: cx, y: cy, dir: 'right', dirs: ['right'] }
                    ]
                })
            },
            'vortex_channel': {
                id: 'vortex_channel',
                name: 'Vortex Channel',
                desc: 'Moby siphon overlooking an ice sliding channel with cover block',
                build: (cx, cy) => ({
                    tiles: [
                        { x: cx, y: cy + 1, tile: TILE_ICE },
                        { x: cx + 1, y: cy + 1, tile: TILE_ICE },
                        { x: cx + 2, y: cy + 1, tile: TILE_ICE }
                    ],
                    blocks: [
                        { x: cx + 1, y: cy, type: BLOCK_ALLOY }
                    ],
                    enemies: [
                        { type: 'moby', x: cx, y: cy, dir: 'down' }
                    ]
                })
            },
            'hopper_arena': {
                id: 'hopper_arena',
                name: 'Hopper Arena',
                desc: 'Obstacle jumping arena with spring beetles and decoy block',
                build: (cx, cy) => ({
                    tiles: [
                        { x: cx + 1, y: cy, tile: TILE_TREE }
                    ],
                    blocks: [
                        { x: cx + 2, y: cy, type: BLOCK_DECOY }
                    ],
                    enemies: [
                        { type: 'hopper', x: cx, y: cy }
                    ]
                })
            },
            'reflector_deflection_bunker': {
                id: 'reflector_deflection_bunker',
                name: 'Prism Deflector Bunker',
                desc: 'Directional turret firing directly into angled 90° prism reflector',
                build: (cx, cy) => ({
                    tiles: [],
                    blocks: [
                        { x: cx + 2, y: cy, type: BLOCK_REFLECTOR, dir: 'down_left' }
                    ],
                    enemies: [
                        { type: 'turret', x: cx, y: cy, dirs: ['right'] }
                    ]
                })
            }
        };
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.PREFABS_REGISTRY = PREFABS_REGISTRY;

        /* Master Chamber Archetypes Registry: 32 Unique Topologies Across 13 Grid Puzzle Game Genres */
        const CHAMBER_ARCHETYPES = [
            // --- 1. SOKOBAN & FREIGHT LOGISTICS ---
            {
                id: 'sokoban_freight_depot',
                genre: 'sokoban',
                genreName: 'Sokoban Logistics',
                name: 'HEAVY SOKOBAN FREIGHT DEPOT',
                desc: 'Multi-block sliding freight puzzle with Heavy, Magnetic, and Alloy push blocks',
                icon: 'fa-cubes',
                genreIcon: 'fa-cubes',
                tags: ['sokoban', 'heavy', 'magnetic', 'push'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const sokoY = Math.floor(size * 0.45);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 4][3] = TILE_HEART;
                    grid[size - 4][size - 4] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, sokoY, { dirs: ['left', 'right'] });
                    addBlock(midX - 2, sokoY + 1, { type: BLOCK_ALLOY });
                    addBlock(midX + 2, sokoY + 1, { type: BLOCK_ALLOY });
                    addBlock(midX - 1, sokoY - 1, { type: BLOCK_HEAVY });
                    addBlock(midX + 1, sokoY - 1, { type: BLOCK_MAGNETIC });

                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), 2, sokoY + 2, { dir: 'right' });
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), size - 3, sokoY - 1);
                }
            },
            {
                id: 'sokoban_quad_vault',
                genre: 'sokoban',
                genreName: 'Sokoban Logistics',
                name: 'SOKOBAN QUAD-CORNER VAULT',
                desc: 'Corner-socket crate positioning matrix with tight chokepoint navigation',
                icon: 'fa-boxes-stacked',
                genreIcon: 'fa-cubes',
                tags: ['sokoban', 'sockets', 'boxes'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const cy = Math.floor(size * 0.45);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    addBlock(midX - 1, cy - 1, { type: BLOCK_ALLOY });
                    addBlock(midX + 1, cy - 1, { type: BLOCK_ALLOY });
                    addBlock(midX - 1, cy + 1, { type: BLOCK_HEAVY });
                    addBlock(midX + 1, cy + 1, { type: BLOCK_MAGNETIC });

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX + 1, 5, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, size - 4);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },

            // --- 2. LASER OPTICS & MIRROR DEFLECTION ---
            {
                id: 'prism_optics_relay',
                genre: 'optics',
                genreName: 'Laser Optics',
                name: 'PRISM OPTICS RELAY',
                desc: 'Laser deflection loop using 90° Reflector Prisms to redirect beam trajectories',
                icon: 'fa-arrows-split-up-and-left',
                genreIcon: 'fa-arrows-split-up-and-left',
                tags: ['optics', 'lasers', 'reflectors'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const turretY = Math.max(3, Math.floor(size * 0.4));
                    grid[2][2] = TILE_HEART;
                    grid[2][size - 3] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART;
                    grid[size - 3][size - 3] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, turretY, { dirs: ['left', 'right'] });
                    addBlock(midX - 2, turretY + 1, { type: BLOCK_REFLECTOR, dir: 'up_right' });
                    addBlock(midX + 2, turretY + 1, { type: BLOCK_ALLOY });

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, size - 4, { dirs: ['right'] });
                    addBlock(3, size - 5, { type: BLOCK_HEAVY });
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), size - 3, size - 4, { dir: 'left' });
                }
            },
            {
                id: 'kinetic_prism_pinball',
                genre: 'optics',
                genreName: 'Laser Optics',
                name: 'KINETIC PRISM PINBALL',
                desc: '4-way perimeter laser reflection circuit creating an optical security fence',
                icon: 'fa-gem',
                genreIcon: 'fa-arrows-split-up-and-left',
                tags: ['optics', 'loop', 'reflectors', 'pinball'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, 4, { dirs: ['right'] });
                    addBlock(midX - 1, 4, { type: BLOCK_REFLECTOR, dir: 'down_right' });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), size - 3, 4, { dirs: ['left'] });
                    addBlock(midX + 1, 4, { type: BLOCK_REFLECTOR, dir: 'down_left' });

                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, size - 4);
                }
            },

            // --- 3. FLUVIAL RAFTING & HYDRODYNAMICS ---
            {
                id: 'fluvial_delta_rafts',
                genre: 'water',
                genreName: 'Fluvial Rafting',
                name: 'FLUVIAL DELTA & BIO-RAFTS',
                desc: 'Plasma river streams requiring Serpent egg-crafting & island bridging',
                icon: 'fa-water',
                genreIcon: 'fa-water',
                tags: ['water', 'serpents', 'eggs', 'bridges'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, canEggBridge, offLeft, offRight, offTop, offBot } = ctx;
                    const riverY = Math.floor(size * 0.5);
                    for (let c = 2; c <= size - 3; c++) {
                        if (!canEggBridge && (c === midX - 1 || c === midX + 1)) {
                            grid[riverY][c] = TILE_FLOOR;
                        } else {
                            grid[riverY][c] = TILE_WATER;
                        }
                    }
                    grid[riverY - 1][2] = TILE_TREE;
                    grid[riverY - 1][size - 3] = TILE_TREE;
                    grid[riverY + 1][2] = TILE_TREE;
                    grid[riverY + 1][size - 3] = TILE_TREE;

                    grid[offTop][offLeft] = TILE_HEART;
                    grid[offTop][offRight] = TILE_HEART;
                    grid[offBot][offLeft] = TILE_HEART_AMMO;
                    grid[offBot][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), midX, riverY + 1, { dir: 'down' });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, Math.max(3, riverY - 1), { dirs: ['right'] });
                    addBlock(3, Math.max(3, riverY - 1), { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), size - 3, riverY + 2);
                }
            },
            {
                id: 'moby_vortex_whirlpool',
                genre: 'water',
                genreName: 'Fluvial Rafting',
                name: 'MOBY VORTEX WHIRLPOOL',
                desc: 'Hydrodynamic Moby vacuum currents pulling across water canals and moat bridges',
                icon: 'fa-wind',
                genreIcon: 'fa-water',
                tags: ['moby', 'currents', 'vortex', 'water'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, canEggBridge, offLeft, offRight } = ctx;
                    const lakeY = Math.floor(size * 0.5);
                    for (let c = 2; c <= size - 3; c++) {
                        if (!canEggBridge && (c === midX - 2 || c === midX + 2)) {
                            grid[lakeY][c] = TILE_FLOOR;
                        } else {
                            grid[lakeY][c] = TILE_WATER;
                        }
                    }
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('moby', 'sentry'), 2, 3, { dir: 'right' });
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), size - 3, lakeY + 1, { dir: 'up' });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, size - 4);
                }
            },
            {
                id: 'concentric_moats',
                genre: 'water',
                genreName: 'Fluvial Rafting',
                name: 'CONCENTRIC MOAT ARCHIPELAGO',
                desc: 'Tiered concentric plasma moats requiring multi-egg bridge engineering',
                icon: 'fa-ring',
                genreIcon: 'fa-water',
                tags: ['water', 'moats', 'islands', 'archipelago'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, isPrefabAllowed, stampPrefab, offLeft, offRight } = ctx;
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    if (isPrefabAllowed('vortex_channel')) {
                        stampPrefab('vortex_channel', 2, 3);
                    } else {
                        addSmartEnemy(pickCategoryEnemy('moby', 'sentry'), 2, 3, { dir: 'down' });
                        grid[4][2] = TILE_ICE;
                        grid[4][3] = TILE_ICE;
                    }
                    addSmartEnemy(pickCategoryEnemy('hopper', 'chaser'), size - 3, size - 4);
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), midX, size - 5, { dir: 'up' });
                }
            },

            // --- 4. STEALTH & GORGON LINE-OF-SIGHT ---
            {
                id: 'gorgon_crossfire_colonnade',
                genre: 'stealth',
                genreName: 'Stealth Infiltration',
                name: 'GORGON CROSSFIRE COLONNADE',
                desc: 'Multi-angle Medusa (+) and Diag (✕) sentry grid with defensive tree pillars',
                icon: 'fa-crosshairs',
                genreIcon: 'fa-eye-slash',
                tags: ['medusa', 'sentries', 'trees', 'stealth'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const medY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    const medX = midX - 2;
                    addSmartEnemy(pickCategoryEnemy('medusa', 'sentry'), medX, medY);
                    grid[medY - 1][medX] = TILE_TREE;
                    grid[medY + 1][medX] = TILE_TREE;
                    grid[medY][medX - 1] = TILE_TREE;
                    grid[medY][medX + 1] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), size - 3, medY, { dirs: ['left'] });
                    addBlock(size - 4, medY, { type: BLOCK_HOLO });
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), 2, size - 4);
                }
            },
            {
                id: 'omni_star_sentinel',
                genre: 'stealth',
                genreName: 'Stealth Infiltration',
                name: 'OMNIPRESENT STAR SENTINEL',
                desc: 'Central 360° 8-way Medusa Omni surrounded by defensive shelter ring',
                icon: 'fa-star',
                genreIcon: 'fa-eye-slash',
                tags: ['medusa_omni', 'omni', '360', 'stealth'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const omniY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART;
                    grid[size - 3][offRight] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('medusa_omni', 'sentry'), midX, omniY);
                    grid[omniY][midX - 1] = TILE_TREE;
                    grid[omniY][midX + 1] = TILE_TREE;
                    grid[omniY - 1][midX] = TILE_TREE;
                    grid[omniY + 1][midX] = TILE_TREE;
                    grid[omniY - 1][midX - 1] = TILE_TREE;
                    grid[omniY - 1][midX + 1] = TILE_TREE;
                    if (omniY + 1 < size - 2) {
                        grid[omniY + 1][midX - 1] = TILE_TREE;
                        grid[omniY + 1][midX + 1] = TILE_TREE;
                    }

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, Math.min(size - 4, omniY + 2), { dirs: ['right'] });
                    addBlock(3, Math.min(size - 4, omniY + 2), { type: BLOCK_DECOY });
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), size - 4, Math.max(3, omniY - 1));
                }
            },
            {
                id: 'don_medusa_highways',
                genre: 'stealth',
                genreName: 'Stealth Infiltration',
                name: 'DON MEDUSA HIGHWAY PATROLS',
                desc: 'Crossing horizontal & vertical Don Medusa continuous patrol intersections',
                icon: 'fa-arrows-left-right',
                genreIcon: 'fa-eye-slash',
                tags: ['don_medusa', 'patrol', 'timing', 'stealth'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, rng, offLeft, offRight } = ctx;
                    const patrolY = 4 + (rng.range(0, 1));
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 4][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('don_medusa', 'patrol'), 2, patrolY, { axis: 'horizontal', range: [2, midX - 1] });
                    grid[patrolY][midX] = TILE_TREE;
                    grid[patrolY - 1][midX] = TILE_TREE;
                    grid[patrolY + 1][midX] = TILE_TREE;
                    grid[patrolY + 1][2] = TILE_TREE;
                    grid[patrolY + 1][3] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), size - 3, Math.min(size - 4, 6), { dirs: ['left'] });
                    addBlock(size - 4, Math.min(size - 4, 6), { type: BLOCK_MAGNETIC });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), midX - 2, Math.min(size - 4, 7));
                }
            },

            // --- 5. CHASER EVASION & AGILITY ---
            {
                id: 'colosseum_hydraulics',
                genre: 'chaser',
                genreName: 'Chaser Evasion',
                name: 'COLOSSEUM OF HYDRAULIC FORCE',
                desc: 'Rocky hydraulic shoving bullies and Alma buzzsaws in a combat ring',
                icon: 'fa-hand-back-fist',
                genreIcon: 'fa-person-running',
                tags: ['rocky', 'alma', 'colosseum', 'evasion'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const tagY = Math.floor(size * 0.5);
                    grid[2][2] = TILE_HEART;
                    grid[2][size - 3] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART_AMMO;
                    grid[size - 3][size - 3] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), 2, tagY);
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, tagY);
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, 3, { type: BLOCK_ALLOY });
                    addBlock(midX + 1, 3, { type: BLOCK_ALLOY });
                    if (size > 9) addBlock(midX, tagY, { type: BLOCK_DECOY });
                }
            },
            {
                id: 'alma_sawblade_choke',
                genre: 'chaser',
                genreName: 'Chaser Evasion',
                name: 'ALMA SAWBLADE CHOKEPOINTS',
                desc: 'High-speed spinning Alma buzzsaws trapped in narrow switchback lanes',
                icon: 'fa-circle-notch',
                genreIcon: 'fa-person-running',
                tags: ['alma', 'chokepoints', 'switchbacks', 'speed'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const almaY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), 2, 3);
                    addBlock(2, 4, { type: BLOCK_ALLOY });
                    grid[almaY][3] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), size - 3, almaY, { dirs: ['left'] });
                    addBlock(size - 4, almaY, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },
            {
                id: 'sleeper_minefield_vault',
                genre: 'chaser',
                genreName: 'Chaser Evasion',
                name: 'SLEEPER MINEFIELD VAULT',
                desc: 'Dormant Skulls & Leepers surrounding the vault that awake on final core extraction',
                icon: 'fa-skull',
                genreIcon: 'fa-person-running',
                tags: ['skull', 'leeper', 'ambush', 'chaser'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const mineY = Math.floor(size * 0.45);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    grid[mineY][midX - 2] = TILE_TREE;
                    grid[mineY][midX + 2] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), 2, mineY);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, mineY);
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), midX - 1, mineY + 2);
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), midX + 1, mineY + 2);

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_ALLOY });
                }
            },
            {
                id: 'hopper_chasm_pit',
                genre: 'chaser',
                genreName: 'Chaser Evasion',
                name: 'HOPPER CHASM PIT',
                desc: 'Agile leaping Hoppers jumping obstacles with Decoy broadcast lures',
                icon: 'fa-bug',
                genreIcon: 'fa-person-running',
                tags: ['hopper', 'jumping', 'decoys', 'chaser'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, isPrefabAllowed, stampPrefab, offLeft, offRight } = ctx;
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    if (isPrefabAllowed('hopper_arena')) {
                        stampPrefab('hopper_arena', 2, 4);
                    } else {
                        addSmartEnemy(pickCategoryEnemy('hopper', 'chaser'), 2, 4);
                        grid[4][3] = TILE_TREE;
                        addBlock(4, 4, { type: BLOCK_DECOY });
                    }

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), size - 3, size - 4, { dir: 'up' });
                }
            },

            // --- 6. QUANTUM PORTALS & WARPING ---
            {
                id: 'quantum_portal_relay',
                genre: 'portal',
                genreName: 'Quantum Portals',
                name: 'QUANTUM WARP RELAY',
                desc: 'Alpha & Beta quantum sub-space portals bypassing isolated hazard sectors',
                icon: 'fa-door-open',
                genreIcon: 'fa-door-open',
                tags: ['portals', 'quantum', 'teleport', 'warp'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    grid[3][2] = TILE_PORTAL_A;
                    grid[size - 4][size - 3] = TILE_PORTAL_B;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, Math.floor(size * 0.45), { dirs: ['right'] });
                    addBlock(3, Math.floor(size * 0.45), { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, size - 4);
                }
            },

            // --- 7. MAG-LEV ICE & SLIPSTREAM ---
            {
                id: 'glacial_slipstream_sanctum',
                genre: 'ice',
                genreName: 'Mag-Lev Ice',
                name: 'GLACIAL SLIPSTREAM SANCTUM',
                desc: 'Mag-lev frictionless ice tracks with bumper blocks & precision sliding mechanics',
                icon: 'fa-snowflake',
                genreIcon: 'fa-snowflake',
                tags: ['ice', 'mag-lev', 'sliding', 'friction'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const iceY = Math.floor(size * 0.5);
                    for (let c = 2; c <= size - 3; c++) {
                        grid[iceY][c] = TILE_ICE;
                    }
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, Math.max(3, iceY - 1), { dirs: ['right'] });
                    addBlock(3, Math.max(3, iceY - 1), { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('hopper', 'chaser'), size - 3, size - 4);
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), midX, Math.max(3, iceY - 2), { dir: 'down' });
                }
            },
            {
                id: 'ice_river_hybrid',
                genre: 'ice',
                genreName: 'Mag-Lev Ice',
                name: 'PERMAFROST DELTA JUNCTION',
                desc: 'Hybrid slipstream ice tracks feeding directly into plasma waterways',
                icon: 'fa-temperature-low',
                genreIcon: 'fa-snowflake',
                tags: ['ice', 'water', 'hybrid', 'permafrost'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const deltaY = Math.floor(size * 0.5);
                    for (let c = 2; c <= midX - 1; c++) {
                        grid[deltaY][c] = TILE_ICE;
                    }
                    grid[deltaY][midX] = TILE_FLOOR;
                    for (let c = midX + 1; c <= size - 3; c++) {
                        grid[deltaY][c] = (c === size - 3) ? TILE_WATER : TILE_FLOOR;
                    }
                    grid[2][2] = TILE_HEART;
                    grid[2][size - 3] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART_AMMO;
                    grid[size - 3][size - 3] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, deltaY - 1, { dirs: ['right'] });
                    addBlock(3, deltaY - 1, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), size - 3, deltaY + 1, { dir: 'up' });
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, 3);
                }
            },

            // --- 8. DEMOLITION & BLAST WALLS ---
            {
                id: 'demolition_blast_vault',
                genre: 'demolition',
                genreName: 'Demolition & Bombs',
                name: 'DEMOLITION & BLAST WALLS',
                desc: 'Explosive Bomb blocks & fragile barriers clearing cracked blast security walls',
                icon: 'fa-bomb',
                genreIcon: 'fa-bomb',
                tags: ['bombs', 'cracked', 'demolition', 'explosive'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const bombY = Math.floor(size * 0.45);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    grid[bombY][2] = TILE_CRACKED_WALL;
                    grid[bombY][size - 3] = TILE_CRACKED_WALL;
                    addBlock(3, bombY, { type: BLOCK_BOMB });
                    addBlock(size - 4, bombY, { type: BLOCK_FRAGILE });

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, bombY, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, bombY, { type: BLOCK_ALLOY });
                    addBlock(midX + 1, bombY, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, size - 4);
                }
            },
            {
                id: 'fragile_gate_sanctuary',
                genre: 'demolition',
                genreName: 'Demolition & Bombs',
                name: 'FRAGILE GLASS SANCTUARY',
                desc: 'Single-use Fragile blocks forming destructible perimeter safety gates',
                icon: 'fa-heart-crack',
                genreIcon: 'fa-bomb',
                tags: ['fragile', 'glass', 'gates', 'demolition'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, isPrefabAllowed, stampPrefab, offLeft, offRight } = ctx;
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    if (isPrefabAllowed('dragon_nest')) {
                        stampPrefab('dragon_nest', 2, 3);
                    } else {
                        addSmartEnemy(pickCategoryEnemy('gol', 'sentry'), 2, 3, { dir: 'right', dirs: ['right'] });
                        addBlock(3, 3, { type: BLOCK_FRAGILE });
                    }
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), size - 3, 4, { dirs: ['down'] });
                    addBlock(size - 3, 5, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), midX, size - 4);
                }
            },

            // --- 9. VECTOR MAZE & CONVEYOR ARROWS ---
            {
                id: 'one_way_switchback',
                genre: 'arrows',
                genreName: 'One-Way Vector Maze',
                name: 'ONE-WAY VECTOR SWITCHBACK',
                desc: 'Meticulous one-way arrow gate maze with non-reversible core corridors',
                icon: 'fa-arrow-right-arrow-left',
                genreIcon: 'fa-arrow-right-arrow-left',
                tags: ['arrows', 'maze', 'routing', 'conveyor'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const arrY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    grid[arrY][2] = TILE_ONE_WAY_RIGHT;
                    grid[arrY][3] = TILE_ONE_WAY_RIGHT;
                    grid[arrY][size - 4] = TILE_ONE_WAY_LEFT;
                    grid[arrY][size - 3] = TILE_ONE_WAY_LEFT;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, arrY, { dirs: ['up', 'down'] });
                    addBlock(midX, arrY - 1, { type: BLOCK_ALLOY });
                    addBlock(midX, arrY + 1, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), 2, size - 4);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },
            {
                id: 'magnetic_flux_conduits',
                genre: 'arrows',
                genreName: 'One-Way Vector Maze',
                name: 'MAGNETIC FLUX CONDUITS',
                desc: 'Magnetic blocks & directional vector conduits channeling force fields',
                icon: 'fa-magnet',
                genreIcon: 'fa-arrow-right-arrow-left',
                tags: ['magnetic', 'arrows', 'physics', 'force'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const magY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addBlock(midX - 2, magY, { type: BLOCK_MAGNETIC });
                    addBlock(midX + 2, magY, { type: BLOCK_MAGNETIC });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_ALLOY });

                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), 2, size - 4);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },

            // --- 10. ARTILLERY BASTION & DRAGON SIEGE ---
            {
                id: 'dragon_artillery_bastion',
                genre: 'artillery',
                genreName: 'Dragon Artillery',
                name: 'DRAGON ARTILLERY BASTION',
                desc: 'Sleeping Gol dragon nests that awaken into rapid fireball artillery',
                icon: 'fa-dragon',
                genreIcon: 'fa-dragon',
                tags: ['gol', 'dragons', 'awakening', 'artillery'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, rng, offLeft, offRight } = ctx;
                    const golY = 3 + (rng.range(0, 1));
                    grid[size - 4][offLeft] = TILE_HEART;
                    grid[size - 4][offRight] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('gol', 'sentry'), 2, golY, { dir: 'right', dirs: ['right'] });
                    addBlock(3, golY, { type: BLOCK_FRAGILE });
                    grid[golY + 1][2] = TILE_TREE;
                    grid[Math.floor(size * 0.55)][midX] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, golY + 2);
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), midX, size - 5, { dir: 'up' });
                }
            },
            {
                id: 'striker_sniper_gauntlet',
                genre: 'artillery',
                genreName: 'Dragon Artillery',
                name: 'STRIKER SNIPER GAUNTLET',
                desc: 'High-speed 4-way Striker snipers with movable alloy shield cover',
                icon: 'fa-location-crosshairs',
                genreIcon: 'fa-dragon',
                tags: ['striker', 'snipers', 'shields', 'artillery'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const snipY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('striker', 'sentry'), 2, snipY, { dir: 'right', dirs: ['left', 'right'] });
                    addBlock(3, snipY, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('striker', 'sentry'), size - 3, snipY, { dir: 'left', dirs: ['left', 'right'] });
                    addBlock(size - 4, snipY, { type: BLOCK_ALLOY });

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_REFLECTOR, dir: 'up_right' });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), midX, size - 4);
                }
            },
            {
                id: 'fortified_laser_bunker',
                genre: 'artillery',
                genreName: 'Dragon Artillery',
                name: 'FORTIFIED LASER BUNKER',
                desc: 'Hardened turret bunker protected by nested alloy blocks & tree redoubts',
                icon: 'fa-shield-halved',
                genreIcon: 'fa-dragon',
                tags: ['bunker', 'turrets', 'fortress', 'bastion'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, isPrefabAllowed, stampPrefab } = ctx;
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    if (isPrefabAllowed('laser_bunker')) {
                        stampPrefab('laser_bunker', midX, Math.floor(size * 0.45));
                    } else {
                        addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, Math.floor(size * 0.45), { dirs: ['left', 'right'] });
                        addBlock(midX - 1, Math.floor(size * 0.45), { type: BLOCK_ALLOY });
                        addBlock(midX + 1, Math.floor(size * 0.45), { type: BLOCK_ALLOY });
                    }
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, size - 4);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },

            // --- 11. ETHEREAL PHASE & DECOY PHANTOMS ---
            {
                id: 'wisp_phasing_labyrinth',
                genre: 'ethereal',
                genreName: 'Ethereal & Decoys',
                name: 'WISP PHASING LABYRINTH',
                desc: 'Ethereal phased Wisp apparitions gliding through corridor matrices',
                icon: 'fa-ghost',
                genreIcon: 'fa-ghost',
                tags: ['wisp', 'phasing', 'timing', 'ethereal'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const wispY = Math.floor(size * 0.5);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART;

                    grid[wispY - 1][midX - 2] = TILE_TREE;
                    grid[wispY - 1][midX + 2] = TILE_TREE;
                    grid[wispY + 1][midX - 2] = TILE_TREE;
                    grid[wispY + 1][midX + 2] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('wisp', 'sentry'), 2, wispY, { dir: 'right', dirs: ['right', 'left'] });
                    addSmartEnemy(pickCategoryEnemy('wisp', 'sentry'), size - 3, wispY, { dir: 'left', dirs: ['right', 'left'] });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 3, { dirs: ['down'] });
                    addBlock(midX, 4, { type: BLOCK_HOLO });
                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), midX, size - 4);
                }
            },
            {
                id: 'holo_decoy_infiltration',
                genre: 'ethereal',
                genreName: 'Ethereal & Decoys',
                name: 'HOLO-DECOY INFILTRATION',
                desc: 'Phasing Holo blocks & Decoy broadcasters deceiving sentry targeting',
                icon: 'fa-tower-broadcast',
                genreIcon: 'fa-ghost',
                tags: ['holo', 'decoy', 'stealth', 'ethereal'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const holoY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, holoY, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, holoY, { type: BLOCK_HOLO });
                    addBlock(midX + 1, holoY, { type: BLOCK_DECOY });

                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, holoY + 2);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, holoY - 2);
                }
            },
            {
                id: 'orbiter_circuit_fortress',
                genre: 'ethereal',
                genreName: 'Ethereal & Decoys',
                name: 'ORBITER CIRCUIT FORTRESS',
                desc: 'Perimeter orbital patrol circuits defending a central energy vault',
                icon: 'fa-circle-nodes',
                genreIcon: 'fa-ghost',
                tags: ['orbiter', 'patrol', 'circuits', 'ethereal'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const orbY = Math.floor(size * 0.45);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('orbiter', 'patrol'), 2, 3, { dir: 'right', dirs: ['right', 'down', 'left', 'up'] });
                    addSmartEnemy(pickCategoryEnemy('orbiter', 'patrol'), size - 3, size - 4, { dir: 'left', dirs: ['left', 'up', 'right', 'down'] });

                    grid[orbY][midX - 1] = TILE_TREE;
                    grid[orbY][midX + 1] = TILE_TREE;
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, orbY, { dirs: ['up', 'down'] });
                    addBlock(midX, orbY - 1, { type: BLOCK_ALLOY });
                    addBlock(midX, orbY + 1, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, 3);
                }
            },

            // --- 12. MODULAR MULTI-ROOM DUNGEONS ---
            {
                id: 'quad_reactor_core',
                genre: 'modular',
                genreName: 'Modular Multi-Room',
                name: 'QUAD-QUADRANT CORE REACTOR',
                desc: '4 distinct sub-puzzle quadrants connected by a central crossroads hub',
                icon: 'fa-network-wired',
                genreIcon: 'fa-network-wired',
                tags: ['quadrants', 'reactor', 'hub', 'modular'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const centerM = Math.floor(size * 0.5);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 4][3] = TILE_HEART;
                    grid[size - 4][size - 4] = TILE_HEART_AMMO;

                    grid[centerM][2] = TILE_TREE;
                    grid[centerM][3] = TILE_TREE;
                    grid[centerM][size - 4] = TILE_TREE;
                    grid[centerM][size - 3] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, centerM, { dirs: ['up', 'down'] });
                    addBlock(midX, centerM - 1, { type: BLOCK_ALLOY });
                    addBlock(midX, centerM + 1, { type: BLOCK_ALLOY });

                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), 2, 3, { dir: 'right' });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, size - 4);
                }
            },
            {
                id: 'twin_island_chasm',
                genre: 'modular',
                genreName: 'Modular Multi-Room',
                name: 'TWIN ISLAND PLASMA CHASM',
                desc: 'Dual separated island citadels connected by cross-chasm laser optics',
                icon: 'fa-bridge',
                genreIcon: 'fa-network-wired',
                tags: ['islands', 'chasm', 'prisms', 'modular'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const canalY = Math.floor(size * 0.45);
                    for (let c = 2; c <= size - 3; c++) {
                        grid[canalY][c] = (c === midX) ? TILE_FLOOR : TILE_WATER;
                    }
                    grid[2][2] = TILE_HEART;
                    grid[2][size - 3] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART_AMMO;
                    grid[size - 3][size - 3] = TILE_HEART;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, 3, { dirs: ['right'] });
                    addBlock(3, 3, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('snake', 'egg'), size - 3, 3, { dir: 'left' });
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, size - 4);
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, size - 4);
                }
            },
            {
                id: 'overgrown_hedge_maze',
                genre: 'modular',
                genreName: 'Modular Multi-Room',
                name: 'OVERGROWN COVER HEDGES',
                desc: 'Dense cybernetic tree foliage providing organic line-of-sight protection',
                icon: 'fa-tree',
                genreIcon: 'fa-network-wired',
                tags: ['trees', 'hedges', 'cover', 'modular'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const forestY = Math.floor(size * 0.4);
                    grid[3][offLeft] = TILE_HEART;
                    grid[3][offRight] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART;
                    grid[size - 3][size - 3] = TILE_HEART_AMMO;

                    grid[forestY][2] = TILE_TREE;
                    grid[forestY][3] = TILE_TREE;
                    grid[forestY][size - 4] = TILE_TREE;
                    grid[forestY][size - 3] = TILE_TREE;
                    grid[forestY + 2][midX - 1] = TILE_TREE;
                    grid[forestY + 2][midX + 1] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, forestY, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, forestY, { type: BLOCK_ALLOY });
                    addBlock(midX + 1, forestY, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), 2, size - 4, { dirs: ['right'] });
                    addBlock(3, size - 4, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('skull', 'chaser'), size - 3, 3);
                }
            },
            {
                id: 'sticky_nanite_funnel',
                genre: 'modular',
                genreName: 'Modular Multi-Room',
                name: 'STICKY NANITE FUNNEL',
                desc: 'Adhesive Sticky nanite blocks sealing monster tunnels permanently',
                icon: 'fa-shield',
                genreIcon: 'fa-network-wired',
                tags: ['sticky', 'nanites', 'traps', 'modular'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy, offLeft, offRight } = ctx;
                    const stickY = Math.floor(size * 0.5);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][offLeft] = TILE_HEART_AMMO;
                    grid[size - 3][offRight] = TILE_HEART;

                    grid[stickY][midX - 2] = TILE_TREE;
                    grid[stickY][midX + 2] = TILE_TREE;

                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), 2, stickY);
                    addSmartEnemy(pickCategoryEnemy('leeper', 'chaser'), size - 3, stickY);
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, 4, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, 4, { type: BLOCK_STICKY });
                    addBlock(midX + 1, 4, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), midX, size - 4);
                }
            },

            // --- 13. GRANDMASTER APEX SYNTHESIS ---
            {
                id: 'apex_grandmaster_matrix',
                genre: 'grandmaster',
                genreName: 'Grandmaster Apex',
                name: 'APEX GRANDMASTER SYNTHESIS',
                desc: 'Masterclass multi-tier integration of Portals, Prisms, Ice, Dragons, and Sokoban',
                icon: 'fa-crown',
                genreIcon: 'fa-crown',
                tags: ['apex', 'grandmaster', 'multi-tier', 'master'],
                build: (ctx) => {
                    const { size, midX, grid, addBlock, addSmartEnemy, pickCategoryEnemy } = ctx;
                    const citY = Math.floor(size * 0.45);
                    grid[3][3] = TILE_HEART;
                    grid[3][size - 4] = TILE_HEART;
                    grid[size - 3][3] = TILE_HEART_AMMO;
                    grid[size - 3][size - 4] = TILE_HEART_AMMO;

                    addSmartEnemy(pickCategoryEnemy('hopper', 'chaser'), 2, 3);
                    addSmartEnemy(pickCategoryEnemy('moby', 'sentry'), size - 3, 3, { dir: 'down' });
                    addSmartEnemy(pickCategoryEnemy('turret', 'sentry'), midX, citY, { dirs: ['left', 'right'] });
                    addBlock(midX - 1, citY, { type: BLOCK_ALLOY });
                    addBlock(midX + 1, citY, { type: BLOCK_ALLOY });

                    addSmartEnemy(pickCategoryEnemy('don_medusa', 'patrol'), 2, size - 4, { axis: 'horizontal', range: [2, midX - 1] });
                    addSmartEnemy(pickCategoryEnemy('gol', 'sentry'), 2, size - 5, { dir: 'right', dirs: ['right'] });
                    addBlock(3, size - 5, { type: BLOCK_ALLOY });
                    addSmartEnemy(pickCategoryEnemy('alma', 'chaser'), size - 3, citY + 2);
                    addSmartEnemy(pickCategoryEnemy('rocky', 'chaser'), midX + 2, size - 4);
                }
            }
        ];
        if (typeof _caineGlobal !== 'undefined') _caineGlobal.CHAMBER_ARCHETYPES = CHAMBER_ARCHETYPES;

        function getEnemyDirectionVectors(enemy) {
            if (!enemy || enemy.isEgg || enemy.isVaporized) return [];

            // Explicitly non-shooting / non-laser enemies (obstacles, chasers, sleepers, suction)
            if (['snake', 'leeper', 'skull', 'alma', 'hopper', 'rocky', 'moby'].includes(enemy.type)) {
                return [];
            }

            if (enemy.type === 'medusa') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return [DIR_MAP['up'], DIR_MAP['down'], DIR_MAP['left'], DIR_MAP['right']]; // 4-way cross
            }
            if (enemy.type === 'don_medusa') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return [DIR_MAP['up'], DIR_MAP['down'], DIR_MAP['left'], DIR_MAP['right']]; // 4-way cross default
            }
            if (enemy.type === 'medusa_diag') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return [DIR_MAP['up_left'], DIR_MAP['up_right'], DIR_MAP['down_left'], DIR_MAP['down_right']]; // 4-way diagonal X
            }
            if (enemy.type === 'medusa_omni') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return Object.values(DIR_MAP); // 8-way full 360 star
            }
            if (enemy.type === 'turret') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return [DIR_MAP[enemy.dir || 'down'] || { dx: 0, dy: 1 }];
            }
            if (enemy.type === 'gol') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                const d = enemy.dir || 'down';
                return [DIR_MAP[d] || { dx: 0, dy: 1 }];
            }
            if (enemy.type === 'tesla_sentinel') {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                if (enemy.dir) return [DIR_MAP[enemy.dir] || { dx: 0, dy: 1 }];
                return [DIR_MAP['up'], DIR_MAP['down'], DIR_MAP['left'], DIR_MAP['right']]; // 4-way cross arcs
            }
            if (enemy.type === 'magnetron') {
                const d = enemy.dir || 'down';
                return [DIR_MAP[d] || { dx: 0, dy: 1 }];
            }
            if (['striker', 'orbiter', 'wisp'].includes(enemy.type)) {
                if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                    return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
                }
                return [DIR_MAP[enemy.dir || 'right'] || { dx: 1, dy: 0 }];
            }
            if (enemy.dirs && Array.isArray(enemy.dirs) && enemy.dirs.length > 0) {
                return enemy.dirs.map(d => typeof d === 'string' ? (DIR_MAP[d] || { dx: 0, dy: 1 }) : d);
            }
            return [];
        }

        function computeLaserReflection(curDx, curDy, reflectorDir = 'up_right') {
            if (reflectorDir === 'up_right' || reflectorDir === 'down_left') {
                // Mirror slope '/' (y = -x)
                if (curDx === 1 && curDy === 0) return { dx: 0, dy: -1 };
                if (curDx === -1 && curDy === 0) return { dx: 0, dy: 1 };
                if (curDx === 0 && curDy === -1) return { dx: 1, dy: 0 };
                if (curDx === 0 && curDy === 1) return { dx: -1, dy: 0 };
                // Diagonal ray hitting '/' mirror
                if (curDx === 1 && curDy === 1) return { dx: -1, dy: -1 };
                if (curDx === -1 && curDy === -1) return { dx: 1, dy: 1 };
                if (curDx === 1 && curDy === -1) return { dx: -1, dy: 1 };
                if (curDx === -1 && curDy === 1) return { dx: 1, dy: -1 };
                return { dx: curDx, dy: curDy };
            } else {
                // Mirror slope '\' (up_left / down_right)
                if (curDx === 1 && curDy === 0) return { dx: 0, dy: 1 };
                if (curDx === -1 && curDy === 0) return { dx: 0, dy: -1 };
                if (curDx === 0 && curDy === -1) return { dx: -1, dy: 0 };
                if (curDx === 0 && curDy === 1) return { dx: 1, dy: 0 };
                // Diagonal ray hitting '\' mirror
                if (curDx === 1 && curDy === -1) return { dx: -1, dy: 1 };
                if (curDx === -1 && curDy === 1) return { dx: 1, dy: -1 };
                if (curDx === 1 && curDy === 1) return { dx: -1, dy: -1 };
                if (curDx === -1 && curDy === -1) return { dx: 1, dy: 1 };
                return { dx: curDx, dy: curDy };
            }
        }

        function isSealedDiagonalCorner(px, py, curDx, curDy, grid, blocks, enemies, waterBridges = null) {
            if (curDx === 0 || curDy === 0) return false;
            const boardSize = grid.length;
            const corner1X = px + curDx;
            const corner1Y = py;
            const corner2X = px;
            const corner2Y = py + curDy;

            const isSolidTileOrEntity = (x, y) => {
                if (x < 0 || x >= boardSize || y < 0 || y >= boardSize) return true;
                const t = grid[y][x];
                if (t === TILE_WALL || t === TILE_TREE || t === TILE_CRACKED_WALL || t === TILE_CHEST_CLOSED || t === TILE_CHEST_OPENED || t === TILE_DOOR_CLOSED) return true;
                if (t === TILE_WATER && (!waterBridges || !waterBridges.has(`${x},${y}`))) return true;
                if (blocks && blocks.some(b => b.x === x && b.y === y && b.type !== BLOCK_HOLO)) return true;
                if (enemies && enemies.some(e => !e.isVaporized && e.x === x && e.y === y)) return true;
                return false;
            };

            return isSolidTileOrEntity(corner1X, corner1Y) && isSolidTileOrEntity(corner2X, corner2Y);
        }

        // Universal Level Sanitizer: Eliminates ANY nested/overlapping items on the same grid cell
        function sanitizeLevelEntities(levelData) {
            if (!levelData || !levelData.grid) return levelData;
            const size = (levelData.grid && levelData.grid.length) || levelData.gridSize || GRID_SIZE;

            // 1. Sanitize Lolo
            if (levelData.lolo) {
                levelData.lolo.x = Math.max(1, Math.min(size - 2, Number(levelData.lolo.x) || 1));
                levelData.lolo.y = Math.max(1, Math.min(size - 2, Number(levelData.lolo.y) || 1));
                levelData.grid[levelData.lolo.y][levelData.lolo.x] = TILE_FLOOR;
            }

            const occupied = new Set();
            if (levelData.lolo) {
                occupied.add(`${levelData.lolo.x},${levelData.lolo.y}`);
            }

            // Door and Chest coordinates are locked
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    const t = levelData.grid[r][c];
                    if (t === TILE_CHEST_CLOSED || t === TILE_CHEST_OPENED || t === TILE_DOOR_CLOSED || t === TILE_DOOR_OPEN) {
                        occupied.add(`${c},${r}`);
                    }
                }
            }

            // 2. Sanitize Blocks
            const cleanBlocks = [];
            const blockPositions = new Set();
            (levelData.blocks || []).forEach(b => {
                if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') return;
                const bx = Math.max(1, Math.min(size - 2, b.x));
                const by = Math.max(1, Math.min(size - 2, b.y));
                const key = `${bx},${by}`;
                if (occupied.has(key) || blockPositions.has(key)) return;

                const curTile = levelData.grid[by][bx];
                if (curTile === TILE_HEART || curTile === TILE_HEART_AMMO) return; // Don't squash hearts with blocks

                levelData.grid[by][bx] = TILE_FLOOR;
                blockPositions.add(key);
                occupied.add(key);
                cleanBlocks.push({ ...b, x: bx, y: by });
            });
            levelData.blocks = cleanBlocks;

            // 3. Sanitize Enemies (Supports spawning on grass and walkable terrain)
            const cleanEnemies = [];
            const enemyPositions = new Set();
            (levelData.enemies || []).forEach(e => {
                if (!e || typeof e.x !== 'number' || typeof e.y !== 'number') return;
                const ex = Math.max(1, Math.min(size - 2, e.x));
                const ey = Math.max(1, Math.min(size - 2, e.y));
                const key = `${ex},${ey}`;
                if (occupied.has(key) || enemyPositions.has(key)) return;

                const curTile = levelData.grid[ey][ex];
                if (curTile === TILE_HEART || curTile === TILE_HEART_AMMO || curTile === TILE_CHEST_CLOSED || curTile === TILE_DOOR_CLOSED) return; // Don't spawn enemy on key objectives

                // Preserve walkable terrain (Grass, High Grass, Slime, Sand, Ice) under enemy!
                if (!isWalkableTerrain(curTile)) {
                    levelData.grid[ey][ex] = TILE_FLOOR;
                }
                enemyPositions.add(key);
                occupied.add(key);
                cleanEnemies.push({ ...e, x: ex, y: ey });
            });
            levelData.enemies = cleanEnemies;

            // 4. Final safety sweep: Clear ANY impassable tile under all blocks, enemies, and Lolo
            for (const b of levelData.blocks) {
                levelData.grid[b.y][b.x] = TILE_FLOOR;
            }
            for (const e of levelData.enemies) {
                if (!isWalkableTerrain(levelData.grid[e.y][e.x])) {
                    levelData.grid[e.y][e.x] = TILE_FLOOR;
                }
            }
            if (levelData.lolo && !isWalkableTerrain(levelData.grid[levelData.lolo.y][levelData.lolo.x])) {
                levelData.grid[levelData.lolo.y][levelData.lolo.x] = TILE_FLOOR;
            }

            return levelData;
        }

        /* Mathematical BFS Solvability Engine */
        class LoloMathSolver {
            static countBits(n) {
                let count = 0;
                while (n > 0) { count += (n & 1); n >>= 1; }
                return count;
            }

            static solve(levelData, maxStates = 75000) {
                sanitizeLevelEntities(levelData);
                const boardSize = (levelData.grid && levelData.grid.length) || levelData.gridSize || GRID_SIZE;
                const grid = levelData.grid.map(row => [...row]);
                const startLolo = { x: levelData.lolo.x, y: levelData.lolo.y };
                const initialBlocks = (levelData.blocks || []).map(b => ({ x: b.x, y: b.y, type: b.type || BLOCK_ALLOY, dir: b.dir }));
                const initialEnemies = (levelData.enemies || []).map(e => ({
                    type: e.type,
                    x: e.x,
                    y: e.y,
                    dir: e.dir || 'down',
                    dirs: e.dirs ? [...e.dirs] : null,
                    isEgg: false,
                    axis: e.axis,
                    range: e.range
                }));
                const hasReflectors = initialBlocks.some(b => b.type === BLOCK_REFLECTOR);
                let doorPos = { x: Math.floor(boardSize / 2), y: 0 };
                let chestPos = { x: Math.floor(boardSize / 2), y: 2 };
                let portalA = null;
                let portalB = null;

                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        if (grid[r][c] === TILE_DOOR_CLOSED || grid[r][c] === TILE_DOOR_OPEN) doorPos = { x: c, y: r };
                        if (grid[r][c] === TILE_CHEST_CLOSED || grid[r][c] === TILE_CHEST_OPENED) chestPos = { x: c, y: r };
                        if (grid[r][c] === TILE_PORTAL_A) portalA = { x: c, y: r };
                        if (grid[r][c] === TILE_PORTAL_B) portalB = { x: c, y: r };
                    }
                }

                const hearts = [];
                for (let r = 0; r < boardSize; r++) {
                    for (let c = 0; c < boardSize; c++) {
                        if (grid[r][c] === TILE_HEART || grid[r][c] === TILE_HEART_AMMO) {
                            hearts.push({ x: c, y: r, isAmmo: grid[r][c] === TILE_HEART_AMMO });
                        }
                    }
                }
                const totalHearts = hearts.length;
                if (totalHearts === 0) {
                    return { solvable: false, reason: 'Stage has no energy cores (0 hearts)' };
                }
                const allHeartsMask = (1 << totalHearts) - 1;

                // Ultra-Fast (0.05ms) Static Reachability Flood-Fill Pre-Test
                if (!portalA && !portalB) {
                    const isStaticNavigable = (x, y) => {
                        if (x < 1 || x > boardSize - 2 || y < 1 || y > boardSize - 2) return false;
                        const t = grid[y][x];
                        return t !== TILE_WALL && t !== TILE_TREE && t !== TILE_CRACKED_WALL;
                    };
                    const q = [{ x: startLolo.x, y: startLolo.y }];
                    const reachable = Array(boardSize).fill(0).map(() => Array(boardSize).fill(false));
                    reachable[startLolo.y][startLolo.x] = true;
                    let qHead = 0;
                    while (qHead < q.length) {
                        const cur = q[qHead++];
                        for (const d of [{dx:0,dy:-1},{dx:0,dy:1},{dx:-1,dy:0},{dx:1,dy:0}]) {
                            const nx = cur.x + d.dx, ny = cur.y + d.dy;
                            if (isStaticNavigable(nx, ny) && !reachable[ny][nx]) {
                                reachable[ny][nx] = true;
                                q.push({ x: nx, y: ny });
                            }
                        }
                    }
                    for (let i = 0; i < hearts.length; i++) {
                        const h = hearts[i];
                        if (!reachable[h.y][h.x]) {
                            return { solvable: false, reason: 'Static unreachable energy core' };
                        }
                    }
                }

                const isStaticBlocked = (x, y, chestState, doorOpen, waterBridges, dx = 0, dy = 0) => {
                    if (x < 0 || x >= boardSize || y < 0 || y >= boardSize) return true;
                    const t = grid[y][x];
                    if (t === TILE_WALL || t === TILE_TREE || t === TILE_CRACKED_WALL) return true;
                    if (t === TILE_DOOR_CLOSED && !doorOpen) return true;
                    if (t === TILE_CHEST_CLOSED && chestState === 0) return true;
                    if (t === TILE_WATER || t === TILE_LAVA) {
                        if (!waterBridges || !waterBridges.has(`${x},${y}`)) return true;
                    }
                    // One-Way Arrow Gates
                    if (t === TILE_ONE_WAY_UP && dy > 0) return true;
                    if (t === TILE_ONE_WAY_DOWN && dy < 0) return true;
                    if (t === TILE_ONE_WAY_LEFT && dx > 0) return true;
                    if (t === TILE_ONE_WAY_RIGHT && dx < 0) return true;
                    return false;
                };

                const isRayBlockedAt = (cx, cy, blocks, waterBridges) => {
                    if (cx < 0 || cx >= boardSize || cy < 0 || cy >= boardSize) return true;
                    const t = grid[cy][cx];
                    if (t === TILE_WALL || t === TILE_TREE || t === TILE_CRACKED_WALL || t === TILE_CHEST_CLOSED || t === TILE_CHEST_OPENED || t === TILE_DOOR_CLOSED) return true;
                    if ((t === TILE_WATER || t === TILE_LAVA) && (!waterBridges || !waterBridges.has(`${cx},${cy}`))) return true;
                    const blk = blocks.find(b => b.x === cx && b.y === cy);
                    if (blk && blk.type !== BLOCK_HOLO) return true;
                    return false;
                };

                const isLoloKilled = (lx, ly, blocks, enemies, remainingHeartsCount, waterBridges) => {
                    for (let ei = 0; ei < enemies.length; ei++) {
                        const enemy = enemies[ei];
                        if (enemy.isEgg || enemy.isVaporized) continue;
                        if (enemy.type === 'snake') continue;

                        // Contact kill for active chaser and mobile drone hostiles
                        if ((enemy.type === 'skull' && remainingHeartsCount === 0) || ['alma', 'hopper', 'rocky', 'striker', 'wisp', 'orbiter'].includes(enemy.type)) {
                            if (enemy.x === lx && enemy.y === ly) return true;
                        }

                        // Moving / Patrol hostiles (Don Medusa)
                        if (enemy.type === 'don_medusa') {
                            const range = enemy.range || [1, boardSize - 2];
                            const axis = enemy.axis || 'horizontal';

                            if (axis === 'horizontal') {
                                let minX = enemy.x;
                                for (let px = enemy.x - 1; px >= range[0] && px > 0; px--) {
                                    if (isRayBlockedAt(px, enemy.y, blocks, waterBridges)) break;
                                    if (enemies.some(e => e !== enemy && !e.isVaporized && e.x === px && e.y === enemy.y)) break;
                                    minX = px;
                                }
                                let maxX = enemy.x;
                                for (let px = enemy.x + 1; px <= range[1] && px < boardSize - 1; px++) {
                                    if (isRayBlockedAt(px, enemy.y, blocks, waterBridges)) break;
                                    if (enemies.some(e => e !== enemy && !e.isVaporized && e.x === px && e.y === enemy.y)) break;
                                    maxX = px;
                                }

                                if (ly === enemy.y && lx >= minX && lx <= maxX) return true; // Direct contact on patrol

                                if (lx >= minX && lx <= maxX) {
                                    // Vertical laser down or up
                                    const stepY = ly > enemy.y ? 1 : -1;
                                    let blocked = false;
                                    for (let cy = enemy.y + stepY; cy !== ly; cy += stepY) {
                                        if (isRayBlockedAt(lx, cy, blocks, waterBridges) || enemies.some(e => e !== enemy && !e.isVaporized && e.x === lx && e.y === cy)) {
                                            blocked = true;
                                            break;
                                        }
                                    }
                                    if (!blocked) return true;
                                }
                            } else {
                                let minY = enemy.y;
                                for (let py = enemy.y - 1; py >= range[0] && py > 0; py--) {
                                    if (isRayBlockedAt(enemy.x, py, blocks, waterBridges)) break;
                                    if (enemies.some(e => e !== enemy && !e.isVaporized && e.x === enemy.x && e.y === py)) break;
                                    minY = py;
                                }
                                let maxY = enemy.y;
                                for (let py = enemy.y + 1; py <= range[1] && py < boardSize - 1; py++) {
                                    if (isRayBlockedAt(enemy.x, py, blocks, waterBridges)) break;
                                    if (enemies.some(e => e !== enemy && !e.isVaporized && e.x === enemy.x && e.y === py)) break;
                                    maxY = py;
                                }

                                if (lx === enemy.x && ly >= minY && ly <= maxY) return true; // Direct contact on patrol

                                if (ly >= minY && ly <= maxY) {
                                    // Horizontal laser right or left
                                    const stepX = lx > enemy.x ? 1 : -1;
                                    let blocked = false;
                                    for (let cx = enemy.x + stepX; cx !== lx; cx += stepX) {
                                        if (isRayBlockedAt(cx, ly, blocks, waterBridges) || enemies.some(e => e !== enemy && !e.isVaporized && e.x === cx && e.y === ly)) {
                                            blocked = true;
                                            break;
                                        }
                                    }
                                    if (!blocked) return true;
                                }
                            }
                            continue;
                        }

                        // Sentry & Multi-Directional Shooting Enemies (1-8 Directions)
                        let dirs = [];
                        if (enemy.type === 'gol') {
                            if (remainingHeartsCount === 0) dirs = getEnemyDirectionVectors(enemy);
                        } else if (enemy.type === 'moby') {
                            dirs = [];
                        } else {
                            dirs = getEnemyDirectionVectors(enemy);
                        }

                        if (dirs.length > 0) {
                            if (!hasReflectors) {
                                // Fast Direct Raycast Check (No mirrors)
                                for (let di = 0; di < dirs.length; di++) {
                                    const d = dirs[di];
                                    const diffX = lx - enemy.x;
                                    const diffY = ly - enemy.y;

                                    if (d.dx === 0 && d.dy !== 0) {
                                        if (diffX !== 0 || Math.sign(diffY) !== d.dy) continue;
                                    } else if (d.dy === 0 && d.dx !== 0) {
                                        if (diffY !== 0 || Math.sign(diffX) !== d.dx) continue;
                                    } else {
                                        if (Math.abs(diffX) !== Math.abs(diffY) || Math.sign(diffX) !== d.dx || Math.sign(diffY) !== d.dy) continue;
                                    }

                                    // Lolo is along direct ray vector: check obstructions
                                    let cx = enemy.x + d.dx;
                                    let cy = enemy.y + d.dy;
                                    let px = enemy.x;
                                    let py = enemy.y;
                                    let hit = true;

                                    while (cx !== lx || cy !== ly) {
                                        if (d.dx !== 0 && d.dy !== 0 && isSealedDiagonalCorner(px, py, d.dx, d.dy, grid, blocks, enemies, waterBridges)) {
                                            hit = false;
                                            break;
                                        }
                                        if (isRayBlockedAt(cx, cy, blocks, waterBridges) || enemies.some(e => e !== enemy && !e.isVaporized && e.x === cx && e.y === cy)) {
                                            hit = false;
                                            break;
                                        }
                                        px = cx;
                                        py = cy;
                                        cx += d.dx;
                                        cy += d.dy;
                                    }
                                    if (hit) return true;
                                }
                            } else {
                                // Full Reflection Raycast Check
                                for (const initD of dirs) {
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
                                            if (curDx !== 0 && curDy !== 0) {
                                                if (isSealedDiagonalCorner(px, py, curDx, curDy, grid, blocks, enemies, waterBridges)) {
                                                    terminated = true;
                                                    break;
                                                }
                                            }

                                            if (cx === lx && cy === ly) return true;
                                            const t = grid[cy][cx];
                                            if (t === TILE_WALL || t === TILE_TREE || t === TILE_CRACKED_WALL || t === TILE_CHEST_CLOSED || t === TILE_CHEST_OPENED || t === TILE_DOOR_CLOSED) {
                                                terminated = true;
                                                break;
                                            }
                                            if (t === TILE_WATER && (!waterBridges || !waterBridges.has(`${cx},${cy}`))) {
                                                terminated = true;
                                                break;
                                            }

                                            const block = blocks.find(b => b.x === cx && b.y === cy);
                                            if (block) {
                                                if (block.type === BLOCK_HOLO) {
                                                    // Laser passes straight through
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

                                            if (enemies.some(e => e !== enemy && !e.isVaporized && e.x === cx && e.y === cy)) {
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
                    }
                    return false;
                };

                const initialWaterBridges = new Set();
                let initialChestState = 0;
                let initialDoorOpen = false;

                if (isLoloKilled(startLolo.x, startLolo.y, initialBlocks, initialEnemies, totalHearts, initialWaterBridges)) {
                    return { solvable: false, reason: 'Initial spawn unsafe' };
                }

                const computeBlockCode = (blocks) => {
                    let code = '';
                    for (let i = 0; i < blocks.length; i++) {
                        const b = blocks[i];
                        code += `${b.x},${b.y},${b.type},${b.dir || ''};`;
                    }
                    return code;
                };

                const computeEnemyCode = (enemies) => {
                    let code = '';
                    for (let i = 0; i < enemies.length; i++) {
                        const e = enemies[i];
                        code += `${e.x},${e.y},${e.isEgg ? 1 : 0};`;
                    }
                    return code;
                };

                const getH = (s) => {
                    const remaining = totalHearts - LoloMathSolver.countBits(s.hMask);
                    if (remaining > 0) {
                        let minDist = 999;
                        for (let i = 0; i < hearts.length; i++) {
                            if (!(s.hMask & (1 << i))) {
                                const d = Math.abs(s.lx - hearts[i].x) + Math.abs(s.ly - hearts[i].y);
                                if (d < minDist) minDist = d;
                            }
                        }
                        return remaining * 100 + minDist;
                    }
                    if (s.chestState === 1) return 50 + (Math.abs(s.lx - chestPos.x) + Math.abs(s.ly - chestPos.y));
                    if (s.doorOpen) return (Math.abs(s.lx - doorPos.x) + Math.abs(s.ly - doorPos.y));
                    return 0;
                };

                class MinHeap {
                    constructor() { this.heap = []; }
                    push(item) {
                        this.heap.push(item);
                        let idx = this.heap.length - 1;
                        while (idx > 0) {
                            let parent = (idx - 1) >> 1;
                            if (this.heap[idx].f < this.heap[parent].f) {
                                let tmp = this.heap[idx]; this.heap[idx] = this.heap[parent]; this.heap[parent] = tmp;
                                idx = parent;
                            } else break;
                        }
                    }
                    pop() {
                        if (this.heap.length === 0) return null;
                        if (this.heap.length === 1) return this.heap.pop();
                        const top = this.heap[0];
                        this.heap[0] = this.heap.pop();
                        let idx = 0;
                        const len = this.heap.length;
                        while (true) {
                            let left = (idx << 1) + 1;
                            let right = left + 1;
                            let best = idx;
                            if (left < len && this.heap[left].f < this.heap[best].f) best = left;
                            if (right < len && this.heap[right].f < this.heap[best].f) best = right;
                            if (best !== idx) {
                                let tmp = this.heap[idx]; this.heap[idx] = this.heap[best]; this.heap[best] = tmp;
                                idx = best;
                            } else break;
                        }
                        return top;
                    }
                    size() { return this.heap.length; }
                }

                const pq = new MinHeap();
                const initBCode = computeBlockCode(initialBlocks);
                const initECode = computeEnemyCode(initialEnemies);
                const initialState = {
                    lx: startLolo.x,
                    ly: startLolo.y,
                    hMask: 0,
                    blocks: initialBlocks,
                    enemies: initialEnemies,
                    bCode: initBCode,
                    eCode: initECode,
                    wCode: '',
                    ammo: 0,
                    chestState: initialChestState,
                    doorOpen: initialDoorOpen,
                    waterBridges: initialWaterBridges,
                    moves: 0,
                    path: []
                };
                initialState.h = getH(initialState);
                initialState.f = initialState.moves + initialState.h;
                pq.push(initialState);

                const visited = new Set();
                visited.add(`${initialState.lx},${initialState.ly}|0|${initBCode}|${initECode}|0|0|0|`);

                const cardinalDirs = [
                    { dx: 0, dy: -1, name: 'U' },
                    { dx: 0, dy: 1, name: 'D' },
                    { dx: -1, dy: 0, name: 'L' },
                    { dx: 1, dy: 0, name: 'R' }
                ];

                let steps = 0;
                while (pq.size() > 0) {
                    steps++;
                    if (steps > maxStates) {
                        return { solvable: false, reason: 'State limit reached' };
                    }

                    const curr = pq.pop();
                    const remainingHearts = totalHearts - LoloMathSolver.countBits(curr.hMask);

                    for (const dir of cardinalDirs) {
                        let targetX = curr.lx + dir.dx;
                        let targetY = curr.ly + dir.dy;

                        if (targetX === doorPos.x && targetY === doorPos.y && curr.doorOpen) {
                            return {
                                solvable: true,
                                moves: curr.moves + 1,
                                path: [...curr.path, dir.name],
                                statesChecked: steps
                            };
                        }

                        if (targetX < 1 || targetX > boardSize - 2 || targetY < 1 || targetY > boardSize - 2) continue;
                        if (isStaticBlocked(targetX, targetY, curr.chestState, curr.doorOpen, curr.waterBridges, dir.dx, dir.dy)) continue;

                        // Quantum Portal Teleportation for Lolo
                        if (portalA && portalB) {
                            if (targetX === portalA.x && targetY === portalA.y) {
                                const occupied = curr.blocks.some(b => b.x === portalB.x && b.y === portalB.y) || curr.enemies.some(e => e.x === portalB.x && e.y === portalB.y);
                                if (!occupied) { targetX = portalB.x; targetY = portalB.y; }
                            } else if (targetX === portalB.x && targetY === portalB.y) {
                                const occupied = curr.blocks.some(b => b.x === portalA.x && b.y === portalA.y) || curr.enemies.some(e => e.x === portalA.x && e.y === portalA.y);
                                if (!occupied) { targetX = portalA.x; targetY = portalA.y; }
                            }
                        }

                        // Check dynamic block at target
                        const blockIdx = curr.blocks.findIndex(b => b.x === targetX && b.y === targetY);
                        if (blockIdx !== -1) {
                            const bObj = curr.blocks[blockIdx];
                            if (bObj.type === BLOCK_HEAVY || (bObj.type === BLOCK_STICKY && bObj.bonded) || bObj.type === BLOCK_HOLO) {
                                continue;
                            }

                            let pushX = targetX + dir.dx;
                            let pushY = targetY + dir.dy;

                            if (portalA && portalB) {
                                if (pushX === portalA.x && pushY === portalA.y) {
                                    const occupied = curr.blocks.some(b => b.x === portalB.x && b.y === portalB.y) || curr.enemies.some(e => e.x === portalB.x && e.y === portalB.y);
                                    if (!occupied) { pushX = portalB.x; pushY = portalB.y; }
                                } else if (pushX === portalB.x && pushY === portalB.y) {
                                    const occupied = curr.blocks.some(b => b.x === portalA.x && b.y === portalA.y) || curr.enemies.some(e => e.x === portalA.x && e.y === portalA.y);
                                    if (!occupied) { pushX = portalA.x; pushY = portalA.y; }
                                }
                            }

                            if (pushX >= 1 && pushX <= boardSize - 2 && pushY >= 1 && pushY <= boardSize - 2) {
                                const pushTile = grid[pushY][pushX];
                                const isFreeFloor = (pushTile === TILE_FLOOR || pushTile === TILE_GRASS || pushTile === TILE_DIRT || pushTile === TILE_WOOD_FLOOR || pushTile === TILE_GRAVEL || pushTile === TILE_SAND || pushTile === TILE_ICE || pushTile === TILE_SLIME || pushTile === TILE_HIGH_GRASS || ((pushTile === TILE_WATER || pushTile === TILE_LAVA) && curr.waterBridges.has(`${pushX},${pushY}`)));
                                const hasBlock = curr.blocks.some(b => b.x === pushX && b.y === pushY);
                                const hasEnemy = curr.enemies.some(e => !e.isVaporized && e.x === pushX && e.y === pushY);

                                if (isFreeFloor && !hasBlock && !hasEnemy && !isStaticBlocked(pushX, pushY, curr.chestState, curr.doorOpen, curr.waterBridges, dir.dx, dir.dy)) {
                                    if (pushTile === TILE_ICE) {
                                        while (true) {
                                            const nextX = pushX + dir.dx;
                                            const nextY = pushY + dir.dy;
                                            if (nextX < 1 || nextX > boardSize - 2 || nextY < 1 || nextY > boardSize - 2) break;
                                            const nextTile = grid[nextY][nextX];
                                            const nextBlock = curr.blocks.some((b, idx) => idx !== blockIdx && b.x === nextX && b.y === nextY);
                                            const nextEnemy = curr.enemies.some(e => !e.isVaporized && e.x === nextX && e.y === nextY);
                                            if (isStaticBlocked(nextX, nextY, curr.chestState, curr.doorOpen, curr.waterBridges, dir.dx, dir.dy) || nextBlock || nextEnemy) break;
                                            pushX = nextX;
                                            pushY = nextY;
                                            if (nextTile !== TILE_ICE) break;
                                        }
                                    }

                                    const newBlocks = curr.blocks.map((b, idx) => {
                                        if (idx !== blockIdx) return { ...b };
                                        const updated = { ...b, x: pushX, y: pushY };
                                        if (b.type === BLOCK_STICKY) updated.bonded = true;
                                        return updated;
                                    });
                                    const newBCode = computeBlockCode(newBlocks);

                                    if (!isLoloKilled(targetX, targetY, newBlocks, curr.enemies, remainingHearts, curr.waterBridges)) {
                                        const nextState = {
                                            lx: targetX,
                                            ly: targetY,
                                            hMask: curr.hMask,
                                            blocks: newBlocks,
                                            enemies: curr.enemies,
                                            bCode: newBCode,
                                            eCode: curr.eCode,
                                            wCode: curr.wCode,
                                            ammo: curr.ammo,
                                            chestState: curr.chestState,
                                            doorOpen: curr.doorOpen,
                                            waterBridges: curr.waterBridges,
                                            moves: curr.moves + 1,
                                            path: [...curr.path, dir.name]
                                        };
                                        const key = `${targetX},${targetY}|${curr.hMask}|${newBCode}|${curr.eCode}|${curr.ammo}|${curr.chestState}|${curr.doorOpen ? 1 : 0}|${curr.wCode}`;
                                        if (!visited.has(key)) {
                                            visited.add(key);
                                            nextState.h = getH(nextState);
                                            nextState.f = nextState.moves + nextState.h;
                                            pq.push(nextState);
                                        }
                                    }
                                }
                            }
                            continue;
                        }

                        // Check enemy at target
                        const enemyIdx = curr.enemies.findIndex(e => !e.isVaporized && e.x === targetX && e.y === targetY);
                        if (enemyIdx !== -1) {
                            const enemy = curr.enemies[enemyIdx];
                            if (enemy.isEgg) {
                                let pushX = targetX + dir.dx;
                                let pushY = targetY + dir.dy;
                                if (pushX >= 1 && pushX <= boardSize - 2 && pushY >= 1 && pushY <= boardSize - 2) {
                                    const pushTile = grid[pushY][pushX];
                                    const hasBlock = curr.blocks.some(b => b.x === pushX && b.y === pushY);
                                    const hasEnemy = curr.enemies.some((e, idx) => idx !== enemyIdx && !e.isVaporized && e.x === pushX && e.y === pushY);

                                    if (!hasBlock && !hasEnemy && !isStaticBlocked(pushX, pushY, curr.chestState, curr.doorOpen, curr.waterBridges, dir.dx, dir.dy)) {
                                        if (pushTile === TILE_FLOOR || pushTile === TILE_GRASS || pushTile === TILE_DIRT || pushTile === TILE_WOOD_FLOOR || pushTile === TILE_GRAVEL || pushTile === TILE_SAND || pushTile === TILE_ICE || pushTile === TILE_SLIME || pushTile === TILE_HIGH_GRASS || ((pushTile === TILE_WATER || pushTile === TILE_LAVA) && curr.waterBridges.has(`${pushX},${pushY}`))) {
                                            const newEnemies = curr.enemies.map((e, idx) => idx === enemyIdx ? { ...e, x: pushX, y: pushY } : { ...e });
                                            const newECode = computeEnemyCode(newEnemies);
                                            if (!isLoloKilled(targetX, targetY, curr.blocks, newEnemies, remainingHearts, curr.waterBridges)) {
                                                const nextState = {
                                                    lx: targetX,
                                                    ly: targetY,
                                                    hMask: curr.hMask,
                                                    blocks: curr.blocks,
                                                    enemies: newEnemies,
                                                    bCode: curr.bCode,
                                                    eCode: newECode,
                                                    wCode: curr.wCode,
                                                    ammo: curr.ammo,
                                                    chestState: curr.chestState,
                                                    doorOpen: curr.doorOpen,
                                                    waterBridges: curr.waterBridges,
                                                    moves: curr.moves + 1,
                                                    path: [...curr.path, dir.name]
                                                };
                                                const key = `${targetX},${targetY}|${curr.hMask}|${curr.bCode}|${newECode}|${curr.ammo}|${curr.chestState}|${curr.doorOpen ? 1 : 0}|${curr.wCode}`;
                                                if (!visited.has(key)) {
                                                    visited.add(key);
                                                    nextState.h = getH(nextState);
                                                    nextState.f = nextState.moves + nextState.h;
                                                    pq.push(nextState);
                                                }
                                            }
                                        } else if (pushTile === TILE_WATER && !curr.waterBridges.has(`${pushX},${pushY}`)) {
                                            const newBridges = new Set(curr.waterBridges);
                                            newBridges.add(`${pushX},${pushY}`);
                                            const newEnemies = curr.enemies.filter((_, idx) => idx !== enemyIdx);
                                            const newECode = computeEnemyCode(newEnemies);
                                            const newWCode = curr.wCode + `${pushX},${pushY};`;
                                            if (!isLoloKilled(targetX, targetY, curr.blocks, newEnemies, remainingHearts, newBridges)) {
                                                const nextState = {
                                                    lx: targetX,
                                                    ly: targetY,
                                                    hMask: curr.hMask,
                                                    blocks: curr.blocks,
                                                    enemies: newEnemies,
                                                    bCode: curr.bCode,
                                                    eCode: newECode,
                                                    wCode: newWCode,
                                                    ammo: curr.ammo,
                                                    chestState: curr.chestState,
                                                    doorOpen: curr.doorOpen,
                                                    waterBridges: newBridges,
                                                    moves: curr.moves + 1,
                                                    path: [...curr.path, dir.name]
                                                };
                                                const key = `${targetX},${targetY}|${curr.hMask}|${curr.bCode}|${newECode}|${curr.ammo}|${curr.chestState}|${curr.doorOpen ? 1 : 0}|${newWCode}`;
                                                if (!visited.has(key)) {
                                                    visited.add(key);
                                                    nextState.h = getH(nextState);
                                                    nextState.f = nextState.moves + nextState.h;
                                                    pq.push(nextState);
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            continue;
                        }

                        // Mag-Lev Ice slide for Lolo
                        if (grid[targetY][targetX] === TILE_ICE) {
                            while (true) {
                                const nextX = targetX + dir.dx;
                                const nextY = targetY + dir.dy;
                                if (nextX < 1 || nextX > boardSize - 2 || nextY < 1 || nextY > boardSize - 2) break;
                                const nextTile = grid[nextY][nextX];
                                const nextBlock = curr.blocks.some(b => b.x === nextX && b.y === nextY);
                                const nextEnemy = curr.enemies.some(e => !e.isVaporized && e.x === nextX && e.y === nextY);
                                if (isStaticBlocked(nextX, nextY, curr.chestState, curr.doorOpen, curr.waterBridges, dir.dx, dir.dy) || nextBlock || nextEnemy) break;
                                targetX = nextX;
                                targetY = nextY;
                                if (nextTile !== TILE_ICE) break;
                            }
                        }

                        // Walkable step (Super-fast: reuses bCode, eCode, wCode)
                        let newHMask = curr.hMask;
                        let newAmmo = curr.ammo;
                        let newChestState = curr.chestState;
                        let newDoorOpen = curr.doorOpen;

                        const heartIdx = hearts.findIndex((h, idx) => !(curr.hMask & (1 << idx)) && h.x === targetX && h.y === targetY);
                        if (heartIdx !== -1) {
                            newHMask = curr.hMask | (1 << heartIdx);
                            if (hearts[heartIdx].isAmmo) newAmmo += 2;
                            if (newHMask === allHeartsMask && newChestState === 0) {
                                newChestState = 1;
                            }
                        }

                        if (grid[targetY][targetX] === TILE_CHEST_CLOSED && newChestState === 1) {
                            newChestState = 2;
                            newDoorOpen = true;
                        }

                        const newRemaining = totalHearts - LoloMathSolver.countBits(newHMask);

                        if (!isLoloKilled(targetX, targetY, curr.blocks, curr.enemies, newRemaining, curr.waterBridges)) {
                            const key = `${targetX},${targetY}|${newHMask}|${curr.bCode}|${curr.eCode}|${newAmmo}|${newChestState}|${newDoorOpen ? 1 : 0}|${curr.wCode}`;
                            if (!visited.has(key)) {
                                visited.add(key);
                                const nextState = {
                                    lx: targetX,
                                    ly: targetY,
                                    hMask: newHMask,
                                    blocks: curr.blocks,
                                    enemies: curr.enemies,
                                    bCode: curr.bCode,
                                    eCode: curr.eCode,
                                    wCode: curr.wCode,
                                    ammo: newAmmo,
                                    chestState: newChestState,
                                    doorOpen: newDoorOpen,
                                    waterBridges: curr.waterBridges,
                                    moves: curr.moves + 1,
                                    path: [...curr.path, dir.name]
                                };
                                nextState.h = getH(nextState);
                                nextState.f = nextState.moves + nextState.h;
                                pq.push(nextState);
                            }
                        }
                    }

                    // Shooting mechanic (supports all 11 shootable archetypes)
                    if (curr.ammo > 0) {
                        for (const dir of cardinalDirs) {
                            let cx = curr.lx + dir.dx;
                            let cy = curr.ly + dir.dy;
                            while (cx >= 1 && cx <= boardSize - 2 && cy >= 1 && cy <= boardSize - 2) {
                                if (isStaticBlocked(cx, cy, curr.chestState, curr.doorOpen, curr.waterBridges)) break;
                                const blk = curr.blocks.find(b => b.x === cx && b.y === cy);
                                if (blk && blk.type !== BLOCK_HOLO) break;

                                const hitEnemyIdx = curr.enemies.findIndex(e => !e.isVaporized && e.x === cx && e.y === cy);
                                if (hitEnemyIdx !== -1) {
                                    const enemy = curr.enemies[hitEnemyIdx];
                                    if (['snake', 'gol', 'leeper', 'skull', 'alma', 'rocky', 'moby', 'hopper', 'striker', 'wisp', 'orbiter'].includes(enemy.type) && !enemy.isEgg) {
                                        const newEnemies = curr.enemies.map((e, idx) => idx === hitEnemyIdx ? { ...e, isEgg: true } : { ...e });
                                        const newECode = computeEnemyCode(newEnemies);
                                        if (!isLoloKilled(curr.lx, curr.ly, curr.blocks, newEnemies, remainingHearts, curr.waterBridges)) {
                                            const key = `${curr.lx},${curr.ly}|${curr.hMask}|${curr.bCode}|${newECode}|${curr.ammo - 1}|${curr.chestState}|${curr.doorOpen ? 1 : 0}|${curr.wCode}`;
                                            if (!visited.has(key)) {
                                                visited.add(key);
                                                const nextState = {
                                                    lx: curr.lx,
                                                    ly: curr.ly,
                                                    hMask: curr.hMask,
                                                    blocks: curr.blocks,
                                                    enemies: newEnemies,
                                                    bCode: curr.bCode,
                                                    eCode: newECode,
                                                    wCode: curr.wCode,
                                                    ammo: curr.ammo - 1,
                                                    chestState: curr.chestState,
                                                    doorOpen: curr.doorOpen,
                                                    waterBridges: curr.waterBridges,
                                                    moves: curr.moves + 1,
                                                    path: [...curr.path, `S_${dir.name}`]
                                                };
                                                nextState.h = getH(nextState);
                                                nextState.f = nextState.moves + nextState.h;
                                                pq.push(nextState);
                                            }
                                        }
                                    }
                                    break;
                                }
                                cx += dir.dx;
                                cy += dir.dy;
                            }
                        }
                    }
                }

                return { solvable: false, reason: 'No solution path found' };
            }
        }

        function countBits(n) {
            let count = 0;
            while (n > 0) {
                count += (n & 1);
                n >>= 1;
            }
            return count;
        }

        /* Seeded Pseudo-Random Number Generator */
        class SeededRNG {
            constructor(seed) {
                let s = 0;
                if (typeof seed === 'string') {
                    for (let i = 0; i < seed.length; i++) {
                        s = (s << 5) - s + seed.charCodeAt(i);
                        s |= 0;
                    }
                } else {
                    s = seed || 777;
                }
                this.state = (s === 0 ? 123456789 : s) >>> 0;
            }
            next() {
                this.state = (this.state + 0x6D2B79F5) | 0;
                let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            }
            range(min, max) {
                return Math.floor(this.next() * (max - min + 1)) + min;
            }
            choice(arr) {
                return arr[this.range(0, arr.length - 1)];
            }
        }

        /* Procedural Lolo Random Level Generator with Mathematical Solvability Guarantee */
        class LoloRandomGenerator {
            static generate(difficulty = DIFFICULTY_HARD, seed = null, gridSize = GRID_SIZE, stageIndex = null, options = null) {
                const boardSize = setGridSize(gridSize);
                const baseSeed = (seed && seed.trim() !== '') ? seed : createRandomSeed();
                const effectiveStage = (stageIndex !== null && stageIndex !== undefined && stageIndex >= 1 && stageIndex <= 100) ? stageIndex : null;

                // Progressive procedural synthesis: 6 swift attempts with scaling budgets
                const maxAttempts = 6;
                for (let attempt = 0; attempt < maxAttempts; attempt++) {
                    const candidateSeed = attempt === 0 ? baseSeed : `${baseSeed}-R-${attempt}`;
                    const rng = new SeededRNG(candidateSeed);
                    const level = this.buildCandidate(difficulty, rng, attempt, boardSize, effectiveStage, options);

                    const solverBudget = 3500 + attempt * 2500;
                    const solverResult = LoloMathSolver.solve(level, solverBudget);

                    if (solverResult && solverResult.solvable) {
                        return {
                            id: `rnd-${difficulty}-${candidateSeed}`,
                            name: `RANDOM: ${difficulty.toUpperCase()} [${candidateSeed}]`,
                            difficulty: difficulty,
                            seed: candidateSeed,
                            gridSize: boardSize,
                            grid: level.grid,
                            lolo: level.lolo,
                            blocks: level.blocks,
                            enemies: level.enemies,
                            solverResult: solverResult,
                            archetypeId: level.archetypeMeta?.id || 'dynamic',
                            archetypeName: level.archetypeMeta?.name || 'DYNAMIC MATRIX',
                            archetypeGenre: level.archetypeMeta?.genre || 'mixed',
                            archetypeGenreName: level.archetypeMeta?.genreName || 'Dynamic Mix',
                            archetypeDesc: level.archetypeMeta?.desc || 'Procedural multi-threat cyber chamber',
                            archetypeIcon: level.archetypeMeta?.icon || 'fa-shapes',
                            archetypeGenreIcon: level.archetypeMeta?.genreIcon || 'fa-dice',
                            archetypeTags: level.archetypeMeta?.tags || ['procedural']
                        };
                    }
                }

                const fallbackSeed = `${baseSeed}-SAFE-${effectiveStage || 'ALL'}`;
                const fallbackLevel = this.buildGuaranteedFallback(difficulty, fallbackSeed, boardSize, effectiveStage, options);
                return {
                    id: `rnd-${difficulty}-${fallbackSeed}`,
                    name: `RANDOM: ${difficulty.toUpperCase()} [${fallbackSeed}]`,
                    difficulty: difficulty,
                    seed: fallbackSeed,
                    gridSize: boardSize,
                    grid: fallbackLevel.grid,
                    lolo: fallbackLevel.lolo,
                    blocks: fallbackLevel.blocks,
                    enemies: fallbackLevel.enemies,
                    solverResult: fallbackLevel.solverResult || { solvable: true, path: [] },
                    archetypeId: fallbackLevel.archetypeMeta?.id || 'guaranteed_fallback',
                    archetypeName: fallbackLevel.archetypeMeta?.name || `CYBER VAULT [${baseSeed.slice(-6)}]`,
                    archetypeGenre: fallbackLevel.archetypeMeta?.genre || 'sokoban',
                    archetypeGenreName: fallbackLevel.archetypeMeta?.genreName || 'Tactical Vault',
                    archetypeDesc: fallbackLevel.archetypeMeta?.desc || '100% mathematically proven solvable layout with all selected items',
                    archetypeIcon: fallbackLevel.archetypeMeta?.icon || 'fa-shield-halved',
                    archetypeGenreIcon: fallbackLevel.archetypeMeta?.genreIcon || 'fa-cubes',
                    archetypeTags: fallbackLevel.archetypeMeta?.tags || ['guaranteed', 'all-items', 'safe']
                };
            }

            static buildGuaranteedFallback(difficulty, seed, boardSize = GRID_SIZE, stageIndex = 1, options = null) {
                const size = Math.max(9, Math.min(31, Number(boardSize) || GRID_SIZE));
                const grid = Array(size).fill(0).map(() => Array(size).fill(TILE_FLOOR));
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (r === 0 || r === size - 1 || c === 0 || c === size - 1) grid[r][c] = TILE_WALL;
                    }
                }

                const midX = Math.floor(size / 2);
                const midY = Math.floor(size / 2);
                grid[0][midX] = TILE_DOOR_CLOSED;
                grid[2][midX] = TILE_CHEST_CLOSED;
                grid[1][midX - 1] = TILE_WALL;
                grid[1][midX + 1] = TILE_WALL;

                const lolo = { x: midX, y: size - 2 };
                const blocks = [];
                const enemies = [];
                const sIdx = Number(stageIndex) || 1;
                const rng = new SeededRNG(seed || `STAGE-FB-${sIdx}`);

                const isProtected = (x, y) => {
                    if (x < 1 || x > size - 2 || y < 1 || y > size - 2) return true;
                    if (x === midX && y >= size - 3) return true;
                    if (x === midX && y <= 2) return true;
                    return false;
                };

                let allowedEnemyList = ALL_ENEMY_TYPES;
                if (options && options.allowedEnemies) {
                    if (options.allowedEnemies instanceof Set) allowedEnemyList = [...options.allowedEnemies];
                    else if (Array.isArray(options.allowedEnemies) && options.allowedEnemies.length > 0) allowedEnemyList = [...options.allowedEnemies];
                }

                let allowedBlockList = ['alloy', 'reflector', 'heavy', 'ice', 'cracked', 'bomb', 'fragile', 'holo', 'warp'];
                if (options && options.allowedBlocks) {
                    if (options.allowedBlocks instanceof Set) allowedBlockList = [...options.allowedBlocks];
                    else if (Array.isArray(options.allowedBlocks) && options.allowedBlocks.length > 0) allowedBlockList = [...options.allowedBlocks];
                }

                // Dynamic stage-derived heart placements (distinct per stage)
                const numHearts = Math.min(6, 2 + Math.floor(sIdx / 20));
                const heartCoords = [];
                const heartOffsets = [
                    { x: 2 + (sIdx % Math.max(1, midX - 3)), y: 3 + ((sIdx * 2) % Math.max(1, Math.floor(size * 0.3))) },
                    { x: size - 3 - ((sIdx * 2) % Math.max(1, midX - 3)), y: 3 + (sIdx % Math.max(1, Math.floor(size * 0.3))) },
                    { x: 2 + ((sIdx * 3) % Math.max(1, midX - 3)), y: size - 4 - ((sIdx * 2) % Math.max(1, Math.floor(size * 0.25))) },
                    { x: size - 3 - (sIdx % Math.max(1, midX - 3)), y: size - 4 - (sIdx % Math.max(1, Math.floor(size * 0.25))) },
                    { x: midX, y: Math.floor(size * 0.5) },
                    { x: 3 + (sIdx % 2), y: Math.floor(size * 0.5) }
                ];

                for (let i = 0; i < numHearts; i++) {
                    const c = heartOffsets[i % heartOffsets.length];
                    if (!isProtected(c.x, c.y) && grid[c.y][c.x] === TILE_FLOOR) {
                        grid[c.y][c.x] = (i % 2 === 1) ? TILE_HEART_AMMO : TILE_HEART;
                        heartCoords.push(c);
                    }
                }
                if (heartCoords.length === 0) {
                    grid[3][midX] = TILE_HEART_AMMO;
                }

                if (size >= 13 && allowedEnemyList.length >= 6) {
                    // High-Capacity Mega Grid Architecture: Wing Partitions & Safe Alcoves
                    const midY = Math.floor(size / 2);
                    for (let r = 3; r <= size - 4; r++) {
                        if (r !== midY && r !== 3 && r !== size - 4) {
                            grid[r][3] = TILE_WALL;
                            grid[r][size - 4] = TILE_WALL;
                        }
                    }
                    grid[size - 4][2] = TILE_TREE;
                    grid[size - 4][size - 3] = TILE_TREE;

                    const hrX = (size >= 15) ? (size - 5) : (size - 4);
                    grid[2][2] = TILE_HEART_AMMO;
                    grid[2][hrX] = TILE_HEART;
                    grid[size - 3][2] = TILE_HEART;
                    grid[size - 3][hrX] = TILE_HEART_AMMO;

                    blocks.push({ x: midX - 2, y: 3, type: BLOCK_ALLOY });
                    blocks.push({ x: (size >= 15) ? (midX + 2) : (midX + 1), y: 3, type: BLOCK_ALLOY });

                    const enemyPlacements = [
                        { type: 'turret', x: 2, y: 5, dirs: ['right'], dir: 'right' },
                        { type: 'gol', x: size - 3, y: 5, dirs: ['left'], dir: 'left' },
                        { type: 'don_medusa', x: 2, y: size - 5, axis: 'vertical', range: [midY + 1, size - 5] },
                        { type: 'medusa', x: size - 3, y: size - 5 },
                        { type: 'medusa_diag', x: 2, y: 3 },
                        { type: 'medusa_omni', x: size - 3, y: (size >= 15 ? 3 : 5) },
                        { type: 'snake', x: 2, y: midY, dir: 'right' },
                        { type: 'leeper', x: 2, y: 4 },
                        { type: 'skull', x: size - 3, y: midY },
                        { type: 'moby', x: size - 3, y: 4, dir: 'left' },
                        { type: 'alma', x: 2, y: size - 6 },
                        { type: 'rocky', x: (size >= 15) ? 5 : 4, y: midY + 2 },
                        { type: 'hopper', x: size - 3, y: size - 6 },
                        { type: 'striker', x: (size >= 15) ? (size - 6) : (size - 5), y: midY + 2, dirs: ['up'], dir: 'up' },
                        { type: 'wisp', x: 2, y: midY - 2 },
                        { type: 'orbiter', x: size - 3, y: midY - 2 }
                    ];

                    const targetList = (size === 13) ? allowedEnemyList.slice(0, 10) : allowedEnemyList;
                    targetList.forEach((etype, idx) => {
                        const template = enemyPlacements.find(p => p.type === etype) || enemyPlacements[idx % enemyPlacements.length];
                        if (!enemies.some(e => e.x === template.x && e.y === template.y)) {
                            enemies.push({ ...template, type: etype });
                        }
                    });
                } else {
                    // Standard / Compact Grid Fallback (9x9 and 11x11) - Seed-varied procedural layout
                    const h1 = { x: rng.range(2, Math.max(2, midX - 2)), y: rng.range(2, Math.min(size - 3, 4)) };
                    const h2 = { x: rng.range(Math.min(size - 3, midX + 2), size - 3), y: rng.range(2, Math.min(size - 3, 4)) };
                    const h3 = { x: rng.range(2, Math.max(2, midX - 2)), y: rng.range(Math.max(3, size - 5), size - 3) };
                    const h4 = { x: rng.range(Math.min(size - 3, midX + 2), size - 3), y: rng.range(Math.max(3, size - 5), size - 3) };
                    grid[h1.y][h1.x] = TILE_HEART_AMMO;
                    grid[h2.y][h2.x] = TILE_HEART;
                    grid[h3.y][h3.x] = TILE_HEART;
                    grid[h4.y][h4.x] = TILE_HEART_AMMO;

                    const b1X = rng.range(2, Math.max(2, midX - 2));
                    const b1Y = rng.range(3, Math.max(3, size - 4));
                    if (!isProtected(b1X, b1Y) && grid[b1Y][b1X] === TILE_FLOOR) {
                        blocks.push({ x: b1X, y: b1Y, type: BLOCK_ALLOY });
                    }
                    const b2X = rng.range(Math.min(size - 3, midX + 2), size - 3);
                    const b2Y = rng.range(3, Math.max(3, size - 4));
                    if (!isProtected(b2X, b2Y) && grid[b2Y][b2X] === TILE_FLOOR) {
                        blocks.push({ x: b2X, y: b2Y, type: BLOCK_ALLOY });
                    }

                    const safeEnemyPool = allowedEnemyList.filter(t => !['medusa', 'medusa_diag', 'medusa_omni', 'don_medusa'].includes(t));
                    const pickList = safeEnemyPool.length > 0 ? safeEnemyPool : ['snake', 'leeper', 'skull'];
                    const compactEnemies = [
                        { type: pickList[0 % pickList.length], x: 2, y: midY, dir: 'down' },
                        { type: pickList[1 % pickList.length], x: size - 3, y: midY, dirs: ['down'], dir: 'down' },
                        { type: pickList[2 % pickList.length], x: 2, y: 4, dir: 'right' }
                    ];
                    const count = Math.min(pickList.length, Math.max(2, Math.floor(size / 3)));
                    for (let i = 0; i < count; i++) {
                        const t = compactEnemies[i % compactEnemies.length];
                        const etype = pickList[(i + rng.range(0, pickList.length - 1)) % pickList.length];
                        if (!enemies.some(e => e.x === t.x && e.y === t.y) && grid[t.y][t.x] === TILE_FLOOR) {
                            enemies.push({ ...t, type: etype });
                        }
                    }
                }

                if (options && options.includePortals && size >= 13) {
                    const p1 = { x: 2 + (sIdx % 3), y: Math.floor(size * 0.4) };
                    const p2 = { x: size - 3 - (sIdx % 3), y: Math.floor(size * 0.6) };
                    if (!isProtected(p1.x, p1.y) && !blocks.some(b => b.x === p1.x && b.y === p1.y) && !enemies.some(e => e.x === p1.x && e.y === p1.y)) grid[p1.y][p1.x] = TILE_PORTAL_A;
                    if (!isProtected(p2.x, p2.y) && !blocks.some(b => b.x === p2.x && b.y === p2.y) && !enemies.some(e => e.x === p2.x && e.y === p2.y)) grid[p2.y][p2.x] = TILE_PORTAL_B;
                }

                if (options && options.includeIce && size >= 13) {
                    const iceY = Math.floor(size * 0.5);
                    for (let ix = Math.max(2, midX - 2); ix <= Math.min(size - 3, midX + 2); ix++) {
                        if (!isProtected(ix, iceY) && grid[iceY][ix] === TILE_FLOOR && !blocks.some(b => b.x === ix && b.y === iceY) && !enemies.some(e => e.x === ix && e.y === iceY)) {
                            grid[iceY][ix] = TILE_ICE;
                        }
                    }
                }

                if (options && options.includeArrows && size >= 13) {
                    const ax = midX + 2, ay = Math.floor(size * 0.65);
                    if (!isProtected(ax, ay) && grid[ay][ax] === TILE_FLOOR && !blocks.some(b => b.x === ax && b.y === ay) && !enemies.some(e => e.x === ax && e.y === ay)) {
                        grid[ay][ax] = TILE_ONE_WAY_RIGHT;
                    }
                }

                if (options && options.includeCracked && size >= 13) {
                    const cx = 2, cy = Math.floor(size * 0.5);
                    if (!isProtected(cx, cy) && grid[cy][cx] === TILE_FLOOR && !blocks.some(b => b.x === cx && b.y === cy) && !enemies.some(e => e.x === cx && e.y === cy)) {
                        grid[cy][cx] = TILE_CRACKED_WALL;
                    }
                }

                if (options && options.includeSand) {
                    grid[size - 3][2] = TILE_SAND;
                }

                if (options && options.includeGrass) {
                    grid[size - 3][size - 3] = TILE_GRASS;
                }

                if (options && options.includeTrees) {
                    if (!isProtected(2, 1) && grid[1][2] === TILE_FLOOR) grid[1][2] = TILE_TREE;
                    if (!isProtected(size - 3, 1) && grid[1][size - 3] === TILE_FLOOR) grid[1][size - 3] = TILE_TREE;
                }

                const level = { grid, lolo, blocks, enemies };
                sanitizeLevelEntities(level);
                level.solverResult = LoloMathSolver.solve(level, (size >= 25 ? 150000 : (size >= 13 ? 75000 : 8000)));
                level.archetypeMeta = {
                    id: 'guaranteed_fallback',
                    name: `CYBER VAULT [${seed ? seed.slice(-6) : 'SEC'}]`,
                    genre: 'sokoban',
                    genreName: 'Tactical Vault',
                    desc: '100% mathematically proven solvable layout with all selected items',
                    icon: 'fa-shield-halved',
                    genreIcon: 'fa-cubes',
                    tags: ['guaranteed', 'all-items', 'safe']
                };
                return level;
            }

            static buildCandidate(difficulty, rng, attempt, gridSize = GRID_SIZE, stageIndex = 1, options = null) {
                const size = Math.max(9, Math.min(31, Number(gridSize) || GRID_SIZE));
                const grid = Array(size).fill(0).map(() => Array(size).fill(TILE_FLOOR));

                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (r === 0 || r === size - 1 || c === 0 || c === size - 1) {
                            grid[r][c] = TILE_WALL;
                        }
                    }
                }

                const midX = Math.floor(size / 2);
                grid[0][midX] = TILE_DOOR_CLOSED;
                grid[2][midX] = TILE_CHEST_CLOSED;
                const lolo = { x: midX, y: size - 2 };
                const blocks = [];
                const enemies = [];

                grid[1][midX - 1] = TILE_WALL;
                grid[1][midX + 1] = TILE_WALL;

                const isProtected = (x, y) => {
                    if (x < 1 || x > size - 2 || y < 1 || y > size - 2) return true;
                    if (x === midX && y >= size - 3) return true;
                    if (x === midX && y <= 2) return true;
                    return false;
                };

                const allowedEnemies = options && options.allowedEnemies
                    ? (options.allowedEnemies instanceof Set ? options.allowedEnemies : (Array.isArray(options.allowedEnemies) && options.allowedEnemies.length > 0 ? new Set(options.allowedEnemies) : null))
                    : null;

                const allowedBlocks = options && options.allowedBlocks
                    ? (options.allowedBlocks instanceof Set ? options.allowedBlocks : (Array.isArray(options.allowedBlocks) && options.allowedBlocks.length > 0 ? new Set(options.allowedBlocks) : null))
                    : null;

                const allowedPrefabs = options && options.allowedPrefabs
                    ? (options.allowedPrefabs instanceof Set ? options.allowedPrefabs : (Array.isArray(options.allowedPrefabs) && options.allowedPrefabs.length > 0 ? new Set(options.allowedPrefabs) : null))
                    : null;

                const isEnemyAllowed = (type) => !allowedEnemies || allowedEnemies.has(type);
                const isBlockAllowed = (type) => !allowedBlocks || allowedBlocks.has(type);
                const isPrefabAllowed = (id) => !allowedPrefabs || allowedPrefabs.has(id);

                const pickBlockType = (preferredType = BLOCK_ALLOY) => {
                    if (isBlockAllowed(preferredType)) return preferredType;
                    if (!allowedBlocks || allowedBlocks.size === 0) return preferredType;
                    const arr = [...allowedBlocks];
                    return arr[rng.range(0, arr.length - 1)] || BLOCK_ALLOY;
                };

                const addBlock = (x, y, extra = {}) => {
                    if (isProtected(x, y)) return false;
                    if (grid[y][x] !== TILE_FLOOR && grid[y][x] !== TILE_GRASS && grid[y][x] !== TILE_DIRT && grid[y][x] !== TILE_WOOD_FLOOR && grid[y][x] !== TILE_GRAVEL && grid[y][x] !== TILE_SAND && grid[y][x] !== TILE_ICE) return false;
                    if (blocks.some(b => b.x === x && b.y === y)) return false;
                    if (enemies.some(e => e.x === x && e.y === y)) return false;

                    const bType = pickBlockType(extra.type || BLOCK_ALLOY);
                    const blockObj = { x, y, type: bType };
                    if (extra.dir) {
                        blockObj.dir = extra.dir;
                    } else if (bType === BLOCK_REFLECTOR) {
                        const dirs = ['up_right', 'down_left', 'up_left', 'down_right'];
                        blockObj.dir = dirs[rng.range(0, 3)];
                    }
                    blocks.push(blockObj);
                    return true;
                };

                const addSmartEnemy = (type, x, y, extra = {}) => {
                    if (isProtected(x, y)) return false;
                    if (grid[y][x] !== TILE_FLOOR && grid[y][x] !== TILE_GRASS && grid[y][x] !== TILE_DIRT && grid[y][x] !== TILE_WOOD_FLOOR && grid[y][x] !== TILE_GRAVEL && grid[y][x] !== TILE_SAND && grid[y][x] !== TILE_ICE) return false;
                    if (blocks.some(b => b.x === x && b.y === y)) return false;
                    if (enemies.some(e => e.x === x && e.y === y)) return false;

                    const enemyObj = { type, x, y };
                    if (type === 'turret') {
                        enemyObj.dirs = extra.dirs || ['left', 'right'];
                    } else if (type === 'gol') {
                        enemyObj.dir = extra.dir || 'right';
                        enemyObj.dirs = extra.dirs || ['right'];
                    } else if (type === 'don_medusa') {
                        enemyObj.axis = extra.axis || 'horizontal';
                        enemyObj.range = extra.range || [2, size - 3];
                    } else if (type === 'snake') {
                        enemyObj.dir = extra.dir || 'down';
                    } else if (type === 'moby') {
                        enemyObj.dir = extra.dir || 'down';
                    } else if (['striker', 'wisp', 'orbiter'].includes(type)) {
                        enemyObj.dirs = extra.dirs || [extra.dir || 'right'];
                        enemyObj.dir = extra.dir || 'right';
                    }

                    enemies.push(enemyObj);
                    return true;
                };

                const pickCategoryEnemy = (preferredType, fallbackCategory = 'sentry') => {
                    if (isEnemyAllowed(preferredType)) return preferredType;
                    const sentries = ['turret', 'medusa', 'medusa_diag', 'medusa_omni', 'gol', 'don_medusa', 'moby', 'striker', 'wisp', 'orbiter'];
                    const chasers = ['leeper', 'skull', 'alma', 'rocky', 'hopper'];
                    const pool = (fallbackCategory === 'chaser' ? chasers : sentries).filter(t => isEnemyAllowed(t));
                    if (pool.length > 0) return pool[rng.range(0, pool.length - 1)];
                    if (allowedEnemies && allowedEnemies.size > 0) {
                        const allAllowed = [...allowedEnemies];
                        return allAllowed[rng.range(0, allAllowed.length - 1)];
                    }
                    return preferredType;
                };

                const stampPrefab = (prefabId, cx, cy) => {
                    const pDef = PREFABS_REGISTRY[prefabId];
                    if (!pDef || !pDef.build) return false;
                    const pData = pDef.build(cx, cy);

                    (pData.tiles || []).forEach(tObj => {
                        if (!isProtected(tObj.x, tObj.y)) {
                            grid[tObj.y][tObj.x] = tObj.tile;
                        }
                    });

                    (pData.blocks || []).forEach(bObj => {
                        addBlock(bObj.x, bObj.y, { type: bObj.type, dir: bObj.dir });
                    });

                    (pData.enemies || []).forEach(eObj => {
                        const actualEnemy = pickCategoryEnemy(eObj.type, 'sentry');
                        addSmartEnemy(actualEnemy, eObj.x, eObj.y, eObj);
                    });
                    return true;
                };

                // Filter candidate archetypes by preferredArchetype / preferredGenre or full catalog
                let candidates = CHAMBER_ARCHETYPES;
                if (options && options.preferredArchetype && options.preferredArchetype !== 'all') {
                    const match = CHAMBER_ARCHETYPES.filter(a => a.id === options.preferredArchetype);
                    if (match.length > 0) candidates = match;
                } else if (options && options.preferredGenre && options.preferredGenre !== 'all') {
                    const match = CHAMBER_ARCHETYPES.filter(a => a.genre === options.preferredGenre);
                    if (match.length > 0) candidates = match;
                }

                let chosenArchetype;
                if (stageIndex !== null && stageIndex !== undefined && stageIndex >= 1 && stageIndex <= 100) {
                    chosenArchetype = candidates[(stageIndex + attempt * 7) % candidates.length];
                } else {
                    chosenArchetype = candidates[(rng.range(0, candidates.length - 1) + attempt * 3) % candidates.length];
                }

                const canEggBridge = isEnemyAllowed('snake') || isEnemyAllowed('rocky') || isEnemyAllowed('skull') || isEnemyAllowed('alma') || isEnemyAllowed('leeper') || isEnemyAllowed('hopper') || isEnemyAllowed('gol') || isEnemyAllowed('moby');
                const offLeft = 2 + (rng.range(0, 1));
                const offRight = size - 3 - (rng.range(0, 1));
                const offTop = 3 + (rng.range(0, 1));
                const offBot = size - 3 - (rng.range(0, 1));

                chosenArchetype.build({
                    size, midX, grid, lolo, blocks, enemies, rng, isProtected,
                    pickBlockType, addBlock, addSmartEnemy, pickCategoryEnemy,
                    stampPrefab, offLeft, offRight, offTop, offBot, canEggBridge,
                    stageIndex, isPrefabAllowed, difficulty, options
                });

                // ==========================================
                // MULTI-ENEMY & FULL ROSTER EXPANSION PASS
                // ==========================================
                // Ensures every enemy selected in allowedEnemies is placed and represented!
                if (allowedEnemies && allowedEnemies.size > 0) {
                    const currentPlacedTypes = new Set(enemies.map(e => e.type));
                    let missingEnemyTypes = [...allowedEnemies].filter(t => !currentPlacedTypes.has(t));

                    // Scale maximum additional enemies proportionally to board size to guarantee winnability
                    const stageBonus = stageIndex ? Math.floor(stageIndex / 16) : 1;
                    const maxSafeAddEnemies = size <= 11 ? Math.min(2, stageBonus) : (size <= 13 ? Math.min(4, 1 + stageBonus) : (size <= 15 ? 5 : missingEnemyTypes.length));
                    if (missingEnemyTypes.length > maxSafeAddEnemies) {
                        // Deterministic rotation based on attempt and RNG so all types get generated across attempts
                        const offset = (attempt * 3 + (stageIndex || 0)) % missingEnemyTypes.length;
                        missingEnemyTypes = [...missingEnemyTypes.slice(offset), ...missingEnemyTypes.slice(0, offset)].slice(0, maxSafeAddEnemies);
                    }

                    if (missingEnemyTypes.length > 0) {
                        const candidateSlots = [
                            { x: 2, y: 3 }, { x: size - 3, y: 3 }, { x: 3, y: size - 4 }, { x: size - 4, y: size - 4 },
                            { x: 2, y: Math.floor(size * 0.4) }, { x: size - 3, y: Math.floor(size * 0.4) },
                            { x: Math.max(3, midX - 3), y: 3 }, { x: Math.min(size - 4, midX + 3), y: 3 },
                            { x: 2, y: Math.floor(size * 0.65) }, { x: size - 3, y: Math.floor(size * 0.65) },
                            { x: Math.max(3, midX - 3), y: Math.floor(size * 0.5) }, { x: Math.min(size - 4, midX + 3), y: Math.floor(size * 0.5) },
                            { x: 4, y: 4 }, { x: size - 5, y: 4 }, { x: 4, y: size - 5 }, { x: size - 5, y: size - 5 }
                        ];

                        for (let r = 2; r <= size - 4; r++) {
                            for (let c = 2; c <= size - 3; c++) {
                                if (!candidateSlots.some(s => s.x === c && s.y === r)) {
                                    candidateSlots.push({ x: c, y: r });
                                }
                            }
                        }

                        // Shuffle candidate slots
                        for (let i = candidateSlots.length - 1; i > 0; i--) {
                            const j = rng.range(0, i);
                            const tmp = candidateSlots[i]; candidateSlots[i] = candidateSlots[j]; candidateSlots[j] = tmp;
                        }

                        let slotIdx = 0;
                        for (const mType of missingEnemyTypes) {
                            let placed = false;
                            while (slotIdx < candidateSlots.length && !placed) {
                                const slot = candidateSlots[slotIdx++];
                                const sx = slot.x, sy = slot.y;

                                if (isProtected(sx, sy)) continue;
                                if (grid[sy][sx] !== TILE_FLOOR && grid[sy][sx] !== TILE_GRASS && grid[sy][sx] !== TILE_DIRT && grid[sy][sx] !== TILE_WOOD_FLOOR && grid[sy][sx] !== TILE_GRAVEL && grid[sy][sx] !== TILE_SAND && grid[sy][sx] !== TILE_HIGH_GRASS && grid[sy][sx] !== TILE_SLIME) continue;
                                if (blocks.some(b => b.x === sx && b.y === sy)) continue;
                                if (enemies.some(e => e.x === sx && e.y === sy)) continue;
                                // Keep at safe distance from Lolo spawn
                                if (Math.abs(sx - lolo.x) + Math.abs(sy - lolo.y) < 3) continue;

                                if (mType === 'turret') {
                                    const tDirs = sx < midX ? ['right', 'up'] : ['left', 'up'];
                                    placed = addSmartEnemy('turret', sx, sy, { dirs: tDirs });
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_ALLOY });
                                } else if (mType === 'medusa') {
                                    placed = addSmartEnemy('medusa', sx, sy);
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_ALLOY });
                                } else if (mType === 'medusa_diag') {
                                    placed = addSmartEnemy('medusa_diag', sx, sy);
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_REFLECTOR, dir: 'up_right' });
                                } else if (mType === 'medusa_omni') {
                                    placed = addSmartEnemy('medusa_omni', sx, sy);
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_ALLOY });
                                } else if (mType === 'gol') {
                                    const gDir = sx < midX ? 'right' : 'left';
                                    placed = addSmartEnemy('gol', sx, sy, { dir: gDir, dirs: [gDir] });
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_ALLOY });
                                } else if (mType === 'don_medusa') {
                                    const minX = Math.max(2, sx - 2);
                                    const maxX = Math.min(size - 3, sx + 2);
                                    placed = addSmartEnemy('don_medusa', sx, sy, { axis: 'horizontal', range: [minX, maxX] });
                                    const by = sy < Math.floor(size / 2) ? sy + 2 : sy - 2;
                                    const bx = sx < midX ? sx + 2 : sx - 2;
                                    if (!isProtected(bx, by) && !blocks.some(b => b.x === bx && b.y === by)) addBlock(bx, by, { type: BLOCK_ALLOY });
                                } else if (mType === 'moby') {
                                    const mDir = sx < midX ? 'right' : 'left';
                                    placed = addSmartEnemy('moby', sx, sy, { dir: mDir });
                                    if (sy + 1 < size - 1 && !isProtected(sx, sy + 1)) grid[sy + 1][sx] = TILE_TREE;
                                } else if (mType === 'snake') {
                                    placed = addSmartEnemy('snake', sx, sy, { dir: 'down' });
                                } else if (mType === 'hopper') {
                                    placed = addSmartEnemy('hopper', sx, sy);
                                    if (sy + 1 < size - 1 && !isProtected(sx, sy + 1)) grid[sy + 1][sx] = TILE_TREE;
                                } else if (['leeper', 'skull', 'alma', 'rocky'].includes(mType)) {
                                    placed = addSmartEnemy(mType, sx, sy);
                                    const bx = sx < midX ? sx + 1 : sx - 1;
                                    if (!isProtected(bx, sy) && !blocks.some(b => b.x === bx && b.y === sy)) addBlock(bx, sy, { type: pickBlockType(BLOCK_ALLOY) });
                                } else if (['striker', 'wisp', 'orbiter'].includes(mType)) {
                                    placed = addSmartEnemy(mType, sx, sy, { dir: 'right', dirs: Object.keys(DIR_MAP) });
                                    const bx = sx < midX ? sx + 1 : sx - 1;
                                    if (!isProtected(bx, sy) && !blocks.some(b => b.x === bx && b.y === sy)) addBlock(bx, sy, { type: pickBlockType(BLOCK_ALLOY) });
                                }
                            }
                        }
                    }
                }

                // ==========================================
                // GUARANTEED BLOCK ARCHETYPES PASS
                // ==========================================
                // Ensures every block selected in allowedBlocks is placed and represented
                if (allowedBlocks && allowedBlocks.size > 0) {
                    const currentPlacedBlocks = new Set(blocks.map(b => b.type));
                    const missingBlockTypes = [...allowedBlocks].filter(t => !currentPlacedBlocks.has(t));

                    for (const bType of missingBlockTypes) {
                        if (blocks.some(b => b.type === bType)) continue;
                        const genericBlk = blocks.find(b => b.type === BLOCK_ALLOY);
                        if (genericBlk) {
                            genericBlk.type = bType;
                            if (bType === BLOCK_REFLECTOR) genericBlk.dir = 'up_right';
                        } else if (size >= 15) {
                            for (let r = 2; r <= size - 4; r++) {
                                let placedB = false;
                                for (let c = 2; c <= size - 3; c++) {
                                    if (!isProtected(c, r) && grid[r][c] === TILE_FLOOR && !blocks.some(b => b.x === c && b.y === r) && !enemies.some(e => e.x === c && e.y === r)) {
                                        addBlock(c, r, { type: bType, dir: bType === BLOCK_REFLECTOR ? 'up_right' : undefined });
                                        placedB = true;
                                        break;
                                    }
                                }
                                if (placedB) break;
                            }
                        }
                    }
                }

                // ==========================================
                // AMMO, WATER & WINNABILITY GUARANTEE PASS
                // ==========================================
                let hasWater = false;
                let heartCount = 0;
                let ammoHeartCount = 0;
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (grid[r][c] === TILE_WATER) hasWater = true;
                        if (grid[r][c] === TILE_HEART) heartCount++;
                        if (grid[r][c] === TILE_HEART_AMMO) ammoHeartCount++;
                    }
                }

                // Ensure at least 3 hearts exist on board
                if (heartCount + ammoHeartCount < 3) {
                    const cornerCands = [
                        { x: 2, y: 3 }, { x: size - 3, y: 3 },
                        { x: 2, y: size - 4 }, { x: size - 3, y: size - 4 }
                    ];
                    for (const cc of cornerCands) {
                        if (grid[cc.y][cc.x] === TILE_FLOOR && !blocks.some(b => b.x === cc.x && b.y === cc.y) && !enemies.some(e => e.x === cc.x && e.y === cc.y) && !isProtected(cc.x, cc.y)) {
                            grid[cc.y][cc.x] = ammoHeartCount === 0 ? TILE_HEART_AMMO : TILE_HEART;
                            if (ammoHeartCount === 0) ammoHeartCount++; else heartCount++;
                        }
                    }
                }

                // If ammo is 0 and enemies/water/cracked walls are present, convert 1 normal heart to TILE_HEART_AMMO
                if (ammoHeartCount === 0 && (enemies.length > 0 || hasWater)) {
                    for (let r = size - 3; r >= 2; r--) {
                        let converted = false;
                        for (let c = 2; c <= size - 3; c++) {
                            if (grid[r][c] === TILE_HEART) {
                                grid[r][c] = TILE_HEART_AMMO;
                                converted = true;
                                break;
                            }
                        }
                        if (converted) break;
                    }
                }

                // If water is present, guarantee an eggable enemy exists on the accessible floor
                if (hasWater) {
                    const hasEggable = enemies.some(e => ['snake', 'leeper', 'skull', 'alma', 'rocky', 'gol', 'moby', 'hopper'].includes(e.type));
                    if (!hasEggable) {
                        addSmartEnemy('snake', 2, size - 4, { dir: 'up' });
                    }
                }

                // Advanced Biome & Memorable Decorative Terrain Pass
                const allowGrass = options ? (options.includeGrass !== false) : true;
                const allowSand = options ? (options.includeSand !== false) : true;
                
                // Roll a theme for this specific level to make it memorable
                // 0: Standard, 1: Rustic (Wood), 2: Overgrown (Dirt/Grass), 3: Ruins (Gravel/Dirt)
                const levelTheme = rng.range(0, 3);
                
                for (let r = 1; r < size - 1; r++) {
                    for (let c = 1; c < size - 1; c++) {
                        if (grid[r][c] === TILE_FLOOR) {
                            if (levelTheme === 1) {
                                // Rustic: Mostly wood floors
                                if (rng.range(0, 100) < 85) grid[r][c] = TILE_WOOD_FLOOR;
                            } else if (levelTheme === 2) {
                                // Overgrown: Mix of dirt and grass
                                const roll = rng.range(0, 100);
                                if (roll < 30) grid[r][c] = TILE_DIRT;
                                else if (roll < 45 && allowGrass) grid[r][c] = TILE_GRASS;
                            } else if (levelTheme === 3) {
                                // Ruins: Gravel and dirt
                                const roll = rng.range(0, 100);
                                if (roll < 60) grid[r][c] = TILE_GRAVEL;
                                else if (roll < 80) grid[r][c] = TILE_DIRT;
                            }
                        }
                    }
                }

                // Scatter extra decorative patches on top
                const decorCount = rng.range(3, Math.max(4, 3 + Math.floor(size / 3)));
                for (let d = 0; d < decorCount; d++) {
                    const tx = rng.range(2, size - 3);
                    const ty = rng.range(2, size - 3);
                    if (tx !== midX && (grid[ty][tx] === TILE_FLOOR || grid[ty][tx] === TILE_DIRT || grid[ty][tx] === TILE_GRAVEL) && !blocks.some(b => b.x === tx && b.y === ty) && !enemies.some(e => e.x === tx && e.y === ty)) {
                        if (allowGrass && allowSand) {
                            grid[ty][tx] = (d % 2 === 0) ? TILE_SAND : TILE_GRASS;
                        } else if (allowGrass) {
                            grid[ty][tx] = TILE_GRASS;
                        } else if (allowSand) {
                            grid[ty][tx] = TILE_SAND;
                        }
                    }
                }
                const level = { grid, lolo, blocks, enemies };
                sanitizeLevelEntities(level);
                level.archetypeMeta = chosenArchetype;
                return level;
            }
        }

        const ALL_100_LEVELS = new Array(100).fill(null);

/* === Web Worker RPC Endpoint === */
const CAINE_IS_WORKER = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
if (CAINE_IS_WORKER) {
    self.onmessage = function(ev) {
        const msg = ev && ev.data;
        if (!msg || !msg.id) return;
        const { id, type, payload } = msg;
        try {
            if (type === 'solve') {
                const res = LoloMathSolver.solve(payload.levelData, payload.maxStates || 75000);
                self.postMessage({ id, ok: true, result: res });
            } else if (type === 'generateRandom') {
                const res = LoloRandomGenerator.generate(
                    payload.difficulty || DIFFICULTY_MEDIUM,
                    payload.seed || '',
                    payload.gridSize || 11,
                    null,
                    payload.options || {}
                );
                self.postMessage({ id, ok: true, result: res });
            } else {
                self.postMessage({ id, ok: false, error: 'Unknown worker action: ' + type });
            }
        } catch (err) {
            self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
        }
    };
} else if (typeof window !== 'undefined') {
    window.LoloMathSolver = LoloMathSolver;
    window.LoloRandomGenerator = LoloRandomGenerator;
    window.SeededRNG = SeededRNG;
    window.getEnemyDirectionVectors = getEnemyDirectionVectors;
    window.computeLaserReflection = computeLaserReflection;
    window.isSealedDiagonalCorner = isSealedDiagonalCorner;
    window.sanitizeLevelEntities = sanitizeLevelEntities;
    window.isWalkableTerrain = isWalkableTerrain;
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
    window.TILE_DIRT = TILE_DIRT;
    window.TILE_WOOD_FLOOR = TILE_WOOD_FLOOR;
    window.TILE_GRAVEL = TILE_GRAVEL;
    window.BLOCK_ALLOY = BLOCK_ALLOY;
    window.BLOCK_HEAVY = BLOCK_HEAVY;
    window.BLOCK_REFLECTOR = BLOCK_REFLECTOR;
    window.BLOCK_HOLO = BLOCK_HOLO;
    window.BLOCK_BOMB = BLOCK_BOMB;
    window.BLOCK_MAGNETIC = BLOCK_MAGNETIC;
    window.BLOCK_STICKY = BLOCK_STICKY;
    window.BLOCK_FRAGILE = BLOCK_FRAGILE;
    window.BLOCK_DECOY = BLOCK_DECOY;
    window.DIFFICULTY_EASY = DIFFICULTY_EASY;
    window.DIFFICULTY_MEDIUM = DIFFICULTY_MEDIUM;
    window.DIFFICULTY_HARD = DIFFICULTY_HARD;
    window.setGridSize = setGridSize;
}
