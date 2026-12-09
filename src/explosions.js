(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const CARDINAL_DIRS = Object.freeze([
    Object.freeze({ name: 'up', dx: 0, dy: -1 }),
    Object.freeze({ name: 'down', dx: 0, dy: 1 }),
    Object.freeze({ name: 'left', dx: -1, dy: 0 }),
    Object.freeze({ name: 'right', dx: 1, dy: 0 }),
  ]);

  function isClosedGateAt(state, col, row) {
    for (let i = 0; i < state.gates.length; i += 1) {
      const gate = state.gates[i];
      if (!gate.isOpen && gate.col === col && gate.row === row) {
        return true;
      }
    }
    return false;
  }

  function computeBlastPropagation(state, config, originCol, originRow, radius) {
    const arena = state.arena;
    const { FLOOR, WALL, OBSTACLE } = config.ARENA.TILE_TYPES;
    const cells = [];
    const blockedHits = [];

    if (originCol >= 0 && originCol < arena.cols && originRow >= 0 && originRow < arena.rows) {
      cells.push({ col: originCol, row: originRow, role: 'center', dir: null });
    }

    const blastRange = Math.max(0, Math.floor(radius));

    for (let d = 0; d < CARDINAL_DIRS.length; d += 1) {
      const dir = CARDINAL_DIRS[d];
      for (let step = 1; step <= blastRange; step += 1) {
        const col = originCol + dir.dx * step;
        const row = originRow + dir.dy * step;

        if (col < 0 || col >= arena.cols || row < 0 || row >= arena.rows) {
          break;
        }

        if (isClosedGateAt(state, col, row)) {
          blockedHits.push({ col, row, type: 'gate', dir: dir.name });
          break;
        }

        const tile = arena.grid[row][col];
        if (tile === WALL) {
          blockedHits.push({ col, row, type: 'wall', dir: dir.name });
          break;
        }

        if (tile === OBSTACLE) {
          blockedHits.push({ col, row, type: 'obstacle', dir: dir.name });
          break;
        }

        if (tile !== FLOOR) {
          break;
        }

        cells.push({
          col,
          row,
          role: step === blastRange ? 'tip' : 'arm',
          dir: dir.name,
        });
      }
    }

    return { cells, blockedHits };
  }

  function computeBlastCells(state, config, originCol, originRow, radius) {
    return computeBlastPropagation(state, config, originCol, originRow, radius).cells;
  }

  function applyObstacleDamage(state, config, blockedHits, hooks = {}) {
    if (!config.EXPLOSION.DESTROY_CRATE_OBSTACLES || !state.obstacles) {
      return { destroyed: [], damaged: [] };
    }

    const { FLOOR } = config.ARENA.TILE_TYPES;
    const destroyed = [];
    const damaged = [];

    for (let i = 0; i < blockedHits.length; i += 1) {
      const hit = blockedHits[i];
      if (hit.type !== 'obstacle') {
        continue;
      }

      const key = `${hit.col},${hit.row}`;
      const obstacle = state.obstacles[key];
      if (!obstacle || !obstacle.destructible || obstacle.destroyed) {
        continue;
      }

      obstacle.hp -= 1;
      if (obstacle.hp <= 0) {
        obstacle.hp = 0;
        obstacle.destroyed = true;
        state.arena.grid[hit.row][hit.col] = FLOOR;
        destroyed.push(obstacle);

        if (Array.isArray(state.obstacleEffects)) {
          state.obstacleEffects.push({
            col: hit.col,
            row: hit.row,
            kind: obstacle.kind,
            effectType: 'destroyed',
            elapsed: 0,
            duration: 0.45,
          });
        }
        if (typeof hooks.onObstacleDestroyed === 'function') {
          hooks.onObstacleDestroyed(obstacle);
        }
      } else {
        damaged.push(obstacle);
        if (Array.isArray(state.obstacleEffects)) {
          state.obstacleEffects.push({
            col: hit.col,
            row: hit.row,
            kind: obstacle.kind,
            effectType: 'damaged',
            elapsed: 0,
            duration: 0.3,
          });
        }
        if (typeof hooks.onObstacleDamaged === 'function') {
          hooks.onObstacleDamaged(obstacle);
        }
      }
    }

    return { destroyed, damaged };
  }

  function isChainReactionEnabled(state, config) {
    if (
      state.currentLevelConfig &&
      state.currentLevelConfig.mechanics &&
      typeof state.currentLevelConfig.mechanics.chainDetonation === 'boolean'
    ) {
      return state.currentLevelConfig.mechanics.chainDetonation;
    }
    return Boolean(config.EXPLOSION.CHAIN_DETONATION_ENABLED);
  }

  function resolveBombBlastRadius(state, config, bomb) {
    if (typeof bomb.blastRadius === 'number') {
      return bomb.blastRadius;
    }
    if (state.currentLevelConfig && typeof state.currentLevelConfig.blastRadius === 'number') {
      return state.currentLevelConfig.blastRadius;
    }
    return config.BOMB.DEFAULT_BLAST_RADIUS;
  }

  function activateBombFuse(bomb) {
    if (!bomb || bomb.secured || bomb.detonated) {
      return false;
    }
    if (!bomb.fuseActive) {
      bomb.fuseActive = true;
      return true;
    }
    return false;
  }

  function detonateBomb(state, config, initialBomb, hooks = {}) {
    if (!initialBomb || initialBomb.secured || initialBomb.detonated) {
      return [];
    }

    if (!state.detonatedBombIds) {
      state.detonatedBombIds = new Set();
    }
    if (state.detonatedBombIds.has(initialBomb.id)) {
      return [];
    }

    const chainEnabled = isChainReactionEnabled(state, config);
    const createdExplosions = [];
    const queue = [{ bomb: initialBomb, depth: 0, sourceBomb: null }];

    // Iterative BFS with detonatedBombIds Set prevents duplicate blasts and infinite loops
    while (queue.length > 0) {
      const entry = queue.shift();
      const bomb = entry.bomb;
      if (!bomb || bomb.detonated || state.detonatedBombIds.has(bomb.id)) {
        continue;
      }

      state.detonatedBombIds.add(bomb.id);
      bomb.detonated = true;
      bomb.exploded = true;
      bomb.fuseActive = false;
      bomb.fuseRemaining = 0;
      bomb.isMoving = false;

      const radius = resolveBombBlastRadius(state, config, bomb);
      const propagation = computeBlastPropagation(state, config, bomb.col, bomb.row, radius);
      const obstacleResult = applyObstacleDamage(
        state,
        config,
        propagation.blockedHits,
        hooks
      );

      const cellKeys = new Set();
      const arenaCols = state.arena ? state.arena.cols : 20;
      for (let c = 0; c < propagation.cells.length; c += 1) {
        const cell = propagation.cells[c];
        cellKeys.add(cell.row * arenaCols + cell.col);
      }

      const explosion = {
        id: `EXP-${bomb.id}-${state.explosions.length + createdExplosions.length + 1}`,
        sourceBombId: bomb.id,
        chainDepth: entry.depth,
        originCol: bomb.col,
        originRow: bomb.row,
        cells: propagation.cells,
        cellKeys,
        arenaCols,
        destroyedObstacles: obstacleResult.destroyed,
        damagedObstacles: obstacleResult.damaged,
        damagedPlayer: false,
        elapsed: 0,
        duration: config.EXPLOSION.DURATION_SECONDS,
        activeCollisionDuration: config.EXPLOSION.ACTIVE_COLLISION_SECONDS,
      };

      state.explosions.push(explosion);
      createdExplosions.push(explosion);

      if (entry.sourceBomb && typeof hooks.onChainReaction === 'function') {
        hooks.onChainReaction(entry.sourceBomb, bomb, entry.depth);
      }

      if (typeof hooks.onExplosion === 'function') {
        hooks.onExplosion(explosion);
      }

      if (!chainEnabled) {
        continue;
      }

      for (let b = 0; b < state.bombs.length; b += 1) {
        const other = state.bombs[b];
        if (
          other.secured ||
          other.detonated ||
          state.detonatedBombIds.has(other.id)
        ) {
          continue;
        }

        const otherKey = other.row * arenaCols + other.col;
        if (cellKeys.has(otherKey)) {
          other.chainTriggeredBy = bomb.id;
          queue.push({ bomb: other, depth: entry.depth + 1, sourceBomb: bomb });
        }
      }
    }

    return createdExplosions;
  }

  function isPlayerInExplosion(state, explosion) {
    if (!explosion || explosion.elapsed > explosion.activeCollisionDuration) {
      return false;
    }

    const player = state.player;
    const arena = state.arena;
    const visualCol = Math.floor((player.x - arena.offsetX) / arena.tileSize);
    const visualRow = Math.floor((player.y - arena.offsetY) / arena.tileSize);

    if (explosion.cellKeys) {
      const cols = explosion.arenaCols || arena.cols;
      return (
        explosion.cellKeys.has(player.row * cols + player.col) ||
        explosion.cellKeys.has(visualRow * cols + visualCol)
      );
    }

    for (let i = 0; i < explosion.cells.length; i += 1) {
      const cell = explosion.cells[i];
      if (
        (cell.col === player.col && cell.row === player.row) ||
        (cell.col === visualCol && cell.row === visualRow)
      ) {
        return true;
      }
    }

    return false;
  }

  function applyPlayerDamage(state, config, explosion, callbacks) {
    const player = state.player;
    if (
      !player.alive ||
      player.invulnerableRemaining > 0 ||
      explosion.damagedPlayer
    ) {
      return false;
    }

    explosion.damagedPlayer = true;
    const damage = config.EXPLOSION.PLAYER_DAMAGE;
    player.hp = Math.max(0, player.hp - damage);
    player.invulnerableRemaining = config.PLAYER.INVULNERABLE_SECONDS;

    if (player.hp <= 0) {
      player.alive = false;
      player.isMoving = false;
      if (typeof callbacks.onPlayerKilled === 'function') {
        callbacks.onPlayerKilled(explosion);
      }
    } else if (typeof callbacks.onPlayerDamaged === 'function') {
      callbacks.onPlayerDamaged(explosion, player.hp);
    }

    return true;
  }

  function updateExplosions(state, config, dt, callbacks = {}) {
    const player = state.player;
    if (player.invulnerableRemaining > 0) {
      player.invulnerableRemaining = Math.max(0, player.invulnerableRemaining - dt);
    }

    const chainEnabled = isChainReactionEnabled(state, config);

    if (state.explosions.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < state.explosions.length; i += 1) {
        const explosion = state.explosions[i];
        explosion.elapsed += dt;

        if (player.alive && isPlayerInExplosion(state, explosion)) {
          applyPlayerDamage(state, config, explosion, callbacks);
        }

        if (chainEnabled && explosion.elapsed <= explosion.activeCollisionDuration) {
          const cols = explosion.arenaCols || (state.arena ? state.arena.cols : 20);
          for (let b = 0; b < state.bombs.length; b += 1) {
            const other = state.bombs[b];
            if (
              other.secured ||
              other.detonated ||
              (state.detonatedBombIds && state.detonatedBombIds.has(other.id))
            ) {
              continue;
            }
            const inBlast = explosion.cellKeys
              ? explosion.cellKeys.has(other.row * cols + other.col)
              : explosion.cells.some(
                  (cell) => cell.col === other.col && cell.row === other.row
                );
            if (inBlast) {
              other.chainTriggeredBy = explosion.sourceBombId;
              detonateBomb(state, config, other, callbacks);
            }
          }
        }

        if (explosion.elapsed < explosion.duration) {
          state.explosions[writeIdx] = explosion;
          writeIdx += 1;
        }
      }
      state.explosions.length = writeIdx;
    }

    if (Array.isArray(state.obstacleEffects) && state.obstacleEffects.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < state.obstacleEffects.length; i += 1) {
        const effect = state.obstacleEffects[i];
        effect.elapsed += dt;
        if (effect.elapsed < effect.duration) {
          state.obstacleEffects[writeIdx] = effect;
          writeIdx += 1;
        }
      }
      state.obstacleEffects.length = writeIdx;
    }
  }

  BombSweep.ExplosionSystem = Object.freeze({
    computeBlastPropagation,
    computeBlastCells,
    applyObstacleDamage,
    activateBombFuse,
    detonateBomb,
    isPlayerInExplosion,
    applyPlayerDamage,
    updateExplosions,
  });
})(window);
