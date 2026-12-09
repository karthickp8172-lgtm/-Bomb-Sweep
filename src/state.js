(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const GAME_MODES = Object.freeze({
    TITLE: 'TITLE',
    TUTORIAL: 'TUTORIAL',
    LEVEL_SELECT: 'LEVEL_SELECT',
    ACHIEVEMENTS: 'ACHIEVEMENTS',
    SETTINGS: 'SETTINGS',
    CREDITS: 'CREDITS',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    FINAL_VICTORY: 'FINAL_VICTORY',
    LEVEL_FAILED: 'LEVEL_FAILED',
    GAME_OVER: 'GAME_OVER',
  });

  function buildArenaFromLevel(levelConfig, config) {
    const { cols, rows, tileSize } = levelConfig.grid;
    const { FLOOR, WALL, OBSTACLE } = config.ARENA.TILE_TYPES;
    const playableWidth = config.CANVAS.LOGICAL_WIDTH;
    const playableHeight = config.CANVAS.LOGICAL_HEIGHT - config.CANVAS.HUD_HEIGHT;

    const offsetX = Math.floor((playableWidth - cols * tileSize) / 2);
    const offsetY =
      config.CANVAS.HUD_HEIGHT + Math.floor((playableHeight - rows * tileSize) / 2);

    const grid = [];
    for (let row = 0; row < rows; row += 1) {
      grid.push(new Array(cols).fill(FLOOR));
    }

    for (const wall of levelConfig.walls) {
      if (grid[wall.row] && grid[wall.row][wall.col] !== undefined) {
        grid[wall.row][wall.col] = WALL;
      }
    }

    for (const obstacle of levelConfig.obstacles) {
      if (grid[obstacle.row] && grid[obstacle.row][obstacle.col] !== undefined) {
        grid[obstacle.row][obstacle.col] = OBSTACLE;
      }
    }

    return {
      cols,
      rows,
      tileSize,
      offsetX,
      offsetY,
      grid,
    };
  }

  function tileToCenter(arena, col, row) {
    return {
      x: arena.offsetX + col * arena.tileSize + arena.tileSize / 2,
      y: arena.offsetY + row * arena.tileSize + arena.tileSize / 2,
    };
  }

  class StateManager {
    constructor(config, levelRegistry) {
      this.config = config;
      this.levelRegistry = levelRegistry;
      this.mode = GAME_MODES.TITLE;
      this.listeners = new Set();

      const firstLevel = this.levelRegistry.getFirstLevel();
      this.currentLevelId = firstLevel.id;
      this.currentLevelConfig = firstLevel;
      this.difficultyId = 'standard';

      this.arena = null;
      this.player = null;
      this.bombs = [];
      this.hazards = [];
      this.explosions = [];
      this.obstacleEffects = [];
      this.secureEffects = [];
      this.particles = [];
      this.chainArcs = [];
      this.lightFlashes = [];
      this.fuseSparkAccumulator = 0;
      this.screenShake = BombSweep.EffectsSystem
        ? BombSweep.EffectsSystem.createShakeState()
        : { intensity: 0, remaining: 0, duration: 0, offsetX: 0, offsetY: 0 };
      this.obstacles = {};
      this.detonatedBombIds = new Set();
      this.safeZones = [];
      this.switches = [];
      this.gates = [];
      this.limits = { timeSeconds: 0, maxMoves: 0, maxPushes: 0 };

      this.score = 0;
      this.displayScore = 0;
      this.scorePulseRemaining = 0;
      this.lastScoreDelta = null;
      this.comboCount = 0;
      this.maxComboInLevel = 0;
      this.bombShockCount = 0;
      this.timeRemaining = 0;
      this.elapsedTime = 0;
      this.movesUsed = 0;
      this.pushesUsed = 0;
      this.lastPlayerTile = { col: 0, row: 0 };
      this.failureReason = '';
      this.pendingOutcome = null;
      this.completionAwarded = false;
      this.completionSummary = null;
      this.celebrationTimer = 0;
      this.celebrationCooldown = 0;
      this.lastLoadWarning = null;

      this.loadLevel(this.currentLevelId);
    }

    findFallbackValidLevel() {
      const levels = this.levelRegistry.getAll();
      for (let i = 0; i < levels.length; i += 1) {
        const candidate = levels[i];
        if (typeof BombSweep.validateLevelConfig !== 'function') {
          return candidate;
        }
        if (BombSweep.validateLevelConfig(candidate).valid) {
          return candidate;
        }
      }
      return levels[0] || null;
    }

    loadLevel(levelId) {
      let levelConfig = this.levelRegistry.getById(levelId);
      this.lastLoadWarning = null;

      if (!levelConfig) {
        this.lastLoadWarning = `Level ${levelId} not found; fell back to Sector 01.`;
        levelConfig = this.findFallbackValidLevel();
        if (!levelConfig) {
          throw new Error('No playable level configurations available.');
        }
      } else if (typeof BombSweep.validateLevelConfig === 'function') {
        const check = BombSweep.validateLevelConfig(levelConfig);
        if (!check.valid) {
          this.lastLoadWarning = `Invalid level ${levelId} (${check.errors.join('; ')}); fell back to valid level.`;
          const fallback = this.findFallbackValidLevel();
          if (!fallback) {
            throw new Error(`Invalid level ${levelId}: ${check.errors.join('; ')}`);
          }
          levelConfig = fallback;
        }
      }

      this.currentLevelId = levelConfig.id;
      this.currentLevelConfig = levelConfig;
      this.resetSession();
      return levelConfig;
    }

    resetSession() {
      const level = this.currentLevelConfig;
      const arena = buildArenaFromLevel(level, this.config);
      const tileSize = arena.tileSize;
      const spawnPos = tileToCenter(arena, level.playerSpawn.col, level.playerSpawn.row);

      this.arena = arena;
      this.player = {
        col: level.playerSpawn.col,
        row: level.playerSpawn.row,
        x: spawnPos.x,
        y: spawnPos.y,
        fromX: spawnPos.x,
        fromY: spawnPos.y,
        targetX: spawnPos.x,
        targetY: spawnPos.y,
        size: this.config.PLAYER.SIZE,
        facing: level.playerSpawn.facing || 'right',
        isMoving: false,
        moveProgress: 1,
        moveDuration: this.config.PLAYER.STEP_DURATION_SECONDS,
        hp: this.config.PLAYER.MAX_HP,
        maxHp: this.config.PLAYER.MAX_HP,
        invulnerableRemaining: 0,
        alive: true,
      };

      this.lastPlayerTile = {
        col: level.playerSpawn.col,
        row: level.playerSpawn.row,
      };

      this.obstacles = {};
      for (let i = 0; i < level.obstacles.length; i += 1) {
        const obs = level.obstacles[i];
        const maxHp = typeof obs.durability === 'number' ? obs.durability : 1;
        this.obstacles[`${obs.col},${obs.row}`] = {
          col: obs.col,
          row: obs.row,
          kind: obs.kind || 'crate',
          destructible: obs.destructible !== false,
          hp: maxHp,
          maxHp,
          destroyed: false,
        };
      }

      const defaultFuseRule =
        (level.mechanics && level.mechanics.defaultFuseRule) ||
        this.config.BOMB.DEFAULT_FUSE_RULE;

      const defaultBlastRadius =
        typeof level.blastRadius === 'number'
          ? level.blastRadius
          : this.config.BOMB.DEFAULT_BLAST_RADIUS;
      const diffProfile = this.getDifficultyProfile();

      this.bombs = level.bombs.map((bomb) => {
        const pos = tileToCenter(arena, bomb.col, bomb.row);
        const fuseRule = bomb.fuseRule || defaultFuseRule;
        const baseFuseDuration =
          typeof bomb.fuseDuration === 'number'
            ? bomb.fuseDuration
            : this.config.BOMB.DEFAULT_FUSE_DURATION;
        const fuseDuration = Math.max(
          diffProfile.minFuseSeconds || 10,
          Math.round(baseFuseDuration * (diffProfile.fuseMultiplier || 1) * 10) / 10
        );

        return {
          id: bomb.id,
          type: bomb.type,
          col: bomb.col,
          row: bomb.row,
          x: pos.x,
          y: pos.y,
          fromX: pos.x,
          fromY: pos.y,
          targetX: pos.x,
          targetY: pos.y,
          size: this.config.BOMB.SIZE,
          isMoving: false,
          moveProgress: 1,
          moveDuration: this.config.BOMB.STEP_DURATION_SECONDS,
          baseFuseDuration,
          fuseDuration,
          fuseRemaining: fuseDuration,
          fuseRule,
          fuseActive: fuseRule === this.config.FUSE_RULES.ON_SPAWN,
          blastRadius:
            typeof bomb.blastRadius === 'number'
              ? bomb.blastRadius
              : defaultBlastRadius,
          secured: false,
          detonated: false,
          exploded: false,
          chainTriggeredBy: null,
          safeZoneId: null,
        };
      });

      this.explosions = [];
      this.obstacleEffects = [];
      this.secureEffects = [];
      this.particles = [];
      this.chainArcs = [];
      this.lightFlashes = [];
      this.fuseSparkAccumulator = 0;
      this.screenShake = BombSweep.EffectsSystem
        ? BombSweep.EffectsSystem.createShakeState()
        : { intensity: 0, remaining: 0, duration: 0, offsetX: 0, offsetY: 0 };
      this.detonatedBombIds = new Set();

      this.safeZones = level.safeZones.map((zone) => {
        if (BombSweep.SafeZoneSystem) {
          return BombSweep.SafeZoneSystem.createSafeZoneState(zone, arena);
        }
        return {
          id: zone.id,
          label: zone.label,
          col: zone.col,
          row: zone.row,
          x: arena.offsetX + zone.col * tileSize,
          y: arena.offsetY + zone.row * tileSize,
          width: tileSize,
          height: tileSize,
          centerX: arena.offsetX + zone.col * tileSize + tileSize / 2,
          centerY: arena.offsetY + zone.row * tileSize + tileSize / 2,
          active: zone.active !== false,
          acceptedBombIds: zone.acceptedBombIds ? [...zone.acceptedBombIds] : [],
          acceptedTypes: zone.acceptedTypes ? [...zone.acceptedTypes] : [],
          occupiedByBombId: null,
          rejectFlashRemaining: 0,
        };
      });

      this.switches = level.switches.map((sw) => ({
        id: sw.id,
        col: sw.col,
        row: sw.row,
        targetGateId: sw.targetGateId || null,
        targetGateIds: Array.isArray(sw.targetGateIds)
          ? [...sw.targetGateIds]
          : sw.targetGateId
            ? [sw.targetGateId]
            : [],
        targetSafeZoneId: sw.targetSafeZoneId || null,
        mode: sw.mode,
        isPressed: false,
        activated: false,
        x: arena.offsetX + sw.col * tileSize,
        y: arena.offsetY + sw.row * tileSize,
        width: tileSize,
        height: tileSize,
      }));

      this.gates = level.gates.map((gate) => ({
        id: gate.id,
        col: gate.col,
        row: gate.row,
        initiallyOpen: Boolean(gate.initiallyOpen),
        isOpen: Boolean(gate.initiallyOpen),
        x: arena.offsetX + gate.col * tileSize,
        y: arena.offsetY + gate.row * tileSize,
        width: tileSize,
        height: tileSize,
      }));

      this.hazards = (level.hazards || []).map((hazard) => {
        if (BombSweep.HazardSystem) {
          return BombSweep.HazardSystem.createHazardState(
            hazard,
            arena,
            this.config,
            diffProfile
          );
        }
        return { ...hazard };
      });

      const rawLimits = level.limits || {};
      const safeTimeSeconds =
        typeof rawLimits.timeSeconds === 'number' &&
        Number.isFinite(rawLimits.timeSeconds) &&
        rawLimits.timeSeconds > 0
          ? rawLimits.timeSeconds
          : this.config.GAME.ROUND_DURATION_SECONDS;
      this.limits = {
        ...rawLimits,
        timeSeconds: safeTimeSeconds,
        maxMoves:
          typeof rawLimits.maxMoves === 'number' &&
          Number.isFinite(rawLimits.maxMoves) &&
          rawLimits.maxMoves >= 1
            ? Math.floor(rawLimits.maxMoves)
            : 100,
        maxPushes:
          typeof rawLimits.maxPushes === 'number' &&
          Number.isFinite(rawLimits.maxPushes) &&
          rawLimits.maxPushes >= 1
            ? Math.floor(rawLimits.maxPushes)
            : 40,
      };
      this.score = 0;
      this.displayScore = 0;
      this.scorePulseRemaining = 0;
      this.lastScoreDelta = null;
      this.comboCount = 0;
      this.maxComboInLevel = 0;
      this.bombShockCount = 0;
      this.timeRemaining = this.limits.timeSeconds;
      this.elapsedTime = 0;
      this.movesUsed = 0;
      this.pushesUsed = 0;
      this.failureReason = '';
      this.pendingOutcome = null;
      this.completionAwarded = false;
      this.completionSummary = null;
      this.celebrationTimer = 0;
      this.celebrationCooldown = 0;
    }

    getDifficultyProfile(difficultyId = this.difficultyId) {
      const profiles = this.config.DIFFICULTY_PROFILES || {};
      return (
        profiles[difficultyId] ||
        profiles.standard || {
          id: 'standard',
          label: 'STANDARD',
          fuseMultiplier: 1.0,
          minFuseSeconds: 10,
          hazardIntervalMultiplier: 1.0,
          hazardPenaltyMultiplier: 1.0,
          hazardWarmupBonusSeconds: 0,
        }
      );
    }

    applyDifficultyProfile(difficultyId) {
      const profile = this.getDifficultyProfile(difficultyId);
      const changed = this.difficultyId !== profile.id;
      this.difficultyId = profile.id;
      if (!changed) {
        return;
      }

      for (let i = 0; i < this.bombs.length; i += 1) {
        const bomb = this.bombs[i];
        if (bomb.secured || bomb.detonated) {
          continue;
        }
        const base = bomb.baseFuseDuration || bomb.fuseDuration;
        const newDuration = Math.max(
          profile.minFuseSeconds || 10,
          Math.round(base * (profile.fuseMultiplier || 1) * 10) / 10
        );
        const ratio =
          bomb.fuseDuration > 0
            ? Math.max(0, Math.min(1, bomb.fuseRemaining / bomb.fuseDuration))
            : 1;
        bomb.fuseDuration = newDuration;
        if (!bomb.fuseActive) {
          bomb.fuseRemaining = newDuration;
        } else {
          const safeFloor = Math.min(bomb.fuseRemaining, 5);
          bomb.fuseRemaining = Math.max(
            safeFloor,
            Math.min(newDuration, Math.round(newDuration * ratio * 10) / 10)
          );
        }
      }

      for (let i = 0; i < this.hazards.length; i += 1) {
        const h = this.hazards[i];
        const baseInterval = h.baseStepIntervalSeconds || h.stepIntervalSeconds;
        const basePenalty = h.baseBombFusePenaltySeconds || h.bombFusePenaltySeconds;
        h.stepIntervalSeconds = Math.max(
          0.45,
          Math.round(baseInterval * (profile.hazardIntervalMultiplier || 1) * 100) / 100
        );
        h.bombFusePenaltySeconds = Math.max(
          1,
          Math.round(basePenalty * (profile.hazardPenaltyMultiplier || 1) * 10) / 10
        );
      }
    }

    setMode(nextMode) {
      if (!Object.prototype.hasOwnProperty.call(GAME_MODES, nextMode)) {
        throw new Error(`Invalid game mode: ${nextMode}`);
      }
      if (this.mode === nextMode) {
        return;
      }
      const prevMode = this.mode;
      this.mode = nextMode;
      for (const listener of this.listeners) {
        listener(nextMode, prevMode);
      }
    }

    onModeChange(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    getSecuredCount() {
      let count = 0;
      for (let i = 0; i < this.bombs.length; i += 1) {
        if (this.bombs[i].secured) {
          count += 1;
        }
      }
      return count;
    }

    getTotalBombs() {
      return this.bombs.length;
    }

    getRemainingBombsCount() {
      let remaining = 0;
      for (let i = 0; i < this.bombs.length; i += 1) {
        if (!this.bombs[i].secured && !this.bombs[i].detonated) {
          remaining += 1;
        }
      }
      return remaining;
    }

    areAllBombsSecured() {
      return this.bombs.length > 0 && this.getSecuredCount() === this.bombs.length;
    }

    isTitle() {
      return this.mode === GAME_MODES.TITLE;
    }

    isTutorial() {
      return this.mode === GAME_MODES.TUTORIAL;
    }

    isLevelSelect() {
      return this.mode === GAME_MODES.LEVEL_SELECT;
    }

    isAchievements() {
      return this.mode === GAME_MODES.ACHIEVEMENTS;
    }

    isSettings() {
      return this.mode === GAME_MODES.SETTINGS;
    }

    isCredits() {
      return this.mode === GAME_MODES.CREDITS;
    }

    isPlaying() {
      return this.mode === GAME_MODES.PLAYING;
    }

    isPaused() {
      return this.mode === GAME_MODES.PAUSED;
    }

    isLevelComplete() {
      return (
        this.mode === GAME_MODES.LEVEL_COMPLETE ||
        this.mode === GAME_MODES.FINAL_VICTORY
      );
    }

    isFinalVictory() {
      return this.mode === GAME_MODES.FINAL_VICTORY;
    }

    isLevelFailed() {
      return this.mode === GAME_MODES.LEVEL_FAILED;
    }

    isGameOver() {
      return this.mode === GAME_MODES.GAME_OVER;
    }
  }

  BombSweep.GAME_MODES = GAME_MODES;
  BombSweep.StateManager = StateManager;
  BombSweep.tileToCenter = tileToCenter;
})(window);
