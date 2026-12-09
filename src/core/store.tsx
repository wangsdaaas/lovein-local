import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import {
  AppSettings,
  BleCommandLog,
  BleDeviceState,
  BleScannedDevice,
  DailyWellnessLog,
  DesireLevel,
  JournalEntry,
  Language,
  LockCheckIn,
  LockExtensions,
  LockGachaTask,
  LockLogEntry,
  LockMode,
  LockSession,
  PersistedAppData,
  PrivateZone,
  SealedBox,
  TrackRecord,
} from './types';
import { DARK_THEME, LIGHT_THEME, ThemeColors } from './theme';
import { STRINGS, TranslationDict } from './i18n';
import { LocalAppLock } from '../native/localAppLock';
import { LocalClock } from '../native/localClock';
import { LocalLive } from '../native/localLive';
import { LocalSealed } from '../native/localSealed';
import { LocalStorage } from '../native/localStorage';
import {
  checkBleDeviceLiveConnection,
  connectScannedBleDevice,
  createKunshouSimulatedLockBox,
  createSimulatedLockBox,
  disconnectWebBluetoothDevice,
  pollWindowsBleNotifications,
  readBleCharacteristic,
  reconnectPairedBleDevice,
  scanRealBluetoothDevice,
  sendBleLockCommand,
  sendRawHexToBleDevice,
  setBleNotifyListener,
} from '../native/bleLockBox';

const STORAGE_KEY = 'lovein.local.appstate.v1';

function detectDefaultLanguage(): Language {
  try {
    const locales = Localization.getLocales();
    const code = locales[0]?.languageCode?.toLowerCase() ?? 'zh';
    return code.startsWith('zh') ? 'zh-Hans' : 'en';
  } catch {
    return 'zh-Hans';
  }
}

function todayDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: detectDefaultLanguage(),
  themeMode: 'light',
  nickname: '朋友',
  imageCacheLimitMB: 128,
  trackTrimRadiusMeters: 200,
  liveActivityEnabled: true,
  weeklyGoalHours: 0,
  dailyWaterGoalMl: 2000,
  appLock: {
    enabled: false,
    biometricEnabled: false,
    autoLockTimeoutSec: 0,
    privacyBlurEnabled: true,
    preventScreenCapture: false,
    failedAttempts: 0,
  },
};

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const LOCAL_GACHA_POOL_ZH: Array<{ title: string; reward: number; penalty: number; limitMin: number }> = [
  { title: '出门散步或慢跑 1.5 公里（在轨迹页记录）', reward: 25, penalty: 20, limitMin: 90 },
  { title: '喝一杯 500ml 温水并拍照打卡', reward: 10, penalty: 15, limitMin: 30 },
  { title: '放下手机静心冥想 10 分钟', reward: 15, penalty: 15, limitMin: 45 },
  { title: '在私密日记写下此刻状态（至少 20 字或语音）', reward: 15, penalty: 15, limitMin: 60 },
  { title: '完成 30 个深蹲或 90 秒平板支撑', reward: 20, penalty: 20, limitMin: 45 },
  { title: '整理桌面并拍摄一张锁盒状态打卡照', reward: 15, penalty: 20, limitMin: 60 },
];

const LOCAL_GACHA_POOL_EN: Array<{ title: string; reward: number; penalty: number; limitMin: number }> = [
  { title: 'Walk or run 1.5 km (record in Track tab)', reward: 25, penalty: 20, limitMin: 90 },
  { title: 'Drink 500 ml of water & take a check-in photo', reward: 10, penalty: 15, limitMin: 30 },
  { title: '10-minute screen-free mindful breathing', reward: 15, penalty: 15, limitMin: 45 },
  { title: 'Write a private journal note or voice memo', reward: 15, penalty: 15, limitMin: 60 },
  { title: 'Complete 30 squats or a 90-second plank', reward: 20, penalty: 20, limitMin: 45 },
  { title: 'Tidy your desk & snap a lockbox check-in photo', reward: 15, penalty: 20, limitMin: 60 },
];

export interface CreateLockInput {
  title: string;
  mode: LockMode;
  durationMinutes: number;
  minMinutes?: number;
  maxMinutes?: number;
  hideRemainingTime: boolean;
  disallowSubTime: boolean;
  allowEmergencyUnlock: boolean;
  emergencyDelaySec?: number;
  extensions?: {
    dailyWheel?: boolean;
    timedInspection?: boolean;
    inspectionIntervalHours?: number;
    hygieneOpening?: boolean;
    hygieneAllowanceMinutes?: number;
    taskGacha?: boolean;
  };
  sealedContent?: {
    kind: SealedBox['kind'];
    label: string;
    value: string;
  };
  boundBleDeviceId?: string;
}

export interface WeeklyLockStats {
  /** Mon (0) .. Sun (6) locked minutes */
  dayMinutes: number[];
  todayIdx: number;
  totalMinutes: number;
  totalHours: number;
  goalHours: number;
}

interface AppContextValue {
  ready: boolean;
  settings: AppSettings;
  colors: ThemeColors;
  isDark: boolean;
  t: TranslationDict;
  activeLock: LockSession | null;
  lockHistory: LockSession[];
  bleDevices: BleDeviceState[];
  bleLogs: BleCommandLog[];
  journal: JournalEntry[];
  tracks: TrackRecord[];
  privateZones: PrivateZone[];
  isAppLocked: boolean;
  isPrivacyCurtainVisible: boolean;
  hasPinSet: boolean;
  nowMs: number;
  weeklyStats: WeeklyLockStats;
  /** Anti-tamper protected remaining ms for active lock */
  activeProtectedRemainingMs: number;
  /** Local Home dashboard metrics (water, desire, reputation score, streak) */
  todayWellness: DailyWellnessLog;
  last7DaysWellness: Array<{ dateKey: string; weekdayZh: string; weekdayEn: string; waterMl: number; desireLevel: DesireLevel }>;
  reputationScore: number;
  streakDays: number;
  logWaterMl: (deltaMl: number) => void;
  setTodayDesireLevel: (level: DesireLevel) => void;
  /** App lock actions */
  unlockAppWithPin: (pin: string) => Promise<boolean>;
  unlockAppWithBiometric: () => Promise<{ success: boolean; error?: string }>;
  lockAppNow: () => void;
  dismissPrivacyCurtain: () => void;
  setupAppPin: (pin: string) => Promise<void>;
  disableAndClearPin: () => Promise<void>;
  /** Settings actions */
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateAppLockSettings: (patch: Partial<AppSettings['appLock']>) => void;
  /** Lock session actions */
  startLockSession: (input: CreateLockInput) => Promise<LockSession>;
  adjustLockMinutes: (deltaMinutes: number, reason?: string, logType?: LockLogEntry['type']) => void;
  toggleFreezeLock: () => void;
  runLockRoulette: () => { ok: boolean; label: string; deltaMinutes: number };
  addLockCheckIn: (note: string, photoUri?: string, isInspection?: boolean) => void;
  startHygieneOpening: () => Promise<{ ok: boolean; message: string }>;
  finishHygieneOpening: () => { ok: boolean; latePenaltyMinutes: number };
  drawLocalGachaTask: () => LockGachaTask | null;
  completeGachaTask: () => void;
  abandonGachaTask: () => void;
  simulateClockTamperCheck: () => { ok: boolean; message: string };
  completeAndUnsealLock: (options?: { skipAutoBleUnlock?: boolean }) => Promise<string | null>;
  emergencyBreakLock: (options?: { skipAutoBleUnlock?: boolean }) => Promise<string | null>;
  verifyActiveSeal: () => Promise<boolean>;
  deleteLockHistoryItem: (id: string) => void;
  /** BLE actions */
  addVirtualBleDevice: () => void;
  addKunshouVirtualDevice: () => void;
  scanWebBleDevice: (extraServiceUuids?: string[]) => Promise<BleDeviceState>;
  connectBridgeBleDevice: (scanned: BleScannedDevice) => Promise<BleDeviceState>;
  verifyBleConnection: (id: string) => Promise<boolean>;
  reconnectBleDevice: (id: string) => Promise<{ ok: boolean; device?: BleDeviceState; error?: string }>;
  refreshBleDeviceStatus: (id: string) => Promise<{ ok: boolean; valueHex?: string; error?: string }>;
  toggleBleConnection: (id: string) => void;
  commandBleDevice: (id: string, action: 'LOCK' | 'UNLOCK') => Promise<{ ok: boolean; blocked?: boolean; error?: string }>;
  sendCustomBleHex: (id: string, hexStr: string, label?: string) => Promise<{ ok: boolean; error?: string }>;
  updateBleDeviceProtocol: (id: string, protocol: NonNullable<BleDeviceState['protocol']>) => void;
  removeBleDevice: (id: string) => void;
  /** Journal actions */
  addJournalEntry: (input: {
    title: string;
    body: string;
    mood: JournalEntry['mood'];
    tags: string[];
    photoUri?: string;
    audioUri?: string;
    audioDurationSec?: number;
    sealBody: boolean;
  }) => Promise<void>;
  unsealJournalEntry: (entry: JournalEntry) => Promise<string>;
  deleteJournalEntry: (id: string) => void;
  /** Track actions */
  addTrackRecord: (record: TrackRecord) => void;
  deleteTrackRecord: (id: string) => void;
  addPrivateZone: (zone: Omit<PrivateZone, 'id'>) => void;
  removePrivateZone: (id: string) => void;
  /** Backup & reset */
  exportBackupJson: () => string;
  importBackupJson: (jsonStr: string) => Promise<boolean>;
  wipeAllLocalData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [activeLock, setActiveLock] = useState<LockSession | null>(null);
  const [lockHistory, setLockHistory] = useState<LockSession[]>([]);
  const [bleDevices, setBleDevices] = useState<BleDeviceState[]>([]);
  const [bleLogs, setBleLogs] = useState<BleCommandLog[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [privateZones, setPrivateZones] = useState<PrivateZone[]>([]);
  const [dailyWellness, setDailyWellness] = useState<Record<string, DailyWellnessLog>>({});
  const [hasPinSet, setHasPinSet] = useState(false);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [isPrivacyCurtainVisible, setIsPrivacyCurtainVisible] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const backgroundedAtRef = useRef<number | null>(null);

  // Hydrate persisted local state
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const pinExists = await LocalAppLock.hasPin();
        if (!mounted) return;
        setHasPinSet(pinExists);

        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedAppData>;
          const mergedSettings: AppSettings = {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings ?? {}),
            // Migrate v1/v2 users cleanly to the new blue-white Liquid Glass default theme once
            themeMode: (parsed.version ?? 1) < 3 ? 'light' : parsed.settings?.themeMode ?? 'light',
            appLock: {
              ...DEFAULT_SETTINGS.appLock,
              ...(parsed.settings?.appLock ?? {}),
            },
          };
          setSettings(mergedSettings);
          setDailyWellness(parsed.dailyWellness ?? {});
          if (parsed.activeLock) {
            const hydrated = parsed.activeLock;
            const targetDurationMs =
              typeof hydrated.targetDurationMs === 'number'
                ? hydrated.targetDurationMs
                : Math.max(60_000, hydrated.endsAt - hydrated.startedAt - (hydrated.totalFrozenMs ?? 0));
            setActiveLock({
              ...hydrated,
              targetDurationMs,
              clockGuard: hydrated.clockGuard ?? LocalClock.createClockGuard(),
            });
          } else {
            setActiveLock(null);
          }
          setLockHistory(parsed.lockHistory ?? []);
          setBleDevices(
            (parsed.bleDevices ?? []).map((d) => {
              if (d.name.toLowerCase().includes('ks-cb-trapped')) {
                const proto = d.protocol;
                const needsMigration =
                  !proto ||
                  proto.unlockHex === 'A5 01 02 A6' ||
                  proto.lockHex === 'A5 01 01 A5' ||
                  proto.lockHex === '01 06' ||
                  !proto.autoRelockOnly;
                if (needsMigration) {
                  return {
                    ...d,
                    locked: true,
                    protocol: {
                      profileId: 'kunshou_cb_trapped',
                      profileName: '困兽科技锁盒 (KS-CB-Trapped · 自动回锁)',
                      serviceUuid: '0000ffe0-0000-1000-8000-00805f9b34fb',
                      readCharUuid: '0000ffe2-0000-1000-8000-00805f9b34fb',
                      writeCharUuid: '0000ffe3-0000-1000-8000-00805f9b34fb',
                      notifyCharUuid: '0000ffe4-0000-1000-8000-00805f9b34fb',
                      lockHex: '',
                      unlockHex: '01 06',
                      writeWithoutResponse: true,
                      autoRelockOnly: true,
                      autoRelockSec: 6,
                    },
                  };
                }
              }
              return d;
            })
          );
          setBleLogs(parsed.bleLogs ?? []);
          setJournal(parsed.journal ?? []);
          setTracks(parsed.tracks ?? []);
          setPrivateZones(parsed.privateZones ?? []);
          if (mergedSettings.appLock.enabled && pinExists) {
            setIsAppLocked(true);
          }
          LocalAppLock.setPrivacyShieldEnabled(mergedSettings.appLock.privacyBlurEnabled);
          void LocalAppLock.setScreenCaptureProtection(mergedSettings.appLock.preventScreenCapture);
        }
      } catch {
        // Start clean
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist state
  useEffect(() => {
    if (!ready) return;
    const payload: PersistedAppData = {
      version: 3,
      settings,
      activeLock,
      lockHistory,
      bleDevices,
      bleLogs,
      journal,
      tracks,
      privateZones,
      dailyWellness,
    };
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [ready, settings, activeLock, lockHistory, bleDevices, bleLogs, journal, tracks, privateZones, dailyWellness]);

  // Listen for incoming BLE Notify frames (RX)
  useEffect(() => {
    setBleNotifyListener((deviceId, deviceName, charUuid, hex) => {
      const shortChar = charUuid.length >= 8 ? charUuid.slice(4, 8).toUpperCase() : charUuid;
      setBleLogs((prev) => [
        {
          id: uid('blelog'),
          deviceId,
          deviceName,
          direction: 'RX',
          command: `NOTIFY [${shortChar}]`,
          payloadHex: hex,
          ok: true,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 79),
      ]);
    });
    const pollId = setInterval(() => {
      void pollWindowsBleNotifications();
    }, 1200);
    return () => {
      clearInterval(pollId);
      setBleNotifyListener(null);
    };
  }, []);

  const hasActiveTimer = Boolean(
    activeLock && activeLock.status !== 'unlocked' && activeLock.status !== 'emergency_broken'
  );

  // Adaptive ticker: 1s only when a lock is actively running; 30s when idle so iOS TextInputs
  // (e.g. Custom Duration / Water / Settings) NEVER suffer 1-second re-render interruptions!
  useEffect(() => {
    const intervalMs = hasActiveTimer ? 1000 : 30000;
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (!hasActiveTimer) return;
      setActiveLock((prev) => {
        if (!prev || prev.status === 'unlocked' || prev.status === 'emergency_broken') return prev;
        const isFrozen = prev.status === 'frozen';
        const baseGuard = prev.clockGuard ?? LocalClock.createClockGuard();
        const { next: nextGuard, newlyTampered, driftSec } = LocalClock.tickClockGuard(
          baseGuard,
          isFrozen
        );

        let nextEndsAt = prev.endsAt;
        let nextTargetDurationMs = prev.targetDurationMs;
        let nextLogs = prev.logs;
        let nextExt = prev.extensions;

        if (newlyTampered) {
          const driftMin = Math.round(driftSec / 60);
          nextLogs = [
            {
              id: uid('log'),
              timestamp: now,
              type: 'clock_tamper',
              detail:
                settings.language === 'zh-Hans'
                  ? `单调时钟检测到系统时间跳变 (${driftMin >= 0 ? '+' : ''}${driftMin} 分钟)，已拦截提前解锁`
                  : `Monotonic clock detected system time jump (${driftMin >= 0 ? '+' : ''}${driftMin} min) — early unlock blocked`,
            },
            ...nextLogs,
          ];
        }

        // Check missed timed inspection penalty (定时查岗)
        if (
          !isFrozen &&
          nextExt?.timedInspection.enabled &&
          nextExt.timedInspection.nextDueAt &&
          now > nextExt.timedInspection.nextDueAt
        ) {
          const penMin = nextExt.timedInspection.penaltyMinutes || 30;
          const intervalMs = Math.max(1, nextExt.timedInspection.intervalHours) * 3600 * 1000;
          nextEndsAt += penMin * 60 * 1000;
          nextTargetDurationMs += penMin * 60 * 1000;
          nextExt = {
            ...nextExt,
            timedInspection: {
              ...nextExt.timedInspection,
              missedCount: nextExt.timedInspection.missedCount + 1,
              nextDueAt: now + intervalMs,
            },
          };
          nextLogs = [
            {
              id: uid('log'),
              timestamp: now,
              type: 'inspection_miss',
              deltaMinutes: penMin,
              detail:
                settings.language === 'zh-Hans'
                  ? `错过定时查岗，自动加时 +${penMin} 分钟`
                  : `Missed timed inspection: +${penMin} min penalty`,
            },
            ...nextLogs,
          ];
        }

        // Check expired gacha task
        if (
          !isFrozen &&
          nextExt?.taskGacha.enabled &&
          nextExt.taskGacha.activeTask &&
          now > nextExt.taskGacha.activeTask.dueAt
        ) {
          const penMin = nextExt.taskGacha.activeTask.penaltyMinutes;
          const taskTitle = nextExt.taskGacha.activeTask.title;
          nextEndsAt += penMin * 60 * 1000;
          nextTargetDurationMs += penMin * 60 * 1000;
          nextExt = {
            ...nextExt,
            taskGacha: {
              ...nextExt.taskGacha,
              activeTask: undefined,
              failedCount: nextExt.taskGacha.failedCount + 1,
            },
          };
          nextLogs = [
            {
              id: uid('log'),
              timestamp: now,
              type: 'gacha_fail',
              deltaMinutes: penMin,
              detail:
                settings.language === 'zh-Hans'
                  ? `扭蛋任务超时「${taskTitle}」：+${penMin} 分钟`
                  : `Gacha task expired "${taskTitle}": +${penMin} min`,
            },
            ...nextLogs,
          ];
        }

        const effectiveNow = isFrozen && prev.frozenAt ? prev.frozenAt : now;
        const protectedRem = LocalClock.getProtectedRemainingMs(
          nextTargetDurationMs,
          nextEndsAt,
          nextGuard,
          effectiveNow
        );

        const nextStatus =
          prev.status === 'locked' && protectedRem <= 0 ? 'ready_to_unlock' : prev.status;

        return {
          ...prev,
          status: nextStatus,
          endsAt: nextEndsAt,
          targetDurationMs: nextTargetDurationMs,
          clockGuard: nextGuard,
          extensions: nextExt,
          logs: nextLogs,
        };
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [hasActiveTimer, settings.language]);

  // Sync active lock session with Live Activity / Dynamic Island bridge
  useEffect(() => {
    if (!ready) return;
    if (!settings.liveActivityEnabled) {
      void LocalLive.end();
      return;
    }
    if (activeLock) {
      const isReady = activeLock.status === 'ready_to_unlock';
      const isFrozen = activeLock.status === 'frozen';
      const label = isReady
        ? settings.language === 'zh-Hans'
          ? '可解封'
          : 'READY'
        : isFrozen
          ? settings.language === 'zh-Hans'
            ? '已冻结'
            : 'FROZEN'
          : activeLock.clockGuard?.tampered
            ? settings.language === 'zh-Hans'
              ? '时钟校验拦截'
              : 'CLOCK GUARD'
            : settings.language === 'zh-Hans'
              ? '上锁中'
              : 'LOCKED';
      const detail = activeLock.hideRemainingTime && !isReady
        ? settings.language === 'zh-Hans'
          ? '盲盒模式 · 剩余时间已隐藏'
          : 'Mystery mode · Time hidden'
        : activeLock.boundBleDeviceName
          ? `BLE: ${activeLock.boundBleDeviceName}`
          : activeLock.sealedBox
            ? `AES-GCM · ${activeLock.sealedBox.label}`
            : settings.language === 'zh-Hans'
              ? '单调时钟护航中'
              : 'Monotonic clock protected';

      const protectedEndsAt =
        isFrozen || activeLock.hideRemainingTime
          ? undefined
          : Date.now() +
            LocalClock.getProtectedRemainingMs(
              activeLock.targetDurationMs,
              activeLock.endsAt,
              activeLock.clockGuard,
              Date.now()
            );

      void LocalLive.startOrUpdate({
        sessionId: activeLock.id,
        kind: 'lock',
        title: activeLock.title,
        label,
        detail,
        startedAt: activeLock.startedAt,
        endsAt: protectedEndsAt,
        done: isReady,
      });
    } else {
      void LocalLive.end();
    }
  }, [ready, activeLock, settings.liveActivityEnabled, settings.language]);

  // Background privacy shield & auto-lock
  useEffect(() => {
    const handleLeave = () => {
      backgroundedAtRef.current = Date.now();
      if (settings.appLock.privacyBlurEnabled) {
        setIsPrivacyCurtainVisible(true);
      }
    };
    const handleReturn = () => {
      const bgAt = backgroundedAtRef.current;
      backgroundedAtRef.current = null;
      if (settings.appLock.enabled && hasPinSet && bgAt !== null) {
        const elapsedSec = (Date.now() - bgAt) / 1000;
        if (elapsedSec >= settings.appLock.autoLockTimeoutSec) {
          setIsAppLocked(true);
        }
      }
      if (!settings.appLock.privacyBlurEnabled) {
        setIsPrivacyCurtainVisible(false);
      }
    };

    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        handleLeave();
      } else if (next === 'active') {
        handleReturn();
        setIsPrivacyCurtainVisible(false);
      }
    });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVis = () => {
        if (document.hidden) handleLeave();
        else handleReturn();
      };
      document.addEventListener('visibilitychange', onVis);
      return () => {
        sub.remove();
        document.removeEventListener('visibilitychange', onVis);
      };
    }

    return () => sub.remove();
  }, [settings.appLock, hasPinSet]);

  const isDark =
    settings.themeMode === 'dark' || (settings.themeMode === 'system' && systemScheme === 'dark');
  const colors = isDark ? DARK_THEME : LIGHT_THEME;
  const t = STRINGS[settings.language];

  // Protected remaining ms for active lock
  const activeProtectedRemainingMs = useMemo(() => {
    if (!activeLock) return 0;
    const effectiveNow =
      activeLock.status === 'frozen' && activeLock.frozenAt ? activeLock.frozenAt : nowMs;
    return LocalClock.getProtectedRemainingMs(
      activeLock.targetDurationMs,
      activeLock.endsAt,
      activeLock.clockGuard,
      effectiveNow
    );
  }, [activeLock, nowMs]);

  // Weekly lock statistics (Mon..Sun) matching the screenshot's "本周锁定" card
  const weeklyStats = useMemo<WeeklyLockStats>(() => {
    const now = new Date(nowMs);
    const jsDay = now.getDay(); // 0=Sun..6=Sat
    const todayIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - todayIdx);
    const weekStartMs = monday.getTime();
    const dayMs = 24 * 3600 * 1000;
    const dayMinutes = [0, 0, 0, 0, 0, 0, 0];

    const allSessions: Array<{ start: number; end: number }> = lockHistory.map((h) => ({
      start: h.startedAt,
      end: h.completedAt ?? h.endsAt,
    }));
    if (activeLock) {
      allSessions.push({ start: activeLock.startedAt, end: nowMs });
    }

    for (const s of allSessions) {
      for (let d = 0; d < 7; d++) {
        const dStart = weekStartMs + d * dayMs;
        const dEnd = dStart + dayMs;
        const ovStart = Math.max(s.start, dStart);
        const ovEnd = Math.min(s.end, dEnd);
        if (ovEnd > ovStart) {
          dayMinutes[d] += Math.round((ovEnd - ovStart) / 60000);
        }
      }
    }

    const totalMinutes = dayMinutes.reduce((a, b) => a + b, 0);
    return {
      dayMinutes,
      todayIdx,
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      goalHours: settings.weeklyGoalHours,
    };
  }, [lockHistory, activeLock, nowMs, settings.weeklyGoalHours]);

  const todayKey = todayDateKey(nowMs);
  const todayWellness = useMemo<DailyWellnessLog>(() => {
    return (
      dailyWellness[todayKey] ?? {
        dateKey: todayKey,
        waterMl: 0,
        desireLevel: 3,
      }
    );
  }, [dailyWellness, todayKey]);

  const last7DaysWellness = useMemo(() => {
    const zhDays = ['日', '一', '二', '三', '四', '五', '六'];
    const enDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const arr: Array<{ dateKey: string; weekdayZh: string; weekdayEn: string; waterMl: number; desireLevel: DesireLevel }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(nowMs - i * 86400_000);
      const key = todayDateKey(d.getTime());
      const entry = dailyWellness[key];
      arr.push({
        dateKey: key,
        weekdayZh: zhDays[d.getDay()],
        weekdayEn: enDays[d.getDay()],
        waterMl: entry?.waterMl ?? 0,
        desireLevel: entry?.desireLevel ?? (i === 0 ? 3 : 2),
      });
    }
    return arr;
  }, [dailyWellness, nowMs]);

  const reputationScore = useMemo(() => {
    const completed = lockHistory.filter((h) => h.status === 'unlocked').length;
    const broken = lockHistory.filter((h) => h.status === 'emergency_broken').length;
    const checkIns = lockHistory.reduce((acc, h) => acc + h.checkIns.length, 0) + (activeLock?.checkIns.length ?? 0);
    const waterBonus = todayWellness.waterMl >= 350 ? 2 : 0;
    const raw = 18 + completed * 6 + checkIns * 2 + journal.length * 2 + tracks.length * 2 + waterBonus - broken * 6;
    return Math.max(0, Math.min(100, raw));
  }, [lockHistory, activeLock, journal.length, tracks.length, todayWellness.waterMl]);

  const streakDays = useMemo(() => {
    const activeDays = new Set<string>([todayKey]);
    for (const k of Object.keys(dailyWellness)) activeDays.add(k);
    for (const h of lockHistory) activeDays.add(todayDateKey(h.startedAt));
    for (const j of journal) activeDays.add(todayDateKey(j.createdAt));
    let count = 0;
    for (let i = 0; i < 365; i++) {
      const key = todayDateKey(nowMs - i * 86400_000);
      if (activeDays.has(key)) count++;
      else break;
    }
    return Math.max(1, count);
  }, [dailyWellness, lockHistory, journal, nowMs, todayKey]);

  const logWaterMl = useCallback((deltaMl: number) => {
    const key = todayDateKey();
    setDailyWellness((prev) => {
      const cur = prev[key] ?? { dateKey: key, waterMl: 0, desireLevel: 3 as DesireLevel };
      return {
        ...prev,
        [key]: { ...cur, waterMl: Math.max(0, cur.waterMl + deltaMl) },
      };
    });
  }, []);

  const setTodayDesireLevel = useCallback((level: DesireLevel) => {
    const key = todayDateKey();
    setDailyWellness((prev) => {
      const cur = prev[key] ?? { dateKey: key, waterMl: 0, desireLevel: level };
      return {
        ...prev,
        [key]: { ...cur, desireLevel: level },
      };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (typeof patch.imageCacheLimitMB === 'number') {
        void LocalStorage.setImageCacheLimitMB(patch.imageCacheLimitMB);
      }
      return next;
    });
  }, []);

  const updateAppLockSettings = useCallback((patch: Partial<AppSettings['appLock']>) => {
    setSettings((prev) => {
      const nextAppLock = { ...prev.appLock, ...patch };
      LocalAppLock.setPrivacyShieldEnabled(nextAppLock.privacyBlurEnabled);
      void LocalAppLock.setScreenCaptureProtection(nextAppLock.preventScreenCapture);
      return { ...prev, appLock: nextAppLock };
    });
  }, []);

  const setupAppPin = useCallback(async (pin: string) => {
    await LocalAppLock.setPin(pin);
    setHasPinSet(true);
    setSettings((prev) => ({
      ...prev,
      appLock: { ...prev.appLock, enabled: true, failedAttempts: 0 },
    }));
  }, []);

  const disableAndClearPin = useCallback(async () => {
    await LocalAppLock.clearPin();
    setHasPinSet(false);
    setIsAppLocked(false);
    setSettings((prev) => ({
      ...prev,
      appLock: { ...prev.appLock, enabled: false, failedAttempts: 0 },
    }));
  }, []);

  const unlockAppWithPin = useCallback(async (pin: string): Promise<boolean> => {
    const ok = await LocalAppLock.verifyPin(pin);
    if (ok) {
      setIsAppLocked(false);
      setIsPrivacyCurtainVisible(false);
      setSettings((prev) => ({
        ...prev,
        appLock: { ...prev.appLock, failedAttempts: 0 },
      }));
      return true;
    }
    setSettings((prev) => ({
      ...prev,
      appLock: { ...prev.appLock, failedAttempts: prev.appLock.failedAttempts + 1 },
    }));
    return false;
  }, []);

  const unlockAppWithBiometric = useCallback(async () => {
    const res = await LocalAppLock.authenticateBiometric(
      settings.language === 'zh-Hans'
        ? '使用面容 ID 解锁 LoveIn Local'
        : 'Unlock LoveIn Local with Face ID'
    );
    if (res.success) {
      setIsAppLocked(false);
      setIsPrivacyCurtainVisible(false);
    }
    return res;
  }, [settings.language]);

  const lockAppNow = useCallback(() => {
    if (hasPinSet) setIsAppLocked(true);
  }, [hasPinSet]);

  const dismissPrivacyCurtain = useCallback(() => {
    setIsPrivacyCurtainVisible(false);
  }, []);

  // --- Timed Lock & Offline Extensions Actions ---
  const startLockSession = useCallback(
    async (input: CreateLockInput): Promise<LockSession> => {
      const now = Date.now();
      let durationMin = Math.max(1, Math.round(input.durationMinutes));
      if (input.mode === 'random_hidden' && input.minMinutes && input.maxMinutes) {
        const lo = Math.max(1, Math.min(input.minMinutes, input.maxMinutes));
        const hi = Math.max(lo, input.maxMinutes);
        durationMin = Math.floor(lo + Math.random() * (hi - lo + 1));
      }

      const id = uid('lock');
      let sealedBox: SealedBox | undefined;
      if (input.sealedContent && input.sealedContent.value.trim().length > 0) {
        sealedBox = await LocalSealed.seal(input.sealedContent.value.trim(), {
          kind: input.sealedContent.kind,
          label: input.sealedContent.label,
          aad: id,
        });
      }

      let boundDevice: BleDeviceState | undefined;
      if (input.boundBleDeviceId) {
        boundDevice = bleDevices.find((d) => d.id === input.boundBleDeviceId && d.connected);
        if (boundDevice) {
          const cmdRes = await sendBleLockCommand(boundDevice, 'LOCK');
          setBleDevices((prev) =>
            prev.map((d) =>
              d.id === boundDevice!.id
                ? { ...d, locked: true, lastCommand: 'LOCK (Session)', lastUpdatedAt: Date.now() }
                : d
            )
          );
          setBleLogs((prev) => [
            {
              id: uid('blelog'),
              deviceId: boundDevice!.id,
              deviceName: boundDevice!.name,
              direction: 'TX',
              command: cmdRes.autoRelockSkipped ? 'AUTO-RELOCK (Bound)' : 'LOCK (Bound Session)',
              payloadHex: cmdRes.payloadHex,
              ok: cmdRes.ok,
              timestamp: Date.now(),
            },
            ...prev.slice(0, 79),
          ]);
        }
      }

      const extInput = input.extensions ?? {};
      const inspHours = Math.max(1, extInput.inspectionIntervalHours ?? 4);
      const extensions: LockExtensions = {
        dailyWheel: {
          enabled: Boolean(extInput.dailyWheel),
          spinCount: 0,
        },
        timedInspection: {
          enabled: Boolean(extInput.timedInspection),
          intervalHours: inspHours,
          penaltyMinutes: 30,
          nextDueAt: extInput.timedInspection ? now + inspHours * 3600 * 1000 : undefined,
          passedCount: 0,
          missedCount: 0,
        },
        hygieneOpening: {
          enabled: Boolean(extInput.hygieneOpening),
          allowanceMinutes: extInput.hygieneAllowanceMinutes ?? 15,
          penaltyMinutes: 30,
          usedCount: 0,
        },
        taskGacha: {
          enabled: Boolean(extInput.taskGacha),
          completedCount: 0,
          failedCount: 0,
        },
      };

      const durationMs = durationMin * 60 * 1000;
      const enabledExtTags: string[] = [];
      if (extensions.dailyWheel.enabled) enabledExtTags.push('每日轮盘');
      if (extensions.timedInspection.enabled) enabledExtTags.push('定时查岗');
      if (extensions.hygieneOpening.enabled) enabledExtTags.push('清洁开锁');
      if (input.hideRemainingTime) enabledExtTags.push('隐藏时间');
      if (extensions.taskGacha.enabled) enabledExtTags.push('任务扭蛋');

      const session: LockSession = {
        id,
        title:
          input.title.trim() ||
          (settings.language === 'zh-Hans' ? '本地定时上锁' : 'Local Timed Lock'),
        mode: input.mode,
        status: 'locked',
        createdAt: now,
        startedAt: now,
        endsAt: now + durationMs,
        initialDurationMs: durationMs,
        targetDurationMs: durationMs,
        totalFrozenMs: 0,
        hideRemainingTime: input.hideRemainingTime,
        disallowSubTime: input.mode === 'strict_sealed' ? true : input.disallowSubTime,
        allowEmergencyUnlock: input.allowEmergencyUnlock,
        emergencyDelaySec: input.emergencyDelaySec ?? 10,
        clockGuard: LocalClock.createClockGuard(),
        extensions,
        sealedBox,
        boundBleDeviceId: boundDevice?.id,
        boundBleDeviceName: boundDevice?.name,
        checkIns: [],
        logs: [
          {
            id: uid('log'),
            timestamp: now,
            type: 'created',
            detail:
              settings.language === 'zh-Hans'
                ? `开始锁定 · 单调时钟防篡改已开启${enabledExtTags.length ? `（${enabledExtTags.join(' / ')}）` : ''}`
                : `Lock started · Monotonic clock guard active`,
          },
        ],
      };

      setActiveLock(session);
      return session;
    },
    [bleDevices, settings.language]
  );

  const adjustLockMinutes = useCallback(
    (deltaMinutes: number, reason?: string, logType?: LockLogEntry['type']) => {
      setActiveLock((prev) => {
        if (!prev || prev.status === 'unlocked' || prev.status === 'emergency_broken') return prev;
        const allowedBypass =
          logType === 'track_bonus' ||
          logType === 'roulette' ||
          logType === 'gacha_done' ||
          logType === 'gacha_fail' ||
          logType === 'inspection_miss' ||
          logType === 'hygiene_late';
        if (deltaMinutes < 0 && prev.disallowSubTime && !allowedBypass) {
          return prev;
        }
        const now = Date.now();
        const deltaMs = deltaMinutes * 60 * 1000;
        const nextEndsAt = Math.max(now, prev.endsAt + deltaMs);
        const nextTargetDurationMs = Math.max(
          prev.clockGuard?.verifiedElapsedMs ?? 0,
          prev.targetDurationMs + deltaMs
        );
        const protectedRem = LocalClock.getProtectedRemainingMs(
          nextTargetDurationMs,
          nextEndsAt,
          prev.clockGuard,
          now
        );
        const nextStatus =
          prev.status === 'frozen'
            ? 'frozen'
            : protectedRem <= 0
              ? 'ready_to_unlock'
              : 'locked';
        const entry: LockLogEntry = {
          id: uid('log'),
          timestamp: now,
          type: logType ?? (deltaMinutes >= 0 ? 'add_time' : 'sub_time'),
          deltaMinutes,
          detail:
            reason ??
            `${deltaMinutes >= 0 ? '+' : ''}${deltaMinutes} ${settings.language === 'zh-Hans' ? '分钟' : 'min'}`,
        };
        return {
          ...prev,
          endsAt: nextEndsAt,
          targetDurationMs: nextTargetDurationMs,
          status: nextStatus,
          logs: [entry, ...prev.logs],
        };
      });
    },
    [settings.language]
  );

  const toggleFreezeLock = useCallback(() => {
    setActiveLock((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      if (prev.status === 'locked') {
        return {
          ...prev,
          status: 'frozen',
          frozenAt: now,
          logs: [
            {
              id: uid('log'),
              timestamp: now,
              type: 'freeze',
              detail: settings.language === 'zh-Hans' ? '计时器已冻结' : 'Timer frozen',
            },
            ...prev.logs,
          ],
        };
      }
      if (prev.status === 'frozen' && prev.frozenAt) {
        const pausedMs = now - prev.frozenAt;
        return {
          ...prev,
          status: 'locked',
          frozenAt: undefined,
          endsAt: prev.endsAt + pausedMs,
          totalFrozenMs: prev.totalFrozenMs + pausedMs,
          logs: [
            {
              id: uid('log'),
              timestamp: now,
              type: 'unfreeze',
              detail: settings.language === 'zh-Hans' ? '已恢复计时' : 'Timer resumed',
            },
            ...prev.logs,
          ],
        };
      }
      return prev;
    });
  }, [settings.language]);

  const runLockRoulette = useCallback(() => {
    const today = todayDateKey();
    if (
      activeLock?.extensions?.dailyWheel.enabled &&
      activeLock.extensions.dailyWheel.lastSpinDate === today
    ) {
      return {
        ok: false,
        label:
          settings.language === 'zh-Hans'
            ? '今天的每日轮盘已经转过了，明天再来！'
            : 'Daily wheel already spun today — come back tomorrow!',
        deltaMinutes: 0,
      };
    }

    const outcomes = [
      { idx: 0, delta: -15 },
      { idx: 1, delta: 20 },
      { idx: 2, delta: 0 },
      { idx: 3, delta: 45 },
      { idx: 4, delta: -30 },
    ];
    const pool = activeLock?.disallowSubTime && !activeLock.extensions?.dailyWheel.enabled
      ? outcomes.filter((o) => o.delta >= 0)
      : outcomes;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const label = t.lock.rouletteResults[pick.idx];

    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      return {
        ...prev,
        extensions: {
          ...prev.extensions,
          dailyWheel: {
            ...prev.extensions.dailyWheel,
            lastSpinDate: today,
            spinCount: prev.extensions.dailyWheel.spinCount + 1,
          },
        },
      };
    });
    adjustLockMinutes(pick.delta, label, 'roulette');
    return { ok: true, label, deltaMinutes: pick.delta };
  }, [activeLock, adjustLockMinutes, settings.language, t.lock.rouletteResults]);

  const addLockCheckIn = useCallback(
    (note: string, photoUri?: string, isInspection = false) => {
      setActiveLock((prev) => {
        if (!prev) return prev;
        const now = Date.now();
        const checkIn: LockCheckIn = {
          id: uid('chk'),
          timestamp: now,
          note:
            note.trim() ||
            (isInspection
              ? settings.language === 'zh-Hans'
                ? '完成定时查岗拍照确认'
                : 'Timed inspection photo passed'
              : settings.language === 'zh-Hans'
                ? '例行锁盒打卡'
                : 'Routine lock check-in'),
          photoUri,
          isInspection,
        };
        let nextExt = prev.extensions;
        if (isInspection && nextExt?.timedInspection.enabled) {
          const intervalMs = Math.max(1, nextExt.timedInspection.intervalHours) * 3600 * 1000;
          nextExt = {
            ...nextExt,
            timedInspection: {
              ...nextExt.timedInspection,
              passedCount: nextExt.timedInspection.passedCount + 1,
              nextDueAt: now + intervalMs,
            },
          };
        }
        return {
          ...prev,
          extensions: nextExt,
          checkIns: [checkIn, ...prev.checkIns],
          logs: [
            {
              id: uid('log'),
              timestamp: now,
              type: isInspection ? 'inspection_pass' : 'checkin',
              detail: `${checkIn.note}${photoUri ? (settings.language === 'zh-Hans' ? '（含照片存证）' : ' (with photo)') : ''}`,
            },
            ...prev.logs,
          ],
        };
      });
    },
    [settings.language]
  );

  const startHygieneOpening = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!activeLock?.extensions?.hygieneOpening.enabled) {
      return { ok: false, message: 'Hygiene opening not enabled' };
    }
    const today = todayDateKey();
    const hyg = activeLock.extensions.hygieneOpening;
    if (hyg.activeUntil) {
      return {
        ok: false,
        message: settings.language === 'zh-Hans' ? '当前正处于清洁开锁期间' : 'Hygiene opening already active',
      };
    }
    if (hyg.lastUsedDate === today) {
      return {
        ok: false,
        message:
          settings.language === 'zh-Hans'
            ? '今天的清洁开锁次数已用完，明天可再次使用'
            : 'Daily hygiene opening already used today',
      };
    }

    const now = Date.now();
    const allowanceMs = (hyg.allowanceMinutes || 15) * 60 * 1000;

    // During hygiene opening with a bound BLE lockbox, user controls unlock manually inside the BLE Unlock Console
    let bleNote = '';
    if (activeLock.boundBleDeviceId) {
      const dev = bleDevices.find((d) => d.id === activeLock.boundBleDeviceId);
      if (dev) {
        bleNote =
          settings.language === 'zh-Hans'
            ? ` · 请在蓝牙控制台连接「${dev.name}」并手动开锁`
            : ` · Connect ${dev.name} in BLE console to unlock manually`;
      }
    }

    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      return {
        ...prev,
        extensions: {
          ...prev.extensions,
          hygieneOpening: {
            ...prev.extensions.hygieneOpening,
            lastUsedDate: today,
            activeStartedAt: now,
            activeUntil: now + allowanceMs,
            usedCount: prev.extensions.hygieneOpening.usedCount + 1,
          },
        },
        logs: [
          {
            id: uid('log'),
            timestamp: now,
            type: 'hygiene_start',
            detail:
              settings.language === 'zh-Hans'
                ? `开始短暂清洁开锁（限时 ${hyg.allowanceMinutes} 分钟）${bleNote}`
                : `Started ${hyg.allowanceMinutes}m hygiene opening${bleNote}`,
          },
          ...prev.logs,
        ],
      };
    });

    return {
      ok: true,
      message:
        settings.language === 'zh-Hans'
          ? `清洁开锁已开启（限时 ${hyg.allowanceMinutes} 分钟）${bleNote}`
          : `Hygiene opening started (${hyg.allowanceMinutes} min)${bleNote}`,
    };
  }, [activeLock, bleDevices, settings.language]);

  const finishHygieneOpening = useCallback((): { ok: boolean; latePenaltyMinutes: number } => {
    if (!activeLock?.extensions?.hygieneOpening.activeUntil) {
      return { ok: false, latePenaltyMinutes: 0 };
    }
    const now = Date.now();
    const hyg = activeLock.extensions.hygieneOpening;
    const isLate = now > (hyg.activeUntil ?? now);
    const penalty = isLate ? hyg.penaltyMinutes || 30 : 0;

    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      const addMs = penalty * 60 * 1000;
      return {
        ...prev,
        endsAt: prev.endsAt + addMs,
        targetDurationMs: prev.targetDurationMs + addMs,
        extensions: {
          ...prev.extensions,
          hygieneOpening: {
            ...prev.extensions.hygieneOpening,
            activeStartedAt: undefined,
            activeUntil: undefined,
          },
        },
        logs: [
          {
            id: uid('log'),
            timestamp: now,
            type: isLate ? 'hygiene_late' : 'hygiene_end',
            deltaMinutes: penalty || undefined,
            detail: isLate
              ? settings.language === 'zh-Hans'
                ? `清洁超时归位，自动加时 +${penalty} 分钟`
                : `Returned late from hygiene opening: +${penalty} min`
              : settings.language === 'zh-Hans'
                ? '按时完成清洁并重新上锁'
                : 'Returned on time from hygiene opening',
          },
          ...prev.logs,
        ],
      };
    });

    return { ok: true, latePenaltyMinutes: penalty };
  }, [activeLock, settings.language]);

  const drawLocalGachaTask = useCallback((): LockGachaTask | null => {
    if (!activeLock?.extensions?.taskGacha.enabled) return null;
    if (activeLock.extensions.taskGacha.activeTask) return activeLock.extensions.taskGacha.activeTask;
    const pool = settings.language === 'zh-Hans' ? LOCAL_GACHA_POOL_ZH : LOCAL_GACHA_POOL_EN;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const now = Date.now();
    const task: LockGachaTask = {
      id: uid('task'),
      title: pick.title,
      rewardMinutes: pick.reward,
      penaltyMinutes: pick.penalty,
      createdAt: now,
      dueAt: now + pick.limitMin * 60 * 1000,
    };
    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      return {
        ...prev,
        extensions: {
          ...prev.extensions,
          taskGacha: {
            ...prev.extensions.taskGacha,
            activeTask: task,
          },
        },
        logs: [
          {
            id: uid('log'),
            timestamp: now,
            type: 'gacha_draw',
            detail:
              settings.language === 'zh-Hans'
                ? `抽取扭蛋任务「${task.title}」（完成 -${task.rewardMinutes}分 / 失败 +${task.penaltyMinutes}分）`
                : `Drew gacha task "${task.title}" (-${task.rewardMinutes}m / +${task.penaltyMinutes}m)`,
          },
          ...prev.logs,
        ],
      };
    });
    return task;
  }, [activeLock, settings.language]);

  const completeGachaTask = useCallback(() => {
    const task = activeLock?.extensions?.taskGacha.activeTask;
    if (!task) return;
    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      return {
        ...prev,
        extensions: {
          ...prev.extensions,
          taskGacha: {
            ...prev.extensions.taskGacha,
            activeTask: undefined,
            completedCount: prev.extensions.taskGacha.completedCount + 1,
          },
        },
      };
    });
    adjustLockMinutes(
      -task.rewardMinutes,
      settings.language === 'zh-Hans'
        ? `完成扭蛋任务「${task.title}」：奖励 -${task.rewardMinutes} 分钟`
        : `Completed gacha task "${task.title}": -${task.rewardMinutes} min`,
      'gacha_done'
    );
  }, [activeLock, adjustLockMinutes, settings.language]);

  const abandonGachaTask = useCallback(() => {
    const task = activeLock?.extensions?.taskGacha.activeTask;
    if (!task) return;
    setActiveLock((prev) => {
      if (!prev || !prev.extensions) return prev;
      return {
        ...prev,
        extensions: {
          ...prev.extensions,
          taskGacha: {
            ...prev.extensions.taskGacha,
            activeTask: undefined,
            failedCount: prev.extensions.taskGacha.failedCount + 1,
          },
        },
      };
    });
    adjustLockMinutes(
      task.penaltyMinutes,
      settings.language === 'zh-Hans'
        ? `放弃扭蛋任务「${task.title}」：惩罚 +${task.penaltyMinutes} 分钟`
        : `Abandoned gacha task "${task.title}": +${task.penaltyMinutes} min`,
      'gacha_fail'
    );
  }, [activeLock, adjustLockMinutes, settings.language]);

  const simulateClockTamperCheck = useCallback((): { ok: boolean; message: string } => {
    const snap = LocalClock.getClockSnapshot();
    if (activeLock?.clockGuard) {
      const driftSec = Math.round(
        (snap.wallTimeMs - activeLock.clockGuard.anchorWallMs - (snap.monotonicMs - activeLock.clockGuard.anchorMonotonicMs)) /
          1000
      );
      const ok = Math.abs(driftSec) < 60 && !activeLock.clockGuard.tampered;
      return {
        ok,
        message:
          settings.language === 'zh-Hans'
            ? ok
              ? `单调时钟校验正常（源: ${snap.source === 'ios-system-uptime' ? 'iOS SystemUptime' : 'Monotonic Clock'} · 偏差 ${driftSec}s）`
              : `检测到系统时间异常偏差 ${driftSec}s，防改时间保护已锁定提前解锁！`
            : ok
              ? `Monotonic clock healthy (${snap.source}, drift ${driftSec}s)`
              : `Clock drift detected (${driftSec}s) — early unlock blocked!`,
      };
    }
    return {
      ok: true,
      message:
        settings.language === 'zh-Hans'
          ? `本地单调时钟就绪（${snap.source === 'ios-system-uptime' ? 'iOS kern.boottime + systemUptime' : 'Web performance.now() 单调计时'}）`
          : `Monotonic clock ready (${snap.source})`,
    };
  }, [activeLock, settings.language]);

  const finalizeUnlock = useCallback(
    async (isEmergency: boolean, options?: { skipAutoBleUnlock?: boolean }): Promise<string | null> => {
      if (!activeLock) return null;
      // Enforce monotonic clock guard on normal unlock
      if (!isEmergency) {
        const rem = LocalClock.getProtectedRemainingMs(
          activeLock.targetDurationMs,
          activeLock.endsAt,
          activeLock.clockGuard,
          Date.now()
        );
        if (rem > 0) return null;
      }

      let revealed: string | null = null;
      if (activeLock.sealedBox) {
        revealed = await LocalSealed.unseal(activeLock.sealedBox, activeLock.id);
      }

      if (activeLock.boundBleDeviceId && !options?.skipAutoBleUnlock) {
        const dev = bleDevices.find((d) => d.id === activeLock.boundBleDeviceId);
        if (dev && dev.connected) {
          const cmd = await sendBleLockCommand(dev, 'UNLOCK');
          setBleDevices((prev) =>
            prev.map((d) =>
              d.id === dev.id
                ? { ...d, locked: false, lastCommand: 'UNLOCK (Session End)', lastUpdatedAt: Date.now() }
                : d
            )
          );
          if (dev.protocol?.autoRelockOnly) {
            const delayMs = (dev.protocol.autoRelockSec ?? 6) * 1000;
            setTimeout(() => {
              setBleDevices((prev) =>
                prev.map((d) =>
                  d.id === dev.id
                    ? { ...d, locked: true, lastCommand: 'AUTO_RELOCKED', lastUpdatedAt: Date.now() }
                    : d
                )
              );
            }, delayMs);
          }
          setBleLogs((prev) => [
            {
              id: uid('blelog'),
              deviceId: dev.id,
              deviceName: dev.name,
              direction: 'TX',
              command: isEmergency ? 'UNLOCK (Emergency)' : 'UNLOCK (Session Complete)',
              payloadHex: cmd.payloadHex,
              ok: cmd.ok,
              timestamp: Date.now(),
            },
            ...prev.slice(0, 79),
          ]);
        }
      }

      const now = Date.now();
      const finished: LockSession = {
        ...activeLock,
        status: isEmergency ? 'emergency_broken' : 'unlocked',
        completedAt: now,
        unsealedPreview: revealed ?? undefined,
        logs: [
          {
            id: uid('log'),
            timestamp: now,
            type: isEmergency ? 'emergency' : 'unlocked',
            detail: isEmergency
              ? settings.language === 'zh-Hans'
                ? '执行了紧急破封解锁'
                : 'Emergency break-glass unlock performed'
              : settings.language === 'zh-Hans'
                ? '单调时钟校验通过，正常解封完成'
                : 'Monotonic clock verified — unsealed',
          },
          ...activeLock.logs,
        ],
      };

      setLockHistory((prev) => [finished, ...prev]);
      setActiveLock(null);
      return revealed;
    },
    [activeLock, bleDevices, settings.language]
  );

  const completeAndUnsealLock = useCallback(
    (options?: { skipAutoBleUnlock?: boolean }) => finalizeUnlock(false, options),
    [finalizeUnlock]
  );
  const emergencyBreakLock = useCallback(
    (options?: { skipAutoBleUnlock?: boolean }) => finalizeUnlock(true, options),
    [finalizeUnlock]
  );

  const verifyActiveSeal = useCallback(async () => {
    if (!activeLock?.sealedBox) return false;
    return LocalSealed.verifyIntegrity(activeLock.sealedBox);
  }, [activeLock]);

  const deleteLockHistoryItem = useCallback((id: string) => {
    setLockHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // --- BLE Device Actions ---
  const addVirtualBleDevice = useCallback(() => {
    setBleDevices((prev) => [createSimulatedLockBox(prev.length), ...prev]);
  }, []);

  const addKunshouVirtualDevice = useCallback(() => {
    setBleDevices((prev) => [createKunshouSimulatedLockBox(prev.length), ...prev]);
  }, []);

  const scanWebBleDevice = useCallback(async (extraServiceUuids?: string[]) => {
    const dev = await scanRealBluetoothDevice(extraServiceUuids);
    setBleDevices((prev) => [dev, ...prev.filter((d) => d.id !== dev.id)]);
    return dev;
  }, []);

  const connectBridgeBleDevice = useCallback(async (scanned: BleScannedDevice) => {
    const dev = await connectScannedBleDevice(scanned);
    setBleDevices((prev) => [dev, ...prev.filter((d) => d.id !== dev.id)]);
    return dev;
  }, []);

  const verifyBleConnection = useCallback(
    async (id: string): Promise<boolean> => {
      const dev = bleDevices.find((d) => d.id === id);
      if (!dev) return false;
      const alive = await checkBleDeviceLiveConnection(dev);
      setBleDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, connected: alive, lastUpdatedAt: Date.now() } : d))
      );
      return alive;
    },
    [bleDevices]
  );

  const reconnectBleDevice = useCallback(
    async (id: string): Promise<{ ok: boolean; device?: BleDeviceState; error?: string }> => {
      const dev = bleDevices.find((d) => d.id === id);
      if (!dev) return { ok: false, error: '未找到该蓝牙设备，请重新扫描连接' };
      try {
        const updated = await reconnectPairedBleDevice(dev);
        setBleDevices((prev) => [updated, ...prev.filter((d) => d.id !== updated.id)]);
        return { ok: updated.connected, device: updated };
      } catch (e) {
        setBleDevices((prev) =>
          prev.map((d) => (d.id === id ? { ...d, connected: false, lastUpdatedAt: Date.now() } : d))
        );
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    [bleDevices]
  );

  const refreshBleDeviceStatus = useCallback(
    async (id: string): Promise<{ ok: boolean; valueHex?: string; error?: string }> => {
      const dev = bleDevices.find((d) => d.id === id);
      if (!dev) return { ok: false, error: 'Device not found' };
      const readUuid = dev.protocol?.readCharUuid || '0000ffe2-0000-1000-8000-00805f9b34fb';
      if (dev.source === 'simulated') {
        return { ok: true, valueHex: '02 0E 90 00 00 00 00' };
      }
      const res = await readBleCharacteristic(dev, readUuid);
      if (res.ok && res.valueHex) {
        setBleDevices((prev) =>
          prev.map((d) => {
            if (d.id !== id) return d;
            const updatedServices = (d.discoveredServices ?? []).map((s) => ({
              ...s,
              characteristics: s.characteristics.map((c) =>
                c.uuid.toLowerCase().includes('ffe2')
                  ? { ...c, valueHex: res.valueHex, valueText: res.valueText }
                  : c
              ),
            }));
            return { ...d, discoveredServices: updatedServices, lastUpdatedAt: Date.now() };
          })
        );
        setBleLogs((prev) => [
          {
            id: uid('blelog'),
            deviceId: dev.id,
            deviceName: dev.name,
            direction: 'RX',
            command: 'READ [FFE2]',
            payloadHex: res.valueHex!,
            ok: true,
            timestamp: Date.now(),
          },
          ...prev.slice(0, 79),
        ]);
      }
      return res;
    },
    [bleDevices]
  );

  const updateBleDeviceProtocol = useCallback(
    (id: string, protocol: NonNullable<BleDeviceState['protocol']>) => {
      setBleDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, protocol, lastUpdatedAt: Date.now() } : d))
      );
    },
    []
  );

  const sendCustomBleHex = useCallback(
    async (id: string, hexStr: string, label?: string): Promise<{ ok: boolean; error?: string }> => {
      const dev = bleDevices.find((d) => d.id === id);
      if (!dev || !dev.connected) return { ok: false, error: 'Device not connected' };
      const res = await sendRawHexToBleDevice(dev, hexStr);
      setBleLogs((prev) => [
        {
          id: uid('blelog'),
          deviceId: dev.id,
          deviceName: dev.name,
          direction: 'TX',
          command: label || 'RAW_HEX',
          payloadHex: res.payloadHex,
          ok: res.ok,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 79),
      ]);
      return { ok: res.ok, error: res.error };
    },
    [bleDevices]
  );

  const toggleBleConnection = useCallback((id: string) => {
    setBleDevices((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const nextConnected = !d.connected;
        if (!nextConnected) {
          disconnectWebBluetoothDevice(d.id);
        }
        return { ...d, connected: nextConnected, lastUpdatedAt: Date.now() };
      })
    );
  }, []);

  const commandBleDevice = useCallback(
    async (id: string, action: 'LOCK' | 'UNLOCK'): Promise<{ ok: boolean; blocked?: boolean; error?: string }> => {
      const dev = bleDevices.find((d) => d.id === id);
      if (!dev) return { ok: false, error: '未找到蓝牙锁盒，请先扫描并连接' };
      if (!dev.connected) {
        return { ok: false, error: '蓝牙锁盒尚未连接，请先点击「连接锁盒」确认已连接后再手动解锁' };
      }

      const inHygiene = Boolean(activeLock?.extensions?.hygieneOpening.activeUntil);
      if (
        action === 'UNLOCK' &&
        !inHygiene &&
        activeLock &&
        activeLock.boundBleDeviceId === id &&
        (activeLock.status === 'locked' || activeLock.status === 'frozen')
      ) {
        return { ok: false, blocked: true };
      }

      const res = await sendBleLockCommand(dev, action);
      if (res.ok) {
        setBleDevices((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  connected: true,
                  locked: action === 'LOCK',
                  lastCommand: action,
                  battery: Math.max(5, d.battery - (d.source === 'simulated' ? 1 : 0)),
                  lastUpdatedAt: Date.now(),
                }
              : d
          )
        );
        if (action === 'UNLOCK' && dev.protocol?.autoRelockOnly) {
          const delayMs = (dev.protocol.autoRelockSec ?? 6) * 1000;
          setTimeout(() => {
            setBleDevices((prev) =>
              prev.map((d) =>
                d.id === id
                  ? { ...d, locked: true, lastCommand: 'AUTO_RELOCKED', lastUpdatedAt: Date.now() }
                  : d
              )
            );
          }, delayMs);
        }
      } else if (dev.source !== 'simulated') {
        // Real BLE write failed — mark disconnected so user explicitly reconnects before retrying
        setBleDevices((prev) =>
          prev.map((d) => (d.id === id ? { ...d, connected: false, lastUpdatedAt: Date.now() } : d))
        );
      }
      setBleLogs((prev) => [
        {
          id: uid('blelog'),
          deviceId: dev.id,
          deviceName: dev.name,
          direction: 'TX',
          command: action,
          payloadHex: res.payloadHex,
          ok: res.ok,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 79),
      ]);
      return { ok: res.ok, error: res.error };
    },
    [bleDevices, activeLock]
  );

  const removeBleDevice = useCallback((id: string) => {
    disconnectWebBluetoothDevice(id);
    setBleDevices((prev) => prev.filter((d) => d.id !== id));
  }, []);

  // --- Journal Actions ---
  const addJournalEntry = useCallback(
    async (input: {
      title: string;
      body: string;
      mood: JournalEntry['mood'];
      tags: string[];
      photoUri?: string;
      audioUri?: string;
      audioDurationSec?: number;
      sealBody: boolean;
    }) => {
      const id = uid('jrnl');
      let sealedBody: SealedBox | undefined;
      let storedBody = input.body;
      if (input.sealBody && input.body.trim().length > 0) {
        sealedBody = await LocalSealed.seal(input.body, {
          kind: 'note',
          label: input.title || 'Journal',
          aad: id,
        });
        storedBody = '';
      }
      const entry: JournalEntry = {
        id,
        createdAt: Date.now(),
        title: input.title.trim(),
        body: storedBody,
        mood: input.mood,
        tags: input.tags,
        photoUri: input.photoUri,
        audioUri: input.audioUri,
        audioDurationSec: input.audioDurationSec,
        isSealed: Boolean(sealedBody),
        sealedBody,
      };
      setJournal((prev) => [entry, ...prev]);
    },
    []
  );

  const unsealJournalEntry = useCallback(async (entry: JournalEntry): Promise<string> => {
    if (!entry.isSealed || !entry.sealedBody) return entry.body;
    return LocalSealed.unseal(entry.sealedBody, entry.id);
  }, []);

  const deleteJournalEntry = useCallback((id: string) => {
    setJournal((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // --- Track Actions ---
  const addTrackRecord = useCallback(
    (record: TrackRecord) => {
      let bonusMin = 0;
      if (activeLock && activeLock.status === 'locked' && record.distanceMeters >= 500) {
        bonusMin = Math.floor(record.distanceMeters / 500) * 5;
        if (bonusMin > 0) {
          adjustLockMinutes(
            -bonusMin,
            settings.language === 'zh-Hans'
              ? `完成 ${(record.distanceMeters / 1000).toFixed(2)}km 运动奖励减时`
              : `Workout bonus (-${bonusMin}m for ${(record.distanceMeters / 1000).toFixed(2)}km)`,
            'track_bonus'
          );
        }
      }
      setTracks((prev) => [{ ...record, lockBonusAppliedMinutes: bonusMin || undefined }, ...prev]);
    },
    [activeLock, adjustLockMinutes, settings.language]
  );

  const deleteTrackRecord = useCallback((id: string) => {
    setTracks((prev) => prev.filter((tr) => tr.id !== id));
  }, []);

  const addPrivateZone = useCallback((zone: Omit<PrivateZone, 'id'>) => {
    setPrivateZones((prev) => [{ ...zone, id: uid('zone') }, ...prev]);
  }, []);

  const removePrivateZone = useCallback((id: string) => {
    setPrivateZones((prev) => prev.filter((z) => z.id !== id));
  }, []);

  // --- Backup & Wipe ---
  const exportBackupJson = useCallback(() => {
    const data: PersistedAppData = {
      version: 2,
      exportedAt: Date.now(),
      settings,
      activeLock,
      lockHistory,
      bleDevices,
      bleLogs,
      journal,
      tracks,
      privateZones,
    };
    return JSON.stringify(data, null, 2);
  }, [settings, activeLock, lockHistory, bleDevices, bleLogs, journal, tracks, privateZones]);

  const importBackupJson = useCallback(async (jsonStr: string): Promise<boolean> => {
    try {
      const parsed = JSON.parse(jsonStr) as Partial<PersistedAppData>;
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.settings) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...parsed.settings,
          appLock: { ...DEFAULT_SETTINGS.appLock, ...(parsed.settings.appLock ?? {}) },
        });
      }
      if ('activeLock' in parsed) setActiveLock(parsed.activeLock ?? null);
      if (Array.isArray(parsed.lockHistory)) setLockHistory(parsed.lockHistory);
      if (Array.isArray(parsed.bleDevices)) setBleDevices(parsed.bleDevices);
      if (Array.isArray(parsed.bleLogs)) setBleLogs(parsed.bleLogs);
      if (Array.isArray(parsed.journal)) setJournal(parsed.journal);
      if (Array.isArray(parsed.tracks)) setTracks(parsed.tracks);
      if (Array.isArray(parsed.privateZones)) setPrivateZones(parsed.privateZones);
      return true;
    } catch {
      return false;
    }
  }, []);

  const wipeAllLocalData = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    await LocalAppLock.clearPin();
    await LocalStorage.clearCache();
    await LocalLive.end();
    setHasPinSet(false);
    setIsAppLocked(false);
    setSettings(DEFAULT_SETTINGS);
    setActiveLock(null);
    setLockHistory([]);
    setBleDevices([]);
    setBleLogs([]);
    setJournal([]);
    setTracks([]);
    setPrivateZones([]);
    setDailyWellness({});
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      settings,
      colors,
      isDark,
      t,
      activeLock,
      lockHistory,
      bleDevices,
      bleLogs,
      journal,
      tracks,
      privateZones,
      isAppLocked,
      isPrivacyCurtainVisible,
      hasPinSet,
      nowMs,
      weeklyStats,
      activeProtectedRemainingMs,
      todayWellness,
      last7DaysWellness,
      reputationScore,
      streakDays,
      logWaterMl,
      setTodayDesireLevel,
      unlockAppWithPin,
      unlockAppWithBiometric,
      lockAppNow,
      dismissPrivacyCurtain,
      setupAppPin,
      disableAndClearPin,
      updateSettings,
      updateAppLockSettings,
      startLockSession,
      adjustLockMinutes,
      toggleFreezeLock,
      runLockRoulette,
      addLockCheckIn,
      startHygieneOpening,
      finishHygieneOpening,
      drawLocalGachaTask,
      completeGachaTask,
      abandonGachaTask,
      simulateClockTamperCheck,
      completeAndUnsealLock,
      emergencyBreakLock,
      verifyActiveSeal,
      deleteLockHistoryItem,
      addVirtualBleDevice,
      addKunshouVirtualDevice,
      scanWebBleDevice,
      connectBridgeBleDevice,
      verifyBleConnection,
      reconnectBleDevice,
      refreshBleDeviceStatus,
      toggleBleConnection,
      commandBleDevice,
      sendCustomBleHex,
      updateBleDeviceProtocol,
      removeBleDevice,
      addJournalEntry,
      unsealJournalEntry,
      deleteJournalEntry,
      addTrackRecord,
      deleteTrackRecord,
      addPrivateZone,
      removePrivateZone,
      exportBackupJson,
      importBackupJson,
      wipeAllLocalData,
    }),
    [
      ready,
      settings,
      colors,
      isDark,
      t,
      activeLock,
      lockHistory,
      bleDevices,
      bleLogs,
      journal,
      tracks,
      privateZones,
      isAppLocked,
      isPrivacyCurtainVisible,
      hasPinSet,
      nowMs,
      weeklyStats,
      activeProtectedRemainingMs,
      todayWellness,
      last7DaysWellness,
      reputationScore,
      streakDays,
      logWaterMl,
      setTodayDesireLevel,
      unlockAppWithPin,
      unlockAppWithBiometric,
      lockAppNow,
      dismissPrivacyCurtain,
      setupAppPin,
      disableAndClearPin,
      updateSettings,
      updateAppLockSettings,
      startLockSession,
      adjustLockMinutes,
      toggleFreezeLock,
      runLockRoulette,
      addLockCheckIn,
      startHygieneOpening,
      finishHygieneOpening,
      drawLocalGachaTask,
      completeGachaTask,
      abandonGachaTask,
      simulateClockTamperCheck,
      completeAndUnsealLock,
      emergencyBreakLock,
      verifyActiveSeal,
      deleteLockHistoryItem,
      addVirtualBleDevice,
      addKunshouVirtualDevice,
      scanWebBleDevice,
      connectBridgeBleDevice,
      verifyBleConnection,
      reconnectBleDevice,
      refreshBleDeviceStatus,
      toggleBleConnection,
      commandBleDevice,
      sendCustomBleHex,
      updateBleDeviceProtocol,
      removeBleDevice,
      addJournalEntry,
      unsealJournalEntry,
      deleteJournalEntry,
      addTrackRecord,
      deleteTrackRecord,
      addPrivateZone,
      removePrivateZone,
      exportBackupJson,
      importBackupJson,
      wipeAllLocalData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
