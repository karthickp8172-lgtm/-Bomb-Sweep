(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function createShakeState() {
    return {
      intensity: 0,
      remaining: 0,
      duration: 0,
      offsetX: 0,
      offsetY: 0,
    };
  }

  function triggerShake(state, config, intensity, duration, options = {}) {
    if (options.reducedMotion || !state.screenShake) {
      return false;
    }

    const effectsCfg = config.EFFECTS || {};
    const mult =
      typeof effectsCfg.SHAKE_INTENSITY_MULTIPLIER === 'number'
        ? effectsCfg.SHAKE_INTENSITY_MULTIPLIER
        : 1.0;
    const maxPx = effectsCfg.MAX_SHAKE_PX || 10;

    const scaled = Math.min(maxPx, Math.max(0, intensity * mult));
    if (scaled <= 0 || duration <= 0) {
      return false;
    }

    state.screenShake.intensity = Math.max(state.screenShake.intensity, scaled);
    state.screenShake.duration = Math.max(state.screenShake.duration, duration);
    state.screenShake.remaining = Math.max(state.screenShake.remaining, duration);
    return true;
  }

  function pushParticles(state, config, newParticles) {
    if (!Array.isArray(state.particles) || newParticles.length === 0) {
      return;
    }
    const maxParticles = (config.EFFECTS && config.EFFECTS.MAX_PARTICLES) || 120;
    for (let i = 0; i < newParticles.length; i += 1) {
      if (state.particles.length >= maxParticles) {
        state.particles.shift();
      }
      state.particles.push(newParticles[i]);
    }
  }

  function spawnExplosionParticles(state, config, arena, explosion, options = {}) {
    if (!explosion || !arena) {
      return;
    }
    const reduced = Boolean(options.reducedMotion);
    const tileSize = arena.tileSize;
    const perCell = reduced ? 1 : 4;
    const batch = [];
    const colors = ['#fef08a', '#f97316', '#ef4444', '#fb923c'];

    for (let c = 0; c < explosion.cells.length; c += 1) {
      const cell = explosion.cells[c];
      const cx = arena.offsetX + cell.col * tileSize + tileSize / 2;
      const cy = arena.offsetY + cell.row * tileSize + tileSize / 2;

      for (let p = 0; p < perCell; p += 1) {
        const angle = (Math.PI * 2 * (p + Math.random())) / perCell;
        const speed = reduced ? 28 : 55 + Math.random() * 95;
        batch.push({
          x: cx + (Math.random() - 0.5) * 10,
          y: cy + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 3.2,
          size: reduced ? 3 : 3 + Math.random() * 3,
          color: colors[(c + p) % colors.length],
          elapsed: 0,
          life: reduced ? 0.25 : 0.35 + Math.random() * 0.25,
          shape: 'square',
        });
      }
    }

    pushParticles(state, config, batch);
  }

  function spawnObstacleParticles(state, config, arena, col, row, isDestroyed, options = {}) {
    if (!arena) {
      return;
    }
    const reduced = Boolean(options.reducedMotion);
    const count = reduced ? 2 : isDestroyed ? 10 : 5;
    const cx = arena.offsetX + col * arena.tileSize + arena.tileSize / 2;
    const cy = arena.offsetY + row * arena.tileSize + arena.tileSize / 2;
    const colors = isDestroyed
      ? ['#d97706', '#b45309', '#f59e0b', '#78350f']
      : ['#fef08a', '#f59e0b'];
    const batch = [];

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 40 + Math.random() * (isDestroyed ? 85 : 50);
      batch.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: 4.0,
        size: isDestroyed ? 4 + Math.random() * 2 : 2.5,
        color: colors[i % colors.length],
        elapsed: 0,
        life: 0.3 + Math.random() * 0.2,
        shape: 'square',
      });
    }

    pushParticles(state, config, batch);
  }

  function spawnSecuredParticles(state, config, x, y, options = {}) {
    const reduced = Boolean(options.reducedMotion);
    const count = reduced ? 3 : 10;
    const colors = ['#4ade80', '#22c55e', '#bbf7d0', '#38bdf8'];
    const batch = [];

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = reduced ? 24 : 38 + Math.random() * 52;
      batch.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        drag: 2.5,
        size: 3 + Math.random() * 2,
        color: colors[i % colors.length],
        elapsed: 0,
        life: 0.45 + Math.random() * 0.2,
        shape: 'circle',
      });
    }

    pushParticles(state, config, batch);
  }

  function update(state, config, dt, options = {}) {
    if (dt <= 0) {
      return;
    }

    if (state.screenShake) {
      if (options.reducedMotion || state.screenShake.remaining <= 0) {
        state.screenShake.remaining = 0;
        state.screenShake.intensity = 0;
        state.screenShake.offsetX = 0;
        state.screenShake.offsetY = 0;
      } else {
        state.screenShake.remaining = Math.max(0, state.screenShake.remaining - dt);
        const ratio =
          state.screenShake.duration > 0
            ? state.screenShake.remaining / state.screenShake.duration
            : 0;
        const mag = state.screenShake.intensity * ratio;
        state.screenShake.offsetX = (Math.random() * 2 - 1) * mag;
        state.screenShake.offsetY = (Math.random() * 2 - 1) * mag;
      }
    }

    if (Array.isArray(state.particles) && state.particles.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < state.particles.length; i += 1) {
        const p = state.particles[i];
        p.elapsed += dt;
        if (p.elapsed >= p.life) {
          continue;
        }
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        state.particles[writeIdx] = p;
        writeIdx += 1;
      }
      state.particles.length = writeIdx;
    }
  }

  function spawnVictoryFireworks(state, config, arena, options = {}) {
    const reduced = Boolean(options.reducedMotion);
    const canvasCfg = config.CANVAS || { LOGICAL_WIDTH: 960, LOGICAL_HEIGHT: 640, HUD_HEIGHT: 64 };
    const areaLeft = arena ? arena.offsetX : 80;
    const areaTop = arena ? arena.offsetY : canvasCfg.HUD_HEIGHT + 40;
    const areaWidth = arena ? arena.cols * arena.tileSize : canvasCfg.LOGICAL_WIDTH - 160;
    const areaHeight = arena ? arena.rows * arena.tileSize : canvasCfg.LOGICAL_HEIGHT - canvasCfg.HUD_HEIGHT - 80;

    const originX =
      typeof options.x === 'number'
        ? options.x
        : areaLeft + areaWidth * (0.18 + Math.random() * 0.64);
    const originY =
      typeof options.y === 'number'
        ? options.y
        : areaTop + areaHeight * (0.2 + Math.random() * 0.55);

    const count = reduced ? 4 : 18;
    const colors = ['#fbbf24', '#22c55e', '#38bdf8', '#f472b6', '#fef08a', '#a78bfa'];
    const batch = [];

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = reduced ? 28 : 52 + Math.random() * 115;
      batch.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        drag: 1.85,
        size: reduced ? 3.5 : 3 + Math.random() * 3.5,
        color: colors[i % colors.length],
        elapsed: 0,
        life: reduced ? 0.5 : 0.75 + Math.random() * 0.45,
        shape: i % 2 === 0 ? 'circle' : 'square',
      });
    }

    pushParticles(state, config, batch);
  }

  BombSweep.EffectsSystem = Object.freeze({
    createShakeState,
    triggerShake,
    spawnExplosionParticles,
    spawnObstacleParticles,
    spawnSecuredParticles,
    spawnVictoryFireworks,
    update,
  });
})(window);
