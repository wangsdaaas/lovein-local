import React, { useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { DesireLevel } from '../core/types';
import { LiquidGlass } from '../components/LiquidGlass';
import { formatCountdown, formatDateTime } from '../core/format';

interface Props {
  onOpenLock: (openCreator?: boolean) => void;
  onOpenJournal: () => void;
  onOpenTrack: () => void;
}

type HomeModalKind = null | 'search' | 'alerts' | 'reputation' | 'desire' | 'water' | 'nickname';

const DESIRE_LABELS_ZH: Record<DesireLevel, string> = {
  1: '平静',
  2: '一般',
  3: '较强',
  4: '很强',
};

const DESIRE_LABELS_EN: Record<DesireLevel, string> = {
  1: 'Calm',
  2: 'Normal',
  3: 'Strong',
  4: 'Intense',
};

export const HomeScreen: React.FC<Props> = ({
  onOpenLock,
  onOpenJournal,
  onOpenTrack,
}) => {
  const {
    colors,
    isDark,
    settings,
    activeLock,
    activeProtectedRemainingMs,
    lockHistory,
    journal,
    todayWellness,
    last7DaysWellness,
    reputationScore,
    streakDays,
    nowMs,
    logWaterMl,
    setTodayDesireLevel,
    updateSettings,
  } = useApp();

  const isZh = settings.language === 'zh-Hans';
  const [toast, setToast] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<HomeModalKind>(null);
  const [customWater, setCustomWater] = useState('250');
  const [nameDraft, setNameDraft] = useState(settings.nickname);
  const [searchQuery, setSearchQuery] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2800);
  };

  const now = new Date(nowMs);
  const zhWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateHeader = isZh
    ? `${now.getMonth() + 1}月${now.getDate()}日 ${zhWeekdays[now.getDay()]}`
    : now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' });

  const desireLabels = isZh ? DESIRE_LABELS_ZH : DESIRE_LABELS_EN;
  const currentDesireText = desireLabels[todayWellness.desireLevel];
  const repLabel =
    reputationScore >= 60
      ? isZh
        ? '信誉极佳'
        : 'Excellent'
      : reputationScore >= 15
        ? isZh
          ? '信誉良好'
          : 'Good Standing'
        : isZh
          ? '继续加油'
          : 'Building Up';

  const scorePct = Math.min(1, reputationScore / 100);
  const waterGoal = Math.max(500, settings.dailyWaterGoalMl);
  const waterPct = Math.min(1, todayWellness.waterMl / waterGoal);
  const completedLocks = useMemo(
    () => lockHistory.filter((item) => item.status === 'unlocked').length,
    [lockHistory]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedJournal = journal.filter((e) => {
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (!e.isSealed && e.body.toLowerCase().includes(q)) ||
        e.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
    const matchedLocks = lockHistory.filter((l) => {
      if (!q) return true;
      return l.title.toLowerCase().includes(q) || (l.boundBleDeviceName ?? '').toLowerCase().includes(q);
    });
    return {
      journal: matchedJournal.slice(0, 6),
      locks: matchedLocks.slice(0, 6),
    };
  }, [journal, lockHistory, searchQuery]);

  const nextInspectionDue = activeLock?.extensions?.timedInspection.enabled
    ? activeLock.extensions.timedInspection.nextDueAt
    : undefined;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* ================= AZURE LIQUID GLASS CURVED HERO HEADER ================= */}
      <View style={styles.heroOuter}>
        {/* Transparent curved arch SVG so AmbientBackdrop blends seamlessly underneath */}
        <Svg
          pointerEvents="none"
          width="100%"
          height={252}
          viewBox="0 0 400 252"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="homeSkyGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor={isDark ? '#1A52B8' : '#3C8DFF'} />
              <Stop offset="55%" stopColor={isDark ? '#143D8C' : '#2470EE'} />
              <Stop offset="100%" stopColor={isDark ? '#0D295E' : '#5EA8FF'} />
            </LinearGradient>
            <ClipPath id="homeHeroArch">
              <Path d="M0,0 L400,0 L400,218 Q200,252 0,218 Z" />
            </ClipPath>
          </Defs>
          <G clipPath="url(#homeHeroArch)">
            <Path d="M0,0 L400,0 L400,252 L0,252 Z" fill="url(#homeSkyGrad)" />
            <Circle cx="348" cy="42" r="96" fill="rgba(255,255,255,0.14)" />
            <Circle cx="46" cy="150" r="78" fill="rgba(255,255,255,0.10)" />
            <Circle cx="220" cy="215" r="105" fill="rgba(147,197,253,0.14)" />
          </G>
        </Svg>

        <View style={styles.heroInner}>
          {/* Top Row: Date + Streak Pill + Right Glass Icon Buttons */}
          <View style={styles.topRow}>
            <View style={styles.dateRow}>
              <Text style={styles.dateText}>{dateHeader}</Text>
              <View style={styles.streakPill}>
                <Ionicons name="flame" size={12} color="#FFF4D6" />
                <Text style={styles.streakText}>{streakDays}</Text>
              </View>
            </View>

            <View style={styles.topIcons}>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setSearchQuery('');
                  setActiveModal('search');
                }}
                style={({ pressed }) => [styles.heroIconBtn, pressed && styles.pressedScale]}
              >
                <Ionicons name="search-outline" size={17} color="#FFFFFF" />
              </Pressable>

              <Pressable
                hitSlop={8}
                onPress={() => setActiveModal('alerts')}
                style={({ pressed }) => [styles.heroIconBtn, pressed && styles.pressedScale]}
              >
                <Ionicons name="notifications-outline" size={17} color="#FFFFFF" />
                {activeLock || todayWellness.waterMl < waterGoal ? <View style={styles.notifDot} /> : null}
              </Pressable>

              <Pressable
                hitSlop={8}
                onPress={() => {
                  setNameDraft(settings.nickname);
                  setActiveModal('nickname');
                }}
                style={({ pressed }) => [
                  styles.heroIconBtn,
                  { backgroundColor: 'rgba(255,255,255,0.28)' },
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.avatarChar}>{(settings.nickname || '友').slice(0, 1)}</Text>
              </Pressable>
            </View>
          </View>

          {/* Greeting */}
          <Pressable
            onPress={() => {
              setNameDraft(settings.nickname);
              setActiveModal('nickname');
            }}
          >
            <Text style={styles.greeting}>
              {isZh ? `嗨，${settings.nickname}！` : `Hi, ${settings.nickname}!`}
            </Text>
          </Pressable>

          {/* Liquid Glass Reputation / Status Card (opens in-place breakdown modal — no tab jump!) */}
          <Pressable
            onPress={() => setActiveModal('reputation')}
            style={({ pressed }) => [pressed && styles.pressedSoft]}
          >
            <LiquidGlass variant="card" intensity={68} style={styles.repCard}>
              <View style={styles.repInner}>
                <View style={[styles.scoreBubble, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.scoreBubbleNum, { color: colors.primary }]}>
                    {reputationScore}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.repTitle, { color: colors.text }]}>{repLabel}</Text>
                  <View style={styles.repMetaRow}>
                    <Ionicons name="happy" size={13} color="#F59E0B" />
                    <Text style={[styles.repMetaText, { color: colors.textSecondary }]}>
                      {currentDesireText}
                    </Text>
                    <Text style={{ color: colors.textMuted }}>·</Text>
                    <Ionicons
                      name={activeLock ? 'lock-closed' : 'leaf'}
                      size={13}
                      color={activeLock ? colors.primary : colors.success}
                    />
                    <Text style={[styles.repMetaText, { color: colors.textSecondary }]}>
                      {activeLock
                        ? activeLock.hideRemainingTime
                          ? isZh
                            ? '锁中（隐藏）'
                            : 'Locked'
                          : formatCountdown(activeProtectedRemainingMs)
                        : isZh
                          ? '自由状态'
                          : 'Unlocked'}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
            </LiquidGlass>
          </Pressable>
        </View>
      </View>

      {toast ? (
        <View style={{ paddingHorizontal: 16 }}>
          <LiquidGlass variant="pill" style={styles.toastBar}>
            <View style={styles.toastInner}>
              <Ionicons name="water" size={15} color={colors.primary} />
              <Text style={[styles.toastText, { color: colors.text }]}>{toast}</Text>
            </View>
          </LiquidGlass>
        </View>
      ) : null}

      {/* ================= HORIZONTAL QUICK ACTION PILLS ================= */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickRow}
      >
        <Pressable
          onPress={() => {
            logWaterMl(350);
            showToast(
              isZh
                ? `已记录饮水 +350ml（今日 ${todayWellness.waterMl + 350}ml）`
                : `Logged +350ml (${todayWellness.waterMl + 350}ml today)`
            );
          }}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass variant="pill">
            <View style={styles.quickPillInner}>
              <View style={[styles.quickDot, { backgroundColor: 'rgba(37, 117, 252, 0.16)' }]}>
                <Ionicons name="water" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.quickPillText, { color: colors.text }]}>
                {isZh ? '喝水 +350ml' : 'Water +350ml'}
              </Text>
            </View>
          </LiquidGlass>
        </Pressable>

        <Pressable
          onPress={() => setActiveModal('water')}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass variant="pill">
            <View style={styles.quickPillInner}>
              <View style={[styles.quickDot, { backgroundColor: 'rgba(14, 165, 233, 0.16)' }]}>
                <Ionicons name="water-outline" size={14} color={colors.accent} />
              </View>
              <Text style={[styles.quickPillText, { color: colors.text }]}>
                {isZh ? `饮水 ${todayWellness.waterMl}ml` : `Water ${todayWellness.waterMl}ml`}
              </Text>
            </View>
          </LiquidGlass>
        </Pressable>

        <Pressable
          onPress={onOpenJournal}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass variant="pill">
            <View style={styles.quickPillInner}>
              <View style={[styles.quickDot, { backgroundColor: 'rgba(99, 102, 241, 0.16)' }]}>
                <Ionicons name="create-outline" size={14} color="#6366F1" />
              </View>
              <Text style={[styles.quickPillText, { color: colors.text }]}>
                {isZh ? '写日记' : 'Journal'}
              </Text>
            </View>
          </LiquidGlass>
        </Pressable>

        <Pressable
          onPress={() => onOpenLock(true)}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass variant="pill">
            <View style={styles.quickPillInner}>
              <View style={[styles.quickDot, { backgroundColor: 'rgba(16, 158, 107, 0.16)' }]}>
                <Ionicons name="lock-closed-outline" size={14} color={colors.success} />
              </View>
              <Text style={[styles.quickPillText, { color: colors.text }]}>
                {isZh ? '快速上锁' : 'Quick Lock'}
              </Text>
            </View>
          </LiquidGlass>
        </Pressable>

        <Pressable
          onPress={onOpenTrack}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass variant="pill">
            <View style={styles.quickPillInner}>
              <View style={[styles.quickDot, { backgroundColor: 'rgba(217, 130, 24, 0.16)' }]}>
                <Ionicons name="walk-outline" size={14} color={colors.warning} />
              </View>
              <Text style={[styles.quickPillText, { color: colors.text }]}>
                {isZh ? '记录轨迹' : 'Track'}
              </Text>
            </View>
          </LiquidGlass>
        </Pressable>
      </ScrollView>

      {/* ================= "我的状态" METRICS CAROUSEL ================= */}
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isZh ? '我的状态' : 'My Status'}
        </Text>
        <Pressable hitSlop={8} onPress={() => onOpenLock(false)}>
          <Text style={[styles.sectionLink, { color: colors.primary }]}>
            {isZh ? '进入锁定时长 ›' : 'Lock Timer ›'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.metricsRow}
      >
        {/* Card 1: 自律爱分 (in-place modal — NO Settings jump!) */}
        <Pressable
          onPress={() => setActiveModal('reputation')}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons name="heart-outline" size={22} color={colors.primary} />
                <Svg pointerEvents="none" width={36} height={36} viewBox="0 0 36 36">
                  <Circle cx={18} cy={18} r={14} stroke={colors.border} strokeWidth={3.5} fill="none" />
                  <Circle
                    cx={18}
                    cy={18}
                    r={14}
                    stroke={colors.primary}
                    strokeWidth={3.5}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 14} ${2 * Math.PI * 14}`}
                    strokeDashoffset={2 * Math.PI * 14 * (1 - scorePct)}
                    transform="rotate(-90 18 18)"
                  />
                </Svg>
              </View>
              <View>
                <View style={styles.valRow}>
                  <Text style={[styles.metricValue, { color: colors.text }]}>{reputationScore}</Text>
                  <Text style={[styles.metricUnit, { color: colors.textMuted }]}>
                    {isZh ? '分' : 'pts'}
                  </Text>
                </View>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                  {isZh ? '自律爱分' : 'Score'}
                </Text>
              </View>
            </View>
          </LiquidGlass>
        </Pressable>

        {/* Card 2: 欲望状态 (in-place desire modal — interactive!) */}
        <Pressable
          onPress={() => setActiveModal('desire')}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons name="happy-outline" size={22} color={colors.accent} />
                <View style={styles.sparkRow}>
                  {last7DaysWellness.map((d, i) => (
                    <View
                      key={d.dateKey}
                      style={[
                        styles.sparkBar,
                        {
                          height: 6 + d.desireLevel * 6,
                          backgroundColor: i === 6 ? colors.primary : colors.border,
                        },
                      ]}
                    />
                  ))}
                </View>
              </View>
              <View>
                <Text style={[styles.metricValue, { color: colors.text }]}>{currentDesireText}</Text>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                  {isZh ? '欲望状态' : 'Mood / Urge'}
                </Text>
              </View>
            </View>
          </LiquidGlass>
        </Pressable>

        {/* Card 3: 锁定时长 (explicit entry to LockScreen) */}
        <Pressable
          onPress={() => onOpenLock(false)}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons
                  name={activeLock ? 'lock-closed' : 'lock-open-outline'}
                  size={22}
                  color={activeLock ? colors.primary : colors.success}
                />
                <View
                  style={[
                    styles.liveBadge,
                    { backgroundColor: activeLock ? colors.primarySoft : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color: activeLock ? colors.primary : colors.textSecondary,
                    }}
                  >
                    {activeLock ? 'LIVE' : isZh ? '进入 ›' : 'Open ›'}
                  </Text>
                </View>
              </View>
              <View>
                <Text
                  style={[
                    styles.metricValue,
                    { color: colors.text, fontSize: activeLock ? 17 : 22 },
                  ]}
                  numberOfLines={1}
                >
                  {activeLock
                    ? activeLock.hideRemainingTime
                      ? '••:••:••'
                      : formatCountdown(activeProtectedRemainingMs)
                    : '—'}
                </Text>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                  {isZh ? '锁定时长' : 'Lock Timer'}
                </Text>
              </View>
            </View>
          </LiquidGlass>
        </Pressable>

        {/* Card 4: 今日饮水 (in-place water modal) */}
        <Pressable
          onPress={() => setActiveModal('water')}
          style={({ pressed }) => [pressed && styles.pressedSoft]}
        >
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons name="water-outline" size={22} color={colors.accent} />
                <Svg pointerEvents="none" width={36} height={36} viewBox="0 0 36 36">
                  <Circle cx={18} cy={18} r={14} stroke={colors.border} strokeWidth={3.5} fill="none" />
                  <Circle
                    cx={18}
                    cy={18}
                    r={14}
                    stroke={colors.accent}
                    strokeWidth={3.5}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 14} ${2 * Math.PI * 14}`}
                    strokeDashoffset={2 * Math.PI * 14 * (1 - waterPct)}
                    transform="rotate(-90 18 18)"
                  />
                </Svg>
              </View>
              <View>
                <View style={styles.valRow}>
                  <Text style={[styles.metricValue, { color: colors.text, fontSize: 18 }]}>
                    {todayWellness.waterMl}
                  </Text>
                  <Text style={[styles.metricUnit, { color: colors.textMuted }]}>ml</Text>
                </View>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                  {isZh ? `目标 ${waterGoal}ml` : `Goal ${waterGoal}ml`}
                </Text>
              </View>
            </View>
          </LiquidGlass>
        </Pressable>
      </ScrollView>

      {/* Carousel dots */}
      <View style={styles.dotsRow}>
        <View style={[styles.dotActive, { backgroundColor: colors.primary }]} />
        <View style={[styles.dotIdle, { backgroundColor: colors.border }]} />
        <View style={[styles.dotIdle, { backgroundColor: colors.border }]} />
        <View style={[styles.dotIdle, { backgroundColor: colors.border }]} />
      </View>

      {/* ================= "欲望与状态" 7-DAY LIQUID GLASS CARD ================= */}
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isZh ? '欲望与状态' : 'Daily State'}
        </Text>
        <Text style={[styles.sectionLink, { color: colors.textMuted }]}>
          {isZh ? '点击下方切换今日状态' : 'Tap to update'}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <LiquidGlass>
          <View style={styles.desireInner}>
            <View style={[styles.emojiOrb, { backgroundColor: colors.primarySoft }]}>
              <Ionicons
                name={
                  todayWellness.desireLevel >= 4
                    ? 'flame'
                    : todayWellness.desireLevel === 3
                      ? 'happy'
                      : todayWellness.desireLevel === 2
                        ? 'partly-sunny'
                        : 'water'
                }
                size={30}
                color={todayWellness.desireLevel >= 4 ? colors.warning : colors.primary}
              />
            </View>

            <Text style={[styles.desireHeading, { color: colors.text }]}>
              {isZh ? `今天的欲望：${currentDesireText}` : `Today: ${currentDesireText}`}
            </Text>
            <Text style={[styles.desireSub, { color: colors.textMuted }]}>
              {isZh ? '最近七天的欲望趋势（纯本地记录）' : 'Last 7 days trend (stored locally)'}
            </Text>

            {/* Interactive level selector */}
            <View style={styles.levelRow}>
              {([1, 2, 3, 4] as DesireLevel[]).map((lvl) => {
                const active = todayWellness.desireLevel === lvl;
                return (
                  <Pressable
                    key={lvl}
                    hitSlop={4}
                    onPress={() => setTodayDesireLevel(lvl)}
                    style={[
                      styles.levelChip,
                      {
                        backgroundColor: active ? colors.primary : colors.surfaceAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? '#FFFFFF' : colors.textSecondary,
                      }}
                    >
                      {desireLabels[lvl]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 7-Day Weekday Circles */}
            <View style={styles.weekRow}>
              {last7DaysWellness.map((d, i) => {
                const isToday = i === 6;
                return (
                  <View key={d.dateKey} style={styles.weekCol}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isToday ? '800' : '500',
                        color: isToday ? colors.primary : colors.textMuted,
                        marginBottom: 6,
                      }}
                    >
                      {isZh ? d.weekdayZh : d.weekdayEn}
                    </Text>
                    <View
                      style={[
                        styles.weekDot,
                        {
                          backgroundColor: isToday ? colors.primary : colors.primarySoft,
                          borderColor: isToday ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: isToday ? '#FFFFFF' : colors.primary,
                        }}
                      >
                        {d.desireLevel}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </LiquidGlass>
      </View>

      {/* ================= SINGLE MUTUALLY-EXCLUSIVE IN-PLACE MODAL ================= */}
      <Modal
        visible={activeModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setActiveModal(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalBg, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setActiveModal(null);
            }}
          />

          <LiquidGlass variant="card" intensity={72} style={styles.modalCard}>
            <View style={styles.modalContent}>
              {/* 1. In-Place Local Search */}
              {activeModal === 'search' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '本地记录搜索' : 'Local Search'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={isZh ? '搜索本地日记或锁定历史...' : 'Search local journal or locks...'}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.modalInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                    ]}
                  />
                  <ScrollView style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled">
                    <Text style={[styles.modalSectionLbl, { color: colors.textMuted }]}>
                      {isZh ? `本地日记 (${searchResults.journal.length})` : `Journal (${searchResults.journal.length})`}
                    </Text>
                    {searchResults.journal.length === 0 ? (
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 10 }}>
                        {isZh ? '暂无匹配日记' : 'No matching journal entries'}
                      </Text>
                    ) : (
                      searchResults.journal.map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() => {
                            setActiveModal(null);
                            onOpenJournal();
                          }}
                          style={[styles.searchRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                        >
                          <Ionicons name="book-outline" size={15} color={colors.primary} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                              {item.title || (isZh ? '未命名日记' : 'Untitled')}
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textMuted }}>
                              {formatDateTime(item.createdAt)}
                            </Text>
                          </View>
                        </Pressable>
                      ))
                    )}

                    <Text style={[styles.modalSectionLbl, { color: colors.textMuted, marginTop: 8 }]}>
                      {isZh ? `锁定历史 (${searchResults.locks.length})` : `Lock History (${searchResults.locks.length})`}
                    </Text>
                    {searchResults.locks.length === 0 ? (
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {isZh ? '暂无匹配锁定记录' : 'No matching lock history'}
                      </Text>
                    ) : (
                      searchResults.locks.map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() => {
                            setActiveModal(null);
                            onOpenLock(false);
                          }}
                          style={[styles.searchRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                        >
                          <Ionicons name="lock-closed-outline" size={15} color={colors.primary} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textMuted }}>
                              {formatDateTime(item.startedAt)}
                            </Text>
                          </View>
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                </>
              ) : null}

              {/* 2. In-Place Local Status & Reminders */}
              {activeModal === 'alerts' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '本地状态与提醒' : 'Local Status & Alerts'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>

                  <View style={[styles.infoTile, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                    <Ionicons
                      name={activeLock ? 'lock-closed' : 'lock-open-outline'}
                      size={18}
                      color={activeLock ? colors.primary : colors.success}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                        {activeLock
                          ? isZh
                            ? `当前锁中 · ${activeLock.title}`
                            : `Locked · ${activeLock.title}`
                          : isZh
                            ? '当前未上锁'
                            : 'Currently Unlocked'}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        {activeLock
                          ? activeLock.hideRemainingTime
                            ? isZh
                              ? '隐藏时间模式 · 本地单调时钟护航中'
                              : 'Hidden time · Monotonic guard on'
                            : `${isZh ? '剩余' : 'Remaining'} ${formatCountdown(activeProtectedRemainingMs)}`
                          : isZh
                            ? '点击底部 + 按钮即可随时开启新锁定'
                            : 'Tap bottom + orb to start a lock'}
                      </Text>
                    </View>
                  </View>

                  {nextInspectionDue ? (
                    <View style={[styles.infoTile, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
                      <Ionicons name="timer-outline" size={18} color={colors.warning} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                          {isZh ? '定时查岗倒计时' : 'Next Timed Inspection'}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                          {formatCountdown(Math.max(0, nextInspectionDue - nowMs))}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.infoTile, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                    <Ionicons name="water-outline" size={18} color={colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                        {isZh ? '今日饮水进度' : 'Daily Hydration'}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        {todayWellness.waterMl} / {waterGoal} ml ({Math.round(waterPct * 100)}%)
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoTile, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
                    <Ionicons name="shield-checkmark" size={18} color={colors.success} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                        {isZh ? '单调时钟防篡改正常' : 'Monotonic Clock Healthy'}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                        {isZh ? '100% 纯本地运行，无需联网。' : '100% offline, zero server dependency.'}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setActiveModal(null)}
                    style={[styles.modalSingleBtn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '知道了' : 'Got it'}</Text>
                  </Pressable>
                </>
              ) : null}

              {/* 3. In-Place Reputation / Score Breakdown */}
              {activeModal === 'reputation' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '自律信誉明细' : 'Discipline Score Breakdown'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>

                  <View style={[styles.scoreHeroBox, { backgroundColor: colors.primarySoft }]}>
                    <Text style={{ fontSize: 34, fontWeight: '800', color: colors.primary }}>
                      {reputationScore}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{repLabel}</Text>
                  </View>

                  <View style={{ gap: 8 }}>
                    <View style={styles.breakdownRow}>
                      <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                        {isZh ? '正常完成锁定次数' : 'Completed Locks'}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                        {completedLocks} {isZh ? '次' : ''}
                      </Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                        {isZh ? '连续自律天数' : 'Active Streak'}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                        {streakDays} {isZh ? '天' : 'days'}
                      </Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                        {isZh ? '今日饮水' : 'Water Today'}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                        {todayWellness.waterMl} ml
                      </Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                        {isZh ? '本地私密日记' : 'Private Journal Entries'}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                        {journal.length} {isZh ? '篇' : ''}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setActiveModal(null)}
                    style={[styles.modalSingleBtn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '关闭' : 'Close'}</Text>
                  </Pressable>
                </>
              ) : null}

              {/* 4. In-Place Desire Selector */}
              {activeModal === 'desire' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '记录今日欲望状态' : 'Update Today Mood / Urge'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <View style={styles.desireGrid}>
                    {([1, 2, 3, 4] as DesireLevel[]).map((lvl) => {
                      const active = todayWellness.desireLevel === lvl;
                      return (
                        <Pressable
                          key={lvl}
                          onPress={() => {
                            setTodayDesireLevel(lvl);
                            setActiveModal(null);
                            showToast(isZh ? `今日状态已更新：${desireLabels[lvl]}` : `Updated: ${desireLabels[lvl]}`);
                          }}
                          style={[
                            styles.desireChoiceBtn,
                            {
                              backgroundColor: active ? colors.primary : colors.surfaceAlt,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 14, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
                            {desireLabels[lvl]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* 5. In-Place Water Intake */}
              {activeModal === 'water' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '记录今日饮水 (ml)' : 'Log Water Intake (ml)'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    {isZh
                      ? `今日已饮 ${todayWellness.waterMl}ml / 目标 ${waterGoal}ml`
                      : `Today ${todayWellness.waterMl}ml / Goal ${waterGoal}ml`}
                  </Text>
                  <View style={styles.levelRow}>
                    {[200, 350, 500].map((ml) => (
                      <Pressable
                        key={ml}
                        onPress={() => {
                          logWaterMl(ml);
                          setActiveModal(null);
                          showToast(isZh ? `已记录 +${ml}ml` : `Logged +${ml}ml`);
                        }}
                        style={[styles.levelChip, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>+{ml}ml</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={customWater}
                    onChangeText={(v) => setCustomWater(v.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[^0-9]/g, '').slice(0, 4))}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    returnKeyType="done"
                    selectTextOnFocus
                    autoCorrect={false}
                    onSubmitEditing={() => Keyboard.dismiss()}
                    style={[
                      styles.modalInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                    ]}
                  />
                  <View style={styles.modalBtns}>
                    <Pressable
                      onPress={() => setActiveModal(null)}
                      style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '600' }}>{isZh ? '取消' : 'Cancel'}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        const add = Math.max(50, Number(customWater) || 250);
                        logWaterMl(add);
                        setActiveModal(null);
                        showToast(isZh ? `已记录 +${add}ml` : `Logged +${add}ml`);
                      }}
                      style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '保存' : 'Save'}</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {/* 6. In-Place Nickname Edit */}
              {activeModal === 'nickname' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {isZh ? '设置本地昵称' : 'Local Nickname'}
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setActiveModal(null)}>
                      <Ionicons name="close" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <TextInput
                    value={nameDraft}
                    onChangeText={setNameDraft}
                    placeholder={isZh ? '输入昵称' : 'Enter nickname'}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.modalInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                    ]}
                  />
                  <View style={styles.modalBtns}>
                    <Pressable
                      onPress={() => setActiveModal(null)}
                      style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '600' }}>{isZh ? '取消' : 'Cancel'}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (nameDraft.trim()) updateSettings({ nickname: nameDraft.trim() });
                        setActiveModal(null);
                      }}
                      style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '保存' : 'Save'}</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingBottom: 120, maxWidth: 680, width: '100%', alignSelf: 'center', gap: 12 },
  heroOuter: { minHeight: 250, position: 'relative', justifyContent: 'flex-start' },
  heroInner: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.92)' },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 178, 38, 0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  streakText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  topIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.40)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 6,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF5A79',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  avatarChar: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  greeting: { fontSize: 25, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.3 },
  repCard: { marginTop: 4 },
  repInner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  scoreBubble: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  scoreBubbleNum: { fontSize: 19, fontWeight: '800' },
  repTitle: { fontSize: 16, fontWeight: '800' },
  repMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  repMetaText: { fontSize: 12, fontWeight: '600' },
  toastBar: { alignSelf: 'stretch' },
  toastInner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  toastText: { fontSize: 12, fontWeight: '700', flex: 1 },
  quickRow: { paddingHorizontal: 16, gap: 9 },
  quickPillInner: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, paddingVertical: 9 },
  quickDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickPillText: { fontSize: 12, fontWeight: '700' },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginTop: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionLink: { fontSize: 12, fontWeight: '700' },
  metricsRow: { paddingHorizontal: 16, gap: 12, paddingVertical: 4 },
  metricCard: { width: 158 },
  metricCardInner: { minHeight: 146, padding: 15, justifyContent: 'space-between' },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  valRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  metricValue: { fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricUnit: { fontSize: 12, fontWeight: '600' },
  metricLabel: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  sparkRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 32 },
  sparkBar: { width: 4, borderRadius: 2 },
  liveBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2 },
  dotActive: { width: 24, height: 6, borderRadius: 3 },
  dotIdle: { width: 8, height: 6, borderRadius: 3 },
  desireInner: { padding: 18, alignItems: 'center', gap: 8 },
  emojiOrb: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  desireHeading: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  desireSub: { fontSize: 12 },
  levelRow: { flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' },
  levelChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 10 },
  weekCol: { alignItems: 'center' },
  weekDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressedSoft: { opacity: 0.86 },
  pressedScale: { opacity: 0.82, transform: [{ scale: 0.95 }] },
  modalBg: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 380 },
  modalContent: { padding: 20, gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalSectionLbl: { fontSize: 11, fontWeight: '700', marginBottom: 6 },
  modalInput: { borderRadius: 13, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 13, alignItems: 'center' },
  modalSingleBtn: { paddingVertical: 12, borderRadius: 999, alignItems: 'center', marginTop: 4 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 6,
  },
  infoTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  scoreHeroBox: {
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 2,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  desireGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  desireChoiceBtn: {
    width: '47%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
  },
});
