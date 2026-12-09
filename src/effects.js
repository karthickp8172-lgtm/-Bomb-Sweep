(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const particlePool = [];

  function acquireParticle(
    x,
    y,
    vx,
    vy,
    drag,
    size,
    color,
    life,
    shape,
    gravity,
    glow,
    alpha
  ) {
    const p = particlePool.length > 0 ? particlePool.pop() : {};
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.drag = drag;
    p.size = size;
    p.color = color;
    p.elapsed = 0;
    p.life = life;
    p.shape = shape || 'square';
    p.gravity = gravity || 0;
    p.glow = Boolean(glow);
    p.alpha = typeof alpha === 'number' ? alpha : 1;
    return p;
  }

  function releaseParticle(p, config) {
    if (!p) {
      return;
    }
    const poolLimit = (config && config.EFFECTS && config.EFFECTS.PARTICLE_POOL_LIMIT) || 160;
    if (particlePool.length < poolLimit) {
      particlePool.push(p);
    }
  }

  function getPoolStats() {
    return {
      pooled: particlePool.length,
    };
  }

  function clearPool() {
    particlePool.length = 0;
  }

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
    const effectScale = options.reducedEffects ? 0.55 : 1.0;
    const maxPx = effectsCfg.MAX_SHAKE_PX || 10;

    const scaled = Math.min(maxPx, Math.max(0, intensity * mult * effectScale));
    if (scaled <= 0 || duration <= 0) {
      return false;
    }

    state.screenShake.intensity = Math.max(state.screenShake.intensity, scaled);
    state.screenShake.duration = Math.max(state.screenShake.duration, duration);
    state.screenShake.remaining = Math.max(state.screenShake.remaining, duration);
    return true;
  }

  function getMaxParticles(config, options = {}) {
    const cfg = (config && config.EFFECTS) || {};
    if (options.reducedEffects || options.reducedMotion) {
      return cfg.REDUCED_EFFECTS_MAX_PARTICLES || 42;
    }
    return cfg.MAX_PARTICLES || 120;
  }

  function pushParticle(state, config, particle, options = {}) {
    if (!state || !Array.isArray(state.particles) || !particle) {
      return;
    }
    const maxParticles = getMaxParticles(config, options);
    if (state.particles.length >= maxParticles) {
      const evicted = state.particles.shift();
      releaseParticle(evicted, config);
    }
    state.particles.push(particle);
  }

  function spawnLightFlash(state, x, y, radius, color, life = 0.24, options = {}) {
    if (!state || !Array.isArray(state.lightFlashes)) {
      return;
    }
    if (options.reducedEffects) {
      return;
    }
    if (state.lightFlashes.length >= 16) {
      state.lightFlashes.shift();
    }
    state.lightFlashes.push({
      x,
      y,
      radius: radius || 90,
      color: color || '#fb923c',
      elapsed: 0,
      life: life || 0.24,
    });
  }

  function spawnChainArc(state, fromX, fromY, toX, toY, options = {}) {
    if (!state || !Array.isArray(state.chainArcs)) {
      return;
    }
    if (options.reducedEffects && options.reducedMotion) {
      return;
    }
    if (state.chainArcs.length >= 12) {
      state.chainArcs.shift();
    }

    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const segments = options.reducedEffects ? 4 : 6;
    const points = [{ x: fromX, y: fromY }];

    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * Math.min(22, dist * 0.18);
      points.push({
        x: fromX + dx * t + nx * jitter,
        y: fromY + dy * t + ny * jitter,
      });
    }
    points.push({ x: toX, y: toY });

    state.chainArcs.push({
      fromX,
      fromY,
      toX,
      toY,
      points,
      elapsed: 0,
      life: options.reducedMotion ? 0.2 : 0.34,
      color: options.color || '#38bdf8',
    });
  }

  function spawnExplosionParticles(state, config, arena, explosion, options = {}) {
    if (!explosion || !arena) {
      return;
    }
    const reducedMotion = Boolean(options.reducedMotion);
    const reducedEffects = Boolean(options.reducedEffects);
    const lowDetail = reducedMotion || reducedEffects;
    const tileSize = arena.tileSize;
    const perCell = lowDetail ? 2 : 5;
    const colors = ['#fef08a', '#fb923c', '#ef4444', '#f97316', '#38bdf8'];

    const ox = arena.offsetX + explosion.originCol * tileSize + tileSize / 2;
    const oy = arena.offsetY + explosion.originRow * tileSize + tileSize / 2;
    spawnLightFlash(
      state,
      ox,
      oy,
      tileSize * ((explosion.radius || 1) + 1.4),
      '#fb923c',
      0.32,
      options
    );

    if (!lowDetail) {
      // Expanding smoke & glowing ember ring at epicenter
      for (let s = 0; s < 5; s += 1) {
        const angle = (Math.PI * 2 * s) / 5 + Math.random() * 0.5;
        const speed = 22 + Math.random() * 38;
        pushParticle(
          state,
          config,
          acquireParticle(
            ox + (Math.random() - 0.5) * 8,
            oy + (Math.random() - 0.5) * 8,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 12,
            2.1,
            8 + Math.random() * 5,
            '#475569',
            0.55 + Math.random() * 0.25,
            'smoke',
            -16,
            false,
            0.55
          ),
          options
        );
      }
    }

    for (let c = 0; c < explosion.cells.length; c += 1) {
      const cell = explosion.cells[c];
      const cx = arena.offsetX + cell.col * tileSize + tileSize / 2;
      const cy = arena.offsetY + cell.row * tileSize + tileSize / 2;

      for (let p = 0; p < perCell; p += 1) {
        const angle = (Math.PI * 2 * (p + Math.random())) / perCell;
        const speed = lowDetail ? 32 + Math.random() * 30 : 65 + Math.random() * 115;
        const isSpark = !lowDetail && p % 2 === 0;
        pushParticle(
          state,
          config,
          acquireParticle(
            cx + (Math.random() - 0.5) * 10,
            cy + (Math.random() - 0.5) * 10,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            isSpark ? 2.4 : 3.2,
            lowDetail ? 3 : 2.8 + Math.random() * 3.2,
            colors[(c + p) % (lowDetail ? 4 : colors.length)],
            lowDetail ? 0.26 : 0.36 + Math.random() * 0.28,
            isSpark ? 'spark' : 'circle',
            isSpark ? 45 : 0,
            !reducedEffects,
            1
          ),
          options
        );
      }
    }
  }

  function spawnObstacleParticles(state, config, arena, col, row, isDestroyed, options = {}) {
    if (!arena) {
      return;
    }
    const lowDetail = Boolean(options.reducedMotion || options.reducedEffects);
    const count = lowDetail ? 3 : isDestroyed ? 12 : 6;
    const cx = arena.offsetX + col * arena.tileSize + arena.tileSize / 2;
    const cy = arena.offsetY + row * arena.tileSize + arena.tileSize / 2;
    const colors = isDestroyed
      ? ['#d97706', '#f59e0b', '#fbbf24', '#78350f']
      : ['#fef08a', '#f59e0b'];

    if (isDestroyed) {
      spawnLightFlash(state, cx, cy, arena.tileSize * 1.3, '#f59e0b', 0.2, options);
    }

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const speed = 42 + Math.random() * (isDestroyed ? 95 : 55);
      pushParticle(
        state,
        config,
        acquireParticle(
          cx + (Math.random() - 0.5) * 8,
          cy + (Math.random() - 0.5) * 8,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 18,
          3.4,
          isDestroyed ? 3.5 + Math.random() * 2.5 : 2.5,
          colors[i % colors.length],
          0.32 + Math.random() * 0.22,
          i % 3 === 0 ? 'spark' : 'square',
          110,
          !lowDetail && i % 2 === 0,
          1
        ),
        options
      );
    }
  }

  function spawnSecuredParticles(state, config, x, y, options = {}) {
    const lowDetail = Boolean(options.reducedMotion || options.reducedEffects);
    const count = lowDetail ? 4 : 12;
    const colors = ['#4ade80', '#22c55e', '#bbf7d0', '#38bdf8'];

    spawnLightFlash(state, x, y, 68, '#22c55e', 0.28, options);

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = lowDetail ? 26 : 42 + Math.random() * 58;
      pushParticle(
        state,
        config,
        acquireParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 20,
          2.4,
          2.8 + Math.random() * 2.2,
          colors[i % colors.length],
          0.45 + Math.random() * 0.22,
          i % 2 === 0 ? 'circle' : 'spark',
          -20,
          !lowDetail,
          1
        ),
        options
      );
    }
  }

  function spawnMovementTrail(state, config, x, y, options = {}) {
    if (options.reducedMotion || options.reducedEffects) {
      return;
    }
    const isPush = Boolean(options.isPush);
    const count = isPush ? 4 : 2;
    const color = options.color || (isPush ? '#fbbf24' : '#38bdf8');
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (isPush ? 28 : 14) + Math.random() * 24;
      pushParticle(
        state,
        config,
        acquireParticle(
          x + (Math.random() - 0.5) * 10,
          y + (Math.random() - 0.5) * 10,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          4.2,
          isPush ? 2.6 : 2.2,
          color,
          isPush ? 0.28 : 0.22,
          'circle',
          0,
          true,
          0.8
        ),
        options
      );
    }
  }

  function spawnFuseSparks(state, config, x, y, urgencyRatio, options = {}) {
    if (options.reducedMotion || options.reducedEffects) {
      return;
    }
    const count = urgencyRatio >= 0.72 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const isSmoke = i === 1 && Math.random() < 0.45;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const speed = isSmoke ? 16 + Math.random() * 14 : 32 + Math.random() * 44;
      pushParticle(
        state,
        config,
        acquireParticle(
          x + (Math.random() - 0.5) * 4,
          y + (Math.random() - 0.5) * 4,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          isSmoke ? 1.6 : 2.8,
          isSmoke ? 4.5 + Math.random() * 2.5 : 2.2,
          isSmoke ? '#64748b' : urgencyRatio >= 0.72 ? '#ef4444' : '#fde047',
          isSmoke ? 0.42 : 0.24 + Math.random() * 0.14,
          isSmoke ? 'smoke' : 'spark',
          isSmoke ? -18 : 65,
          !isSmoke,
          isSmoke ? 0.42 : 0.95
        ),
        options
      );
    }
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
          releaseParticle(p, config);
          continue;
        }
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        state.particles[writeIdx] = p;
        writeIdx += 1;
      }
      state.particles.length = writeIdx;
    }

    if (Array.isArray(state.chainArcs) && state.chainArcs.length > 0) {
      let arcWriteIdx = 0;
      for (let i = 0; i < state.chainArcs.length; i += 1) {
        const arc = state.chainArcs[i];
        arc.elapsed += dt;
        if (arc.elapsed >= arc.life) {
          continue;
        }
        state.chainArcs[arcWriteIdx] = arc;
        arcWriteIdx += 1;
      }
      state.chainArcs.length = arcWriteIdx;
    }

    if (Array.isArray(state.lightFlashes) && state.lightFlashes.length > 0) {
      let lightWriteIdx = 0;
      for (let i = 0; i < state.lightFlashes.length; i += 1) {
        const light = state.lightFlashes[i];
        light.elapsed += dt;
        if (light.elapsed >= light.life) {
          continue;
        }
        state.lightFlashes[lightWriteIdx] = light;
        lightWriteIdx += 1;
      }
      state.lightFlashes.length = lightWriteIdx;
    }
  }

  function spawnVictoryFireworks(state, config, arena, options = {}) {
    const lowDetail = Boolean(options.reducedMotion || options.reducedEffects);
    const canvasCfg = config.CANVAS || { LOGICAL_WIDTH: 960, LOGICAL_HEIGHT: 640, HUD_HEIGHT: 64 };
    const areaLeft = arena ? arena.offsetX : 80;
    const areaTop = arena ? arena.offsetY : canvasCfg.HUD_HEIGHT + 40;
    const areaWidth = arena ? arena.cols * arena.tileSize : canvasCfg.LOGICAL_WIDTH - 160;
    const areaHeight = arena
      ? arena.rows * arena.tileSize
      : canvasCfg.LOGICAL_HEIGHT - canvasCfg.HUD_HEIGHT - 80;

    const originX =
      typeof options.x === 'number'
        ? options.x
        : areaLeft + areaWidth * (0.18 + Math.random() * 0.64);
    const originY =
      typeof options.y === 'number'
        ? options.y
        : areaTop + areaHeight * (0.2 + Math.random() * 0.55);

    const count = lowDetail ? 5 : 20;
    const colors = ['#fbbf24', '#22c55e', '#38bdf8', '#f472b6', '#fef08a', '#a78bfa'];

    spawnLightFlash(state, originX, originY, 96, '#38bdf8', 0.35, options);

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = lowDetail ? 28 : 54 + Math.random() * 120;
      pushParticle(
        state,
        config,
        acquireParticle(
          originX,
          originY,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 18,
          1.85,
          lowDetail ? 3.5 : 3 + Math.random() * 3.5,
          colors[i % colors.length],
          lowDetail ? 0.5 : 0.75 + Math.random() * 0.45,
          i % 2 === 0 ? 'circle' : 'spark',
          40,
          !lowDetail,
          1
        ),
        options
      );
    }
  }

  BombSweep.EffectsSystem = Object.freeze({
    createShakeState,
    triggerShake,
    spawnExplosionParticles,
    spawnObstacleParticles,
    spawnSecuredParticles,
    spawnMovementTrail,
    spawnFuseSparks,
    spawnChainArc,
    spawnLightFlash,
    spawnVictoryFireworks,
    update,
    getPoolStats,
    clearPool,
  });
})(window);
