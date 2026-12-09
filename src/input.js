(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  class InputHandler {
    constructor(config, callbacks = {}) {
      this.controls = config.CONTROLS;
      this.callbacks = callbacks;
      this.pressedCodes = new Set();
      this.isAttached = false;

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
      this.pressedCodes.clear();
      this.isAttached = false;
    }

    handleKeyDown(event) {
      const { code } = event;

      if (this.preventDefaultCodes.has(code)) {
        // Allow Space/Enter to activate focused buttons naturally on title screen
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
      this.pressedCodes.delete(event.code);
    }

    handleWindowBlur() {
      this.pressedCodes.clear();
    }

    clear() {
      this.pressedCodes.clear();
    }

    isAnyPressed(codes) {
      for (let i = 0; i < codes.length; i += 1) {
        if (this.pressedCodes.has(codes[i])) {
          return true;
        }
      }
      return false;
    }

    getMovementVector() {
      let dx = 0;
      let dy = 0;

      if (this.isAnyPressed(this.controls.LEFT)) {
        dx -= 1;
      }
      if (this.isAnyPressed(this.controls.RIGHT)) {
        dx += 1;
      }
      if (this.isAnyPressed(this.controls.UP)) {
        dy -= 1;
      }
      if (this.isAnyPressed(this.controls.DOWN)) {
        dy += 1;
      }

      if (dx !== 0 && dy !== 0) {
        const invLength = 1 / Math.SQRT2;
        dx *= invLength;
        dy *= invLength;
      }

      return { x: dx, y: dy };
    }
  }

  BombSweep.InputHandler = InputHandler;
})(window);
