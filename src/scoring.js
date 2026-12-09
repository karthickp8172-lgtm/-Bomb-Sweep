(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function getLevelScoringConfig(levelConfig, config) {
    const levelScoring =
      levelConfig && levelConfig.scoring ? levelConfig.scoring : {};
    const bombCfg = config.BOMB;
    const scoreCfg = config.SCORING || {};

    return {
      perBomb:
        typeof levelScoring.perBomb === 'number'
          ? levelScoring.perBomb
          : bombCfg.SCORE_PER_BOMB,
      perFuseSecond:
        typeof levelScoring.perFuseSecond === 'number'
          ? levelScoring.perFuseSecond
          : bombCfg.SCORE_PER_FUSE_SECOND,
      perTimeRemainingSecond:
        typeof levelScoring.perTimeRemainingSecond === 'number'
          ? levelScoring.perTimeRemainingSecond
          : bombCfg.SCORE_PER_TIME_SECOND,
      perRemainingMove:
        typeof levelScoring.perRemainingMove === 'number'
          ? levelScoring.perRemainingMove
          : 0,
      perRemainingPush:
        typeof levelScoring.perRemainingPush === 'number'
          ? levelScoring.perRemainingPush
          : 0,
      comboStepRate:
        typeof levelScoring.comboStepRate === 'number'
          ? levelScoring.comboStepRate
          : scoreCfg.COMBO_STEP_RATE || 0.25,
      maxComboMultiplier:
        typeof levelScoring.maxComboMultiplier === 'number'
          ? levelScoring.maxComboMultiplier
          : scoreCfg.MAX_COMBO_MULTIPLIER || 2.5,
      levelMultiplier:
        typeof levelScoring.levelMultiplier === 'number' &&
        levelScoring.levelMultiplier > 0
          ? levelScoring.levelMultiplier
          : 1,
    };
  }

  function addScore(state, config, points, label = '') {
    const amount = Math.max(0, Math.round(points));
    if (amount <= 0) {
      return 0;
    }

    const scoreCfg = config.SCORING || {};
    state.score += amount;
    state.scorePulseRemaining = scoreCfg.SCORE_PULSE_SECONDS || 0.45;
    state.lastScoreDelta = {
      amount,
      label,
      elapsed: 0,
      duration: scoreCfg.SCORE_DELTA_DURATION || 1.25,
    };
    return amount;
  }

  function resetCombo(state) {
    state.comboCount = 0;
  }

  function calculateBombPlacement(state, config, bomb) {
    const cfg = getLevelScoringConfig(state.currentLevelConfig, config);
    const nextCombo = (state.comboCount || 0) + 1;
    const multiplier = Math.min(
      cfg.maxComboMultiplier,
      1 + (nextCombo - 1) * cfg.comboStepRate
    );

    const basePoints = cfg.perBomb;
    const fuseBonus = Math.round((bomb.fuseRemaining || 0) * cfg.perFuseSecond);
    const rawSubtotal = basePoints + fuseBonus;
    const totalPoints = Math.round(rawSubtotal * multiplier * cfg.levelMultiplier);
    const comboBonus = Math.max(0, Math.round(rawSubtotal * (multiplier - 1)));

    return {
      comboCount: nextCombo,
      multiplier,
      levelMultiplier: cfg.levelMultiplier,
      basePoints,
      fuseBonus,
      comboBonus,
      totalPoints,
    };
  }

  function applyBombPlacementScore(state, config, bomb) {
    const breakdown = calculateBombPlacement(state, config, bomb);
    state.comboCount = breakdown.comboCount;
    if (breakdown.comboCount > (state.maxComboInLevel || 0)) {
      state.maxComboInLevel = breakdown.comboCount;
    }

    const label =
      breakdown.comboCount >= 2 ? `COMBO x${breakdown.comboCount}` : 'SECURED';
    addScore(state, config, breakdown.totalPoints, label);
    return breakdown;
  }

  function calculateCompletionBonuses(state, config) {
    const level = state.currentLevelConfig;
    const cfg = getLevelScoringConfig(level, config);

    const timeBonus = Math.round(
      Math.max(0, state.timeRemaining) *
        cfg.perTimeRemainingSecond *
        cfg.levelMultiplier
    );
    const movesLeft = Math.max(0, state.limits.maxMoves - state.movesUsed);
    const pushesLeft = Math.max(0, state.limits.maxPushes - state.pushesUsed);
    const resourceBonus = Math.round(
      (movesLeft * cfg.perRemainingMove + pushesLeft * cfg.perRemainingPush) *
        cfg.levelMultiplier
    );

    let efficiencyBonusPoints = 0;
    let efficiencyBonusAwarded = false;
    const bonusCfg = level && level.efficiencyBonus;
    if (
      bonusCfg &&
      state.movesUsed <= bonusCfg.maxMovesForBonus &&
      state.pushesUsed <= bonusCfg.maxPushesForBonus
    ) {
      efficiencyBonusPoints = bonusCfg.bonusPoints;
      efficiencyBonusAwarded = true;
    }

    return {
      timeBonus,
      resourceBonus,
      levelMultiplier: cfg.levelMultiplier,
      movesLeft,
      pushesLeft,
      efficiencyBonusPoints,
      efficiencyBonusAwarded,
      efficiencyBonusLabel: bonusCfg ? bonusCfg.label : null,
      efficiencyBonusTargets: bonusCfg
        ? `<= ${bonusCfg.maxMovesForBonus} moves, <= ${bonusCfg.maxPushesForBonus} pushes`
        : null,
      totalCompletionBonus:
        timeBonus + resourceBonus + efficiencyBonusPoints,
    };
  }

  function updateHudAnimation(state, config, dt) {
    if (dt <= 0) {
      return;
    }

    const scoreCfg = config.SCORING || {};
    const lerpSpeed = scoreCfg.HUD_LERP_SPEED || 14;

    if (typeof state.displayScore !== 'number') {
      state.displayScore = state.score;
    } else if (state.displayScore !== state.score) {
      const diff = state.score - state.displayScore;
      if (Math.abs(diff) < 1) {
        state.displayScore = state.score;
      } else {
        state.displayScore += diff * Math.min(1, dt * lerpSpeed);
      }
    }

    if (state.scorePulseRemaining > 0) {
      state.scorePulseRemaining = Math.max(0, state.scorePulseRemaining - dt);
    }

    if (state.lastScoreDelta) {
      state.lastScoreDelta.elapsed += dt;
      if (state.lastScoreDelta.elapsed >= state.lastScoreDelta.duration) {
        state.lastScoreDelta = null;
      }
    }
  }

  BombSweep.ScoringSystem = Object.freeze({
    getLevelScoringConfig,
    addScore,
    resetCombo,
    calculateBombPlacement,
    applyBombPlacementScore,
    calculateCompletionBonuses,
    updateHudAnimation,
  });
})(window);
