(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function createDefaultProgress(firstLevelId) {
    return {
      unlockedLevelIds: [firstLevelId],
      completedLevelIds: [],
      bestScores: {},
      bestTimes: {},
      selectedLevelId: firstLevelId,
    };
  }

  class ProgressManager {
    constructor(levelRegistry, storageKey) {
      this.levelRegistry = levelRegistry;
      this.storageKey = storageKey;
      this.firstLevelId = (levelRegistry.getFirstLevel() || { id: 1 }).id;
      this.data = this.load();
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

    load() {
      const fallback = createDefaultProgress(this.firstLevelId);
      const storage = this.getStorage();
      if (!storage) {
        return fallback;
      }

      try {
        const raw = storage.getItem(this.storageKey);
        if (!raw) {
          return fallback;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
          return fallback;
        }

        const validIds = new Set(this.levelRegistry.getAll().map((lvl) => lvl.id));

        const unlocked = Array.isArray(parsed.unlockedLevelIds)
          ? parsed.unlockedLevelIds.filter((id) => validIds.has(id))
          : [];
        if (!unlocked.includes(this.firstLevelId)) {
          unlocked.unshift(this.firstLevelId);
        }

        const completed = Array.isArray(parsed.completedLevelIds)
          ? parsed.completedLevelIds.filter((id) => validIds.has(id))
          : [];

        const selectedLevelId =
          validIds.has(parsed.selectedLevelId) && unlocked.includes(parsed.selectedLevelId)
            ? parsed.selectedLevelId
            : unlocked[unlocked.length - 1] || this.firstLevelId;

        return {
          unlockedLevelIds: Array.from(new Set(unlocked)).sort((a, b) => a - b),
          completedLevelIds: Array.from(new Set(completed)).sort((a, b) => a - b),
          bestScores:
            parsed.bestScores && typeof parsed.bestScores === 'object' ? { ...parsed.bestScores } : {},
          bestTimes:
            parsed.bestTimes && typeof parsed.bestTimes === 'object' ? { ...parsed.bestTimes } : {},
          selectedLevelId,
        };
      } catch (_err) {
        return fallback;
      }
    }

    save() {
      const storage = this.getStorage();
      if (!storage) {
        return false;
      }
      try {
        storage.setItem(this.storageKey, JSON.stringify(this.data));
        return true;
      } catch (_err) {
        return false;
      }
    }

    isUnlocked(levelId) {
      return this.data.unlockedLevelIds.includes(levelId);
    }

    isCompleted(levelId) {
      return this.data.completedLevelIds.includes(levelId);
    }

    getSelectedLevelId() {
      return this.isUnlocked(this.data.selectedLevelId)
        ? this.data.selectedLevelId
        : this.firstLevelId;
    }

    setSelectedLevelId(levelId) {
      if (!this.isUnlocked(levelId)) {
        return false;
      }
      this.data.selectedLevelId = levelId;
      this.save();
      return true;
    }

    getBestScore(levelId) {
      return this.data.bestScores[levelId] || 0;
    }

    getBestTime(levelId) {
      return typeof this.data.bestTimes[levelId] === 'number'
        ? this.data.bestTimes[levelId]
        : null;
    }

    completeLevel(levelId, { score = 0, timeRemaining = 0 } = {}) {
      if (!this.isUnlocked(levelId)) {
        this.data.unlockedLevelIds.push(levelId);
      }

      if (!this.isCompleted(levelId)) {
        this.data.completedLevelIds.push(levelId);
        this.data.completedLevelIds.sort((a, b) => a - b);
      }

      const prevBestScore = this.data.bestScores[levelId] || 0;
      if (score > prevBestScore) {
        this.data.bestScores[levelId] = score;
      }

      const prevBestTime = this.data.bestTimes[levelId];
      if (typeof prevBestTime !== 'number' || timeRemaining > prevBestTime) {
        this.data.bestTimes[levelId] = Math.round(timeRemaining);
      }

      let newlyUnlockedLevelId = null;
      const nextLevel = this.levelRegistry.getNextLevel(levelId);
      if (nextLevel && !this.isUnlocked(nextLevel.id)) {
        this.data.unlockedLevelIds.push(nextLevel.id);
        this.data.unlockedLevelIds.sort((a, b) => a - b);
        newlyUnlockedLevelId = nextLevel.id;
      }

      if (nextLevel && this.isUnlocked(nextLevel.id)) {
        this.data.selectedLevelId = nextLevel.id;
      } else {
        this.data.selectedLevelId = levelId;
      }

      this.save();

      return {
        completedLevelId: levelId,
        newlyUnlockedLevelId,
      };
    }

    getSummary() {
      const total = this.levelRegistry.count();
      return {
        total,
        unlockedCount: this.data.unlockedLevelIds.length,
        completedCount: this.data.completedLevelIds.length,
        unlockedLevelIds: [...this.data.unlockedLevelIds],
        completedLevelIds: [...this.data.completedLevelIds],
      };
    }

    resetProgress() {
      this.data = createDefaultProgress(this.firstLevelId);
      this.save();
    }
  }

  BombSweep.ProgressManager = ProgressManager;
})(window);
