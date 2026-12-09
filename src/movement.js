(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function getTileCenter(arena, col, row) {
    return {
      x: arena.offsetX + col * arena.tileSize + arena.tileSize / 2,
      y: arena.offsetY + row * arena.tileSize + arena.tileSize / 2,
    };
  }

  function isInsideArena(arena, col, row) {
    return col >= 0 && col < arena.cols && row >= 0 && row < arena.rows;
  }

  function isClosedGateAt(state, col, row) {
    for (let i = 0; i < state.gates.length; i += 1) {
      const gate = state.gates[i];
      if (!gate.isOpen && gate.col === col && gate.row === row) {
        return true;
      }
    }
    return false;
  }

  function isTileWalkable(state, config, col, row, options = {}) {
    const arena = state.arena;
    if (!isInsideArena(arena, col, row)) {
      return false;
    }

    const { FLOOR } = config.ARENA.TILE_TYPES;
    if (arena.grid[row][col] !== FLOOR) {
      return false;
    }

    if (isClosedGateAt(state, col, row)) {
      return false;
    }

    if (typeof options.canPassTile === 'function' && !options.canPassTile(col, row)) {
      return false;
    }

    return true;
  }

  function getBombAt(state, col, row) {
    for (let i = 0; i < state.bombs.length; i += 1) {
      const bomb = state.bombs[i];
      if (!bomb.detonated && bomb.col === col && bomb.row === row) {
        return bomb;
      }
    }
    return null;
  }

  function canPushBomb(state, config, bomb, dx, dy) {
    if (!bomb || bomb.secured || bomb.detonated || bomb.exploded || bomb.isMoving) {
      return { allowed: false, reason: 'bomb_locked' };
    }

    const nextCol = bomb.col + dx;
    const nextRow = bomb.row + dy;

    if (!isInsideArena(state.arena, nextCol, nextRow)) {
      return { allowed: false, reason: 'out_of_bounds' };
    }

    if (!isTileWalkable(state, config, nextCol, nextRow)) {
      return { allowed: false, reason: 'blocked_tile' };
    }

    if (getBombAt(state, nextCol, nextRow)) {
      return { allowed: false, reason: 'occupied_by_bomb' };
    }

    if (
      BombSweep.HazardSystem &&
      BombSweep.HazardSystem.isHazardAt(state, nextCol, nextRow)
    ) {
      return { allowed: false, reason: 'occupied_by_hazard' };
    }

    return {
      allowed: true,
      targetCol: nextCol,
      targetRow: nextRow,
    };
  }

  function beginStep(entity, arena, targetCol, targetRow, durationSeconds) {
    const halfTile = arena.tileSize / 2;
    entity.col = targetCol;
    entity.row = targetRow;
    entity.fromX = entity.x;
    entity.fromY = entity.y;
    entity.targetX = arena.offsetX + targetCol * arena.tileSize + halfTile;
    entity.targetY = arena.offsetY + targetRow * arena.tileSize + halfTile;
    entity.isMoving = true;
    entity.moveProgress = 0;
    entity.moveDuration = durationSeconds;
  }

  function tryStep(state, config, direction) {
    if (!direction || (direction.dx === 0 && direction.dy === 0)) {
      return { moved: false, reason: 'no_direction' };
    }

    const player = state.player;
    player.facing = direction.dir;

    if (player.isMoving) {
      return { moved: false, reason: 'already_moving' };
    }

    if (
      state.limits &&
      typeof state.limits.maxMoves === 'number' &&
      state.movesUsed >= state.limits.maxMoves
    ) {
      return { moved: false, reason: 'move_limit_reached' };
    }

    const targetCol = player.col + direction.dx;
    const targetRow = player.row + direction.dy;

    if (!isTileWalkable(state, config, targetCol, targetRow)) {
      return {
        moved: false,
        reason: isInsideArena(state.arena, targetCol, targetRow) ? 'wall_or_obstacle' : 'out_of_bounds',
      };
    }

    const bomb = getBombAt(state, targetCol, targetRow);
    if (bomb) {
      if (
        state.limits &&
        typeof state.limits.maxPushes === 'number' &&
        state.pushesUsed >= state.limits.maxPushes
      ) {
        return {
          moved: false,
          reason: 'push_limit_reached',
          blockedBomb: bomb,
        };
      }

      const pushCheck = canPushBomb(state, config, bomb, direction.dx, direction.dy);
      if (!pushCheck.allowed) {
        return {
          moved: false,
          reason: pushCheck.reason,
          blockedBomb: bomb,
        };
      }

      if (
        bomb.fuseRule === config.FUSE_RULES.ON_FIRST_PUSH &&
        !bomb.fuseActive
      ) {
        bomb.fuseActive = true;
      }

      beginStep(
        bomb,
        state.arena,
        pushCheck.targetCol,
        pushCheck.targetRow,
        config.BOMB.STEP_DURATION_SECONDS
      );
      beginStep(
        player,
        state.arena,
        targetCol,
        targetRow,
        config.PLAYER.STEP_DURATION_SECONDS
      );

      state.movesUsed += 1;
      state.pushesUsed += 1;
      state.lastPlayerTile = { col: player.col, row: player.row };

      return {
        moved: true,
        pushedBomb: bomb,
      };
    }

    beginStep(
      player,
      state.arena,
      targetCol,
      targetRow,
      config.PLAYER.STEP_DURATION_SECONDS
    );

    state.movesUsed += 1;
    state.lastPlayerTile = { col: player.col, row: player.row };

    return {
      moved: true,
      pushedBomb: null,
    };
  }

  const SHARED_MOTION_RESULT = { leftoverDt: 0 };
  const SHARED_TWEEN_RESULT = { completed: false, leftoverDt: 0 };

  function advanceEntityTween(entity, dt, out = null) {
    const res = out || { completed: false, leftoverDt: 0 };
    if (!entity.isMoving) {
      res.completed = false;
      res.leftoverDt = 0;
      return res;
    }

    const duration = Math.max(0.001, entity.moveDuration || 0.125);
    const nextProgress = entity.moveProgress + dt / duration;

    if (nextProgress >= 1) {
      res.leftoverDt = (nextProgress - 1) * duration;
      entity.x = entity.targetX;
      entity.y = entity.targetY;
      entity.fromX = entity.targetX;
      entity.fromY = entity.targetY;
      entity.moveProgress = 1;
      entity.isMoving = false;
      res.completed = true;
      return res;
    }

    entity.moveProgress = nextProgress;
    entity.x = entity.fromX + (entity.targetX - entity.fromX) * nextProgress;
    entity.y = entity.fromY + (entity.targetY - entity.fromY) * nextProgress;
    res.completed = false;
    res.leftoverDt = 0;
    return res;
  }

  function updateMotion(state, dt, callbacks = {}) {
    let maxLeftoverDt = 0;

    for (let i = 0; i < state.bombs.length; i += 1) {
      const bomb = state.bombs[i];
      if (!bomb.isMoving) {
        continue;
      }
      const res = advanceEntityTween(bomb, dt, SHARED_TWEEN_RESULT);
      if (res.completed && typeof callbacks.onBombStepComplete === 'function') {
        callbacks.onBombStepComplete(bomb);
      }
    }

    if (state.player.isMoving) {
      const playerRes = advanceEntityTween(state.player, dt, SHARED_TWEEN_RESULT);
      if (playerRes.completed) {
        maxLeftoverDt = playerRes.leftoverDt;
        if (typeof callbacks.onPlayerStepComplete === 'function') {
          callbacks.onPlayerStepComplete(state.player);
        }
      }
    }

    SHARED_MOTION_RESULT.leftoverDt = maxLeftoverDt;
    return SHARED_MOTION_RESULT;
  }

  BombSweep.GridMovement = Object.freeze({
    getTileCenter,
    isInsideArena,
    isClosedGateAt,
    isTileWalkable,
    getBombAt,
    canPushBomb,
    beginStep,
    tryStep,
    advanceEntityTween,
    updateMotion,
  });
})(window);
