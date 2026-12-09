import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { LockMode } from '../core/types';
import { formatCountdown, formatDateTime, pickLocalImageDataUri } from '../core/format';
import { LiquidGlass } from '../components/LiquidGlass';
import { DualArcLockDial, LockDifficulty } from '../components/DualArcLockDial';
import { BleConnectPanel } from '../components/BleConnectModal';
import { BleUnlockControlModal, BleUnlockMode } from '../components/BleUnlockControlModal';

interface Props {
  onBack?: () => void;
  autoOpenCreator?: boolean;
  onConsumedAutoOpen?: () => void;
}

type KeyHolderChoice = 'self' | 'blind_vault';
type KeyStorageChoice = 'none' | 'photo_box' | 'ble_box';

function buildScallopedCirclePath(cx: number, cy: number, r: number, bumps = 34, amp = 2.4): string {
  const steps = bumps * 6;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const rad = r + Math.sin(theta * bumps) * amp;
    const x = cx + Math.cos(theta) * rad;
    const y = cy + Math.sin(theta) * rad;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ') + ' Z';
}

function formatReadableDuration(ms: number, isZh: boolean): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (isZh) {
    if (days > 0) return `${days}天${hours}小时`;
    if (hours > 0) return `${hours}小时${mins}分`;
    return `${mins}分钟`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function randomFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function sanitizeDigits(raw: string, maxLen = 3): string {
  // Normalize full-width Chinese/Japanese digits (０-９) to ASCII (0-9) and keep digits only
  const ascii = raw.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  return ascii.replace(/[^0-9]/g, '').slice(0, maxLen);
}

const WEEKDAY_LABELS_ZH = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAY_LABELS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const LockScreen: React.FC<Props> = ({
  onBack,
  autoOpenCreator,
  onConsumedAutoOpen,
}) => {
  const {
    colors,
    isDark,
    t,
    settings,
    activeLock,
    lockHistory,
    bleDevices,
    nowMs,
    weeklyStats,
    activeProtectedRemainingMs,
    updateSettings,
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
    addJournalEntry,
  } = useApp();

  const isZh = settings.language === 'zh-Hans';
  const lastLock = lockHistory[0] ?? null;
  const { height: winHeight } = useWindowDimensions();
  const sheetScrollMaxH = Math.min(480, Math.max(250, Math.round(winHeight * 0.54)));

  // Modals & bottom sheets (strictly non-nested for 100% reliable iOS touch handling!)
  const [showStartSheet, setShowStartSheet] = useState(false);
  const [sheetPage, setSheetPage] = useState<'setup' | 'custom_duration' | 'ble_connect'>('setup');
  const [showExtensionsPreview, setShowExtensionsPreview] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(settings.weeklyGoalHours || 24));

  // Start Lock setup state (matching Screenshots 1 & 3)
  const [durationMinutes, setDurationMinutes] = useState<number>(4320); // Default 3 days like screenshot 1!
  const [customDays, setCustomDays] = useState('3');
  const [customHours, setCustomHours] = useState('0');
  const [customMins, setCustomMins] = useState('0');
  const [difficulty, setDifficulty] = useState<LockDifficulty>('advanced');
  const [keyHolder, setKeyHolder] = useState<KeyHolderChoice>('self');
  const [keyStorage, setKeyStorage] = useState<KeyStorageChoice>('none');
  const [blindCode, setBlindCode] = useState<string>(() => randomFourDigitCode());
  const [sealPhotoUri, setSealPhotoUri] = useState<string | null>(null);
  const [selectedBleId, setSelectedBleId] = useState<string | undefined>(undefined);

  // Offline extension toggles
  const [extDailyWheel, setExtDailyWheel] = useState(true);
  const [extTimedInspection, setExtTimedInspection] = useState(false);
  const [extInspectionHours, setExtInspectionHours] = useState('4');
  const [extHygieneOpening, setExtHygieneOpening] = useState(true);
  const [hideRemainingTime, setHideRemainingTime] = useState(false);
  const [extTaskGacha, setExtTaskGacha] = useState(true);
  const [creating, setCreating] = useState(false);

  // Active interaction modals & toast
  const [toast, setToast] = useState<string | null>(null);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInForInspection, setCheckInForInspection] = useState(false);
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInPhoto, setCheckInPhoto] = useState<string | null>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [revealedModal, setRevealedModal] = useState<{
    title: string;
    content: string;
    isPhoto: boolean;
    bleDeviceId?: string;
    bleDeviceName?: string;
  } | null>(null);
  const [bleUnlockConsole, setBleUnlockConsole] = useState<{
    mode: BleUnlockMode;
    deviceId?: string;
    deviceName?: string;
  } | null>(null);

  const scallopedPath = useMemo(() => buildScallopedCirclePath(125, 125, 86, 36, 2.3), []);
  const selectedBleDevice = useMemo(
    () => bleDevices.find((d) => d.id === selectedBleId && d.connected),
    [bleDevices, selectedBleId]
  );

  useEffect(() => {
    if (autoOpenCreator && !activeLock) {
      setSheetPage('setup');
      setShowStartSheet(true);
      onConsumedAutoOpen?.();
    }
  }, [autoOpenCreator, activeLock, onConsumedAutoOpen]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const bleRequiredButMissing = keyStorage === 'ble_box' && !selectedBleDevice;

  const handleStartLock = async () => {
    if (creating || bleRequiredButMissing) return;
    setCreating(true);
    try {
      const mode: LockMode =
        difficulty === 'hardcore' || difficulty === 'strict'
          ? 'strict_sealed'
          : hideRemainingTime
            ? 'random_hidden'
            : 'standard';

      let sealedContent: { kind: 'combination' | 'note' | 'photo'; label: string; value: string } | undefined;
      if (keyStorage === 'photo_box' && sealPhotoUri) {
        sealedContent = {
          kind: 'photo',
          label: isZh ? '密码锁盒照片' : 'Lockbox Photo',
          value: sealPhotoUri,
        };
      } else if (keyHolder === 'blind_vault') {
        sealedContent = {
          kind: 'combination',
          label: isZh ? '盲设密码锁' : 'Blind Combination',
          value: blindCode,
        };
      }

      const diffNames: Record<LockDifficulty, string> = {
        easy: isZh ? '入门锁定' : 'Easy Lock',
        advanced: isZh ? '进阶锁定' : 'Advanced Lock',
        strict: isZh ? '严格锁定' : 'Strict Lock',
        hardcore: isZh ? '硬核锁定' : 'Hardcore Lock',
      };

      await startLockSession({
        title: diffNames[difficulty],
        mode,
        durationMinutes: Math.max(1, durationMinutes),
        hideRemainingTime,
        disallowSubTime: difficulty === 'strict' || difficulty === 'hardcore',
        allowEmergencyUnlock: difficulty !== 'hardcore',
        extensions: {
          dailyWheel: extDailyWheel,
          timedInspection: extTimedInspection,
          inspectionIntervalHours: Math.max(1, Number(extInspectionHours) || 4),
          hygieneOpening: extHygieneOpening,
          hygieneAllowanceMinutes: 15,
          taskGacha: extTaskGacha,
        },
        sealedContent,
        boundBleDeviceId: keyStorage === 'ble_box' ? selectedBleDevice?.id : undefined,
      });

      setShowStartSheet(false);
      setSheetPage('setup');
      setSealPhotoUri(null);
      setBlindCode(randomFourDigitCode());
      showToast(isZh ? '已上锁 · 单调时钟防改时间护航已开启' : 'Locked · Monotonic clock guard active');
    } finally {
      setCreating(false);
    }
  };

  const handleCompleteUnlock = async () => {
    // When a Bluetooth lockbox is bound, NEVER fire a single blind pulse and exit —
    // open the Bluetooth Unlock Control Console so the user verifies connection and unlocks manually!
    if (activeLock?.boundBleDeviceId) {
      setBleUnlockConsole({
        mode: 'session_complete',
        deviceId: activeLock.boundBleDeviceId,
        deviceName: activeLock.boundBleDeviceName,
      });
      return;
    }

    const wasPhoto = activeLock?.sealedBox?.kind === 'photo';
    const sessionTitle = activeLock?.title ?? t.lock.unsealedTitle;
    const revealed = await completeAndUnsealLock();
    if (revealed) {
      setRevealedModal({
        title: sessionTitle,
        content: revealed,
        isPhoto: Boolean(wasPhoto || revealed.startsWith('data:image')),
      });
    } else {
      showToast(isZh ? '单调时钟校验通过，解锁完成' : 'Monotonic clock verified — unlocked');
    }
  };

  const handleFinishSessionAfterBleUnlock = async () => {
    const wasPhoto = activeLock?.sealedBox?.kind === 'photo';
    const sessionTitle = activeLock?.title ?? t.lock.unsealedTitle;
    const revealed = await completeAndUnsealLock({ skipAutoBleUnlock: true });
    setBleUnlockConsole(null);
    if (revealed) {
      setTimeout(() => {
        setRevealedModal({
          title: sessionTitle,
          content: revealed,
          isPhoto: Boolean(wasPhoto || revealed.startsWith('data:image')),
        });
      }, 240);
    } else {
      showToast(isZh ? '本次锁定已完成 · 锁盒仍可在「上一把锁」中再次手动控制' : 'Lock session completed');
    }
  };

  const handleEmergencyConfirm = async () => {
    setShowEmergencyModal(false);
    const wasPhoto = activeLock?.sealedBox?.kind === 'photo';
    const sessionTitle = activeLock?.title ?? t.lock.unsealedTitle;
    const boundId = activeLock?.boundBleDeviceId;
    const boundName = activeLock?.boundBleDeviceName;
    const revealed = await emergencyBreakLock({ skipAutoBleUnlock: Boolean(boundId) });
    if (revealed) {
      setTimeout(() => {
        setRevealedModal({
          title: `${sessionTitle} (${t.lock.emergencyUnlock})`,
          content: revealed,
          isPhoto: Boolean(wasPhoto || revealed.startsWith('data:image')),
          bleDeviceId: boundId,
          bleDeviceName: boundName,
        });
      }, 240);
    } else if (boundId) {
      // Wait for iOS alert modal dismiss before presenting the BLE unlock control sheet
      setTimeout(() => {
        setBleUnlockConsole({
          mode: 'post_unlock',
          deviceId: boundId,
          deviceName: boundName,
        });
      }, 240);
    }
  };

  const handleRecordLastLockToJournal = async () => {
    if (!lastLock) return;
    const durStr = formatReadableDuration((lastLock.completedAt ?? lastLock.endsAt) - lastLock.startedAt, isZh);
    await addJournalEntry({
      title: isZh ? `锁定总结：${lastLock.title}` : `Lock Summary: ${lastLock.title}`,
      body: isZh
        ? `本次锁定时长 ${durStr}，打卡 ${lastLock.checkIns.length} 次，结束状态：${lastLock.status === 'emergency_broken' ? '紧急破封' : '正常解锁'}。`
        : `Locked for ${durStr}, ${lastLock.checkIns.length} check-ins, status: ${lastLock.status}.`,
      mood: 'proud',
      tags: [isZh ? '锁定记录' : 'lock-log'],
      sealBody: false,
    });
    showToast(isZh ? '已写入本地私密日记' : 'Saved summary to local journal');
  };

  const handleCheckInSubmit = () => {
    addLockCheckIn(checkInNote, checkInPhoto ?? undefined, checkInForInspection);
    setCheckInNote('');
    setCheckInPhoto(null);
    setShowCheckInModal(false);
    setCheckInForInspection(false);
    showToast(
      checkInForInspection
        ? isZh
          ? '查岗拍照确认通过，下次查岗倒计时已刷新'
          : 'Timed inspection passed!'
        : isZh
          ? '已保存本次打卡存证'
          : 'Check-in saved locally'
    );
  };

  const handleApplyCustomDuration = () => {
    Keyboard.dismiss();
    const d = Math.max(0, Number(customDays) || 0);
    const h = Math.max(0, Number(customHours) || 0);
    const m = Math.max(0, Number(customMins) || 0);
    const total = Math.max(1, d * 1440 + h * 60 + m);
    setDurationMinutes(total);
    setSheetPage('setup');
  };

  const nudgeCustomUnit = (unit: 'd' | 'h' | 'm', delta: number) => {
    Keyboard.dismiss();
    if (unit === 'd') {
      const next = Math.max(0, Math.min(365, (Number(customDays) || 0) + delta));
      setCustomDays(String(next));
    } else if (unit === 'h') {
      const next = Math.max(0, Math.min(23, (Number(customHours) || 0) + delta));
      setCustomHours(String(next));
    } else {
      const next = Math.max(0, Math.min(59, (Number(customMins) || 0) + delta));
      setCustomMins(String(next));
    }
  };

  const totalTargetMs = activeLock ? Math.max(1000, activeLock.targetDurationMs) : 1;
  const progress = activeLock
    ? activeLock.status === 'ready_to_unlock'
      ? 1
      : Math.max(0, Math.min(1, 1 - activeProtectedRemainingMs / totalTargetMs))
    : 0;
  const progressRadius = 86;
  const progressCirc = 2 * Math.PI * progressRadius;
  const progressDashOffset = progressCirc * (1 - progress);

  const sinceLastUnlockMs = lastLock ? Math.max(60000, nowMs - (lastLock.completedAt ?? lastLock.endsAt)) : 0;
  const lastLockDurMs = lastLock ? Math.max(60000, (lastLock.completedAt ?? lastLock.endsAt) - lastLock.startedAt) : 0;
  const activeHygieneUntil = activeLock?.extensions?.hygieneOpening.activeUntil;
  const hygieneRemainingMs = activeHygieneUntil ? activeHygieneUntil - nowMs : 0;
  const nextInspectionDue = activeLock?.extensions?.timedInspection.nextDueAt;
  const activeTask = activeLock?.extensions?.taskGacha.activeTask;

  const weekdayLabels = isZh ? WEEKDAY_LABELS_ZH : WEEKDAY_LABELS_EN;
  const maxWeekMin = Math.max(60, ...weeklyStats.dayMinutes);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* ================= AZURE LIQUID GLASS HERO SECTION ================= */}
      <View style={styles.heroWrap}>
        {/* Transparent SVG with concave bottom arch clip so AmbientBackdrop blends cleanly */}
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 400 500"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="lockHeroGrad" x1="0" y1="0" x2="0.9" y2="1">
              <Stop offset="0%" stopColor={isDark ? '#1A52B8' : '#3C8DFF'} />
              <Stop offset="55%" stopColor={isDark ? '#123A85' : '#2470EC'} />
              <Stop offset="100%" stopColor={isDark ? '#0D2657' : '#60ACFF'} />
            </LinearGradient>
            <ClipPath id="lockHeroClip">
              <Path d="M0,0 L400,0 L400,498 Q200,456 0,498 Z" />
            </ClipPath>
          </Defs>
          <G clipPath="url(#lockHeroClip)">
            <Path d="M0,0 L400,0 L400,500 L0,500 Z" fill="url(#lockHeroGrad)" />
            <Circle cx="340" cy="70" r="115" fill="rgba(255,255,255,0.12)" />
            <Circle cx="55" cy="240" r="95" fill="rgba(255,255,255,0.09)" />
          </G>
        </Svg>

        {/* Top Bar */}
        <View style={styles.heroHeader}>
          <Pressable
            hitSlop={8}
            onPress={() => {
              if (onBack) onBack();
              else showToast(simulateClockTamperCheck().message);
            }}
            style={styles.circleIconBtn}
          >
            <Ionicons name={onBack ? 'chevron-back' : 'shield-checkmark-outline'} size={20} color="#FFFFFF" />
          </Pressable>

          <Text style={styles.heroHeaderTitle}>{isZh ? '锁定时长' : 'Lock Timer'}</Text>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              hitSlop={8}
              onPress={() => showToast(simulateClockTamperCheck().message)}
              style={styles.circleIconBtn}
            >
              <Ionicons
                name={activeLock?.clockGuard?.tampered ? 'warning-outline' : 'shield-checkmark-outline'}
                size={18}
                color="#FFFFFF"
              />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() => setShowExtensionsPreview(true)}
              style={styles.circleIconBtn}
            >
              <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {toast ? (
          <View style={styles.heroToast}>
            <Ionicons name="sparkles" size={14} color="#D6EBFF" />
            <Text style={styles.heroToastText}>{toast}</Text>
          </View>
        ) : null}

        {/* Concentric Scalloped Glass Rings */}
        <View style={styles.ringsContainer}>
          <Svg pointerEvents="none" width={250} height={250} viewBox="0 0 250 250">
            <Circle cx={125} cy={125} r={120} fill="rgba(255,255,255,0.09)" />
            <Circle cx={125} cy={125} r={104} fill="rgba(255,255,255,0.11)" />
            <Path d={scallopedPath} fill="rgba(255,255,255,0.24)" />
            <Circle cx={125} cy={125} r={67} fill="rgba(37, 117, 252, 0.34)" />
            {activeLock ? (
              <Circle
                cx={125}
                cy={125}
                r={progressRadius}
                stroke={
                  activeLock.status === 'ready_to_unlock'
                    ? '#7BF1BA'
                    : activeLock.clockGuard?.tampered
                      ? '#FF9AA2'
                      : '#FFFFFF'
                }
                strokeWidth={5.5}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${progressCirc} ${progressCirc}`}
                strokeDashoffset={
                  activeLock.hideRemainingTime && activeLock.status !== 'ready_to_unlock'
                    ? progressCirc * 0.6
                    : progressDashOffset
                }
                transform="rotate(-90 125 125)"
              />
            ) : null}
          </Svg>

          <View style={styles.ringCenter}>
            <View style={styles.centerLockCircle}>
              <Ionicons
                name={
                  activeLock
                    ? activeLock.status === 'ready_to_unlock'
                      ? 'lock-open-outline'
                      : 'lock-closed-outline'
                    : 'lock-open-outline'
                }
                size={26}
                color="#FFFFFF"
              />
            </View>
            {activeLock ? (
              <>
                <Text style={styles.heroCountdown}>
                  {activeLock.hideRemainingTime && activeLock.status !== 'ready_to_unlock'
                    ? '•• : •• : ••'
                    : formatCountdown(activeProtectedRemainingMs)}
                </Text>
                <Text style={styles.heroSubStatus}>
                  {activeLock.status === 'ready_to_unlock'
                    ? isZh
                      ? '计时已到 · 可解封'
                      : 'Ready to Unseal'
                    : activeLock.status === 'frozen'
                      ? isZh
                        ? '计时已冻结'
                        : 'Frozen'
                      : activeLock.clockGuard?.tampered
                        ? isZh
                          ? '已拦截时间篡改'
                          : 'Clock Tamper Blocked'
                        : activeLock.hideRemainingTime
                          ? isZh
                            ? '隐藏时间模式'
                            : 'Hidden Time'
                          : isZh
                            ? '单调时钟护航中'
                            : 'Clock Guarded'}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.heroMainStatus}>{isZh ? '未上锁' : 'Unlocked'}</Text>
                <Text style={styles.heroSubStatus}>
                  {lastLock
                    ? isZh
                      ? `距上次开锁 ${formatReadableDuration(sinceLastUnlockMs, true)}`
                      : `${formatReadableDuration(sinceLastUnlockMs, false)} since unlock`
                    : isZh
                      ? '单调时钟防篡改'
                      : 'Monotonic Guard'}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Frosted Liquid Glass Card inside Hero */}
        {activeLock ? (
          <LiquidGlass variant="hero" intensity={46} style={{ marginTop: 6 }}>
            <View style={styles.frostedCardInner}>
              <View style={styles.frostedIconBox}>
                <Ionicons
                  name={activeLock.boundBleDeviceName ? 'bluetooth' : 'key-outline'}
                  size={18}
                  color="#FFFFFF"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.frostedTitle} numberOfLines={1}>
                  {activeLock.boundBleDeviceName
                    ? `${activeLock.boundBleDeviceName} (${
                        activeLock.status === 'ready_to_unlock'
                          ? isZh
                            ? '可手动解锁'
                            : 'Ready'
                          : activeHygieneUntil
                            ? isZh
                              ? '清洁窗口可开锁'
                              : 'Hygiene Open'
                            : isZh
                              ? '锁期拦截中'
                              : 'Bound'
                      })`
                    : activeLock.sealedBox
                      ? isZh
                        ? `AES-256-GCM 已封存 · ${activeLock.sealedBox.label}`
                        : `AES-256-GCM Sealed · ${activeLock.sealedBox.label}`
                      : isZh
                        ? '本地单调时钟防篡改护航中'
                        : 'Monotonic Clock Protection Active'}
                </Text>
                <Text style={styles.frostedSub} numberOfLines={1}>
                  {activeLock.sealedBox
                    ? `SHA256: ${activeLock.sealedBox.digestHex.slice(0, 16)}…`
                    : isZh
                      ? `已走单调时长 ${formatReadableDuration(activeLock.clockGuard?.verifiedElapsedMs ?? 0, true)}`
                      : `Elapsed ${formatReadableDuration(activeLock.clockGuard?.verifiedElapsedMs ?? 0, false)}`}
                </Text>
              </View>
              {activeLock.boundBleDeviceId && (activeLock.status === 'ready_to_unlock' || Boolean(activeHygieneUntil)) ? (
                <Pressable
                  onPress={() =>
                    setBleUnlockConsole({
                      mode: activeLock.status === 'ready_to_unlock' ? 'session_complete' : 'hygiene',
                      deviceId: activeLock.boundBleDeviceId,
                      deviceName: activeLock.boundBleDeviceName,
                    })
                  }
                  style={styles.whiteMiniPill}
                >
                  <Text style={styles.whiteMiniPillText}>{isZh ? '开锁控制' : 'BLE Unlock'}</Text>
                </Pressable>
              ) : activeLock.sealedBox ? (
                <Pressable
                  onPress={async () => {
                    const ok = await verifyActiveSeal();
                    showToast(ok ? t.lock.integrityOk : 'Integrity check failed');
                  }}
                  style={styles.whiteMiniPill}
                >
                  <Text style={styles.whiteMiniPillText}>{isZh ? '校验密文' : 'Verify'}</Text>
                </Pressable>
              ) : null}
            </View>
          </LiquidGlass>
        ) : lastLock ? (
          <LiquidGlass variant="hero" intensity={46} style={{ marginTop: 6 }}>
            <View style={styles.frostedCardInner}>
              <View style={styles.frostedIconBox}>
                <Ionicons
                  name={lastLock.boundBleDeviceId ? 'bluetooth' : 'lock-closed-outline'}
                  size={18}
                  color="#FFFFFF"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.frostedTitle}>{isZh ? '上一把锁' : 'Last Lock'}</Text>
                <Text style={styles.frostedSub}>
                  {isZh
                    ? `锁了 ${formatReadableDuration(lastLockDurMs, true)}`
                    : `Locked ${formatReadableDuration(lastLockDurMs, false)}`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {lastLock.boundBleDeviceId ? (
                  <Pressable
                    onPress={() =>
                      setBleUnlockConsole({
                        mode: 'post_unlock',
                        deviceId: lastLock.boundBleDeviceId,
                        deviceName: lastLock.boundBleDeviceName,
                      })
                    }
                    style={[styles.whiteMiniPill, { backgroundColor: '#E5FAEE' }]}
                  >
                    <Text style={[styles.whiteMiniPillText, { color: '#0E7C52' }]}>
                      {isZh ? '蓝牙开锁' : 'Unlock'}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => void handleRecordLastLockToJournal()}
                  style={styles.whiteMiniPill}
                >
                  <Text style={styles.whiteMiniPillText}>{isZh ? '记到日记' : 'Save Note'}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        ) : null}

        {/* Primary White Pill CTA */}
        {!activeLock ? (
          <Pressable
            onPress={() => {
              setSheetPage('setup');
              setShowStartSheet(true);
            }}
            style={styles.heroPrimaryWhiteBtn}
          >
            <Text style={styles.heroPrimaryWhiteText}>{isZh ? '开始上锁' : 'Start Lock'}</Text>
          </Pressable>
        ) : activeLock.status === 'ready_to_unlock' ? (
          <Pressable
            onPress={() => void handleCompleteUnlock()}
            style={[styles.heroPrimaryWhiteBtn, { backgroundColor: '#E5FAEE' }]}
          >
            <Text style={[styles.heroPrimaryWhiteText, { color: '#0E7C52' }]}>
              {activeLock.boundBleDeviceId
                ? isZh
                  ? '连接蓝牙锁盒并手动解锁'
                  : 'Connect & Manually Unlock Box'
                : t.lock.unsealAndUnlock}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.heroActionRow}>
            <Pressable onPress={() => adjustLockMinutes(30)} style={styles.heroMiniAction}>
              <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>+30分</Text>
            </Pressable>
            <Pressable
              disabled={activeLock.disallowSubTime}
              onPress={() => adjustLockMinutes(-15)}
              style={[styles.heroMiniAction, { opacity: activeLock.disallowSubTime ? 0.38 : 1 }]}
            >
              <Ionicons name="remove-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>-15分</Text>
            </Pressable>
            <Pressable onPress={toggleFreezeLock} style={styles.heroMiniAction}>
              <Ionicons
                name={activeLock.status === 'frozen' ? 'play-outline' : 'snow-outline'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.heroMiniActionText}>
                {activeLock.status === 'frozen' ? (isZh ? '恢复' : 'Resume') : isZh ? '冻结' : 'Freeze'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setCheckInForInspection(false);
                setShowCheckInModal(true);
              }}
              style={styles.heroMiniAction}
            >
              <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>{isZh ? '打卡' : 'Photo'}</Text>
            </Pressable>
            {activeLock.allowEmergencyUnlock ? (
              <Pressable
                onPress={() => setShowEmergencyModal(true)}
                style={[styles.heroMiniAction, { backgroundColor: 'rgba(220, 59, 75, 0.42)' }]}
              >
                <Ionicons name="warning-outline" size={16} color="#FFE4E8" />
                <Text style={[styles.heroMiniActionText, { color: '#FFE4E8' }]}>
                  {isZh ? '破封' : 'Break'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {/* Bottom spacer for the concave arch curve */}
        <View style={{ height: 28 }} />
      </View>

      {/* ================= LIQUID GLASS LOWER DECK ================= */}
      <View style={styles.lowerDeck}>
        {/* Active Hygiene Opening Countdown */}
        {activeLock && activeHygieneUntil ? (
          <LiquidGlass style={{ borderColor: colors.accent }}>
            <View style={styles.glassCardPad}>
              <View style={styles.extRow}>
                <View style={[styles.extIconCircle, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name="water-outline" size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.extTitle, { color: colors.text }]}>
                    {isZh ? '清洁开锁进行中' : 'Hygiene Opening Active'}
                  </Text>
                  <Text style={[styles.extDesc, { color: hygieneRemainingMs < 0 ? colors.danger : colors.primary }]}>
                    {hygieneRemainingMs >= 0
                      ? isZh
                        ? `剩余归位时间：${formatCountdown(hygieneRemainingMs)}`
                        : `Return within ${formatCountdown(hygieneRemainingMs)}`
                      : isZh
                        ? `已超时！归位将自动加时 +${activeLock.extensions?.hygieneOpening.penaltyMinutes ?? 30} 分钟`
                        : 'Overtime! Returning applies penalty.'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    const r = finishHygieneOpening();
                    showToast(
                      r.latePenaltyMinutes > 0
                        ? isZh
                          ? `超时归位，已自动加时 +${r.latePenaltyMinutes} 分钟`
                          : `Late return: +${r.latePenaltyMinutes}m`
                        : isZh
                          ? '已按时完成清洁并重新上锁'
                          : 'Returned on time!'
                    );
                  }}
                  style={[styles.smallPillBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={styles.smallPillBtnText}>{isZh ? '我已锁回' : 'Relocked'}</Text>
                </Pressable>
              </View>
              {activeLock.boundBleDeviceId ? (
                <Pressable
                  onPress={() =>
                    setBleUnlockConsole({
                      mode: 'hygiene',
                      deviceId: activeLock.boundBleDeviceId,
                      deviceName: activeLock.boundBleDeviceName,
                    })
                  }
                  style={[
                    styles.hygieneBleBtn,
                    { backgroundColor: colors.successSoft, borderColor: colors.success },
                  ]}
                >
                  <Ionicons name="bluetooth" size={16} color={colors.success} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.success }}>
                    {isZh ? '连接蓝牙锁盒 · 手动控制开锁' : 'Connect & Manually Unlock BLE Box'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </LiquidGlass>
        ) : null}

        {/* Active Offline Extensions Controls */}
        {activeLock?.extensions ? (
          <View style={{ gap: 10 }}>
            {activeLock.extensions.dailyWheel.enabled ? (
              <LiquidGlass>
                <View style={styles.glassCardPad}>
                  <View style={styles.extRow}>
                    <View style={[styles.extIconCircle, { backgroundColor: 'rgba(124, 58, 237, 0.14)' }]}>
                      <Ionicons name="star-outline" size={20} color="#7C3AED" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.extTitle, { color: colors.text }]}>
                        {isZh ? '每日轮盘' : 'Daily Wheel'}
                      </Text>
                      <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                        {isZh
                          ? `每天转一次，可能加时也可能减时（已转 ${activeLock.extensions.dailyWheel.spinCount} 次）`
                          : `Spin once daily (${activeLock.extensions.dailyWheel.spinCount} spun)`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => showToast(runLockRoulette().label)}
                      style={[styles.smallPillBtn, { backgroundColor: '#7C3AED' }]}
                    >
                      <Text style={styles.smallPillBtnText}>{isZh ? '转一次' : 'Spin'}</Text>
                    </Pressable>
                  </View>
                </View>
              </LiquidGlass>
            ) : null}

            {activeLock.extensions.timedInspection.enabled ? (
              <LiquidGlass>
                <View style={styles.glassCardPad}>
                  <View style={styles.extRow}>
                    <View style={[styles.extIconCircle, { backgroundColor: colors.successSoft }]}>
                      <Ionicons name="timer-outline" size={20} color={colors.success} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.extTitle, { color: colors.text }]}>
                        {isZh ? '定时查岗' : 'Timed Inspection'}
                      </Text>
                      <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                        {nextInspectionDue
                          ? isZh
                            ? `下次查岗 ${formatCountdown(Math.max(0, nextInspectionDue - nowMs))} · 通过 ${activeLock.extensions.timedInspection.passedCount} / 漏 ${activeLock.extensions.timedInspection.missedCount}`
                            : `Next due ${formatCountdown(Math.max(0, nextInspectionDue - nowMs))}`
                          : isZh
                            ? '按时拍照确认，漏一次自动加时'
                            : 'Scheduled photo verification'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setCheckInForInspection(true);
                        setShowCheckInModal(true);
                      }}
                      style={[styles.smallPillBtn, { backgroundColor: colors.success }]}
                    >
                      <Text style={styles.smallPillBtnText}>{isZh ? '拍照查岗' : 'Verify'}</Text>
                    </Pressable>
                  </View>
                </View>
              </LiquidGlass>
            ) : null}

            {activeLock.extensions.hygieneOpening.enabled && !activeHygieneUntil ? (
              <LiquidGlass>
                <View style={styles.glassCardPad}>
                  <View style={styles.extRow}>
                    <View style={[styles.extIconCircle, { backgroundColor: colors.accentSoft }]}>
                      <Ionicons name="water-outline" size={20} color={colors.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.extTitle, { color: colors.text }]}>
                        {isZh ? '清洁开锁' : 'Hygiene Opening'}
                      </Text>
                      <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                        {isZh
                          ? `每天可短暂开锁 ${activeLock.extensions.hygieneOpening.allowanceMinutes} 分钟（已用 ${activeLock.extensions.hygieneOpening.usedCount} 次）`
                          : `1 temporary ${activeLock.extensions.hygieneOpening.allowanceMinutes}m opening/day`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={async () => {
                        const r = await startHygieneOpening();
                        showToast(r.message);
                        if (r.ok && activeLock?.boundBleDeviceId) {
                          setBleUnlockConsole({
                            mode: 'hygiene',
                            deviceId: activeLock.boundBleDeviceId,
                            deviceName: activeLock.boundBleDeviceName,
                          });
                        }
                      }}
                      style={[styles.smallPillBtn, { backgroundColor: colors.accent }]}
                    >
                      <Text style={styles.smallPillBtnText}>{isZh ? '申请清洁' : 'Open'}</Text>
                    </Pressable>
                  </View>
                </View>
              </LiquidGlass>
            ) : null}

            {activeLock.extensions.taskGacha.enabled ? (
              <LiquidGlass>
                <View style={styles.glassCardPad}>
                  <View style={styles.extRow}>
                    <View style={[styles.extIconCircle, { backgroundColor: colors.warningSoft }]}>
                      <Ionicons name="gift-outline" size={20} color={colors.warning} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.extTitle, { color: colors.text }]}>
                        {isZh ? '本地任务扭蛋' : 'Local Task Gacha'}
                      </Text>
                      <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                        {activeTask
                          ? `${activeTask.title}（${isZh ? '剩余' : 'Left'} ${formatCountdown(Math.max(0, activeTask.dueAt - nowMs))}）`
                          : isZh
                            ? `抽取离线自律任务，完成减时，没完成加时（已完成 ${activeLock.extensions.taskGacha.completedCount}）`
                            : `Draw offline tasks (${activeLock.extensions.taskGacha.completedCount} done)`}
                      </Text>
                    </View>
                    {!activeTask ? (
                      <Pressable
                        onPress={() => {
                          const task = drawLocalGachaTask();
                          if (task) showToast(`${isZh ? '抽到任务：' : 'Task: '}${task.title}`);
                        }}
                        style={[styles.smallPillBtn, { backgroundColor: colors.warning }]}
                      >
                        <Text style={styles.smallPillBtnText}>{isZh ? '抽扭蛋' : 'Draw'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {activeTask ? (
                    <View style={[styles.gachaActions, { marginTop: 10 }]}>
                      <Pressable
                        onPress={() => {
                          completeGachaTask();
                          showToast(isZh ? `任务完成，已减时 -${activeTask.rewardMinutes} 分钟` : 'Task completed!');
                        }}
                        style={[styles.gachaBtn, { backgroundColor: colors.successSoft, borderColor: colors.success }]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.success }}>
                          {isZh ? `完成 (-${activeTask.rewardMinutes}分)` : `Done (-${activeTask.rewardMinutes}m)`}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          abandonGachaTask();
                          showToast(isZh ? `已放弃任务，加时 +${activeTask.penaltyMinutes} 分钟` : 'Task abandoned');
                        }}
                        style={[styles.gachaBtn, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.danger }}>
                          {isZh ? `放弃 (+${activeTask.penaltyMinutes}分)` : `Skip (+${activeTask.penaltyMinutes}m)`}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </LiquidGlass>
            ) : null}
          </View>
        ) : null}

        {/* Weekly Lock Card */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeaderTitle, { color: colors.text }]}>
            {isZh ? '本周锁定' : 'This Week'}
          </Text>
          <Pressable onPress={() => setShowGoalModal(true)}>
            <Text style={[styles.sectionHeaderLink, { color: colors.primary }]}>
              {isZh ? '设定目标' : 'Set Goal'}
            </Text>
          </Pressable>
        </View>

        <LiquidGlass>
          <View style={styles.weeklyInner}>
            <View style={styles.weekRingsRow}>
              {weeklyStats.dayMinutes.map((mins, idx) => {
                const isToday = idx === weeklyStats.todayIdx;
                const pct = Math.min(1, mins / Math.max(60, ((weeklyStats.goalHours || 14) * 60) / 7));
                const r = 14;
                const c = 2 * Math.PI * r;
                return (
                  <View key={idx} style={styles.dayCol}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: isToday ? '800' : '500',
                        color: isToday ? colors.primary : colors.textMuted,
                        marginBottom: 6,
                      }}
                    >
                      {weekdayLabels[idx]}
                    </Text>
                    <Svg pointerEvents="none" width={36} height={36} viewBox="0 0 36 36">
                      <Circle
                        cx={18}
                        cy={18}
                        r={r}
                        fill={isToday ? colors.primarySoft : 'transparent'}
                        stroke={colors.border}
                        strokeWidth={3}
                      />
                      {mins > 0 ? (
                        <Circle
                          cx={18}
                          cy={18}
                          r={r}
                          fill="none"
                          stroke={colors.primary}
                          strokeWidth={3}
                          strokeLinecap="round"
                          strokeDasharray={`${c} ${c}`}
                          strokeDashoffset={c * (1 - Math.max(0.15, pct))}
                          transform="rotate(-90 18 18)"
                        />
                      ) : null}
                    </Svg>
                  </View>
                );
              })}
            </View>

            <Text style={[styles.weeklyTotalText, { color: colors.text }]}>
              {isZh ? `本周 ${weeklyStats.totalHours}h` : `${weeklyStats.totalHours}h this week`}
            </Text>
            <Text style={[styles.weeklyGoalSub, { color: colors.textMuted }]}>
              {weeklyStats.goalHours > 0
                ? isZh
                  ? `每周目标 ${weeklyStats.goalHours}h · 已完成 ${Math.min(100, Math.round((weeklyStats.totalHours / weeklyStats.goalHours) * 100))}%`
                  : `Goal ${weeklyStats.goalHours}h`
                : isZh
                  ? '尚未设置目标'
                  : 'No goal set yet'}
            </Text>

            <View style={styles.barChartWrap}>
              <Text style={[styles.barAxisLabel, { color: colors.textMuted }]}>
                {isZh ? `${Math.round(maxWeekMin)}分` : `${Math.round(maxWeekMin)}m`}
              </Text>
              <View style={[styles.barChartLine, { borderTopColor: colors.border }]}>
                {weeklyStats.dayMinutes.map((mins, i) => {
                  const h = Math.max(4, Math.round((mins / maxWeekMin) * 44));
                  return (
                    <View key={i} style={styles.barCol}>
                      <View
                        style={[
                          styles.barFill,
                          { height: h, backgroundColor: mins > 0 ? colors.primary : colors.border },
                        ]}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </LiquidGlass>

        {/* Active Lock Audit Log */}
        {activeLock ? (
          <LiquidGlass>
            <View style={styles.glassCardPad}>
              <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 6 }]}>
                {t.lock.auditLog}
              </Text>
              {activeLock.logs.slice(0, 8).map((log) => (
                <View key={log.id} style={styles.logItem}>
                  <View
                    style={[
                      styles.logDot,
                      {
                        backgroundColor:
                          log.type === 'clock_tamper' || log.type === 'inspection_miss'
                            ? colors.danger
                            : colors.primary,
                      },
                    ]}
                  />
                  <Text style={[styles.logText, { color: colors.textSecondary }]} numberOfLines={2}>
                    {log.detail}
                  </Text>
                  <Text style={[styles.logTime, { color: colors.textMuted }]}>
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              ))}
            </View>
          </LiquidGlass>
        ) : null}

        {/* Past Lock History */}
        <LiquidGlass>
          <View style={styles.glassCardPad}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 6 }]}>
              {t.lock.historyTitle} ({lockHistory.length})
            </Text>
            {lockHistory.length === 0 ? (
              <Text style={{ fontSize: 12, color: colors.textMuted }}>{t.lock.noHistory}</Text>
            ) : (
              lockHistory.map((item) => (
                <View
                  key={item.id}
                  style={[styles.historyRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.historyTitleRow}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{item.title}</Text>
                      <View
                        style={[
                          styles.pillTag,
                          {
                            backgroundColor:
                              item.status === 'emergency_broken' ? colors.dangerSoft : colors.successSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillTagText,
                            { color: item.status === 'emergency_broken' ? colors.danger : colors.success },
                          ]}
                        >
                          {item.status === 'emergency_broken' ? t.lock.emergencyUnlock : t.common.done}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                      {formatDateTime(item.startedAt)} ·{' '}
                      {formatReadableDuration((item.completedAt ?? item.endsAt) - item.startedAt, isZh)}
                    </Text>
                  </View>
                  <Pressable onPress={() => deleteLockHistoryItem(item.id)} style={{ padding: 6 }}>
                    <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </LiquidGlass>
      </View>

      {/* ================= SINGLE BOTTOM SHEET MODAL: 开始上锁 / 自定义时长 / 连接蓝牙锁盒 ================= */}
      <Modal
        visible={showStartSheet}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          if (sheetPage !== 'setup') setSheetPage('setup');
          else setShowStartSheet(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.sheetBackdrop, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              if (sheetPage === 'custom_duration') return;
              if (sheetPage !== 'setup') setSheetPage('setup');
              else setShowStartSheet(false);
            }}
          />
          <LiquidGlass variant="sheet" intensity={72} style={styles.sheetOuter}>
            <View style={styles.sheetInner}>
              <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />

              {/* PAGE 1: SETUP */}
              {sheetPage === 'setup' ? (
                <>
                  <View style={styles.sheetHeaderRow}>
                    <View style={{ width: 32 }} />
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={[styles.sheetTitle, { color: colors.text }]}>
                        {isZh ? '开始上锁' : 'Start Lock'}
                      </Text>
                      <Text style={[styles.sheetSubtitle, { color: colors.textMuted }]}>
                        {isZh
                          ? '时长和难度先定下来，锁上之后就改不了了。'
                          : 'Duration and difficulty lock in once started.'}
                      </Text>
                    </View>
                    <Pressable
                      hitSlop={10}
                      onPress={() => setShowStartSheet(false)}
                      style={{ padding: 4 }}
                    >
                      <Ionicons name="close" size={22} color={colors.textMuted} />
                    </Pressable>
                  </View>

                  <ScrollView
                    style={{ maxHeight: sheetScrollMaxH }}
                    contentContainerStyle={{ paddingBottom: 20, gap: 12 }}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                  >
                    {/* 1. Dual-Arc Interactive Duration & Difficulty Dial */}
                    <DualArcLockDial
                      durationMinutes={durationMinutes}
                      onChangeDurationMinutes={setDurationMinutes}
                      difficulty={difficulty}
                      onChangeDifficulty={setDifficulty}
                      onOpenCustomDuration={() => {
                        setCustomDays(String(Math.floor(durationMinutes / 1440)));
                        setCustomHours(String(Math.floor((durationMinutes % 1440) / 60)));
                        setCustomMins(String(durationMinutes % 60));
                        setSheetPage('custom_duration');
                      }}
                    />

                    {/* 2. 谁拿钥匙 */}
                    <Text style={[styles.sheetSectionTitle, { color: colors.text }]}>
                      {isZh ? '谁拿钥匙' : 'Who Holds the Key'}
                    </Text>
                    <View style={styles.twoCol}>
                      <Pressable
                        onPress={() => setKeyHolder('self')}
                        style={[
                          styles.selectCard,
                          {
                            backgroundColor: keyHolder === 'self' ? colors.primarySoft : colors.surface,
                            borderColor: keyHolder === 'self' ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="lock-closed-outline"
                          size={20}
                          color={keyHolder === 'self' ? colors.primary : colors.textMuted}
                        />
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: keyHolder === 'self' ? colors.primary : colors.text,
                          }}
                        >
                          {isZh ? '自锁' : 'Self Lock'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setKeyHolder('blind_vault')}
                        style={[
                          styles.selectCard,
                          {
                            backgroundColor: keyHolder === 'blind_vault' ? colors.primarySoft : colors.surface,
                            borderColor: keyHolder === 'blind_vault' ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="key-outline"
                          size={20}
                          color={keyHolder === 'blind_vault' ? colors.primary : colors.textMuted}
                        />
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: keyHolder === 'blind_vault' ? colors.primary : colors.text,
                          }}
                        >
                          {isZh ? '盲设密码封存' : 'Blind AES Vault'}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      {keyHolder === 'self'
                        ? isZh
                          ? '钥匙在自己手上，说到就要做到。'
                          : 'Self-managed discipline lock.'
                        : isZh
                          ? `已随机生成实体密码锁码「${blindCode}」，拨好后点上锁将用 AES-256-GCM 加密封存。`
                          : `Generated code ${blindCode} — will be sealed via AES-256-GCM.`}
                    </Text>

                    {keyHolder === 'blind_vault' ? (
                      <View style={[styles.inlineBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                        <TextInput
                          value={blindCode}
                          onChangeText={setBlindCode}
                          placeholder={isZh ? '4~6位密码' : 'Combination'}
                          placeholderTextColor={colors.textMuted}
                          style={[styles.inlineInput, { color: colors.text }]}
                        />
                        <Pressable
                          onPress={() => setBlindCode(randomFourDigitCode())}
                          style={[styles.inlinePillBtn, { backgroundColor: colors.primary }]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                            {isZh ? '随机换一组' : 'Shuffle'}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}

                    {/* 3. 钥匙放哪 */}
                    <Text style={[styles.sheetSectionTitle, { color: colors.text }]}>
                      {isZh ? '钥匙放哪' : 'Where is the Key'}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: -6 }}>
                      {isZh
                        ? '只凭自觉，拍下密码锁盒，或者交给蓝牙锁盒。'
                        : 'Honor system, photo vault, or Bluetooth lock box.'}
                    </Text>

                    <View style={styles.threeCol}>
                      {(
                        [
                          { id: 'none', icon: 'key-outline', label: isZh ? '不用锁盒' : 'None' },
                          { id: 'photo_box', icon: 'camera-outline', label: isZh ? '拍照锁盒' : 'Photo Box' },
                          { id: 'ble_box', icon: 'bluetooth', label: isZh ? '蓝牙锁盒' : 'BLE Box' },
                        ] as const
                      ).map((item) => {
                        const active = keyStorage === item.id;
                        return (
                          <Pressable
                            key={item.id}
                            onPress={() => setKeyStorage(item.id)}
                            style={[
                              styles.selectCard,
                              {
                                backgroundColor: active ? colors.primarySoft : colors.surface,
                                borderColor: active ? colors.primary : colors.border,
                              },
                            ]}
                          >
                            <Ionicons
                              name={item.icon}
                              size={20}
                              color={active ? colors.primary : colors.textMuted}
                            />
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: active ? colors.primary : colors.text,
                              }}
                            >
                              {item.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {/* Photo Lockbox Selector */}
                    {keyStorage === 'photo_box' ? (
                      <Pressable
                        onPress={async () => {
                          const uri = await pickLocalImageDataUri();
                          if (uri) setSealPhotoUri(uri);
                        }}
                        style={[styles.bleBannerCard, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
                      >
                        <Ionicons name="camera-outline" size={20} color={colors.primary} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary, flex: 1 }}>
                          {sealPhotoUri
                            ? isZh
                              ? '已选择锁盒/密码照片（将以 AES-256-GCM 封存）'
                              : 'Photo ready for AES-256-GCM sealing'
                            : isZh
                              ? '点击拍摄 / 选择密码锁盒照片封存'
                              : 'Tap to pick / capture lockbox photo'}
                        </Text>
                      </Pressable>
                    ) : null}

                    {/* Bluetooth LockBox Inline Card (switches sheetPage -> 'ble_connect', NO nested Modal!) */}
                    {keyStorage === 'ble_box' ? (
                      <View
                        style={[
                          styles.bleBannerCard,
                          {
                            backgroundColor: selectedBleDevice ? colors.successSoft : colors.primarySoft,
                            borderColor: selectedBleDevice ? colors.success : colors.primary,
                          },
                        ]}
                      >
                        <Ionicons
                          name="bluetooth"
                          size={20}
                          color={selectedBleDevice ? colors.success : colors.primary}
                        />
                        <View style={{ flex: 1 }}>
                          {selectedBleDevice ? (
                            <>
                              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                                {isZh ? `已绑定：${selectedBleDevice.name}` : `Bound: ${selectedBleDevice.name}`}
                              </Text>
                              <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                                {isZh
                                  ? `电量 ${selectedBleDevice.battery}% · 到期自动下发 ${selectedBleDevice.protocol?.unlockHex ?? '01 06'} 开锁`
                                  : `Battery ${selectedBleDevice.battery}% · Sends ${selectedBleDevice.protocol?.unlockHex ?? '01 06'} on unlock`}
                              </Text>
                            </>
                          ) : (
                            <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
                              {isZh
                                ? '由 App 打开的锁盒。扫描附近的设备，认出是哪家的再绑定。目前支持困兽科技 KS-CB-Trapped、通用 FFE0/FEE7/8AC0 锁盒。'
                                : 'App-opened lockbox. Scan nearby devices to bind (supports Kunshou KS-CB-Trapped & standard BLE boxes).'}
                            </Text>
                          )}
                        </View>
                        <Pressable
                          hitSlop={6}
                          onPress={() => setSheetPage('ble_connect')}
                          style={[
                            styles.connectPillBtn,
                            { backgroundColor: selectedBleDevice ? colors.success : colors.primary },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>
                            {selectedBleDevice ? (isZh ? '更换' : 'Change') : isZh ? '连接锁盒' : 'Connect'}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}

                    {/* 4. 扩展玩法 */}
                    <Text style={[styles.sheetSectionTitle, { color: colors.text, marginTop: 4 }]}>
                      {isZh ? '扩展玩法' : 'Extensions'}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: -6 }}>
                      {isZh ? '只能现在选；开始之后就锁死了。（均纯本地离线运行）' : 'Locked in once started (100% offline).'}
                    </Text>

                    {[
                      {
                        icon: 'star-outline' as const,
                        bg: 'rgba(124, 58, 237, 0.14)',
                        fg: '#7C3AED',
                        title: isZh ? '每日轮盘' : 'Daily Wheel',
                        desc: isZh ? '每天转一次，可能加时也可能减时。' : 'Spin once daily for +/- time.',
                        val: extDailyWheel,
                        set: setExtDailyWheel,
                      },
                      {
                        icon: 'timer-outline' as const,
                        bg: colors.successSoft,
                        fg: colors.success,
                        title: isZh ? '定时查岗' : 'Timed Inspection',
                        desc: isZh ? `每 ${extInspectionHours} 小时拍照确认，漏一次加时 +30 分。` : `Photo check every ${extInspectionHours}h.`,
                        val: extTimedInspection,
                        set: setExtTimedInspection,
                      },
                      {
                        icon: 'water-outline' as const,
                        bg: colors.accentSoft,
                        fg: colors.accent,
                        title: isZh ? '清洁开锁' : 'Hygiene Opening',
                        desc: isZh ? '每天可以短暂开锁清洁 15 分钟。' : 'Short 15m daily hygiene opening.',
                        val: extHygieneOpening,
                        set: setExtHygieneOpening,
                      },
                      {
                        icon: 'eye-off-outline' as const,
                        bg: colors.primarySoft,
                        fg: colors.primary,
                        title: isZh ? '隐藏时间' : 'Hide Time',
                        desc: isZh ? '锁定期间看不到剩余时长。' : 'Hide countdown until ready.',
                        val: hideRemainingTime,
                        set: setHideRemainingTime,
                      },
                      {
                        icon: 'gift-outline' as const,
                        bg: colors.warningSoft,
                        fg: colors.warning,
                        title: isZh ? '任务扭蛋（本地版）' : 'Local Task Gacha',
                        desc: isZh ? '随机抽本地自律任务，完成减时，超时加时。' : 'Offline tasks for time rewards.',
                        val: extTaskGacha,
                        set: setExtTaskGacha,
                      },
                    ].map((ext) => (
                      <View
                        key={ext.title}
                        style={[styles.extOptionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        <View style={[styles.extIconCircle, { backgroundColor: ext.bg }]}>
                          <Ionicons name={ext.icon} size={20} color={ext.fg} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.extTitle, { color: colors.text }]}>{ext.title}</Text>
                          <Text style={[styles.extDesc, { color: colors.textMuted }]}>{ext.desc}</Text>
                        </View>
                        <Switch value={ext.val} onValueChange={ext.set} />
                      </View>
                    ))}

                    {extTimedInspection ? (
                      <View style={styles.chipRow}>
                        {['2', '4', '8', '12'].map((hr) => (
                          <Pressable
                            key={hr}
                            onPress={() => setExtInspectionHours(hr)}
                            style={[
                              styles.sheetChip,
                              {
                                backgroundColor: extInspectionHours === hr ? colors.primary : colors.surfaceAlt,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '700',
                                color: extInspectionHours === hr ? '#FFFFFF' : colors.textSecondary,
                              }}
                            >
                              {isZh ? `每 ${hr} 小时` : `Every ${hr}h`}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}

                    {/* Always-on Monotonic Clock Shield Card */}
                    <View
                      style={[
                        styles.extOptionCard,
                        { backgroundColor: colors.successSoft, borderColor: colors.success },
                      ]}
                    >
                      <View style={[styles.extIconCircle, { backgroundColor: 'rgba(16, 158, 107, 0.18)' }]}>
                        <Ionicons name="shield-checkmark-outline" size={20} color={colors.success} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.extTitle, { color: colors.text }]}>
                          {isZh ? '单调时钟防改时间' : 'Monotonic Clock Anti-Tamper'}
                        </Text>
                        <Text style={[styles.extDesc, { color: colors.textSecondary }]}>
                          {isZh ? '本地 SystemUptime 校验，手动调快系统时间无效。' : 'Blocks device clock manipulation offline.'}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.success }}>ON</Text>
                    </View>
                  </ScrollView>

                  {bleRequiredButMissing ? (
                    <Text style={{ fontSize: 12, color: colors.primary, textAlign: 'center', fontWeight: '600', marginTop: 6 }}>
                      {isZh ? '请先点击上方「连接锁盒」绑定蓝牙锁盒。' : 'Tap Connect above to bind a Bluetooth lock box first.'}
                    </Text>
                  ) : null}

                  <Pressable
                    disabled={creating || bleRequiredButMissing}
                    onPress={() => void handleStartLock()}
                    style={[
                      styles.sheetSubmitBtn,
                      {
                        backgroundColor: colors.primary,
                        opacity: creating || bleRequiredButMissing ? 0.45 : 1,
                      },
                    ]}
                  >
                    <Text style={styles.sheetSubmitText}>{isZh ? '上锁' : 'Lock Now'}</Text>
                  </Pressable>
                </>
              ) : null}

              {/* PAGE 2: CUSTOM DURATION (INLINE — iOS KEYBOARD-SAFE!) */}
              {sheetPage === 'custom_duration' ? (
                <ScrollView
                  style={{ maxHeight: Math.min(420, Math.round(winHeight * 0.46)) }}
                  contentContainerStyle={{ gap: 14, paddingBottom: 8 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.sheetHeaderRow}>
                    <Pressable
                      hitSlop={10}
                      onPress={() => {
                        Keyboard.dismiss();
                        setSheetPage('setup');
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 }}
                    >
                      <Ionicons name="chevron-back" size={20} color={colors.primary} />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primary }}>
                        {isZh ? '返回' : 'Back'}
                      </Text>
                    </Pressable>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={[styles.sheetTitle, { color: colors.text }]}>
                        {isZh ? '自定义初始时长' : 'Custom Duration'}
                      </Text>
                    </View>
                    <Pressable
                      hitSlop={10}
                      onPress={() => Keyboard.dismiss()}
                      style={[styles.kbDonePill, { backgroundColor: colors.primarySoft }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                        {isZh ? '收起键盘' : 'Done'}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Live Preview Banner */}
                  <View style={[styles.customPreviewBox, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
                    <Ionicons name="time-outline" size={16} color={colors.primary} />
                    <Text style={{ fontSize: 14, fontWeight: '800', color: colors.primary }}>
                      {isZh
                        ? `总计：${Number(customDays) || 0} 天 ${Number(customHours) || 0} 小时 ${Number(customMins) || 0} 分钟`
                        : `Total: ${Number(customDays) || 0}d ${Number(customHours) || 0}h ${Number(customMins) || 0}m`}
                    </Text>
                  </View>

                  {/* Quick Presets */}
                  <View style={styles.chipRow}>
                    {[
                      { label: isZh ? '10分钟' : '10m', d: 0, h: 0, m: 10 },
                      { label: isZh ? '30分钟' : '30m', d: 0, h: 0, m: 30 },
                      { label: isZh ? '2小时' : '2h', d: 0, h: 2, m: 0 },
                      { label: isZh ? '12小时' : '12h', d: 0, h: 12, m: 0 },
                      { label: isZh ? '1天' : '1d', d: 1, h: 0, m: 0 },
                      { label: isZh ? '3天' : '3d', d: 3, h: 0, m: 0 },
                      { label: isZh ? '7天' : '7d', d: 7, h: 0, m: 0 },
                      { label: isZh ? '14天' : '14d', d: 14, h: 0, m: 0 },
                      { label: isZh ? '30天' : '30d', d: 30, h: 0, m: 0 },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          Keyboard.dismiss();
                          setCustomDays(String(p.d));
                          setCustomHours(String(p.h));
                          setCustomMins(String(p.m));
                        }}
                        style={[
                          styles.sheetChip,
                          { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                          {p.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {/* Three Numeric Units with pure iOS number-pad + tactile -/+ steppers */}
                  <View style={styles.threeCol}>
                    {(
                      [
                        { unit: 'd' as const, label: isZh ? '天' : 'Days', val: customDays, set: setCustomDays },
                        { unit: 'h' as const, label: isZh ? '小时' : 'Hours', val: customHours, set: setCustomHours },
                        { unit: 'm' as const, label: isZh ? '分钟' : 'Mins', val: customMins, set: setCustomMins },
                      ]
                    ).map((field) => (
                      <View
                        key={field.unit}
                        style={[
                          styles.timeUnitBox,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted }}>
                          {field.label}
                        </Text>
                        <TextInput
                          value={field.val}
                          onChangeText={(v) => field.set(sanitizeDigits(v, 3))}
                          keyboardType="number-pad"
                          inputMode="numeric"
                          returnKeyType="done"
                          selectTextOnFocus
                          maxLength={3}
                          autoCorrect={false}
                          spellCheck={false}
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          onSubmitEditing={() => Keyboard.dismiss()}
                          style={[
                            styles.timeUnitInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: colors.border,
                              color: colors.text,
                            },
                          ]}
                        />
                        <View style={styles.unitStepRow}>
                          <Pressable
                            hitSlop={6}
                            onPress={() => nudgeCustomUnit(field.unit, -1)}
                            style={[styles.unitStepBtn, { backgroundColor: colors.surfaceAlt }]}
                          >
                            <Ionicons name="remove" size={16} color={colors.text} />
                          </Pressable>
                          <Pressable
                            hitSlop={6}
                            onPress={() => nudgeCustomUnit(field.unit, 1)}
                            style={[styles.unitStepBtn, { backgroundColor: colors.primarySoft }]}
                          >
                            <Ionicons name="add" size={16} color={colors.primary} />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>

                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setSheetPage('setup');
                      }}
                      style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleApplyCustomDuration}
                      style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                        {isZh ? '确认时长' : t.common.confirm}
                      </Text>
                    </Pressable>
                  </View>
                </ScrollView>
              ) : null}

              {/* PAGE 3: BLUETOOTH LOCKBOX SCAN & BIND (INLINE — ZERO NESTED iOS MODAL!) */}
              {sheetPage === 'ble_connect' ? (
                <BleConnectPanel
                  selectedDeviceId={selectedBleId}
                  onSelectDevice={(dev) => setSelectedBleId(dev.id)}
                  onBack={() => setSheetPage('setup')}
                  scrollMaxHeight={Math.max(220, sheetScrollMaxH - 130)}
                />
              ) : null}
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>

      {/* Extensions Overview Sheet */}
      <Modal
        visible={showExtensionsPreview}
        transparent
        animationType="slide"
        onRequestClose={() => setShowExtensionsPreview(false)}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: colors.overlayBg }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowExtensionsPreview(false)} />
          <LiquidGlass variant="sheet" intensity={72} style={styles.sheetOuter}>
            <View style={styles.sheetInner}>
              <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
              <View style={styles.sheetHeaderRow}>
                <View style={{ width: 28 }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={[styles.sheetTitle, { color: colors.text }]}>{isZh ? '扩展玩法' : 'Extensions'}</Text>
                  <Text style={[styles.sheetSubtitle, { color: colors.textMuted }]}>
                    {isZh ? '创建上锁时设定；锁起来之后就改不了了。' : 'Configured at lock creation.'}
                  </Text>
                </View>
                <Pressable hitSlop={10} onPress={() => setShowExtensionsPreview(false)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={22} color={colors.textMuted} />
                </Pressable>
              </View>
              <ScrollView
                style={{ maxHeight: sheetScrollMaxH }}
                contentContainerStyle={{ gap: 10, paddingBottom: 16 }}
                keyboardShouldPersistTaps="handled"
              >
                {[
                  { icon: 'star-outline' as const, bg: 'rgba(124,58,237,0.14)', fg: '#7C3AED', title: '每日轮盘', desc: '每天转一次，可能加时也可能减时。', on: activeLock ? Boolean(activeLock.extensions?.dailyWheel.enabled) : extDailyWheel },
                  { icon: 'timer-outline' as const, bg: colors.successSoft, fg: colors.success, title: '定时查岗', desc: '按时拍照确认，漏一次加时。', on: activeLock ? Boolean(activeLock.extensions?.timedInspection.enabled) : extTimedInspection },
                  { icon: 'water-outline' as const, bg: colors.accentSoft, fg: colors.accent, title: '清洁开锁', desc: '每天可以短暂开锁清洁。', on: activeLock ? Boolean(activeLock.extensions?.hygieneOpening.enabled) : extHygieneOpening },
                  { icon: 'eye-off-outline' as const, bg: colors.primarySoft, fg: colors.primary, title: '隐藏时间', desc: '锁定期间看不到剩余时长。', on: activeLock ? activeLock.hideRemainingTime : hideRemainingTime },
                  { icon: 'gift-outline' as const, bg: colors.warningSoft, fg: colors.warning, title: '任务扭蛋（本地版）', desc: '离线抽取自律任务，完成减时，超时加时。', on: activeLock ? Boolean(activeLock.extensions?.taskGacha.enabled) : extTaskGacha },
                  { icon: 'shield-checkmark-outline' as const, bg: colors.successSoft, fg: colors.success, title: '单调时钟防改时间', desc: '本地防调快系统时间绕过倒计时。', on: true },
                ].map((item) => (
                  <View key={item.title} style={[styles.extOptionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={[styles.extIconCircle, { backgroundColor: item.bg }]}>
                      <Ionicons name={item.icon} size={20} color={item.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.extTitle, { color: colors.text }]}>{item.title}</Text>
                      <Text style={[styles.extDesc, { color: colors.textMuted }]}>{item.desc}</Text>
                    </View>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: item.on ? colors.success : colors.textMuted }}>
                      {item.on ? 'ON' : 'OFF'}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          </LiquidGlass>
        </View>
      </Modal>

      {/* Weekly Goal Modal */}
      <Modal visible={showGoalModal} transparent animationType="fade" onRequestClose={() => setShowGoalModal(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShowGoalModal(false);
            }}
          />
          <LiquidGlass variant="card" intensity={72} style={styles.modalGlass}>
            <View style={{ padding: 20, gap: 10 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {isZh ? '设定每周锁定目标（小时）' : 'Weekly Lock Goal (Hours)'}
              </Text>
              <TextInput
                value={goalInput}
                onChangeText={(v) => setGoalInput(sanitizeDigits(v, 3))}
                keyboardType="number-pad"
                inputMode="numeric"
                returnKeyType="done"
                selectTextOnFocus
                maxLength={3}
                autoCorrect={false}
                placeholder="24"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={() => Keyboard.dismiss()}
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowGoalModal(false);
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                >
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    updateSettings({ weeklyGoalHours: Math.max(0, Math.min(168, Number(goalInput) || 0)) });
                    setShowGoalModal(false);
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.common.save}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>

      {/* Check-in / Timed Inspection Modal */}
      <Modal visible={showCheckInModal} transparent animationType="fade" onRequestClose={() => setShowCheckInModal(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShowCheckInModal(false);
            }}
          />
          <LiquidGlass variant="card" intensity={72} style={styles.modalGlass}>
            <View style={{ padding: 20, gap: 10 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {checkInForInspection ? (isZh ? '定时查岗拍照确认' : 'Timed Inspection Photo') : t.lock.checkIn}
              </Text>
              <TextInput
                value={checkInNote}
                onChangeText={setCheckInNote}
                placeholder={t.lock.checkInNotePlaceholder}
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.modalInput, { minHeight: 70, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <Pressable
                onPress={async () => {
                  const uri = await pickLocalImageDataUri();
                  if (uri) setCheckInPhoto(uri);
                }}
                style={[styles.bleBannerCard, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              >
                <Ionicons name="camera-outline" size={18} color={colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  {checkInPhoto ? '✓ ' + t.lock.checkInPickPhoto : t.lock.checkInPickPhoto}
                </Text>
              </Pressable>
              {checkInPhoto ? <Image source={{ uri: checkInPhoto }} style={styles.previewImg} /> : null}
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowCheckInModal(false);
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                >
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    handleCheckInSubmit();
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.lock.checkInSubmit}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>

      {/* Emergency Confirm Modal */}
      <Modal visible={showEmergencyModal} transparent animationType="fade" onRequestClose={() => setShowEmergencyModal(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowEmergencyModal(false)} />
          <LiquidGlass variant="card" intensity={72} style={[styles.modalGlass, { borderColor: colors.danger }]}>
            <View style={{ padding: 20, gap: 10 }}>
              <Ionicons name="warning" size={34} color={colors.danger} style={{ alignSelf: 'center' }} />
              <Text style={[styles.cardTitle, { color: colors.danger, textAlign: 'center' }]}>
                {t.lock.emergencyUnlock}
              </Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center' }}>
                {t.lock.emergencyConfirm}
              </Text>
              <View style={styles.modalActions}>
                <Pressable onPress={() => setShowEmergencyModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
                </Pressable>
                <Pressable onPress={() => void handleEmergencyConfirm()} style={[styles.modalBtn, { backgroundColor: colors.danger }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.common.confirm}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        </View>
      </Modal>

      {/* Revealed Unsealed Secret Modal */}
      <Modal visible={Boolean(revealedModal)} transparent animationType="fade" onRequestClose={() => setRevealedModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRevealedModal(null)} />
          <LiquidGlass variant="card" intensity={72} style={[styles.modalGlass, { borderColor: colors.success }]}>
            <View style={{ padding: 20, gap: 10 }}>
              <Ionicons name="lock-open" size={34} color={colors.success} style={{ alignSelf: 'center' }} />
              <Text style={[styles.cardTitle, { color: colors.text, textAlign: 'center' }]}>
                {t.lock.unsealedTitle}
              </Text>
              <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
                {revealedModal?.title}
              </Text>
              {revealedModal?.isPhoto ? (
                <Image source={{ uri: revealedModal.content }} style={styles.previewImgLarge} resizeMode="contain" />
              ) : (
                <View style={[styles.revealedBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.success }]}>
                  <Text selectable style={[styles.revealedText, { color: colors.text }]}>
                    {revealedModal?.content}
                  </Text>
                </View>
              )}
              {revealedModal?.bleDeviceId ? (
                <Pressable
                  onPress={() => {
                    const id = revealedModal.bleDeviceId;
                    const name = revealedModal.bleDeviceName;
                    setRevealedModal(null);
                    setTimeout(() => {
                      setBleUnlockConsole({
                        mode: 'post_unlock',
                        deviceId: id,
                        deviceName: name,
                      });
                    }, 240);
                  }}
                  style={[styles.sheetSubmitBtn, { backgroundColor: colors.success, marginTop: 4 }]}
                >
                  <Text style={styles.sheetSubmitText}>
                    {isZh ? '连接蓝牙锁盒并手动开锁' : 'Open BLE Unlock Console'}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setRevealedModal(null)}
                style={[styles.sheetSubmitBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.sheetSubmitText}>{t.common.close}</Text>
              </Pressable>
            </View>
          </LiquidGlass>
        </View>
      </Modal>

      {/* Dedicated Bluetooth LockBox Unlock Control Console (Expiry / Hygiene / Post-Unlock) */}
      <BleUnlockControlModal
        visible={Boolean(bleUnlockConsole)}
        mode={bleUnlockConsole?.mode ?? 'post_unlock'}
        boundDeviceId={bleUnlockConsole?.deviceId}
        boundDeviceName={bleUnlockConsole?.deviceName}
        onClose={() => setBleUnlockConsole(null)}
        onFinishSession={
          bleUnlockConsole?.mode === 'session_complete'
            ? handleFinishSessionAfterBleUnlock
            : undefined
        }
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { paddingBottom: 120, maxWidth: 680, width: '100%', alignSelf: 'center' },
  heroWrap: { paddingTop: 12, paddingHorizontal: 18, paddingBottom: 0, position: 'relative' },
  heroHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  heroHeaderTitle: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  circleIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.36)',
  },
  heroToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(10, 32, 72, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    marginTop: 6,
  },
  heroToastText: { color: '#F0F7FF', fontSize: 12, fontWeight: '600', flex: 1 },
  ringsContainer: { alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 5, maxWidth: 128 },
  centerLockCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.26)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMainStatus: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroCountdown: { fontSize: 21, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  heroSubStatus: { fontSize: 11, color: 'rgba(255,255,255,0.88)', textAlign: 'center' },
  frostedCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  frostedIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frostedTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  frostedSub: { fontSize: 11, color: 'rgba(255,255,255,0.86)', marginTop: 2 },
  whiteMiniPill: { backgroundColor: '#FFFFFF', paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999 },
  whiteMiniPillText: { fontSize: 12, fontWeight: '800', color: '#2470EC' },
  heroPrimaryWhiteBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 14,
  },
  heroPrimaryWhiteText: { fontSize: 15, fontWeight: '800', color: '#2470EC' },
  heroActionRow: { flexDirection: 'row', gap: 6, marginTop: 12, marginBottom: 14 },
  heroMiniAction: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 14,
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
  },
  heroMiniActionText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  lowerDeck: { paddingHorizontal: 16, paddingTop: 2, gap: 12 },
  glassCardPad: { padding: 15, gap: 6 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionHeaderTitle: { fontSize: 16, fontWeight: '800' },
  sectionHeaderLink: { fontSize: 13, fontWeight: '700' },
  weeklyInner: { padding: 16 },
  weekRingsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  dayCol: { alignItems: 'center' },
  weeklyTotalText: { fontSize: 18, fontWeight: '800' },
  weeklyGoalSub: { fontSize: 12, marginTop: 3 },
  barChartWrap: { marginTop: 14 },
  barAxisLabel: { fontSize: 10, marginBottom: 6 },
  barChartLine: { flexDirection: 'row', alignItems: 'flex-end', height: 50, borderTopWidth: 1, paddingTop: 6, gap: 8 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barFill: { width: 12, borderRadius: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  extRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  extIconCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  extTitle: { fontSize: 14, fontWeight: '700' },
  extDesc: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  smallPillBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  smallPillBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  hygieneBleBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  gachaActions: { flexDirection: 'row', gap: 8 },
  gachaBtn: { flex: 1, paddingVertical: 9, borderRadius: 11, borderWidth: 1, alignItems: 'center' },
  logItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  logDot: { width: 6, height: 6, borderRadius: 3 },
  logText: { fontSize: 12, flex: 1 },
  logTime: { fontSize: 11, fontVariant: ['tabular-nums'] },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 13, borderWidth: 1, marginBottom: 6 },
  historyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 11, marginTop: 2 },
  pillTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillTagText: { fontSize: 10, fontWeight: '700' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end' },
  sheetOuter: { width: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  sheetInner: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  sheetHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  sheetTitle: { fontSize: 19, fontWeight: '800' },
  sheetSubtitle: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  sheetSectionTitle: { fontSize: 15, fontWeight: '800' },
  twoCol: { flexDirection: 'row', gap: 10 },
  threeCol: { flexDirection: 'row', gap: 8 },
  selectCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  inlineBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 13, borderWidth: 1 },
  inlineInput: { flex: 1, fontSize: 15, fontWeight: '800', letterSpacing: 3, paddingHorizontal: 8 },
  inlinePillBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  bleBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  connectPillBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  extOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sheetChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  sheetSubmitBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  sheetSubmitText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  modalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalGlass: { width: '100%', maxWidth: 380 },
  modalInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  kbDonePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  customPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  timeUnitBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    gap: 8,
  },
  timeUnitInput: {
    width: '100%',
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  unitStepRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 6,
  },
  unitStepBtn: {
    flex: 1,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
  previewImg: { width: '100%', height: 140, borderRadius: 12 },
  previewImgLarge: { width: '100%', height: 220, borderRadius: 12 },
  revealedBox: { borderRadius: 14, borderWidth: 1.5, padding: 16, alignItems: 'center' },
  revealedText: { fontSize: 22, fontWeight: '800', letterSpacing: 2 },
});
