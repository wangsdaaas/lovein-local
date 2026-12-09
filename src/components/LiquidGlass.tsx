import React, { useId } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useApp } from '../core/store';

interface Props {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
  variant?: 'card' | 'pill' | 'hero' | 'sheet' | 'dock';
}

/**
 * True iOS 26-inspired Liquid Glass surface:
 * - Outer shadow container (never clips iOS drop shadows)
 * - Inner rounded glass shell with native iOS `systemUltraThinMaterial*` BlurView (`pointerEvents="none"`)
 * - Subtle top-to-bottom specular highlight gradient (`pointerEvents="none"`) with unique gradient ID
 * - NO `flex: 1` trap on intrinsic-height content, guaranteeing 100% reliable iOS touch hit-testing.
 */
export const LiquidGlass: React.FC<Props> = ({
  children,
  style,
  contentStyle,
  intensity = 62,
  variant = 'card',
}) => {
  const { isDark } = useApp();
  const rawId = useId();
  const gradId = `lg_${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  const radius =
    variant === 'pill' || variant === 'dock' ? 999 : variant === 'sheet' ? 30 : 24;

  const tintFill =
    variant === 'hero'
      ? 'rgba(255, 255, 255, 0.20)'
      : variant === 'sheet'
        ? isDark
          ? 'rgba(11, 24, 46, 0.88)'
          : 'rgba(245, 250, 255, 0.88)'
        : variant === 'dock'
          ? isDark
            ? 'rgba(13, 28, 52, 0.62)'
            : 'rgba(255, 255, 255, 0.52)'
          : isDark
            ? 'rgba(18, 36, 66, 0.48)'
            : 'rgba(255, 255, 255, 0.44)';

  const borderColor =
    variant === 'hero'
      ? 'rgba(255, 255, 255, 0.46)'
      : isDark
        ? 'rgba(147, 197, 253, 0.28)'
        : 'rgba(255, 255, 255, 0.90)';

  const outerShadow: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 12px 32px rgba(0, 0, 0, 0.36), inset 0 1px 1px rgba(255, 255, 255, 0.22)'
            : variant === 'dock'
              ? '0 14px 36px rgba(37, 117, 252, 0.22), inset 0 1.5px 1px rgba(255, 255, 255, 0.98)'
              : variant === 'hero'
                ? '0 8px 24px rgba(15, 58, 138, 0.18), inset 0 1px 1px rgba(255, 255, 255, 0.52)'
                : '0 10px 28px rgba(37, 117, 252, 0.13), inset 0 1.5px 1px rgba(255, 255, 255, 0.96)',
        } as unknown as ViewStyle)
      : {
          shadowColor: isDark ? '#000000' : '#1E64D8',
          shadowOpacity: isDark ? 0.34 : variant === 'dock' ? 0.22 : variant === 'hero' ? 0.16 : 0.14,
          shadowRadius: variant === 'dock' ? 20 : 14,
          shadowOffset: { width: 0, height: variant === 'dock' ? 10 : 6 },
          elevation: variant === 'dock' ? 10 : 5,
        };

  const webBlur: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${variant === 'dock' ? 28 : 22}px) saturate(210%)`,
          WebkitBackdropFilter: `blur(${variant === 'dock' ? 28 : 22}px) saturate(210%)`,
        } as unknown as ViewStyle)
      : {};

  const sheetCorners: ViewStyle =
    variant === 'sheet'
      ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
      : {};

  return (
    <View style={[styles.shadowWrap, { borderRadius: radius }, sheetCorners, outerShadow, style]}>
      <View
        style={[
          styles.clipShell,
          {
            borderRadius: radius,
            borderColor,
            backgroundColor: tintFill,
          },
          sheetCorners,
          webBlur,
        ]}
      >
        {Platform.OS !== 'web' ? (
          <BlurView
            pointerEvents="none"
            intensity={intensity}
            tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {/* Specular liquid glass top highlight sheen (never intercepts touches) */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg pointerEvents="none" width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0.2" y2="1">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.18 : 0.68} />
                <Stop offset="34%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.04 : 0.18} />
                <Stop offset="100%" stopColor="#93C5FD" stopOpacity={isDark ? 0.03 : 0.08} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
          </Svg>
        </View>

        <View style={[styles.contentLayer, contentStyle]}>{children}</View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  shadowWrap: {
    backgroundColor: 'transparent',
  },
  clipShell: {
    borderWidth: 1.2,
    overflow: 'hidden',
    position: 'relative',
  },
  contentLayer: {
    position: 'relative',
    zIndex: 1,
  },
});
