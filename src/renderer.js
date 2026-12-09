(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function formatScore(score) {
    return String(Math.max(0, Math.floor(score))).padStart(6, '0');
  }

  function formatTime(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  class Renderer {
    constructor(canvas, stageElement, frameElement, config) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) {
        throw new Error('Could not initialize 2D rendering context.');
      }

      this.stageElement = stageElement;
      this.frameElement = frameElement;
      this.config = config;
      this.scaleX = 1;
      this.scaleY = 1;
    }

    resize() {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = this.config.CANVAS;
      const availWidth = this.stageElement
        ? this.stageElement.clientWidth
        : window.innerWidth;
      const availHeight = this.stageElement
        ? this.stageElement.clientHeight
        : window.innerHeight;

      const scale = Math.max(
        0.25,
        Math.min(availWidth / LOGICAL_WIDTH, availHeight / LOGICAL_HEIGHT)
      );

      const displayWidth = Math.floor(LOGICAL_WIDTH * scale);
      const displayHeight = Math.floor(LOGICAL_HEIGHT * scale);

      if (this.frameElement) {
        this.frameElement.style.width = `${displayWidth}px`;
        this.frameElement.style.height = `${displayHeight}px`;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const backingWidth = Math.max(1, Math.round(displayWidth * dpr));
      const backingHeight = Math.max(1, Math.round(displayHeight * dpr));

      if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight) {
        this.canvas.width = backingWidth;
        this.canvas.height = backingHeight;
      }

      this.scaleX = backingWidth / LOGICAL_WIDTH;
      this.scaleY = backingHeight / LOGICAL_HEIGHT;
    }

    render(state) {
      const ctx = this.ctx;
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = this.config.CANVAS;

      ctx.save();
      ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);

      ctx.fillStyle = this.config.PALETTE.BG_VOID;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      this.drawArena(ctx, state.arena);
      this.drawPlayer(ctx, state.player);
      this.drawHUD(ctx, state);

      if (state.isPaused()) {
        this.drawPauseOverlay(ctx);
      }

      ctx.restore();
    }

    drawArena(ctx, arena) {
      const { HUD_HEIGHT } = this.config.CANVAS;
      const { WALL } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;

      for (let row = 0; row < arena.rows; row += 1) {
        for (let col = 0; col < arena.cols; col += 1) {
          const tile = arena.grid[row][col];
          const x = col * tileSize;
          const y = HUD_HEIGHT + row * tileSize;

          if (tile === WALL) {
            this.drawWallTile(ctx, x, y, tileSize, row, col, arena);
          } else {
            this.drawFloorTile(ctx, x, y, tileSize, row, col);
          }
        }
      }
    }

    drawFloorTile(ctx, x, y, size, row, col) {
      const palette = this.config.PALETTE;
      const isAlt = (row + col) % 2 === 0;

      ctx.fillStyle = isAlt ? palette.FLOOR_A : palette.FLOOR_B;
      ctx.fillRect(x, y, size, size);

      // Subtle steel plate seam
      ctx.strokeStyle = palette.FLOOR_SEAM;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

      // Corner rivets on floor tiles
      ctx.fillStyle = palette.FLOOR_RIVET;
      const inset = 5;
      const rivet = 2;
      ctx.fillRect(x + inset, y + inset, rivet, rivet);
      ctx.fillRect(x + size - inset - rivet, y + inset, rivet, rivet);
      ctx.fillRect(x + inset, y + size - inset - rivet, rivet, rivet);
      ctx.fillRect(x + size - inset - rivet, y + size - inset - rivet, rivet, rivet);
    }

    drawWallTile(ctx, x, y, size, row, col, arena) {
      const palette = this.config.PALETTE;

      // Shadow outer block
      ctx.fillStyle = palette.WALL_SHADOW;
      ctx.fillRect(x, y, size, size);

      // Raised bevel face
      ctx.fillStyle = palette.WALL_BASE;
      ctx.fillRect(x + 2, y + 2, size - 4, size - 6);

      // Top highlight edge
      ctx.fillStyle = palette.WALL_TOP;
      ctx.fillRect(x + 2, y + 2, size - 4, 5);

      // Hazard corner accent on interior pillars and corner perimeter blocks
      const isCorner =
        (row === 0 || row === arena.rows - 1) &&
        (col === 0 || col === arena.cols - 1);
      const isInteriorPillar =
        row > 0 && row < arena.rows - 1 && col > 0 && col < arena.cols - 1;

      if (isCorner || isInteriorPillar) {
        ctx.fillStyle = palette.WALL_TRIM;
        ctx.fillRect(x + 6, y + size - 11, size - 12, 4);
      }

      // Steel rivets
      ctx.fillStyle = palette.WALL_SHADOW;
      ctx.fillRect(x + 6, y + 9, 3, 3);
      ctx.fillRect(x + size - 9, y + 9, 3, 3);
    }

    drawPlayer(ctx, player) {
      const palette = this.config.PALETTE;
      const half = player.size / 2;
      const left = player.x - half;
      const top = player.y - half;

      // Ground shadow
      ctx.fillStyle = palette.PLAYER_SHADOW;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + half - 1, half * 0.8, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outer dark silhouette
      ctx.fillStyle = palette.PLAYER_OUTLINE;
      ctx.fillRect(left - 2, top - 2, player.size + 4, player.size + 4);

      // Armored shoulders
      ctx.fillStyle = palette.PLAYER_ARMOR;
      ctx.fillRect(left, top + 2, player.size, player.size - 4);

      // Core chassis
      ctx.fillStyle = palette.PLAYER_BODY;
      ctx.fillRect(left + 4, top, player.size - 8, player.size);

      // Directional visor
      ctx.fillStyle = palette.PLAYER_VISOR;
      const visorW = 14;
      const visorH = 6;
      if (player.facing === 'up') {
        ctx.fillRect(player.x - visorW / 2, top + 4, visorW, visorH);
      } else if (player.facing === 'down') {
        ctx.fillRect(player.x - visorW / 2, top + player.size - 10, visorW, visorH);
      } else if (player.facing === 'left') {
        ctx.fillRect(left + 4, player.y - visorW / 2, visorH, visorW);
      } else {
        ctx.fillRect(left + player.size - 10, player.y - visorW / 2, visorH, visorW);
      }

      // Center indicator dot
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(player.x - 2, player.y - 2, 4, 4);
    }

    drawHUD(ctx, state) {
      const { LOGICAL_WIDTH, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;

      // HUD Background
      ctx.fillStyle = palette.HUD_BG;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);

      // Bottom divider line
      ctx.fillStyle = palette.HUD_BORDER;
      ctx.fillRect(0, HUD_HEIGHT - 2, LOGICAL_WIDTH, 2);

      // Left: SCORE
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('SCORE', 24, 12);

      ctx.font = 'bold 26px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_SCORE;
      ctx.fillText(formatScore(state.score), 24, 26);

      // Center: Title + Status + Quick Controls
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      const statusText = state.isPaused() ? 'PAUSED' : 'ARENA 01';
      ctx.fillText(`BOMB SWEEP // ${statusText}`, LOGICAL_WIDTH / 2, 13);

      ctx.font = '12px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText(
        '[WASD / ARROWS] MOVE  •  [P / SPACE] PAUSE  •  [ESC] TITLE',
        LOGICAL_WIDTH / 2,
        38
      );

      // Right: TIMER
      ctx.textAlign = 'right';
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('TIME', LOGICAL_WIDTH - 24, 12);

      let timeColor = palette.HUD_TIME_NORMAL;
      if (state.timeRemaining <= 10) {
        timeColor = palette.HUD_TIME_CRITICAL;
      } else if (state.timeRemaining <= 30) {
        timeColor = palette.HUD_TIME_WARN;
      }

      ctx.font = 'bold 26px "Courier New", monospace';
      ctx.fillStyle = timeColor;
      ctx.fillText(formatTime(state.timeRemaining), LOGICAL_WIDTH - 24, 26);
    }

    drawPauseOverlay(ctx) {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const arenaHeight = LOGICAL_HEIGHT - HUD_HEIGHT;

      ctx.fillStyle = palette.OVERLAY_PAUSE_BG;
      ctx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, arenaHeight);

      const boxW = 360;
      const boxH = 136;
      const boxX = (LOGICAL_WIDTH - boxW) / 2;
      const boxY = HUD_HEIGHT + (arenaHeight - boxH) / 2;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(boxX, boxY, boxW, boxH);

      ctx.strokeStyle = palette.ACCENT_AMBER;
      ctx.lineWidth = 2;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = 'bold 28px "Courier New", monospace';
      ctx.fillStyle = palette.ACCENT_AMBER;
      ctx.fillText('PAUSED', LOGICAL_WIDTH / 2, boxY + 42);

      ctx.font = '14px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      ctx.fillText('Press P or Space to Resume', LOGICAL_WIDTH / 2, boxY + 82);

      ctx.font = '13px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('Press Esc to Return to Title', LOGICAL_WIDTH / 2, boxY + 108);
    }
  }

  BombSweep.Renderer = Renderer;
})(window);
