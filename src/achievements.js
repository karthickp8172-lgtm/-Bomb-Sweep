(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  const ACHIEVEMENTS = Object.freeze([
    Object.freeze({
      id: 'first_sweep',
      title: 'First Sweep',
      description: 'Complete your first Bomb Sweep sector.',
      rewardPoints: 150,
      check: (ctx) => ctx.completedCount >= 1,
    }),
    Object.freeze({
      id: 'unscathed',
      title: 'Untouched Operator',
      description: 'Complete any sector without losing health.',
      rewardPoints: 200,
      check: (ctx) => ctx.playerHp >= ctx.playerMaxHp,
    }),
    Object.freeze({
      id: 'minimalist',
      title: 'Minimal Resource',
      description: 'Clear a sector using 50% or less of its move budget or earning its efficiency bonus.',
      rewardPoints: 300,
      check: (ctx) =>
        ctx.efficiencyBonusAwarded ||
        (ctx.maxMoves > 0 && ctx.movesUsed <= Math.floor(ctx.maxMoves * 0.5)),
    }),
    Object.freeze({
      id: 'combo_master',
      title: 'Chain Defuser',
      description: 'Reach a 3x consecutive bomb placement combo in a sector.',
      rewardPoints: 350,
      check: (ctx) => ctx.maxComboInLevel >= 3,
    }),
    Object.freeze({
      id: 'hazard_evader',
      title: 'Ghost Protocol',
      description: 'Clear a hazard sector with full health and zero bomb shocks.',
      rewardPoints: 400,
      check: (ctx) =>
        Boolean(ctx.hazardsEnabled) &&
        ctx.playerHp >= ctx.playerMaxHp &&
        ctx.bombShockCount === 0,
    }),
    Object.freeze({
      id: 'campaign_clear',
      title: 'Master Sweeper',
      description: 'Complete all 5 Bomb Sweep campaign sectors.',
      rewardPoints: 750,
      check: (ctx) => ctx.totalLevels > 0 && ctx.completedCount >= ctx.totalLevels,
    }),
  ]);

  function createDefaultAchievementData() {
    return {
      unlockedIds: [],
      rewardClaimedIds: [],
      unlockedAt: {},
      totalRewardPoints: 0,
    };
  }

  class AchievementManager {
    constructor(storageKey) {
      this.storageKey = storageKey;
      this.catalog = ACHIEVEMENTS;
      this.validIds = new Set(ACHIEVEMENTS.map((a) => a.id));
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
      const fallback = createDefaultAchievementData();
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

        const unlockedIds = Array.isArray(parsed.unlockedIds)
          ? Array.from(new Set(parsed.unlockedIds.filter((id) => this.validIds.has(id))))
          : [];

        const rewardClaimedIds = Array.isArray(parsed.rewardClaimedIds)
          ? Array.from(
              new Set(parsed.rewardClaimedIds.filter((id) => this.validIds.has(id)))
            )
          : [...unlockedIds];

        const unlockedAt = {};
        if (parsed.unlockedAt && typeof parsed.unlockedAt === 'object') {
          for (const id of unlockedIds) {
            if (typeof parsed.unlockedAt[id] === 'string') {
              unlockedAt[id] = parsed.unlockedAt[id];
            }
          }
        }

        // Recompute totalRewardPoints strictly from claimed valid achievement IDs
        let totalRewardPoints = 0;
        for (const ach of this.catalog) {
          if (rewardClaimedIds.includes(ach.id)) {
            totalRewardPoints += ach.rewardPoints;
          }
        }

        return {
          unlockedIds,
          rewardClaimedIds,
          unlockedAt,
          totalRewardPoints,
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

    isUnlocked(id) {
      return this.data.unlockedIds.includes(id);
    }

    hasClaimedReward(id) {
      return this.data.rewardClaimedIds.includes(id);
    }

    evaluateCompletion(context) {
      const newlyUnlocked = [];
      let newlyAwardedPoints = 0;
      const timestamp = new Date().toISOString();

      for (let i = 0; i < this.catalog.length; i += 1) {
        const ach = this.catalog[i];
        if (this.isUnlocked(ach.id)) {
          continue;
        }

        if (ach.check(context)) {
          this.data.unlockedIds.push(ach.id);
          this.data.unlockedAt[ach.id] = timestamp;

          if (!this.hasClaimedReward(ach.id)) {
            this.data.rewardClaimedIds.push(ach.id);
            this.data.totalRewardPoints += ach.rewardPoints;
            newlyAwardedPoints += ach.rewardPoints;
          }

          newlyUnlocked.push(ach);
        }
      }

      if (newlyUnlocked.length > 0) {
        this.save();
      }

      return {
        newlyUnlocked,
        newlyAwardedPoints,
      };
    }

    getAllWithStatus() {
      return this.catalog.map((ach) => ({
        ...ach,
        unlocked: this.isUnlocked(ach.id),
        unlockedAt: this.data.unlockedAt[ach.id] || null,
      }));
    }

    getSummary() {
      return {
        unlockedCount: this.data.unlockedIds.length,
        totalCount: this.catalog.length,
        totalRewardPoints: this.data.totalRewardPoints,
      };
    }

    resetAchievements() {
      this.data = createDefaultAchievementData();
      this.save();
    }
  }

  BombSweep.ACHIEVEMENTS = ACHIEVEMENTS;
  BombSweep.AchievementManager = AchievementManager;
})(window);
