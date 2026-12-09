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
      this.drawSafeZones(ctx, state.safeZones);
      this.drawSwitches(ctx, state.switches);
      this.drawGates(ctx, state.gates);
      this.drawBombs(ctx, state.bombs);
      this.drawPlayer(ctx, state.player);
      this.drawHUD(ctx, state);

      if (state.isPaused()) {
        this.drawPauseOverlay(ctx);
      }

      ctx.restore();
    }

    drawArena(ctx, arena) {
      const { WALL, OBSTACLE } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;

      for (let row = 0; row < arena.rows; row += 1) {
        for (let col = 0; col < arena.cols; col += 1) {
          const tile = arena.grid[row][col];
          const x = arena.offsetX + col * tileSize;
          const y = arena.offsetY + row * tileSize;

          if (tile === WALL) {
            this.drawWallTile(ctx, x, y, tileSize, row, col, arena);
          } else if (tile === OBSTACLE) {
            this.drawObstacleTile(ctx, x, y, tileSize);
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

      ctx.strokeStyle = palette.FLOOR_SEAM;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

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

      ctx.fillStyle = palette.WALL_SHADOW;
      ctx.fillRect(x, y, size, size);

      ctx.fillStyle = palette.WALL_BASE;
      ctx.fillRect(x + 2, y + 2, size - 4, size - 6);

      ctx.fillStyle = palette.WALL_TOP;
      ctx.fillRect(x + 2, y + 2, size - 4, 5);

      const isCorner =
        (row === 0 || row === arena.rows - 1) &&
        (col === 0 || col === arena.cols - 1);
      const isInteriorWall =
        row > 0 && row < arena.rows - 1 && col > 0 && col < arena.cols - 1;

      if (isCorner || isInteriorWall) {
        ctx.fillStyle = palette.WALL_TRIM;
        ctx.fillRect(x + 6, y + size - 11, size - 12, 4);
      }

      ctx.fillStyle = palette.WALL_SHADOW;
      ctx.fillRect(x + 6, y + 9, 3, 3);
      ctx.fillRect(x + size - 9, y + 9, 3, 3);
    }

    drawObstacleTile(ctx, x, y, size) {
      const palette = this.config.PALETTE;

      ctx.fillStyle = palette.OBSTACLE_SHADOW;
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

      ctx.fillStyle = palette.OBSTACLE_BASE;
      ctx.fillRect(x + 4, y + 4, size - 8, size - 10);

      ctx.fillStyle = palette.OBSTACLE_TOP;
      ctx.fillRect(x + 4, y + 4, size - 8, 5);

      // Diagonal crate brace
      ctx.strokeStyle = palette.OBSTACLE_STRIPE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 12);
      ctx.lineTo(x + size - 9, y + size - 10);
      ctx.moveTo(x + size - 9, y + 12);
      ctx.lineTo(x + 9, y + size - 10);
      ctx.stroke();
    }

    drawSafeZones(ctx, safeZones) {
      const palette = this.config.PALETTE;

      for (let i = 0; i < safeZones.length; i += 1) {
        const zone = safeZones[i];
        const isOccupied = zone.occupiedByBombId !== null;
        const pad = 4;

        ctx.fillStyle = isOccupied
          ? 'rgba(34, 197, 94, 0.30)'
          : palette.SAFE_ZONE_BG;
        ctx.fillRect(
          zone.x + pad,
          zone.y + pad,
          zone.width - pad * 2,
          zone.height - pad * 2
        );

        ctx.strokeStyle = isOccupied ? palette.SAFE_ZONE_ACTIVE : palette.SAFE_ZONE_BORDER;
        ctx.lineWidth = 2;
        ctx.strokeRect(
          zone.x + pad + 1,
          zone.y + pad + 1,
          zone.width - pad * 2 - 2,
          zone.height - pad * 2 - 2
        );

        if (!isOccupied) {
          ctx.font = 'bold 10px "Courier New", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = palette.SAFE_ZONE_ACTIVE;
          ctx.fillText('SAFE', zone.centerX, zone.centerY);
        }
      }
    }

    drawSwitches(ctx, switches) {
      const palette = this.config.PALETTE;

      for (let i = 0; i < switches.length; i += 1) {
        const sw = switches[i];
        const pad = 9;
        const cx = sw.x + sw.width / 2;
        const cy = sw.y + sw.height / 2;

        ctx.fillStyle = palette.SWITCH_BASE;
        ctx.fillRect(sw.x + pad, sw.y + pad, sw.width - pad * 2, sw.height - pad * 2);

        ctx.strokeStyle = sw.activated ? palette.SWITCH_ON : palette.SWITCH_OFF;
        ctx.lineWidth = 2;
        ctx.strokeRect(
          sw.x + pad,
          sw.y + pad,
          sw.width - pad * 2,
          sw.height - pad * 2
        );

        ctx.fillStyle = sw.activated ? palette.SWITCH_ON : palette.SWITCH_OFF;
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = sw.activated ? '#e0f2fe' : '#cbd5e1';
        ctx.fillText(sw.id, cx, sw.y + sw.height - 11);
      }
    }

    drawGates(ctx, gates) {
      const palette = this.config.PALETTE;

      for (let i = 0; i < gates.length; i += 1) {
        const gate = gates[i];
        if (gate.isOpen) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.14)';
          ctx.fillRect(gate.x + 2, gate.y + 2, gate.width - 4, gate.height - 4);
          ctx.fillStyle = palette.GATE_OPEN;
          ctx.fillRect(gate.x + 4, gate.y + 2, 4, gate.height - 4);
          ctx.fillRect(gate.x + gate.width - 8, gate.y + 2, 4, gate.height - 4);
        } else {
          ctx.fillStyle = palette.GATE_CLOSED_DARK;
          ctx.fillRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);

          ctx.strokeStyle = palette.GATE_CLOSED;
          ctx.lineWidth = 3;
          ctx.strokeRect(gate.x + 5, gate.y + 5, gate.width - 10, gate.height - 10);

          // Laser bars
          ctx.fillStyle = palette.GATE_CLOSED;
          ctx.fillRect(gate.x + 8, gate.y + 14, gate.width - 16, 4);
          ctx.fillRect(gate.x + 8, gate.y + gate.height - 18, gate.width - 16, 4);

          ctx.font = 'bold 10px "Courier New", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fecaca';
          ctx.fillText(gate.id, gate.x + gate.width / 2, gate.y + gate.height / 2);
        }
      }
    }

    drawBombs(ctx, bombs) {
      const palette = this.config.PALETTE;

      for (let i = 0; i < bombs.length; i += 1) {
        const bomb = bombs[i];
        const radius = bomb.size * 0.44;
        const isUrgent = !bomb.secured && bomb.fuseRemaining <= 8;

        // Shadow
        ctx.fillStyle = palette.PLAYER_SHADOW;
        ctx.beginPath();
        ctx.ellipse(bomb.x, bomb.y + radius, radius * 0.85, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        if (bomb.exploded) {
          ctx.strokeStyle = palette.ACCENT_RED;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(bomb.x, bomb.y, radius + 8, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Bomb body
        ctx.fillStyle = palette.BOMB_BODY;
        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = bomb.secured
          ? palette.BOMB_SECURED
          : isUrgent
            ? palette.BOMB_FUSE_URGENT
            : palette.BOMB_RING;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Top fuse cap & spark
        ctx.fillStyle = '#64748b';
        ctx.fillRect(bomb.x - 3, bomb.y - radius - 4, 6, 5);
        if (!bomb.secured) {
          ctx.fillStyle = isUrgent ? palette.BOMB_FUSE_URGENT : palette.BOMB_FUSE_NORMAL;
          ctx.beginPath();
          ctx.arc(bomb.x + 3, bomb.y - radius - 5, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Fuse timer or secured badge
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (bomb.secured) {
          ctx.fillStyle = palette.BOMB_SECURED;
          ctx.fillText('OK', bomb.x, bomb.y + 1);
        } else {
          ctx.fillStyle = isUrgent ? palette.BOMB_FUSE_URGENT : palette.BOMB_FUSE_NORMAL;
          ctx.fillText(`${Math.ceil(bomb.fuseRemaining)}`, bomb.x, bomb.y + 1);
        }
      }
    }

    drawPlayer(ctx, player) {
      const palette = this.config.PALETTE;
      const half = player.size / 2;
      const left = player.x - half;
      const top = player.y - half;

      ctx.fillStyle = palette.PLAYER_SHADOW;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + half - 1, half * 0.8, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.PLAYER_OUTLINE;
      ctx.fillRect(left - 2, top - 2, player.size + 4, player.size + 4);

      ctx.fillStyle = palette.PLAYER_ARMOR;
      ctx.fillRect(left, top + 2, player.size, player.size - 4);

      ctx.fillStyle = palette.PLAYER_BODY;
      ctx.fillRect(left + 4, top, player.size - 8, player.size);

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

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(player.x - 2, player.y - 2, 4, 4);
    }

    drawHUD(ctx, state) {
      const { LOGICAL_WIDTH, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const level = state.currentLevelConfig;

      ctx.fillStyle = palette.HUD_BG;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);

      ctx.fillStyle = palette.HUD_BORDER;
      ctx.fillRect(0, HUD_HEIGHT - 2, LOGICAL_WIDTH, 2);

      // Left: SCORE + Resource Counters
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('SCORE', 20, 10);

      ctx.font = 'bold 24px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_SCORE;
      ctx.fillText(formatScore(state.score), 20, 24);

      // Left-Center: Bombs Secured & Move Limit
      ctx.font = 'bold 12px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      ctx.fillText(
        `BOMBS ${state.getSecuredCount()}/${state.getTotalBombs()}`,
        142,
        14
      );
      ctx.fillStyle =
        state.movesUsed > state.limits.maxMoves * 0.85
          ? palette.HUD_TIME_WARN
          : palette.HUD_LABEL;
      ctx.fillText(
        `MOVES ${state.movesUsed}/${state.limits.maxMoves}`,
        142,
        34
      );

      // Center: Level Title & Controls Hint
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      const statusPrefix = state.isPaused() ? '[PAUSED] ' : '';
      ctx.fillText(
        `${statusPrefix}${level.code} // ${level.name.toUpperCase()} [${level.difficulty}]`,
        LOGICAL_WIDTH / 2 + 28,
        13
      );

      ctx.font = '11px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText(
        '[WASD/ARROWS] MOVE • [P/SPACE] PAUSE • [R] RESTART • [ESC] TITLE',
        LOGICAL_WIDTH / 2 + 28,
        37
      );

      // Right: TIMER
      ctx.textAlign = 'right';
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('TIME', LOGICAL_WIDTH - 20, 10);

      let timeColor = palette.HUD_TIME_NORMAL;
      if (state.timeRemaining <= 10) {
        timeColor = palette.HUD_TIME_CRITICAL;
      } else if (state.timeRemaining <= 30) {
        timeColor = palette.HUD_TIME_WARN;
      }

      ctx.font = 'bold 24px "Courier New", monospace';
      ctx.fillStyle = timeColor;
      ctx.fillText(formatTime(state.timeRemaining), LOGICAL_WIDTH - 20, 24);
    }

    drawPauseOverlay(ctx) {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const arenaHeight = LOGICAL_HEIGHT - HUD_HEIGHT;

      ctx.fillStyle = palette.OVERLAY_PAUSE_BG;
      ctx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, arenaHeight);

      const boxW = 390;
      const boxH = 154;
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
      ctx.fillText('PAUSED', LOGICAL_WIDTH / 2, boxY + 38);

      ctx.font = '14px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      ctx.fillText('Press P or Space to Resume', LOGICAL_WIDTH / 2, boxY + 78);

      ctx.font = '13px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('Press R to Restart  •  Esc for Title', LOGICAL_WIDTH / 2, boxY + 112);
    }
  }

  BombSweep.Renderer = Renderer;
})(window);
