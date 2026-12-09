(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const DIRECTION_VECTORS = Object.freeze({
    up: Object.freeze({ dir: 'up', dx: 0, dy: -1 }),
    down: Object.freeze({ dir: 'down', dx: 0, dy: 1 }),
    left: Object.freeze({ dir: 'left', dx: -1, dy: 0 }),
    right: Object.freeze({ dir: 'right', dx: 1, dy: 0 }),
  });

  class InputHandler {
    constructor(config, callbacks = {}) {
      this.controls = config.CONTROLS;
      this.callbacks = callbacks;
      this.pressedCodes = new Set();
      this.heldDirections = [];
      this.bufferedDirection = null;
      this.isAttached = false;
      this.capturePaused = false;

      this.preventDefaultCodes = new Set([
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ]);

      this.handleKeyDown = this.handleKeyDown.bind(this);
      this.handleKeyUp = this.handleKeyUp.bind(this);
      this.handleWindowBlur = this.handleWindowBlur.bind(this);
    }

    setControls(controls) {
      if (!controls || typeof controls !== 'object') {
        return;
      }
      this.controls = controls;
      this.preventDefaultCodes = new Set(['Space']);
      const dirKeys = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'PAUSE'];
      for (let i = 0; i < dirKeys.length; i += 1) {
        const codes = controls[dirKeys[i]] || [];
        for (let j = 0; j < codes.length; j += 1) {
          if (codes[j] === 'Space' || String(codes[j]).startsWith('Arrow')) {
            this.preventDefaultCodes.add(codes[j]);
          }
        }
      }
      this.clear();
    }

    setCapturePaused(paused) {
      this.capturePaused = Boolean(paused);
      if (this.capturePaused) {
        this.clear();
      }
    }

    attach() {
      if (this.isAttached) {
        return;
      }
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleWindowBlur);
      this.isAttached = true;
    }

    destroy() {
      if (!this.isAttached) {
        return;
      }
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleWindowBlur);
      this.clear();
      this.isAttached = false;
    }

    resolveDirectionFromCode(code) {
      if (this.controls.UP.includes(code)) {
        return 'up';
      }
      if (this.controls.DOWN.includes(code)) {
        return 'down';
      }
      if (this.controls.LEFT.includes(code)) {
        return 'left';
      }
      if (this.controls.RIGHT.includes(code)) {
        return 'right';
      }
      return null;
    }

    handleKeyDown(event) {
      if (this.capturePaused) {
        return;
      }
      const { code } = event;

      if (this.preventDefaultCodes.has(code)) {
        const isButtonFocused =
          document.activeElement && document.activeElement.tagName === 'BUTTON';
        if (!isButtonFocused || code.startsWith('Arrow')) {
          event.preventDefault();
        }
      }

      if (event.repeat) {
        return;
      }

      this.pressedCodes.add(code);

      const dir = this.resolveDirectionFromCode(code);
      if (dir) {
        this.heldDirections = this.heldDirections.filter((item) => item !== dir);
        this.heldDirections.push(dir);
        this.bufferedDirection = DIRECTION_VECTORS[dir];
      }

      if (this.controls.PAUSE.includes(code) && this.callbacks.onTogglePause) {
        this.callbacks.onTogglePause();
      } else if (
        this.controls.RESTART &&
        this.controls.RESTART.includes(code) &&
        this.callbacks.onRestart
      ) {
        this.callbacks.onRestart();
      } else if (this.controls.BACK.includes(code) && this.callbacks.onReturnToTitle) {
        this.callbacks.onReturnToTitle();
      }
    }

    handleKeyUp(event) {
      const { code } = event;
      this.pressedCodes.delete(code);

      const dir = this.resolveDirectionFromCode(code);
      if (dir && !this.isDirectionKeyHeld(dir)) {
        this.heldDirections = this.heldDirections.filter((item) => item !== dir);
      }
    }

    isDirectionKeyHeld(dir) {
      const keyMap = {
        up: this.controls.UP,
        down: this.controls.DOWN,
        left: this.controls.LEFT,
        right: this.controls.RIGHT,
      };
      return this.isAnyPressed(keyMap[dir] || []);
    }

    handleWindowBlur() {
      this.clear();
    }

    clear() {
      this.pressedCodes.clear();
      this.heldDirections = [];
      this.bufferedDirection = null;
    }

    isAnyPressed(codes) {
      for (let i = 0; i < codes.length; i += 1) {
        if (this.pressedCodes.has(codes[i])) {
          return true;
        }
      }
      return false;
    }

    getGridDirection() {
      if (this.heldDirections.length === 0) {
        return null;
      }
      const activeDir = this.heldDirections[this.heldDirections.length - 1];
      return DIRECTION_VECTORS[activeDir] || null;
    }

    consumeBufferedDirection() {
      const dir = this.bufferedDirection;
      this.bufferedDirection = null;
      return dir;
    }

    getMovementVector() {
      const gridDir = this.getGridDirection();
      if (!gridDir) {
        return { x: 0, y: 0 };
      }
      return { x: gridDir.dx, y: gridDir.dy };
    }
  }

  BombSweep.DIRECTION_VECTORS = DIRECTION_VECTORS;
  BombSweep.InputHandler = InputHandler;
})(window);
