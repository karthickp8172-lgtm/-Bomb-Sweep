(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function createPerimeterWalls(cols, rows) {
    const coords = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (row === 0 || row === rows - 1 || col === 0 || col === cols - 1) {
          coords.push({ col, row });
        }
      }
    }
    return coords;
  }

  function defineLevel(spec) {
    const tileSize = spec.grid.tileSize || 48;
    const cols = spec.grid.cols;
    const rows = spec.grid.rows;
    const perimeter = createPerimeterWalls(cols, rows);
    const interiorWalls = spec.walls || [];
    const levelBlastRadius =
      typeof spec.blastRadius === 'number'
        ? spec.blastRadius
        : spec.mechanics && typeof spec.mechanics.blastRadius === 'number'
          ? spec.mechanics.blastRadius
          : 1;

    return Object.freeze({
      id: spec.id,
      code: spec.code || `LVL-${String(spec.id).padStart(2, '0')}`,
      name: spec.name,
      difficulty: spec.difficulty,
      description: spec.description || '',
      blastRadius: levelBlastRadius,
      grid: Object.freeze({
        cols,
        rows,
        tileSize,
      }),
      playerSpawn: Object.freeze({
        col: spec.playerSpawn.col,
        row: spec.playerSpawn.row,
        facing: spec.playerSpawn.facing || 'right',
      }),
      bombs: Object.freeze(
        spec.bombs.map((bomb) =>
          Object.freeze({
            id: bomb.id,
            col: bomb.col,
            row: bomb.row,
            fuseDuration: bomb.fuseDuration,
            fuseRule:
              bomb.fuseRule ||
              (spec.mechanics && spec.mechanics.defaultFuseRule) ||
              'on_spawn',
            blastRadius:
              typeof bomb.blastRadius === 'number'
                ? bomb.blastRadius
                : levelBlastRadius,
            type: bomb.type || 'standard',
          })
        )
      ),
      safeZones: Object.freeze(
        spec.safeZones.map((zone) =>
          Object.freeze({
            id: zone.id,
            col: zone.col,
            row: zone.row,
            label: zone.label || zone.id,
            active: zone.active !== false,
            acceptedBombIds: Object.freeze(
              Array.isArray(zone.acceptedBombIds) ? [...zone.acceptedBombIds] : []
            ),
            acceptedTypes: Object.freeze(
              Array.isArray(zone.acceptedTypes) ? [...zone.acceptedTypes] : []
            ),
          })
        )
      ),
      walls: Object.freeze(
        perimeter.concat(interiorWalls).map((w) => Object.freeze({ col: w.col, row: w.row }))
      ),
      obstacles: Object.freeze(
        (spec.obstacles || []).map((o) => {
          const kind = o.kind || 'crate';
          const destructible =
            typeof o.destructible === 'boolean' ? o.destructible : kind === 'crate';
          const durability =
            typeof o.durability === 'number'
              ? o.durability
              : typeof o.hp === 'number'
                ? o.hp
                : 1;
          return Object.freeze({
            col: o.col,
            row: o.row,
            kind,
            destructible,
            durability: Math.max(1, Math.floor(durability)),
          });
        })
      ),
      switches: Object.freeze(
        (spec.switches || []).map((sw) => {
          const gateList = Array.isArray(sw.targetGateIds)
            ? [...sw.targetGateIds]
            : sw.targetGateId
              ? [sw.targetGateId]
              : [];
          return Object.freeze({
            id: sw.id,
            col: sw.col,
            row: sw.row,
            targetGateId: sw.targetGateId || gateList[0] || null,
            targetGateIds: Object.freeze(gateList),
            targetSafeZoneId: sw.targetSafeZoneId || null,
            mode: sw.mode || 'latch',
          });
        })
      ),
      gates: Object.freeze(
        (spec.gates || []).map((gate) =>
          Object.freeze({
            id: gate.id,
            col: gate.col,
            row: gate.row,
            initiallyOpen: Boolean(gate.initiallyOpen),
          })
        )
      ),
      hazards: Object.freeze(
        (spec.hazards || []).map((h) =>
          Object.freeze({
            id: h.id,
            type: h.type || 'patrol_drone',
            pattern: h.pattern || 'ping_pong',
            col: h.col,
            row: h.row,
            direction: h.direction
              ? Object.freeze({ dx: h.direction.dx || 0, dy: h.direction.dy || 0 })
              : Object.freeze({ dx: 0, dy: 1 }),
            waypoints: Object.freeze(
              Array.isArray(h.waypoints)
                ? h.waypoints.map((wp) => Object.freeze({ col: wp.col, row: wp.row }))
                : []
            ),
            stepIntervalSeconds: h.stepIntervalSeconds,
            stepDurationSeconds: h.stepDurationSeconds,
            activationDelaySeconds: h.activationDelaySeconds,
            telegraphDurationSeconds: h.telegraphDurationSeconds,
            bombFusePenaltySeconds: h.bombFusePenaltySeconds,
            minFuseAfterShockSeconds: h.minFuseAfterShockSeconds,
            bombShockCooldownSeconds: h.bombShockCooldownSeconds,
          })
        )
      ),
      limits: Object.freeze({
        timeSeconds: spec.limits.timeSeconds,
        maxMoves: spec.limits.maxMoves,
        maxPushes: spec.limits.maxPushes,
        maxBombs:
          typeof spec.limits.maxBombs === 'number'
            ? spec.limits.maxBombs
            : spec.bombs.length,
      }),
      objective: Object.freeze({
        title: (spec.objective && spec.objective.title) || `OBJECTIVE // ${spec.name.toUpperCase()}`,
        text: (spec.objective && spec.objective.text) || spec.description || '',
      }),
      instructions:
        spec.instructions ||
        'Use WASD or Arrow Keys to move and push bombs into green SAFE zones. Press R to restart.',
      efficiencyBonus: spec.efficiencyBonus
        ? Object.freeze({
            label: spec.efficiencyBonus.label || 'EFFICIENCY BONUS',
            maxMovesForBonus: spec.efficiencyBonus.maxMovesForBonus,
            maxPushesForBonus: spec.efficiencyBonus.maxPushesForBonus,
            bonusPoints: spec.efficiencyBonus.bonusPoints,
          })
        : null,
      scoring: Object.freeze(
        Object.assign(
          {
            perBomb: 250,
            perFuseSecond: 10,
            comboStepRate: 0.25,
            maxComboMultiplier: 2.5,
            levelMultiplier: 1,
            perTimeRemainingSecond: 15,
            perRemainingMove: 3,
            perRemainingPush: 6,
          },
          spec.scoring || {}
        )
      ),
      // Clean interface hooks for future phases (special bombs, hazards, timed gates)
      mechanics: Object.freeze(
        Object.assign(
          {
            bombTypes: ['standard'],
            defaultFuseRule: 'on_spawn',
            blastRadius: levelBlastRadius,
            gateBehavior: 'latch',
            hazardsEnabled: false,
            chainDetonation: true,
            allowSurvivableDetonation: false,
          },
          spec.mechanics || {}
        )
      ),
    });
  }

  const LEVELS = Object.freeze([
    defineLevel({
      id: 1,
      name: 'Bomb Basics',
      difficulty: 'EASY',
      description: 'Push the timed bomb into the green SAFE zone before detonation.',
      blastRadius: 1,
      grid: { cols: 12, rows: 8, tileSize: 48 },
      playerSpawn: { col: 2, row: 4, facing: 'right' },
      bombs: [
        {
          id: 'B1',
          col: 5,
          row: 4,
          fuseDuration: 45,
          fuseRule: 'on_spawn',
          blastRadius: 1,
          type: 'standard',
        },
      ],
      safeZones: [{ id: 'Z1', col: 9, row: 4, label: 'SAFE' }],
      walls: [
        { col: 3, row: 1 },
        { col: 3, row: 6 },
      ],
      obstacles: [
        { col: 7, row: 2, kind: 'crate' },
        { col: 7, row: 5, kind: 'crate' },
      ],
      switches: [],
      gates: [],
      limits: { timeSeconds: 90, maxMoves: 80, maxPushes: 25 },
      scoring: {
        perBomb: 250,
        perFuseSecond: 10,
        comboStepRate: 0.25,
        maxComboMultiplier: 2.5,
        perTimeRemainingSecond: 15,
        perRemainingMove: 3,
        perRemainingPush: 6,
      },
      objective: {
        title: 'OBJECTIVE // BOMB BASICS',
        text: 'Push the timed bomb (B1) into the green SAFE zone before its 45s fuse expires.',
      },
      instructions:
        'Move with WASD or Arrow Keys. Walk behind B1 and push it right into SAFE. Press R to restart.',
      efficiencyBonus: {
        label: 'EFFICIENCY BONUS',
        maxMovesForBonus: 18,
        maxPushesForBonus: 8,
        bonusPoints: 300,
      },
    }),

    defineLevel({
      id: 2,
      name: 'Switch & Survive',
      difficulty: 'MEDIUM',
      description: 'Toggle floor switches to unlock bulkhead gates under a strict move budget.',
      blastRadius: 1,
      grid: { cols: 16, rows: 10, tileSize: 48 },
      playerSpawn: { col: 2, row: 4, facing: 'right' },
      bombs: [
        {
          id: 'B1',
          col: 6,
          row: 3,
          fuseDuration: 26,
          fuseRule: 'on_spawn',
          blastRadius: 1,
          type: 'standard',
        },
        {
          id: 'B2',
          col: 6,
          row: 6,
          fuseDuration: 30,
          fuseRule: 'on_spawn',
          blastRadius: 1,
          type: 'standard',
        },
      ],
      safeZones: [
        { id: 'Z1', col: 13, row: 2, label: 'SAFE A' },
        { id: 'Z2', col: 13, row: 7, label: 'SAFE B' },
      ],
      walls: [
        { col: 8, row: 1 },
        { col: 8, row: 2 },
        { col: 8, row: 4 },
        { col: 8, row: 5 },
        { col: 8, row: 7 },
        { col: 8, row: 8 },
      ],
      obstacles: [
        { col: 4, row: 3, kind: 'crate' },
        { col: 5, row: 5, kind: 'crate' },
        { col: 6, row: 2, kind: 'crate' },
        { col: 3, row: 6, kind: 'crate' },
        { col: 11, row: 2, kind: 'crate' },
        { col: 11, row: 4, kind: 'crate' },
        { col: 11, row: 5, kind: 'crate' },
        { col: 11, row: 7, kind: 'crate' },
      ],
      switches: [
        { id: 'S1', col: 2, row: 2, targetGateId: 'G1', mode: 'toggle' },
        { id: 'S2', col: 2, row: 7, targetGateId: 'G2', mode: 'toggle' },
      ],
      gates: [
        { id: 'G1', col: 8, row: 3, initiallyOpen: false },
        { id: 'G2', col: 8, row: 6, initiallyOpen: false },
      ],
      limits: { timeSeconds: 75, maxMoves: 70, maxPushes: 28 },
      scoring: {
        perBomb: 300,
        perFuseSecond: 12,
        comboStepRate: 0.25,
        maxComboMultiplier: 2.5,
        perTimeRemainingSecond: 18,
        perRemainingMove: 4,
        perRemainingPush: 8,
      },
      objective: {
        title: 'OBJECTIVE // SWITCH & SURVIVE',
        text: 'Step on switches S1 & S2 to toggle gates G1 & G2, then push B1 & B2 to SAFE A & B.',
      },
      instructions:
        'Switches S1/S2 toggle gates G1/G2 open or closed. Watch your remaining MOVES & PUSHES!',
      efficiencyBonus: {
        label: 'TACTICAL BONUS',
        maxMovesForBonus: 54,
        maxPushesForBonus: 18,
        bonusPoints: 400,
      },
    }),

    defineLevel({
      id: 3,
      name: 'Explosive Maze',
      difficulty: 'MEDIUM',
      description: 'Guide each bomb through narrow maze corridors to its matching safe zone.',
      blastRadius: 2,
      grid: { cols: 18, rows: 11, tileSize: 48 },
      playerSpawn: { col: 2, row: 5, facing: 'right' },
      bombs: [
        {
          id: 'B1',
          col: 6,
          row: 3,
          fuseDuration: 32,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B2',
          col: 6,
          row: 4,
          fuseDuration: 38,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B3',
          col: 10,
          row: 5,
          fuseDuration: 44,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
      ],
      safeZones: [
        { id: 'Z1', col: 15, row: 2, label: 'Z1:B1', acceptedBombIds: ['B1'] },
        { id: 'Z2', col: 15, row: 8, label: 'Z2:B2', acceptedBombIds: ['B2'] },
        { id: 'Z3', col: 15, row: 5, label: 'Z3:B3', acceptedBombIds: ['B3'] },
      ],
      walls: [
        { col: 4, row: 1 },
        { col: 4, row: 2 },
        { col: 4, row: 4 },
        { col: 4, row: 5 },
        { col: 4, row: 6 },
        { col: 4, row: 8 },
        { col: 4, row: 9 },
        { col: 8, row: 1 },
        { col: 8, row: 4 },
        { col: 8, row: 6 },
        { col: 8, row: 9 },
        { col: 12, row: 1 },
        { col: 12, row: 2 },
        { col: 12, row: 5 },
        { col: 12, row: 8 },
        { col: 12, row: 9 },
      ],
      obstacles: [
        { col: 7, row: 5, kind: 'crate', durability: 1 },
        { col: 8, row: 2, kind: 'crate', durability: 1 },
        { col: 8, row: 8, kind: 'crate', durability: 1 },
        { col: 10, row: 4, kind: 'crate', durability: 1 },
        { col: 10, row: 6, kind: 'crate', durability: 1 },
        { col: 12, row: 4, kind: 'crate', durability: 1 },
        { col: 12, row: 6, kind: 'crate', durability: 1 },
      ],
      switches: [],
      gates: [],
      limits: { timeSeconds: 110, maxMoves: 130, maxPushes: 45 },
      objective: {
        title: 'OBJECTIVE // EXPLOSIVE MAZE',
        text: 'Push B1, B2, and B3 through the maze corridors into their designated SAFE zones.',
      },
      instructions:
        'Match bomb IDs (B1->B1, B2->B2, B3->B3). Keep B1 & B2 clear of chain blasts!',
      scoring: {
        perBomb: 350,
        perFuseSecond: 12,
        perTimeRemainingSecond: 20,
        perRemainingMove: 5,
        perRemainingPush: 10,
      },
      efficiencyBonus: {
        label: 'MAZE MASTER BONUS',
        maxMovesForBonus: 82,
        maxPushesForBonus: 34,
        bonusPoints: 500,
      },
    }),

    defineLevel({
      id: 4,
      name: 'Countdown Chaos',
      difficulty: 'HARD',
      description: 'Unlock dual vault gates, evade patrol drones, and defuse staggered fuses.',
      blastRadius: 2,
      grid: { cols: 18, rows: 12, tileSize: 48 },
      playerSpawn: { col: 2, row: 6, facing: 'right' },
      bombs: [
        {
          id: 'B1',
          col: 7,
          row: 4,
          fuseDuration: 22,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B2',
          col: 7,
          row: 8,
          fuseDuration: 29,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B3',
          col: 9,
          row: 6,
          fuseDuration: 36,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
      ],
      safeZones: [
        { id: 'Z1', col: 16, row: 2, label: 'SAFE A' },
        { id: 'Z2', col: 16, row: 5, label: 'SAFE B' },
        { id: 'Z3', col: 16, row: 9, label: 'SAFE C' },
      ],
      walls: [
        { col: 5, row: 3 },
        { col: 5, row: 4 },
        { col: 5, row: 7 },
        { col: 5, row: 8 },
        { col: 13, row: 1 },
        { col: 13, row: 2 },
        { col: 13, row: 3 },
        { col: 13, row: 5 },
        { col: 13, row: 6 },
        { col: 13, row: 7 },
        { col: 13, row: 9 },
        { col: 13, row: 10 },
      ],
      obstacles: [
        { col: 8, row: 3, kind: 'crate', durability: 1 },
        { col: 8, row: 7, kind: 'crate', durability: 1 },
        { col: 10, row: 5, kind: 'crate', durability: 1 },
      ],
      switches: [
        { id: 'S1', col: 3, row: 2, targetGateId: 'G1', mode: 'latch' },
        { id: 'S2', col: 3, row: 9, targetGateId: 'G2', mode: 'latch' },
      ],
      gates: [
        { id: 'G1', col: 13, row: 4, initiallyOpen: false },
        { id: 'G2', col: 13, row: 8, initiallyOpen: false },
      ],
      hazards: [
        {
          id: 'H1',
          type: 'patrol_drone',
          pattern: 'ping_pong',
          col: 11,
          row: 9,
          direction: { dx: 0, dy: -1 },
          stepIntervalSeconds: 0.75,
          stepDurationSeconds: 0.22,
          activationDelaySeconds: 2.5,
          telegraphDurationSeconds: 0.35,
        },
        {
          id: 'H2',
          type: 'patrol_drone',
          pattern: 'ping_pong',
          col: 6,
          row: 6,
          direction: { dx: 0, dy: -1 },
          stepIntervalSeconds: 0.8,
          stepDurationSeconds: 0.22,
          activationDelaySeconds: 3.0,
          telegraphDurationSeconds: 0.35,
        },
      ],
      limits: { timeSeconds: 90, maxMoves: 135, maxPushes: 50 },
      objective: {
        title: 'OBJECTIVE // COUNTDOWN CHAOS',
        text: 'Trigger S1 & S2 to open vault gates G1 & G2, dodge drones H1/H2, and secure B1–B3.',
      },
      instructions:
        'Prioritize B1 (22s), then B2 (29s) & B3 (36s). Use North/South vault paths!',
      scoring: {
        perBomb: 400,
        perFuseSecond: 14,
        perTimeRemainingSecond: 22,
        perRemainingMove: 6,
        perRemainingPush: 12,
      },
      efficiencyBonus: {
        label: 'CHAOS MASTER BONUS',
        maxMovesForBonus: 98,
        maxPushesForBonus: 36,
        bonusPoints: 650,
      },
      mechanics: { hazardsEnabled: true },
    }),

    defineLevel({
      id: 5,
      name: 'Ultimate Bomb Sweep',
      difficulty: 'EXPERT',
      description: 'Master maze corridors, dual switches, crates, and drones to clear all 4 warheads.',
      blastRadius: 2,
      grid: { cols: 20, rows: 12, tileSize: 48 },
      playerSpawn: { col: 2, row: 6, facing: 'right' },
      bombs: [
        {
          id: 'B1',
          col: 6,
          row: 3,
          fuseDuration: 28,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B2',
          col: 6,
          row: 4,
          fuseDuration: 34,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B3',
          col: 11,
          row: 8,
          fuseDuration: 40,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
        {
          id: 'B4',
          col: 10,
          row: 8,
          fuseDuration: 46,
          fuseRule: 'on_spawn',
          blastRadius: 2,
          type: 'standard',
        },
      ],
      safeZones: [
        { id: 'Z1', col: 17, row: 2, label: 'Z1:B1', acceptedBombIds: ['B1'] },
        { id: 'Z2', col: 17, row: 4, label: 'Z2:B2', acceptedBombIds: ['B2'] },
        { id: 'Z3', col: 17, row: 7, label: 'Z3:B3', acceptedBombIds: ['B3'] },
        { id: 'Z4', col: 17, row: 9, label: 'Z4:B4', acceptedBombIds: ['B4'] },
      ],
      walls: [
        { col: 4, row: 1 },
        { col: 4, row: 4 },
        { col: 4, row: 5 },
        { col: 4, row: 6 },
        { col: 4, row: 7 },
        { col: 4, row: 10 },
        { col: 8, row: 1 },
        { col: 8, row: 5 },
        { col: 8, row: 6 },
        { col: 8, row: 10 },
        { col: 14, row: 1 },
        { col: 14, row: 2 },
        { col: 14, row: 4 },
        { col: 14, row: 5 },
        { col: 15, row: 5 },
        { col: 16, row: 5 },
        { col: 17, row: 5 },
        { col: 18, row: 5 },
        { col: 14, row: 6 },
        { col: 14, row: 7 },
        { col: 14, row: 9 },
        { col: 14, row: 10 },
      ],
      obstacles: [
        { col: 5, row: 2, kind: 'crate', durability: 1 },
        { col: 5, row: 9, kind: 'crate', durability: 1 },
        { col: 9, row: 4, kind: 'crate', durability: 2 },
        { col: 9, row: 7, kind: 'crate', durability: 2 },
        { col: 12, row: 2, kind: 'crate', durability: 1 },
        { col: 12, row: 10, kind: 'crate', durability: 1 },
      ],
      switches: [
        { id: 'S1', col: 2, row: 2, targetGateId: 'G1', mode: 'latch' },
        { id: 'S2', col: 2, row: 9, targetGateId: 'G2', mode: 'latch' },
      ],
      gates: [
        { id: 'G1', col: 14, row: 3, initiallyOpen: false },
        { id: 'G2', col: 14, row: 8, initiallyOpen: false },
      ],
      hazards: [
        {
          id: 'H1',
          type: 'patrol_drone',
          pattern: 'ping_pong',
          col: 7,
          row: 9,
          direction: { dx: 0, dy: -1 },
          stepIntervalSeconds: 0.7,
          stepDurationSeconds: 0.2,
          activationDelaySeconds: 2.5,
          telegraphDurationSeconds: 0.32,
        },
        {
          id: 'H2',
          type: 'patrol_drone',
          pattern: 'ping_pong',
          col: 13,
          row: 2,
          direction: { dx: 0, dy: 1 },
          stepIntervalSeconds: 0.65,
          stepDurationSeconds: 0.2,
          activationDelaySeconds: 3.0,
          telegraphDurationSeconds: 0.32,
        },
      ],
      limits: { timeSeconds: 130, maxMoves: 185, maxPushes: 68 },
      objective: {
        title: 'OBJECTIVE // ULTIMATE BOMB SWEEP',
        text: 'Unlock G1 & G2, evade H1 & H2, and guide B1–B4 into matching Z1–Z4 vaults.',
      },
      instructions:
        'Match B1->Z1, B2->Z2, B3->Z3, B4->Z4. Final Sector x1.5 Score Multiplier active!',
      scoring: {
        levelMultiplier: 1.5,
        perBomb: 450,
        perFuseSecond: 15,
        comboStepRate: 0.25,
        maxComboMultiplier: 2.5,
        perTimeRemainingSecond: 25,
        perRemainingMove: 7,
        perRemainingPush: 14,
      },
      efficiencyBonus: {
        label: 'ULTIMATE SWEEPER BONUS',
        maxMovesForBonus: 140,
        maxPushesForBonus: 50,
        bonusPoints: 1000,
      },
      mechanics: { hazardsEnabled: true },
    }),
  ]);

  function validateLevelConfig(level) {
    const errors = [];
    if (!level || typeof level !== 'object') {
      return { valid: false, errors: ['Level config must be an object.'] };
    }

    const { cols, rows, tileSize } = level.grid || {};
    if (!Number.isInteger(cols) || cols < 6 || !Number.isInteger(rows) || rows < 6) {
      errors.push(`Invalid grid dimensions on level ${level.id}`);
    }
    if (!Number.isFinite(tileSize) || tileSize <= 0) {
      errors.push(`Invalid tileSize on level ${level.id}`);
    }
    if (!level.name || !level.difficulty) {
      errors.push(`Missing name or difficulty on level ${level.id}`);
    }
    if (!Number.isFinite(level.blastRadius) || level.blastRadius < 0) {
      errors.push(`Invalid blastRadius on level ${level.id}`);
    }
    if (!level.limits || level.limits.timeSeconds <= 0 || level.limits.maxMoves <= 0) {
      errors.push(`Invalid limits on level ${level.id}`);
    }

    const inBounds = (col, row) => col >= 0 && col < cols && row >= 0 && row < rows;
    const key = (col, row) => `${col},${row}`;

    const blockedSet = new Set();
    for (const w of level.walls || []) {
      if (!inBounds(w.col, w.row)) {
        errors.push(`Wall out of bounds (${w.col},${w.row}) on level ${level.id}`);
      }
      blockedSet.add(key(w.col, w.row));
    }
    for (const o of level.obstacles || []) {
      if (!inBounds(o.col, o.row)) {
        errors.push(`Obstacle out of bounds (${o.col},${o.row}) on level ${level.id}`);
      }
      if (o.destructible && (!Number.isFinite(o.durability) || o.durability < 1)) {
        errors.push(`Invalid obstacle durability at (${o.col},${o.row}) on level ${level.id}`);
      }
      blockedSet.add(key(o.col, o.row));
    }

    const spawn = level.playerSpawn;
    if (!spawn || !inBounds(spawn.col, spawn.row) || blockedSet.has(key(spawn.col, spawn.row))) {
      errors.push(`Invalid playerSpawn on level ${level.id}`);
    }

    if (!Array.isArray(level.bombs) || level.bombs.length === 0) {
      errors.push(`Level ${level.id} must define at least one bomb.`);
    } else {
      for (const b of level.bombs) {
        if (!inBounds(b.col, b.row) || blockedSet.has(key(b.col, b.row)) || b.fuseDuration <= 0) {
          errors.push(`Invalid bomb ${b.id} on level ${level.id}`);
        }
      }
    }

    if (!Array.isArray(level.safeZones) || level.safeZones.length < (level.bombs || []).length) {
      errors.push(`Level ${level.id} has fewer safeZones than bombs.`);
    } else {
      const bombIds = new Set((level.bombs || []).map((b) => b.id));
      for (const z of level.safeZones) {
        if (!inBounds(z.col, z.row) || blockedSet.has(key(z.col, z.row))) {
          errors.push(`Invalid safeZone ${z.id} on level ${level.id}`);
        }
        for (const acceptedId of z.acceptedBombIds || []) {
          if (!bombIds.has(acceptedId)) {
            errors.push(`SafeZone ${z.id} references unknown bomb ${acceptedId} on level ${level.id}`);
          }
        }
      }
    }

    const gateIds = new Set((level.gates || []).map((g) => g.id));
    const safeZoneIds = new Set((level.safeZones || []).map((z) => z.id));
    for (const g of level.gates || []) {
      if (!inBounds(g.col, g.row)) {
        errors.push(`Gate ${g.id} out of bounds on level ${level.id}`);
      }
    }
    for (const sw of level.switches || []) {
      if (!inBounds(sw.col, sw.row) || blockedSet.has(key(sw.col, sw.row))) {
        errors.push(`Switch ${sw.id} invalid position on level ${level.id}`);
      }
      for (const gid of sw.targetGateIds || []) {
        if (!gateIds.has(gid)) {
          errors.push(`Switch ${sw.id} references missing gate ${gid} on level ${level.id}`);
        }
      }
      if (sw.targetSafeZoneId && !safeZoneIds.has(sw.targetSafeZoneId)) {
        errors.push(`Switch ${sw.id} references missing safeZone ${sw.targetSafeZoneId} on level ${level.id}`);
      }
    }

    for (const h of level.hazards || []) {
      if (!inBounds(h.col, h.row) || blockedSet.has(key(h.col, h.row))) {
        errors.push(`Hazard ${h.id} invalid position on level ${level.id}`);
      }
      if (spawn && Math.abs(h.col - spawn.col) + Math.abs(h.row - spawn.row) <= 1) {
        errors.push(`Hazard ${h.id} spawns too close to playerSpawn on level ${level.id}`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  const LevelRegistry = Object.freeze({
    getAll() {
      return LEVELS;
    },

    count() {
      return LEVELS.length;
    },

    getById(id) {
      return LEVELS.find((lvl) => lvl.id === id) || null;
    },

    getFirstLevel() {
      return LEVELS[0] || null;
    },

    getNextLevel(currentId) {
      const index = LEVELS.findIndex((lvl) => lvl.id === currentId);
      if (index === -1 || index + 1 >= LEVELS.length) {
        return null;
      }
      return LEVELS[index + 1];
    },

    validateAll() {
      const results = LEVELS.map((level) => ({
        id: level.id,
        name: level.name,
        ...validateLevelConfig(level),
      }));
      return {
        valid: results.every((r) => r.valid),
        results,
      };
    },
  });

  BombSweep.LEVELS = LEVELS;
  BombSweep.LevelRegistry = LevelRegistry;
  BombSweep.validateLevelConfig = validateLevelConfig;
})(window);
