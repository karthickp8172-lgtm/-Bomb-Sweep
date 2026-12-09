(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function formatCompletionSeconds(seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) {
      return '--';
    }
    const whole = Math.floor(seconds);
    const mins = Math.floor(whole / 60);
    const secs = (seconds - mins * 60).toFixed(1).padStart(4, '0');
    return mins > 0 ? `${mins}m ${secs}s` : `${seconds.toFixed(1)}s`;
  }

  function bootstrap() {
    if (BombSweep._bootstrapped) {
      return;
    }
    BombSweep._bootstrapped = true;

    const canvas = document.getElementById('game-canvas');
    const stageElement = document.getElementById('canvas-stage');
    const frameElement = document.getElementById('canvas-frame');

    const titleScreen = document.getElementById('title-screen');
    const gameVersionPill = document.getElementById('game-version-pill');
    const selectedLevelLabel = document.getElementById('selected-level-label');
    const titleKeysMove = document.getElementById('title-keys-move');
    const titleKeysMoveAltWrap = document.getElementById('title-keys-move-alt-wrap');
    const titleKeysMoveAlt = document.getElementById('title-keys-move-alt');
    const titleKeysPause = document.getElementById('title-keys-pause');
    const titleKeysRestart = document.getElementById('title-keys-restart');
    const titleKeysBack = document.getElementById('title-keys-back');
    const startButton = document.getElementById('start-btn');
    const levelSelectButton = document.getElementById('level-select-btn');
    const achievementsButton = document.getElementById('achievements-btn');
    const settingsButton = document.getElementById('settings-btn');
    const creditsButton = document.getElementById('credits-btn');
    const tutorialButton = document.getElementById('tutorial-btn');

    const loadingScreen = document.getElementById('loading-screen');
    const bootErrorScreen = document.getElementById('boot-error-screen');
    const bootErrorMessage = document.getElementById('boot-error-message');
    const bootReloadButton = document.getElementById('boot-reload-btn');

    const tutorialScreen = document.getElementById('tutorial-screen');
    const tutorialStepCounter = document.getElementById('tutorial-step-counter');
    const tutorialSlideTag = document.getElementById('tutorial-slide-tag');
    const tutorialSlideTitle = document.getElementById('tutorial-slide-title');
    const tutorialSlideDesc = document.getElementById('tutorial-slide-desc');
    const tutorialSlideTips = document.getElementById('tutorial-slide-tips');
    const tutorialPrevButton = document.getElementById('tutorial-prev-btn');
    const tutorialNextButton = document.getElementById('tutorial-next-btn');
    const tutorialFinishButton = document.getElementById('tutorial-finish-btn');
    const tutorialSkipButton = document.getElementById('tutorial-skip-btn');

    const creditsScreen = document.getElementById('credits-screen');
    const creditsVersionLabel = document.getElementById('credits-version-label');
    const creditsBackButton = document.getElementById('credits-back-btn');

    const levelSelectScreen = document.getElementById('level-select-screen');
    const levelGrid = document.getElementById('level-grid');
    const campaignCompleteBadge = document.getElementById('campaign-complete-badge');
    const progressSummary = document.getElementById('progress-summary');
    const resetProgressButton = document.getElementById('reset-progress-btn');
    const cancelResetButton = document.getElementById('cancel-reset-btn');
    const launchSelectedButton = document.getElementById('launch-selected-btn');
    const backToTitleButton = document.getElementById('back-to-title-btn');

    const achievementsScreen = document.getElementById('achievements-screen');
    const achievementsGrid = document.getElementById('achievements-grid');
    const achievementsSummary = document.getElementById('achievements-summary');
    const achievementsPoints = document.getElementById('achievements-points');
    const achievementsBackButton = document.getElementById('achievements-back-btn');

    const settingsScreen = document.getElementById('settings-screen');
    const musicVolumeSlider = document.getElementById('music-volume-slider');
    const musicVolumeValue = document.getElementById('music-volume-value');
    const sfxVolumeSlider = document.getElementById('sfx-volume-slider');
    const sfxVolumeValue = document.getElementById('sfx-volume-value');
    const muteToggle = document.getElementById('mute-toggle');
    const reducedMotionToggle = document.getElementById('reduced-motion-toggle');
    const reducedEffectsToggle = document.getElementById('reduced-effects-toggle');
    const highContrastToggle = document.getElementById('high-contrast-toggle');
    const difficultyGroup = document.getElementById('difficulty-group');
    const difficultyDesc = document.getElementById('difficulty-desc');
    const textScaleGroup = document.getElementById('text-scale-group');
    const controlsBindingsGrid = document.getElementById('controls-bindings-grid');
    const controlsValidationMsg = document.getElementById('controls-validation-msg');
    const restoreDefaultsButton = document.getElementById('restore-defaults-btn');
    const settingsResetConfirm = document.getElementById('settings-reset-confirm');
    const confirmRestoreDefaultsBtn = document.getElementById('confirm-restore-defaults-btn');
    const cancelRestoreDefaultsBtn = document.getElementById('cancel-restore-defaults-btn');
    const testSfxButton = document.getElementById('test-sfx-btn');
    const replayTutorialButton = document.getElementById('replay-tutorial-btn');
    const settingsBackButton = document.getElementById('settings-back-btn');

    const pauseMenuScreen = document.getElementById('pause-menu-screen');
    const pauseResumeButton = document.getElementById('pause-resume-btn');
    const pauseSettingsButton = document.getElementById('pause-settings-btn');
    const pauseRestartButton = document.getElementById('pause-restart-btn');
    const pauseTitleButton = document.getElementById('pause-title-btn');

    const levelTransition = document.getElementById('level-transition');
    const transitionTitle = document.getElementById('transition-title');
    const transitionMeta = document.getElementById('transition-meta');

    const levelResultScreen = document.getElementById('level-result-screen');
    const resultBadge = document.getElementById('result-badge');
    const resultTitle = document.getElementById('result-title');
    const resultMessage = document.getElementById('result-message');
    const resultStats = document.getElementById('result-stats');
    const resultNextButton = document.getElementById('result-next-btn');
    const resultRetryButton = document.getElementById('result-retry-btn');
    const resultLevelsButton = document.getElementById('result-levels-btn');
    const resultTitleButton = document.getElementById('result-title-btn');

    const finalVictoryScreen = document.getElementById('final-victory-screen');
    const victoryBadge = document.getElementById('victory-badge');
    const victoryTitle = document.getElementById('victory-title');
    const victoryMessage = document.getElementById('victory-message');
    const victoryStats = document.getElementById('victory-stats');
    const victoryAchievements = document.getElementById('victory-achievements');
    const victoryNewGameConfirm = document.getElementById('victory-new-game-confirm');
    const victoryConfirmNewGameBtn = document.getElementById('victory-confirm-new-game-btn');
    const victoryCancelNewGameBtn = document.getElementById('victory-cancel-new-game-btn');
    const victoryActions = document.getElementById('victory-actions');
    const victoryReplayButton = document.getElementById('victory-replay-btn');
    const victoryLevelsButton = document.getElementById('victory-levels-btn');
    const victoryNewGameButton = document.getElementById('victory-new-game-btn');
    const victoryAchievementsButton = document.getElementById('victory-achievements-btn');

    if (
      !canvas ||
      !stageElement ||
      !frameElement ||
      !titleScreen ||
      !startButton ||
      !levelSelectScreen ||
      !levelGrid ||
      !levelResultScreen
    ) {
      throw new Error('Required DOM elements for Bomb Sweep could not be found.');
    }

    const config = BombSweep.CONFIG;
    const levelRegistry = BombSweep.LevelRegistry;
    const progress = new BombSweep.ProgressManager(
      levelRegistry,
      config.GAME.STORAGE_KEY
    );
    const achievements = BombSweep.AchievementManager
      ? new BombSweep.AchievementManager(config.GAME.ACHIEVEMENTS_STORAGE_KEY)
      : null;
    const audio = BombSweep.AudioManager
      ? new BombSweep.AudioManager({ storageKey: config.GAME.SETTINGS_STORAGE_KEY })
      : null;
    const state = new BombSweep.StateManager(config, levelRegistry);
    const renderer = new BombSweep.Renderer(canvas, stageElement, frameElement, config);

    let game = null;
    let transitionTimerId = null;
    let resetArmed = false;
    let listeningAction = null;
    let tutorialStepIndex = 0;
    let launchAfterTutorial = false;

    const TUTORIAL_SLIDES = [
      {
        tag: '01 // MOVEMENT & PUSHING',
        title: 'Push Timed Bombs One Cell At A Time',
        desc: 'Move your operator using WASD or Arrow Keys (configurable in Settings). Walk behind a bomb to push it forward one open tile.',
        tips: [
          'Bombs stay stationary until pushed and cannot pass through walls, closed gates, or other bombs.',
          'Each step and push counts toward your sector MOVES and PUSHES budget shown in the top HUD.',
        ],
      },
      {
        tag: '02 // FUSES & SAFE ZONES',
        title: 'Secure Warheads Before Detonation',
        desc: 'Watch every bomb countdown inside the HUD pills and on each warhead. Push bombs onto glowing green SAFE zones to disarm them permanently.',
        tips: [
          'Later maze and expert sectors require matching each bomb ID (B1->Z1, B2->Z2) to its designated containment pad.',
          'Detonations chain-trigger adjacent bombs and destroy wooden crates within blast range!',
        ],
      },
      {
        tag: '03 // SWITCHES, GATES & OBSTACLES',
        title: 'Manipulate Sector Locks & Paths',
        desc: 'Step onto cyan floor switches to unlock laser bulkhead gates. Some switches toggle on/off while latch switches stay unlocked.',
        tips: [
          'Plan your route before pushing a bomb against corners or narrow corridor walls.',
          'Wooden crates can block paths or protect targets; reinforced crates take multiple hits.',
        ],
      },
      {
        tag: '04 // HAZARDS, SCORING & PROGRESSION',
        title: 'Evade Patrol Drones & Beat All 5 Sectors',
        desc: 'Armed patrol drones telegraph their next tile with an orange "!" warning. Stepping into a drone ends the run, while hitting a bomb cuts its fuse.',
        tips: [
          'Chain rapid placements for Combo Multipliers, unlock 6 Career Milestones, and clear Sector 05 for Ultimate Victory!',
          'Press P or Space anytime to pause, open Settings, adjust difficulty/accessibility, or press F3 for perf stats.',
        ],
      },
    ];

    function getTutorialKey() {
      return config.GAME.TUTORIAL_STORAGE_KEY || 'bomb_sweep_tutorial_v1';
    }

    function hasCompletedTutorial() {
      try {
        if (!global.localStorage) {
          return true;
        }
        const raw = global.localStorage.getItem(getTutorialKey());
        if (!raw) {
          return false;
        }
        const parsed = JSON.parse(raw);
        return Boolean(parsed && parsed.completed === true);
      } catch (_err) {
        return false;
      }
    }

    function markTutorialCompleted() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(
            getTutorialKey(),
            JSON.stringify({ completed: true, version: BombSweep.VERSION || '1.0.0' })
          );
        }
      } catch (_err) {
        // Ignore storage errors cleanly
      }
    }

    function renderTutorialSlide() {
      if (!tutorialScreen) {
        return;
      }
      const total = TUTORIAL_SLIDES.length;
      const clampedIdx = Math.max(0, Math.min(total - 1, tutorialStepIndex));
      tutorialStepIndex = clampedIdx;
      const slide = TUTORIAL_SLIDES[clampedIdx];

      if (tutorialStepCounter) {
        tutorialStepCounter.textContent = `STEP ${clampedIdx + 1} / ${total}`;
      }
      if (tutorialSlideTag) {
        tutorialSlideTag.textContent = slide.tag;
      }
      if (tutorialSlideTitle) {
        tutorialSlideTitle.textContent = slide.title;
      }
      if (tutorialSlideDesc) {
        tutorialSlideDesc.textContent = slide.desc;
      }
      if (tutorialSlideTips) {
        tutorialSlideTips.innerHTML = '';
        for (let i = 0; i < slide.tips.length; i += 1) {
          const li = document.createElement('li');
          li.textContent = slide.tips[i];
          tutorialSlideTips.appendChild(li);
        }
      }
      if (tutorialPrevButton) {
        tutorialPrevButton.disabled = clampedIdx === 0;
      }
      const isLast = clampedIdx === total - 1;
      if (tutorialNextButton) {
        tutorialNextButton.classList.toggle('is-hidden', isLast);
      }
      if (tutorialFinishButton) {
        tutorialFinishButton.classList.toggle('is-hidden', !isLast);
        tutorialFinishButton.textContent = launchAfterTutorial ? 'Begin Mission' : 'Done';
      }
      if (tutorialSkipButton) {
        tutorialSkipButton.textContent = launchAfterTutorial ? 'Skip Tutorial' : 'Return to Menu';
      }
    }

    function startTutorialFlow({ launchMission = false } = {}) {
      tutorialStepIndex = 0;
      launchAfterTutorial = Boolean(launchMission);
      renderTutorialSlide();
      game.openTutorial();
    }

    function completeTutorialFlow() {
      markTutorialCompleted();
      const shouldLaunch = launchAfterTutorial;
      launchAfterTutorial = false;
      if (shouldLaunch) {
        launchLevelWithTransition();
      } else {
        game.returnToTitle();
      }
    }

    function showFatalBootError(message) {
      if (loadingScreen) {
        loadingScreen.classList.add('is-hidden');
      }
      if (bootErrorMessage && message) {
        bootErrorMessage.textContent = message;
      }
      if (bootErrorScreen) {
        bootErrorScreen.classList.remove('is-hidden');
      }
    }

    const input = new BombSweep.InputHandler(config, {
      onTogglePause: () => {
        if (game) {
          game.togglePause();
        }
      },
      onRestart: () => {
        if (game) {
          game.restartLevel();
        }
      },
      onReturnToTitle: () => {
        if (game) {
          game.returnToTitle();
        }
      },
    });

    game = new BombSweep.Game({
      config,
      state,
      input,
      renderer,
      progress,
      audio,
      achievements,
    });

    function disarmResetConfirmation() {
      resetArmed = false;
      if (resetProgressButton) {
        resetProgressButton.textContent = 'Reset Progress';
        resetProgressButton.classList.remove('is-armed');
      }
      if (cancelResetButton) {
        cancelResetButton.classList.add('is-hidden');
      }
    }

    function disarmNewGameConfirmation() {
      if (victoryNewGameConfirm) {
        victoryNewGameConfirm.classList.add('is-hidden');
      }
      if (victoryActions) {
        victoryActions.classList.remove('is-hidden');
      }
    }

    function disarmRestoreDefaultsConfirmation() {
      if (settingsResetConfirm) {
        settingsResetConfirm.classList.add('is-hidden');
      }
    }

    function setControlsValidation(text, kind = '') {
      if (!controlsValidationMsg) {
        return;
      }
      controlsValidationMsg.textContent = text || '';
      controlsValidationMsg.classList.remove('is-error', 'is-ok');
      if (kind === 'error') {
        controlsValidationMsg.classList.add('is-error');
      } else if (kind === 'ok') {
        controlsValidationMsg.classList.add('is-ok');
      }
    }

    function cancelControlCapture() {
      if (listeningAction !== null) {
        listeningAction = null;
        input.setCapturePaused(false);
        if (audio) {
          renderControlsEditor(audio.getSettings());
        }
      }
    }

    function renderControlsEditor(settings) {
      if (!controlsBindingsGrid) {
        return;
      }
      const controls = (settings && settings.controls) || config.CONTROLS;
      const actions = config.CONTROL_ACTIONS || [];
      const fmt = BombSweep.formatKeyCode || ((c) => c);
      controlsBindingsGrid.innerHTML = '';

      for (let i = 0; i < actions.length; i += 1) {
        const entry = actions[i];
        const codes = controls[entry.action] || [];
        const isListening = listeningAction === entry.action;

        const row = document.createElement('div');
        row.className = 'control-bind-row';
        row.setAttribute('role', 'listitem');

        const label = document.createElement('span');
        label.className = 'control-bind-label';
        label.textContent = entry.label;

        const keysWrap = document.createElement('div');
        keysWrap.className = 'control-bind-keys';

        const bindBtn = document.createElement('button');
        bindBtn.type = 'button';
        bindBtn.className = 'bind-btn';
        bindBtn.dataset.controlAction = entry.action;
        bindBtn.dataset.controlLabel = entry.label;
        if (isListening) {
          bindBtn.classList.add('is-listening');
          bindBtn.textContent = 'Press key...';
        } else {
          bindBtn.textContent = fmt(codes[0]);
        }

        keysWrap.appendChild(bindBtn);

        if (codes.length > 1) {
          const secSpan = document.createElement('span');
          secSpan.className = 'bind-secondary';
          secSpan.textContent = `+${fmt(codes[1])}`;
          keysWrap.appendChild(secSpan);
        }

        row.appendChild(label);
        row.appendChild(keysWrap);
        controlsBindingsGrid.appendChild(row);
      }
    }

    function showLevelTransition(levelConfig) {
      if (!levelTransition || !transitionTitle || !transitionMeta || !levelConfig) {
        return;
      }
      if (transitionTimerId !== null) {
        global.clearTimeout(transitionTimerId);
        transitionTimerId = null;
      }
      transitionTitle.textContent = `${levelConfig.code} // ${levelConfig.name.toUpperCase()}`;
      transitionMeta.textContent = `${levelConfig.difficulty} • ${levelConfig.bombs.length} BOMBS • ${levelConfig.limits.timeSeconds}s`;

      // Restart CSS animation cleanly
      levelTransition.classList.remove('is-hidden');
      levelTransition.style.animation = 'none';
      void levelTransition.offsetWidth;
      levelTransition.style.animation = '';

      transitionTimerId = global.setTimeout(() => {
        levelTransition.classList.add('is-hidden');
        transitionTimerId = null;
      }, 1100);
    }

    function launchLevelWithTransition(levelId) {
      if (audio) {
        audio.unlock();
      }
      const targetId =
        typeof levelId === 'number' ? levelId : progress.getSelectedLevelId();
      const started = game.startGame(targetId);
      if (started) {
        showLevelTransition(state.currentLevelConfig);
      }
      return started;
    }

    function updateSelectedLevelLabel() {
      const selectedId = progress.getSelectedLevelId();
      const level = levelRegistry.getById(selectedId) || levelRegistry.getFirstLevel();
      if (selectedLevelLabel && level) {
        selectedLevelLabel.textContent = `ACTIVE: ${level.code} // ${level.name.toUpperCase()} (${level.difficulty})`;
      }
    }

    function renderLevelSelectGrid() {
      const summary = progress.getSummary();
      if (progressSummary) {
        progressSummary.textContent = `${summary.completedCount} / ${summary.total} COMPLETED (${summary.unlockedCount} UNLOCKED)`;
      }
      if (campaignCompleteBadge) {
        if (summary.campaignCompleted) {
          campaignCompleteBadge.classList.remove('is-hidden');
          campaignCompleteBadge.textContent =
            summary.campaignClearCount > 1
              ? `★ CAMPAIGN COMPLETED (${summary.campaignClearCount}x)`
              : '★ CAMPAIGN COMPLETED';
        } else {
          campaignCompleteBadge.classList.add('is-hidden');
        }
      }

      const selectedId = progress.getSelectedLevelId();
      const levels = levelRegistry.getAll();
      levelGrid.innerHTML = '';

      for (let i = 0; i < levels.length; i += 1) {
        const level = levels[i];
        const unlocked = progress.isUnlocked(level.id);
        const completed = progress.isCompleted(level.id);
        const bestScore = progress.getBestScore(level.id);
        const bestTime = progress.getBestTime(level.id);
        const isSelected = level.id === selectedId;
        const prereq = progress.getPrerequisiteLevel(level.id);

        const card = document.createElement('article');
        card.className = 'level-card';
        card.setAttribute('role', 'listitem');
        card.dataset.levelId = String(level.id);

        if (unlocked) {
          card.classList.add('is-unlocked');
        } else {
          card.classList.add('is-locked');
        }
        if (completed) {
          card.classList.add('is-completed');
        }
        if (isSelected && unlocked) {
          card.classList.add('is-selected');
        }

        const top = document.createElement('div');
        top.className = 'level-card-top';

        const leftBadges = document.createElement('div');
        leftBadges.className = 'level-badges';

        const codeSpan = document.createElement('span');
        codeSpan.className = 'level-code';
        codeSpan.textContent = level.code;

        const diffBadge = document.createElement('span');
        diffBadge.className = `level-difficulty is-${level.difficulty.toLowerCase()}`;
        diffBadge.textContent = level.difficulty;

        leftBadges.appendChild(codeSpan);
        leftBadges.appendChild(diffBadge);

        const rightBadges = document.createElement('div');
        rightBadges.className = 'level-badges';

        if (isSelected && unlocked) {
          const activePill = document.createElement('span');
          activePill.className = 'level-status-pill is-active';
          activePill.textContent = 'ACTIVE';
          rightBadges.appendChild(activePill);
        }

        const statusPill = document.createElement('span');
        statusPill.className = 'level-status-pill';
        if (completed) {
          statusPill.classList.add('is-completed');
          statusPill.textContent = '✓ COMPLETED';
        } else if (unlocked) {
          statusPill.classList.add('is-unlocked');
          statusPill.textContent = 'UNLOCKED';
        } else {
          statusPill.classList.add('is-locked');
          statusPill.textContent = 'LOCKED';
        }
        rightBadges.appendChild(statusPill);

        top.appendChild(leftBadges);
        top.appendChild(rightBadges);

        const titleEl = document.createElement('h3');
        titleEl.className = 'level-name';
        titleEl.textContent = level.name;

        const metaEl = document.createElement('p');
        metaEl.className = 'level-meta';
        const switchesText =
          level.switches.length > 0 ? ` • ${level.switches.length} Switches` : '';
        const hazardsText =
          level.hazards.length > 0 ? ` • ${level.hazards.length} Hazards` : '';
        metaEl.textContent = `${level.grid.cols}x${level.grid.rows} • ${level.bombs.length} Bombs • ${level.limits.timeSeconds}s${switchesText}${hazardsText}`;

        const descEl = document.createElement('p');
        descEl.className = 'level-desc';
        descEl.textContent = unlocked
          ? level.description
          : prereq
            ? `Complete ${prereq.code} (${prereq.name}) to unlock.`
            : level.description;

        const bottom = document.createElement('div');
        bottom.className = 'level-card-bottom';

        const bestEl = document.createElement('span');
        bestEl.className = 'level-best';
        if (completed) {
          bestEl.textContent = `BEST: ${bestScore} PTS • ${formatCompletionSeconds(bestTime)}`;
        } else if (unlocked && bestScore > 0) {
          bestEl.textContent = `BEST RECORD: ${bestScore} PTS • ${formatCompletionSeconds(bestTime)}`;
        } else if (unlocked) {
          bestEl.textContent = 'BEST: NOT CLEARED';
        } else {
          bestEl.textContent = bestScore > 0 ? `LOCKED • RECORD: ${bestScore} PTS` : 'LOCKED SECTOR';
        }

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'level-play-btn';
        playBtn.disabled = !unlocked;
        playBtn.dataset.levelId = String(level.id);
        playBtn.textContent = completed ? 'Replay' : unlocked ? 'Play' : 'Locked';

        bottom.appendChild(bestEl);
        bottom.appendChild(playBtn);

        card.appendChild(top);
        card.appendChild(titleEl);
        card.appendChild(metaEl);
        card.appendChild(descEl);
        card.appendChild(bottom);

        levelGrid.appendChild(card);
      }

      if (launchSelectedButton) {
        const activeLevel = levelRegistry.getById(selectedId);
        launchSelectedButton.textContent = activeLevel
          ? `Play ${activeLevel.code}`
          : 'Play Active';
      }
    }

    function renderAchievementsGrid() {
      if (!achievements || !achievementsGrid) {
        return;
      }

      const summary = achievements.getSummary();
      if (achievementsSummary) {
        achievementsSummary.textContent = `${summary.unlockedCount} / ${summary.totalCount} UNLOCKED`;
      }
      if (achievementsPoints) {
        achievementsPoints.textContent = `TOTAL BONUS EARNED: ${summary.totalRewardPoints} PTS`;
      }

      const list = achievements.getAllWithStatus();
      achievementsGrid.innerHTML = '';

      for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        const card = document.createElement('article');
        card.className = 'achievement-card';
        card.setAttribute('role', 'listitem');
        card.classList.add(item.unlocked ? 'is-unlocked' : 'is-locked');

        const top = document.createElement('div');
        top.className = 'achievement-top';

        const titleEl = document.createElement('h3');
        titleEl.className = 'achievement-title';
        titleEl.textContent = item.title;

        const pill = document.createElement('span');
        pill.className = 'level-status-pill';
        pill.classList.add(item.unlocked ? 'is-completed' : 'is-locked');
        pill.textContent = item.unlocked ? '✓ UNLOCKED' : 'LOCKED';

        top.appendChild(titleEl);
        top.appendChild(pill);

        const descEl = document.createElement('p');
        descEl.className = 'achievement-desc';
        descEl.textContent = item.description;

        const rewardEl = document.createElement('span');
        rewardEl.className = 'achievement-reward';
        rewardEl.textContent = item.unlocked
          ? `REWARD CLAIMED: +${item.rewardPoints} PTS`
          : `REWARD: +${item.rewardPoints} PTS`;

        card.appendChild(top);
        card.appendChild(descEl);
        card.appendChild(rewardEl);

        achievementsGrid.appendChild(card);
      }
    }

    function renderResultOverlay(mode) {
      const isVictory = mode === BombSweep.GAME_MODES.LEVEL_COMPLETE;
      const summary = state.completionSummary || {};
      const isUltimateVictory = isVictory && !summary.hasNextLevel && summary.completedAllLevels;
      const resultCard = levelResultScreen.querySelector('.result-card');
      if (resultCard) {
        resultCard.classList.toggle('is-ultimate', Boolean(isUltimateVictory));
      }

      resultBadge.classList.toggle('is-success', isVictory);
      resultBadge.classList.toggle('is-danger', !isVictory);

      if (isVictory) {
        if (isUltimateVictory) {
          resultBadge.textContent = `ALL ${summary.totalLevels} SECTORS CLEARED // ULTIMATE VICTORY`;
          resultTitle.textContent = 'CAMPAIGN COMPLETE!';
          resultMessage.textContent = `Ultimate Bomb Sweep neutralized! Total Career Score: ${summary.campaignTotalScore} PTS.`;
        } else {
          resultBadge.textContent = 'SECTOR CLEARED';
          resultTitle.textContent = 'LEVEL COMPLETE';
          resultMessage.textContent = summary.newlyUnlockedLevelId
            ? `Sector ${summary.levelName} secured! Level ${summary.newlyUnlockedLevelId} is now unlocked.`
            : `Sector ${summary.levelName} secured!`;
        }

        const multRow =
          summary.levelMultiplier > 1
            ? `
          <div class="result-stat-item" style="grid-column: span 2;">
            <span class="result-stat-label">FINAL SECTOR SCORE MULTIPLIER</span>
            <span class="result-stat-value">x${summary.levelMultiplier} ACTIVE</span>
          </div>`
            : '';

        const resourceRow =
          summary.resourceBonus > 0
            ? `
          <div class="result-stat-item">
            <span class="result-stat-label">TIME BONUS</span>
            <span class="result-stat-value">+${summary.timeBonus || 0}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">RESOURCE BONUS</span>
            <span class="result-stat-value">+${summary.resourceBonus}</span>
          </div>`
            : '';

        const bonusRow = summary.efficiencyBonusLabel
          ? `
          <div class="result-stat-item" style="grid-column: span 2;">
            <span class="result-stat-label">${summary.efficiencyBonusLabel}</span>
            <span class="result-stat-value">${
              summary.efficiencyBonusAwarded
                ? `+${summary.efficiencyBonusPoints} PTS`
                : `0 PTS (${summary.efficiencyBonusTargets})`
            }</span>
          </div>`
          : '';

        const achRow =
          summary.newlyUnlockedAchievements &&
          summary.newlyUnlockedAchievements.length > 0
            ? `
          <div class="result-achievements" style="grid-column: span 2;">
            <strong>ACHIEVEMENT UNLOCKED (+${summary.achievementBonusPoints} PTS)</strong>
            <span>${summary.newlyUnlockedAchievements.map((a) => a.title).join(' • ')}</span>
          </div>`
            : '';

        resultStats.innerHTML = `
          <div class="result-stat-item">
            <span class="result-stat-label">SCORE</span>
            <span class="result-stat-value">${summary.score || 0}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">CLEAR TIME / LEFT</span>
            <span class="result-stat-value">${formatCompletionSeconds(summary.completionTime)} / ${Math.ceil(summary.timeRemaining || 0)}s</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">MOVES USED</span>
            <span class="result-stat-value">${summary.movesUsed || 0}/${state.limits.maxMoves}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">PUSHES USED</span>
            <span class="result-stat-value">${summary.pushesUsed || 0}/${state.limits.maxPushes}</span>
          </div>
          ${multRow}
          ${resourceRow}
          ${bonusRow}
          ${achRow}
        `;

        resultNextButton.textContent = summary.hasNextLevel
          ? 'Continue'
          : isUltimateVictory
            ? 'View Achievements'
            : 'Level Select';
        resultNextButton.classList.remove('is-hidden');
        resultRetryButton.textContent = 'Replay Level';
      } else if (mode === BombSweep.GAME_MODES.GAME_OVER) {
        resultBadge.textContent = 'UNIT ELIMINATED';
        resultTitle.textContent = 'GAME OVER';
        resultMessage.textContent =
          state.failureReason || 'Player caught in bomb detonation.';

        resultStats.innerHTML = `
          <div class="result-stat-item">
            <span class="result-stat-label">BOMBS SECURED</span>
            <span class="result-stat-value">${state.getSecuredCount()}/${state.getTotalBombs()}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">SCORE</span>
            <span class="result-stat-value">${state.score}</span>
          </div>
        `;

        resultNextButton.classList.add('is-hidden');
        resultRetryButton.textContent = 'Retry Level';
      } else {
        resultBadge.textContent = 'MISSION FAILED';
        resultTitle.textContent = 'SWEEP FAILED';
        resultMessage.textContent =
          state.failureReason || 'A bomb detonated before reaching a safe zone.';

        resultStats.innerHTML = `
          <div class="result-stat-item">
            <span class="result-stat-label">BOMBS SECURED</span>
            <span class="result-stat-value">${state.getSecuredCount()}/${state.getTotalBombs()}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">TIME LEFT</span>
            <span class="result-stat-value">${Math.ceil(state.timeRemaining)}s</span>
          </div>
        `;

        resultNextButton.classList.add('is-hidden');
        resultRetryButton.textContent = 'Retry Level';
      }
    }

    function syncSettingsUI(settings) {
      if (!settings) {
        return;
      }
      const musicPct = Math.round(settings.musicVolume * 100);
      const sfxPct = Math.round(settings.sfxVolume * 100);

      if (musicVolumeSlider) {
        musicVolumeSlider.value = String(musicPct);
      }
      if (musicVolumeValue) {
        musicVolumeValue.textContent = `${musicPct}%`;
      }
      if (sfxVolumeSlider) {
        sfxVolumeSlider.value = String(sfxPct);
      }
      if (sfxVolumeValue) {
        sfxVolumeValue.textContent = `${sfxPct}%`;
      }
      if (muteToggle) {
        muteToggle.textContent = settings.muted ? 'ON' : 'OFF';
        muteToggle.classList.toggle('is-active', settings.muted);
        muteToggle.setAttribute('aria-pressed', String(settings.muted));
      }
      if (reducedMotionToggle) {
        reducedMotionToggle.textContent = settings.reducedMotion ? 'ON' : 'OFF';
        reducedMotionToggle.classList.toggle('is-active', settings.reducedMotion);
        reducedMotionToggle.setAttribute('aria-pressed', String(settings.reducedMotion));
      }
      if (reducedEffectsToggle) {
        const re = Boolean(settings.reducedEffects);
        reducedEffectsToggle.textContent = re ? 'ON' : 'OFF';
        reducedEffectsToggle.classList.toggle('is-active', re);
        reducedEffectsToggle.setAttribute('aria-pressed', String(re));
      }
      if (highContrastToggle) {
        const hc = Boolean(settings.highContrast);
        highContrastToggle.textContent = hc ? 'ON' : 'OFF';
        highContrastToggle.classList.toggle('is-active', hc);
        highContrastToggle.setAttribute('aria-pressed', String(hc));
      }
      if (difficultyGroup) {
        const diffBtns = difficultyGroup.querySelectorAll('[data-difficulty]');
        for (let i = 0; i < diffBtns.length; i += 1) {
          diffBtns[i].classList.toggle(
            'is-active',
            diffBtns[i].dataset.difficulty === settings.difficulty
          );
        }
      }
      if (difficultyDesc) {
        const profiles = config.DIFFICULTY_PROFILES || {};
        const activeProfile = profiles[settings.difficulty] || profiles.standard;
        if (activeProfile) {
          difficultyDesc.textContent = activeProfile.description;
        }
      }
      if (textScaleGroup) {
        const scaleBtns = textScaleGroup.querySelectorAll('[data-text-scale]');
        for (let i = 0; i < scaleBtns.length; i += 1) {
          scaleBtns[i].classList.toggle(
            'is-active',
            scaleBtns[i].dataset.textScale === settings.textScale
          );
        }
      }

      renderControlsEditor(settings);
      updateTitleControlsCard(settings.controls);

      if (document.body) {
        document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
        document.body.classList.toggle('reduced-effects', Boolean(settings.reducedEffects));
        document.body.classList.toggle('high-contrast', Boolean(settings.highContrast));
        document.body.setAttribute('data-text-scale', settings.textScale || 'normal');
      }

      if (game && typeof game.applySettings === 'function') {
        game.applySettings(settings);
      } else {
        renderer.setReducedMotion(Boolean(settings.reducedMotion));
        renderer.setReducedEffects(Boolean(settings.reducedEffects));
      }
    }

    function updateTitleControlsCard(controlsMap) {
      const ctrl = controlsMap || config.CONTROLS;
      const fmt = BombSweep.formatKeyCode || ((c) => c);
      const renderKbdList = (el, codes, joiner = '') => {
        if (!el) {
          return;
        }
        el.innerHTML = codes
          .map((c) => `<kbd>${fmt(c)}</kbd>`)
          .join(joiner);
      };

      renderKbdList(titleKeysMove, [
        ctrl.UP[0],
        ctrl.LEFT[0],
        ctrl.DOWN[0],
        ctrl.RIGHT[0],
      ]);
      const hasAlts =
        ctrl.UP[1] || ctrl.LEFT[1] || ctrl.DOWN[1] || ctrl.RIGHT[1];
      if (titleKeysMoveAltWrap) {
        titleKeysMoveAltWrap.classList.toggle('is-hidden', !hasAlts);
      }
      if (hasAlts) {
        renderKbdList(
          titleKeysMoveAlt,
          [
            ctrl.UP[1],
            ctrl.LEFT[1],
            ctrl.DOWN[1],
            ctrl.RIGHT[1],
          ].filter(Boolean)
        );
      }
      renderKbdList(titleKeysPause, ctrl.PAUSE, ' / ');
      renderKbdList(titleKeysRestart, ctrl.RESTART);
      renderKbdList(titleKeysBack, ctrl.BACK);
    }

    function renderFinalVictoryOverlay() {
      if (!finalVictoryScreen) {
        return;
      }

      const summary = state.completionSummary || {};
      const campaignEligible =
        Boolean(summary.isFinalVictory) &&
        (!progress || progress.hasCompletedCampaign());

      if (!campaignEligible) {
        finalVictoryScreen.classList.add('is-hidden');
        return;
      }

      disarmNewGameConfirmation();

      const progressSummaryData = progress ? progress.getSummary() : null;
      const achSummary = achievements
        ? achievements.getSummary()
        : { unlockedCount: 0, totalCount: 0, totalRewardPoints: 0 };

      const completedCount =
        (progressSummaryData && progressSummaryData.completedCount) ||
        summary.completedCount ||
        5;
      const totalLevels =
        (progressSummaryData && progressSummaryData.total) ||
        summary.totalLevels ||
        5;
      const totalCampaignScore =
        (progressSummaryData && progressSummaryData.campaignScore) ||
        summary.campaignTotalScore ||
        summary.score ||
        0;
      const bestCareerScore =
        (progressSummaryData && progressSummaryData.totalBestScore) ||
        summary.campaignBestTotalScore ||
        totalCampaignScore;
      const totalCompletionTime =
        (progressSummaryData && progressSummaryData.campaignTime) ||
        summary.campaignTotalTime ||
        summary.completionTime ||
        0;
      const clearCount =
        (progressSummaryData && progressSummaryData.campaignClearCount) ||
        summary.campaignClearCount ||
        1;

      if (victoryBadge) {
        victoryBadge.textContent = summary.campaignRewardNewlyAwarded
          ? `ALL ${totalLevels} SECTORS CLEARED // FIRST CAMPAIGN CLEAR`
          : `ALL ${totalLevels} SECTORS CLEARED // CAMPAIGN CLEAR #${clearCount}`;
      }
      if (victoryTitle) {
        victoryTitle.textContent = 'ULTIMATE VICTORY!';
      }
      if (victoryMessage) {
        victoryMessage.textContent = `Bomb Sweep campaign neutralized! Permanent Best Total: ${bestCareerScore} PTS • Total Career Clears: ${clearCount}.`;
      }

      if (victoryStats) {
        victoryStats.innerHTML = `
          <div class="result-stat-item">
            <span class="result-stat-label">TOTAL SCORE</span>
            <span class="result-stat-value">${totalCampaignScore} PTS</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">TOTAL TIME</span>
            <span class="result-stat-value">${formatCompletionSeconds(totalCompletionTime)}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">COMPLETED LEVELS</span>
            <span class="result-stat-value">${completedCount} / ${totalLevels}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">LEVEL 5 CLEAR</span>
            <span class="result-stat-value">${summary.score || 0} PTS (${formatCompletionSeconds(summary.completionTime)})</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">BEST TOTAL SCORE</span>
            <span class="result-stat-value">${bestCareerScore} PTS</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">ACHIEVEMENTS EARNED</span>
            <span class="result-stat-value">${achSummary.unlockedCount} / ${achSummary.totalCount}</span>
          </div>
        `;
      }

      if (victoryAchievements) {
        const unlockedList = achievements
          ? achievements.getAllWithStatus().filter((a) => a.unlocked)
          : [];
        const newUnlockNames =
          summary.newlyUnlockedAchievements && summary.newlyUnlockedAchievements.length > 0
            ? `NEW THIS CLEAR: ${summary.newlyUnlockedAchievements.map((a) => a.title).join(' • ')} (+${summary.achievementBonusPoints} PTS)`
            : summary.campaignRewardNewlyAwarded
              ? 'CAMPAIGN COMPLETION RECORDED & SAVED'
              : 'REPLAY CLEAR RECORDED (DUPLICATE COMPLETION REWARDS SKIPPED)';

        victoryAchievements.innerHTML = `
          <strong>${newUnlockNames}</strong>
          <span>${
            unlockedList.length > 0
              ? `Earned (${unlockedList.length}/${achSummary.totalCount}): ${unlockedList.map((a) => a.title).join(' • ')}`
              : 'No permanent achievements unlocked yet.'
          }</span>
        `;
      }
    }

    function syncScreens(mode) {
      const MODES = BombSweep.GAME_MODES;
      titleScreen.classList.toggle('is-hidden', mode !== MODES.TITLE);
      if (tutorialScreen) {
        tutorialScreen.classList.toggle('is-hidden', mode !== MODES.TUTORIAL);
      }
      levelSelectScreen.classList.toggle('is-hidden', mode !== MODES.LEVEL_SELECT);
      if (achievementsScreen) {
        achievementsScreen.classList.toggle('is-hidden', mode !== MODES.ACHIEVEMENTS);
      }
      if (settingsScreen) {
        settingsScreen.classList.toggle('is-hidden', mode !== MODES.SETTINGS);
      }
      if (creditsScreen) {
        creditsScreen.classList.toggle('is-hidden', mode !== MODES.CREDITS);
      }
      if (pauseMenuScreen) {
        pauseMenuScreen.classList.toggle('is-hidden', mode !== MODES.PAUSED);
      }
      levelResultScreen.classList.toggle(
        'is-hidden',
        mode !== MODES.LEVEL_COMPLETE &&
          mode !== MODES.LEVEL_FAILED &&
          mode !== MODES.GAME_OVER
      );
      if (finalVictoryScreen) {
        const allowVictoryScreen =
          mode === MODES.FINAL_VICTORY &&
          Boolean(state.completionSummary && state.completionSummary.isFinalVictory) &&
          (!progress || progress.hasCompletedCampaign());
        finalVictoryScreen.classList.toggle('is-hidden', !allowVictoryScreen);
      }

      if (mode !== MODES.LEVEL_SELECT) {
        disarmResetConfirmation();
      }
      if (mode !== MODES.FINAL_VICTORY) {
        disarmNewGameConfirmation();
      }
      if (mode !== MODES.SETTINGS) {
        disarmRestoreDefaultsConfirmation();
        cancelControlCapture();
      }
      if (mode === MODES.SETTINGS && settingsBackButton) {
        settingsBackButton.textContent =
          game && game.settingsReturnMode === MODES.PAUSED
            ? 'Return to Pause'
            : 'Return to Menu';
      }

      if (mode === MODES.TITLE) {
        updateSelectedLevelLabel();
        startButton.focus();
      } else {
        startButton.blur();
      }

      if (mode === MODES.LEVEL_SELECT) {
        renderLevelSelectGrid();
      }

      if (mode === MODES.ACHIEVEMENTS) {
        renderAchievementsGrid();
      }

      if (mode === MODES.SETTINGS && audio) {
        syncSettingsUI(audio.getSettings());
      }

      if (
        mode === MODES.LEVEL_COMPLETE ||
        mode === MODES.LEVEL_FAILED ||
        mode === MODES.GAME_OVER
      ) {
        renderResultOverlay(mode);
      }

      if (mode === MODES.FINAL_VICTORY) {
        renderFinalVictoryOverlay();
      }
    }

    state.onModeChange((nextMode) => {
      syncScreens(nextMode);
    });

    if (audio) {
      audio.onSettingsChange((settings) => {
        syncSettingsUI(settings);
      });
      syncSettingsUI(audio.getSettings());
    }

    startButton.addEventListener('click', () => {
      const progSummary = progress.getSummary();
      if (!hasCompletedTutorial() && progSummary.completedCount === 0) {
        startTutorialFlow({ launchMission: true });
        return;
      }
      launchLevelWithTransition();
    });

    levelSelectButton.addEventListener('click', () => {
      game.openLevelSelect();
    });

    if (achievementsButton) {
      achievementsButton.addEventListener('click', () => {
        game.openAchievements();
      });
    }

    if (achievementsBackButton) {
      achievementsBackButton.addEventListener('click', () => {
        game.returnToTitle();
      });
    }

    if (creditsButton) {
      creditsButton.addEventListener('click', () => {
        game.openCredits();
      });
    }

    if (creditsBackButton) {
      creditsBackButton.addEventListener('click', () => {
        game.returnToTitle();
      });
    }

    if (tutorialButton) {
      tutorialButton.addEventListener('click', () => {
        startTutorialFlow({ launchMission: false });
      });
    }

    if (replayTutorialButton) {
      replayTutorialButton.addEventListener('click', () => {
        startTutorialFlow({ launchMission: false });
      });
    }

    if (tutorialPrevButton) {
      tutorialPrevButton.addEventListener('click', () => {
        if (tutorialStepIndex > 0) {
          tutorialStepIndex -= 1;
          renderTutorialSlide();
        }
      });
    }

    if (tutorialNextButton) {
      tutorialNextButton.addEventListener('click', () => {
        if (tutorialStepIndex < TUTORIAL_SLIDES.length - 1) {
          tutorialStepIndex += 1;
          renderTutorialSlide();
        }
      });
    }

    if (tutorialFinishButton) {
      tutorialFinishButton.addEventListener('click', () => {
        completeTutorialFlow();
      });
    }

    if (tutorialSkipButton) {
      tutorialSkipButton.addEventListener('click', () => {
        completeTutorialFlow();
      });
    }

    if (bootReloadButton) {
      bootReloadButton.addEventListener('click', () => {
        window.location.reload();
      });
    }

    if (settingsButton) {
      settingsButton.addEventListener('click', () => {
        game.openSettings(BombSweep.GAME_MODES.TITLE);
      });
    }

    if (pauseResumeButton) {
      pauseResumeButton.addEventListener('click', () => {
        if (audio) {
          audio.unlock();
        }
        game.togglePause();
      });
    }

    if (pauseSettingsButton) {
      pauseSettingsButton.addEventListener('click', () => {
        game.openSettings(BombSweep.GAME_MODES.PAUSED);
      });
    }

    if (pauseRestartButton) {
      pauseRestartButton.addEventListener('click', () => {
        if (audio) {
          audio.unlock();
        }
        game.restartLevel();
      });
    }

    if (pauseTitleButton) {
      pauseTitleButton.addEventListener('click', () => {
        game.returnToTitle();
      });
    }

    if (settingsBackButton) {
      settingsBackButton.addEventListener('click', () => {
        game.closeSettings();
      });
    }

    if (difficultyGroup && audio) {
      const diffBtns = difficultyGroup.querySelectorAll('[data-difficulty]');
      for (let i = 0; i < diffBtns.length; i += 1) {
        diffBtns[i].addEventListener('click', (event) => {
          const nextDiff = event.currentTarget.dataset.difficulty;
          audio.setDifficulty(nextDiff);
        });
      }
    }

    if (highContrastToggle && audio) {
      highContrastToggle.addEventListener('click', () => {
        audio.setHighContrast(!audio.getSettings().highContrast);
      });
    }

    if (textScaleGroup && audio) {
      const scaleBtns = textScaleGroup.querySelectorAll('[data-text-scale]');
      for (let i = 0; i < scaleBtns.length; i += 1) {
        scaleBtns[i].addEventListener('click', (event) => {
          const nextScale = event.currentTarget.dataset.textScale;
          audio.setTextScale(nextScale);
        });
      }
    }

    if (restoreDefaultsButton && audio) {
      restoreDefaultsButton.addEventListener('click', () => {
        cancelControlCapture();
        if (settingsResetConfirm) {
          settingsResetConfirm.classList.remove('is-hidden');
        }
      });
    }

    if (cancelRestoreDefaultsBtn) {
      cancelRestoreDefaultsBtn.addEventListener('click', () => {
        disarmRestoreDefaultsConfirmation();
      });
    }

    if (confirmRestoreDefaultsBtn && audio) {
      confirmRestoreDefaultsBtn.addEventListener('click', () => {
        disarmRestoreDefaultsConfirmation();
        audio.restoreDefaults();
        setControlsValidation('All settings restored to factory defaults.', 'ok');
      });
    }

    if (controlsBindingsGrid) {
      controlsBindingsGrid.addEventListener('click', (event) => {
        const bindBtn = event.target.closest('.bind-btn');
        if (!bindBtn || !audio) {
          return;
        }
        const action = bindBtn.dataset.controlAction;
        const label = bindBtn.dataset.controlLabel || action;
        if (!action) {
          return;
        }
        if (listeningAction === action) {
          cancelControlCapture();
          setControlsValidation('Key rebinding canceled.');
          return;
        }
        listeningAction = action;
        input.setCapturePaused(true);
        setControlsValidation(`Press a new key for ${label}...`);
        renderControlsEditor(audio.getSettings());
      });
    }

    levelGrid.addEventListener('click', (event) => {
      const playBtn = event.target.closest('.level-play-btn');
      if (playBtn) {
        const id = Number(playBtn.dataset.levelId);
        if (Number.isFinite(id) && progress.isUnlocked(id)) {
          launchLevelWithTransition(id);
        }
        return;
      }

      const card = event.target.closest('.level-card.is-unlocked');
      if (card) {
        const id = Number(card.dataset.levelId);
        if (Number.isFinite(id) && progress.isUnlocked(id)) {
          progress.setSelectedLevelId(id);
          state.loadLevel(id);
          game.markDirty();
          game.render();
          renderLevelSelectGrid();
          updateSelectedLevelLabel();
        }
      }
    });

    const handleControlCaptureKeyDown = (event) => {
      if (event.code === 'F3' && !listeningAction) {
        event.preventDefault();
        game.toggleDiagnostics();
        return;
      }
      if (!listeningAction || !audio) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();

      if (event.code === 'Escape' && listeningAction !== 'BACK') {
        cancelControlCapture();
        setControlsValidation('Key rebinding canceled.');
        return;
      }

      const targetAction = listeningAction;
      const result = audio.rebindControl(targetAction, event.code, 0);
      if (!result.ok) {
        setControlsValidation(result.message, 'error');
        audio.play('limit_blocked');
        return;
      }

      listeningAction = null;
      input.setCapturePaused(false);
      const fmt = BombSweep.formatKeyCode || ((c) => c);
      setControlsValidation(`Bound ${targetAction} to "${fmt(event.code)}".`, 'ok');
      audio.play('switch_toggle');
      renderControlsEditor(audio.getSettings());
    };
    window.addEventListener('keydown', handleControlCaptureKeyDown, true);

    if (musicVolumeSlider && audio) {
      musicVolumeSlider.addEventListener('input', (event) => {
        audio.unlock();
        audio.setMusicVolume(Number(event.target.value) / 100);
      });
    }

    if (sfxVolumeSlider && audio) {
      sfxVolumeSlider.addEventListener('input', (event) => {
        audio.unlock();
        audio.setSfxVolume(Number(event.target.value) / 100);
      });
    }

    if (muteToggle && audio) {
      muteToggle.addEventListener('click', () => {
        audio.unlock();
        audio.setMuted(!audio.getSettings().muted);
      });
    }

    if (reducedMotionToggle && audio) {
      reducedMotionToggle.addEventListener('click', () => {
        audio.setReducedMotion(!audio.getSettings().reducedMotion);
      });
    }

    if (reducedEffectsToggle && audio) {
      reducedEffectsToggle.addEventListener('click', () => {
        audio.setReducedEffects(!audio.getSettings().reducedEffects);
      });
    }

    if (testSfxButton && audio) {
      testSfxButton.addEventListener('click', () => {
        audio.unlock();
        audio.play('bomb_secured');
      });
    }

    backToTitleButton.addEventListener('click', () => {
      game.returnToTitle();
    });

    if (launchSelectedButton) {
      launchSelectedButton.addEventListener('click', () => {
        launchLevelWithTransition(progress.getSelectedLevelId());
      });
    }

    resetProgressButton.addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        resetProgressButton.textContent = 'Confirm Reset?';
        resetProgressButton.classList.add('is-armed');
        if (cancelResetButton) {
          cancelResetButton.classList.remove('is-hidden');
        }
        return;
      }

      disarmResetConfirmation();
      progress.resetProgress();
      state.loadLevel(progress.getSelectedLevelId());
      game.render();
      renderLevelSelectGrid();
      updateSelectedLevelLabel();
    });

    if (cancelResetButton) {
      cancelResetButton.addEventListener('click', () => {
        disarmResetConfirmation();
      });
    }

    resultNextButton.addEventListener('click', () => {
      const next = levelRegistry.getNextLevel(state.currentLevelId);
      if (next) {
        launchLevelWithTransition(next.id);
      } else if (
        state.completionSummary &&
        state.completionSummary.completedAllLevels &&
        achievements
      ) {
        game.openAchievements();
      } else {
        game.openLevelSelect();
      }
    });

    resultRetryButton.addEventListener('click', () => {
      game.restartLevel();
    });

    resultLevelsButton.addEventListener('click', () => {
      game.openLevelSelect();
    });

    resultTitleButton.addEventListener('click', () => {
      game.returnToTitle();
    });

    if (victoryReplayButton) {
      victoryReplayButton.addEventListener('click', () => {
        if (audio) {
          audio.unlock();
        }
        game.restartLevel();
      });
    }

    if (victoryLevelsButton) {
      victoryLevelsButton.addEventListener('click', () => {
        game.openLevelSelect();
      });
    }

    if (victoryAchievementsButton) {
      victoryAchievementsButton.addEventListener('click', () => {
        game.openAchievements();
      });
    }

    if (victoryNewGameButton) {
      victoryNewGameButton.addEventListener('click', () => {
        if (victoryNewGameConfirm) {
          victoryNewGameConfirm.classList.remove('is-hidden');
        }
        if (victoryActions) {
          victoryActions.classList.add('is-hidden');
        }
      });
    }

    if (victoryCancelNewGameBtn) {
      victoryCancelNewGameBtn.addEventListener('click', () => {
        disarmNewGameConfirmation();
      });
    }

    if (victoryConfirmNewGameBtn) {
      victoryConfirmNewGameBtn.addEventListener('click', () => {
        if (audio) {
          audio.unlock();
        }
        disarmNewGameConfirmation();
        const started = game.startNewCampaign();
        updateSelectedLevelLabel();
        if (started) {
          showLevelTransition(state.currentLevelConfig);
        }
      });
    }

    const handleResize = () => {
      renderer.resize();
      game.markDirty();
      game.render();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('beforeunload', () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleControlCaptureKeyDown, true);
      if (transitionTimerId !== null) {
        global.clearTimeout(transitionTimerId);
      }
      BombSweep._bootstrapped = false;
      game.destroy();
    });

    // Apply persisted gameplay & accessibility settings before initializing arena
    if (audio) {
      game.applySettings(audio.getSettings());
    }

    // Apply version labels and dismiss boot loading screen
    const verLabel = `v${config.VERSION || BombSweep.VERSION || '1.0.0'}`;
    if (gameVersionPill) {
      gameVersionPill.textContent = `${verLabel} RELEASE`;
    }
    if (creditsVersionLabel) {
      creditsVersionLabel.textContent = `BOMB SWEEP ${verLabel}`;
    }

    // Load initial selected level so arena preview and state are ready
    state.loadLevel(progress.getSelectedLevelId());
    if (audio) {
      game.applySettings(audio.getSettings());
    }
    game.init();
    syncScreens(state.mode);
    if (loadingScreen) {
      loadingScreen.classList.add('is-hidden');
    }

    BombSweep.instance = game;
    BombSweep.progress = progress;
    BombSweep.audio = audio;
    BombSweep.achievements = achievements;
    BombSweep.tutorial = {
      hasCompleted: hasCompletedTutorial,
      markCompleted: markTutorialCompleted,
      start: startTutorialFlow,
    };
  }

  function safeBootstrap() {
    try {
      bootstrap();
    } catch (err) {
      const loading = document.getElementById('loading-screen');
      const errOverlay = document.getElementById('boot-error-screen');
      const errMsg = document.getElementById('boot-error-message');
      if (loading) loading.classList.add('is-hidden');
      if (errMsg) {
        errMsg.textContent =
          (err && err.message) || 'Bomb Sweep encountered an unexpected startup error.';
      }
      if (errOverlay) errOverlay.classList.remove('is-hidden');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', safeBootstrap);
  } else {
    safeBootstrap();
  }
})(window);
