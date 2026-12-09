import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { DesireLevel } from '../core/types';
import { LiquidGlass } from '../components/LiquidGlass';
import { formatCountdown } from '../core/format';

interface Props {
  onOpenLock: (openCreator?: boolean) => void;
  onOpenJournal: () => void;
  onOpenTrack: () => void;
  onOpenSettings: () => void;
}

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
  onOpenSettings,
}) => {
  const {
    colors,
    isDark,
    settings,
    activeLock,
    activeProtectedRemainingMs,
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
  const [showWaterModal, setShowWaterModal] = useState(false);
  const [customWater, setCustomWater] = useState('250');
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.nickname);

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
  const waterPct = Math.min(1, todayWellness.waterMl / Math.max(500, settings.dailyWaterGoalMl));

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ================= AZURE LIQUID GLASS CURVED HERO HEADER (SCREENSHOT 2) ================= */}
      <View style={styles.heroOuter}>
        <Svg
          width="100%"
          height={238}
          viewBox="0 0 400 238"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="skyGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor={isDark ? '#1A52B8' : '#3B8CFF'} />
              <Stop offset="55%" stopColor={isDark ? '#143D8C' : '#2672EE'} />
              <Stop offset="100%" stopColor={isDark ? '#0D295E' : '#5EA8FF'} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="238" fill="url(#skyGrad)" />
          <Circle cx="345" cy="40" r="88" fill="rgba(255,255,255,0.12)" />
          <Circle cx="45" cy="145" r="72" fill="rgba(255,255,255,0.08)" />
          {/* Curved convex arch bottom transition */}
          <Path d="M0,214 Q200,248 400,214 L400,238 L0,238 Z" fill={colors.bg} />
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
              <Pressable onPress={onOpenJournal} style={styles.heroIconBtn}>
                <Ionicons name="search-outline" size={17} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => onOpenLock(false)} style={styles.heroIconBtn}>
                <Ionicons name="notifications-outline" size={17} color="#FFFFFF" />
                {activeLock ? <View style={styles.notifDot} /> : null}
              </Pressable>
              <Pressable
                onPress={() => {
                  setNameDraft(settings.nickname);
                  setShowNameModal(true);
                }}
                style={[styles.heroIconBtn, { backgroundColor: 'rgba(255,255,255,0.28)' }]}
              >
                <Text style={styles.avatarChar}>
                  {(settings.nickname || '友').slice(0, 1)}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Greeting */}
          <Pressable
            onPress={() => {
              setNameDraft(settings.nickname);
              setShowNameModal(true);
            }}
          >
            <Text style={styles.greeting}>
              {isZh ? `嗨，${settings.nickname}！` : `Hi, ${settings.nickname}!`}
            </Text>
          </Pressable>

          {/* Liquid Glass Reputation / Status Card (matching screenshot 2) */}
          <Pressable onPress={() => onOpenLock(false)}>
            <LiquidGlass variant="card" style={styles.repCard}>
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

      {/* ================= HORIZONTAL QUICK ACTION PILLS (SCREENSHOT 2) ================= */}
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
        >
          <LiquidGlass variant="pill" style={styles.quickPill}>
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

        <Pressable onPress={() => setShowWaterModal(true)}>
          <LiquidGlass variant="pill" style={styles.quickPill}>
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

        <Pressable onPress={onOpenJournal}>
          <LiquidGlass variant="pill" style={styles.quickPill}>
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

        <Pressable onPress={() => onOpenLock(true)}>
          <LiquidGlass variant="pill" style={styles.quickPill}>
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

        <Pressable onPress={onOpenTrack}>
          <LiquidGlass variant="pill" style={styles.quickPill}>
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

      {/* ================= "我的状态" METRICS CAROUSEL (SCREENSHOT 2) ================= */}
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isZh ? '我的状态' : 'My Status'}
        </Text>
        <Pressable onPress={() => onOpenLock(false)}>
          <Text style={[styles.sectionLink, { color: colors.primary }]}>
            {isZh ? '进入锁定时长' : 'Lock Timer'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.metricsRow}
      >
        {/* Card 1: 爱分 / 信誉分 */}
        <Pressable onPress={onOpenSettings}>
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons name="heart-outline" size={22} color={colors.primary} />
                <Svg width={36} height={36} viewBox="0 0 36 36">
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

        {/* Card 2: 欲望 / 今日情绪 */}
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

        {/* Card 3: 锁定时长 (tapping opens full LockScreen!) */}
        <Pressable onPress={() => onOpenLock(false)}>
          <LiquidGlass style={[styles.metricCard, { borderColor: colors.primary }]}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons
                  name={activeLock ? 'lock-closed' : 'lock-open-outline'}
                  size={22}
                  color={activeLock ? colors.primary : colors.success}
                />
                {activeLock ? (
                  <View style={[styles.liveBadge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>
                      LIVE
                    </Text>
                  </View>
                ) : null}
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

        {/* Card 4: 今日饮水 */}
        <Pressable onPress={() => setShowWaterModal(true)}>
          <LiquidGlass style={styles.metricCard}>
            <View style={styles.metricCardInner}>
              <View style={styles.metricTop}>
                <Ionicons name="water-outline" size={22} color={colors.accent} />
                <Svg width={36} height={36} viewBox="0 0 36 36">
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
                  {isZh ? `目标 ${settings.dailyWaterGoalMl}ml` : `Goal ${settings.dailyWaterGoalMl}ml`}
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

      {/* ================= "欲望" / 7-DAY LIQUID GLASS CARD (SCREENSHOT 2) ================= */}
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isZh ? '欲望与状态' : 'Daily State'}
        </Text>
        <Text style={[styles.sectionLink, { color: colors.textMuted }]}>
          {isZh ? '点击下方切换今日状态' : 'Tap to update'}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <LiquidGlass style={styles.desireCard}>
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

      {/* Custom Water Intake Modal */}
      <Modal visible={showWaterModal} transparent animationType="fade">
        <View style={[styles.modalBg, { backgroundColor: colors.overlayBg }]}>
          <LiquidGlass variant="sheet" style={styles.modalCard}>
            <View style={{ padding: 20, gap: 10 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {isZh ? '记录今日饮水 (ml)' : 'Log Water Intake (ml)'}
              </Text>
              <TextInput
                value={customWater}
                onChangeText={(v) => setCustomWater(v.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.modalBtns}>
                <Pressable onPress={() => setShowWaterModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{isZh ? '取消' : 'Cancel'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const add = Math.max(50, Number(customWater) || 250);
                    logWaterMl(add);
                    setShowWaterModal(false);
                    showToast(isZh ? `已记录 +${add}ml` : `Logged +${add}ml`);
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '保存' : 'Save'}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        </View>
      </Modal>

      {/* Nickname Edit Modal */}
      <Modal visible={showNameModal} transparent animationType="fade">
        <View style={[styles.modalBg, { backgroundColor: colors.overlayBg }]}>
          <LiquidGlass variant="sheet" style={styles.modalCard}>
            <View style={{ padding: 20, gap: 10 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {isZh ? '设置本地昵称' : 'Local Nickname'}
              </Text>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder={isZh ? '输入昵称' : 'Enter nickname'}
                placeholderTextColor={colors.textMuted}
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.modalBtns}>
                <Pressable onPress={() => setShowNameModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{isZh ? '取消' : 'Cancel'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (nameDraft.trim()) updateSettings({ nickname: nameDraft.trim() });
                    setShowNameModal(false);
                  }}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isZh ? '保存' : 'Save'}</Text>
                </Pressable>
              </View>
            </View>
          </LiquidGlass>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 110, maxWidth: 680, width: '100%', alignSelf: 'center', gap: 12 },
  heroOuter: { minHeight: 238, position: 'relative', justifyContent: 'flex-start' },
  heroInner: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.92)' },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 178, 38, 0.92)',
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
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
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
  quickPill: {},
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
  metricsRow: { paddingHorizontal: 16, gap: 12 },
  metricCard: { width: 156, height: 144 },
  metricCardInner: { flex: 1, padding: 15, justifyContent: 'space-between' },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  valRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  metricValue: { fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricUnit: { fontSize: 12, fontWeight: '600' },
  metricLabel: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  sparkRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 32 },
  sparkBar: { width: 4, borderRadius: 2 },
  liveBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2 },
  dotActive: { width: 24, height: 6, borderRadius: 3 },
  dotIdle: { width: 8, height: 6, borderRadius: 3 },
  desireCard: {},
  desireInner: { padding: 18, alignItems: 'center', gap: 8 },
  emojiOrb: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  desireHeading: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  desireSub: { fontSize: 12 },
  levelRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  levelChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 10 },
  weekCol: { alignItems: 'center' },
  weekDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalBg: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 360 },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  modalInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
});
