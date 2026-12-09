import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useApp } from '../core/store';
import { GeoPoint, TrackActivityType, TrackRecord } from '../core/types';
import {
  applyLocalPrivacyTrim,
  computeRouteDistance,
  generateSimulatedNextPoint,
  verifyStepsAgainstDistance,
} from '../native/localTrack';
import { RouteSvgPreview } from '../components/RouteSvgPreview';
import { formatDateTime, formatDurationCompact } from '../core/format';

export const TrackScreen: React.FC = () => {
  const {
    colors,
    t,
    settings,
    activeLock,
    tracks,
    privateZones,
    updateSettings,
    addTrackRecord,
    deleteTrackRecord,
    addPrivateZone,
    removePrivateZone,
  } = useApp();

  const [activityType, setActivityType] = useState<TrackActivityType>('run');
  const [recording, setRecording] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [points, setPoints] = useState<GeoPoint[]>([]);
  const [steps, setSteps] = useState(0);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Add private zone form
  const [zoneName, setZoneName] = useState('');
  const [zoneRadius, setZoneRadius] = useState('250');

  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clockRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const webWatchIdRef = useRef<number | null>(null);
  const stepIdxRef = useRef(0);
  const lastPtRef = useRef<GeoPoint | null>(null);

  useEffect(() => {
    return () => {
      if (simTimerRef.current) clearInterval(simTimerRef.current);
      if (clockRef.current) clearInterval(clockRef.current);
      watchSubRef.current?.remove();
      if (webWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(webWatchIdRef.current);
      }
    };
  }, []);

  const distanceMeters = computeRouteDistance(points);
  const stepCheck = verifyStepsAgainstDistance(distanceMeters, steps, activityType);
  const paceMinPerKm =
    distanceMeters >= 50 && elapsedSec > 0 ? elapsedSec / 60 / (distanceMeters / 1000) : null;

  const beginClock = () => {
    const start = Date.now();
    setStartedAt(start);
    setElapsedSec(0);
    clockRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
  };

  const startSimulated = () => {
    setErrMsg(null);
    setPoints([]);
    setSteps(0);
    stepIdxRef.current = 0;
    lastPtRef.current = null;
    setRecording(true);
    setIsSimulating(true);
    beginClock();

    // Seed initial point immediately
    const first = generateSimulatedNextPoint(null, 0, activityType);
    lastPtRef.current = first.point;
    setPoints([first.point]);
    setSteps(first.deltaSteps);

    simTimerRef.current = setInterval(() => {
      stepIdxRef.current += 1;
      const next = generateSimulatedNextPoint(lastPtRef.current, stepIdxRef.current, activityType);
      lastPtRef.current = next.point;
      setPoints((prev) => [...prev, next.point]);
      setSteps((s) => s + next.deltaSteps);
    }, 700);
  };

  const startRealGps = async () => {
    setErrMsg(null);
    setPoints([]);
    setSteps(0);
    lastPtRef.current = null;

    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setErrMsg('Geolocation API not available in this browser — use Simulate Route.');
        return;
      }
      setRecording(true);
      setIsSimulating(false);
      beginClock();
      webWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const pt: GeoPoint = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp,
          };
          setPoints((prev) => {
            const next = [...prev, pt];
            if (prev.length > 0 && activityType !== 'ride') {
              const d = computeRouteDistance([prev[prev.length - 1], pt]);
              setSteps((s) => s + Math.round(d / 0.78));
            }
            return next;
          });
        },
        (e) => setErrMsg(e.message),
        { enableHighAccuracy: true }
      );
      return;
    }

    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) {
      setErrMsg('Location access is not granted');
      return;
    }
    setRecording(true);
    setIsSimulating(false);
    beginClock();
    watchSubRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5 },
      (loc) => {
        const pt: GeoPoint = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          accuracy: loc.coords.accuracy ?? 10,
          timestamp: loc.timestamp,
        };
        setPoints((prev) => {
          const next = [...prev, pt];
          if (prev.length > 0 && activityType !== 'ride') {
            const d = computeRouteDistance([prev[prev.length - 1], pt]);
            setSteps((s) => s + Math.round(d / 0.78));
          }
          return next;
        });
      }
    );
  };

  const stopAndSave = () => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    if (clockRef.current) {
      clearInterval(clockRef.current);
      clockRef.current = null;
    }
    watchSubRef.current?.remove();
    watchSubRef.current = null;
    if (webWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(webWatchIdRef.current);
      webWatchIdRef.current = null;
    }

    const endedAt = Date.now();
    const { trimmed, zonesApplied } = applyLocalPrivacyTrim(
      points,
      settings.trackTrimRadiusMeters,
      privateZones
    );
    const rec: TrackRecord = {
      id: `trk_${Date.now().toString(36)}`,
      activityType,
      startedAt: startedAt || endedAt,
      endedAt,
      durationSec: Math.max(1, elapsedSec),
      distanceMeters,
      steps,
      strideMeters: stepCheck.strideMeters,
      stepCheckStatus: stepCheck.status,
      rawPointsCount: points.length,
      trimmedPointsCount: trimmed.length,
      trimmedPoints: trimmed,
      privacyTrimStartEndMeters: settings.trackTrimRadiusMeters,
      privateZonesApplied: zonesApplied,
    };

    if (points.length >= 2) {
      addTrackRecord(rec);
    }
    setRecording(false);
    setIsSimulating(false);
  };

  const handleAddZone = () => {
    if (!zoneName.trim()) return;
    // Default near current track or Shanghai demo anchor so simulated routes can trigger privacy zone trimming
    const anchor = points[0] ?? { latitude: 31.2304, longitude: 121.4737 };
    addPrivateZone({
      name: zoneName.trim(),
      latitude: anchor.latitude,
      longitude: anchor.longitude,
      radiusMeters: Math.max(50, Number(zoneRadius) || 250),
    });
    setZoneName('');
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.screenTitle, { color: colors.text }]}>{t.track.title}</Text>
      <Text style={[styles.screenSub, { color: colors.textMuted }]}>{t.track.subtitle}</Text>

      {activeLock && activeLock.status === 'locked' ? (
        <View style={[styles.bonusBanner, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
          <Ionicons name="flash" size={16} color={colors.success} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.success, flex: 1 }}>
            {t.track.applyLockBonus}
          </Text>
        </View>
      ) : null}

      {/* Recorder Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: recording ? colors.primary : colors.border }]}>
        <View style={styles.chipRow}>
          {(['run', 'walk', 'ride', 'hike'] as TrackActivityType[]).map((tp) => {
            const sel = activityType === tp;
            return (
              <Pressable
                key={tp}
                disabled={recording}
                onPress={() => setActivityType(tp)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: sel ? colors.primaryText : colors.text }}>
                  {t.track.types[tp]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Live metrics */}
        <View style={styles.metricsGrid}>
          <View style={[styles.metricBox, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={[styles.metricVal, { color: colors.text }]}>
              {(distanceMeters / 1000).toFixed(2)} {t.common.km}
            </Text>
            <Text style={[styles.metricLbl, { color: colors.textMuted }]}>{t.track.distance}</Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={[styles.metricVal, { color: colors.text }]}>
              {formatDurationCompact(elapsedSec)}
            </Text>
            <Text style={[styles.metricLbl, { color: colors.textMuted }]}>{t.track.duration}</Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={[styles.metricVal, { color: colors.text }]}>
              {paceMinPerKm ? `${paceMinPerKm.toFixed(1)}'/km` : '--'}
            </Text>
            <Text style={[styles.metricLbl, { color: colors.textMuted }]}>{t.track.pace}</Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: colors.surfaceAlt }]}>
            <Text
              style={[
                styles.metricVal,
                {
                  color:
                    stepCheck.status === 'verified'
                      ? colors.success
                      : stepCheck.status === 'warning'
                        ? colors.warning
                        : colors.textMuted,
                },
              ]}
            >
              {steps} {t.common.steps}
            </Text>
            <Text style={[styles.metricLbl, { color: colors.textMuted }]}>
              {stepCheck.status === 'verified'
                ? t.track.stepVerified
                : stepCheck.status === 'warning'
                  ? t.track.stepWarning
                  : t.track.stepNone}
            </Text>
          </View>
        </View>

        <RouteSvgPreview points={points} height={150} />

        {errMsg ? <Text style={{ fontSize: 12, color: colors.danger }}>{errMsg}</Text> : null}

        {recording ? (
          <Pressable
            onPress={stopAndSave}
            style={[styles.primaryBtn, { backgroundColor: colors.danger }]}
          >
            <Ionicons name="stop-circle-outline" size={18} color="#FFFFFF" />
            <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
              {t.track.stopSave} ({isSimulating ? 'SIM' : 'GPS'})
            </Text>
          </Pressable>
        ) : (
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => void startRealGps()}
              style={[styles.halfBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            >
              <Ionicons name="navigate-outline" size={17} color={colors.primary} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                {t.track.startGps}
              </Text>
            </Pressable>
            <Pressable
              onPress={startSimulated}
              style={[styles.halfBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
            >
              <Ionicons name="play-outline" size={17} color={colors.primaryText} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primaryText }}>
                {t.track.startSim}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Local Privacy Trimming Settings */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t.track.privacyCardTitle}</Text>
        <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>
          {t.track.trimRadius}: {settings.trackTrimRadiusMeters} {t.common.meters}
        </Text>
        <View style={styles.chipRow}>
          {[0, 100, 200, 500].map((r) => {
            const sel = settings.trackTrimRadiusMeters === r;
            return (
              <Pressable
                key={r}
                onPress={() => updateSettings({ trackTrimRadiusMeters: r })}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                  {r}m
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.smallLabel, { color: colors.textSecondary, marginTop: 6 }]}>
          {t.track.privateZones} ({privateZones.length})
        </Text>
        <View style={styles.zoneInputRow}>
          <TextInput
            value={zoneName}
            onChangeText={setZoneName}
            placeholder={t.track.zoneNamePlaceholder}
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { flex: 1, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
          <TextInput
            value={zoneRadius}
            onChangeText={(v) => setZoneRadius(v.replace(/[^0-9]/g, ''))}
            keyboardType="numeric"
            style={[
              styles.input,
              { width: 76, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
          <Pressable
            onPress={handleAddZone}
            style={[styles.zoneAddBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="add" size={20} color={colors.primaryText} />
          </Pressable>
        </View>
        {privateZones.map((z) => (
          <View key={z.id} style={[styles.zoneRow, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="shield-outline" size={15} color={colors.primary} />
            <Text style={{ fontSize: 12, color: colors.text, flex: 1 }}>
              {z.name} ({z.radiusMeters}m)
            </Text>
            <Pressable onPress={() => removePrivateZone(z.id)}>
              <Ionicons name="close-circle-outline" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>

      {/* Track History */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          {t.track.history} ({tracks.length})
        </Text>
        {tracks.length === 0 ? (
          <Text style={{ fontSize: 12, color: colors.textMuted }}>{t.track.noTracks}</Text>
        ) : (
          tracks.map((tr) => (
            <View
              key={tr.id}
              style={[styles.trackItem, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            >
              <View style={styles.trackHead}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                    {t.track.types[tr.activityType]} · {(tr.distanceMeters / 1000).toFixed(2)} {t.common.km}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {formatDateTime(tr.startedAt)} · {formatDurationCompact(tr.durationSec)} · {tr.steps}{' '}
                    {t.common.steps}
                  </Text>
                </View>
                <Pressable onPress={() => deleteTrackRecord(tr.id)}>
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                </Pressable>
              </View>
              <RouteSvgPreview points={tr.trimmedPoints} height={96} />
              <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                {t.track.pointsTrimmed}: {tr.rawPointsCount} → {tr.trimmedPointsCount} pts
                {tr.strideMeters ? ` · Stride ${tr.strideMeters}m` : ''}
                {tr.lockBonusAppliedMinutes ? ` · Lock -${tr.lockBonusAppliedMinutes}m` : ''}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 110, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  screenSub: { fontSize: 12, lineHeight: 18 },
  bonusBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 12, borderWidth: 1 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  smallLabel: { fontSize: 12, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricBox: { width: '48.5%', borderRadius: 12, padding: 12 },
  metricVal: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricLbl: { fontSize: 11, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 10 },
  halfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 13 },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  zoneInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 9, fontSize: 13 },
  zoneAddBtn: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, borderRadius: 10 },
  trackItem: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  trackHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
