(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const SOUND_PROFILES = Object.freeze({
    obstacle_hit: Object.freeze({ freq: 240, duration: 0.08, type: 'square' }),
    obstacle_destroy: Object.freeze({ freq: 140, duration: 0.16, type: 'sawtooth' }),
    explosion: Object.freeze({ freq: 95, duration: 0.25, type: 'sawtooth' }),
    bomb_secured: Object.freeze({ freq: 580, duration: 0.14, type: 'triangle' }),
    switch_toggle: Object.freeze({ freq: 420, duration: 0.09, type: 'sine' }),
    limit_blocked: Object.freeze({ freq: 160, duration: 0.1, type: 'square' }),
    hazard_warning: Object.freeze({ freq: 330, duration: 0.07, type: 'triangle' }),
    hazard_hit: Object.freeze({ freq: 120, duration: 0.2, type: 'sawtooth' }),
  });

  class AudioManager {
    constructor(options = {}) {
      this.enabled = options.enabled !== false;
      this.unlocked = false;
      this.ctx = null;
      this.listeners = new Set();
    }

    unlock() {
      this.unlocked = true;
      if (!this.enabled || this.ctx) {
        return;
      }
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      } catch (_err) {
        this.ctx = null;
      }
    }

    onSound(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    play(eventName, payload = {}) {
      for (const listener of this.listeners) {
        try {
          listener(eventName, payload);
        } catch (_err) {
          // Ignore listener errors to keep game loop safe
        }
      }

      if (!this.enabled || !this.unlocked || !this.ctx) {
        return false;
      }

      const profile = SOUND_PROFILES[eventName];
      if (!profile) {
        return false;
      }

      try {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          this.ctx.resume();
        }
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = profile.type;
        osc.frequency.setValueAtTime(profile.freq, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + profile.duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + profile.duration);
        return true;
      } catch (_err) {
        return false;
      }
    }
  }

  BombSweep.SOUND_PROFILES = SOUND_PROFILES;
  BombSweep.AudioManager = AudioManager;
})(window);
