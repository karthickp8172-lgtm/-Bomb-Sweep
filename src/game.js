(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  class Game {
    constructor({ config, state, input, renderer, progress, audio }) {
      this.config = config;
      this.state = state;
      this.input = input;
      this.renderer = renderer;
      this.progress = progress || null;
      this.audio = audio || null;

      this.rafId = null;
      this.isRunning = false;
      this.lastTimestamp = 0;

      this.tick = this.tick.bind(this);
    }

    emitSound(eventName, payload) {
      if (this.audio && typeof this.audio.play === 'function') {
        this.audio.play(eventName, payload);
      }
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

      if (this.state.pendingOutcome) {
        this.updateActiveExplosions(dt);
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
          this.handleBlockedResourceStep(stepRes);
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
            this.handleBlockedResourceStep(stepRes);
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
        onBombShocked: (hazard, bomb) =>
          this.emitSound('hazard_hit', { hazardId: hazard.id, bombId: bomb.id }),
        onPlayerKilled: (hazard) => {
          this.emitSound('hazard_hit', { hazardId: hazard.id });
          this.triggerGameOver(`Intercepted by Patrol Drone ${hazard.id}!`);
        },
      });
    }

    updateBombFuses(dt) {
      const ExplosionSystem = BombSweep.ExplosionSystem;
      let firstDetonated = null;
      const hooks = {
        onExplosion: (exp) => this.emitSound('explosion', exp),
        onObstacleDamaged: (obs) => this.emitSound('obstacle_hit', obs),
        onObstacleDestroyed: (obs) => this.emitSound('obstacle_destroy', obs),
      };

      for (let i = 0; i < this.state.bombs.length; i += 1) {
        const bomb = this.state.bombs[i];
        if (!bomb.fuseActive || bomb.secured || bomb.detonated) {
          continue;
        }

        bomb.fuseRemaining = Math.max(0, bomb.fuseRemaining - dt);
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
      ExplosionSystem.updateExplosions(this.state, this.config, dt, {
        onExplosion: (exp) => this.emitSound('explosion', exp),
        onObstacleDamaged: (obs) => this.emitSound('obstacle_hit', obs),
        onObstacleDestroyed: (obs) => this.emitSound('obstacle_destroy', obs),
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

    completeLevel() {
      const level = this.state.currentLevelConfig;
      const scoring = (level && level.scoring) || {};
      const perTimeSec =
        typeof scoring.perTimeRemainingSecond === 'number'
          ? scoring.perTimeRemainingSecond
          : this.config.BOMB.SCORE_PER_TIME_SECOND;
      const perMove =
        typeof scoring.perRemainingMove === 'number' ? scoring.perRemainingMove : 0;
      const perPush =
        typeof scoring.perRemainingPush === 'number' ? scoring.perRemainingPush : 0;

      const timeBonus = Math.round(this.state.timeRemaining * perTimeSec);
      const movesLeft = Math.max(0, this.state.limits.maxMoves - this.state.movesUsed);
      const pushesLeft = Math.max(0, this.state.limits.maxPushes - this.state.pushesUsed);
      const resourceBonus = movesLeft * perMove + pushesLeft * perPush;

      this.state.score += timeBonus + resourceBonus;

      let efficiencyBonusPoints = 0;
      let efficiencyBonusAwarded = false;
      const bonusCfg = level && level.efficiencyBonus;
      if (
        bonusCfg &&
        this.state.movesUsed <= bonusCfg.maxMovesForBonus &&
        this.state.pushesUsed <= bonusCfg.maxPushesForBonus
      ) {
        efficiencyBonusPoints = bonusCfg.bonusPoints;
        efficiencyBonusAwarded = true;
        this.state.score += efficiencyBonusPoints;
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

      this.state.completionSummary = {
        levelId: this.state.currentLevelId,
        levelName: level.name,
        score: this.state.score,
        timeRemaining: this.state.timeRemaining,
        completionTime: this.state.elapsedTime,
        timeBonus,
        resourceBonus,
        movesUsed: this.state.movesUsed,
        pushesUsed: this.state.pushesUsed,
        efficiencyBonusPoints,
        efficiencyBonusAwarded,
        efficiencyBonusLabel: bonusCfg ? bonusCfg.label : null,
        efficiencyBonusTargets: bonusCfg
          ? `<= ${bonusCfg.maxMovesForBonus} moves, <= ${bonusCfg.maxPushesForBonus} pushes`
          : null,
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

    triggerGameOver(reason) {
      this.state.failureReason = reason;
      this.input.clear();
      this.state.setMode(BombSweep.GAME_MODES.GAME_OVER);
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
