import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useApp } from '../core/store';

/**
 * Luminous blue-white atmospheric mesh backdrop rendered behind all screens.
 * Gives iOS native BlurView and Web backdrop-filter rich soft azure/cyan/white
 * color depth to refract cleanly for a true Liquid Glass appearance.
 */
export const AmbientBackdrop: React.FC = () => {
  const { isDark } = useApp();

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="baseMesh" x1="0" y1="0" x2="0.8" y2="1">
            <Stop offset="0%" stopColor={isDark ? '#061224' : '#E2EFFF'} />
            <Stop offset="48%" stopColor={isDark ? '#0B1D3B' : '#F4F9FF'} />
            <Stop offset="100%" stopColor={isDark ? '#071429' : '#D9EAFF'} />
          </LinearGradient>

          <RadialGradient id="orbTopRight" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={isDark ? '#2563EB' : '#3B82F6'} stopOpacity={isDark ? 0.42 : 0.34} />
            <Stop offset="100%" stopColor={isDark ? '#2563EB' : '#3B82F6'} stopOpacity={0} />
          </RadialGradient>

          <RadialGradient id="orbMidLeft" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={isDark ? '#0EA5E9' : '#38BDF8'} stopOpacity={isDark ? 0.36 : 0.40} />
            <Stop offset="100%" stopColor={isDark ? '#0EA5E9' : '#38BDF8'} stopOpacity={0} />
          </RadialGradient>

          <RadialGradient id="orbBottom" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={isDark ? '#3B82F6' : '#60A5FA'} stopOpacity={isDark ? 0.34 : 0.42} />
            <Stop offset="100%" stopColor={isDark ? '#3B82F6' : '#60A5FA'} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="400" height="860" fill="url(#baseMesh)" />
        <Circle cx="340" cy="175" r="215" fill="url(#orbTopRight)" />
        <Circle cx="38" cy="445" r="230" fill="url(#orbMidLeft)" />
        <Circle cx="315" cy="735" r="245" fill="url(#orbBottom)" />
      </Svg>
    </View>
  );
};
