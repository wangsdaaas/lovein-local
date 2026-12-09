export type Language = 'zh-Hans' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

export type LockMode = 'standard' | 'random_hidden' | 'strict_sealed';
export type LockStatus = 'locked' | 'frozen' | 'ready_to_unlock' | 'unlocked' | 'emergency_broken';

export interface ClockGuardState {
  source: 'ios-system-uptime' | 'web-performance-monotonic';
  anchorWallMs: number;
  anchorMonotonicMs: number;
  anchorBootEpochMs: number;
  lastWallMs: number;
  lastMonotonicMs: number;
  /** Strictly monotonic verified elapsed lock time (excludes frozen time & spoofed clock jumps) */
  verifiedElapsedMs: number;
  tamperCount: number;
  tampered: boolean;
  lastDriftSec: number;
}

export interface LockGachaTask {
  id: string;
  title: string;
  rewardMinutes: number;
  penaltyMinutes: number;
  createdAt: number;
  dueAt: number;
}

export interface LockExtensions {
  /** 每日轮盘: 每天转一次，可能加时也可能减时 */
  dailyWheel: {
    enabled: boolean;
    lastSpinDate?: string; // YYYY-MM-DD
    spinCount: number;
  };
  /** 定时查岗: 按时拍照确认，漏一次加时 */
  timedInspection: {
    enabled: boolean;
    intervalHours: number;
    penaltyMinutes: number;
    nextDueAt?: number;
    passedCount: number;
    missedCount: number;
  };
  /** 清洁开锁: 每天可以短暂开锁清洁 */
  hygieneOpening: {
    enabled: boolean;
    allowanceMinutes: number;
    penaltyMinutes: number;
    lastUsedDate?: string;
    activeStartedAt?: number;
    activeUntil?: number;
    usedCount: number;
  };
  /** 本地任务扭蛋: 离线抽取自律任务，完成减时、超时/放弃加时 */
  taskGacha: {
    enabled: boolean;
    activeTask?: LockGachaTask;
    completedCount: number;
    failedCount: number;
  };
}

export interface SealedBox {
  cipherBase64: string;
  digestHex: string;
  algorithm: string;
  sealedAt: number;
  kind: 'combination' | 'note' | 'photo';
  label: string;
}

export interface LockCheckIn {
  id: string;
  timestamp: number;
  note: string;
  photoUri?: string;
  isInspection?: boolean;
}

export interface LockLogEntry {
  id: string;
  timestamp: number;
  type:
    | 'created'
    | 'add_time'
    | 'sub_time'
    | 'freeze'
    | 'unfreeze'
    | 'roulette'
    | 'checkin'
    | 'inspection_pass'
    | 'inspection_miss'
    | 'hygiene_start'
    | 'hygiene_end'
    | 'hygiene_late'
    | 'gacha_draw'
    | 'gacha_done'
    | 'gacha_fail'
    | 'clock_tamper'
    | 'track_bonus'
    | 'ble_lock'
    | 'ble_unlock'
    | 'unlocked'
    | 'emergency';
  detail: string;
  deltaMinutes?: number;
}

export interface LockSession {
  id: string;
  title: string;
  mode: LockMode;
  status: LockStatus;
  createdAt: number;
  startedAt: number;
  endsAt: number;
  initialDurationMs: number;
  /** Total target active duration (updated when time is added/subtracted) for monotonic verification */
  targetDurationMs: number;
  /** When frozen, records timestamp when freeze began */
  frozenAt?: number;
  /** Accumulated frozen duration in ms */
  totalFrozenMs: number;
  /** Hide exact remaining time until unlocked */
  hideRemainingTime: boolean;
  /** Prevent subtracting time manually */
  disallowSubTime: boolean;
  /** Allow emergency break-glass unlock */
  allowEmergencyUnlock: boolean;
  /** Optional emergency delay seconds */
  emergencyDelaySec: number;
  /** Monotonic anti-tamper clock guard */
  clockGuard?: ClockGuardState;
  /** Offline lock extensions matching original IPA gameplay */
  extensions?: LockExtensions;
  /** Optional cryptographically sealed combination/key/photo */
  sealedBox?: SealedBox;
  /** Revealed secret after unlock */
  unsealedPreview?: string;
  /** Optional bound BLE lock box device ID */
  boundBleDeviceId?: string;
  boundBleDeviceName?: string;
  /** Check-in photos and notes during the lock */
  checkIns: LockCheckIn[];
  /** Audit log */
  logs: LockLogEntry[];
  completedAt?: number;
}

export interface BleDiscoveredChar {
  uuid: string;
  properties: string[];
  valueHex?: string;
  valueText?: string;
}

export interface BleDiscoveredService {
  uuid: string;
  characteristics: BleDiscoveredChar[];
}

export interface BleProtocolConfig {
  profileId: string;
  profileName: string;
  serviceUuid: string;
  readCharUuid?: string;
  writeCharUuid: string;
  notifyCharUuid?: string;
  lockHex: string;
  unlockHex: string;
  writeWithoutResponse?: boolean;
  /** True for momentary-unlock boxes like KS-CB-Trapped that auto-relock mechanically */
  autoRelockOnly?: boolean;
  /** Seconds before the lock auto-relocks after sending unlockHex */
  autoRelockSec?: number;
}

export interface BleScannedDevice {
  address: string;
  name: string;
  hasName: boolean;
  rssi: number;
  serviceUuids: string[];
  manufacturerData: Record<string, string>;
}

export interface BleDeviceState {
  id: string;
  name: string;
  model: string;
  kind: 'lockbox' | 'padlock' | 'companion';
  source: 'native_ble' | 'web_bluetooth' | 'win_bridge' | 'simulated';
  connected: boolean;
  locked: boolean;
  battery: number;
  rssi: number;
  protocol?: BleProtocolConfig;
  discoveredServices?: BleDiscoveredService[];
  lastCommand?: string;
  lastUpdatedAt: number;
}

export interface BleCommandLog {
  id: string;
  deviceId: string;
  deviceName: string;
  direction?: 'TX' | 'RX';
  command: string;
  payloadHex: string;
  ok: boolean;
  timestamp: number;
}

export type JournalMood = 'calm' | 'happy' | 'focused' | 'challenging' | 'proud';

export interface JournalEntry {
  id: string;
  createdAt: number;
  title: string;
  body: string;
  mood: JournalMood;
  tags: string[];
  photoUri?: string;
  audioUri?: string;
  audioDurationSec?: number;
  /** If true, body is stored inside sealedBody via AES-GCM */
  isSealed: boolean;
  sealedBody?: SealedBox;
}

export type TrackActivityType = 'run' | 'walk' | 'ride' | 'hike';

export interface GeoPoint {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface PrivateZone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface TrackRecord {
  id: string;
  activityType: TrackActivityType;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  distanceMeters: number;
  steps: number;
  strideMeters: number | null;
  stepCheckStatus: 'verified' | 'warning' | 'no_steps';
  rawPointsCount: number;
  trimmedPointsCount: number;
  trimmedPoints: GeoPoint[];
  privacyTrimStartEndMeters: number;
  privateZonesApplied: number;
  lockBonusAppliedMinutes?: number;
}

export interface AppLockSettings {
  enabled: boolean;
  biometricEnabled: boolean;
  autoLockTimeoutSec: number;
  privacyBlurEnabled: boolean;
  preventScreenCapture: boolean;
  failedAttempts: number;
}

export type DesireLevel = 1 | 2 | 3 | 4; // 1=平静 2=一般 3=较强 4=很强

export interface DailyWellnessLog {
  dateKey: string; // YYYY-MM-DD
  waterMl: number;
  desireLevel: DesireLevel;
}

export interface AppSettings {
  language: Language;
  themeMode: ThemeMode;
  nickname: string;
  imageCacheLimitMB: number;
  trackTrimRadiusMeters: number;
  liveActivityEnabled: boolean;
  /** Weekly locking goal in hours (0 = unset) */
  weeklyGoalHours: number;
  /** Daily water intake target in ml */
  dailyWaterGoalMl: number;
  appLock: AppLockSettings;
}

export interface PersistedAppData {
  version: number;
  exportedAt?: number;
  settings: AppSettings;
  activeLock: LockSession | null;
  lockHistory: LockSession[];
  bleDevices: BleDeviceState[];
  bleLogs: BleCommandLog[];
  journal: JournalEntry[];
  tracks: TrackRecord[];
  privateZones: PrivateZone[];
  dailyWellness?: Record<string, DailyWellnessLog>;
}
