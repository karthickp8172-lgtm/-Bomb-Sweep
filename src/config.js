(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const TILE_SIZE = 48;
  const ARENA_COLS = 20;
  const ARENA_ROWS = 12;
  const HUD_HEIGHT = 64;

  BombSweep.VERSION = '1.0.0';

  BombSweep.CONFIG = Object.freeze({
    TITLE: 'BOMB SWEEP',
    VERSION: '1.0.0',
    RELEASE_CHANNEL: 'RELEASE',
    DIFFICULTY: 'MEDIUM',

    CANVAS: Object.freeze({
      LOGICAL_WIDTH: ARENA_COLS * TILE_SIZE, // 960
      LOGICAL_HEIGHT: HUD_HEIGHT + ARENA_ROWS * TILE_SIZE, // 640
      HUD_HEIGHT: HUD_HEIGHT,
    }),

    ARENA: Object.freeze({
      TILE_SIZE: TILE_SIZE,
      COLS: ARENA_COLS,
      ROWS: ARENA_ROWS,
      TILE_TYPES: Object.freeze({
        FLOOR: 0,
        WALL: 1,
        OBSTACLE: 2,
      }),
    }),

    GAME: Object.freeze({
      ROUND_DURATION_SECONDS: 90,
      MAX_DELTA_SECONDS: 0.05,
      STORAGE_KEY: 'bomb_sweep_progress_v1',
      ACHIEVEMENTS_STORAGE_KEY: 'bomb_sweep_achievements_v1',
      SETTINGS_STORAGE_KEY: 'bomb_sweep_settings_v1',
      TUTORIAL_STORAGE_KEY: 'bomb_sweep_tutorial_v1',
    }),

    EFFECTS: Object.freeze({
      MAX_PARTICLES: 120,
      REDUCED_EFFECTS_MAX_PARTICLES: 42,
      PARTICLE_POOL_LIMIT: 160,
      SHAKE_INTENSITY_MULTIPLIER: 1.0,
      MAX_SHAKE_PX: 10,
      EXPLOSION_SHAKE_INTENSITY: 7,
      EXPLOSION_SHAKE_DURATION: 0.32,
    }),

    SCORING: Object.freeze({
      COMBO_STEP_RATE: 0.25,
      MAX_COMBO_MULTIPLIER: 2.5,
      HUD_LERP_SPEED: 14,
      SCORE_PULSE_SECONDS: 0.45,
      SCORE_DELTA_DURATION: 1.25,
    }),

    DIFFICULTY_PROFILES: Object.freeze({
      relaxed: Object.freeze({
        id: 'relaxed',
        label: 'RELAXED',
        fuseMultiplier: 1.35,
        minFuseSeconds: 15,
        hazardIntervalMultiplier: 1.35,
        hazardPenaltyMultiplier: 0.65,
        hazardWarmupBonusSeconds: 1.5,
        description: '+35% fuse timers & slower patrol drones',
      }),
      standard: Object.freeze({
        id: 'standard',
        label: 'STANDARD',
        fuseMultiplier: 1.0,
        minFuseSeconds: 10,
        hazardIntervalMultiplier: 1.0,
        hazardPenaltyMultiplier: 1.0,
        hazardWarmupBonusSeconds: 0,
        description: 'Balanced arcade fuse & hazard pacing',
      }),
      intense: Object.freeze({
        id: 'intense',
        label: 'INTENSE',
        fuseMultiplier: 0.85,
        minFuseSeconds: 12,
        hazardIntervalMultiplier: 0.82,
        hazardPenaltyMultiplier: 1.25,
        hazardWarmupBonusSeconds: -0.5,
        description: '-15% fuse timers & faster patrol drones',
      }),
    }),

    TEXT_SCALES: Object.freeze({
      normal: Object.freeze({
        id: 'normal',
        label: '100%',
        hudScale: 1.0,
        uiScale: 1.0,
      }),
      large: Object.freeze({
        id: 'large',
        label: '115%',
        hudScale: 1.14,
        uiScale: 1.1,
      }),
      xlarge: Object.freeze({
        id: 'xlarge',
        label: '130%',
        hudScale: 1.25,
        uiScale: 1.2,
      }),
    }),

    PLAYER: Object.freeze({
      SIZE: 32,
      SPEED: 220, // legacy/fallback speed reference
      STEP_DURATION_SECONDS: 0.125, // smooth grid step duration
      MAX_HP: 1,
      INVULNERABLE_SECONDS: 0.5,
    }),

    BOMB: Object.freeze({
      SIZE: 32,
      STEP_DURATION_SECONDS: 0.125,
      DEFAULT_FUSE_DURATION: 30,
      DEFAULT_FUSE_RULE: 'on_spawn',
      DEFAULT_BLAST_RADIUS: 1,
      WARNING_THRESHOLD_SECONDS: 10,
      CRITICAL_THRESHOLD_SECONDS: 5,
      CAPTURE_RADIUS: 18,
      SCORE_PER_BOMB: 250,
      SCORE_PER_FUSE_SECOND: 10,
      SCORE_PER_TIME_SECOND: 15,
    }),

    FUSE_RULES: Object.freeze({
      ON_SPAWN: 'on_spawn',
      ON_FIRST_PUSH: 'on_first_push',
      MANUAL: 'manual',
    }),

    EXPLOSION: Object.freeze({
      DURATION_SECONDS: 0.75,
      ACTIVE_COLLISION_SECONDS: 0.45,
      GAME_OVER_DELAY_SECONDS: 0.7,
      PLAYER_DAMAGE: 1,
      CHAIN_DETONATION_ENABLED: true,
      DESTROY_CRATE_OBSTACLES: true,
    }),

    HAZARD: Object.freeze({
      SIZE: 30,
      DEFAULT_STEP_INTERVAL: 0.85,
      DEFAULT_STEP_DURATION: 0.22,
      DEFAULT_ACTIVATION_DELAY: 2.5,
      DEFAULT_TELEGRAPH_DURATION: 0.35,
      DEFAULT_BOMB_FUSE_PENALTY: 3,
      MIN_FUSE_AFTER_SHOCK: 2.5,
      BOMB_SHOCK_COOLDOWN: 2.5,
      PLAYER_DAMAGE: 1,
    }),

    PALETTE: Object.freeze({
      BG_VOID: '#07090d',
      HUD_BG: '#0b0f17',
      HUD_BORDER: '#2c3649',
      HUD_LABEL: '#94a3b8',
      HUD_VALUE: '#f8fafc',
      HUD_SCORE: '#38bdf8',
      HUD_TIME_NORMAL: '#22c55e',
      HUD_TIME_WARN: '#facc15',
      HUD_TIME_CRITICAL: '#ef4444',

      FLOOR_A: '#151b26',
      FLOOR_B: '#19202d',
      FLOOR_SEAM: '#222b3c',
      FLOOR_RIVET: '#2d394f',

      WALL_BASE: '#334155',
      WALL_TOP: '#475569',
      WALL_SHADOW: '#1e293b',
      WALL_TRIM: '#f59e0b',
      WALL_TRIM_DARK: '#111827',

      OBSTACLE_BASE: '#78350f',
      OBSTACLE_TOP: '#b45309',
      OBSTACLE_SHADOW: '#451a03',
      OBSTACLE_STRIPE: '#f59e0b',

      SAFE_ZONE_BG: 'rgba(34, 197, 94, 0.16)',
      SAFE_ZONE_BORDER: '#22c55e',
      SAFE_ZONE_ACTIVE: '#4ade80',

      SWITCH_OFF: '#64748b',
      SWITCH_ON: '#38bdf8',
      SWITCH_BASE: '#1e293b',

      GATE_CLOSED: '#ef4444',
      GATE_CLOSED_DARK: '#7f1d1d',
      GATE_OPEN: '#22c55e',

      BOMB_BODY: '#111827',
      BOMB_RING: '#475569',
      BOMB_FUSE_INACTIVE: '#38bdf8',
      BOMB_FUSE_NORMAL: '#facc15',
      BOMB_FUSE_WARN: '#fb923c',
      BOMB_FUSE_URGENT: '#ef4444',
      BOMB_SECURED: '#22c55e',

      EXPLOSION_CORE: '#fef08a',
      EXPLOSION_INNER: '#f97316',
      EXPLOSION_OUTER: '#ef4444',
      DEBRIS_CRATE: '#d97706',

      PLAYER_SHADOW: 'rgba(0, 0, 0, 0.45)',
      PLAYER_BODY: '#0ea5e9',
      PLAYER_ARMOR: '#e2e8f0',
      PLAYER_OUTLINE: '#082f49',
      PLAYER_VISOR: '#fde047',
      PLAYER_DEAD: '#ef4444',

      HAZARD_BODY: '#7f1d1d',
      HAZARD_RING: '#ef4444',
      HAZARD_CORE: '#fbbf24',
      HAZARD_WARMUP: '#94a3b8',
      HAZARD_TELEGRAPH: '#f97316',

      OVERLAY_PAUSE_BG: 'rgba(7, 9, 13, 0.78)',
      ACCENT_AMBER: '#f59e0b',
      ACCENT_CYAN: '#38bdf8',
      ACCENT_GREEN: '#22c55e',
      ACCENT_RED: '#ef4444',
    }),

    LEVEL_THEMES: Object.freeze({
      1: Object.freeze({
        id: 1,
        sector: 'SECTOR 01 // CRYO BAY',
        accent: '#38bdf8',
        accentSoft: 'rgba(56, 189, 248, 0.18)',
        glow: 'rgba(56, 189, 248, 0.38)',
        bgTop: '#060c18',
        bgBottom: '#0a1426',
        floorA: '#111b2b',
        floorB: '#152236',
        floorBevel: 'rgba(148, 197, 255, 0.08)',
        floorSeam: '#1e304a',
        floorBolt: '#2c4669',
        wallBase: '#273852',
        wallTop: '#3a5275',
        wallShadow: '#121d2e',
        wallTrim: '#38bdf8',
        moteColor: 'rgba(125, 211, 252, 0.42)',
      }),
      2: Object.freeze({
        id: 2,
        sector: 'SECTOR 02 // FOUNDRY GRID',
        accent: '#f59e0b',
        accentSoft: 'rgba(245, 158, 11, 0.18)',
        glow: 'rgba(245, 158, 11, 0.4)',
        bgTop: '#120b07',
        bgBottom: '#1c120a',
        floorA: '#1d1814',
        floorB: '#241d17',
        floorBevel: 'rgba(253, 186, 116, 0.08)',
        floorSeam: '#382a1e',
        floorBolt: '#4d3a29',
        wallBase: '#3f3229',
        wallTop: '#574437',
        wallShadow: '#1e1611',
        wallTrim: '#f59e0b',
        moteColor: 'rgba(251, 191, 36, 0.38)',
      }),
      3: Object.freeze({
        id: 3,
        sector: 'SECTOR 03 // BIO-CONTAINMENT',
        accent: '#10b981',
        accentSoft: 'rgba(16, 185, 129, 0.18)',
        glow: 'rgba(16, 185, 129, 0.38)',
        bgTop: '#061210',
        bgBottom: '#0a1d19',
        floorA: '#10201d',
        floorB: '#142823',
        floorBevel: 'rgba(110, 231, 183, 0.08)',
        floorSeam: '#1d3c34',
        floorBolt: '#2b574b',
        wallBase: '#24413a',
        wallTop: '#335950',
        wallShadow: '#10211c',
        wallTrim: '#10b981',
        moteColor: 'rgba(52, 211, 153, 0.4)',
      }),
      4: Object.freeze({
        id: 4,
        sector: 'SECTOR 04 // REACTOR CORE',
        accent: '#f43f5e',
        accentSoft: 'rgba(244, 63, 94, 0.2)',
        glow: 'rgba(244, 63, 94, 0.42)',
        bgTop: '#130712',
        bgBottom: '#1f0b1c',
        floorA: '#1c1321',
        floorB: '#23172a',
        floorBevel: 'rgba(251, 113, 133, 0.09)',
        floorSeam: '#39223f',
        floorBolt: '#513059',
        wallBase: '#3b2540',
        wallTop: '#523259',
        wallShadow: '#1a0e1d',
        wallTrim: '#f43f5e',
        moteColor: 'rgba(244, 114, 182, 0.42)',
      }),
      5: Object.freeze({
        id: 5,
        sector: 'SECTOR 05 // OBSIDIAN NEXUS',
        accent: '#22d3ee',
        accentSoft: 'rgba(129, 140, 248, 0.2)',
        glow: 'rgba(34, 211, 238, 0.45)',
        bgTop: '#050614',
        bgBottom: '#0d102b',
        floorA: '#101326',
        floorB: '#141830',
        floorBevel: 'rgba(129, 140, 248, 0.1)',
        floorSeam: '#232852',
        floorBolt: '#363f7d',
        wallBase: '#252a4f',
        wallTop: '#373e73',
        wallShadow: '#0f1226',
        wallTrim: '#22d3ee',
        moteColor: 'rgba(165, 180, 252, 0.46)',
      }),
    }),

    CONTROLS: Object.freeze({
      UP: Object.freeze(['KeyW', 'ArrowUp']),
      DOWN: Object.freeze(['KeyS', 'ArrowDown']),
      LEFT: Object.freeze(['KeyA', 'ArrowLeft']),
      RIGHT: Object.freeze(['KeyD', 'ArrowRight']),
      PAUSE: Object.freeze(['KeyP', 'Space']),
      RESTART: Object.freeze(['KeyR']),
      BACK: Object.freeze(['Escape']),
      START: Object.freeze(['Enter', 'Space']),
    }),

    CONTROL_ACTIONS: Object.freeze([
      Object.freeze({ action: 'UP', label: 'Move Up' }),
      Object.freeze({ action: 'DOWN', label: 'Move Down' }),
      Object.freeze({ action: 'LEFT', label: 'Move Left' }),
      Object.freeze({ action: 'RIGHT', label: 'Move Right' }),
      Object.freeze({ action: 'PAUSE', label: 'Pause / Resume' }),
      Object.freeze({ action: 'RESTART', label: 'Restart Level' }),
      Object.freeze({ action: 'BACK', label: 'Back / Menu' }),
    ]),
  });
})(window);
