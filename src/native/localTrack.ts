import { requireOptionalNativeModule } from 'expo-modules-core';
import { GeoPoint, PrivateZone, TrackActivityType } from '../core/types';

interface NativeLocalTrack {
  startRecording(): Promise<boolean>;
  stopRecording(): Promise<{
    startedAt: number;
    endedAt: number;
    distanceMeters: number;
    steps: number;
    points: GeoPoint[];
  }>;
  getStatus(): {
    isRecording: boolean;
    startedAt: number;
    distanceMeters: number;
    steps: number;
    points: GeoPoint[];
  };
}

const nativeMod = requireOptionalNativeModule<NativeLocalTrack>('LocalTrack');

export function haversineMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeRouteDistance(points: GeoPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Verifies pedometer steps against recorded GPS distance.
 * Typical human walking/running stride length ranges from ~0.42m to ~1.45m per step.
 */
export function verifyStepsAgainstDistance(
  distanceMeters: number,
  steps: number,
  activityType: TrackActivityType
): { strideMeters: number | null; status: 'verified' | 'warning' | 'no_steps' } {
  if (activityType === 'ride') {
    return { strideMeters: null, status: 'verified' };
  }
  if (steps <= 0) {
    return { strideMeters: null, status: 'no_steps' };
  }
  const stride = distanceMeters / steps;
  const ok = distanceMeters < 50 || (stride >= 0.4 && stride <= 1.45);
  return {
    strideMeters: Math.round(stride * 100) / 100,
    status: ok ? 'verified' : 'warning',
  };
}

/**
 * Strips start/end points within trimRadiusMeters of the endpoints AND
 * removes any point falling inside user-defined private zones.
 * All processing runs 100% locally on-device.
 */
export function applyLocalPrivacyTrim(
  rawPoints: GeoPoint[],
  trimStartEndMeters: number,
  privateZones: PrivateZone[]
): { trimmed: GeoPoint[]; zonesApplied: number } {
  if (rawPoints.length === 0) {
    return { trimmed: [], zonesApplied: 0 };
  }

  let working = [...rawPoints];
  if (trimStartEndMeters > 0 && working.length >= 4) {
    const startOrigin = working[0];
    const endOrigin = working[working.length - 1];
    let startIdx = 0;
    while (
      startIdx < working.length - 2 &&
      haversineMeters(startOrigin, working[startIdx]) < trimStartEndMeters
    ) {
      startIdx++;
    }
    let endIdx = working.length - 1;
    while (
      endIdx > startIdx + 1 &&
      haversineMeters(endOrigin, working[endIdx]) < trimStartEndMeters
    ) {
      endIdx--;
    }
    working = working.slice(startIdx, endIdx + 1);
  }

  const triggeredZones = new Set<string>();
  const filtered = working.filter((pt) => {
    for (const z of privateZones) {
      if (haversineMeters(pt, z) <= z.radiusMeters) {
        triggeredZones.add(z.id);
        return false;
      }
    }
    return true;
  });

  return {
    trimmed: filtered,
    zonesApplied: triggeredZones.size,
  };
}

export function generateSimulatedNextPoint(
  prev: GeoPoint | null,
  stepIndex: number,
  activityType: TrackActivityType
): { point: GeoPoint; deltaSteps: number } {
  const baseLat = 31.2304;
  const baseLon = 121.4737;
  const stepMeters =
    activityType === 'ride' ? 42 : activityType === 'run' ? 24 : activityType === 'hike' ? 16 : 13;
  const angle = (stepIndex * 0.24) + Math.sin(stepIndex * 0.15) * 0.45;
  const dLat = (Math.cos(angle) * stepMeters) / 111111;
  const dLon = (Math.sin(angle) * stepMeters) / (111111 * Math.cos((baseLat * Math.PI) / 180));

  const point: GeoPoint = prev
    ? {
        latitude: prev.latitude + dLat,
        longitude: prev.longitude + dLon,
        accuracy: 6,
        timestamp: Date.now(),
      }
    : {
        latitude: baseLat,
        longitude: baseLon,
        accuracy: 6,
        timestamp: Date.now(),
      };

  const deltaSteps =
    activityType === 'ride'
      ? 0
      : Math.max(8, Math.round(stepMeters / (activityType === 'run' ? 0.92 : 0.72)));

  return { point, deltaSteps };
}

export const LocalTrack = {
  isNativeAvailable: Boolean(nativeMod),
  async startNative() {
    if (!nativeMod) return false;
    return nativeMod.startRecording();
  },
  async stopNative() {
    if (!nativeMod) return null;
    return nativeMod.stopRecording();
  },
};
