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
      this.reducedMotion = false;
      this.highContrast = false;
      this.textScale = 1.0;
      this.controls = config.CONTROLS;

      // Offscreen static floor & permanent walls cache to avoid 240+ per-frame tile draws
      this.terrainCacheCanvas =
        typeof document !== 'undefined' ? document.createElement('canvas') : null;
      this.terrainCacheCtx = this.terrainCacheCanvas
        ? this.terrainCacheCanvas.getContext('2d')
        : null;
      this.terrainCacheKey = '';
      this.terrainCacheStats = { hits: 0, rebuilds: 0 };
    }

    invalidateTerrainCache() {
      this.terrainCacheKey = '';
    }

    buildTerrainCacheKey(state) {
      const arena = state.arena;
      return `${state.currentLevelId}|${arena.cols}x${arena.rows}|${this.canvas.width}x${this.canvas.height}|${this.highContrast ? 1 : 0}|${arena.terrainVersion || 0}`;
    }

    ensureTerrainCache(state) {
      if (!this.terrainCacheCanvas || !this.terrainCacheCtx || !state.arena) {
        return false;
      }

      const key = this.buildTerrainCacheKey(state);
      if (this.terrainCacheKey === key) {
        this.terrainCacheStats.hits += 1;
        return true;
      }

      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = this.config.CANVAS;
      if (
        this.terrainCacheCanvas.width !== this.canvas.width ||
        this.terrainCacheCanvas.height !== this.canvas.height
      ) {
        this.terrainCacheCanvas.width = this.canvas.width;
        this.terrainCacheCanvas.height = this.canvas.height;
      }

      const cacheCtx = this.terrainCacheCtx;
      cacheCtx.save();
      cacheCtx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
      cacheCtx.fillStyle = this.config.PALETTE.BG_VOID;
      cacheCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      const arena = state.arena;
      const { WALL } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;
      for (let row = 0; row < arena.rows; row += 1) {
        for (let col = 0; col < arena.cols; col += 1) {
          const tile = arena.grid[row][col];
          const x = arena.offsetX + col * tileSize;
          const y = arena.offsetY + row * tileSize;
          if (tile === WALL) {
            this.drawWallTile(cacheCtx, x, y, tileSize, row, col, arena);
          } else {
            this.drawFloorTile(cacheCtx, x, y, tileSize, row, col);
          }
        }
      }

      cacheCtx.restore();
      this.terrainCacheKey = key;
      this.terrainCacheStats.rebuilds += 1;
      return true;
    }

    setReducedMotion(reduced) {
      this.reducedMotion = Boolean(reduced);
    }

    setHighContrast(enabled) {
      this.highContrast = Boolean(enabled);
    }

    setTextScale(scale) {
      this.textScale =
        typeof scale === 'number' && Number.isFinite(scale)
          ? Math.max(0.85, Math.min(1.4, scale))
          : 1.0;
    }

    setControls(controls) {
      if (controls && typeof controls === 'object') {
        this.controls = controls;
      }
    }

    scaleFontSize(basePx, maxPx) {
      const scaled = Math.round(basePx * this.textScale);
      return typeof maxPx === 'number' ? Math.min(maxPx, scaled) : scaled;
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
        this.invalidateTerrainCache();
      }

      this.scaleX = backingWidth / LOGICAL_WIDTH;
      this.scaleY = backingHeight / LOGICAL_HEIGHT;
    }

    render(state, diagnostics = null) {
      const ctx = this.ctx;
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;

      ctx.save();
      ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);

      ctx.fillStyle = this.config.PALETTE.BG_VOID;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Clip & apply screen shake only to the arena world (never obscure or shake HUD)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, HUD_HEIGHT, LOGICAL_WIDTH, LOGICAL_HEIGHT - HUD_HEIGHT);
      ctx.clip();

      const shake = !this.reducedMotion && state.screenShake ? state.screenShake : null;
      if (shake && (shake.offsetX !== 0 || shake.offsetY !== 0)) {
        ctx.translate(shake.offsetX, shake.offsetY);
      }

      if (this.ensureTerrainCache(state)) {
        ctx.drawImage(this.terrainCacheCanvas, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        this.drawActiveObstacles(ctx, state.arena, state.obstacles);
      } else {
        this.drawArena(ctx, state.arena, state.obstacles);
      }
      this.drawObstacleEffects(ctx, state.obstacleEffects, state.arena);
      this.drawSafeZones(ctx, state.safeZones);
      this.drawSwitches(ctx, state.switches);
      this.drawGates(ctx, state.gates);
      this.drawBombs(ctx, state.bombs, state.elapsedTime, state.safeZones);
      this.drawHazards(ctx, state.hazards, state.arena, state.elapsedTime);
      this.drawPlayer(ctx, state.player);
      this.drawExplosions(ctx, state.explosions, state.arena);
      this.drawParticles(ctx, state.particles);
      this.drawSecureEffects(ctx, state.secureEffects);
      this.drawDangerVignette(ctx, state);
      ctx.restore();

      this.drawHUD(ctx, state);
      this.drawGuidedBanners(ctx, state);

      if (state.isPaused()) {
        this.drawPauseOverlay(ctx);
      }

      if (diagnostics && diagnostics.visible) {
        this.drawDiagnosticsOverlay(ctx, diagnostics);
      }

      ctx.restore();
    }

    drawActiveObstacles(ctx, arena, obstacles) {
      if (!arena || !obstacles) {
        return;
      }
      const { OBSTACLE } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;
      for (const key in obstacles) {
        const obs = obstacles[key];
        if (!obs || obs.destroyed) {
          continue;
        }
        if (arena.grid[obs.row] && arena.grid[obs.row][obs.col] === OBSTACLE) {
          const x = arena.offsetX + obs.col * tileSize;
          const y = arena.offsetY + obs.row * tileSize;
          this.drawObstacleTile(ctx, x, y, tileSize, obs);
        }
      }
    }

    drawArena(ctx, arena, obstacles = {}) {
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
            const obstacle = obstacles ? obstacles[`${col},${row}`] : null;
            this.drawObstacleTile(ctx, x, y, tileSize, obstacle);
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

    drawObstacleTile(ctx, x, y, size, obstacle = null) {
      const palette = this.config.PALETTE;
      const isDestructible = !obstacle || obstacle.destructible !== false;

      if (!isDestructible) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 6, y + 6, size - 12, size - 12);
        return;
      }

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

      // Cracks & HP pips for multi-durability obstacles
      if (obstacle && obstacle.maxHp > 1) {
        if (obstacle.hp < obstacle.maxHp) {
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + size / 2, y + 8);
          ctx.lineTo(x + size / 2 - 4, y + size / 2);
          ctx.lineTo(x + size / 2 + 3, y + size - 10);
          ctx.stroke();
        }

        const pipW = 6;
        const gap = 3;
        const totalW = obstacle.maxHp * pipW + (obstacle.maxHp - 1) * gap;
        const startX = x + (size - totalW) / 2;
        for (let p = 0; p < obstacle.maxHp; p += 1) {
          ctx.fillStyle = p < obstacle.hp ? '#fde047' : '#451a03';
          ctx.fillRect(startX + p * (pipW + gap), y + size - 8, pipW, 3);
        }
      }
    }

    drawSafeZones(ctx, safeZones) {
      const palette = this.config.PALETTE;

      for (let i = 0; i < safeZones.length; i += 1) {
        const zone = safeZones[i];
        const isOccupied = zone.occupiedByBombId !== null;
        const isInactive = !zone.active;
        const isRejecting = zone.rejectFlashRemaining > 0;
        const pad = 4;
        const left = zone.x + pad;
        const top = zone.y + pad;
        const boxW = zone.width - pad * 2;
        const boxH = zone.height - pad * 2;

        if (isInactive) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(148, 163, 184, 0.25)'
            : 'rgba(100, 116, 139, 0.14)';
        } else if (isRejecting) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(255, 42, 85, 0.42)'
            : 'rgba(239, 68, 68, 0.24)';
        } else if (isOccupied) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(0, 255, 136, 0.44)'
            : 'rgba(34, 197, 94, 0.34)';
        } else {
          ctx.fillStyle = this.highContrast
            ? 'rgba(0, 255, 136, 0.26)'
            : palette.SAFE_ZONE_BG;
        }
        ctx.fillRect(left, top, boxW, boxH);

        ctx.save();
        if (isInactive) {
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = isRejecting
            ? '#ff3366'
            : this.highContrast
              ? '#e2e8f0'
              : '#64748b';
        } else {
          ctx.strokeStyle = isRejecting
            ? '#ff3366'
            : this.highContrast
              ? '#00ff88'
              : isOccupied
                ? palette.SAFE_ZONE_ACTIVE
                : palette.SAFE_ZONE_BORDER;
        }
        ctx.lineWidth = this.highContrast ? 3 : 2;
        ctx.strokeRect(left + 1, top + 1, boxW - 2, boxH - 2);
        if (this.highContrast && !isInactive) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.strokeRect(left + 4, top + 4, boxW - 8, boxH - 8);
        }
        ctx.restore();

        // Corner containment brackets
        const bracketColor = isInactive
          ? this.highContrast
            ? '#f8fafc'
            : '#64748b'
          : isRejecting
            ? '#ff3366'
            : this.highContrast
              ? '#ffffff'
              : palette.SAFE_ZONE_ACTIVE;
        ctx.fillStyle = bracketColor;
        const bLen = this.highContrast ? 8 : 6;
        ctx.fillRect(left, top, bLen, 2);
        ctx.fillRect(left, top, 2, bLen);
        ctx.fillRect(left + boxW - bLen, top, bLen, 2);
        ctx.fillRect(left + boxW - 2, top, 2, bLen);
        ctx.fillRect(left, top + boxH - 2, bLen, 2);
        ctx.fillRect(left, top + boxH - bLen, 2, bLen);
        ctx.fillRect(left + boxW - bLen, top + boxH - 2, bLen, 2);
        ctx.fillRect(left + boxW - 2, top + boxH - bLen, 2, bLen);

        if (!isOccupied) {
          const zPx = this.scaleFontSize(this.highContrast ? 10 : 9, 12);
          ctx.font = `bold ${zPx}px "Courier New", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isInactive
            ? this.highContrast
              ? '#f8fafc'
              : '#94a3b8'
            : isRejecting
              ? '#ffffff'
              : this.highContrast
                ? '#ffffff'
                : palette.SAFE_ZONE_ACTIVE;

          let text = 'SAFE';
          if (isInactive) {
            text = 'OFF';
          } else if (zone.acceptedBombIds && zone.acceptedBombIds.length === 1) {
            text = zone.acceptedBombIds[0];
          }
          ctx.fillText(text, zone.centerX, zone.centerY);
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

    drawBombs(ctx, bombs, elapsedTime = 0, safeZones = []) {
      const palette = this.config.PALETTE;
      const { WARNING_THRESHOLD_SECONDS, CRITICAL_THRESHOLD_SECONDS } = this.config.BOMB;
      const hasDesignatedZones =
        Array.isArray(safeZones) &&
        safeZones.some((z) => z.acceptedBombIds && z.acceptedBombIds.length > 0);

      for (let i = 0; i < bombs.length; i += 1) {
        const bomb = bombs[i];
        if (bomb.detonated) {
          continue;
        }

        const radius = bomb.size * 0.44;
        const isCritical =
          bomb.fuseActive && !bomb.secured && bomb.fuseRemaining <= CRITICAL_THRESHOLD_SECONDS;
        const isWarning =
          bomb.fuseActive &&
          !bomb.secured &&
          !isCritical &&
          bomb.fuseRemaining <= WARNING_THRESHOLD_SECONDS;

        // Pulsing warning halo as detonation approaches (steady in reduced-motion mode)
        if (isCritical || isWarning) {
          const pulseSpeed = isCritical ? 18 : 8;
          const pulse = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedTime * pulseSpeed);
          const haloRadius = radius + 4 + pulse * (isCritical ? 6 : 3);
          ctx.fillStyle = isCritical
            ? `rgba(239, 68, 68, ${(0.22 + pulse * 0.28).toFixed(2)})`
            : `rgba(251, 146, 60, ${(0.14 + pulse * 0.16).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bomb.x, bomb.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          if (isCritical) {
            // Subtle cardinal danger direction ticks around critical bomb
            const tickDist = radius + 8;
            ctx.fillStyle = palette.BOMB_FUSE_URGENT;
            ctx.fillRect(bomb.x - 1.5, bomb.y - tickDist - 3, 3, 4);
            ctx.fillRect(bomb.x - 1.5, bomb.y + tickDist - 1, 3, 4);
            ctx.fillRect(bomb.x - tickDist - 3, bomb.y - 1.5, 4, 3);
            ctx.fillRect(bomb.x + tickDist - 1, bomb.y - 1.5, 4, 3);
          }
        }

        // Shadow
        ctx.fillStyle = palette.PLAYER_SHADOW;
        ctx.beginPath();
        ctx.ellipse(bomb.x, bomb.y + radius, radius * 0.85, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bomb body
        ctx.fillStyle = this.highContrast ? '#020617' : palette.BOMB_BODY;
        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, radius, 0, Math.PI * 2);
        ctx.fill();

        let ringColor = this.highContrast ? '#ffffff' : palette.BOMB_RING;
        if (bomb.secured) {
          ringColor = this.highContrast ? '#00ff88' : palette.BOMB_SECURED;
        } else if (!bomb.fuseActive) {
          ringColor = this.highContrast ? '#00ffff' : palette.BOMB_FUSE_INACTIVE;
        } else if (isCritical) {
          ringColor = this.highContrast ? '#ff2a55' : palette.BOMB_FUSE_URGENT;
        } else if (isWarning) {
          ringColor = this.highContrast ? '#ffff00' : palette.BOMB_FUSE_WARN;
        }

        if (this.highContrast) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4.5;
          ctx.stroke();
        }
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = this.highContrast ? 3 : isCritical ? 3.5 : 3;
        ctx.stroke();

        // Radial countdown arc
        if (bomb.fuseActive && !bomb.secured && bomb.fuseDuration > 0) {
          const fraction = Math.max(0, Math.min(1, bomb.fuseRemaining / bomb.fuseDuration));
          const startAngle = -Math.PI / 2;
          const endAngle = startAngle + Math.PI * 2 * fraction;
          ctx.strokeStyle = this.highContrast
            ? isCritical
              ? '#ff2a55'
              : '#ffff00'
            : isCritical
              ? palette.BOMB_FUSE_URGENT
              : isWarning
                ? palette.BOMB_FUSE_WARN
                : palette.BOMB_FUSE_NORMAL;
          ctx.lineWidth = this.highContrast ? 3 : 2.5;
          ctx.beginPath();
          ctx.arc(bomb.x, bomb.y, radius + 2.5, startAngle, endAngle);
          ctx.stroke();
        }

        // Top fuse cap & spark
        ctx.fillStyle = this.highContrast ? '#e2e8f0' : '#64748b';
        ctx.fillRect(bomb.x - 3, bomb.y - radius - 4, 6, 5);
        if (!bomb.secured && bomb.fuseActive) {
          const sparkFlicker = 2.5 + 1.2 * Math.sin(elapsedTime * (isCritical ? 24 : 12));
          ctx.fillStyle = this.highContrast
            ? '#ffff00'
            : isCritical
              ? palette.BOMB_FUSE_URGENT
              : isWarning
                ? palette.BOMB_FUSE_WARN
                : palette.BOMB_FUSE_NORMAL;
          ctx.beginPath();
          ctx.arc(bomb.x + 3, bomb.y - radius - 5, sparkFlicker, 0, Math.PI * 2);
          ctx.fill();
        }

        // Fuse timer or secured badge
        const bombNumPx = this.scaleFontSize(this.highContrast ? 12 : 11, 14);
        ctx.font = `bold ${bombNumPx}px "Courier New", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (bomb.secured) {
          ctx.fillStyle = this.highContrast ? '#00ff88' : palette.BOMB_SECURED;
          ctx.fillText('OK', bomb.x, bomb.y + 1);
        } else if (!bomb.fuseActive) {
          ctx.fillStyle = this.highContrast ? '#00ffff' : palette.BOMB_FUSE_INACTIVE;
          ctx.fillText(`${Math.ceil(bomb.fuseRemaining)}`, bomb.x, bomb.y + 1);
        } else {
          ctx.fillStyle = this.highContrast
            ? '#ffffff'
            : isCritical
              ? '#ffffff'
              : isWarning
                ? palette.BOMB_FUSE_WARN
                : palette.BOMB_FUSE_NORMAL;
          ctx.fillText(`${Math.ceil(bomb.fuseRemaining)}`, bomb.x, bomb.y + 1);
        }

        // Designated bomb ID badge when level uses target-specific safe zones
        if (hasDesignatedZones && !bomb.secured) {
          ctx.font = 'bold 8px "Courier New", monospace';
          ctx.fillStyle = '#090d14';
          ctx.fillRect(bomb.x - 9, bomb.y + radius - 3, 18, 10);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(bomb.id, bomb.x, bomb.y + radius + 2);
        }
      }
    }

    drawObstacleEffects(ctx, effects, arena) {
      if (!effects || effects.length === 0) {
        return;
      }

      const tileSize = arena.tileSize;
      const palette = this.config.PALETTE;

      for (let i = 0; i < effects.length; i += 1) {
        const effect = effects[i];
        const progress = Math.max(0, Math.min(1, effect.elapsed / effect.duration));
        const cx = arena.offsetX + effect.col * tileSize + tileSize / 2;
        const cy = arena.offsetY + effect.row * tileSize + tileSize / 2;

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - progress);

        if (effect.effectType === 'damaged') {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(
            cx - tileSize * 0.42,
            cy - tileSize * 0.42,
            tileSize * 0.84,
            tileSize * 0.84
          );
        } else {
          const spread = 6 + progress * 16;
          ctx.fillStyle = palette.DEBRIS_CRATE;

          const offsets = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ];
          for (let k = 0; k < offsets.length; k += 1) {
            const ox = cx + offsets[k][0] * spread - 3;
            const oy = cy + offsets[k][1] * spread - 3;
            ctx.fillRect(ox, oy, 6, 6);
          }
        }
        ctx.restore();
      }
    }

    drawSecureEffects(ctx, effects) {
      if (!effects || effects.length === 0) {
        return;
      }

      const palette = this.config.PALETTE;

      for (let i = 0; i < effects.length; i += 1) {
        const effect = effects[i];
        const progress = Math.max(0, Math.min(1, effect.elapsed / effect.duration));
        const alpha = Math.max(0, 1 - progress);
        const riseY = effect.y - 18 - progress * 18;
        const isSuccess = effect.kind !== 'reject';

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isSuccess) {
          ctx.strokeStyle = palette.SAFE_ZONE_ACTIVE;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(effect.x, effect.y, 16 + progress * 22, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#090d14';
        ctx.fillText(effect.label, effect.x + 1, riseY + 1);
        ctx.fillStyle = isSuccess ? palette.SAFE_ZONE_ACTIVE : '#fca5a5';
        ctx.fillText(effect.label, effect.x, riseY);
        ctx.restore();
      }
    }

    drawParticles(ctx, particles) {
      if (!particles || particles.length === 0) {
        return;
      }

      ctx.save();
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const alpha = 1 - p.elapsed / p.life;
        if (alpha <= 0) {
          continue;
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
      }
      ctx.restore();
    }

    drawExplosions(ctx, explosions, arena) {
      if (!explosions || explosions.length === 0) {
        return;
      }

      const tileSize = arena.tileSize;
      const palette = this.config.PALETTE;

      for (let i = 0; i < explosions.length; i += 1) {
        const explosion = explosions[i];
        const progress = Math.max(0, Math.min(1, explosion.elapsed / explosion.duration));
        const fade = 1 - progress * 0.85;
        const scale = progress < 0.25 ? 0.55 + (progress / 0.25) * 0.45 : 1 - (progress - 0.25) * 0.2;

        // Expanding shockwave ring at origin
        const originX = arena.offsetX + explosion.originCol * tileSize + tileSize / 2;
        const originY = arena.offsetY + explosion.originRow * tileSize + tileSize / 2;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.75 * (1 - progress));
        ctx.strokeStyle = palette.EXPLOSION_CORE;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(originX, originY, tileSize * (0.4 + progress * 1.45), 0, Math.PI * 2);
        ctx.stroke();

        // Blast cells
        for (let c = 0; c < explosion.cells.length; c += 1) {
          const cell = explosion.cells[c];
          const cx = arena.offsetX + cell.col * tileSize + tileSize / 2;
          const cy = arena.offsetY + cell.row * tileSize + tileSize / 2;
          const outerSize = tileSize * 0.92 * scale;
          const innerSize = tileSize * 0.62 * scale;
          const coreSize = tileSize * 0.34 * scale;

          ctx.globalAlpha = fade * 0.85;
          ctx.fillStyle = palette.EXPLOSION_OUTER;
          ctx.fillRect(cx - outerSize / 2, cy - outerSize / 2, outerSize, outerSize);

          ctx.globalAlpha = fade * 0.92;
          ctx.fillStyle = palette.EXPLOSION_INNER;
          ctx.fillRect(cx - innerSize / 2, cy - innerSize / 2, innerSize, innerSize);

          if (progress < 0.7) {
            ctx.globalAlpha = fade;
            ctx.fillStyle = palette.EXPLOSION_CORE;
            ctx.fillRect(cx - coreSize / 2, cy - coreSize / 2, coreSize, coreSize);
          }
        }
        ctx.restore();
      }
    }

    drawHazards(ctx, hazards, arena, elapsedTime = 0) {
      if (!hazards || hazards.length === 0) {
        return;
      }

      const palette = this.config.PALETTE;
      const tileSize = arena.tileSize;

      for (let i = 0; i < hazards.length; i += 1) {
        const hazard = hazards[i];

        // Render next-cell telegraph warning before moving or shocking
        if (
          hazard.phase === 'telegraph' &&
          hazard.nextCol !== null &&
          hazard.nextRow !== null
        ) {
          const tx = arena.offsetX + hazard.nextCol * tileSize;
          const ty = arena.offsetY + hazard.nextRow * tileSize;
          const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 22);

          ctx.save();
          ctx.fillStyle = this.highContrast
            ? 'rgba(255, 145, 0, 0.42)'
            : `rgba(249, 115, 22, ${(0.16 + pulse * 0.2).toFixed(2)})`;
          ctx.fillRect(tx + 4, ty + 4, tileSize - 8, tileSize - 8);
          ctx.strokeStyle = this.highContrast ? '#ffffff' : palette.HAZARD_TELEGRAPH;
          ctx.lineWidth = this.highContrast ? 3 : 2;
          ctx.setLineDash([5, 3]);
          ctx.strokeRect(tx + 4, ty + 4, tileSize - 8, tileSize - 8);
          ctx.restore();

          // Directional warning triangle on target cell
          const tcx = tx + tileSize / 2;
          const tcy = ty + tileSize / 2;
          ctx.fillStyle = this.highContrast ? '#ffff00' : palette.HAZARD_CORE;
          ctx.font = `bold ${this.scaleFontSize(11, 14)}px "Courier New", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', tcx, tcy);
        }

        const r = hazard.size * 0.46;

        // Ground shadow
        ctx.fillStyle = palette.PLAYER_SHADOW;
        ctx.beginPath();
        ctx.ellipse(hazard.x, hazard.y + r, r * 0.85, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        if (!hazard.armed) {
          // Warmup standby state (non-lethal until armed)
          ctx.save();
          ctx.globalAlpha = this.highContrast ? 0.92 : 0.7;
          ctx.fillStyle = this.highContrast ? '#020617' : '#1e293b';
          ctx.beginPath();
          ctx.arc(hazard.x, hazard.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = this.highContrast ? '#ffffff' : palette.HAZARD_WARMUP;
          ctx.lineWidth = this.highContrast ? 3 : 2.5;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.restore();

          ctx.font = `bold ${this.scaleFontSize(10, 12)}px "Courier New", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${Math.ceil(hazard.activationRemaining)}`, hazard.x, hazard.y + 1);
          continue;
        }

        // Armed hazard body (armored diamond/octagon drone)
        ctx.fillStyle = this.highContrast ? '#ff1744' : palette.HAZARD_BODY;
        ctx.beginPath();
        ctx.moveTo(hazard.x, hazard.y - r);
        ctx.lineTo(hazard.x + r, hazard.y);
        ctx.lineTo(hazard.x, hazard.y + r);
        ctx.lineTo(hazard.x - r, hazard.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = this.highContrast
          ? '#ffffff'
          : hazard.phase === 'telegraph'
            ? palette.HAZARD_TELEGRAPH
            : palette.HAZARD_RING;
        ctx.lineWidth = this.highContrast ? 3.5 : 2.5;
        ctx.stroke();

        // Rotating core beacon
        const angle = elapsedTime * 5;
        ctx.fillStyle = this.highContrast ? '#ffff00' : palette.HAZARD_CORE;
        ctx.beginPath();
        ctx.arc(
          hazard.x + Math.cos(angle) * 3,
          hazard.y + Math.sin(angle) * 3,
          this.highContrast ? 4.8 : 4,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.font = `bold ${this.scaleFontSize(8, 10)}px "Courier New", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = this.highContrast ? '#ffffff' : '#fecaca';
        ctx.fillText(hazard.id, hazard.x, hazard.y + r + 7);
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

      ctx.fillStyle = player.alive ? palette.PLAYER_OUTLINE : palette.PLAYER_DEAD;
      ctx.fillRect(left - 2, top - 2, player.size + 4, player.size + 4);

      ctx.fillStyle = player.alive ? palette.PLAYER_ARMOR : '#991b1b';
      ctx.fillRect(left, top + 2, player.size, player.size - 4);

      ctx.fillStyle = player.alive ? palette.PLAYER_BODY : '#450a0a';
      ctx.fillRect(left + 4, top, player.size - 8, player.size);

      if (!player.alive) {
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(left + 7, top + 7);
        ctx.lineTo(left + player.size - 7, top + player.size - 7);
        ctx.moveTo(left + player.size - 7, top + 7);
        ctx.lineTo(left + 7, top + player.size - 7);
        ctx.stroke();
        return;
      }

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

    drawDangerVignette(ctx, state) {
      const bombs = state.bombs || [];
      const criticalThreshold = this.config.BOMB.CRITICAL_THRESHOLD_SECONDS || 5;
      let minFuse = Infinity;

      for (let i = 0; i < bombs.length; i += 1) {
        const b = bombs[i];
        if (b.fuseActive && !b.secured && !b.detonated && b.fuseRemaining <= criticalThreshold) {
          if (b.fuseRemaining < minFuse) {
            minFuse = b.fuseRemaining;
          }
        }
      }

      if (!Number.isFinite(minFuse)) {
        return;
      }

      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const urgency = 1 - Math.max(0, minFuse) / criticalThreshold;
      const pulse = this.reducedMotion
        ? 0.55
        : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.elapsedTime * (10 + urgency * 14)));
      const alpha = (0.18 + urgency * 0.35) * pulse;

      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, HUD_HEIGHT + 3, LOGICAL_WIDTH - 6, LOGICAL_HEIGHT - HUD_HEIGHT - 6);
      ctx.restore();
    }

    drawHUD(ctx, state) {
      const { LOGICAL_WIDTH, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const level = state.currentLevelConfig;

      ctx.fillStyle = palette.HUD_BG;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);

      ctx.fillStyle = palette.HUD_BORDER;
      ctx.fillRect(0, HUD_HEIGHT - 2, LOGICAL_WIDTH, 2);

      // Left: Animated SCORE + Combo & Score Delta Feedback
      const shownScore =
        typeof state.displayScore === 'number' ? state.displayScore : state.score;
      const isPulsing = state.scorePulseRemaining > 0;

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = `bold ${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
      ctx.fillStyle = this.highContrast ? '#f8fafc' : palette.HUD_LABEL;
      ctx.fillText('SCORE', 20, 8);

      const scorePx = this.scaleFontSize(23, 27);
      ctx.save();
      if (isPulsing) {
        const pulseRatio = Math.min(1, state.scorePulseRemaining / 0.45);
        const scale = 1 + pulseRatio * 0.1;
        ctx.translate(20, 22);
        ctx.scale(scale, scale);
        ctx.font = `bold ${scorePx}px "Courier New", monospace`;
        ctx.fillStyle = '#fef08a';
        ctx.fillText(formatScore(shownScore), 0, 0);
      } else {
        ctx.font = `bold ${scorePx}px "Courier New", monospace`;
        ctx.fillStyle = palette.HUD_SCORE;
        ctx.fillText(formatScore(shownScore), 20, 22);
      }
      ctx.restore();

      const deltaPx = this.scaleFontSize(10, 12);
      if (state.comboCount >= 2) {
        ctx.font = `bold ${deltaPx}px "Courier New", monospace`;
        ctx.fillStyle = palette.ACCENT_AMBER;
        ctx.fillText(`COMBO x${state.comboCount}`, 20, 47);
      } else if (state.lastScoreDelta) {
        const delta = state.lastScoreDelta;
        const alpha = Math.max(0, 1 - delta.elapsed / delta.duration);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${deltaPx}px "Courier New", monospace`;
        ctx.fillStyle = palette.ACCENT_GREEN;
        ctx.fillText(`+${delta.amount} ${delta.label}`.trim(), 20, 47);
        ctx.restore();
      }

      // Left-Center: Objective Counter, Progress Bar & Resource Budget
      const securedBombs = state.getSecuredCount();
      const totalBombs = state.getTotalBombs();
      const movesLeft = Math.max(0, state.limits.maxMoves - state.movesUsed);
      const pushesLeft = Math.max(0, state.limits.maxPushes - state.pushesUsed);
      const progressRatio = totalBombs > 0 ? Math.min(1, securedBombs / totalBombs) : 0;

      const statPx = this.scaleFontSize(11, 13);
      ctx.font = `bold ${statPx}px "Courier New", monospace`;
      ctx.fillStyle =
        securedBombs === totalBombs ? palette.ACCENT_GREEN : palette.HUD_VALUE;
      ctx.fillText(
        `SECURED ${securedBombs}/${totalBombs}`,
        128,
        9
      );

      // Compact HUD progress bar
      const hudBarX = 222;
      const hudBarY = 12;
      const hudBarW = 50;
      const hudBarH = 7;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(hudBarX, hudBarY, hudBarW, hudBarH);
      ctx.fillStyle =
        securedBombs === totalBombs ? palette.ACCENT_GREEN : palette.ACCENT_CYAN;
      ctx.fillRect(hudBarX, hudBarY, Math.round(hudBarW * progressRatio), hudBarH);

      ctx.fillStyle =
        movesLeft <= Math.ceil(state.limits.maxMoves * 0.1)
          ? palette.HUD_TIME_CRITICAL
          : movesLeft <= Math.ceil(state.limits.maxMoves * 0.25)
            ? palette.HUD_TIME_WARN
            : palette.HUD_VALUE;
      ctx.fillText(
        `MOVES   ${movesLeft}/${state.limits.maxMoves}`,
        128,
        26
      );

      ctx.fillStyle =
        pushesLeft <= Math.ceil(state.limits.maxPushes * 0.1)
          ? palette.HUD_TIME_CRITICAL
          : pushesLeft <= Math.ceil(state.limits.maxPushes * 0.25)
            ? palette.HUD_TIME_WARN
            : this.highContrast
              ? '#e2e8f0'
              : palette.HUD_LABEL;
      ctx.fillText(
        `PUSHES  ${pushesLeft}/${state.limits.maxPushes}`,
        128,
        44
      );

      // Center: Level Title, All Bomb Countdowns & Controls Hint
      const centerX = LOGICAL_WIDTH / 2 + 64;
      ctx.textAlign = 'center';
      ctx.font = `bold ${this.scaleFontSize(14, 17)}px "Courier New", monospace`;
      ctx.fillStyle = palette.HUD_VALUE;
      const statusPrefix = state.isPaused() ? '[PAUSED] ' : '';
      const multTag =
        level.scoring && level.scoring.levelMultiplier > 1
          ? ` • x${level.scoring.levelMultiplier}`
          : '';
      const diffTag =
        state.difficultyId && state.difficultyId !== 'standard'
          ? ` • ${state.difficultyId.toUpperCase()}`
          : '';
      ctx.fillText(
        `${statusPrefix}${level.code} // ${level.name.toUpperCase()} [${level.difficulty}${multTag}${diffTag}]`,
        centerX,
        7
      );

      // Live per-bomb countdown pills
      const bombs = state.bombs || [];
      if (bombs.length > 0) {
        const pillW = 64;
        const pillH = 16;
        const pillGap = 8;
        const totalPillsW = bombs.length * pillW + (bombs.length - 1) * pillGap;
        const startPillX = centerX - totalPillsW / 2;
        const pillY = 26;
        const { WARNING_THRESHOLD_SECONDS, CRITICAL_THRESHOLD_SECONDS } =
          this.config.BOMB;

        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < bombs.length; i += 1) {
          const b = bombs[i];
          const px = startPillX + i * (pillW + pillGap);

          let borderColor = palette.HUD_BORDER;
          let textColor = palette.BOMB_FUSE_NORMAL;
          let label = `${b.id}:${Math.ceil(b.fuseRemaining)}s`;

          if (b.secured) {
            borderColor = palette.BOMB_SECURED;
            textColor = palette.BOMB_SECURED;
            label = `${b.id}:OK`;
          } else if (b.detonated) {
            borderColor = palette.ACCENT_RED;
            textColor = palette.ACCENT_RED;
            label = `${b.id}:!!`;
          } else if (!b.fuseActive) {
            borderColor = palette.BOMB_FUSE_INACTIVE;
            textColor = palette.BOMB_FUSE_INACTIVE;
          } else if (b.fuseRemaining <= CRITICAL_THRESHOLD_SECONDS) {
            borderColor = palette.BOMB_FUSE_URGENT;
            textColor = '#fecaca';
          } else if (b.fuseRemaining <= WARNING_THRESHOLD_SECONDS) {
            borderColor = palette.BOMB_FUSE_WARN;
            textColor = palette.BOMB_FUSE_WARN;
          }

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(px, pillY, pillW, pillH);
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1.25;
          ctx.strokeRect(px, pillY, pillW, pillH);
          ctx.fillStyle = textColor;
          ctx.fillText(label, px + pillW / 2, pillY + pillH / 2 + 0.5);
        }
      }

      ctx.textBaseline = 'top';
      ctx.font = `${this.scaleFontSize(10, 12)}px "Courier New", monospace`;
      ctx.fillStyle = this.highContrast ? '#e2e8f0' : palette.HUD_LABEL;
      const fmt = BombSweep.formatKeyCode || ((c) => c);
      const ctrl = this.controls || this.config.CONTROLS;
      const moveHint = `${fmt(ctrl.UP[0])}${fmt(ctrl.LEFT[0])}${fmt(ctrl.DOWN[0])}${fmt(ctrl.RIGHT[0])}`;
      const pauseHint = fmt(ctrl.PAUSE[0]);
      const restartHint = fmt(ctrl.RESTART[0]);
      const backHint = fmt(ctrl.BACK[0]);
      ctx.fillText(
        `[${moveHint}] MOVE • [${pauseHint}] PAUSE • [${restartHint}] RESTART • [${backHint}] TITLE`,
        centerX,
        46
      );

      // Right: TIMER
      ctx.textAlign = 'right';
      ctx.font = `bold ${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
      ctx.fillStyle = this.highContrast ? '#f8fafc' : palette.HUD_LABEL;
      ctx.fillText('TIME', LOGICAL_WIDTH - 20, 10);

      let timeColor = palette.HUD_TIME_NORMAL;
      if (state.timeRemaining <= 10) {
        timeColor = palette.HUD_TIME_CRITICAL;
      } else if (state.timeRemaining <= 30) {
        timeColor = palette.HUD_TIME_WARN;
      }

      ctx.font = `bold ${this.scaleFontSize(24, 28)}px "Courier New", monospace`;
      ctx.fillStyle = timeColor;
      ctx.fillText(formatTime(state.timeRemaining), LOGICAL_WIDTH - 20, 24);
    }

    drawGuidedBanners(ctx, state) {
      const level = state.currentLevelConfig;
      const arena = state.arena;
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;

      const topMargin = arena.offsetY - HUD_HEIGHT;
      const arenaBottom = arena.offsetY + arena.rows * arena.tileSize;
      const bottomMargin = LOGICAL_HEIGHT - arenaBottom;

      if (topMargin < 20 || !level || !level.objective) {
        return;
      }

      const secured = state.getSecuredCount();
      const total = state.getTotalBombs();
      const progressRatio = total > 0 ? Math.min(1, secured / total) : 0;
      const isComplete = secured === total && total > 0;

      const panelW = Math.min(820, LOGICAL_WIDTH - 48);
      const panelX = (LOGICAL_WIDTH - panelW) / 2;

      if (topMargin >= 64) {
        // Full guided objective card in top margin (e.g. Level 1)
        const topH = Math.min(68, topMargin - 16);
        const topY = HUD_HEIGHT + Math.floor((topMargin - topH) / 2);

        ctx.fillStyle = '#0d131f';
        ctx.fillRect(panelX, topY, panelW, topH);
        ctx.strokeStyle = isComplete ? palette.ACCENT_GREEN : palette.HUD_BORDER;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(panelX, topY, panelW, topH);

        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.font = `bold ${this.scaleFontSize(12, 14)}px "Courier New", monospace`;
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : palette.ACCENT_CYAN;
        ctx.fillText(level.objective.title, panelX + 14, topY + 10);

        ctx.font = `${this.scaleFontSize(13, 15)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = palette.HUD_VALUE;
        ctx.fillText(level.objective.text, panelX + 14, topY + 30);

        // Objective progress badge & bar on right
        ctx.textAlign = 'right';
        ctx.font = `bold ${this.scaleFontSize(12, 14)}px "Courier New", monospace`;
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : palette.ACCENT_AMBER;
        ctx.fillText(
          isComplete ? `PROGRESS: ${secured}/${total} SECURED!` : `PROGRESS: ${secured}/${total} SECURED`,
          panelX + panelW - 14,
          topY + 10
        );

        const barW = 148;
        const barH = 8;
        const barX = panelX + panelW - 14 - barW;
        const barY = topY + 33;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : palette.ACCENT_CYAN;
        ctx.fillRect(barX, barY, Math.round(barW * progressRatio), barH);
      } else {
        // Compact single-line objective & progress strip for medium/maze levels
        const pct = Math.round(progressRatio * 100);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `bold ${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : palette.ACCENT_CYAN;
        ctx.fillText(
          `${level.objective.title}: ${level.objective.text}  [${secured}/${total} • ${pct}%]`,
          LOGICAL_WIDTH / 2,
          HUD_HEIGHT + topMargin / 2
        );
      }

      if (bottomMargin >= 64) {
        // Full instructions & efficiency bonus card in bottom margin (e.g. Level 1)
        const botH = Math.min(68, bottomMargin - 16);
        const botY = arenaBottom + Math.floor((bottomMargin - botH) / 2);

        ctx.fillStyle = '#0d131f';
        ctx.fillRect(panelX, botY, panelW, botH);
        ctx.strokeStyle = palette.HUD_BORDER;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(panelX, botY, panelW, botH);

        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.font = `bold ${this.scaleFontSize(12, 14)}px "Courier New", monospace`;
        ctx.fillStyle = palette.ACCENT_AMBER;
        ctx.fillText('INSTRUCTIONS & CONTROLS', panelX + 14, botY + 10);

        ctx.font = `${this.scaleFontSize(12, 14)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(level.instructions, panelX + 14, botY + 29);

        if (level.efficiencyBonus) {
          const b = level.efficiencyBonus;
          ctx.textAlign = 'right';
          ctx.font = `bold ${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
          ctx.fillStyle = palette.ACCENT_GREEN;
          ctx.fillText(
            `BONUS +${b.bonusPoints}: <=${b.maxMovesForBonus} MOVES & <=${b.maxPushesForBonus} PUSHES`,
            panelX + panelW - 14,
            botY + 10
          );
        }
      } else if (bottomMargin >= 20 && level.instructions) {
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(level.instructions, LOGICAL_WIDTH / 2, arenaBottom + bottomMargin / 2);
      }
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

    drawDiagnosticsOverlay(ctx, d) {
      const boxW = 246;
      const boxH = 82;
      const boxX = this.config.CANVAS.LOGICAL_WIDTH - boxW - 10;
      const boxY = this.config.CANVAS.HUD_HEIGHT + 8;

      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = 'bold 10px "Courier New", monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(
        `PERF // ${d.fps} FPS (${d.avgFrameMs.toFixed(1)}ms avg)`,
        boxX + 8,
        boxY + 7
      );
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(
        `UPD ${d.lastUpdateMs.toFixed(2)}ms • RND ${d.lastRenderMs.toFixed(2)}ms`,
        boxX + 8,
        boxY + 23
      );
      ctx.fillText(
        `PTCL ${d.particles} • EXP ${d.explosions} • SKIP ${d.skippedIdleRenders}`,
        boxX + 8,
        boxY + 39
      );
      ctx.fillText(
        `CACHE H:${this.terrainCacheStats.hits} R:${this.terrainCacheStats.rebuilds}`,
        boxX + 8,
        boxY + 55
      );
      ctx.restore();
    }
  }

  BombSweep.Renderer = Renderer;
})(window);
