(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    const stageElement = document.getElementById('canvas-stage');
    const frameElement = document.getElementById('canvas-frame');
    const titleScreen = document.getElementById('title-screen');
    const startButton = document.getElementById('start-btn');

    if (!canvas || !stageElement || !frameElement || !titleScreen || !startButton) {
      throw new Error('Required DOM elements for Bomb Sweep could not be found.');
    }

    const config = BombSweep.CONFIG;
    const state = new BombSweep.StateManager(config);
    const renderer = new BombSweep.Renderer(canvas, stageElement, frameElement, config);

    let game = null;
    const input = new BombSweep.InputHandler(config, {
      onTogglePause: () => {
        if (game) {
          game.togglePause();
        }
      },
      onReturnToTitle: () => {
        if (game) {
          game.returnToTitle();
        }
      },
    });

    game = new BombSweep.Game({ config, state, input, renderer });

    function syncTitleScreenVisibility(mode) {
      const showTitle = mode === BombSweep.GAME_MODES.TITLE;
      titleScreen.classList.toggle('is-hidden', !showTitle);
      if (showTitle) {
        startButton.focus();
      } else {
        startButton.blur();
      }
    }

    state.onModeChange((nextMode) => {
      syncTitleScreenVisibility(nextMode);
    });

    startButton.addEventListener('click', () => {
      game.startGame();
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

    game.init();
    syncTitleScreenVisibility(state.mode);

    // Expose controller for clean debugging/extension in future phases
    BombSweep.instance = game;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
