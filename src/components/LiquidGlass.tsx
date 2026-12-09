import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useApp } from '../core/store';

interface Props {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  variant?: 'card' | 'pill' | 'hero' | 'sheet';
}

/**
 * Liquid Glass container:
 * - On iOS/Android: real native UIVisualEffectView via expo-blur + specular highlight border.
 * - On Web: CSS backdrop-filter blur(22px) saturate(180%) + translucent frosted tint + specular highlight.
 */
export const LiquidGlass: React.FC<Props> = ({
  children,
  style,
  intensity = 42,
  variant = 'card',
}) => {
  const { colors, isDark } = useApp();

  const radius =
    variant === 'pill' ? 999 : variant === 'sheet' ? 28 : variant === 'hero' ? 22 : 22;
  const bg =
    variant === 'hero'
      ? colors.heroGlass
      : variant === 'sheet'
        ? isDark
          ? 'rgba(12, 24, 44, 0.88)'
          : 'rgba(244, 249, 255, 0.90)'
        : colors.glassBg;
  const borderCol =
    variant === 'hero' ? 'rgba(255, 255, 255, 0.38)' : colors.glassBorder;

  const webGlassStyle: Record<string, unknown> =
    Platform.OS === 'web'
      ? {
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
          boxShadow: isDark
            ? '0 10px 30px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.16)'
            : '0 10px 28px rgba(37, 117, 252, 0.10), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
        }
      : {
          shadowColor: colors.primary,
          shadowOpacity: isDark ? 0.25 : 0.12,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 5,
        };

  if (Platform.OS !== 'web') {
    return (
      <View
        style={[
          styles.outer,
          { borderRadius: radius, borderColor: borderCol },
          webGlassStyle as ViewStyle,
          style,
        ]}
      >
        <BlurView
          intensity={intensity}
          tint={isDark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
        <View style={[styles.innerTint, { backgroundColor: bg, borderRadius: radius }]}>
          {children}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius: radius,
          borderColor: borderCol,
          backgroundColor: bg,
        },
        webGlassStyle as ViewStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  outer: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  innerTint: {
    flex: 1,
  },
});
