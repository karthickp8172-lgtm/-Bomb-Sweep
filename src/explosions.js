(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const CARDINAL_DIRS = Object.freeze([
    Object.freeze({ name: 'up', dx: 0, dy: -1 }),
    Object.freeze({ name: 'down', dx: 0, dy: 1 }),
    Object.freeze({ name: 'left', dx: -1, dy: 0 }),
    Object.freeze({ name: 'right', dx: 1, dy: 0 }),
  ]);

  function isCellWalkableForBlast(state, config, col, row) {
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

  function computeBlastCells(state, config, originCol, originRow, radius) {
    const cells = [{ col: originCol, row: originRow, role: 'center', dir: null }];
    const blastRange = Math.max(0, Math.floor(radius));

    for (let d = 0; d < CARDINAL_DIRS.length; d += 1) {
      const dir = CARDINAL_DIRS[d];
      for (let step = 1; step <= blastRange; step += 1) {
        const col = originCol + dir.dx * step;
        const row = originRow + dir.dy * step;

        if (!isCellWalkableForBlast(state, config, col, row)) {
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

    return cells;
  }

  function activateBombFuse(bomb, config) {
    if (!bomb || bomb.secured || bomb.detonated) {
      return false;
    }
    if (!bomb.fuseActive) {
      bomb.fuseActive = true;
      return true;
    }
    return false;
  }

  function detonateBomb(state, config, bomb) {
    if (!bomb || bomb.detonated) {
      return null;
    }

    bomb.detonated = true;
    bomb.exploded = true;
    bomb.fuseActive = false;
    bomb.fuseRemaining = 0;
    bomb.isMoving = false;

    const radius =
      typeof bomb.blastRadius === 'number'
        ? bomb.blastRadius
        : config.BOMB.DEFAULT_BLAST_RADIUS;

    const cells = computeBlastCells(state, config, bomb.col, bomb.row, radius);
    const explosion = {
      id: `EXP-${bomb.id}-${state.explosions.length + 1}`,
      sourceBombId: bomb.id,
      originCol: bomb.col,
      originRow: bomb.row,
      cells,
      elapsed: 0,
      duration: config.EXPLOSION.DURATION_SECONDS,
      activeCollisionDuration: config.EXPLOSION.ACTIVE_COLLISION_SECONDS,
    };

    state.explosions.push(explosion);
    return explosion;
  }

  function isPlayerInExplosion(state, explosion) {
    if (!explosion || explosion.elapsed > explosion.activeCollisionDuration) {
      return false;
    }

    const player = state.player;
    const arena = state.arena;
    const visualCol = Math.floor((player.x - arena.offsetX) / arena.tileSize);
    const visualRow = Math.floor((player.y - arena.offsetY) / arena.tileSize);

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

  function updateExplosions(state, config, dt, callbacks = {}) {
    const remaining = [];
    const allowChain =
      state.currentLevelConfig &&
      state.currentLevelConfig.mechanics &&
      state.currentLevelConfig.mechanics.chainDetonation;

    for (let i = 0; i < state.explosions.length; i += 1) {
      const explosion = state.explosions[i];
      explosion.elapsed += dt;

      if (state.player.alive && isPlayerInExplosion(state, explosion)) {
        state.player.alive = false;
        state.player.isMoving = false;
        if (typeof callbacks.onPlayerKilled === 'function') {
          callbacks.onPlayerKilled(explosion);
        }
      }

      if (allowChain && explosion.elapsed <= explosion.activeCollisionDuration) {
        for (let b = 0; b < state.bombs.length; b += 1) {
          const other = state.bombs[b];
          if (other.secured || other.detonated) {
            continue;
          }
          const inBlast = explosion.cells.some(
            (cell) => cell.col === other.col && cell.row === other.row
          );
          if (inBlast) {
            detonateBomb(state, config, other);
          }
        }
      }

      if (explosion.elapsed < explosion.duration) {
        remaining.push(explosion);
      }
    }

    state.explosions = remaining;
  }

  BombSweep.ExplosionSystem = Object.freeze({
    computeBlastCells,
    activateBombFuse,
    detonateBomb,
    isPlayerInExplosion,
    updateExplosions,
  });
})(window);
