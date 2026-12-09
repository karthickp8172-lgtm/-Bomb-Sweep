(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const GAME_MODES = Object.freeze({
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
  });

  function createPlaceholderArena(config) {
    const { COLS, ROWS, TILE_TYPES } = config.ARENA;
    const grid = [];

    for (let row = 0; row < ROWS; row += 1) {
      const rowData = [];
      for (let col = 0; col < COLS; col += 1) {
        const isPerimeter =
          row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1;
        rowData.push(isPerimeter ? TILE_TYPES.WALL : TILE_TYPES.FLOOR);
      }
      grid.push(rowData);
    }

    // Add symmetrical interior structural pillars for placeholder arena depth
    const pillars = [
      [3, 4],
      [3, 15],
      [8, 4],
      [8, 15],
    ];
    for (const [r, c] of pillars) {
      if (grid[r] && grid[r][c] !== undefined) {
        grid[r][c] = TILE_TYPES.WALL;
      }
    }

    return {
      cols: COLS,
      rows: ROWS,
      tileSize: config.ARENA.TILE_SIZE,
      grid: grid,
    };
  }

  class StateManager {
    constructor(config) {
      this.config = config;
      this.mode = GAME_MODES.TITLE;
      this.listeners = new Set();

      this.score = 0;
      this.timeRemaining = config.GAME.ROUND_DURATION_SECONDS;
      this.elapsedTime = 0;
      this.arena = createPlaceholderArena(config);
      this.player = this.createInitialPlayer();
    }

    createInitialPlayer() {
      const { ARENA, CANVAS, PLAYER } = this.config;
      const arenaWidth = ARENA.COLS * ARENA.TILE_SIZE;
      const arenaHeight = ARENA.ROWS * ARENA.TILE_SIZE;

      return {
        x: arenaWidth / 2,
        y: CANVAS.HUD_HEIGHT + arenaHeight / 2,
        size: PLAYER.SIZE,
        speed: PLAYER.SPEED,
        facing: 'down',
        isMoving: false,
      };
    }

    resetSession() {
      this.score = 0;
      this.timeRemaining = this.config.GAME.ROUND_DURATION_SECONDS;
      this.elapsedTime = 0;
      this.arena = createPlaceholderArena(this.config);
      this.player = this.createInitialPlayer();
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

    isTitle() {
      return this.mode === GAME_MODES.TITLE;
    }

    isPlaying() {
      return this.mode === GAME_MODES.PLAYING;
    }

    isPaused() {
      return this.mode === GAME_MODES.PAUSED;
    }
  }

  BombSweep.GAME_MODES = GAME_MODES;
  BombSweep.StateManager = StateManager;
})(window);
