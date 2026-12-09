(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  class Game {
    constructor({ config, state, input, renderer }) {
      this.config = config;
      this.state = state;
      this.input = input;
      this.renderer = renderer;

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

    startGame() {
      this.state.resetSession();
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      this.lastTimestamp = 0;
      this.startLoop();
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
      this.state.resetSession();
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

      this.updatePlayer(dt);
    }

    updatePlayer(dt) {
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

      const { HUD_HEIGHT } = this.config.CANVAS;
      const tileSize = this.state.arena.tileSize;
      const half = player.size / 2;

      const stepX = move.x * player.speed * dt;
      if (stepX !== 0) {
        const prevX = player.x;
        player.x += stepX;
        if (this.collidesWithWalls(player)) {
          if (stepX > 0) {
            const hitCol = Math.floor((player.x + half - 0.001) / tileSize);
            player.x = hitCol * tileSize - half;
          } else {
            const hitCol = Math.floor((player.x - half) / tileSize);
            player.x = (hitCol + 1) * tileSize + half;
          }
          if (this.collidesWithWalls(player)) {
            player.x = prevX;
          }
        }
      }

      const stepY = move.y * player.speed * dt;
      if (stepY !== 0) {
        const prevY = player.y;
        player.y += stepY;
        if (this.collidesWithWalls(player)) {
          if (stepY > 0) {
            const hitRow = Math.floor((player.y + half - HUD_HEIGHT - 0.001) / tileSize);
            player.y = HUD_HEIGHT + hitRow * tileSize - half;
          } else {
            const hitRow = Math.floor((player.y - half - HUD_HEIGHT) / tileSize);
            player.y = HUD_HEIGHT + (hitRow + 1) * tileSize + half;
          }
          if (this.collidesWithWalls(player)) {
            player.y = prevY;
          }
        }
      }
    }

    collidesWithWalls(entity) {
      const { HUD_HEIGHT } = this.config.CANVAS;
      const { WALL } = this.config.ARENA.TILE_TYPES;
      const arena = this.state.arena;
      const tileSize = arena.tileSize;
      const half = entity.size / 2;

      const left = entity.x - half;
      const right = entity.x + half - 0.001;
      const top = entity.y - half - HUD_HEIGHT;
      const bottom = entity.y + half - HUD_HEIGHT - 0.001;

      const minCol = Math.floor(left / tileSize);
      const maxCol = Math.floor(right / tileSize);
      const minRow = Math.floor(top / tileSize);
      const maxRow = Math.floor(bottom / tileSize);

      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          if (row < 0 || row >= arena.rows || col < 0 || col >= arena.cols) {
            return true;
          }
          if (arena.grid[row][col] === WALL) {
            return true;
          }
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
