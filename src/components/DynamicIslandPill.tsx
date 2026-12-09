import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LiveActivityState, LocalLive } from '../native/localLive';
import { useApp } from '../core/store';
import { formatCountdown } from '../core/format';

interface Props {
  onPress: () => void;
}

export const DynamicIslandPill: React.FC<Props> = ({ onPress }) => {
  const { colors, nowMs, settings } = useApp();
  const [live, setLive] = useState<LiveActivityState | null>(LocalLive.getState());

  useEffect(() => {
    return LocalLive.subscribe(setLive);
  }, []);

  if (!settings.liveActivityEnabled || !live) return null;

  const remainingText = live.done
    ? 'READY'
    : live.endsAt
      ? formatCountdown(live.endsAt - nowMs)
      : live.label;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.pill,
        {
          backgroundColor: colors.islandBg,
          borderColor: live.done ? colors.success : 'rgba(255, 255, 255, 0.28)',
        },
      ]}
    >
      <View style={styles.left}>
        <View
          style={[
            styles.dot,
            { backgroundColor: live.done ? colors.success : colors.accent },
          ]}
        />
        <Ionicons
          name={live.done ? 'lock-open' : live.kind === 'track' ? 'walk' : 'lock-closed'}
          size={14}
          color={live.done ? colors.success : colors.accent}
        />
        <Text style={[styles.title, { color: colors.islandText }]} numberOfLines={1}>
          {live.title}
        </Text>
      </View>
      <View style={styles.right}>
        <Text
          style={[
            styles.timer,
            { color: live.done ? colors.success : colors.accent },
          ]}
        >
          {remainingText}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 460,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
    marginBottom: 4,
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  right: {
    paddingLeft: 8,
  },
  timer: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
