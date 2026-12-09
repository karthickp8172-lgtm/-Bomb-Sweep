(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const SOUND_PROFILES = Object.freeze({
    move: Object.freeze({
      notes: [{ freq: 190, endFreq: 140, duration: 0.045, type: 'triangle', gain: 0.08 }],
    }),
    bomb_push: Object.freeze({
      notes: [{ freq: 135, endFreq: 82, duration: 0.09, type: 'sawtooth', gain: 0.12 }],
    }),
    switch_toggle: Object.freeze({
      notes: [
        { freq: 440, duration: 0.06, type: 'sine', gain: 0.12, offset: 0 },
        { freq: 660, duration: 0.08, type: 'triangle', gain: 0.1, offset: 0.045 },
      ],
    }),
    countdown_warn: Object.freeze({
      notes: [{ freq: 880, endFreq: 760, duration: 0.075, type: 'square', gain: 0.09 }],
    }),
    explosion: Object.freeze({
      noiseDuration: 0.28,
      notes: [
        { freq: 120, endFreq: 38, duration: 0.3, type: 'sawtooth', gain: 0.22, offset: 0 },
        { freq: 72, endFreq: 28, duration: 0.34, type: 'triangle', gain: 0.2, offset: 0.02 },
      ],
    }),
    safe_zone_activate: Object.freeze({
      notes: [
        { freq: 523.25, duration: 0.08, type: 'triangle', gain: 0.12, offset: 0 },
        { freq: 659.25, duration: 0.1, type: 'triangle', gain: 0.12, offset: 0.05 },
      ],
    }),
    bomb_secured: Object.freeze({
      notes: [
        { freq: 523.25, duration: 0.08, type: 'triangle', gain: 0.13, offset: 0 },
        { freq: 659.25, duration: 0.09, type: 'triangle', gain: 0.13, offset: 0.055 },
        { freq: 783.99, duration: 0.14, type: 'triangle', gain: 0.14, offset: 0.11 },
      ],
    }),
    level_complete: Object.freeze({
      notes: [
        { freq: 523.25, duration: 0.1, type: 'triangle', gain: 0.14, offset: 0 },
        { freq: 659.25, duration: 0.1, type: 'triangle', gain: 0.14, offset: 0.08 },
        { freq: 783.99, duration: 0.11, type: 'triangle', gain: 0.14, offset: 0.16 },
        { freq: 1046.5, duration: 0.22, type: 'triangle', gain: 0.16, offset: 0.24 },
      ],
    }),
    campaign_victory: Object.freeze({
      notes: [
        { freq: 523.25, duration: 0.09, type: 'triangle', gain: 0.15, offset: 0 },
        { freq: 659.25, duration: 0.09, type: 'triangle', gain: 0.15, offset: 0.08 },
        { freq: 783.99, duration: 0.09, type: 'triangle', gain: 0.15, offset: 0.16 },
        { freq: 1046.5, duration: 0.14, type: 'triangle', gain: 0.17, offset: 0.24 },
        { freq: 783.99, duration: 0.09, type: 'sine', gain: 0.14, offset: 0.37 },
        { freq: 1046.5, duration: 0.28, type: 'triangle', gain: 0.18, offset: 0.45 },
        { freq: 1318.51, duration: 0.32, type: 'sine', gain: 0.14, offset: 0.48 },
      ],
    }),
    level_fail: Object.freeze({
      notes: [
        { freq: 311.13, duration: 0.14, type: 'sawtooth', gain: 0.12, offset: 0 },
        { freq: 233.08, duration: 0.2, type: 'sawtooth', gain: 0.12, offset: 0.12 },
      ],
    }),
    obstacle_hit: Object.freeze({
      notes: [{ freq: 240, endFreq: 160, duration: 0.08, type: 'square', gain: 0.11 }],
    }),
    obstacle_destroy: Object.freeze({
      noiseDuration: 0.14,
      notes: [{ freq: 150, endFreq: 65, duration: 0.16, type: 'sawtooth', gain: 0.14 }],
    }),
    limit_blocked: Object.freeze({
      notes: [{ freq: 160, endFreq: 120, duration: 0.1, type: 'square', gain: 0.1 }],
    }),
    hazard_warning: Object.freeze({
      notes: [{ freq: 360, endFreq: 420, duration: 0.07, type: 'triangle', gain: 0.09 }],
    }),
    hazard_hit: Object.freeze({
      notes: [{ freq: 145, endFreq: 75, duration: 0.2, type: 'sawtooth', gain: 0.15 }],
    }),
  });

  // 16-step D-minor retro-industrial loop (bass + subtle lead)
  const MUSIC_BASS_PATTERN = [
    73.42, 73.42, 110.0, 73.42, 87.31, 87.31, 98.0, 82.41,
    73.42, 73.42, 110.0, 73.42, 116.54, 110.0, 98.0, 82.41,
  ];
  const MUSIC_ARP_PATTERN = [
    293.66, 0, 349.23, 440.0, 0, 349.23, 392.0, 0,
    293.66, 0, 440.0, 523.25, 0, 440.0, 392.0, 329.63,
  ];

  const VALID_DIFFICULTIES = new Set(['relaxed', 'standard', 'intense']);
  const VALID_TEXT_SCALES = new Set(['normal', 'large', 'xlarge']);
  const EDITABLE_ACTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'PAUSE', 'RESTART', 'BACK'];
  const ACTION_LABELS = Object.freeze({
    UP: 'Move Up',
    DOWN: 'Move Down',
    LEFT: 'Move Left',
    RIGHT: 'Move Right',
    PAUSE: 'Pause / Resume',
    RESTART: 'Restart Level',
    BACK: 'Back / Menu',
  });
  const DISALLOWED_BIND_CODES = new Set([
    'Tab',
    'CapsLock',
    'MetaLeft',
    'MetaRight',
    'ContextMenu',
    'Unidentified',
  ]);

  function getDefaultControlsMap() {
    const cfgControls = (BombSweep.CONFIG && BombSweep.CONFIG.CONTROLS) || {
      UP: ['KeyW', 'ArrowUp'],
      DOWN: ['KeyS', 'ArrowDown'],
      LEFT: ['KeyA', 'ArrowLeft'],
      RIGHT: ['KeyD', 'ArrowRight'],
      PAUSE: ['KeyP', 'Space'],
      RESTART: ['KeyR'],
      BACK: ['Escape'],
      START: ['Enter', 'Space'],
    };
    const clone = {};
    const keys = Object.keys(cfgControls);
    for (let i = 0; i < keys.length; i += 1) {
      clone[keys[i]] = [...cfgControls[keys[i]]];
    }
    return clone;
  }

  function formatKeyCode(code) {
    if (!code || typeof code !== 'string') {
      return '---';
    }
    if (code.startsWith('Key') && code.length === 4) {
      return code.slice(3);
    }
    if (code.startsWith('Digit') && code.length === 6) {
      return code.slice(5);
    }
    const special = {
      ArrowUp: '↑',
      ArrowDown: '↓',
      ArrowLeft: '←',
      ArrowRight: '→',
      Space: 'Space',
      Escape: 'Esc',
      Enter: 'Enter',
      ShiftLeft: 'L-Shift',
      ShiftRight: 'R-Shift',
      ControlLeft: 'L-Ctrl',
      ControlRight: 'R-Ctrl',
      AltLeft: 'L-Alt',
      AltRight: 'R-Alt',
      Backspace: 'Bksp',
    };
    return special[code] || code;
  }

  function sanitizeControls(rawControls) {
    const defaults = getDefaultControlsMap();
    if (!rawControls || typeof rawControls !== 'object' || Array.isArray(rawControls)) {
      return defaults;
    }

    const result = {};
    const usedByOther = new Set();

    for (let i = 0; i < EDITABLE_ACTIONS.length; i += 1) {
      const action = EDITABLE_ACTIONS[i];
      const rawList = Array.isArray(rawControls[action])
        ? rawControls[action]
        : defaults[action];
      const filtered = [];
      for (let j = 0; j < rawList.length; j += 1) {
        const code = rawList[j];
        if (
          typeof code === 'string' &&
          code.length > 0 &&
          !DISALLOWED_BIND_CODES.has(code) &&
          !usedByOther.has(code) &&
          !filtered.includes(code)
        ) {
          filtered.push(code);
        }
      }
      result[action] = filtered.length > 0 ? filtered : [...defaults[action]];
      for (let k = 0; k < result[action].length; k += 1) {
        usedByOther.add(result[action][k]);
      }
    }

    result.START = [...(defaults.START || ['Enter', 'Space'])];
    return result;
  }

  function cloneControls(controlsMap) {
    const copy = {};
    const keys = Object.keys(controlsMap || {});
    for (let i = 0; i < keys.length; i += 1) {
      copy[keys[i]] = [...controlsMap[keys[i]]];
    }
    return copy;
  }

  function clamp01(value, fallback) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return fallback;
    }
    return Math.max(0, Math.min(1, value));
  }

  function detectSystemReducedMotion() {
    try {
      return Boolean(
        global.matchMedia &&
          global.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (_err) {
      return false;
    }
  }

  class AudioManager {
    constructor(options = {}) {
      this.storageKey = options.storageKey || 'bomb_sweep_settings_v1';
      this.enabled = options.enabled !== false;
      this.unlocked = false;
      this.ctx = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.noiseBuffer = null;

      this.listeners = new Set();
      this.settingsListeners = new Set();

      this.musicPlaying = false;
      this.musicTimerId = null;
      this.musicStep = 0;

      this.settings = this.loadSettings();
    }

    getStorage() {
      try {
        if (global.localStorage) {
          return global.localStorage;
        }
      } catch (_err) {
        return null;
      }
      return null;
    }

    loadSettings() {
      const defaults = {
        sfxVolume: 0.7,
        musicVolume: 0.35,
        muted: false,
        reducedMotion: detectSystemReducedMotion(),
        reducedEffects: false,
        difficulty: 'standard',
        highContrast: false,
        textScale: 'normal',
        controls: getDefaultControlsMap(),
      };
      const storage = this.getStorage();
      if (!storage) {
        return defaults;
      }

      try {
        const raw = storage.getItem(this.storageKey);
        if (!raw) {
          return defaults;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return defaults;
        }

        return {
          sfxVolume: clamp01(parsed.sfxVolume, defaults.sfxVolume),
          musicVolume: clamp01(parsed.musicVolume, defaults.musicVolume),
          muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
          reducedMotion:
            typeof parsed.reducedMotion === 'boolean'
              ? parsed.reducedMotion
              : defaults.reducedMotion,
          reducedEffects:
            typeof parsed.reducedEffects === 'boolean'
              ? parsed.reducedEffects
              : defaults.reducedEffects,
          difficulty: VALID_DIFFICULTIES.has(parsed.difficulty)
            ? parsed.difficulty
            : defaults.difficulty,
          highContrast:
            typeof parsed.highContrast === 'boolean'
              ? parsed.highContrast
              : defaults.highContrast,
          textScale: VALID_TEXT_SCALES.has(parsed.textScale)
            ? parsed.textScale
            : defaults.textScale,
          controls: sanitizeControls(parsed.controls),
        };
      } catch (_err) {
        return defaults;
      }
    }

    saveSettings() {
      const storage = this.getStorage();
      if (!storage) {
        return false;
      }
      try {
        storage.setItem(this.storageKey, JSON.stringify(this.settings));
        return true;
      } catch (_err) {
        return false;
      }
    }

    getSettings() {
      return {
        ...this.settings,
        controls: cloneControls(this.settings.controls),
      };
    }

    setSfxVolume(volume) {
      this.settings.sfxVolume = clamp01(volume, this.settings.sfxVolume);
      this.syncGainNodes();
      this.saveSettings();
      this.notifySettings();
    }

    setMusicVolume(volume) {
      this.settings.musicVolume = clamp01(volume, this.settings.musicVolume);
      this.syncGainNodes();
      this.saveSettings();
      this.notifySettings();
    }

    setMuted(muted) {
      this.settings.muted = Boolean(muted);
      this.syncGainNodes();
      this.saveSettings();
      this.notifySettings();
    }

    setReducedMotion(reducedMotion) {
      this.settings.reducedMotion = Boolean(reducedMotion);
      this.saveSettings();
      this.notifySettings();
    }

    setReducedEffects(reducedEffects) {
      this.settings.reducedEffects = Boolean(reducedEffects);
      this.saveSettings();
      this.notifySettings();
    }

    setDifficulty(difficulty) {
      if (!VALID_DIFFICULTIES.has(difficulty)) {
        return false;
      }
      this.settings.difficulty = difficulty;
      this.saveSettings();
      this.notifySettings();
      return true;
    }

    setHighContrast(highContrast) {
      this.settings.highContrast = Boolean(highContrast);
      this.saveSettings();
      this.notifySettings();
    }

    setTextScale(textScale) {
      if (!VALID_TEXT_SCALES.has(textScale)) {
        return false;
      }
      this.settings.textScale = textScale;
      this.saveSettings();
      this.notifySettings();
      return true;
    }

    findControlConflict(action, code) {
      const controls = this.settings.controls || {};
      for (let i = 0; i < EDITABLE_ACTIONS.length; i += 1) {
        const otherAction = EDITABLE_ACTIONS[i];
        if (otherAction === action) {
          continue;
        }
        const codes = controls[otherAction] || [];
        if (codes.includes(code)) {
          return {
            action: otherAction,
            label: ACTION_LABELS[otherAction] || otherAction,
          };
        }
      }
      return null;
    }

    rebindControl(action, newCode, slot = 0) {
      if (!EDITABLE_ACTIONS.includes(action)) {
        return {
          ok: false,
          reason: 'invalid_action',
          message: `Unknown control action: ${action}`,
        };
      }
      if (
        typeof newCode !== 'string' ||
        newCode.length === 0 ||
        DISALLOWED_BIND_CODES.has(newCode)
      ) {
        return {
          ok: false,
          reason: 'disallowed_key',
          message: 'That key cannot be assigned to a game action.',
        };
      }

      const conflict = this.findControlConflict(action, newCode);
      if (conflict) {
        return {
          ok: false,
          reason: 'conflict',
          conflictAction: conflict.action,
          conflictLabel: conflict.label,
          message: `Conflict: "${formatKeyCode(newCode)}" is already bound to ${conflict.label}.`,
        };
      }

      const current = [...(this.settings.controls[action] || [])];
      if (current[slot] === newCode) {
        return {
          ok: true,
          unchanged: true,
          codes: current,
        };
      }

      const updated = current.filter((code) => code !== newCode);
      if (slot === 0) {
        if (updated.length > 0) {
          updated[0] = newCode;
        } else {
          updated.push(newCode);
        }
      } else {
        updated.push(newCode);
      }

      this.settings.controls[action] = updated;
      this.saveSettings();
      this.notifySettings();

      return {
        ok: true,
        unchanged: false,
        codes: [...updated],
      };
    }

    restoreDefaults() {
      this.settings = {
        sfxVolume: 0.7,
        musicVolume: 0.35,
        muted: false,
        reducedMotion: false,
        reducedEffects: false,
        difficulty: 'standard',
        highContrast: false,
        textScale: 'normal',
        controls: getDefaultControlsMap(),
      };
      this.syncGainNodes();
      this.saveSettings();
      this.notifySettings();
      return this.getSettings();
    }

    onSettingsChange(listener) {
      this.settingsListeners.add(listener);
      return () => this.settingsListeners.delete(listener);
    }

    notifySettings() {
      const snapshot = this.getSettings();
      for (const listener of this.settingsListeners) {
        try {
          listener(snapshot);
        } catch (_err) {
          // Ignore listener failure
        }
      }
    }

    syncGainNodes() {
      if (!this.ctx) {
        return;
      }
      const muteMult = this.settings.muted ? 0 : 1;
      try {
        if (this.sfxGain) {
          this.sfxGain.gain.setValueAtTime(
            this.settings.sfxVolume * muteMult,
            this.ctx.currentTime
          );
        }
        if (this.musicGain) {
          this.musicGain.gain.setValueAtTime(
            this.settings.musicVolume * muteMult,
            this.ctx.currentTime
          );
        }
      } catch (_err) {
        // Ignore Web Audio state errors
      }
    }

    unlock() {
      this.unlocked = true;
      if (!this.enabled) {
        return;
      }
      if (!this.ctx) {
        try {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (AudioCtx) {
            this.ctx = new AudioCtx();
            this.sfxGain = this.ctx.createGain();
            this.musicGain = this.ctx.createGain();
            this.sfxGain.connect(this.ctx.destination);
            this.musicGain.connect(this.ctx.destination);
            this.syncGainNodes();
          }
        } catch (_err) {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        try {
          this.ctx.resume();
        } catch (_err) {
          // Ignore resume failures
        }
      }
    }

    getNoiseBuffer() {
      if (this.noiseBuffer || !this.ctx) {
        return this.noiseBuffer;
      }
      try {
        const length = Math.floor(this.ctx.sampleRate * 0.4);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      } catch (_err) {
        this.noiseBuffer = null;
      }
      return this.noiseBuffer;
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
          // Keep audio non-fatal
        }
      }

      if (
        !this.enabled ||
        !this.unlocked ||
        !this.ctx ||
        this.settings.muted ||
        this.settings.sfxVolume <= 0
      ) {
        return false;
      }

      const profile = SOUND_PROFILES[eventName];
      if (!profile) {
        return false;
      }

      try {
        const now = this.ctx.currentTime;
        const notes = profile.notes || [];
        for (let i = 0; i < notes.length; i += 1) {
          const n = notes[i];
          const start = now + (n.offset || 0);
          const osc = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          osc.type = n.type || 'triangle';
          osc.frequency.setValueAtTime(n.freq, start);
          if (typeof n.endFreq === 'number') {
            osc.frequency.exponentialRampToValueAtTime(
              Math.max(20, n.endFreq),
              start + n.duration
            );
          }
          env.gain.setValueAtTime(n.gain || 0.1, start);
          env.gain.exponentialRampToValueAtTime(0.001, start + n.duration);
          osc.connect(env);
          env.connect(this.sfxGain || this.ctx.destination);
          osc.start(start);
          osc.stop(start + n.duration + 0.01);
        }

        if (profile.noiseDuration) {
          const buffer = this.getNoiseBuffer();
          if (buffer) {
            const src = this.ctx.createBufferSource();
            src.buffer = buffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(950, now);
            const env = this.ctx.createGain();
            env.gain.setValueAtTime(0.18, now);
            env.gain.exponentialRampToValueAtTime(0.001, now + profile.noiseDuration);
            src.connect(filter);
            filter.connect(env);
            env.connect(this.sfxGain || this.ctx.destination);
            src.start(now);
            src.stop(now + profile.noiseDuration);
          }
        }

        return true;
      } catch (_err) {
        return false;
      }
    }

    startMusic() {
      if (this.musicPlaying && this.musicTimerId !== null) {
        return;
      }
      this.musicPlaying = true;
      if (!this.enabled || !this.ctx || this.musicTimerId !== null) {
        return;
      }
      this.musicTimerId = global.setInterval(() => {
        this.tickMusicStep();
      }, 210);
    }

    stopMusic() {
      this.musicPlaying = false;
      if (this.musicTimerId !== null) {
        global.clearInterval(this.musicTimerId);
        this.musicTimerId = null;
      }
      this.musicStep = 0;
    }

    tickMusicStep() {
      if (
        !this.musicPlaying ||
        !this.unlocked ||
        !this.ctx ||
        this.settings.muted ||
        this.settings.musicVolume <= 0
      ) {
        return;
      }

      try {
        const now = this.ctx.currentTime;
        const idx = this.musicStep % MUSIC_BASS_PATTERN.length;
        const bassFreq = MUSIC_BASS_PATTERN[idx];
        const arpFreq = MUSIC_ARP_PATTERN[idx];

        if (bassFreq > 0) {
          const osc = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(bassFreq, now);
          env.gain.setValueAtTime(0.12, now);
          env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(env);
          env.connect(this.musicGain || this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.19);
        }

        if (arpFreq > 0) {
          const osc2 = this.ctx.createOscillator();
          const env2 = this.ctx.createGain();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(arpFreq, now);
          env2.gain.setValueAtTime(0.055, now);
          env2.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc2.connect(env2);
          env2.connect(this.musicGain || this.ctx.destination);
          osc2.start(now);
          osc2.stop(now + 0.16);
        }

        this.musicStep += 1;
      } catch (_err) {
        // Ignore Web Audio step error
      }
    }

    destroy() {
      this.stopMusic();
      if (this.ctx && typeof this.ctx.close === 'function') {
        try {
          this.ctx.close();
        } catch (_err) {
          // Ignore close error
        }
      }
      this.ctx = null;
    }
  }

  BombSweep.SOUND_PROFILES = SOUND_PROFILES;
  BombSweep.AudioManager = AudioManager;
  BombSweep.formatKeyCode = formatKeyCode;
})(window);
