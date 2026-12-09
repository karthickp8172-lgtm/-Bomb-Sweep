(function (global) {
  'use strict';

  const BombSweep = global.BombSweep || (global.BombSweep = {});

  function createSafeZoneState(zoneConfig, arena) {
    const tileSize = arena.tileSize;
    return {
      id: zoneConfig.id,
      label: zoneConfig.label || zoneConfig.id,
      col: zoneConfig.col,
      row: zoneConfig.row,
      x: arena.offsetX + zoneConfig.col * tileSize,
      y: arena.offsetY + zoneConfig.row * tileSize,
      width: tileSize,
      height: tileSize,
      centerX: arena.offsetX + zoneConfig.col * tileSize + tileSize / 2,
      centerY: arena.offsetY + zoneConfig.row * tileSize + tileSize / 2,
      active: zoneConfig.active !== false,
      acceptedBombIds: Array.isArray(zoneConfig.acceptedBombIds)
        ? [...zoneConfig.acceptedBombIds]
        : [],
      acceptedTypes: Array.isArray(zoneConfig.acceptedTypes)
        ? [...zoneConfig.acceptedTypes]
        : [],
      occupiedByBombId: null,
      rejectFlashRemaining: 0,
    };
  }

  function setSafeZoneActive(state, safeZoneId, active) {
    let updated = false;
    for (let i = 0; i < state.safeZones.length; i += 1) {
      if (state.safeZones[i].id === safeZoneId) {
        state.safeZones[i].active = Boolean(active);
        updated = true;
      }
    }
    return updated;
  }

  function canAcceptBomb(zone, bomb) {
    if (!zone) {
      return { accepted: false, reason: 'missing_zone' };
    }
    if (!bomb || bomb.secured || bomb.detonated || bomb.exploded) {
      return { accepted: false, reason: 'bomb_unavailable' };
    }
    if (!zone.active) {
      return { accepted: false, reason: 'inactive_zone' };
    }
    if (zone.occupiedByBombId !== null) {
      return { accepted: false, reason: 'zone_occupied' };
    }
    if (zone.acceptedBombIds.length > 0 && !zone.acceptedBombIds.includes(bomb.id)) {
      return { accepted: false, reason: 'wrong_bomb_target' };
    }
    if (zone.acceptedTypes.length > 0 && !zone.acceptedTypes.includes(bomb.type)) {
      return { accepted: false, reason: 'wrong_bomb_type' };
    }
    return { accepted: true, reason: 'valid' };
  }

  function secureBomb(state, config, bomb, zone) {
    bomb.x = zone.centerX;
    bomb.y = zone.centerY;
    bomb.fromX = zone.centerX;
    bomb.fromY = zone.centerY;
    bomb.targetX = zone.centerX;
    bomb.targetY = zone.centerY;
    bomb.isMoving = false;
    bomb.moveProgress = 1;
    bomb.fuseActive = false;
    bomb.secured = true;
    bomb.safeZoneId = zone.id;

    zone.occupiedByBombId = bomb.id;
    zone.rejectFlashRemaining = 0;

    let points = 0;
    let comboCount = 1;
    if (BombSweep.ScoringSystem) {
      const breakdown = BombSweep.ScoringSystem.applyBombPlacementScore(
        state,
        config,
        bomb
      );
      points = breakdown.totalPoints;
      comboCount = breakdown.comboCount;
    } else {
      points = config.BOMB.SCORE_PER_BOMB + Math.round(bomb.fuseRemaining * config.BOMB.SCORE_PER_FUSE_SECOND);
      state.score += points;
    }

    if (Array.isArray(state.secureEffects)) {
      const label =
        comboCount >= 2 ? `+${points} (x${comboCount})` : `+${points} SECURED`;
      state.secureEffects.push({
        col: zone.col,
        row: zone.row,
        x: zone.centerX,
        y: zone.centerY,
        label,
        kind: 'success',
        elapsed: 0,
        duration: 1.0,
      });
    }

    return points;
  }

  function getZoneAt(state, col, row) {
    for (let i = 0; i < state.safeZones.length; i += 1) {
      const zone = state.safeZones[i];
      if (zone.col === col && zone.row === row) {
        return zone;
      }
    }
    return null;
  }

  function processBombCaptures(state, config) {
    const securedBombs = [];
    const rejectedAttempts = [];

    for (let b = 0; b < state.bombs.length; b += 1) {
      const bomb = state.bombs[b];
      if (bomb.isMoving || bomb.secured || bomb.detonated || bomb.exploded) {
        continue;
      }

      const zone = getZoneAt(state, bomb.col, bomb.row);
      if (!zone) {
        continue;
      }

      const validation = canAcceptBomb(zone, bomb);
      if (validation.accepted) {
        const points = secureBomb(state, config, bomb, zone);
        securedBombs.push({ bomb, zone, points });
      } else {
        if (BombSweep.ScoringSystem) {
          BombSweep.ScoringSystem.resetCombo(state);
        }
        if (zone.rejectFlashRemaining <= 0) {
          zone.rejectFlashRemaining = 0.6;
          if (Array.isArray(state.secureEffects)) {
            state.secureEffects.push({
              col: zone.col,
              row: zone.row,
              x: zone.centerX,
              y: zone.centerY,
              label:
                validation.reason === 'inactive_zone' ? 'ZONE INACTIVE' : 'WRONG ZONE',
              kind: 'reject',
              elapsed: 0,
              duration: 0.75,
            });
          }
        }
        rejectedAttempts.push({ bomb, zone, reason: validation.reason });
      }
    }

    return {
      securedBombs,
      rejectedAttempts,
      allSecured: areAllBombsSecured(state),
    };
  }

  function areAllBombsSecured(state) {
    if (!state.bombs || state.bombs.length === 0) {
      return false;
    }
    for (let i = 0; i < state.bombs.length; i += 1) {
      if (!state.bombs[i].secured) {
        return false;
      }
    }
    return true;
  }

  function updateEffects(state, dt) {
    if (Array.isArray(state.safeZones)) {
      for (let i = 0; i < state.safeZones.length; i += 1) {
        if (state.safeZones[i].rejectFlashRemaining > 0) {
          state.safeZones[i].rejectFlashRemaining = Math.max(
            0,
            state.safeZones[i].rejectFlashRemaining - dt
          );
        }
      }
    }

    if (Array.isArray(state.secureEffects) && state.secureEffects.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < state.secureEffects.length; i += 1) {
        const effect = state.secureEffects[i];
        effect.elapsed += dt;
        if (effect.elapsed < effect.duration) {
          state.secureEffects[writeIdx] = effect;
          writeIdx += 1;
        }
      }
      state.secureEffects.length = writeIdx;
    }
  }

  BombSweep.SafeZoneSystem = Object.freeze({
    createSafeZoneState,
    setSafeZoneActive,
    canAcceptBomb,
    secureBomb,
    getZoneAt,
    processBombCaptures,
    areAllBombsSecured,
    updateEffects,
  });
})(window);
