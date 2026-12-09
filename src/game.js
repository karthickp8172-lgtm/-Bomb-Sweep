(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  class Game {
    constructor({ config, state, input, renderer, progress, audio, achievements }) {
      this.config = config;
      this.state = state;
      this.input = input;
      this.renderer = renderer;
      this.progress = progress || null;
      this.audio = audio || null;
      this.achievements = achievements || null;

      this.rafId = null;
      this.isRunning = false;
      this.lastTimestamp = 0;
      this.settingsReturnMode = BombSweep.GAME_MODES.TITLE;
      this.needsRender = true;
      this.pausedByVisibility = false;
      this.visibilityListenerAttached = false;
      this.unsubscribeModeListener = null;

      this.diagnostics = {
        visible: false,
        fps: 0,
        frameCountInWindow: 0,
        fpsWindowStart: 0,
        avgFrameMs: 0,
        lastFrameMs: 0,
        lastUpdateMs: 0,
        lastRenderMs: 0,
        renderedFrames: 0,
        skippedIdleRenders: 0,
        particles: 0,
        explosions: 0,
      };

      this.tick = this.tick.bind(this);
      this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    }

    markDirty() {
      this.needsRender = true;
    }

    setDiagnosticsVisible(visible) {
      this.diagnostics.visible = Boolean(visible);
      this.needsRender = true;
      this.render();
    }

    toggleDiagnostics() {
      this.setDiagnosticsVisible(!this.diagnostics.visible);
      return this.diagnostics.visible;
    }

    getDiagnostics() {
      this.diagnostics.particles = this.state.particles ? this.state.particles.length : 0;
      this.diagnostics.explosions = this.state.explosions ? this.state.explosions.length : 0;
      return {
        ...this.diagnostics,
        terrainCache: this.renderer && this.renderer.terrainCacheStats
          ? { ...this.renderer.terrainCacheStats }
          : { hits: 0, rebuilds: 0 },
      };
    }

    handleVisibilityChange() {
      if (typeof document === 'undefined') {
        return;
      }
      if (document.hidden) {
        this.lastTimestamp = 0;
        if (this.state.isPlaying()) {
          this.pausedByVisibility = true;
          this.togglePause();
        }
      } else {
        this.lastTimestamp = 0;
        this.input.clear();
        this.needsRender = true;
      }
    }

    applySettings(settings) {
      if (!settings) {
        return;
      }
      if (this.input && typeof this.input.setControls === 'function' && settings.controls) {
        this.input.setControls(settings.controls);
      }
      if (this.state && typeof this.state.applyDifficultyProfile === 'function' && settings.difficulty) {
        this.state.applyDifficultyProfile(settings.difficulty);
      }
      if (this.renderer) {
        if (typeof this.renderer.setReducedMotion === 'function') {
          this.renderer.setReducedMotion(Boolean(settings.reducedMotion));
        }
        if (typeof this.renderer.setReducedEffects === 'function') {
          this.renderer.setReducedEffects(Boolean(settings.reducedEffects));
        }
        if (typeof this.renderer.setHighContrast === 'function') {
          this.renderer.setHighContrast(Boolean(settings.highContrast));
        }
        if (typeof this.renderer.setTextScale === 'function') {
          const scales = this.config.TEXT_SCALES || {};
          const scaleEntry = scales[settings.textScale] || scales.normal || { hudScale: 1 };
          this.renderer.setTextScale(scaleEntry.hudScale || 1);
        }
        if (typeof this.renderer.setControls === 'function' && settings.controls) {
          this.renderer.setControls(settings.controls);
        }
      }
      this.render();
    }

    emitSound(eventName, payload) {
      if (this.audio && typeof this.audio.play === 'function') {
        this.audio.play(eventName, payload);
      }
    }

    isReducedMotion() {
      return Boolean(
        this.audio &&
          typeof this.audio.getSettings === 'function' &&
          this.audio.getSettings().reducedMotion
      );
    }

    isReducedEffects() {
      return Boolean(
        this.audio &&
          typeof this.audio.getSettings === 'function' &&
          this.audio.getSettings().reducedEffects
      );
    }

    getEffectsOptions() {
      return {
        reducedMotion: this.isReducedMotion(),
        reducedEffects: this.isReducedEffects(),
      };
    }

    init() {
      this.renderer.resize();
      this.input.attach();
      if (typeof document !== 'undefined' && !this.visibilityListenerAttached) {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        this.visibilityListenerAttached = true;
      }
      if (!this.unsubscribeModeListener && this.state && typeof this.state.onModeChange === 'function') {
        this.unsubscribeModeListener = this.state.onModeChange(() => {
          this.needsRender = true;
        });
      }
      this.needsRender = true;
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
      this.pausedByVisibility = false;
      this.settingsReturnMode = BombSweep.GAME_MODES.TITLE;
      this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      this.lastTimestamp = 0;
      this.startLoop();
      if (this.audio && typeof this.audio.startMusic === 'function') {
        this.audio.startMusic();
      }
      return true;
    }

    restartLevel() {
      if (
        this.state.isTitle() ||
        this.state.isTutorial() ||
        this.state.isLevelSelect() ||
        this.state.isAchievements() ||
        this.state.isSettings() ||
        this.state.isCredits()
      ) {
        return;
      }
      this.state.resetSession();
      this.input.clear();
      this.pausedByVisibility = false;
      this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      this.lastTimestamp = 0;
      if (this.audio && typeof this.audio.startMusic === 'function') {
        this.audio.startMusic();
      }
    }

    openLevelSelect() {
      this.input.clear();
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.setMode(BombSweep.GAME_MODES.LEVEL_SELECT);
    }

    openAchievements() {
      this.input.clear();
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.setMode(BombSweep.GAME_MODES.ACHIEVEMENTS);
    }

    openCredits() {
      this.input.clear();
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.setMode(BombSweep.GAME_MODES.CREDITS);
    }

    openTutorial() {
      this.input.clear();
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.setMode(BombSweep.GAME_MODES.TUTORIAL);
    }

    openSettings(returnMode) {
      const MODES = BombSweep.GAME_MODES;
      if (returnMode) {
        this.settingsReturnMode = returnMode;
      } else if (this.state.isPaused() || this.state.isPlaying()) {
        this.settingsReturnMode = MODES.PAUSED;
        if (this.audio && typeof this.audio.stopMusic === 'function') {
          this.audio.stopMusic();
        }
      } else {
        this.settingsReturnMode = MODES.TITLE;
      }
      this.input.clear();
      this.state.setMode(MODES.SETTINGS);
    }

    closeSettings() {
      this.input.clear();
      const target = this.settingsReturnMode || BombSweep.GAME_MODES.TITLE;
      this.settingsReturnMode = BombSweep.GAME_MODES.TITLE;
      if (target === BombSweep.GAME_MODES.PAUSED) {
        this.state.setMode(BombSweep.GAME_MODES.PAUSED);
      } else {
        this.returnToTitle();
      }
    }

    nextLevel() {
      const next = this.state.levelRegistry.getNextLevel(this.state.currentLevelId);
      if (!next) {
        this.openLevelSelect();
        return false;
      }
      return this.startGame(next.id);
    }

    startNewCampaign() {
      this.input.clear();
      if (this.progress && typeof this.progress.startNewGame === 'function') {
        this.progress.startNewGame();
      }
      const firstLevel = this.state.levelRegistry.getFirstLevel();
      const targetId = firstLevel ? firstLevel.id : 1;
      return this.startGame(targetId);
    }

    togglePause() {
      if (this.state.isPlaying()) {
        if (
          this.state.pendingOutcome ||
          (this.state.player && !this.state.player.alive)
        ) {
          return;
        }
        this.input.clear();
        if (this.audio && typeof this.audio.stopMusic === 'function') {
          this.audio.stopMusic();
        }
        this.state.setMode(BombSweep.GAME_MODES.PAUSED);
      } else if (this.state.isPaused()) {
        this.input.clear();
        this.pausedByVisibility = false;
        this.lastTimestamp = 0;
        if (this.audio && typeof this.audio.startMusic === 'function') {
          this.audio.startMusic();
        }
        this.state.setMode(BombSweep.GAME_MODES.PLAYING);
      }
    }

    returnToTitle() {
      if (this.state.isSettings() && this.settingsReturnMode === BombSweep.GAME_MODES.PAUSED) {
        this.closeSettings();
        return;
      }
      if (this.state.isTitle()) {
        return;
      }
      this.pausedByVisibility = false;
      this.settingsReturnMode = BombSweep.GAME_MODES.TITLE;
      this.input.clear();
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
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

      if (typeof document !== 'undefined' && document.hidden) {
        this.lastTimestamp = 0;
        if (this.isRunning) {
          this.rafId = global.requestAnimationFrame(this.tick);
        }
        return;
      }

      const nowPerf =
        global.performance && typeof global.performance.now === 'function'
          ? global.performance.now()
          : Date.now();

      let dt = 0;
      if (this.lastTimestamp > 0) {
        const rawDt = (timestamp - this.lastTimestamp) / 1000;
        if (rawDt > 0 && Number.isFinite(rawDt)) {
          dt = Math.min(rawDt, this.config.GAME.MAX_DELTA_SECONDS);
        }
      }
      this.lastTimestamp = timestamp;

      const u0 =
        global.performance && typeof global.performance.now === 'function'
          ? global.performance.now()
          : Date.now();
      this.update(dt);
      const u1 =
        global.performance && typeof global.performance.now === 'function'
          ? global.performance.now()
          : Date.now();
      this.diagnostics.lastUpdateMs = u1 - u0;

      const hasLiveVisualEffects =
        this.state.isPlaying() ||
        (this.state.isFinalVictory() &&
          (this.state.celebrationTimer > 0 ||
            (this.state.particles && this.state.particles.length > 0))) ||
        (this.state.explosions && this.state.explosions.length > 0) ||
        (this.state.chainArcs && this.state.chainArcs.length > 0) ||
        (this.state.lightFlashes && this.state.lightFlashes.length > 0);

      if (hasLiveVisualEffects || this.needsRender) {
        const r0 =
          global.performance && typeof global.performance.now === 'function'
            ? global.performance.now()
            : Date.now();
        this.render();
        const r1 =
          global.performance && typeof global.performance.now === 'function'
            ? global.performance.now()
            : Date.now();
        this.diagnostics.lastRenderMs = r1 - r0;
        this.diagnostics.renderedFrames += 1;
        this.needsRender = false;
      } else {
        this.diagnostics.lastRenderMs = 0;
        this.diagnostics.skippedIdleRenders += 1;
      }

      const endPerf =
        global.performance && typeof global.performance.now === 'function'
          ? global.performance.now()
          : Date.now();
      this.diagnostics.lastFrameMs = endPerf - nowPerf;
      this.diagnostics.avgFrameMs =
        this.diagnostics.avgFrameMs === 0
          ? this.diagnostics.lastFrameMs
          : this.diagnostics.avgFrameMs * 0.9 + this.diagnostics.lastFrameMs * 0.1;

      this.diagnostics.frameCountInWindow += 1;
      if (this.diagnostics.fpsWindowStart === 0) {
        this.diagnostics.fpsWindowStart = endPerf;
      } else if (endPerf - this.diagnostics.fpsWindowStart >= 1000) {
        this.diagnostics.fps = Math.round(
          (this.diagnostics.frameCountInWindow * 1000) /
            (endPerf - this.diagnostics.fpsWindowStart)
        );
        this.diagnostics.frameCountInWindow = 0;
        this.diagnostics.fpsWindowStart = endPerf;
      }

      if (this.isRunning) {
        this.rafId = global.requestAnimationFrame(this.tick);
      }
    }

    update(dt) {
      if (dt <= 0) {
        return;
      }

      if (this.state.isFinalVictory()) {
        const effectsOpts = this.getEffectsOptions();
        if (BombSweep.EffectsSystem) {
          BombSweep.EffectsSystem.update(this.state, this.config, dt, effectsOpts);
          if (this.state.celebrationTimer > 0) {
            this.state.celebrationTimer = Math.max(0, this.state.celebrationTimer - dt);
            this.state.celebrationCooldown -= dt;
            if (this.state.celebrationCooldown <= 0) {
              this.state.celebrationCooldown = effectsOpts.reducedMotion ? 1.1 : 0.42;
              BombSweep.EffectsSystem.spawnVictoryFireworks(
                this.state,
                this.config,
                this.state.arena,
                effectsOpts
              );
            }
          }
        }
        return;
      }

      if (!this.state.isPlaying()) {
        return;
      }

      this.state.elapsedTime += dt;
      if (BombSweep.ScoringSystem) {
        BombSweep.ScoringSystem.updateHudAnimation(this.state, this.config, dt);
      }

      if (this.state.pendingOutcome) {
        this.updateActiveExplosions(dt);
        if (BombSweep.EffectsSystem) {
          BombSweep.EffectsSystem.update(this.state, this.config, dt, this.getEffectsOptions());
        }
        this.state.pendingOutcome.delay -= dt;
        if (this.state.pendingOutcome.delay <= 0) {
          const outcome = this.state.pendingOutcome;
          this.state.pendingOutcome = null;
          if (outcome.mode === BombSweep.GAME_MODES.GAME_OVER) {
            this.triggerGameOver(outcome.reason);
          } else {
            this.failLevel(outcome.reason);
          }
        }
        return;
      }

      this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

      if (this.state.timeRemaining <= 0) {
        this.failLevel('Time expired before all bombs were secured.');
        return;
      }

      this.updateGridMovement(dt);
      if (!this.state.isPlaying()) {
        return;
      }

      this.updateHazards(dt);
      if (!this.state.isPlaying()) {
        return;
      }

      const detonatedBomb = this.updateBombFuses(dt);
      this.updateActiveExplosions(dt);
      if (BombSweep.SafeZoneSystem) {
        BombSweep.SafeZoneSystem.updateEffects(this.state, dt);
      }
      if (BombSweep.EffectsSystem) {
        BombSweep.EffectsSystem.update(this.state, this.config, dt, this.getEffectsOptions());
      }

      if (
        detonatedBomb &&
        !this.state.pendingOutcome &&
        !(
          this.state.currentLevelConfig &&
          this.state.currentLevelConfig.mechanics &&
          this.state.currentLevelConfig.mechanics.allowSurvivableDetonation
        )
      ) {
        this.state.pendingOutcome = {
          mode: BombSweep.GAME_MODES.LEVEL_FAILED,
          reason: `Bomb ${detonatedBomb.id} detonated before reaching a safe zone!`,
          delay: this.config.EXPLOSION.GAME_OVER_DELAY_SECONDS,
        };
      }
    }

    updateGridMovement(dt) {
      const GridMovement = BombSweep.GridMovement;

      if (!this.state.player.isMoving) {
        const dir = this.input.consumeBufferedDirection() || this.input.getGridDirection();
        if (dir) {
          const stepRes = GridMovement.tryStep(this.state, this.config, dir);
          this.handleStepFeedback(stepRes);
        }
      }

      if (this.state.player.isMoving || this.hasMovingBombs()) {
        const motionRes = GridMovement.updateMotion(this.state, dt, {
          onBombStepComplete: () => {
            this.updateSafeZones();
            this.updateSwitches();
          },
          onPlayerStepComplete: () => {
            this.updateSwitches();
            this.checkResourceLimits();
          },
        });

        // Chain the next step seamlessly when holding or buffering a direction
        if (
          !this.state.player.isMoving &&
          this.state.isPlaying() &&
          motionRes.leftoverDt >= 0
        ) {
          const nextDir =
            this.input.consumeBufferedDirection() || this.input.getGridDirection();
          if (nextDir) {
            const stepRes = GridMovement.tryStep(this.state, this.config, nextDir);
            this.handleStepFeedback(stepRes);
            if (stepRes.moved && motionRes.leftoverDt > 0) {
              GridMovement.updateMotion(this.state, motionRes.leftoverDt, {
                onBombStepComplete: () => {
                  this.updateSafeZones();
                  this.updateSwitches();
                },
                onPlayerStepComplete: () => {
                  this.updateSwitches();
                  this.checkResourceLimits();
                },
              });
            }
          }
        }
      }
    }

    handleStepFeedback(stepRes) {
      if (!stepRes) {
        return;
      }
      if (stepRes.moved) {
        const effectsOpts = this.getEffectsOptions();
        if (stepRes.pushedBomb) {
          this.emitSound('bomb_push', { bombId: stepRes.pushedBomb.id });
          if (BombSweep.EffectsSystem && this.state.player) {
            BombSweep.EffectsSystem.spawnMovementTrail(
              this.state,
              this.config,
              stepRes.pushedBomb.x,
              stepRes.pushedBomb.y,
              { ...effectsOpts, isPush: true }
            );
          }
        } else {
          this.emitSound('move');
          if (BombSweep.EffectsSystem && this.state.player) {
            BombSweep.EffectsSystem.spawnMovementTrail(
              this.state,
              this.config,
              this.state.player.x,
              this.state.player.y,
              { ...effectsOpts, isPush: false }
            );
          }
        }
        return;
      }
      this.handleBlockedResourceStep(stepRes);
    }

    handleBlockedResourceStep(stepRes) {
      if (!stepRes || stepRes.moved) {
        return;
      }
      if (stepRes.reason === 'move_limit_reached') {
        this.emitSound('limit_blocked', { resource: 'moves' });
        this.failLevel('Move budget exhausted before all bombs were secured.');
      } else if (stepRes.reason === 'push_limit_reached') {
        this.emitSound('limit_blocked', { resource: 'pushes' });
      }
    }

    hasMovingBombs() {
      for (let i = 0; i < this.state.bombs.length; i += 1) {
        if (this.state.bombs[i].isMoving) {
          return true;
        }
      }
      return false;
    }

    checkResourceLimits() {
      if (!this.state.isPlaying()) {
        return;
      }
      if (this.state.movesUsed >= this.state.limits.maxMoves) {
        this.emitSound('limit_blocked', { resource: 'moves' });
        this.failLevel('Move budget exhausted before all bombs were secured.');
      }
    }

    updateSwitches() {
      const switches = this.state.switches;
      if (switches.length === 0) {
        return;
      }

      const player = this.state.player;
      let safeZoneActivated = false;

      for (let i = 0; i < switches.length; i += 1) {
        const sw = switches[i];

        let occupied =
          !player.isMoving && player.col === sw.col && player.row === sw.row;

        if (!occupied) {
          for (let b = 0; b < this.state.bombs.length; b += 1) {
            const bomb = this.state.bombs[b];
            if (
              !bomb.detonated &&
              !bomb.isMoving &&
              bomb.col === sw.col &&
              bomb.row === sw.row
            ) {
              occupied = true;
              break;
            }
          }
        }

        const entered = occupied && !sw.isPressed;
        const exited = !occupied && sw.isPressed;
        sw.isPressed = occupied;

        if (sw.mode === 'toggle') {
          if (entered) {
            sw.activated = !sw.activated;
            this.toggleSwitchTargets(sw);
            this.emitSound('switch_toggle', { switchId: sw.id, activated: sw.activated });
            if (sw.targetSafeZoneId && sw.activated) {
              safeZoneActivated = true;
            }
          }
        } else if (sw.mode === 'hold') {
          if (entered) {
            sw.activated = true;
            this.applySwitchTargets(sw, true);
            this.emitSound('switch_toggle', { switchId: sw.id, activated: true });
            if (sw.targetSafeZoneId) {
              safeZoneActivated = true;
            }
          } else if (exited) {
            sw.activated = false;
            this.applySwitchTargets(sw, false);
            this.emitSound('switch_toggle', { switchId: sw.id, activated: false });
          }
        } else if (entered && !sw.activated) {
          sw.activated = true;
          this.applySwitchTargets(sw, true);
          this.emitSound('switch_toggle', { switchId: sw.id, activated: true });
          if (sw.targetSafeZoneId) {
            safeZoneActivated = true;
          }
        }
      }

      if (safeZoneActivated) {
        this.emitSound('safe_zone_activate');
        this.updateSafeZones();
      }
    }

    toggleSwitchTargets(sw) {
      const gateIds = sw.targetGateIds || [];
      for (let i = 0; i < this.state.gates.length; i += 1) {
        const gate = this.state.gates[i];
        if (gateIds.includes(gate.id)) {
          gate.isOpen = !gate.isOpen;
        }
      }
      if (sw.targetSafeZoneId && BombSweep.SafeZoneSystem) {
        BombSweep.SafeZoneSystem.setSafeZoneActive(
          this.state,
          sw.targetSafeZoneId,
          sw.activated
        );
      }
    }

    applySwitchTargets(sw, active) {
      const gateIds = sw.targetGateIds || [];
      for (let i = 0; i < this.state.gates.length; i += 1) {
        const gate = this.state.gates[i];
        if (gateIds.includes(gate.id)) {
          gate.isOpen = active ? !gate.initiallyOpen : gate.initiallyOpen;
        }
      }
      if (sw.targetSafeZoneId && BombSweep.SafeZoneSystem) {
        BombSweep.SafeZoneSystem.setSafeZoneActive(
          this.state,
          sw.targetSafeZoneId,
          active
        );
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
      const SafeZoneSystem = BombSweep.SafeZoneSystem;
      if (SafeZoneSystem) {
        const result = SafeZoneSystem.processBombCaptures(this.state, this.config);
        if (result.securedBombs.length > 0) {
          this.emitSound('bomb_secured', { count: result.securedBombs.length });
          if (BombSweep.EffectsSystem) {
            const effectsOpts = this.getEffectsOptions();
            for (let i = 0; i < result.securedBombs.length; i += 1) {
              const item = result.securedBombs[i];
              BombSweep.EffectsSystem.spawnSecuredParticles(
                this.state,
                this.config,
                item.zone.centerX,
                item.zone.centerY,
                effectsOpts
              );
            }
          }
        }
        if (result.allSecured) {
          this.completeLevel();
        }
        return result;
      }

      return { securedBombs: [], rejectedAttempts: [], allSecured: false };
    }

    updateHazards(dt) {
      const HazardSystem = BombSweep.HazardSystem;
      if (!HazardSystem || !this.state.hazards || this.state.hazards.length === 0) {
        return;
      }

      HazardSystem.updateHazards(this.state, this.config, dt, {
        onHazardWarning: (hazard, target) =>
          this.emitSound('hazard_warning', { hazardId: hazard.id, target }),
        onBombShocked: (hazard, bomb) => {
          this.state.bombShockCount += 1;
          if (BombSweep.ScoringSystem) {
            BombSweep.ScoringSystem.resetCombo(this.state);
          }
          this.emitSound('hazard_hit', { hazardId: hazard.id, bombId: bomb.id });
        },
        onPlayerKilled: (hazard) => {
          this.emitSound('hazard_hit', { hazardId: hazard.id });
          this.triggerGameOver(`Intercepted by Patrol Drone ${hazard.id}!`);
        },
      });
    }

    getExplosionHooks() {
      const EffectsSystem = BombSweep.EffectsSystem;
      const effectsOpts = this.getEffectsOptions();
      const effectsCfg = this.config.EFFECTS || {};

      return {
        onExplosion: (exp) => {
          this.emitSound('explosion', exp);
          if (EffectsSystem) {
            EffectsSystem.triggerShake(
              this.state,
              this.config,
              effectsCfg.EXPLOSION_SHAKE_INTENSITY || 7,
              effectsCfg.EXPLOSION_SHAKE_DURATION || 0.32,
              effectsOpts
            );
            EffectsSystem.spawnExplosionParticles(
              this.state,
              this.config,
              this.state.arena,
              exp,
              effectsOpts
            );
          }
        },
        onChainReaction: (sourceBomb, targetBomb) => {
          if (EffectsSystem && typeof EffectsSystem.spawnChainArc === 'function') {
            EffectsSystem.spawnChainArc(
              this.state,
              sourceBomb.x,
              sourceBomb.y,
              targetBomb.x,
              targetBomb.y,
              effectsOpts
            );
          }
        },
        onObstacleDamaged: (obs) => {
          this.emitSound('obstacle_hit', obs);
          if (EffectsSystem) {
            EffectsSystem.spawnObstacleParticles(
              this.state,
              this.config,
              this.state.arena,
              obs.col,
              obs.row,
              false,
              effectsOpts
            );
          }
        },
        onObstacleDestroyed: (obs) => {
          this.emitSound('obstacle_destroy', obs);
          if (EffectsSystem) {
            EffectsSystem.spawnObstacleParticles(
              this.state,
              this.config,
              this.state.arena,
              obs.col,
              obs.row,
              true,
              effectsOpts
            );
          }
        },
      };
    }

    updateBombFuses(dt) {
      const ExplosionSystem = BombSweep.ExplosionSystem;
      const EffectsSystem = BombSweep.EffectsSystem;
      const effectsOpts = this.getEffectsOptions();
      let firstDetonated = null;
      const hooks = this.getExplosionHooks();
      const criticalSec = this.config.BOMB.CRITICAL_THRESHOLD_SECONDS || 5;
      let warnedThisTick = false;

      this.state.fuseSparkAccumulator = (this.state.fuseSparkAccumulator || 0) + dt;
      const emitSparksThisTick =
        EffectsSystem &&
        typeof EffectsSystem.spawnFuseSparks === 'function' &&
        !effectsOpts.reducedMotion &&
        !effectsOpts.reducedEffects &&
        this.state.fuseSparkAccumulator >= 0.14;
      if (emitSparksThisTick) {
        this.state.fuseSparkAccumulator = 0;
      }

      for (let i = 0; i < this.state.bombs.length; i += 1) {
        const bomb = this.state.bombs[i];
        if (!bomb.fuseActive || bomb.secured || bomb.detonated) {
          continue;
        }

        const prevWhole = Math.ceil(bomb.fuseRemaining);
        bomb.fuseRemaining = Math.max(0, bomb.fuseRemaining - dt);
        const nextWhole = Math.ceil(bomb.fuseRemaining);

        if (emitSparksThisTick) {
          const fuseTotal = bomb.fuseDuration || 30;
          const urgency = Math.max(0, Math.min(1, 1 - bomb.fuseRemaining / fuseTotal));
          if (urgency >= 0.3 || Math.random() < 0.45) {
            EffectsSystem.spawnFuseSparks(
              this.state,
              this.config,
              bomb.x + (bomb.size || 32) * 0.28,
              bomb.y - (bomb.size || 32) * 0.42,
              urgency,
              effectsOpts
            );
          }
        }

        if (
          !warnedThisTick &&
          nextWhole < prevWhole &&
          nextWhole > 0 &&
          nextWhole <= criticalSec
        ) {
          warnedThisTick = true;
          this.emitSound('countdown_warn', { bombId: bomb.id, seconds: nextWhole });
        }

        if (bomb.fuseRemaining <= 0) {
          ExplosionSystem.detonateBomb(this.state, this.config, bomb, hooks);
          if (!firstDetonated) {
            firstDetonated = bomb;
          }
        }
      }

      return firstDetonated;
    }

    updateActiveExplosions(dt) {
      const ExplosionSystem = BombSweep.ExplosionSystem;
      const hooks = this.getExplosionHooks();
      ExplosionSystem.updateExplosions(this.state, this.config, dt, {
        ...hooks,
        onPlayerKilled: (explosion) => {
          this.input.clear();
          this.state.pendingOutcome = {
            mode: BombSweep.GAME_MODES.GAME_OVER,
            reason: `Caught in Bomb ${explosion.sourceBombId} explosion!`,
            delay: this.config.EXPLOSION.GAME_OVER_DELAY_SECONDS,
          };
        },
      });
    }

    canTriggerFinalVictory() {
      if (
        !this.state.currentLevelConfig ||
        !this.state.player ||
        !this.state.player.alive
      ) {
        return false;
      }
      const next = this.state.levelRegistry.getNextLevel(this.state.currentLevelId);
      if (next) {
        return false;
      }
      if (!this.state.areAllBombsSecured()) {
        return false;
      }
      if (
        this.progress &&
        typeof this.progress.hasCompletedCampaign === 'function' &&
        !this.progress.hasCompletedCampaign()
      ) {
        return false;
      }
      return true;
    }

    completeLevel() {
      if (
        !this.state.isPlaying() ||
        this.state.pendingOutcome ||
        (this.state.player && !this.state.player.alive) ||
        this.state.completionAwarded ||
        !this.state.areAllBombsSecured()
      ) {
        return false;
      }
      this.state.completionAwarded = true;

      const level = this.state.currentLevelConfig;
      const ScoringSystem = BombSweep.ScoringSystem;

      const bonuses = ScoringSystem
        ? ScoringSystem.calculateCompletionBonuses(this.state, this.config)
        : {
            timeBonus: Math.round(
              this.state.timeRemaining * this.config.BOMB.SCORE_PER_TIME_SECOND
            ),
            resourceBonus: 0,
            efficiencyBonusPoints: 0,
            efficiencyBonusAwarded: false,
            efficiencyBonusLabel: null,
            efficiencyBonusTargets: null,
            totalCompletionBonus: Math.round(
              this.state.timeRemaining * this.config.BOMB.SCORE_PER_TIME_SECOND
            ),
          };

      if (ScoringSystem) {
        ScoringSystem.addScore(
          this.state,
          this.config,
          bonuses.totalCompletionBonus,
          'CLEAR BONUS'
        );
      } else {
        this.state.score += bonuses.totalCompletionBonus;
      }

      let progressResult = {
        completedLevelId: this.state.currentLevelId,
        newlyUnlockedLevelId: null,
      };
      if (this.progress) {
        progressResult = this.progress.completeLevel(this.state.currentLevelId, {
          score: this.state.score,
          timeRemaining: this.state.timeRemaining,
          completionTime: this.state.elapsedTime,
        });
      }

      let achResult = { newlyUnlocked: [], newlyAwardedPoints: 0 };
      if (this.achievements) {
        const summary = this.progress
          ? this.progress.getSummary()
          : { completedCount: 1, total: this.state.levelRegistry.count() };

        achResult = this.achievements.evaluateCompletion({
          levelId: this.state.currentLevelId,
          score: this.state.score,
          movesUsed: this.state.movesUsed,
          maxMoves: this.state.limits.maxMoves,
          pushesUsed: this.state.pushesUsed,
          maxPushes: this.state.limits.maxPushes,
          playerHp: this.state.player.hp,
          playerMaxHp: this.state.player.maxHp,
          efficiencyBonusAwarded: bonuses.efficiencyBonusAwarded,
          maxComboInLevel: this.state.maxComboInLevel,
          bombShockCount: this.state.bombShockCount,
          hazardsEnabled: Boolean(
            level && level.mechanics && level.mechanics.hazardsEnabled
          ),
          completedCount: summary.completedCount,
          totalLevels: summary.total,
        });

        if (achResult.newlyAwardedPoints > 0) {
          if (ScoringSystem) {
            ScoringSystem.addScore(
              this.state,
              this.config,
              achResult.newlyAwardedPoints,
              'ACHIEVEMENT'
            );
          } else {
            this.state.score += achResult.newlyAwardedPoints;
          }
          if (this.progress) {
            this.progress.completeLevel(this.state.currentLevelId, {
              score: this.state.score,
              timeRemaining: this.state.timeRemaining,
              completionTime: this.state.elapsedTime,
            });
          }
        }
      }

      this.state.displayScore = this.state.score;

      const finalSummary = this.progress
        ? this.progress.getSummary()
        : {
            completedCount: 1,
            total: this.state.levelRegistry.count(),
            totalBestScore: this.state.score,
            totalBestTime: this.state.elapsedTime,
            campaignScore: this.state.score,
            campaignTime: this.state.elapsedTime,
            campaignCompleted: false,
            campaignClearCount: 0,
          };

      const isFinalVictory = this.canTriggerFinalVictory();
      let victoryRecord = {
        completed: isFinalVictory,
        rewardNewlyAwarded: isFinalVictory,
        campaignClearCount: finalSummary.campaignClearCount || 0,
      };
      if (
        isFinalVictory &&
        this.progress &&
        typeof this.progress.recordCampaignVictory === 'function'
      ) {
        victoryRecord = this.progress.recordCampaignVictory();
      }

      const postVictorySummary = this.progress ? this.progress.getSummary() : finalSummary;
      const achSummary = this.achievements
        ? this.achievements.getSummary()
        : { unlockedCount: 0, totalCount: 0, totalRewardPoints: 0 };

      this.state.completionSummary = {
        levelId: this.state.currentLevelId,
        levelName: level.name,
        score: this.state.score,
        timeRemaining: this.state.timeRemaining,
        completionTime: this.state.elapsedTime,
        timeBonus: bonuses.timeBonus,
        resourceBonus: bonuses.resourceBonus,
        levelMultiplier: bonuses.levelMultiplier || 1,
        movesUsed: this.state.movesUsed,
        pushesUsed: this.state.pushesUsed,
        maxComboInLevel: this.state.maxComboInLevel,
        efficiencyBonusPoints: bonuses.efficiencyBonusPoints,
        efficiencyBonusAwarded: bonuses.efficiencyBonusAwarded,
        efficiencyBonusLabel: bonuses.efficiencyBonusLabel,
        efficiencyBonusTargets: bonuses.efficiencyBonusTargets,
        newlyUnlockedAchievements: achResult.newlyUnlocked,
        achievementBonusPoints: achResult.newlyAwardedPoints,
        achievementsUnlockedCount: achSummary.unlockedCount,
        achievementsTotalCount: achSummary.totalCount,
        achievementTotalRewardPoints: achSummary.totalRewardPoints,
        newlyUnlockedLevelId: progressResult.newlyUnlockedLevelId,
        isFinalVictory,
        completedAllLevels:
          isFinalVictory ||
          postVictorySummary.completedCount >= postVictorySummary.total,
        completedCount: postVictorySummary.completedCount,
        totalLevels: postVictorySummary.total,
        campaignTotalScore:
          postVictorySummary.campaignScore ||
          postVictorySummary.totalBestScore ||
          this.state.score,
        campaignBestTotalScore:
          postVictorySummary.totalBestScore || this.state.score,
        campaignTotalTime:
          postVictorySummary.campaignTime || this.state.elapsedTime,
        campaignBestTotalTime:
          postVictorySummary.totalBestTime || this.state.elapsedTime,
        campaignClearCount: victoryRecord.campaignClearCount || 1,
        campaignRewardNewlyAwarded: Boolean(victoryRecord.rewardNewlyAwarded),
        hasNextLevel: Boolean(
          this.state.levelRegistry.getNextLevel(this.state.currentLevelId)
        ),
      };

      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.input.clear();

      if (isFinalVictory) {
        this.emitSound('campaign_victory', { levelId: this.state.currentLevelId });
        if (BombSweep.EffectsSystem) {
          const effectsOpts = this.getEffectsOptions();
          const reduced = effectsOpts.reducedMotion;
          BombSweep.EffectsSystem.spawnVictoryFireworks(
            this.state,
            this.config,
            this.state.arena,
            effectsOpts
          );
          if (!reduced) {
            BombSweep.EffectsSystem.spawnVictoryFireworks(
              this.state,
              this.config,
              this.state.arena,
              effectsOpts
            );
          }
          this.state.celebrationTimer = reduced ? 1.5 : 4.5;
          this.state.celebrationCooldown = 0.4;
        }
        this.state.setMode(BombSweep.GAME_MODES.FINAL_VICTORY);
      } else {
        this.emitSound('level_complete', { levelId: this.state.currentLevelId });
        this.state.setMode(BombSweep.GAME_MODES.LEVEL_COMPLETE);
      }

      return true;
    }

    failLevel(reason) {
      if (BombSweep.ScoringSystem) {
        BombSweep.ScoringSystem.resetCombo(this.state);
      }
      this.emitSound('level_fail', { reason });
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.failureReason = reason;
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.LEVEL_FAILED);
    }

    triggerGameOver(reason) {
      if (BombSweep.ScoringSystem) {
        BombSweep.ScoringSystem.resetCombo(this.state);
      }
      this.emitSound('level_fail', { reason });
      if (this.audio && typeof this.audio.stopMusic === 'function') {
        this.audio.stopMusic();
      }
      this.state.failureReason = reason;
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.GAME_OVER);
    }

    render() {
      this.diagnostics.particles = this.state.particles ? this.state.particles.length : 0;
      this.diagnostics.explosions = this.state.explosions ? this.state.explosions.length : 0;
      this.renderer.render(this.state, this.diagnostics);
    }

    destroy() {
      this.stopLoop();
      this.input.destroy();
      if (typeof document !== 'undefined' && this.visibilityListenerAttached) {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        this.visibilityListenerAttached = false;
      }
      if (typeof this.unsubscribeModeListener === 'function') {
        this.unsubscribeModeListener();
        this.unsubscribeModeListener = null;
      }
      if (this.audio && typeof this.audio.destroy === 'function') {
        this.audio.destroy();
      }
    }
  }

  BombSweep.Game = Game;
})(window);
