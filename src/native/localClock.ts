import { requireOptionalNativeModule } from 'expo-modules-core';
import { ClockGuardState } from '../core/types';

interface NativeLocalClock {
  getClockSnapshot(): {
    wallTimeMs: number;
    monotonicMs: number;
    bootEpochMs: number;
  };
}

const nativeMod = requireOptionalNativeModule<NativeLocalClock>('LocalClock');

export interface ClockSnapshot {
  wallTimeMs: number;
  monotonicMs: number;
  bootEpochMs: number;
  source: 'ios-system-uptime' | 'web-performance-monotonic';
}

export function getClockSnapshot(): ClockSnapshot {
  if (nativeMod) {
    try {
      const snap = nativeMod.getClockSnapshot();
      return {
        wallTimeMs: snap.wallTimeMs,
        monotonicMs: snap.monotonicMs,
        bootEpochMs: snap.bootEpochMs,
        source: 'ios-system-uptime',
      };
    } catch {
      // Fallback below
    }
  }
  const wallTimeMs = Date.now();
  const monotonicMs =
    typeof globalThis.performance !== 'undefined' && typeof globalThis.performance.now === 'function'
      ? globalThis.performance.now()
      : wallTimeMs;
  return {
    wallTimeMs,
    monotonicMs,
    bootEpochMs: wallTimeMs - monotonicMs,
    source: 'web-performance-monotonic',
  };
}

export function createClockGuard(): ClockGuardState {
  const snap = getClockSnapshot();
  return {
    source: snap.source,
    anchorWallMs: snap.wallTimeMs,
    anchorMonotonicMs: snap.monotonicMs,
    anchorBootEpochMs: snap.bootEpochMs,
    lastWallMs: snap.wallTimeMs,
    lastMonotonicMs: snap.monotonicMs,
    verifiedElapsedMs: 0,
    tamperCount: 0,
    tampered: false,
    lastDriftSec: 0,
  };
}

const DRIFT_THRESHOLD_MS = 60_000; // 60 seconds wall-vs-monotonic divergence triggers tamper guard

/**
 * Advances the local monotonic clock guard.
 * Detects forward/backward system clock jumps offline by comparing wall clock delta
 * against ProcessInfo.systemUptime (iOS) or performance.now() (Web).
 */
export function tickClockGuard(
  prev: ClockGuardState,
  isFrozen: boolean
): { next: ClockGuardState; newlyTampered: boolean; driftSec: number } {
  const snap = getClockSnapshot();
  const wallDelta = snap.wallTimeMs - prev.lastWallMs;
  const monoDelta = snap.monotonicMs - prev.lastMonotonicMs;

  let verifiedAdd = 0;
  let newlyTampered = false;
  let driftSec = prev.lastDriftSec;
  let tampered = prev.tampered;
  let tamperCount = prev.tamperCount;

  if (monoDelta >= 0 && monoDelta < 24 * 3600 * 1000) {
    // Same process / boot session: monotonic clock is authoritative!
    const driftMs = wallDelta - monoDelta;
    if (Math.abs(driftMs) > DRIFT_THRESHOLD_MS) {
      newlyTampered = true;
      tampered = true;
      tamperCount += 1;
      driftSec = Math.round(driftMs / 1000);
      verifiedAdd = isFrozen ? 0 : Math.min(monoDelta, 5000);
    } else {
      verifiedAdd = isFrozen ? 0 : monoDelta;
      // Clear tampered banner only if boot epoch matches anchor within 90s
      if (tampered && Math.abs(snap.bootEpochMs - prev.anchorBootEpochMs) < 90_000) {
        tampered = false;
        driftSec = 0;
      }
    }
  } else {
    // App restarted or device rebooted (monotonic counter reset)
    const bootDriftMs = snap.bootEpochMs - prev.anchorBootEpochMs;
    if (snap.source === 'ios-system-uptime' && Math.abs(bootDriftMs) > 90_000) {
      newlyTampered = true;
      tampered = true;
      tamperCount += 1;
      driftSec = Math.round(bootDriftMs / 1000);
      verifiedAdd = 0;
    } else if (wallDelta > 0 && wallDelta < 7 * 24 * 3600 * 1000) {
      // Normal app restart without clock tampering
      verifiedAdd = isFrozen ? 0 : wallDelta;
    } else if (wallDelta < -DRIFT_THRESHOLD_MS) {
      newlyTampered = true;
      tampered = true;
      tamperCount += 1;
      driftSec = Math.round(wallDelta / 1000);
      verifiedAdd = 0;
    }
  }

  return {
    next: {
      ...prev,
      source: snap.source,
      lastWallMs: snap.wallTimeMs,
      lastMonotonicMs: snap.monotonicMs,
      verifiedElapsedMs: prev.verifiedElapsedMs + verifiedAdd,
      tamperCount,
      tampered,
      lastDriftSec: driftSec,
    },
    newlyTampered,
    driftSec,
  };
}

/**
 * Computes anti-tamper protected remaining duration:
 * takes the MAXIMUM of wall-clock remaining time and monotonic-verified remaining time,
 * so setting the device clock forward cannot expire the lock early.
 */
export function getProtectedRemainingMs(
  targetTotalDurationMs: number,
  endsAt: number,
  clockGuard: ClockGuardState | undefined,
  effectiveNowMs: number
): number {
  const wallRem = Math.max(0, endsAt - effectiveNowMs);
  if (!clockGuard) return wallRem;
  const monoRem = Math.max(0, targetTotalDurationMs - clockGuard.verifiedElapsedMs);
  return Math.max(wallRem, monoRem);
}

export const LocalClock = {
  isNativeAvailable: Boolean(nativeMod),
  getClockSnapshot,
  createClockGuard,
  tickClockGuard,
  getProtectedRemainingMs,
};
