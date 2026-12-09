import React, { useMemo, useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useApp } from '../core/store';

export type LockDifficulty = 'easy' | 'advanced' | 'strict' | 'hardcore';

interface Props {
  durationMinutes: number;
  onChangeDurationMinutes: (mins: number) => void;
  difficulty: LockDifficulty;
  onChangeDifficulty: (d: LockDifficulty) => void;
  onOpenCustomDuration: () => void;
}

const DIFFICULTIES: Array<{
  id: LockDifficulty;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  t: number; // position 0..1 on lower arc
}> = [
  {
    id: 'easy',
    labelZh: '入门',
    labelEn: 'Easy',
    descZh: '可手动加减时，支持紧急破封解锁。',
    descEn: 'Manual +/- time and emergency unlock enabled.',
    t: 0.14,
  },
  {
    id: 'advanced',
    labelZh: '进阶',
    labelEn: 'Advanced',
    descZh: '加时正常，任务可换减时。',
    descEn: 'Standard additions; complete tasks to reduce time.',
    t: 0.38,
  },
  {
    id: 'strict',
    labelZh: '严格',
    labelEn: 'Strict',
    descZh: '禁止手动减时，仅靠自律与任务推进。',
    descEn: 'No manual subtract; earn reductions via tasks only.',
    t: 0.66,
  },
  {
    id: 'hardcore',
    labelZh: '硬核',
    labelEn: 'Hardcore',
    descZh: '禁止减时、关闭紧急破封、全程单调时钟锁死。',
    descEn: 'No subtract, no emergency break, monotonic clock enforced.',
    t: 0.9,
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
  sweepFlag: 0 | 1
) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const delta = Math.abs(endDeg - startDeg);
  const largeArc = delta > 180 ? 1 : 0;
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}

export function formatDialDuration(mins: number, isZh: boolean): string {
  if (mins < 60) return isZh ? `${mins}分钟` : `${mins}m`;
  if (mins < 1440) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? (isZh ? `${h}小时` : `${h}h`) : isZh ? `${h}小时${m}分` : `${h}h ${m}m`;
  }
  const d = Math.floor(mins / 1440);
  const remH = Math.floor((mins % 1440) / 60);
  return remH === 0 ? (isZh ? `${d}天` : `${d}d`) : isZh ? `${d}天${remH}时` : `${d}d ${remH}h`;
}

export const DualArcLockDial: React.FC<Props> = ({
  durationMinutes,
  onChangeDurationMinutes,
  difficulty,
  onChangeDifficulty,
  onOpenCustomDuration,
}) => {
  const { colors, isDark, settings } = useApp();
  const isZh = settings.language === 'zh-Hans';

  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 104;
  const innerR = 88;
  const tickInner = 75;
  const tickOuter = 82;

  // Map 0..30 days (43200 mins) onto upper arc: 180deg (left) clockwise through 270deg (top) to 360deg (right)
  const daysFloat = Math.min(30, Math.max(0, durationMinutes / 1440));
  const upperT = daysFloat / 30;
  const upperThumbAngle = 180 + upperT * 180;
  const upperThumb = polarToCartesian(cx, cy, outerR, upperThumbAngle);

  // Lower arc: 175deg (left-bottom) counter-clockwise through 90deg (bottom) to 5deg (right-bottom)
  const diffMeta = DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[1];
  const lowerStart = 172;
  const lowerEnd = 8;
  const lowerAngle = lowerStart - diffMeta.t * (lowerStart - lowerEnd);
  const lowerThumb = polarToCartesian(cx, cy, innerR, lowerAngle);

  // Radial ticks inside upper half
  const ticks = useMemo(() => {
    const arr: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let i = 0; i <= 30; i++) {
      const a = 180 + (i / 30) * 180;
      const p1 = polarToCartesian(cx, cy, tickInner, a);
      const p2 = polarToCartesian(cx, cy, tickOuter, a);
      arr.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    }
    return arr;
  }, [cx, cy]);

  const handleTouchXY = (x: number, y: number) => {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 42) return; // Keep center clickable for custom duration
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180
    if (deg < 0) deg += 360; // 0..360

    if (deg >= 175 && deg <= 360) {
      // Upper arc -> days 0..30
      const ratio = Math.max(0, Math.min(1, (deg - 180) / 180));
      const days = Math.round(ratio * 30);
      onChangeDurationMinutes(days === 0 ? 60 : days * 1440);
    } else if (deg >= 0 && deg <= 175) {
      // Lower arc -> 4 difficulty levels (left=easy -> right=hardcore)
      const ratio = Math.max(0, Math.min(1, (172 - deg) / (172 - 8)));
      if (ratio < 0.25) onChangeDifficulty('easy');
      else if (ratio < 0.52) onChangeDifficulty('advanced');
      else if (ratio < 0.78) onChangeDifficulty('strict');
      else onChangeDifficulty('hardcore');
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 4 || Math.abs(gs.dy) > 4,
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        handleTouchXY(locationX, locationY);
      },
    })
  ).current;

  const trackBg = isDark ? 'rgba(92, 146, 224, 0.22)' : 'rgba(37, 117, 252, 0.16)';
  const lowerFillColor =
    difficulty === 'hardcore'
      ? colors.danger
      : difficulty === 'strict'
        ? colors.warning
        : difficulty === 'advanced'
          ? colors.accent
          : colors.success;

  return (
    <View style={styles.wrap}>
      <View style={styles.dialRow}>
        <Text style={[styles.endLbl, { color: colors.textMuted }]}>0</Text>

        <View
          style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
          {...panResponder.panHandlers}
        >
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            {/* Upper track (0..30 days) */}
            <Path
              d={describeArc(cx, cy, outerR, 180, 359.9, 1)}
              stroke={trackBg}
              strokeWidth={11}
              strokeLinecap="round"
              fill="none"
            />
            {upperT > 0.005 ? (
              <Path
                d={describeArc(cx, cy, outerR, 180, Math.min(359.9, upperThumbAngle), 1)}
                stroke={colors.primary}
                strokeWidth={11}
                strokeLinecap="round"
                fill="none"
              />
            ) : null}

            {/* Inner ticks */}
            {ticks.map((tk, i) => (
              <Line
                key={i}
                x1={tk.x1}
                y1={tk.y1}
                x2={tk.x2}
                y2={tk.y2}
                stroke={i / 30 <= upperT ? colors.primary : trackBg}
                strokeWidth={i % 5 === 0 ? 1.8 : 1}
              />
            ))}

            {/* Lower difficulty track */}
            <Path
              d={describeArc(cx, cy, innerR, lowerStart, lowerEnd, 0)}
              stroke={trackBg}
              strokeWidth={10}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d={describeArc(cx, cy, innerR, lowerStart, lowerAngle, 0)}
              stroke={lowerFillColor}
              strokeWidth={10}
              strokeLinecap="round"
              fill="none"
            />

            {/* Upper thumb */}
            <Circle
              cx={upperThumb.x}
              cy={upperThumb.y}
              r={10.5}
              fill="#FFFFFF"
              stroke={colors.primary}
              strokeWidth={4}
            />

            {/* Lower thumb */}
            <Circle
              cx={lowerThumb.x}
              cy={lowerThumb.y}
              r={9.5}
              fill="#FFFFFF"
              stroke={lowerFillColor}
              strokeWidth={4}
            />
          </Svg>

          {/* Center readout */}
          <View style={styles.centerBox}>
            <Text style={[styles.centerHint, { color: colors.textMuted }]}>
              {isZh ? '初始时长' : 'Initial Duration'}
            </Text>
            <Pressable onPress={onOpenCustomDuration}>
              <Text style={[styles.centerValue, { color: colors.text }]}>
                {formatDialDuration(durationMinutes, isZh)}
              </Text>
            </Pressable>
            <Pressable onPress={onOpenCustomDuration}>
              <Text style={[styles.customLink, { color: colors.primary }]}>
                {isZh ? '点此自定义' : 'Tap to customize'}
              </Text>
            </Pressable>

            {/* Difficulty cycle pill */}
            <Pressable
              onPress={() => {
                const idx = DIFFICULTIES.findIndex((d) => d.id === difficulty);
                onChangeDifficulty(DIFFICULTIES[(idx + 1) % DIFFICULTIES.length].id);
              }}
              style={[styles.diffPill, { backgroundColor: colors.primarySoft, borderColor: lowerFillColor }]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: lowerFillColor }}>
                {isZh ? diffMeta.labelZh : diffMeta.labelEn}
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.endLbl, { color: colors.textMuted }]}>30</Text>
      </View>

      {/* Quick duration + difficulty chips for effortless web & mobile tap */}
      <Text style={[styles.diffCaption, { color: colors.textSecondary }]}>
        {isZh ? diffMeta.descZh : diffMeta.descEn}
      </Text>

      <View style={styles.quickStrip}>
        {[
          { label: isZh ? '1分演示' : '1m', mins: 1 },
          { label: isZh ? '6小时' : '6h', mins: 360 },
          { label: isZh ? '1天' : '1d', mins: 1440 },
          { label: isZh ? '3天' : '3d', mins: 4320 },
          { label: isZh ? '7天' : '7d', mins: 10080 },
        ].map((p) => {
          const active = durationMinutes === p.mins;
          return (
            <Pressable
              key={p.mins}
              onPress={() => onChangeDurationMinutes(p.mins)}
              style={[
                styles.miniChip,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : colors.textSecondary }}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.quickStrip}>
        {DIFFICULTIES.map((d) => {
          const active = difficulty === d.id;
          return (
            <Pressable
              key={d.id}
              onPress={() => onChangeDifficulty(d.id)}
              style={[
                styles.miniChip,
                {
                  backgroundColor: active ? colors.primarySoft : 'transparent',
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: active ? colors.primary : colors.textMuted }}>
                {isZh ? d.labelZh : d.labelEn}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  dialRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  endLbl: { fontSize: 12, fontWeight: '700', width: 22, textAlign: 'center' },
  centerBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 4 },
  centerHint: { fontSize: 11, fontWeight: '600' },
  centerValue: { fontSize: 28, fontWeight: '800' },
  customLink: { fontSize: 11, fontWeight: '700' },
  diffPill: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  diffCaption: { fontSize: 12, textAlign: 'center' },
  quickStrip: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  miniChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
});
