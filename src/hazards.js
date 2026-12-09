(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function getTileCenter(arena, col, row) {
    return {
      x: arena.offsetX + col * arena.tileSize + arena.tileSize / 2,
      y: arena.offsetY + row * arena.tileSize + arena.tileSize / 2,
    };
  }

  function isHazardAt(state, col, row, ignoreHazardId = null) {
    if (!state.hazards) {
      return false;
    }
    for (let i = 0; i < state.hazards.length; i += 1) {
      const h = state.hazards[i];
      if (h.id !== ignoreHazardId && h.col === col && h.row === row) {
        return true;
      }
    }
    return false;
  }

  function getBombAt(state, col, row) {
    for (let i = 0; i < state.bombs.length; i += 1) {
      const b = state.bombs[i];
      if (!b.detonated && b.col === col && b.row === row) {
        return b;
      }
    }
    return null;
  }

  function isCellWalkableForHazard(state, config, col, row) {
    const arena = state.arena;
    if (col < 0 || col >= arena.cols || row < 0 || row >= arena.rows) {
      return false;
    }
    const { FLOOR } = config.ARENA.TILE_TYPES;
    if (arena.grid[row][col] !== FLOOR) {
      return false;
    }
    for (let i = 0; i < state.gates.length; i += 1) {
      const gate = state.gates[i];
      if (!gate.isOpen && gate.col === col && gate.row === row) {
        return false;
      }
    }
    return true;
  }

  function createHazardState(hazardConfig, arena, config, difficultyProfile = null) {
    const pos = getTileCenter(arena, hazardConfig.col, hazardConfig.row);
    const baseStepInterval =
      typeof hazardConfig.stepIntervalSeconds === 'number'
        ? hazardConfig.stepIntervalSeconds
        : config.HAZARD.DEFAULT_STEP_INTERVAL;
    const stepDuration =
      typeof hazardConfig.stepDurationSeconds === 'number'
        ? hazardConfig.stepDurationSeconds
        : config.HAZARD.DEFAULT_STEP_DURATION;
    const baseActivationDelay =
      typeof hazardConfig.activationDelaySeconds === 'number'
        ? hazardConfig.activationDelaySeconds
        : config.HAZARD.DEFAULT_ACTIVATION_DELAY;
    const telegraphDuration =
      typeof hazardConfig.telegraphDurationSeconds === 'number'
        ? hazardConfig.telegraphDurationSeconds
        : config.HAZARD.DEFAULT_TELEGRAPH_DURATION;
    const baseBombFusePenalty =
      typeof hazardConfig.bombFusePenaltySeconds === 'number'
        ? hazardConfig.bombFusePenaltySeconds
        : config.HAZARD.DEFAULT_BOMB_FUSE_PENALTY;

    const intervalMult = difficultyProfile
      ? difficultyProfile.hazardIntervalMultiplier || 1
      : 1;
    const penaltyMult = difficultyProfile
      ? difficultyProfile.hazardPenaltyMultiplier || 1
      : 1;
    const warmupBonus = difficultyProfile
      ? difficultyProfile.hazardWarmupBonusSeconds || 0
      : 0;

    const stepInterval = Math.max(
      0.45,
      Math.round(baseStepInterval * intervalMult * 100) / 100
    );
    const activationDelay = Math.max(0.5, baseActivationDelay + warmupBonus);
    const bombFusePenaltySeconds = Math.max(
      1,
      Math.round(baseBombFusePenalty * penaltyMult * 10) / 10
    );

    const dir = hazardConfig.direction || { dx: 0, dy: 1 };
    const armed = activationDelay <= 0;

    return {
      id: hazardConfig.id,
      type: hazardConfig.type || 'patrol_drone',
      pattern: hazardConfig.pattern || 'ping_pong',
      col: hazardConfig.col,
      row: hazardConfig.row,
      x: pos.x,
      y: pos.y,
      fromX: pos.x,
      fromY: pos.y,
      targetX: pos.x,
      targetY: pos.y,
      size: config.HAZARD.SIZE,
      dx: dir.dx || 0,
      dy: dir.dy || 0,
      waypoints: Array.isArray(hazardConfig.waypoints)
        ? hazardConfig.waypoints.map((wp) => ({ col: wp.col, row: wp.row }))
        : [],
      waypointIndex: 0,
      waypointStep: 1,
      baseStepIntervalSeconds: baseStepInterval,
      baseActivationDelaySeconds: baseActivationDelay,
      baseBombFusePenaltySeconds: baseBombFusePenalty,
      stepIntervalSeconds: stepInterval,
      stepDurationSeconds: stepDuration,
      activationDelaySeconds: activationDelay,
      activationRemaining: activationDelay,
      telegraphDurationSeconds: Math.min(telegraphDuration, stepInterval * 0.6),
      bombFusePenaltySeconds,
      minFuseAfterShockSeconds:
        typeof hazardConfig.minFuseAfterShockSeconds === 'number'
          ? hazardConfig.minFuseAfterShockSeconds
          : config.HAZARD.MIN_FUSE_AFTER_SHOCK,
      bombShockCooldownSeconds:
        typeof hazardConfig.bombShockCooldownSeconds === 'number'
          ? hazardConfig.bombShockCooldownSeconds
          : config.HAZARD.BOMB_SHOCK_COOLDOWN,
      armed,
      phase: armed ? 'idle' : 'warmup',
      phaseTimer: armed ? Math.max(0.05, stepInterval - telegraphDuration) : 0,
      moveProgress: 1,
      nextCol: null,
      nextRow: null,
      bombShockCooldowns: {},
    };
  }

  function resolveNextStep(state, config, hazard) {
    if (hazard.waypoints.length >= 2) {
      let nextIdx = hazard.waypointIndex + hazard.waypointStep;
      if (hazard.pattern === 'loop') {
        nextIdx = (hazard.waypointIndex + 1) % hazard.waypoints.length;
      } else if (nextIdx < 0 || nextIdx >= hazard.waypoints.length) {
        hazard.waypointStep *= -1;
        nextIdx = hazard.waypointIndex + hazard.waypointStep;
      }
      const target = hazard.waypoints[nextIdx];
      if (
        isCellWalkableForHazard(state, config, target.col, target.row) &&
        !isHazardAt(state, target.col, target.row, hazard.id)
      ) {
        return { col: target.col, row: target.row, nextWaypointIndex: nextIdx };
      }
      if (hazard.pattern !== 'loop') {
        hazard.waypointStep *= -1;
      }
      return null;
    }

    // Cardinal ping-pong patrol: try current direction, then reverse if blocked
    const primaryCol = hazard.col + hazard.dx;
    const primaryRow = hazard.row + hazard.dy;
    if (
      isCellWalkableForHazard(state, config, primaryCol, primaryRow) &&
      !isHazardAt(state, primaryCol, primaryRow, hazard.id)
    ) {
      return { col: primaryCol, row: primaryRow };
    }

    const revDx = -hazard.dx;
    const revDy = -hazard.dy;
    const revCol = hazard.col + revDx;
    const revRow = hazard.row + revDy;
    if (
      isCellWalkableForHazard(state, config, revCol, revRow) &&
      !isHazardAt(state, revCol, revRow, hazard.id)
    ) {
      hazard.dx = revDx;
      hazard.dy = revDy;
      return { col: revCol, row: revRow };
    }

    return null;
  }

  function reverseDirection(hazard) {
    if (hazard.waypoints.length >= 2 && hazard.pattern !== 'loop') {
      hazard.waypointStep *= -1;
    } else {
      hazard.dx = -hazard.dx;
      hazard.dy = -hazard.dy;
    }
  }

  function applyBombShock(state, hazard, bomb, callbacks) {
    if (!bomb || bomb.secured || bomb.detonated) {
      return false;
    }
    const cooldown = hazard.bombShockCooldowns[bomb.id] || 0;
    if (cooldown > 0) {
      return false;
    }

    hazard.bombShockCooldowns[bomb.id] = hazard.bombShockCooldownSeconds;

    // Fair pressure rule: accelerate fuse toward floor without causing unfair instant detonation
    if (bomb.fuseActive && bomb.fuseRemaining > hazard.minFuseAfterShockSeconds) {
      bomb.fuseRemaining = Math.max(
        hazard.minFuseAfterShockSeconds,
        bomb.fuseRemaining - hazard.bombFusePenaltySeconds
      );
    }

    if (Array.isArray(state.secureEffects)) {
      state.secureEffects.push({
        col: bomb.col,
        row: bomb.row,
        x: bomb.x,
        y: bomb.y,
        label: `FUSE -${hazard.bombFusePenaltySeconds}s!`,
        kind: 'reject',
        elapsed: 0,
        duration: 0.75,
      });
    }

    if (typeof callbacks.onBombShocked === 'function') {
      callbacks.onBombShocked(hazard, bomb);
    }
    return true;
  }

  function checkPlayerHazardCollision(state, config, hazard, callbacks) {
    const player = state.player;
    if (!hazard.armed || !player.alive || player.invulnerableRemaining > 0) {
      return false;
    }

    const dist = Math.hypot(hazard.x - player.x, hazard.y - player.y);
    const hitByDistance = dist < (hazard.size + player.size) * 0.42;
    const hitByCell =
      hazard.phase !== 'moving' &&
      !player.isMoving &&
      hazard.col === player.col &&
      hazard.row === player.row;

    if (!hitByDistance && !hitByCell) {
      return false;
    }

    const damage = config.HAZARD.PLAYER_DAMAGE;
    player.hp = Math.max(0, player.hp - damage);
    player.invulnerableRemaining = config.PLAYER.INVULNERABLE_SECONDS;

    if (player.hp <= 0) {
      player.alive = false;
      player.isMoving = false;
      if (typeof callbacks.onPlayerKilled === 'function') {
        callbacks.onPlayerKilled(hazard);
      }
    } else if (typeof callbacks.onPlayerDamaged === 'function') {
      callbacks.onPlayerDamaged(hazard, player.hp);
    }

    return true;
  }

  function updateHazards(state, config, dt, callbacks = {}) {
    if (!state.hazards || state.hazards.length === 0) {
      return;
    }

    const arena = state.arena;

    for (let i = 0; i < state.hazards.length; i += 1) {
      const hazard = state.hazards[i];

      // Tick per-bomb shock cooldowns
      const bombKeys = Object.keys(hazard.bombShockCooldowns);
      for (let k = 0; k < bombKeys.length; k += 1) {
        const bId = bombKeys[k];
        if (hazard.bombShockCooldowns[bId] > 0) {
          hazard.bombShockCooldowns[bId] = Math.max(
            0,
            hazard.bombShockCooldowns[bId] - dt
          );
        }
      }

      if (hazard.phase === 'warmup') {
        hazard.activationRemaining = Math.max(0, hazard.activationRemaining - dt);
        if (hazard.activationRemaining <= 0) {
          hazard.armed = true;
          hazard.phase = 'idle';
          hazard.phaseTimer = Math.max(
            0.05,
            hazard.stepIntervalSeconds - hazard.telegraphDurationSeconds
          );
        }
        continue;
      }

      if (hazard.phase === 'idle') {
        hazard.phaseTimer -= dt;
        if (hazard.phaseTimer <= 0) {
          const target = resolveNextStep(state, config, hazard);
          if (target) {
            hazard.nextCol = target.col;
            hazard.nextRow = target.row;
            hazard.pendingWaypointIndex =
              typeof target.nextWaypointIndex === 'number'
                ? target.nextWaypointIndex
                : null;
            hazard.phase = 'telegraph';
            hazard.phaseTimer = hazard.telegraphDurationSeconds;

            const playerAhead =
              state.player.col === target.col && state.player.row === target.row;
            const bombAhead = getBombAt(state, target.col, target.row);
            if ((playerAhead || bombAhead) && typeof callbacks.onHazardWarning === 'function') {
              callbacks.onHazardWarning(hazard, target);
            }
          } else {
            hazard.phaseTimer = hazard.stepIntervalSeconds * 0.5;
          }
        }
      } else if (hazard.phase === 'telegraph') {
        hazard.phaseTimer -= dt;
        if (hazard.phaseTimer <= 0) {
          const nextCol = hazard.nextCol;
          const nextRow = hazard.nextRow;

          const blockedByTile =
            nextCol === null ||
            nextRow === null ||
            !isCellWalkableForHazard(state, config, nextCol, nextRow) ||
            isHazardAt(state, nextCol, nextRow, hazard.id);

          const bombAhead =
            nextCol !== null && nextRow !== null ? getBombAt(state, nextCol, nextRow) : null;

          if (blockedByTile) {
            reverseDirection(hazard);
            hazard.nextCol = null;
            hazard.nextRow = null;
            hazard.phase = 'idle';
            hazard.phaseTimer = Math.max(
              0.05,
              hazard.stepIntervalSeconds - hazard.telegraphDurationSeconds
            );
          } else if (bombAhead) {
            applyBombShock(state, hazard, bombAhead, callbacks);
            reverseDirection(hazard);
            hazard.nextCol = null;
            hazard.nextRow = null;
            hazard.phase = 'idle';
            hazard.phaseTimer = Math.max(
              0.05,
              hazard.stepIntervalSeconds - hazard.telegraphDurationSeconds
            );
          } else {
            const targetPos = getTileCenter(arena, nextCol, nextRow);
            if (typeof hazard.pendingWaypointIndex === 'number') {
              hazard.waypointIndex = hazard.pendingWaypointIndex;
              hazard.pendingWaypointIndex = null;
            }
            hazard.col = nextCol;
            hazard.row = nextRow;
            hazard.fromX = hazard.x;
            hazard.fromY = hazard.y;
            hazard.targetX = targetPos.x;
            hazard.targetY = targetPos.y;
            hazard.moveProgress = 0;
            hazard.phase = 'moving';
          }
        }
      } else if (hazard.phase === 'moving') {
        const dur = Math.max(0.01, hazard.stepDurationSeconds);
        hazard.moveProgress += dt / dur;
        if (hazard.moveProgress >= 1) {
          hazard.x = hazard.targetX;
          hazard.y = hazard.targetY;
          hazard.fromX = hazard.targetX;
          hazard.fromY = hazard.targetY;
          hazard.moveProgress = 1;
          hazard.nextCol = null;
          hazard.nextRow = null;
          hazard.phase = 'idle';
          hazard.phaseTimer = Math.max(
            0.05,
            hazard.stepIntervalSeconds -
              hazard.telegraphDurationSeconds -
              hazard.stepDurationSeconds
          );
        } else {
          hazard.x =
            hazard.fromX + (hazard.targetX - hazard.fromX) * hazard.moveProgress;
          hazard.y =
            hazard.fromY + (hazard.targetY - hazard.fromY) * hazard.moveProgress;
        }
      }

      checkPlayerHazardCollision(state, config, hazard, callbacks);
    }
  }

  BombSweep.HazardSystem = Object.freeze({
    isHazardAt,
    isCellWalkableForHazard,
    createHazardState,
    resolveNextStep,
    applyBombShock,
    checkPlayerHazardCollision,
    updateHazards,
  });
})(window);
