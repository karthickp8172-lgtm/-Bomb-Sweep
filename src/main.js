(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    const stageElement = document.getElementById('canvas-stage');
    const frameElement = document.getElementById('canvas-frame');

    const titleScreen = document.getElementById('title-screen');
    const selectedLevelLabel = document.getElementById('selected-level-label');
    const startButton = document.getElementById('start-btn');
    const levelSelectButton = document.getElementById('level-select-btn');

    const levelSelectScreen = document.getElementById('level-select-screen');
    const levelGrid = document.getElementById('level-grid');
    const progressSummary = document.getElementById('progress-summary');
    const resetProgressButton = document.getElementById('reset-progress-btn');
    const backToTitleButton = document.getElementById('back-to-title-btn');

    const levelResultScreen = document.getElementById('level-result-screen');
    const resultBadge = document.getElementById('result-badge');
    const resultTitle = document.getElementById('result-title');
    const resultMessage = document.getElementById('result-message');
    const resultStats = document.getElementById('result-stats');
    const resultNextButton = document.getElementById('result-next-btn');
    const resultRetryButton = document.getElementById('result-retry-btn');
    const resultLevelsButton = document.getElementById('result-levels-btn');
    const resultTitleButton = document.getElementById('result-title-btn');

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
    const audio = BombSweep.AudioManager ? new BombSweep.AudioManager() : null;
    const state = new BombSweep.StateManager(config, levelRegistry);
    const renderer = new BombSweep.Renderer(canvas, stageElement, frameElement, config);

    let game = null;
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

    game = new BombSweep.Game({ config, state, input, renderer, progress, audio });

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
        progressSummary.textContent = `${summary.completedCount} / ${summary.total} COMPLETED`;
      }

      const selectedId = progress.getSelectedLevelId();
      const levels = levelRegistry.getAll();
      levelGrid.innerHTML = '';

      for (let i = 0; i < levels.length; i += 1) {
        const level = levels[i];
        const unlocked = progress.isUnlocked(level.id);
        const completed = progress.isCompleted(level.id);
        const bestScore = progress.getBestScore(level.id);
        const isSelected = level.id === selectedId;

        const card = document.createElement('article');
        card.className = 'level-card';
        card.setAttribute('role', 'listitem');
        if (!unlocked) {
          card.classList.add('is-locked');
        }
        if (isSelected && unlocked) {
          card.classList.add('is-selected');
        }

        const top = document.createElement('div');
        top.className = 'level-card-top';

        const codeSpan = document.createElement('span');
        codeSpan.className = 'level-code';
        codeSpan.textContent = `${level.code} • ${level.difficulty}`;

        const pill = document.createElement('span');
        pill.className = 'level-status-pill';
        if (completed) {
          pill.classList.add('is-completed');
          pill.textContent = 'COMPLETED';
        } else if (unlocked) {
          pill.classList.add('is-unlocked');
          pill.textContent = 'UNLOCKED';
        } else {
          pill.classList.add('is-locked');
          pill.textContent = 'LOCKED';
        }

        top.appendChild(codeSpan);
        top.appendChild(pill);

        const titleEl = document.createElement('h3');
        titleEl.className = 'level-name';
        titleEl.textContent = level.name;

        const metaEl = document.createElement('p');
        metaEl.className = 'level-meta';
        const switchesText =
          level.switches.length > 0 ? ` • ${level.switches.length} Switch` : '';
        metaEl.textContent = `${level.grid.cols}x${level.grid.rows} • ${level.bombs.length} Bombs • ${level.limits.timeSeconds}s${switchesText}`;

        const descEl = document.createElement('p');
        descEl.className = 'level-desc';
        descEl.textContent = level.description;

        const bottom = document.createElement('div');
        bottom.className = 'level-card-bottom';

        const bestEl = document.createElement('span');
        bestEl.className = 'level-best';
        bestEl.textContent = bestScore > 0 ? `BEST: ${bestScore}` : 'BEST: ---';

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'level-play-btn';
        playBtn.disabled = !unlocked;
        playBtn.textContent = completed ? 'Replay' : unlocked ? 'Play' : 'Locked';
        playBtn.addEventListener('click', () => {
          game.startGame(level.id);
        });

        bottom.appendChild(bestEl);
        bottom.appendChild(playBtn);

        card.appendChild(top);
        card.appendChild(titleEl);
        card.appendChild(metaEl);
        card.appendChild(descEl);
        card.appendChild(bottom);

        levelGrid.appendChild(card);
      }
    }

    function renderResultOverlay(mode) {
      const isVictory = mode === BombSweep.GAME_MODES.LEVEL_COMPLETE;
      resultBadge.classList.toggle('is-success', isVictory);
      resultBadge.classList.toggle('is-danger', !isVictory);

      if (isVictory) {
        const summary = state.completionSummary || {};
        resultBadge.textContent = 'SECTOR CLEARED';
        resultTitle.textContent = 'LEVEL COMPLETE';
        resultMessage.textContent = summary.newlyUnlockedLevelId
          ? `Sector ${summary.levelName} secured! Level ${summary.newlyUnlockedLevelId} is now unlocked.`
          : `Sector ${summary.levelName} secured!`;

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

        resultStats.innerHTML = `
          <div class="result-stat-item">
            <span class="result-stat-label">SCORE</span>
            <span class="result-stat-value">${summary.score || 0}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">TIME LEFT</span>
            <span class="result-stat-value">${Math.ceil(summary.timeRemaining || 0)}s</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">MOVES USED</span>
            <span class="result-stat-value">${summary.movesUsed || 0}/${state.limits.maxMoves}</span>
          </div>
          <div class="result-stat-item">
            <span class="result-stat-label">PUSHES USED</span>
            <span class="result-stat-value">${summary.pushesUsed || 0}/${state.limits.maxPushes}</span>
          </div>
          ${resourceRow}
          ${bonusRow}
        `;

        resultNextButton.textContent = 'Continue';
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

    function syncScreens(mode) {
      const MODES = BombSweep.GAME_MODES;
      titleScreen.classList.toggle('is-hidden', mode !== MODES.TITLE);
      levelSelectScreen.classList.toggle('is-hidden', mode !== MODES.LEVEL_SELECT);
      levelResultScreen.classList.toggle(
        'is-hidden',
        mode !== MODES.LEVEL_COMPLETE &&
          mode !== MODES.LEVEL_FAILED &&
          mode !== MODES.GAME_OVER
      );

      if (mode === MODES.TITLE) {
        updateSelectedLevelLabel();
        startButton.focus();
      } else {
        startButton.blur();
      }

      if (mode === MODES.LEVEL_SELECT) {
        renderLevelSelectGrid();
      }

      if (mode === MODES.LEVEL_COMPLETE || mode === MODES.LEVEL_FAILED) {
        renderResultOverlay(mode);
      }
    }

    state.onModeChange((nextMode) => {
      syncScreens(nextMode);
    });

    startButton.addEventListener('click', () => {
      if (audio) {
        audio.unlock();
      }
      game.startGame();
    });

    levelSelectButton.addEventListener('click', () => {
      game.openLevelSelect();
    });

    backToTitleButton.addEventListener('click', () => {
      game.returnToTitle();
    });

    resetProgressButton.addEventListener('click', () => {
      progress.resetProgress();
      state.loadLevel(progress.getSelectedLevelId());
      renderLevelSelectGrid();
      updateSelectedLevelLabel();
    });

    resultNextButton.addEventListener('click', () => {
      game.nextLevel();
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

    const handleResize = () => {
      renderer.resize();
      game.render();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('beforeunload', () => {
      window.removeEventListener('resize', handleResize);
      game.destroy();
    });

    // Load initial selected level so arena preview and state are ready
    state.loadLevel(progress.getSelectedLevelId());
    game.init();
    syncScreens(state.mode);

    BombSweep.instance = game;
    BombSweep.progress = progress;
    BombSweep.audio = audio;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
