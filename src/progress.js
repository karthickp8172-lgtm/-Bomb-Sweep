(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function createDefaultProgress(firstLevelId) {
    return {
      unlockedLevelIds: [firstLevelId],
      completedLevelIds: [],
      bestScores: {},
      bestTimes: {},
      bestTimeRemaining: {},
      campaignScores: {},
      campaignTimes: {},
      campaignCompleted: false,
      campaignRewardClaimed: false,
      everCompletedCampaign: false,
      campaignClearCount: 0,
      lastCampaignCompletedAt: null,
      selectedLevelId: firstLevelId,
    };
  }

  function sanitizeNumericMap(rawMap, validIds) {
    const clean = {};
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
      return clean;
    }
    const keys = Object.keys(rawMap);
    for (let i = 0; i < keys.length; i += 1) {
      const id = Number(keys[i]);
      const val = rawMap[keys[i]];
      if (validIds.has(id) && typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        clean[id] = val;
      }
    }
    return clean;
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

    deriveUnlockedIds(completedIds) {
      const levels = this.levelRegistry.getAll();
      const completedSet = new Set(completedIds);
      const unlocked = [];

      for (let i = 0; i < levels.length; i += 1) {
        const lvl = levels[i];
        if (i === 0) {
          unlocked.push(lvl.id);
        } else {
          const prevLevel = levels[i - 1];
          if (completedSet.has(prevLevel.id)) {
            unlocked.push(lvl.id);
          } else {
            break;
          }
        }
      }

      if (unlocked.length === 0 && levels.length > 0) {
        unlocked.push(levels[0].id);
      }
      return unlocked;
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
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return fallback;
        }

        const levels = this.levelRegistry.getAll();
        const validIds = new Set(levels.map((lvl) => lvl.id));

        const rawCompleted = Array.isArray(parsed.completedLevelIds)
          ? Array.from(
              new Set(
                parsed.completedLevelIds
                  .map((id) => Number(id))
                  .filter((id) => validIds.has(id))
              )
            ).sort((a, b) => a - b)
          : [];

        // Enforce contiguous prerequisite-based progression so corrupted saves recover consistently
        const unlocked = this.deriveUnlockedIds(rawCompleted);
        const unlockedSet = new Set(unlocked);
        const completed = rawCompleted.filter((id) => unlockedSet.has(id));

        const parsedSelected = Number(parsed.selectedLevelId);
        const selectedLevelId =
          validIds.has(parsedSelected) && unlocked.includes(parsedSelected)
            ? parsedSelected
            : unlocked[unlocked.length - 1] || this.firstLevelId;

        const bestScores = sanitizeNumericMap(parsed.bestScores, validIds);
        const bestTimes = sanitizeNumericMap(parsed.bestTimes, validIds);
        const bestTimeRemaining = sanitizeNumericMap(parsed.bestTimeRemaining, validIds);

        // Maintain compatibility with legacy saves lacking campaign-run maps
        const campaignScores = parsed.campaignScores
          ? sanitizeNumericMap(parsed.campaignScores, validIds)
          : {};
        const campaignTimes = parsed.campaignTimes
          ? sanitizeNumericMap(parsed.campaignTimes, validIds)
          : {};
        for (let i = 0; i < completed.length; i += 1) {
          const cid = completed[i];
          if (typeof campaignScores[cid] !== 'number' && typeof bestScores[cid] === 'number') {
            campaignScores[cid] = bestScores[cid];
          }
          if (typeof campaignTimes[cid] !== 'number' && typeof bestTimes[cid] === 'number') {
            campaignTimes[cid] = bestTimes[cid];
          }
        }

        const allLevelsCompleted = levels.length > 0 && completed.length >= levels.length;
        const everCompletedCampaign =
          typeof parsed.everCompletedCampaign === 'boolean'
            ? parsed.everCompletedCampaign || allLevelsCompleted
            : allLevelsCompleted;
        const campaignClearCount =
          typeof parsed.campaignClearCount === 'number' &&
          Number.isFinite(parsed.campaignClearCount) &&
          parsed.campaignClearCount >= 0
            ? Math.floor(parsed.campaignClearCount)
            : allLevelsCompleted
              ? 1
              : 0;
        const lastCampaignCompletedAt =
          typeof parsed.lastCampaignCompletedAt === 'string'
            ? parsed.lastCampaignCompletedAt
            : null;
        const campaignRewardClaimed =
          typeof parsed.campaignRewardClaimed === 'boolean'
            ? parsed.campaignRewardClaimed && allLevelsCompleted
            : allLevelsCompleted;

        return {
          unlockedLevelIds: unlocked,
          completedLevelIds: completed,
          bestScores,
          bestTimes,
          bestTimeRemaining,
          campaignScores,
          campaignTimes,
          campaignCompleted: allLevelsCompleted,
          campaignRewardClaimed,
          everCompletedCampaign,
          campaignClearCount,
          lastCampaignCompletedAt,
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

    getPrerequisiteLevel(levelId) {
      const levels = this.levelRegistry.getAll();
      const idx = levels.findIndex((lvl) => lvl.id === levelId);
      if (idx <= 0) {
        return null;
      }
      return levels[idx - 1];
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

    getBestTimeRemaining(levelId) {
      return typeof this.data.bestTimeRemaining[levelId] === 'number'
        ? this.data.bestTimeRemaining[levelId]
        : null;
    }

    completeLevel(
      levelId,
      { score = 0, timeRemaining = 0, completionTime = null } = {}
    ) {
      if (!this.isUnlocked(levelId)) {
        return {
          completedLevelId: levelId,
          newlyUnlockedLevelId: null,
          rejected: true,
        };
      }

      if (!this.isCompleted(levelId)) {
        this.data.completedLevelIds.push(levelId);
        this.data.completedLevelIds.sort((a, b) => a - b);
      }

      const safeScore =
        typeof score === 'number' && Number.isFinite(score) && score >= 0
          ? Math.round(score)
          : 0;
      const safeTimeRemaining =
        typeof timeRemaining === 'number' && Number.isFinite(timeRemaining)
          ? Math.max(0, timeRemaining)
          : 0;

      const prevBestScore = this.data.bestScores[levelId] || 0;
      if (safeScore > prevBestScore) {
        this.data.bestScores[levelId] = safeScore;
      }
      this.data.campaignScores[levelId] = safeScore;

      if (typeof completionTime === 'number' && Number.isFinite(completionTime) && completionTime >= 0) {
        const roundedElapsed = Math.round(completionTime * 10) / 10;
        const prevBestTime = this.data.bestTimes[levelId];
        if (typeof prevBestTime !== 'number' || roundedElapsed < prevBestTime) {
          this.data.bestTimes[levelId] = roundedElapsed;
        }
        this.data.campaignTimes[levelId] = roundedElapsed;
      }

      const roundedRemaining = Math.max(0, Math.round(safeTimeRemaining));
      const prevBestRemaining = this.data.bestTimeRemaining[levelId];
      if (typeof prevBestRemaining !== 'number' || roundedRemaining > prevBestRemaining) {
        this.data.bestTimeRemaining[levelId] = roundedRemaining;
      }

      const prevUnlocked = new Set(this.data.unlockedLevelIds);
      this.data.unlockedLevelIds = this.deriveUnlockedIds(this.data.completedLevelIds);
      this.data.campaignCompleted =
        this.levelRegistry.count() > 0 &&
        this.data.completedLevelIds.length >= this.levelRegistry.count();

      let newlyUnlockedLevelId = null;
      const nextLevel = this.levelRegistry.getNextLevel(levelId);
      if (nextLevel && this.isUnlocked(nextLevel.id) && !prevUnlocked.has(nextLevel.id)) {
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
        campaignCompleted: this.data.campaignCompleted,
        rejected: false,
      };
    }

    hasCompletedCampaign() {
      const total = this.levelRegistry.count();
      return Boolean(
        total > 0 &&
          this.data.campaignCompleted &&
          this.data.completedLevelIds.length >= total
      );
    }

    hasEverCompletedCampaign() {
      return Boolean(this.data.everCompletedCampaign || this.hasCompletedCampaign());
    }

    recordCampaignVictory() {
      if (!this.hasCompletedCampaign()) {
        return {
          completed: false,
          rewardNewlyAwarded: false,
          campaignClearCount: this.data.campaignClearCount || 0,
        };
      }

      const rewardNewlyAwarded = !this.data.campaignRewardClaimed;
      this.data.campaignRewardClaimed = true;
      this.data.everCompletedCampaign = true;
      this.data.campaignClearCount = (this.data.campaignClearCount || 0) + 1;
      this.data.lastCampaignCompletedAt = new Date().toISOString();
      this.save();

      return {
        completed: true,
        rewardNewlyAwarded,
        campaignClearCount: this.data.campaignClearCount,
      };
    }

    getSummary() {
      const total = this.levelRegistry.count();
      const levels = this.levelRegistry.getAll();
      let totalBestScore = 0;
      let totalBestTime = 0;
      let campaignScore = 0;
      let campaignTime = 0;

      for (let i = 0; i < levels.length; i += 1) {
        const id = levels[i].id;
        const bestS = this.data.bestScores[id] || 0;
        const bestT = typeof this.data.bestTimes[id] === 'number' ? this.data.bestTimes[id] : 0;
        totalBestScore += bestS;
        totalBestTime += bestT;

        if (this.isCompleted(id)) {
          campaignScore +=
            typeof this.data.campaignScores[id] === 'number'
              ? this.data.campaignScores[id]
              : bestS;
          campaignTime +=
            typeof this.data.campaignTimes[id] === 'number'
              ? this.data.campaignTimes[id]
              : bestT;
        }
      }

      const roundedCampaignTime = Math.round(campaignTime * 10) / 10;
      const roundedBestTime = Math.round(totalBestTime * 10) / 10;

      return {
        total,
        unlockedCount: this.data.unlockedLevelIds.length,
        completedCount: this.data.completedLevelIds.length,
        totalBestScore,
        totalBestTime: roundedBestTime,
        campaignScore,
        campaignTime: roundedCampaignTime,
        campaignCompleted: this.hasCompletedCampaign(),
        everCompletedCampaign: this.hasEverCompletedCampaign(),
        campaignClearCount: this.data.campaignClearCount || 0,
        lastCampaignCompletedAt: this.data.lastCampaignCompletedAt || null,
        unlockedLevelIds: [...this.data.unlockedLevelIds],
        completedLevelIds: [...this.data.completedLevelIds],
      };
    }

    /**
     * Starts a new campaign by resetting active level progression while
     * preserving permanent best-score, best-time, and career clear records.
     */
    startNewGame() {
      this.data = {
        unlockedLevelIds: [this.firstLevelId],
        completedLevelIds: [],
        bestScores: { ...this.data.bestScores },
        bestTimes: { ...this.data.bestTimes },
        bestTimeRemaining: { ...this.data.bestTimeRemaining },
        campaignScores: {},
        campaignTimes: {},
        campaignCompleted: false,
        campaignRewardClaimed: false,
        everCompletedCampaign: Boolean(this.data.everCompletedCampaign),
        campaignClearCount: this.data.campaignClearCount || 0,
        lastCampaignCompletedAt: this.data.lastCampaignCompletedAt || null,
        selectedLevelId: this.firstLevelId,
      };
      this.save();
      return this.getSummary();
    }

    resetProgress() {
      this.data = createDefaultProgress(this.firstLevelId);
      this.save();
    }
  }

  BombSweep.ProgressManager = ProgressManager;
})(window);
