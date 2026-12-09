import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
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
  t: number;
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

/**
 * Tap-first Dual-Arc Duration & Difficulty Dial (no PanResponder conflict with iOS ScrollView).
 */
export const DualArcLockDial: React.FC<Props> = ({
  durationMinutes,
  onChangeDurationMinutes,
  difficulty,
  onChangeDifficulty,
  onOpenCustomDuration,
}) => {
  const { colors, isDark, settings } = useApp();
  const isZh = settings.language === 'zh-Hans';

  const size = 236;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 98;
  const innerR = 82;
  const tickInner = 70;
  const tickOuter = 76;

  const daysFloat = Math.min(30, Math.max(0, durationMinutes / 1440));
  const upperT = daysFloat / 30;
  const upperThumbAngle = 180 + upperT * 180;
  const upperThumb = polarToCartesian(cx, cy, outerR, upperThumbAngle);

  const diffMeta = DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[1];
  const lowerStart = 172;
  const lowerEnd = 8;
  const lowerAngle = lowerStart - diffMeta.t * (lowerStart - lowerEnd);
  const lowerThumb = polarToCartesian(cx, cy, innerR, lowerAngle);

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

  const stepDays = (deltaDays: number) => {
    const curDays = Math.round(durationMinutes / 1440);
    const nextDays = Math.max(1, Math.min(30, (curDays || 0) + deltaDays));
    onChangeDurationMinutes(nextDays * 1440);
  };

  const trackBg = isDark ? 'rgba(92, 146, 224, 0.24)' : 'rgba(37, 117, 252, 0.16)';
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
        {/* Left tactile -1d stepper */}
        <Pressable
          hitSlop={10}
          onPress={() => stepDays(-1)}
          style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Ionicons name="remove" size={16} color={colors.primary} />
          <Text style={[styles.stepLbl, { color: colors.textMuted }]}>0</Text>
        </Pressable>

        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <Svg pointerEvents="none" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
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

            <Circle cx={upperThumb.x} cy={upperThumb.y} r={10} fill="#FFFFFF" stroke={colors.primary} strokeWidth={4} />
            <Circle cx={lowerThumb.x} cy={lowerThumb.y} r={9} fill="#FFFFFF" stroke={lowerFillColor} strokeWidth={4} />
          </Svg>

          {/* Center interactive readout (100% clickable on iOS!) */}
          <View style={styles.centerBox}>
            <Text style={[styles.centerHint, { color: colors.textMuted }]}>
              {isZh ? '初始时长' : 'Initial Duration'}
            </Text>
            <Pressable hitSlop={8} onPress={onOpenCustomDuration}>
              <Text style={[styles.centerValue, { color: colors.text }]}>
                {formatDialDuration(durationMinutes, isZh)}
              </Text>
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={onOpenCustomDuration}
              style={[styles.customPill, { backgroundColor: colors.primarySoft }]}
            >
              <Text style={[styles.customLink, { color: colors.primary }]}>
                {isZh ? '点此自定义' : 'Customize'}
              </Text>
            </Pressable>

            <Pressable
              hitSlop={8}
              onPress={() => {
                const idx = DIFFICULTIES.findIndex((d) => d.id === difficulty);
                onChangeDifficulty(DIFFICULTIES[(idx + 1) % DIFFICULTIES.length].id);
              }}
              style={[styles.diffPill, { backgroundColor: colors.surface, borderColor: lowerFillColor }]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: lowerFillColor }}>
                {isZh ? diffMeta.labelZh : diffMeta.labelEn}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Right tactile +1d stepper */}
        <Pressable
          hitSlop={10}
          onPress={() => stepDays(1)}
          style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Ionicons name="add" size={16} color={colors.primary} />
          <Text style={[styles.stepLbl, { color: colors.textMuted }]}>30</Text>
        </Pressable>
      </View>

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
          { label: isZh ? '14天' : '14d', mins: 20160 },
        ].map((p) => {
          const active = durationMinutes === p.mins;
          return (
            <Pressable
              key={p.mins}
              hitSlop={4}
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
              hitSlop={4}
              onPress={() => onChangeDifficulty(d.id)}
              style={[
                styles.miniChip,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surface,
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
  dialRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  stepBtn: {
    width: 36,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  stepLbl: { fontSize: 10, fontWeight: '700' },
  centerBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 4 },
  centerHint: { fontSize: 11, fontWeight: '600' },
  centerValue: { fontSize: 26, fontWeight: '800' },
  customPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  customLink: { fontSize: 11, fontWeight: '700' },
  diffPill: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  diffCaption: { fontSize: 12, textAlign: 'center' },
  quickStrip: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  miniChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
});
