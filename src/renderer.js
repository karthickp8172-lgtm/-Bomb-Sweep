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

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function createAmbientMoteSeeds(count) {
    const motes = [];
    for (let i = 0; i < count; i += 1) {
      motes.push({
        u: ((i * 73 + 19) % 100) / 100,
        v: ((i * 41 + 37) % 100) / 100,
        radius: 1 + (i % 3) * 0.65,
        speedX: ((i % 2 === 0 ? 1 : -1) * (6 + (i % 5) * 3)) / 1000,
        speedY: (-7 - (i % 4) * 3) / 1000,
        phase: i * 1.37,
      });
    }
    return motes;
  }

  const AMBIENT_MOTES = createAmbientMoteSeeds(16);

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
      this.reducedEffects = false;
      this.highContrast = false;
      this.textScale = 1.0;
      this.controls = config.CONTROLS;

      // Offscreen static backdrop, floor & permanent walls cache
      this.terrainCacheCanvas =
        typeof document !== 'undefined' ? document.createElement('canvas') : null;
      this.terrainCacheCtx = this.terrainCacheCanvas
        ? this.terrainCacheCanvas.getContext('2d')
        : null;
      this.terrainCacheKey = '';
      this.terrainCacheStats = { hits: 0, rebuilds: 0 };
    }

    getLevelTheme(state) {
      const themes = this.config.LEVEL_THEMES;
      const levelId = state && state.currentLevelId ? state.currentLevelId : 1;
      if (themes && themes[levelId]) {
        return themes[levelId];
      }
      if (themes && themes[1]) {
        return themes[1];
      }
      const p = this.config.PALETTE;
      return {
        id: 1,
        sector: 'SECTOR 01',
        accent: p.ACCENT_CYAN,
        accentSoft: 'rgba(56, 189, 248, 0.18)',
        glow: 'rgba(56, 189, 248, 0.35)',
        bgTop: p.BG_VOID,
        bgBottom: '#0c1322',
        floorA: p.FLOOR_A,
        floorB: p.FLOOR_B,
        floorBevel: 'rgba(148, 163, 184, 0.08)',
        floorSeam: p.FLOOR_SEAM,
        floorBolt: p.FLOOR_RIVET,
        wallBase: p.WALL_BASE,
        wallTop: p.WALL_TOP,
        wallShadow: p.WALL_SHADOW,
        wallTrim: p.WALL_TRIM,
        moteColor: 'rgba(125, 211, 252, 0.4)',
      };
    }

    invalidateTerrainCache() {
      this.terrainCacheKey = '';
    }

    buildTerrainCacheKey(state) {
      const arena = state.arena;
      return `${state.currentLevelId}|${arena.cols}x${arena.rows}|${this.canvas.width}x${this.canvas.height}|${this.highContrast ? 1 : 0}|${this.reducedEffects ? 1 : 0}|${arena.terrainVersion || 0}`;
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

      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      if (
        this.terrainCacheCanvas.width !== this.canvas.width ||
        this.terrainCacheCanvas.height !== this.canvas.height
      ) {
        this.terrainCacheCanvas.width = this.canvas.width;
        this.terrainCacheCanvas.height = this.canvas.height;
      }

      const theme = this.getLevelTheme(state);
      const cacheCtx = this.terrainCacheCtx;
      cacheCtx.save();
      cacheCtx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);

      // Atmospheric deep chamber backdrop gradient
      if (this.highContrast) {
        cacheCtx.fillStyle = '#030712';
        cacheCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      } else {
        const bgGrad = cacheCtx.createLinearGradient(0, HUD_HEIGHT, 0, LOGICAL_HEIGHT);
        bgGrad.addColorStop(0, theme.bgTop);
        bgGrad.addColorStop(1, theme.bgBottom);
        cacheCtx.fillStyle = bgGrad;
        cacheCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Subtle radial core ambient vignette behind arena
        const arenaW = state.arena.cols * state.arena.tileSize;
        const arenaH = state.arena.rows * state.arena.tileSize;
        const cx = state.arena.offsetX + arenaW * 0.5;
        const cy = state.arena.offsetY + arenaH * 0.5;
        const radial = cacheCtx.createRadialGradient(
          cx,
          cy,
          40,
          cx,
          cy,
          Math.max(arenaW, arenaH) * 0.78
        );
        radial.addColorStop(0, theme.accentSoft);
        radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cacheCtx.fillStyle = radial;
        cacheCtx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, LOGICAL_HEIGHT - HUD_HEIGHT);

        // Subtle architectural circuit grid in outer chamber margins
        cacheCtx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
        cacheCtx.lineWidth = 1;
        for (let gx = 0; gx <= LOGICAL_WIDTH; gx += 48) {
          cacheCtx.beginPath();
          cacheCtx.moveTo(gx + 0.5, HUD_HEIGHT);
          cacheCtx.lineTo(gx + 0.5, LOGICAL_HEIGHT);
          cacheCtx.stroke();
        }
        for (let gy = HUD_HEIGHT; gy <= LOGICAL_HEIGHT; gy += 48) {
          cacheCtx.beginPath();
          cacheCtx.moveTo(0, gy + 0.5);
          cacheCtx.lineTo(LOGICAL_WIDTH, gy + 0.5);
          cacheCtx.stroke();
        }
      }

      const arena = state.arena;
      const arenaPixelW = arena.cols * arena.tileSize;
      const arenaPixelH = arena.rows * arena.tileSize;

      // Outer industrial frame shadow + neon perimeter accent
      if (!this.highContrast) {
        cacheCtx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        cacheCtx.fillRect(
          arena.offsetX - 6,
          arena.offsetY - 6,
          arenaPixelW + 12,
          arenaPixelH + 14
        );
        cacheCtx.strokeStyle = theme.accent;
        cacheCtx.globalAlpha = 0.35;
        cacheCtx.lineWidth = 2;
        cacheCtx.strokeRect(
          arena.offsetX - 3,
          arena.offsetY - 3,
          arenaPixelW + 6,
          arenaPixelH + 6
        );
        cacheCtx.globalAlpha = 1;
      }

      const { WALL } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;
      for (let row = 0; row < arena.rows; row += 1) {
        for (let col = 0; col < arena.cols; col += 1) {
          const tile = arena.grid[row][col];
          const x = arena.offsetX + col * tileSize;
          const y = arena.offsetY + row * tileSize;
          if (tile === WALL) {
            this.drawWallTile(cacheCtx, x, y, tileSize, row, col, arena, theme);
          } else {
            this.drawFloorTile(cacheCtx, x, y, tileSize, row, col, theme);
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

    setReducedEffects(reduced) {
      const next = Boolean(reduced);
      if (this.reducedEffects !== next) {
        this.reducedEffects = next;
        this.invalidateTerrainCache();
      }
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
      const theme = this.getLevelTheme(state);

      ctx.save();
      ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);

      ctx.fillStyle = this.config.PALETTE.BG_VOID;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Clip & apply screen shake only to the arena world (HUD stays locked and sharp)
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
        this.drawAtmosphere(ctx, state, theme);
        this.drawActiveObstacles(ctx, state.arena, state.obstacles, theme);
      } else {
        this.drawArena(ctx, state.arena, state.obstacles, theme);
      }

      this.drawObstacleEffects(ctx, state.obstacleEffects, state.arena);
      this.drawSafeZones(ctx, state.safeZones, state.elapsedTime);
      this.drawSwitches(ctx, state.switches, state.elapsedTime);
      this.drawGates(ctx, state.gates, state.elapsedTime);
      this.drawBombs(ctx, state.bombs, state.elapsedTime, state.safeZones);
      this.drawHazards(ctx, state.hazards, state.arena, state.elapsedTime);
      this.drawPlayer(ctx, state.player, state.elapsedTime, theme);
      this.drawChainArcs(ctx, state.chainArcs);
      this.drawExplosions(ctx, state.explosions, state.arena);
      this.drawLightFlashes(ctx, state.lightFlashes);
      this.drawParticles(ctx, state.particles);
      this.drawSecureEffects(ctx, state.secureEffects);
      this.drawDangerVignette(ctx, state);
      ctx.restore();

      this.drawHUD(ctx, state, theme);
      this.drawGuidedBanners(ctx, state, theme);

      if (state.isPaused()) {
        this.drawPauseOverlay(ctx, theme);
      }

      if (diagnostics && diagnostics.visible) {
        this.drawDiagnosticsOverlay(ctx, diagnostics);
      }

      ctx.restore();
    }

    drawAtmosphere(ctx, state, theme) {
      if (this.reducedEffects || this.reducedMotion || this.highContrast) {
        return;
      }

      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const t = state.elapsedTime || 0;

      // Subtle atmospheric ambient motes over chamber & arena
      ctx.save();
      ctx.fillStyle = theme.moteColor || 'rgba(125, 211, 252, 0.36)';
      const playH = LOGICAL_HEIGHT - HUD_HEIGHT;
      for (let i = 0; i < AMBIENT_MOTES.length; i += 1) {
        const m = AMBIENT_MOTES[i];
        const mx = (((m.u + m.speedX * t) % 1) + 1) % 1 * LOGICAL_WIDTH;
        const my = HUD_HEIGHT + (((m.v + m.speedY * t) % 1) + 1) % 1 * playH;
        const alpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.2 + m.phase));
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(mx, my, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawActiveObstacles(ctx, arena, obstacles, theme) {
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
          this.drawObstacleTile(ctx, x, y, tileSize, obs, theme);
        }
      }
    }

    drawArena(ctx, arena, obstacles = {}, theme = null) {
      const { WALL, OBSTACLE } = this.config.ARENA.TILE_TYPES;
      const tileSize = arena.tileSize;
      const activeTheme = theme || this.getLevelTheme({ currentLevelId: 1 });

      for (let row = 0; row < arena.rows; row += 1) {
        for (let col = 0; col < arena.cols; col += 1) {
          const tile = arena.grid[row][col];
          const x = arena.offsetX + col * tileSize;
          const y = arena.offsetY + row * tileSize;

          if (tile === WALL) {
            this.drawWallTile(ctx, x, y, tileSize, row, col, arena, activeTheme);
          } else if (tile === OBSTACLE) {
            const obstacle = obstacles ? obstacles[`${col},${row}`] : null;
            this.drawObstacleTile(ctx, x, y, tileSize, obstacle, activeTheme);
          } else {
            this.drawFloorTile(ctx, x, y, tileSize, row, col, activeTheme);
          }
        }
      }
    }

    drawFloorTile(ctx, x, y, size, row, col, theme = null) {
      const t = theme || this.getLevelTheme({ currentLevelId: 1 });
      const isAlt = (row + col) % 2 === 0;

      if (this.highContrast) {
        ctx.fillStyle = isAlt ? '#0f172a' : '#131d33';
        ctx.fillRect(x, y, size, size);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
        return;
      }

      ctx.fillStyle = isAlt ? t.floorA : t.floorB;
      ctx.fillRect(x, y, size, size);

      // Metallic bevel top-left highlight & recessed bottom-right edge
      ctx.fillStyle = t.floorBevel || 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x + 1, y + 1, size - 2, 2);
      ctx.fillRect(x + 1, y + 1, 2, size - 2);

      // Recessed center deck plate texture on alternating panels
      if ((row * 3 + col) % 4 === 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 9.5, y + 9.5, size - 19, size - 19);
      }

      // Panel seams
      ctx.strokeStyle = t.floorSeam;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

      // Micro glowing seam accent at intersections every 2 tiles
      if (row % 2 === 0 && col % 2 === 0) {
        ctx.fillStyle = t.accentSoft;
        ctx.fillRect(x + size - 3, y + size - 3, 5, 5);
      }

      // Corner metallic rivets
      ctx.fillStyle = t.floorBolt;
      const inset = 5;
      const rivet = 2;
      ctx.fillRect(x + inset, y + inset, rivet, rivet);
      ctx.fillRect(x + size - inset - rivet, y + inset, rivet, rivet);
      ctx.fillRect(x + inset, y + size - inset - rivet, rivet, rivet);
      ctx.fillRect(x + size - inset - rivet, y + size - inset - rivet, rivet, rivet);
    }

    drawWallTile(ctx, x, y, size, row, col, arena, theme = null) {
      const t = theme || this.getLevelTheme({ currentLevelId: 1 });

      if (this.highContrast) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y, size, size);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 3.5, y + 3.5, size - 7, size - 7);
        return;
      }

      // Deep armored base shadow
      ctx.fillStyle = t.wallShadow;
      ctx.fillRect(x, y, size, size);

      // Main chamfered bulkhead block
      ctx.fillStyle = t.wallBase;
      ctx.fillRect(x + 2, y + 2, size - 4, size - 6);

      // Top highlight cap (3D extrusion illusion)
      ctx.fillStyle = t.wallTop;
      ctx.fillRect(x + 2, y + 2, size - 4, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x + 3, y + 2, size - 6, 1.5);

      // Inner recessed armor plate
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 6.5, y + 10.5, size - 13, size - 18);

      const isCorner =
        (row === 0 || row === arena.rows - 1) &&
        (col === 0 || col === arena.cols - 1);
      const isInteriorWall =
        row > 0 && row < arena.rows - 1 && col > 0 && col < arena.cols - 1;

      // Glowing neon conduit bar along corners and interior pylons
      if (isCorner || isInteriorWall) {
        ctx.fillStyle = t.glow || t.accentSoft;
        ctx.fillRect(x + 6, y + size - 13, size - 12, 6);
        ctx.fillStyle = t.wallTrim || t.accent;
        ctx.fillRect(x + 7, y + size - 11.5, size - 14, 3);
      } else {
        // Subtle perimeter Vent Slits
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.fillRect(x + 9, y + size - 11, size - 18, 2);
      }

      // Precision bolts
      ctx.fillStyle = t.wallShadow;
      ctx.fillRect(x + 6, y + 10, 3, 3);
      ctx.fillRect(x + size - 9, y + 10, 3, 3);
    }

    drawObstacleTile(ctx, x, y, size, obstacle = null, theme = null) {
      const palette = this.config.PALETTE;
      const isDestructible = !obstacle || obstacle.destructible !== false;

      if (!isDestructible) {
        // Reinforced Carbon-Steel Titan Block (Indestructible)
        ctx.fillStyle = '#090f1d';
        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 4, y + 4, size - 8, 4);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 7.5, y + 7.5, size - 15, size - 15);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + size / 2 - 4, y + size / 2 - 4, 8, 8);
        return;
      }

      // Destructible Hazard Containment Crate
      ctx.fillStyle = '#291205';
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

      ctx.fillStyle = palette.OBSTACLE_BASE;
      ctx.fillRect(x + 4, y + 4, size - 8, size - 9);

      ctx.fillStyle = palette.OBSTACLE_TOP;
      ctx.fillRect(x + 4, y + 4, size - 8, 5);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.fillRect(x + 5, y + 4, size - 10, 1.5);

      // Metallic frame border + amber energy core X-brace
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 5.5, y + 5.5, size - 11, size - 12);

      ctx.strokeStyle = palette.OBSTACLE_STRIPE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 12);
      ctx.lineTo(x + size - 10, y + size - 11);
      ctx.moveTo(x + size - 10, y + 12);
      ctx.lineTo(x + 10, y + size - 11);
      ctx.stroke();

      // Core charge node
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x + size / 2 - 3, y + size / 2 - 3, 6, 6);

      // Cracks & armored HP pips for multi-durability crates
      if (obstacle && obstacle.maxHp > 1) {
        if (obstacle.hp < obstacle.maxHp) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.moveTo(x + size * 0.5, y + 8);
          ctx.lineTo(x + size * 0.42, y + size * 0.48);
          ctx.lineTo(x + size * 0.58, y + size * 0.65);
          ctx.lineTo(x + size * 0.47, y + size - 10);
          ctx.stroke();
        }

        const pipW = 7;
        const gap = 3;
        const totalW = obstacle.maxHp * pipW + (obstacle.maxHp - 1) * gap;
        const startX = x + (size - totalW) / 2;
        for (let p = 0; p < obstacle.maxHp; p += 1) {
          ctx.fillStyle = p < obstacle.hp ? '#fde047' : '#291205';
          ctx.fillRect(startX + p * (pipW + gap), y + size - 8, pipW, 3);
        }
      }
    }

    drawSafeZones(ctx, safeZones, elapsedTime = 0) {
      const palette = this.config.PALETTE;
      const pulse =
        this.reducedMotion || this.reducedEffects
          ? 0.6
          : 0.5 + 0.5 * Math.sin(elapsedTime * 3.4);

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

        // Ambient soft pad glow
        if (!isInactive && !this.highContrast && !this.reducedEffects) {
          ctx.fillStyle = isRejecting
            ? 'rgba(239, 68, 68, 0.25)'
            : isOccupied
              ? 'rgba(34, 197, 94, 0.28)'
              : `rgba(34, 197, 94, ${(0.1 + pulse * 0.12).toFixed(2)})`;
          ctx.fillRect(zone.x + 1, zone.y + 1, zone.width - 2, zone.height - 2);
        }

        if (isInactive) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(148, 163, 184, 0.28)'
            : 'rgba(15, 23, 42, 0.68)';
        } else if (isRejecting) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(255, 42, 85, 0.48)'
            : 'rgba(239, 68, 68, 0.28)';
        } else if (isOccupied) {
          ctx.fillStyle = this.highContrast
            ? 'rgba(0, 255, 136, 0.44)'
            : 'rgba(22, 163, 74, 0.36)';
        } else {
          ctx.fillStyle = this.highContrast
            ? 'rgba(0, 255, 136, 0.26)'
            : 'rgba(15, 34, 29, 0.72)';
        }
        drawRoundedRectPath(ctx, left, top, boxW, boxH, 5);
        ctx.fill();

        // Inner circular containment ring when active & vacant
        if (!isInactive && !isOccupied && !this.highContrast) {
          ctx.save();
          ctx.strokeStyle = isRejecting
            ? 'rgba(248, 113, 113, 0.6)'
            : `rgba(74, 222, 128, ${(0.28 + pulse * 0.35).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(zone.centerX, zone.centerY, boxW * 0.33, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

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
                ? '#4ade80'
                : palette.SAFE_ZONE_BORDER;
        }
        ctx.lineWidth = this.highContrast ? 3 : 2;
        drawRoundedRectPath(ctx, left + 1, top + 1, boxW - 2, boxH - 2, 4);
        ctx.stroke();

        if (this.highContrast && !isInactive) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.strokeRect(left + 4, top + 4, boxW - 8, boxH - 8);
        }
        ctx.restore();

        // Corner containment clamps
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
        const bLen = this.highContrast ? 8 : 7;
        ctx.fillRect(left, top, bLen, 2.5);
        ctx.fillRect(left, top, 2.5, bLen);
        ctx.fillRect(left + boxW - bLen, top, bLen, 2.5);
        ctx.fillRect(left + boxW - 2.5, top, 2.5, bLen);
        ctx.fillRect(left, top + boxH - 2.5, bLen, 2.5);
        ctx.fillRect(left, top + boxH - bLen, 2.5, bLen);
        ctx.fillRect(left + boxW - bLen, top + boxH - 2.5, bLen, 2.5);
        ctx.fillRect(left + boxW - 2.5, top + boxH - bLen, 2.5, bLen);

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
                : '#bbf7d0';

          let text = 'SAFE';
          if (isInactive) {
            text = 'OFF';
          } else if (zone.acceptedBombIds && zone.acceptedBombIds.length === 1) {
            text = zone.acceptedBombIds[0];
          }
          ctx.fillText(text, zone.centerX, zone.centerY + 0.5);
        }
      }
    }

    drawSwitches(ctx, switches, elapsedTime = 0) {
      const palette = this.config.PALETTE;
      const pulse = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedTime * 5);

      for (let i = 0; i < switches.length; i += 1) {
        const sw = switches[i];
        const pad = 8;
        const cx = sw.x + sw.width / 2;
        const cy = sw.y + sw.height / 2;
        const boxW = sw.width - pad * 2;
        const boxH = sw.height - pad * 2;

        // Recessed industrial switch dock
        ctx.fillStyle = '#090e18';
        drawRoundedRectPath(ctx, sw.x + pad - 1, sw.y + pad - 1, boxW + 2, boxH + 2, 5);
        ctx.fill();

        ctx.fillStyle = palette.SWITCH_BASE;
        drawRoundedRectPath(ctx, sw.x + pad, sw.y + pad, boxW, boxH, 4);
        ctx.fill();

        ctx.strokeStyle = sw.activated ? palette.SWITCH_ON : palette.SWITCH_OFF;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (sw.activated && !this.reducedEffects && !this.highContrast) {
          ctx.fillStyle = `rgba(56, 189, 248, ${(0.18 + pulse * 0.22).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx, cy - 1, 12, 0, Math.PI * 2);
          ctx.fill();
        }

        // Core holographic node
        ctx.fillStyle = sw.activated ? '#38bdf8' : '#475569';
        ctx.beginPath();
        ctx.arc(cx, cy - 1, 7.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = sw.activated ? '#e0f2fe' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(cx, cy - 1, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = sw.activated ? '#bae6fd' : '#cbd5e1';
        ctx.fillText(sw.id, cx, sw.y + sw.height - 10);
      }
    }

    drawGates(ctx, gates, elapsedTime = 0) {
      const palette = this.config.PALETTE;
      const beamFlicker =
        this.reducedMotion || this.reducedEffects
          ? 0.85
          : 0.72 + 0.28 * Math.sin(elapsedTime * 16);

      for (let i = 0; i < gates.length; i += 1) {
        const gate = gates[i];
        if (gate.isOpen) {
          // Safe green threshold deck + retracted emitters
          ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
          ctx.fillRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);
          ctx.fillStyle = '#0f2922';
          ctx.fillRect(gate.x + 2, gate.y + 4, 6, gate.height - 8);
          ctx.fillRect(gate.x + gate.width - 8, gate.y + 4, 6, gate.height - 8);
          ctx.fillStyle = palette.GATE_OPEN;
          ctx.fillRect(gate.x + 3, gate.y + 6, 3, gate.height - 12);
          ctx.fillRect(gate.x + gate.width - 6, gate.y + 6, 3, gate.height - 12);
        } else {
          // Emitter pylons left & right
          ctx.fillStyle = '#1f0b10';
          drawRoundedRectPath(ctx, gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6, 4);
          ctx.fill();

          ctx.fillStyle = '#3f151d';
          ctx.fillRect(gate.x + 3, gate.y + 5, 6, gate.height - 10);
          ctx.fillRect(gate.x + gate.width - 9, gate.y + 5, 6, gate.height - 10);

          // Glowing laser barrier beams
          ctx.save();
          ctx.globalAlpha = beamFlicker;
          ctx.fillStyle = palette.GATE_CLOSED;
          ctx.fillRect(gate.x + 7, gate.y + 13, gate.width - 14, 4);
          ctx.fillRect(gate.x + 7, gate.y + gate.height - 17, gate.width - 14, 4);
          ctx.fillStyle = '#fecaca';
          ctx.fillRect(gate.x + 8, gate.y + 14.5, gate.width - 16, 1.5);
          ctx.fillRect(gate.x + 8, gate.y + gate.height - 15.5, gate.width - 16, 1.5);
          ctx.restore();

          ctx.strokeStyle = palette.GATE_CLOSED;
          ctx.lineWidth = 2;
          drawRoundedRectPath(ctx, gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8, 4);
          ctx.stroke();

          ctx.font = 'bold 10px "Courier New", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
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

        // Pulsing danger halo as detonation approaches
        if (isCritical || isWarning) {
          const pulseSpeed = isCritical ? 18 : 8;
          const pulse = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedTime * pulseSpeed);
          const haloRadius = radius + 4 + pulse * (isCritical ? 8 : 4);
          ctx.fillStyle = isCritical
            ? `rgba(239, 68, 68, ${(0.24 + pulse * 0.3).toFixed(2)})`
            : `rgba(251, 146, 60, ${(0.15 + pulse * 0.18).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bomb.x, bomb.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          if (isCritical) {
            const tickDist = radius + 8;
            ctx.fillStyle = palette.BOMB_FUSE_URGENT;
            ctx.fillRect(bomb.x - 1.5, bomb.y - tickDist - 3, 3, 4);
            ctx.fillRect(bomb.x - 1.5, bomb.y + tickDist - 1, 3, 4);
            ctx.fillRect(bomb.x - tickDist - 3, bomb.y - 1.5, 4, 3);
            ctx.fillRect(bomb.x + tickDist - 1, bomb.y - 1.5, 4, 3);
          }
        }

        // Ground shadow
        ctx.fillStyle = palette.PLAYER_SHADOW;
        ctx.beginPath();
        ctx.ellipse(bomb.x, bomb.y + radius + 1, radius * 0.9, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Metallic spherical casing with 3D specular highlight
        if (this.highContrast) {
          ctx.fillStyle = '#020617';
        } else {
          const sphereGrad = ctx.createRadialGradient(
            bomb.x - radius * 0.34,
            bomb.y - radius * 0.34,
            radius * 0.12,
            bomb.x,
            bomb.y,
            radius
          );
          sphereGrad.addColorStop(0, '#475569');
          sphereGrad.addColorStop(0.45, '#1e293b');
          sphereGrad.addColorStop(1, '#090d16');
          ctx.fillStyle = sphereGrad;
        }
        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Equatorial metallic seam & side bolts
        if (!this.highContrast) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bomb.x - radius + 2, bomb.y);
          ctx.lineTo(bomb.x + radius - 2, bomb.y);
          ctx.stroke();
        }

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

        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, radius, 0, Math.PI * 2);
        if (this.highContrast) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4.5;
          ctx.stroke();
        }
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = this.highContrast ? 3 : isCritical ? 3.2 : 2.5;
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
          ctx.arc(bomb.x, bomb.y, radius + 3, startAngle, endAngle);
          ctx.stroke();
        }

        // Top machined fuse cap & animated spark
        ctx.fillStyle = this.highContrast ? '#e2e8f0' : '#64748b';
        ctx.fillRect(bomb.x - 3.5, bomb.y - radius - 4, 7, 5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bomb.x - 2, bomb.y - radius - 4, 4, 1.5);

        if (!bomb.secured && bomb.fuseActive) {
          const sparkFlicker = this.reducedMotion
            ? 2.6
            : 2.4 + 1.3 * Math.sin(elapsedTime * (isCritical ? 26 : 14));
          ctx.fillStyle = this.highContrast
            ? '#ffff00'
            : isCritical
              ? '#fecaca'
              : isWarning
                ? palette.BOMB_FUSE_WARN
                : '#fef08a';
          ctx.beginPath();
          ctx.arc(bomb.x + 3.5, bomb.y - radius - 5.5, sparkFlicker, 0, Math.PI * 2);
          ctx.fill();
        }

        // Inner dark core badge for crisp readable digital timer
        if (!this.highContrast) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
          ctx.beginPath();
          ctx.arc(bomb.x, bomb.y, radius * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }

        const bombNumPx = this.scaleFontSize(this.highContrast ? 12 : 11, 14);
        ctx.font = `bold ${bombNumPx}px "Courier New", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (bomb.secured) {
          ctx.fillStyle = this.highContrast ? '#00ff88' : '#4ade80';
          ctx.fillText('OK', bomb.x, bomb.y + 0.5);
        } else if (!bomb.fuseActive) {
          ctx.fillStyle = this.highContrast ? '#00ffff' : palette.BOMB_FUSE_INACTIVE;
          ctx.fillText(`${Math.ceil(bomb.fuseRemaining)}`, bomb.x, bomb.y + 0.5);
        } else {
          ctx.fillStyle = this.highContrast
            ? '#ffffff'
            : isCritical
              ? '#ffffff'
              : isWarning
                ? palette.BOMB_FUSE_WARN
                : '#fef08a';
          ctx.fillText(`${Math.ceil(bomb.fuseRemaining)}`, bomb.x, bomb.y + 0.5);
        }

        // Designated bomb ID badge when level uses target-specific safe zones
        if (hasDesignatedZones && !bomb.secured) {
          ctx.font = 'bold 8px "Courier New", monospace';
          ctx.fillStyle = '#090d14';
          drawRoundedRectPath(ctx, bomb.x - 10, bomb.y + radius - 3, 20, 10, 3);
          ctx.fill();
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(bomb.id, bomb.x, bomb.y + radius + 2.5);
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
          const spread = 6 + progress * 18;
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
            ctx.fillRect(ox, oy, 6 * (1 - progress * 0.4), 6 * (1 - progress * 0.4));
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
          ctx.arc(effect.x, effect.y, 16 + progress * 24, 0, Math.PI * 2);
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

    drawChainArcs(ctx, chainArcs) {
      if (!chainArcs || chainArcs.length === 0) {
        return;
      }

      ctx.save();
      if (!this.reducedEffects && !this.highContrast) {
        ctx.globalCompositeOperation = 'lighter';
      }

      for (let i = 0; i < chainArcs.length; i += 1) {
        const arc = chainArcs[i];
        const pts = arc.points;
        if (!pts || pts.length < 2) {
          continue;
        }
        const progress = Math.max(0, Math.min(1, arc.elapsed / arc.life));
        const alpha = Math.max(0, 1 - progress);

        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = arc.color || '#38bdf8';
        ctx.lineWidth = 5 * (1 - progress * 0.5);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k += 1) {
          ctx.lineTo(pts[k].x, pts[k].y);
        }
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      ctx.restore();
    }

    drawLightFlashes(ctx, lightFlashes) {
      if (!lightFlashes || lightFlashes.length === 0 || this.reducedEffects || this.highContrast) {
        return;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lightFlashes.length; i += 1) {
        const light = lightFlashes[i];
        const progress = Math.max(0, Math.min(1, light.elapsed / light.life));
        const alpha = (1 - progress) * 0.42;
        if (alpha <= 0.01) {
          continue;
        }
        const r = light.radius * (0.7 + progress * 0.5);
        const grad = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, r);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.35, light.color || '#fb923c');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawParticles(ctx, particles) {
      if (!particles || particles.length === 0) {
        return;
      }

      ctx.save();
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const ratio = 1 - p.elapsed / p.life;
        const alpha = ratio * (typeof p.alpha === 'number' ? p.alpha : 1);
        if (alpha <= 0) {
          continue;
        }

        if (p.glow && !this.reducedEffects && !this.highContrast) {
          ctx.globalCompositeOperation = 'lighter';
        } else {
          ctx.globalCompositeOperation = 'source-over';
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'smoke') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.7 + (1 - ratio) * 0.65), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'spark') {
          ctx.fillRect(p.x - p.size * 0.65, p.y - 1.1, p.size * 1.3, 2.2);
        } else if (p.shape === 'circle') {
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
        const scale =
          progress < 0.22
            ? 0.52 + (progress / 0.22) * 0.48
            : 1 - (progress - 0.22) * 0.22;

        const originX = arena.offsetX + explosion.originCol * tileSize + tileSize / 2;
        const originY = arena.offsetY + explosion.originRow * tileSize + tileSize / 2;

        ctx.save();

        // Outer neon shockwave & secondary ripple
        ctx.globalAlpha = Math.max(0, 0.82 * (1 - progress));
        ctx.strokeStyle = explosion.chainDepth > 0 ? '#38bdf8' : palette.EXPLOSION_CORE;
        ctx.lineWidth = Math.max(1.5, 4 * (1 - progress * 0.6));
        ctx.beginPath();
        ctx.arc(originX, originY, tileSize * (0.38 + progress * 1.6), 0, Math.PI * 2);
        ctx.stroke();

        if (!this.reducedEffects && progress < 0.55) {
          ctx.globalAlpha = Math.max(0, 0.45 * (1 - progress / 0.55));
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(originX, originY, tileSize * (0.2 + progress * 2.1), 0, Math.PI * 2);
          ctx.stroke();
        }

        // Layered plasma blast cells
        for (let c = 0; c < explosion.cells.length; c += 1) {
          const cell = explosion.cells[c];
          const cx = arena.offsetX + cell.col * tileSize + tileSize / 2;
          const cy = arena.offsetY + cell.row * tileSize + tileSize / 2;
          const outerSize = tileSize * 0.92 * scale;
          const innerSize = tileSize * 0.64 * scale;
          const coreSize = tileSize * 0.34 * scale;

          ctx.globalAlpha = fade * 0.86;
          ctx.fillStyle = palette.EXPLOSION_OUTER;
          drawRoundedRectPath(
            ctx,
            cx - outerSize / 2,
            cy - outerSize / 2,
            outerSize,
            outerSize,
            8
          );
          ctx.fill();

          if (!this.reducedEffects && !this.highContrast) {
            ctx.globalCompositeOperation = 'lighter';
          }

          ctx.globalAlpha = fade * 0.92;
          ctx.fillStyle = palette.EXPLOSION_INNER;
          drawRoundedRectPath(
            ctx,
            cx - innerSize / 2,
            cy - innerSize / 2,
            innerSize,
            innerSize,
            6
          );
          ctx.fill();

          if (progress < 0.72) {
            ctx.globalAlpha = fade;
            ctx.fillStyle = palette.EXPLOSION_CORE;
            drawRoundedRectPath(
              ctx,
              cx - coreSize / 2,
              cy - coreSize / 2,
              coreSize,
              coreSize,
              4
            );
            ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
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

        // Next-cell telegraph warning before moving or shocking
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
            : `rgba(249, 115, 22, ${(0.16 + pulse * 0.22).toFixed(2)})`;
          drawRoundedRectPath(ctx, tx + 4, ty + 4, tileSize - 8, tileSize - 8, 5);
          ctx.fill();
          ctx.strokeStyle = this.highContrast ? '#ffffff' : palette.HAZARD_TELEGRAPH;
          ctx.lineWidth = this.highContrast ? 3 : 2;
          ctx.setLineDash([5, 3]);
          ctx.stroke();
          ctx.restore();

          const tcx = tx + tileSize / 2;
          const tcy = ty + tileSize / 2;
          ctx.fillStyle = this.highContrast ? '#ffff00' : palette.HAZARD_CORE;
          ctx.font = `bold ${this.scaleFontSize(12, 14)}px "Courier New", monospace`;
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
          ctx.save();
          ctx.globalAlpha = this.highContrast ? 0.92 : 0.72;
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

        // Hover emitter aura
        if (!this.reducedEffects && !this.highContrast) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
          ctx.beginPath();
          ctx.arc(hazard.x, hazard.y, r + 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Armored patrol drone diamond chassis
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

        // Spinning radar sweep ring & core beacon
        const angle = this.reducedMotion ? 0 : elapsedTime * 5.5;
        if (!this.highContrast) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(hazard.x, hazard.y, r * 0.56, angle, angle + Math.PI * 0.75);
          ctx.stroke();
        }

        ctx.fillStyle = this.highContrast ? '#ffff00' : palette.HAZARD_CORE;
        ctx.beginPath();
        ctx.arc(
          hazard.x + Math.cos(angle) * 2.5,
          hazard.y + Math.sin(angle) * 2.5,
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

    drawPlayer(ctx, player, elapsedTime = 0, theme = null) {
      const palette = this.config.PALETTE;
      const t = theme || this.getLevelTheme({ currentLevelId: 1 });
      const size = player.size;
      const half = size / 2;
      const bob =
        player.alive && !this.reducedMotion && !player.isMoving
          ? Math.sin(elapsedTime * 5) * 1.1
          : 0;
      const py = player.y + bob;
      const left = player.x - half;
      const top = py - half;

      // Ground shadow
      ctx.fillStyle = palette.PLAYER_SHADOW;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + half, half * 0.85, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle directional headlight beam in front of operator
      if (player.alive && !this.reducedEffects && !this.highContrast) {
        let dirAngle = 0;
        if (player.facing === 'up') {
          dirAngle = -Math.PI / 2;
        } else if (player.facing === 'down') {
          dirAngle = Math.PI / 2;
        } else if (player.facing === 'left') {
          dirAngle = Math.PI;
        }
        const beamLen = 34;
        const spread = 0.42;
        ctx.save();
        const beamGrad = ctx.createRadialGradient(
          player.x,
          py,
          4,
          player.x + Math.cos(dirAngle) * beamLen * 0.7,
          py + Math.sin(dirAngle) * beamLen * 0.7,
          beamLen
        );
        beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
        beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(player.x, py);
        ctx.arc(player.x, py, beamLen, dirAngle - spread, dirAngle + spread);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (!player.alive) {
        ctx.fillStyle = palette.PLAYER_DEAD;
        drawRoundedRectPath(ctx, left - 2, top - 2, size + 4, size + 4, 7);
        ctx.fill();
        ctx.fillStyle = '#450a0a';
        drawRoundedRectPath(ctx, left + 2, top + 2, size - 4, size - 4, 5);
        ctx.fill();

        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(left + 7, top + 7);
        ctx.lineTo(left + size - 7, top + size - 7);
        ctx.moveTo(left + size - 7, top + 7);
        ctx.lineTo(left + 7, top + size - 7);
        ctx.stroke();
        return;
      }

      // Outer thruster / shield rim
      ctx.fillStyle = this.highContrast ? '#ffffff' : palette.PLAYER_OUTLINE;
      drawRoundedRectPath(ctx, left - 2, top - 2, size + 4, size + 4, 8);
      ctx.fill();

      // Brushed alloy shoulder pauldrons
      ctx.fillStyle = this.highContrast ? '#e2e8f0' : '#cbd5e1';
      drawRoundedRectPath(ctx, left, top + 2, size, size - 4, 6);
      ctx.fill();

      // Central cybernetic torso chassis
      if (this.highContrast) {
        ctx.fillStyle = '#0ea5e9';
      } else {
        const bodyGrad = ctx.createLinearGradient(left, top, left + size, top + size);
        bodyGrad.addColorStop(0, '#38bdf8');
        bodyGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = bodyGrad;
      }
      drawRoundedRectPath(ctx, left + 4, top, size - 8, size, 5);
      ctx.fill();

      // Glowing directional visor & armored helmet crest
      ctx.fillStyle = '#090d16';
      const visorW = 14;
      const visorH = 7;
      if (player.facing === 'up') {
        ctx.fillRect(player.x - visorW / 2 - 1, top + 2, visorW + 2, visorH);
        ctx.fillStyle = palette.PLAYER_VISOR;
        ctx.fillRect(player.x - visorW / 2, top + 3, visorW, visorH - 2);
      } else if (player.facing === 'down') {
        ctx.fillRect(player.x - visorW / 2 - 1, top + size - 9, visorW + 2, visorH);
        ctx.fillStyle = palette.PLAYER_VISOR;
        ctx.fillRect(player.x - visorW / 2, top + size - 8, visorW, visorH - 2);
      } else if (player.facing === 'left') {
        ctx.fillRect(left + 2, py - visorW / 2 - 1, visorH, visorW + 2);
        ctx.fillStyle = palette.PLAYER_VISOR;
        ctx.fillRect(left + 3, py - visorW / 2, visorH - 2, visorW);
      } else {
        ctx.fillRect(left + size - 9, py - visorW / 2 - 1, visorH, visorW + 2);
        ctx.fillStyle = palette.PLAYER_VISOR;
        ctx.fillRect(left + size - 8, py - visorW / 2, visorH - 2, visorW);
      }

      // Chest reactor core LED
      ctx.fillStyle = t.accent || '#38bdf8';
      ctx.beginPath();
      ctx.arc(player.x, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(player.x, py, 2, 0, Math.PI * 2);
      ctx.fill();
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

    drawHUD(ctx, state, theme = null) {
      const { LOGICAL_WIDTH, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const level = state.currentLevelConfig;
      const t = theme || this.getLevelTheme(state);

      if (this.highContrast) {
        ctx.fillStyle = '#050810';
        ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
      } else {
        const hudGrad = ctx.createLinearGradient(0, 0, 0, HUD_HEIGHT);
        hudGrad.addColorStop(0, '#0c1322');
        hudGrad.addColorStop(1, '#070b14');
        ctx.fillStyle = hudGrad;
        ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
      }

      // Sector neon trim bar along HUD bottom divider
      ctx.fillStyle = this.highContrast ? palette.HUD_BORDER : t.accent;
      ctx.fillRect(0, HUD_HEIGHT - 2, LOGICAL_WIDTH, 2);

      // Left module: Score & Combo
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

      // Vertical separator
      ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.fillRect(118, 10, 1, HUD_HEIGHT - 20);

      // Left-Center: Objective Counter, Energy Bar & Resource Budget
      const securedBombs = state.getSecuredCount();
      const totalBombs = state.getTotalBombs();
      const movesLeft = Math.max(0, state.limits.maxMoves - state.movesUsed);
      const pushesLeft = Math.max(0, state.limits.maxPushes - state.pushesUsed);
      const progressRatio = totalBombs > 0 ? Math.min(1, securedBombs / totalBombs) : 0;

      const statPx = this.scaleFontSize(11, 13);
      ctx.font = `bold ${statPx}px "Courier New", monospace`;
      ctx.fillStyle =
        securedBombs === totalBombs ? palette.ACCENT_GREEN : palette.HUD_VALUE;
      ctx.fillText(`SECURED ${securedBombs}/${totalBombs}`, 128, 9);

      const hudBarX = 222;
      const hudBarY = 12;
      const hudBarW = 54;
      const hudBarH = 7;
      ctx.fillStyle = '#1e293b';
      drawRoundedRectPath(ctx, hudBarX, hudBarY, hudBarW, hudBarH, 3);
      ctx.fill();
      if (progressRatio > 0) {
        ctx.fillStyle =
          securedBombs === totalBombs ? palette.ACCENT_GREEN : t.accent || palette.ACCENT_CYAN;
        drawRoundedRectPath(
          ctx,
          hudBarX,
          hudBarY,
          Math.max(4, Math.round(hudBarW * progressRatio)),
          hudBarH,
          3
        );
        ctx.fill();
      }

      ctx.fillStyle =
        movesLeft <= Math.ceil(state.limits.maxMoves * 0.1)
          ? palette.HUD_TIME_CRITICAL
          : movesLeft <= Math.ceil(state.limits.maxMoves * 0.25)
            ? palette.HUD_TIME_WARN
            : palette.HUD_VALUE;
      ctx.fillText(`MOVES   ${movesLeft}/${state.limits.maxMoves}`, 128, 26);

      ctx.fillStyle =
        pushesLeft <= Math.ceil(state.limits.maxPushes * 0.1)
          ? palette.HUD_TIME_CRITICAL
          : pushesLeft <= Math.ceil(state.limits.maxPushes * 0.25)
            ? palette.HUD_TIME_WARN
            : this.highContrast
              ? '#e2e8f0'
              : palette.HUD_LABEL;
      ctx.fillText(`PUSHES  ${pushesLeft}/${state.limits.maxPushes}`, 128, 44);

      // Center: Level Title, All Bomb Telemetry Pills & Controls Hint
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

          ctx.fillStyle = '#090f1d';
          drawRoundedRectPath(ctx, px, pillY, pillW, pillH, 4);
          ctx.fill();
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1.25;
          ctx.stroke();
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

      // Vertical separator before timer
      ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.fillRect(LOGICAL_WIDTH - 108, 10, 1, HUD_HEIGHT - 20);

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

    drawGuidedBanners(ctx, state, theme = null) {
      const level = state.currentLevelConfig;
      const arena = state.arena;
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const t = theme || this.getLevelTheme(state);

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
        const topH = Math.min(68, topMargin - 16);
        const topY = HUD_HEIGHT + Math.floor((topMargin - topH) / 2);

        ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
        drawRoundedRectPath(ctx, panelX, topY, panelW, topH, 8);
        ctx.fill();
        ctx.strokeStyle = isComplete ? palette.ACCENT_GREEN : t.accent || palette.HUD_BORDER;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.font = `bold ${this.scaleFontSize(12, 14)}px "Courier New", monospace`;
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : t.accent || palette.ACCENT_CYAN;
        ctx.fillText(level.objective.title, panelX + 14, topY + 10);

        ctx.font = `${this.scaleFontSize(13, 15)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = palette.HUD_VALUE;
        ctx.fillText(level.objective.text, panelX + 14, topY + 30);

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
        drawRoundedRectPath(ctx, barX, barY, barW, barH, 4);
        ctx.fill();
        if (progressRatio > 0) {
          ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : t.accent || palette.ACCENT_CYAN;
          drawRoundedRectPath(ctx, barX, barY, Math.max(6, Math.round(barW * progressRatio)), barH, 4);
          ctx.fill();
        }
      } else {
        const pct = Math.round(progressRatio * 100);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `bold ${this.scaleFontSize(11, 13)}px "Courier New", monospace`;
        ctx.fillStyle = isComplete ? palette.ACCENT_GREEN : t.accent || palette.ACCENT_CYAN;
        ctx.fillText(
          `${level.objective.title}: ${level.objective.text}  [${secured}/${total} • ${pct}%]`,
          LOGICAL_WIDTH / 2,
          HUD_HEIGHT + topMargin / 2
        );
      }

      if (bottomMargin >= 64) {
        const botH = Math.min(68, bottomMargin - 16);
        const botY = arenaBottom + Math.floor((bottomMargin - botH) / 2);

        ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
        drawRoundedRectPath(ctx, panelX, botY, panelW, botH, 8);
        ctx.fill();
        ctx.strokeStyle = palette.HUD_BORDER;
        ctx.lineWidth = 1.5;
        ctx.stroke();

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

    drawPauseOverlay(ctx, theme = null) {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, HUD_HEIGHT } = this.config.CANVAS;
      const palette = this.config.PALETTE;
      const arenaHeight = LOGICAL_HEIGHT - HUD_HEIGHT;
      const t = theme || this.getLevelTheme({ currentLevelId: 1 });

      ctx.fillStyle = palette.OVERLAY_PAUSE_BG;
      ctx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, arenaHeight);

      const boxW = 396;
      const boxH = 158;
      const boxX = (LOGICAL_WIDTH - boxW) / 2;
      const boxY = HUD_HEIGHT + (arenaHeight - boxH) / 2;

      ctx.fillStyle = 'rgba(11, 18, 32, 0.96)';
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();

      ctx.strokeStyle = t.accent || palette.ACCENT_AMBER;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = 'bold 28px "Courier New", monospace';
      ctx.fillStyle = palette.ACCENT_AMBER;
      ctx.fillText('PAUSED', LOGICAL_WIDTH / 2, boxY + 40);

      ctx.font = '14px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_VALUE;
      ctx.fillText('Press P or Space to Resume', LOGICAL_WIDTH / 2, boxY + 80);

      ctx.font = '13px "Courier New", monospace';
      ctx.fillStyle = palette.HUD_LABEL;
      ctx.fillText('Press R to Restart  •  Esc for Title', LOGICAL_WIDTH / 2, boxY + 114);
    }

    drawDiagnosticsOverlay(ctx, d) {
      const boxW = 246;
      const boxH = 82;
      const boxX = this.config.CANVAS.LOGICAL_WIDTH - boxW - 10;
      const boxY = this.config.CANVAS.HUD_HEIGHT + 8;

      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.stroke();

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
