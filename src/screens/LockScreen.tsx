import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { LockMode, SealedBox } from '../core/types';
import { formatCountdown, formatDateTime, pickLocalImageDataUri } from '../core/format';

function buildScallopedCirclePath(cx: number, cy: number, r: number, bumps = 32, amp = 2.6): string {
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

const WEEKDAY_LABELS_ZH = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAY_LABELS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const LockScreen: React.FC = () => {
  const {
    colors,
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
  const connectedDevices = useMemo(() => bleDevices.filter((d) => d.connected), [bleDevices]);
  const lastLock = lockHistory[0] ?? null;

  // Bottom sheet & modals
  const [showStartSheet, setShowStartSheet] = useState(false);
  const [showExtensionsPreview, setShowExtensionsPreview] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(settings.weeklyGoalHours || 24));

  // Create lock state
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<LockMode>('standard');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [minHours, setMinHours] = useState('4');
  const [maxHours, setMaxHours] = useState('16');
  const [hideRemainingTime, setHideRemainingTime] = useState(false);
  const [disallowSubTime, setDisallowSubTime] = useState(true);
  const [allowEmergencyUnlock, setAllowEmergencyUnlock] = useState(true);

  // Offline extension switches (matching screenshots 2 & 3)
  const [extDailyWheel, setExtDailyWheel] = useState(true);
  const [extTimedInspection, setExtTimedInspection] = useState(false);
  const [extInspectionHours, setExtInspectionHours] = useState('4');
  const [extHygieneOpening, setExtHygieneOpening] = useState(true);
  const [extTaskGacha, setExtTaskGacha] = useState(true);

  // Sealed vault & BLE binding
  const [sealKind, setSealKind] = useState<SealedBox['kind']>('combination');
  const [sealValue, setSealValue] = useState('');
  const [sealPhotoUri, setSealPhotoUri] = useState<string | null>(null);
  const [selectedBleId, setSelectedBleId] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  // Active lock modals & toast
  const [toast, setToast] = useState<string | null>(null);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInForInspection, setCheckInForInspection] = useState(false);
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInPhoto, setCheckInPhoto] = useState<string | null>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [revealedModal, setRevealedModal] = useState<{ title: string; content: string; isPhoto: boolean } | null>(null);

  const scallopedPath = useMemo(() => buildScallopedCirclePath(125, 125, 86, 36, 2.2), []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const handleOpenCreator = () => {
    // Auto-select KS-CB-Trapped if connected
    const ks = connectedDevices.find((d) => d.name.toLowerCase().includes('ks-cb-trapped'));
    if (ks && !selectedBleId) {
      setSelectedBleId(ks.id);
    }
    setShowStartSheet(true);
  };

  const handleStartLock = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const durMin = Math.max(1, Number(durationMinutes) || 60);
      const minM = Math.max(1, Math.round((Number(minHours) || 2) * 60));
      const maxM = Math.max(minM, Math.round((Number(maxHours) || 12) * 60));
      const sealedRaw = sealKind === 'photo' ? sealPhotoUri ?? '' : sealValue.trim();

      await startLockSession({
        title: title.trim() || (isZh ? '本地自律锁定' : 'Local Focus Lock'),
        mode,
        durationMinutes: durMin,
        minMinutes: minM,
        maxMinutes: maxM,
        hideRemainingTime,
        disallowSubTime,
        allowEmergencyUnlock,
        extensions: {
          dailyWheel: extDailyWheel,
          timedInspection: extTimedInspection,
          inspectionIntervalHours: Math.max(1, Number(extInspectionHours) || 4),
          hygieneOpening: extHygieneOpening,
          hygieneAllowanceMinutes: 15,
          taskGacha: extTaskGacha,
        },
        sealedContent: sealedRaw
          ? {
              kind: sealKind,
              label:
                sealKind === 'combination'
                  ? t.lock.sealedKindCombo
                  : sealKind === 'photo'
                    ? t.lock.sealedKindPhoto
                    : t.lock.sealedKindNote,
              value: sealedRaw,
            }
          : undefined,
        boundBleDeviceId: selectedBleId,
      });

      setShowStartSheet(false);
      setTitle('');
      setSealValue('');
      setSealPhotoUri(null);
      showToast(isZh ? '已上锁 · 本地单调时钟防篡改护航已开启' : 'Locked · Monotonic clock guard active');
    } finally {
      setCreating(false);
    }
  };

  const handleCompleteUnlock = async () => {
    const wasPhoto = activeLock?.sealedBox?.kind === 'photo';
    const sessionTitle = activeLock?.title ?? t.lock.unsealedTitle;
    const boundName = activeLock?.boundBleDeviceName;
    const revealed = await completeAndUnsealLock();
    if (boundName) {
      showToast(
        isZh
          ? `已向「${boundName}」发送开锁指令 (01 06)，请在约 6 秒自动回锁前开盒`
          : `Sent unlock command (01 06) to ${boundName} — open before auto-relock`
      );
    }
    if (revealed) {
      setRevealedModal({
        title: sessionTitle,
        content: revealed,
        isPhoto: Boolean(wasPhoto || revealed.startsWith('data:image')),
      });
    } else if (!boundName) {
      showToast(isZh ? '单调时钟校验通过，解锁完成' : 'Monotonic clock verified — unlocked');
    }
  };

  const handleEmergencyConfirm = async () => {
    setShowEmergencyModal(false);
    const wasPhoto = activeLock?.sealedBox?.kind === 'photo';
    const sessionTitle = activeLock?.title ?? t.lock.unsealedTitle;
    const revealed = await emergencyBreakLock();
    if (revealed) {
      setRevealedModal({
        title: `${sessionTitle} (${t.lock.emergencyUnlock})`,
        content: revealed,
        isPhoto: Boolean(wasPhoto || revealed.startsWith('data:image')),
      });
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

  const handleSaveGoal = () => {
    const hrs = Math.max(0, Math.min(168, Number(goalInput) || 0));
    updateSettings({ weeklyGoalHours: hrs });
    setShowGoalModal(false);
  };

  // Hero progress math (using anti-tamper protected remaining ms!)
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
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
    >
      {/* ================= WARM COCOA HERO SECTION (MATCHING SCREENSHOT 1) ================= */}
      <View style={[styles.heroWrap, { backgroundColor: colors.heroBg }]}>
        {/* Top Navigation Row */}
        <View style={styles.heroHeader}>
          <Pressable
            onPress={() => {
              const res = simulateClockTamperCheck();
              showToast(res.message);
            }}
            style={[styles.circleIconBtn, { backgroundColor: colors.heroGlass }]}
          >
            <Ionicons
              name={activeLock?.clockGuard?.tampered ? 'warning-outline' : 'shield-checkmark-outline'}
              size={18}
              color="#FFFFFF"
            />
          </Pressable>

          <Text style={styles.heroHeaderTitle}>{isZh ? '锁定时长' : 'Lock Timer'}</Text>

          <Pressable
            onPress={() => setShowExtensionsPreview(true)}
            style={[styles.circleIconBtn, { backgroundColor: colors.heroGlass }]}
          >
            <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        {toast ? (
          <View style={styles.heroToast}>
            <Ionicons name="sparkles" size={14} color="#F7DEC7" />
            <Text style={styles.heroToastText}>{toast}</Text>
          </View>
        ) : null}

        {/* Concentric Translucent Rings + Lock Emblem / Countdown */}
        <View style={styles.ringsContainer}>
          <Svg width={250} height={250} viewBox="0 0 250 250">
            {/* Outer soft halo */}
            <Circle cx={125} cy={125} r={120} fill="rgba(255,255,255,0.06)" />
            <Circle cx={125} cy={125} r={104} fill="rgba(255,255,255,0.07)" />
            {/* Scalloped ring matching reference screenshot */}
            <Path d={scallopedPath} fill="rgba(255,255,255,0.18)" />
            {/* Inner cocoa disk */}
            <Circle cx={125} cy={125} r={67} fill="#967058" />
            {/* Active progress ring overlay */}
            {activeLock ? (
              <Circle
                cx={125}
                cy={125}
                r={progressRadius}
                stroke={
                  activeLock.status === 'ready_to_unlock'
                    ? '#7BE3B0'
                    : activeLock.clockGuard?.tampered
                      ? '#FF8A8A'
                      : '#FFF4E8'
                }
                strokeWidth={5}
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

          {/* Center Emblem & Text */}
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
                          ? '已拦截系统时间篡改'
                          : 'Clock Tamper Blocked'
                        : activeLock.hideRemainingTime
                          ? isZh
                            ? '隐藏时间模式'
                            : 'Hidden Time Mode'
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
                      : `Unlocked ${formatReadableDuration(sinceLastUnlockMs, false)} ago`
                    : isZh
                      ? '纯本地离线 · 单调时钟防改时间'
                      : '100% Offline · Monotonic Clock Guard'}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Frosted Glass Bar inside Hero ("上一把锁" when idle, or Sealed/BLE bar when locked) */}
        {activeLock ? (
          <View style={[styles.frostedCard, { backgroundColor: colors.heroGlass }]}>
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
                  ? `${activeLock.boundBleDeviceName} (${isZh ? '锁期拦截中' : 'Protected'})`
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
                    : `Verified elapsed ${formatReadableDuration(activeLock.clockGuard?.verifiedElapsedMs ?? 0, false)}`}
              </Text>
            </View>
            {activeLock.sealedBox ? (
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
        ) : lastLock ? (
          <View style={[styles.frostedCard, { backgroundColor: colors.heroGlass }]}>
            <View style={styles.frostedIconBox}>
              <Ionicons name="lock-closed-outline" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.frostedTitle}>{isZh ? '上一把锁' : 'Last Lock'}</Text>
              <Text style={styles.frostedSub}>
                {isZh
                  ? `锁了 ${formatReadableDuration(lastLockDurMs, true)}`
                  : `Locked ${formatReadableDuration(lastLockDurMs, false)}`}
              </Text>
            </View>
            <Pressable
              onPress={() => void handleRecordLastLockToJournal()}
              style={styles.whiteMiniPill}
            >
              <Text style={styles.whiteMiniPillText}>{isZh ? '记到日记' : 'Save Note'}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Primary White Pill CTA Button (matching "开始上锁" in screenshot 1) */}
        {!activeLock ? (
          <Pressable onPress={handleOpenCreator} style={styles.heroPrimaryWhiteBtn}>
            <Text style={styles.heroPrimaryWhiteText}>{isZh ? '开始上锁' : 'Start Lock'}</Text>
          </Pressable>
        ) : activeLock.status === 'ready_to_unlock' ? (
          <Pressable
            onPress={() => void handleCompleteUnlock()}
            style={[styles.heroPrimaryWhiteBtn, { backgroundColor: '#E5FAEE' }]}
          >
            <Text style={[styles.heroPrimaryWhiteText, { color: '#1B6B46' }]}>
              {t.lock.unsealAndUnlock}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.heroActionRow}>
            <Pressable
              onPress={() => adjustLockMinutes(30)}
              style={[styles.heroMiniAction, { backgroundColor: colors.heroGlass }]}
            >
              <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>+30分</Text>
            </Pressable>
            <Pressable
              disabled={activeLock.disallowSubTime}
              onPress={() => adjustLockMinutes(-15)}
              style={[
                styles.heroMiniAction,
                { backgroundColor: colors.heroGlass, opacity: activeLock.disallowSubTime ? 0.35 : 1 },
              ]}
            >
              <Ionicons name="remove-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>-15分</Text>
            </Pressable>
            <Pressable
              onPress={toggleFreezeLock}
              style={[styles.heroMiniAction, { backgroundColor: colors.heroGlass }]}
            >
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
              style={[styles.heroMiniAction, { backgroundColor: colors.heroGlass }]}
            >
              <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroMiniActionText}>{isZh ? '打卡' : 'Photo'}</Text>
            </Pressable>
            {activeLock.allowEmergencyUnlock ? (
              <Pressable
                onPress={() => setShowEmergencyModal(true)}
                style={[styles.heroMiniAction, { backgroundColor: 'rgba(185, 59, 59, 0.45)' }]}
              >
                <Ionicons name="warning-outline" size={16} color="#FFD5D5" />
                <Text style={[styles.heroMiniActionText, { color: '#FFD5D5' }]}>
                  {isZh ? '破封' : 'Break'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {/* Curved Transition Arch into Dark Lower Deck */}
        <View style={styles.archWrap} pointerEvents="none">
          <Svg width="100%" height={34} viewBox="0 0 400 34" preserveAspectRatio="none">
            <Path d="M0,34 Q200,-12 400,34 L400,34 L0,34 Z" fill={colors.bg} />
          </Svg>
        </View>
      </View>

      {/* ================= DARK OBSIDIAN LOWER DECK ================= */}
      <View style={styles.lowerDeck}>
        {/* Active Hygiene Opening Countdown Banner */}
        {activeLock && activeHygieneUntil ? (
          <View style={[styles.darkCard, { backgroundColor: '#1E1510', borderColor: '#C98C66' }]}>
            <View style={styles.extRow}>
              <View style={[styles.extIconCircle, { backgroundColor: '#352218' }]}>
                <Ionicons name="water-outline" size={20} color="#D89A72" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.extTitle, { color: colors.text }]}>
                  {isZh ? '清洁开锁进行中' : 'Hygiene Opening Active'}
                </Text>
                <Text style={[styles.extDesc, { color: hygieneRemainingMs < 0 ? colors.danger : colors.accent }]}>
                  {hygieneRemainingMs >= 0
                    ? isZh
                      ? `剩余归位时间：${formatCountdown(hygieneRemainingMs)}`
                      : `Return within ${formatCountdown(hygieneRemainingMs)}`
                    : isZh
                      ? `已超时！归位将自动加时 +${activeLock.extensions?.hygieneOpening.penaltyMinutes ?? 30} 分钟`
                      : 'Overtime! Returning now will apply penalty.'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  const r = finishHygieneOpening();
                  showToast(
                    r.latePenaltyMinutes > 0
                      ? isZh
                        ? `超时归位，已自动加时 +${r.latePenaltyMinutes} 分钟`
                        : `Late return: +${r.latePenaltyMinutes}m penalty`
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
          </View>
        ) : null}

        {/* Active Offline Extensions Controls (when locked) */}
        {activeLock?.extensions ? (
          <View style={{ gap: 10 }}>
            {/* 每日轮盘 */}
            {activeLock.extensions.dailyWheel.enabled ? (
              <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.extRow}>
                  <View style={[styles.extIconCircle, { backgroundColor: '#2E1A4D' }]}>
                    <Ionicons name="star-outline" size={20} color="#B488FF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.extTitle, { color: colors.text }]}>
                      {isZh ? '每日轮盘' : 'Daily Wheel'}
                    </Text>
                    <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                      {isZh
                        ? `每天转一次，可能加时也可能减时（已转 ${activeLock.extensions.dailyWheel.spinCount} 次）`
                        : `Spin once daily for +/- time (${activeLock.extensions.dailyWheel.spinCount} spun)`}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      const res = runLockRoulette();
                      showToast(res.label);
                    }}
                    style={[styles.smallPillBtn, { backgroundColor: '#4E2D87' }]}
                  >
                    <Text style={styles.smallPillBtnText}>{isZh ? '转一次' : 'Spin'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* 定时查岗 */}
            {activeLock.extensions.timedInspection.enabled ? (
              <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.extRow}>
                  <View style={[styles.extIconCircle, { backgroundColor: '#222B16' }]}>
                    <Ionicons name="timer-outline" size={20} color="#9CC355" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.extTitle, { color: colors.text }]}>
                      {isZh ? '定时查岗' : 'Timed Inspection'}
                    </Text>
                    <Text style={[styles.extDesc, { color: colors.textMuted }]}>
                      {nextInspectionDue
                        ? isZh
                          ? `下次查岗 ${formatCountdown(Math.max(0, nextInspectionDue - nowMs))} · 通过 ${activeLock.extensions.timedInspection.passedCount} / 漏 ${activeLock.extensions.timedInspection.missedCount}`
                          : `Next due in ${formatCountdown(Math.max(0, nextInspectionDue - nowMs))}`
                        : isZh
                          ? '按时拍照确认，漏一次自动加时'
                          : 'Photo check-in required on schedule'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setCheckInForInspection(true);
                      setShowCheckInModal(true);
                    }}
                    style={[styles.smallPillBtn, { backgroundColor: '#3B4F22' }]}
                  >
                    <Text style={styles.smallPillBtnText}>{isZh ? '拍照查岗' : 'Verify'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* 清洁开锁 */}
            {activeLock.extensions.hygieneOpening.enabled && !activeHygieneUntil ? (
              <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.extRow}>
                  <View style={[styles.extIconCircle, { backgroundColor: '#2D1D16' }]}>
                    <Ionicons name="water-outline" size={20} color="#C98C66" />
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
                      const res = await startHygieneOpening();
                      showToast(res.message);
                    }}
                    style={[styles.smallPillBtn, { backgroundColor: '#694632' }]}
                  >
                    <Text style={styles.smallPillBtnText}>{isZh ? '申请清洁' : 'Open'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* 本地任务扭蛋 */}
            {activeLock.extensions.taskGacha.enabled ? (
              <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.extRow}>
                  <View style={[styles.extIconCircle, { backgroundColor: '#332211' }]}>
                    <Ionicons name="gift-outline" size={20} color="#E0A33F" />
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
                          : `Draw local tasks for time rewards (${activeLock.extensions.taskGacha.completedCount} done)`}
                    </Text>
                  </View>
                  {!activeTask ? (
                    <Pressable
                      onPress={() => {
                        const task = drawLocalGachaTask();
                        if (task) showToast(`${isZh ? '抽到任务：' : 'Task: '}${task.title}`);
                      }}
                      style={[styles.smallPillBtn, { backgroundColor: '#7B541B' }]}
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
            ) : null}
          </View>
        ) : null}

        {/* ================= WEEKLY LOCKING SECTION (MATCHING SCREENSHOT 1) ================= */}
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

        <View style={[styles.weeklyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* 7 Weekday Rings */}
          <View style={styles.weekRingsRow}>
            {weeklyStats.dayMinutes.map((mins, idx) => {
              const isToday = idx === weeklyStats.todayIdx;
              const pct = Math.min(1, mins / Math.max(60, (weeklyStats.goalHours || 14) * 60 / 7));
              const r = 14;
              const c = 2 * Math.PI * r;
              return (
                <View key={idx} style={styles.dayCol}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: isToday ? '700' : '500',
                      color: isToday ? colors.primary : colors.textMuted,
                      marginBottom: 6,
                    }}
                  >
                    {weekdayLabels[idx]}
                  </Text>
                  <Svg width={36} height={36} viewBox="0 0 36 36">
                    <Circle
                      cx={18}
                      cy={18}
                      r={r}
                      fill={isToday ? 'rgba(146, 98, 71, 0.25)' : 'transparent'}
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
                : `Goal ${weeklyStats.goalHours}h · ${Math.min(100, Math.round((weeklyStats.totalHours / weeklyStats.goalHours) * 100))}% reached`
              : isZh
                ? '尚未设置目标'
                : 'No goal set yet'}
          </Text>

          {/* Subtle daily bar chart */}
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
                        {
                          height: h,
                          backgroundColor: mins > 0 ? colors.primary : colors.surfaceAlt,
                        },
                      ]}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Active Lock Audit Log & Check-ins */}
        {activeLock ? (
          <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 8 }]}>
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
        ) : null}

        {/* Lock History */}
        <View style={[styles.darkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 8 }]}>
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
                  {item.unsealedPreview && !item.unsealedPreview.startsWith('data:image') ? (
                    <Text style={[styles.monoSmall, { color: colors.primary, marginTop: 4 }]}>
                      {t.lock.unsealedTitle}: {item.unsealedPreview}
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => deleteLockHistoryItem(item.id)} style={{ padding: 6 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                </Pressable>
              </View>
            ))
          )}
        </View>
      </View>

      {/* ================= BOTTOM SHEET: 开始上锁 + 扩展玩法 (MATCHING SCREENSHOT 3) ================= */}
      <Modal visible={showStartSheet} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetContainer, { backgroundColor: '#100D0B', borderColor: '#27201C' }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <View style={{ width: 28 }} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={styles.sheetTitle}>{isZh ? '开始上锁' : 'Start Lock'}</Text>
                <Text style={styles.sheetSubtitle}>
                  {isZh
                    ? '时长和难度先定下来，锁上之后就改不了了。'
                    : 'Choose duration and extensions before locking.'}
                </Text>
              </View>
              <Pressable onPress={() => setShowStartSheet(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color="#8F7D70" />
              </Pressable>
            </View>

            <ScrollView style={styles.sheetScroll} contentContainerStyle={{ paddingBottom: 20, gap: 10 }}>
              {/* Duration & Mode */}
              <Text style={styles.sheetSectionTitle}>{isZh ? '锁定时长与模式' : 'Duration & Mode'}</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={isZh ? '锁的名称（如：自律专注 / 锁盒 24h）' : 'Session title'}
                placeholderTextColor="#7A6B60"
                style={styles.sheetInput}
              />

              <View style={styles.chipRow}>
                {(
                  [
                    { id: 'standard', label: isZh ? '固定时长' : 'Fixed' },
                    { id: 'random_hidden', label: isZh ? '随机区间' : 'Random Range' },
                    { id: 'strict_sealed', label: isZh ? '严格模式' : 'Strict' },
                  ] as const
                ).map((m) => {
                  const sel = mode === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setMode(m.id);
                        if (m.id === 'random_hidden') setHideRemainingTime(true);
                        if (m.id === 'strict_sealed') setDisallowSubTime(true);
                      }}
                      style={[
                        styles.sheetChip,
                        { backgroundColor: sel ? '#9A7055' : '#1B1512', borderColor: sel ? '#C99572' : '#2C231E' },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: sel ? '#FFFFFF' : '#C8B6A8' }}>
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {mode === 'random_hidden' ? (
                <View style={styles.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetMiniLbl}>{t.lock.minHours}</Text>
                    <TextInput
                      value={minHours}
                      onChangeText={(v) => setMinHours(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      style={styles.sheetInput}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetMiniLbl}>{t.lock.maxHours}</Text>
                    <TextInput
                      value={maxHours}
                      onChangeText={(v) => setMaxHours(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      style={styles.sheetInput}
                    />
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.chipRow}>
                    {[
                      { label: isZh ? '1分演示' : '1m Demo', val: '1' },
                      { label: '30m', val: '30' },
                      { label: '2h', val: '120' },
                      { label: '12h', val: '720' },
                      { label: '24h', val: '1440' },
                    ].map((p) => {
                      const sel = durationMinutes === p.val;
                      return (
                        <Pressable
                          key={p.val}
                          onPress={() => setDurationMinutes(p.val)}
                          style={[
                            styles.sheetChip,
                            { backgroundColor: sel ? '#9A7055' : '#1B1512', borderColor: sel ? '#C99572' : '#2C231E' },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: sel ? '#FFFFFF' : '#C8B6A8' }}>
                            {p.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={durationMinutes}
                    onChangeText={(v) => setDurationMinutes(v.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                    placeholder={isZh ? '自定义分钟数' : 'Custom minutes'}
                    placeholderTextColor="#7A6B60"
                    style={styles.sheetInput}
                  />
                </>
              )}

              {/* 扩展玩法 Section (EXACT visual layout of screenshot 3) */}
              <Text style={[styles.sheetSectionTitle, { marginTop: 4 }]}>
                {isZh ? '扩展玩法' : 'Extensions'}
              </Text>
              <Text style={styles.sheetSectionSub}>
                {isZh ? '只能现在选；开始之后就锁死了。（均 100% 本地离线运行）' : 'Locked in once started (100% offline).'}
              </Text>

              {/* 1. 每日轮盘 */}
              <View style={styles.extOptionCard}>
                <View style={[styles.extIconCircle, { backgroundColor: '#2F1B52' }]}>
                  <Ionicons name="star-outline" size={20} color="#B488FF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '每日轮盘' : 'Daily Wheel'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? '每天转一次，可能加时也可能减时。' : 'Spin once a day for random time adjustment.'}
                  </Text>
                </View>
                <Switch value={extDailyWheel} onValueChange={setExtDailyWheel} />
              </View>

              {/* 2. 定时查岗 */}
              <View style={styles.extOptionCard}>
                <View style={[styles.extIconCircle, { backgroundColor: '#222B16' }]}>
                  <Ionicons name="timer-outline" size={20} color="#9CC355" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '定时查岗' : 'Timed Inspection'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? `每 ${extInspectionHours} 小时拍照确认，漏一次加时 +30 分。` : `Photo check every ${extInspectionHours}h; +30m if missed.`}
                  </Text>
                </View>
                <Switch value={extTimedInspection} onValueChange={setExtTimedInspection} />
              </View>
              {extTimedInspection ? (
                <View style={styles.chipRow}>
                  {['2', '4', '8', '12'].map((hr) => (
                    <Pressable
                      key={hr}
                      onPress={() => setExtInspectionHours(hr)}
                      style={[
                        styles.sheetChip,
                        { backgroundColor: extInspectionHours === hr ? '#3B4F22' : '#1B1512', borderColor: '#2C231E' },
                      ]}
                    >
                      <Text style={{ fontSize: 11, color: '#D7E8B6', fontWeight: '700' }}>
                        {isZh ? `每 ${hr} 小时` : `Every ${hr}h`}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {/* 3. 清洁开锁 */}
              <View style={styles.extOptionCard}>
                <View style={[styles.extIconCircle, { backgroundColor: '#2D1D16' }]}>
                  <Ionicons name="water-outline" size={20} color="#C98C66" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '清洁开锁' : 'Hygiene Opening'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? '每天可以短暂开锁清洁 15 分钟（联动锁盒）。' : 'Allow 1 short 15m hygiene opening per day.'}
                  </Text>
                </View>
                <Switch value={extHygieneOpening} onValueChange={setExtHygieneOpening} />
              </View>

              {/* 4. 隐藏时间 */}
              <View style={styles.extOptionCard}>
                <View style={[styles.extIconCircle, { backgroundColor: '#2D1C13' }]}>
                  <Ionicons name="eye-off-outline" size={20} color="#CC8558" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '隐藏时间' : 'Hide Remaining Time'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? '锁定期间看不到剩余时长。' : 'Hide countdown until lock expires.'}
                  </Text>
                </View>
                <Switch value={hideRemainingTime} onValueChange={setHideRemainingTime} />
              </View>

              {/* 5. 本地任务扭蛋 */}
              <View style={styles.extOptionCard}>
                <View style={[styles.extIconCircle, { backgroundColor: '#332211' }]}>
                  <Ionicons name="gift-outline" size={20} color="#E0A33F" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '任务扭蛋（本地版）' : 'Local Task Gacha'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? '随机抽本地自律任务，完成减时，没完成加时。' : 'Draw offline tasks: complete to reduce time, fail adds time.'}
                  </Text>
                </View>
                <Switch value={extTaskGacha} onValueChange={setExtTaskGacha} />
              </View>

              {/* 6. 单调时钟防改时间（始终开启） */}
              <View style={[styles.extOptionCard, { borderColor: '#3C5947' }]}>
                <View style={[styles.extIconCircle, { backgroundColor: '#163024' }]}>
                  <Ionicons name="shield-checkmark-outline" size={20} color="#62CE9B" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extCardTitle}>{isZh ? '单调时钟防改时间' : 'Monotonic Clock Anti-Tamper'}</Text>
                  <Text style={styles.extCardDesc}>
                    {isZh ? '本地 SystemUptime 单调校验，调快系统时间无效。' : 'Offline monotonic uptime verification blocks clock jumps.'}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#62CE9B' }}>
                  {isZh ? '已开启' : 'ON'}
                </Text>
              </View>

              {/* Optional Sealed Vault + BLE Binding */}
              <Text style={[styles.sheetSectionTitle, { marginTop: 6 }]}>
                {isZh ? '密码箱封印 & 蓝牙锁盒联动（可选）' : 'Sealed Vault & BLE LockBox (Optional)'}
              </Text>
              <View style={styles.chipRow}>
                {(
                  [
                    { id: 'combination', label: t.lock.sealedKindCombo },
                    { id: 'note', label: t.lock.sealedKindNote },
                    { id: 'photo', label: t.lock.sealedKindPhoto },
                  ] as const
                ).map((k) => {
                  const sel = sealKind === k.id;
                  return (
                    <Pressable
                      key={k.id}
                      onPress={() => setSealKind(k.id)}
                      style={[
                        styles.sheetChip,
                        { backgroundColor: sel ? '#9A7055' : '#1B1512', borderColor: sel ? '#C99572' : '#2C231E' },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: sel ? '#FFFFFF' : '#C8B6A8' }}>
                        {k.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {sealKind === 'photo' ? (
                <Pressable
                  onPress={async () => {
                    const uri = await pickLocalImageDataUri();
                    if (uri) setSealPhotoUri(uri);
                  }}
                  style={styles.sheetPhotoBtn}
                >
                  <Ionicons name="image-outline" size={16} color="#D8A684" />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#D8A684' }}>
                    {sealPhotoUri ? t.lock.sealPhotoSelected : t.lock.pickSealPhoto}
                  </Text>
                </Pressable>
              ) : (
                <TextInput
                  value={sealValue}
                  onChangeText={setSealValue}
                  placeholder={t.lock.sealedPlaceholder}
                  placeholderTextColor="#7A6B60"
                  secureTextEntry={sealKind === 'combination'}
                  style={styles.sheetInput}
                />
              )}

              {connectedDevices.length > 0 ? (
                <View style={styles.chipRow}>
                  <Pressable
                    onPress={() => setSelectedBleId(undefined)}
                    style={[
                      styles.sheetChip,
                      { backgroundColor: !selectedBleId ? '#9A7055' : '#1B1512', borderColor: '#2C231E' },
                    ]}
                  >
                    <Text style={{ fontSize: 11, color: '#FFFFFF' }}>{isZh ? '不绑定锁盒' : 'No BLE'}</Text>
                  </Pressable>
                  {connectedDevices.map((d) => {
                    const sel = selectedBleId === d.id;
                    return (
                      <Pressable
                        key={d.id}
                        onPress={() => setSelectedBleId(d.id)}
                        style={[
                          styles.sheetChip,
                          { backgroundColor: sel ? '#9A7055' : '#1B1512', borderColor: sel ? '#C99572' : '#2C231E' },
                        ]}
                      >
                        <Text style={{ fontSize: 11, color: '#FFFFFF', fontWeight: '700' }}>
                          {d.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.switchRow}>
                <Text style={{ fontSize: 12, color: '#C8B6A8' }}>{t.lock.disallowSubToggle}</Text>
                <Switch value={disallowSubTime} onValueChange={setDisallowSubTime} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ fontSize: 12, color: '#C8B6A8' }}>{t.lock.allowEmergencyToggle}</Text>
                <Switch value={allowEmergencyUnlock} onValueChange={setAllowEmergencyUnlock} />
              </View>
            </ScrollView>

            {/* Full-width Warm Cocoa Submit Button ("上锁" matching screenshot 3) */}
            <Pressable
              disabled={creating}
              onPress={() => void handleStartLock()}
              style={styles.sheetSubmitBtn}
            >
              <Text style={styles.sheetSubmitText}>{isZh ? '上锁' : 'Lock Now'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ================= EXTENSIONS OVERVIEW SHEET (MATCHING SCREENSHOT 2) ================= */}
      <Modal visible={showExtensionsPreview} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetContainer, { backgroundColor: '#100D0B', borderColor: '#27201C' }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <View style={{ width: 28 }} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={styles.sheetTitle}>{isZh ? '扩展玩法' : 'Extensions'}</Text>
                <Text style={styles.sheetSubtitle}>
                  {isZh ? '创建上锁时设定；锁起来之后就改不了了。' : 'Configured at lock creation; immutable while locked.'}
                </Text>
              </View>
              <Pressable onPress={() => setShowExtensionsPreview(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color="#8F7D70" />
              </Pressable>
            </View>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
              {[
                {
                  icon: 'star-outline' as const,
                  bg: '#2F1B52',
                  fg: '#B488FF',
                  title: isZh ? '每日轮盘' : 'Daily Wheel',
                  desc: isZh ? '每天转一次，可能加时也可能减时。' : 'Spin once daily for +/- time.',
                  active: activeLock ? Boolean(activeLock.extensions?.dailyWheel.enabled) : extDailyWheel,
                },
                {
                  icon: 'timer-outline' as const,
                  bg: '#222B16',
                  fg: '#9CC355',
                  title: isZh ? '定时查岗' : 'Timed Inspection',
                  desc: isZh ? '按时拍照确认，漏一次加时。' : 'Photo check on schedule; penalty if missed.',
                  active: activeLock ? Boolean(activeLock.extensions?.timedInspection.enabled) : extTimedInspection,
                },
                {
                  icon: 'water-outline' as const,
                  bg: '#2D1D16',
                  fg: '#C98C66',
                  title: isZh ? '清洁开锁' : 'Hygiene Opening',
                  desc: isZh ? '每天可以短暂开锁清洁。' : 'Short daily hygiene opening.',
                  active: activeLock ? Boolean(activeLock.extensions?.hygieneOpening.enabled) : extHygieneOpening,
                },
                {
                  icon: 'eye-off-outline' as const,
                  bg: '#2D1C13',
                  fg: '#CC8558',
                  title: isZh ? '隐藏时间' : 'Hide Time',
                  desc: isZh ? '锁定期间看不到剩余时长。' : 'Countdown hidden until ready.',
                  active: activeLock ? activeLock.hideRemainingTime : hideRemainingTime,
                },
                {
                  icon: 'gift-outline' as const,
                  bg: '#332211',
                  fg: '#E0A33F',
                  title: isZh ? '任务扭蛋（本地版）' : 'Local Task Gacha',
                  desc: isZh ? '离线抽取自律任务，完成减时，超时加时。' : 'Draw offline tasks for time rewards/penalties.',
                  active: activeLock ? Boolean(activeLock.extensions?.taskGacha.enabled) : extTaskGacha,
                },
                {
                  icon: 'shield-checkmark-outline' as const,
                  bg: '#163024',
                  fg: '#62CE9B',
                  title: isZh ? '单调时钟防改时间' : 'Monotonic Clock Guard',
                  desc: isZh ? '本地防手动调快系统时间绕过倒计时。' : 'Prevents system clock tampering offline.',
                  active: true,
                },
              ].map((item) => (
                <View key={item.title} style={styles.extOptionCard}>
                  <View style={[styles.extIconCircle, { backgroundColor: item.bg }]}>
                    <Ionicons name={item.icon} size={20} color={item.fg} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.extCardTitle}>{item.title}</Text>
                    <Text style={styles.extCardDesc}>{item.desc}</Text>
                  </View>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: item.active ? '#62CE9B' : '#6A5B50' }}>
                    {item.active ? (isZh ? '启用' : 'ON') : isZh ? '关闭' : 'OFF'}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Weekly Goal Modal */}
      <Modal visible={showGoalModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 8 }]}>
              {isZh ? '设定每周锁定目标（小时）' : 'Weekly Lock Goal (Hours)'}
            </Text>
            <TextInput
              value={goalInput}
              onChangeText={(v) => setGoalInput(v.replace(/[^0-9]/g, ''))}
              keyboardType="numeric"
              placeholder="24"
              placeholderTextColor={colors.textMuted}
              style={styles.sheetInput}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowGoalModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
              </Pressable>
              <Pressable onPress={handleSaveGoal} style={[styles.modalBtn, { backgroundColor: colors.primary }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.common.save}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Check-in / Timed Inspection Modal */}
      <Modal visible={showCheckInModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>
              {checkInForInspection ? (isZh ? '定时查岗拍照确认' : 'Timed Inspection Photo') : t.lock.checkIn}
            </Text>
            <TextInput
              value={checkInNote}
              onChangeText={setCheckInNote}
              placeholder={t.lock.checkInNotePlaceholder}
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.sheetInput, { minHeight: 70 }]}
            />
            <Pressable
              onPress={async () => {
                const uri = await pickLocalImageDataUri();
                if (uri) setCheckInPhoto(uri);
              }}
              style={styles.sheetPhotoBtn}
            >
              <Ionicons name="camera-outline" size={18} color="#D8A684" />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#D8A684' }}>
                {checkInPhoto ? '✓ ' + t.lock.checkInPickPhoto : t.lock.checkInPickPhoto}
              </Text>
            </Pressable>
            {checkInPhoto ? <Image source={{ uri: checkInPhoto }} style={styles.previewImg} /> : null}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowCheckInModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
              </Pressable>
              <Pressable onPress={handleCheckInSubmit} style={[styles.modalBtn, { backgroundColor: colors.primary }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.lock.checkInSubmit}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Emergency Break-Glass Confirm Modal */}
      <Modal visible={showEmergencyModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.danger }]}>
            <Ionicons name="warning" size={34} color={colors.danger} style={{ alignSelf: 'center', marginBottom: 8 }} />
            <Text style={[styles.cardTitle, { color: colors.danger, textAlign: 'center' }]}>
              {t.lock.emergencyUnlock}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginVertical: 12 }}>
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
        </View>
      </Modal>

      {/* Unsealed Secret Modal */}
      <Modal visible={Boolean(revealedModal)} transparent animationType="fade">
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.success }]}>
            <Ionicons name="lock-open" size={34} color={colors.success} style={{ alignSelf: 'center', marginBottom: 8 }} />
            <Text style={[styles.cardTitle, { color: colors.text, textAlign: 'center' }]}>
              {t.lock.unsealedTitle}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', marginBottom: 12 }}>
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
            <Pressable
              onPress={() => setRevealedModal(null)}
              style={[styles.sheetSubmitBtn, { marginTop: 14 }]}
            >
              <Text style={styles.sheetSubmitText}>{t.common.close}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 36, maxWidth: 680, width: '100%', alignSelf: 'center' },
  heroWrap: { paddingTop: 12, paddingHorizontal: 18, paddingBottom: 0, position: 'relative' },
  heroHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  heroHeaderTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  circleIconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  heroToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(18, 13, 11, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    marginTop: 6,
  },
  heroToastText: { color: '#FBF2EA', fontSize: 12, fontWeight: '600', flex: 1 },
  ringsContainer: { alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 5, maxWidth: 128 },
  centerLockCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  heroMainStatus: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroCountdown: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  heroSubStatus: { fontSize: 11, color: 'rgba(255,255,255,0.82)', textAlign: 'center' },
  frostedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    marginTop: 6,
  },
  frostedIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frostedTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  frostedSub: { fontSize: 11, color: 'rgba(255,255,255,0.78)', marginTop: 2 },
  whiteMiniPill: { backgroundColor: '#FFFFFF', paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999 },
  whiteMiniPillText: { fontSize: 12, fontWeight: '700', color: '#7D553C' },
  heroPrimaryWhiteBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 14,
  },
  heroPrimaryWhiteText: { fontSize: 15, fontWeight: '800', color: '#7E563C' },
  heroActionRow: { flexDirection: 'row', gap: 6, marginTop: 12, marginBottom: 14, justifyContent: 'space-between' },
  heroMiniAction: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 14,
    gap: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroMiniActionText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  archWrap: { marginHorizontal: -18, marginTop: 2 },
  lowerDeck: { paddingHorizontal: 16, paddingTop: 6, gap: 12 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionHeaderTitle: { fontSize: 16, fontWeight: '800' },
  sectionHeaderLink: { fontSize: 13, fontWeight: '600' },
  weeklyCard: { borderRadius: 20, borderWidth: 1, padding: 16 },
  weekRingsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  dayCol: { alignItems: 'center' },
  weeklyTotalText: { fontSize: 18, fontWeight: '800' },
  weeklyGoalSub: { fontSize: 12, marginTop: 3 },
  barChartWrap: { marginTop: 14 },
  barAxisLabel: { fontSize: 10, marginBottom: 6 },
  barChartLine: { flexDirection: 'row', alignItems: 'flex-end', height: 50, borderTopWidth: 1, paddingTop: 6, gap: 8 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barFill: { width: 12, borderRadius: 6 },
  darkCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  extRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  extIconCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  extTitle: { fontSize: 14, fontWeight: '700' },
  extDesc: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  smallPillBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  smallPillBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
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
  monoSmall: { fontSize: 11, fontFamily: 'monospace' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'flex-end' },
  sheetContainer: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#483D37', alignSelf: 'center', marginBottom: 10 },
  sheetHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  sheetSubtitle: { fontSize: 12, color: '#9D8C7F', marginTop: 4, textAlign: 'center' },
  sheetScroll: { maxHeight: 470 },
  sheetSectionTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  sheetSectionSub: { fontSize: 12, color: '#8F7D70', marginBottom: 4 },
  sheetMiniLbl: { fontSize: 11, color: '#A99789', marginBottom: 4 },
  sheetInput: {
    backgroundColor: '#191411',
    borderColor: '#2B231E',
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#F7EFE8',
    fontSize: 13,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sheetChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  twoCol: { flexDirection: 'row', gap: 10 },
  extOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#15110F',
    borderColor: '#27201C',
    borderWidth: 1,
    borderRadius: 18,
    padding: 13,
  },
  extCardTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  extCardDesc: { fontSize: 12, color: '#978679', marginTop: 2, lineHeight: 17 },
  sheetPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#694A36',
    backgroundColor: '#241913',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  sheetSubmitBtn: {
    backgroundColor: '#9E7458',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  sheetSubmitText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  modalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, borderRadius: 20, borderWidth: 1, padding: 20, gap: 8 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  previewImg: { width: '100%', height: 140, borderRadius: 12, marginTop: 6 },
  previewImgLarge: { width: '100%', height: 220, borderRadius: 12 },
  revealedBox: { borderRadius: 14, borderWidth: 1.5, padding: 16, alignItems: 'center' },
  revealedText: { fontSize: 22, fontWeight: '800', letterSpacing: 2 },
});
