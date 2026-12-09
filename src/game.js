(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function boxesOverlap(ax, ay, aSize, bx, by, bSize) {
    const aHalf = aSize / 2;
    const bHalf = bSize / 2;
    return (
      Math.abs(ax - bx) < aHalf + bHalf &&
      Math.abs(ay - by) < aHalf + bHalf
    );
  }

  class Game {
    constructor({ config, state, input, renderer, progress }) {
      this.config = config;
      this.state = state;
      this.input = input;
      this.renderer = renderer;
      this.progress = progress || null;

      this.rafId = null;
      this.isRunning = false;
      this.lastTimestamp = 0;

      this.tick = this.tick.bind(this);
    }

    init() {
      this.renderer.resize();
      this.input.attach();
      this.render();
      this.startLoop();
    }

    startLoop() {
      if (this.isRunning) {
        return;
      }
      this.isRunning = true;
      this.lastTimestamp = 0;
      this.rafId = global.requestAnimationFrame(this.tick);
    }

    stopLoop() {
      this.isRunning = false;
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTimestamp = 0;
    }

    startGame(levelId) {
      const targetId =
        typeof levelId === 'number'
          ? levelId
          : this.progress
            ? this.progress.getSelectedLevelId()
            : this.state.currentLevelId;

      if (this.progress && !this.progress.isUnlocked(targetId)) {
        return false;
      }

      this.state.loadLevel(targetId);
      if (this.progress) {
        this.progress.setSelectedLevelId(targetId);
      }

      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      this.lastTimestamp = 0;
      this.startLoop();
      return true;
    }

    restartLevel() {
      if (this.state.isTitle() || this.state.isLevelSelect()) {
        return;
      }
      this.state.resetSession();
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      this.lastTimestamp = 0;
    }

    openLevelSelect() {
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.LEVEL_SELECT);
    }

    nextLevel() {
      const next = this.state.levelRegistry.getNextLevel(this.state.currentLevelId);
      if (!next) {
        this.openLevelSelect();
        return false;
      }
      return this.startGame(next.id);
    }

    togglePause() {
      if (this.state.isPlaying()) {
        this.input.clear();
        this.state.setMode(BombSweep.GAME_MODES.PAUSED);
      } else if (this.state.isPaused()) {
        this.input.clear();
        this.lastTimestamp = 0;
        this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      }
    }

    returnToTitle() {
      if (this.state.isTitle()) {
        return;
      }
      this.input.clear();
      if (this.progress) {
        this.state.loadLevel(this.progress.getSelectedLevelId());
      } else {
        this.state.resetSession();
      }
      this.state.setMode(BombSweep.GAME_MODES.TITLE);
    }

    tick(timestamp) {
      if (!this.isRunning) {
        return;
      }

      let dt = 0;
      if (this.lastTimestamp > 0) {
        dt = Math.min(
          (timestamp - this.lastTimestamp) / 1000,
          this.config.GAME.MAX_DELTA_SECONDS
        );
      }
      this.lastTimestamp = timestamp;

      this.update(dt);
      this.render();

      if (this.isRunning) {
        this.rafId = global.requestAnimationFrame(this.tick);
      }
    }

    update(dt) {
      if (!this.state.isPlaying() || dt <= 0) {
        return;
      }

      this.state.elapsedTime += dt;
      this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

      if (this.state.timeRemaining <= 0) {
        this.failLevel('Time expired before all bombs were secured.');
        return;
      }

      this.updatePlayerAndBombs(dt);
      if (!this.state.isPlaying()) {
        return;
      }

      this.updateSwitches();
      this.updateSafeZones();
      this.updateBombFuses(dt);
    }

    updatePlayerAndBombs(dt) {
      const player = this.state.player;
      const move = this.input.getMovementVector();

      player.isMoving = move.x !== 0 || move.y !== 0;

      if (player.isMoving) {
        if (Math.abs(move.x) >= Math.abs(move.y) && move.x !== 0) {
          player.facing = move.x < 0 ? 'left' : 'right';
        } else if (move.y !== 0) {
          player.facing = move.y < 0 ? 'up' : 'down';
        }
      }

      if (move.x !== 0) {
        this.movePlayerAxis('x', move.x * player.speed * dt);
      }
      if (move.y !== 0) {
        this.movePlayerAxis('y', move.y * player.speed * dt);
      }

      this.trackPlayerMoves();
    }

    movePlayerAxis(axis, delta) {
      const player = this.state.player;
      const prevCoord = player[axis];
      player[axis] += delta;

      if (this.collidesWithSolid(player.x, player.y, player.size)) {
        player[axis] = this.snapToWallEdge(axis, player, delta);
        if (this.collidesWithSolid(player.x, player.y, player.size)) {
          player[axis] = prevCoord;
        }
        return;
      }

      // Check collision against bombs (unsecured bombs can be pushed; secured bombs block)
      for (let i = 0; i < this.state.bombs.length; i += 1) {
        const bomb = this.state.bombs[i];
        if (!boxesOverlap(player.x, player.y, player.size, bomb.x, bomb.y, bomb.size)) {
          continue;
        }

        if (bomb.secured) {
          player[axis] = prevCoord;
          return;
        }

        const pushed = this.tryPushBomb(bomb, axis, delta * this.config.BOMB.PUSH_SPEED_RATIO);
        if (pushed) {
          // Keep player flush behind the pushed bomb
          const minDistance = (player.size + bomb.size) / 2;
          if (delta > 0) {
            player[axis] = Math.min(player[axis], bomb[axis] - minDistance);
          } else {
            player[axis] = Math.max(player[axis], bomb[axis] + minDistance);
          }
          if (this.collidesWithSolid(player.x, player.y, player.size)) {
            player[axis] = prevCoord;
          }
        } else {
          player[axis] = prevCoord;
        }
        return;
      }
    }

    tryPushBomb(bomb, axis, delta) {
      const prevX = bomb.x;
      const prevY = bomb.y;
      const otherAxis = axis === 'x' ? 'y' : 'x';

      bomb[axis] += delta;

      // Subtle lane-assist centering when entering 1-tile corridors
      if (this.collidesWithSolidOrBomb(bomb)) {
        const arena = this.state.arena;
        const tileSize = arena.tileSize;
        const offset = otherAxis === 'x' ? arena.offsetX : arena.offsetY;
        const rel = bomb[otherAxis] - offset;
        const tileIndex = Math.floor(rel / tileSize);
        const tileCenter = offset + tileIndex * tileSize + tileSize / 2;
        const diff = tileCenter - bomb[otherAxis];

        if (Math.abs(diff) > 0.5 && Math.abs(diff) <= 12) {
          bomb[otherAxis] += Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(delta) + 1.5);
        }
      }

      if (this.collidesWithSolidOrBomb(bomb)) {
        bomb.x = prevX;
        bomb.y = prevY;
        return false;
      }

      // Track bomb tile pushes against level push resource limit
      const arena = this.state.arena;
      const col = Math.floor((bomb.x - arena.offsetX) / arena.tileSize);
      const row = Math.floor((bomb.y - arena.offsetY) / arena.tileSize);
      if (col !== bomb.lastCol || row !== bomb.lastRow) {
        bomb.lastCol = col;
        bomb.lastRow = row;
        this.state.pushesUsed += 1;
        if (this.state.pushesUsed > this.state.limits.maxPushes) {
          this.failLevel('Push resource limit exceeded.');
        }
      }

      return true;
    }

    trackPlayerMoves() {
      const arena = this.state.arena;
      const col = Math.floor((this.state.player.x - arena.offsetX) / arena.tileSize);
      const row = Math.floor((this.state.player.y - arena.offsetY) / arena.tileSize);
      const last = this.state.lastPlayerTile;

      if (col !== last.col || row !== last.row) {
        last.col = col;
        last.row = row;
        this.state.movesUsed += 1;
        if (this.state.movesUsed > this.state.limits.maxMoves) {
          this.failLevel('Move limit exceeded.');
        }
      }
    }

    updateSwitches() {
      const switches = this.state.switches;
      if (switches.length === 0) {
        return;
      }

      const arena = this.state.arena;
      const tileSize = arena.tileSize;
      const player = this.state.player;

      for (let i = 0; i < switches.length; i += 1) {
        const sw = switches[i];
        const swCenterX = sw.x + tileSize / 2;
        const swCenterY = sw.y + tileSize / 2;

        let triggered = boxesOverlap(
          player.x,
          player.y,
          player.size * 0.75,
          swCenterX,
          swCenterY,
          tileSize * 0.55
        );

        if (!triggered) {
          for (let b = 0; b < this.state.bombs.length; b += 1) {
            const bomb = this.state.bombs[b];
            if (
              boxesOverlap(
                bomb.x,
                bomb.y,
                bomb.size * 0.75,
                swCenterX,
                swCenterY,
                tileSize * 0.55
              )
            ) {
              triggered = true;
              break;
            }
          }
        }

        if (triggered && !sw.activated) {
          sw.activated = true;
          this.setGateState(sw.targetGateId, true);
        } else if (!triggered && sw.mode === 'hold' && sw.activated) {
          sw.activated = false;
          this.setGateState(sw.targetGateId, false);
        }
      }
    }

    setGateState(gateId, isOpen) {
      for (let i = 0; i < this.state.gates.length; i += 1) {
        if (this.state.gates[i].id === gateId) {
          this.state.gates[i].isOpen = isOpen;
        }
      }
    }

    updateSafeZones() {
      const captureRadius = this.config.BOMB.CAPTURE_RADIUS;
      const { SCORE_PER_BOMB, SCORE_PER_FUSE_SECOND } = this.config.BOMB;

      for (let b = 0; b < this.state.bombs.length; b += 1) {
        const bomb = this.state.bombs[b];
        if (bomb.secured || bomb.exploded) {
          continue;
        }

        for (let z = 0; z < this.state.safeZones.length; z += 1) {
          const zone = this.state.safeZones[z];
          if (zone.occupiedByBombId !== null) {
            continue;
          }

          const dx = bomb.x - zone.centerX;
          const dy = bomb.y - zone.centerY;
          if (Math.hypot(dx, dy) <= captureRadius) {
            bomb.x = zone.centerX;
            bomb.y = zone.centerY;
            bomb.secured = true;
            bomb.safeZoneId = zone.id;
            zone.occupiedByBombId = bomb.id;

            this.state.score +=
              SCORE_PER_BOMB + Math.round(bomb.fuseRemaining * SCORE_PER_FUSE_SECOND);
            break;
          }
        }
      }

      if (this.state.getSecuredCount() === this.state.getTotalBombs()) {
        this.completeLevel();
      }
    }

    updateBombFuses(dt) {
      for (let i = 0; i < this.state.bombs.length; i += 1) {
        const bomb = this.state.bombs[i];
        if (bomb.secured) {
          continue;
        }

        bomb.fuseRemaining = Math.max(0, bomb.fuseRemaining - dt);
        if (bomb.fuseRemaining <= 0) {
          bomb.exploded = true;
          this.failLevel(`Bomb ${bomb.id} detonated!`);
          return;
        }
      }
    }

    completeLevel() {
      const timeBonus = Math.round(
        this.state.timeRemaining * this.config.BOMB.SCORE_PER_TIME_SECOND
      );
      this.state.score += timeBonus;

      let progressResult = {
        completedLevelId: this.state.currentLevelId,
        newlyUnlockedLevelId: null,
      };
      if (this.progress) {
        progressResult = this.progress.completeLevel(this.state.currentLevelId, {
          score: this.state.score,
          timeRemaining: this.state.timeRemaining,
        });
      }

      this.state.completionSummary = {
        levelId: this.state.currentLevelId,
        levelName: this.state.currentLevelConfig.name,
        score: this.state.score,
        timeRemaining: this.state.timeRemaining,
        movesUsed: this.state.movesUsed,
        pushesUsed: this.state.pushesUsed,
        newlyUnlockedLevelId: progressResult.newlyUnlockedLevelId,
        hasNextLevel: Boolean(
          this.state.levelRegistry.getNextLevel(this.state.currentLevelId)
        ),
      };

      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.LEVEL_COMPLETE);
    }

    failLevel(reason) {
      this.state.failureReason = reason;
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.LEVEL_FAILED);
    }

    snapToWallEdge(axis, entity, delta) {
      const arena = this.state.arena;
      const tileSize = arena.tileSize;
      const half = entity.size / 2;
      const offset = axis === 'x' ? arena.offsetX : arena.offsetY;

      if (delta > 0) {
        const hitIndex = Math.floor((entity[axis] + half - offset - 0.001) / tileSize);
        return offset + hitIndex * tileSize - half;
      }

      const hitIndex = Math.floor((entity[axis] - half - offset) / tileSize);
      return offset + (hitIndex + 1) * tileSize + half;
    }

    collidesWithSolidOrBomb(bomb) {
      if (this.collidesWithSolid(bomb.x, bomb.y, bomb.size)) {
        return true;
      }
      for (let i = 0; i < this.state.bombs.length; i += 1) {
        const other = this.state.bombs[i];
        if (other.id === bomb.id) {
          continue;
        }
        if (boxesOverlap(bomb.x, bomb.y, bomb.size, other.x, other.y, other.size)) {
          return true;
        }
      }
      return false;
    }

    collidesWithSolid(centerX, centerY, size) {
      const { FLOOR } = this.config.ARENA.TILE_TYPES;
      const arena = this.state.arena;
      const tileSize = arena.tileSize;
      const half = size / 2;

      const left = centerX - half - arena.offsetX;
      const right = centerX + half - arena.offsetX - 0.001;
      const top = centerY - half - arena.offsetY;
      const bottom = centerY + half - arena.offsetY - 0.001;

      const minCol = Math.floor(left / tileSize);
      const maxCol = Math.floor(right / tileSize);
      const minRow = Math.floor(top / tileSize);
      const maxRow = Math.floor(bottom / tileSize);

      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          if (row < 0 || row >= arena.rows || col < 0 || col >= arena.cols) {
            return true;
          }
          if (arena.grid[row][col] !== FLOOR) {
            return true;
          }
          if (this.isClosedGateAt(col, row)) {
            return true;
          }
        }
      }

      return false;
    }

    isClosedGateAt(col, row) {
      for (let i = 0; i < this.state.gates.length; i += 1) {
        const gate = this.state.gates[i];
        if (!gate.isOpen && gate.col === col && gate.row === row) {
          return true;
        }
      }
      return false;
    }

    render() {
      this.renderer.render(this.state);
    }

    destroy() {
      this.stopLoop();
      this.input.destroy();
    }
  }

  BombSweep.Game = Game;
})(window);
