import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { GeoPoint } from '../core/types';
import { useApp } from '../core/store';

interface Props {
  points: GeoPoint[];
  height?: number;
}

export const RouteSvgPreview: React.FC<Props> = ({ points, height = 140 }) => {
  const { colors } = useApp();

  if (points.length < 2) {
    return (
      <View
        style={[
          styles.empty,
          { height, backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={{ fontSize: 12, color: colors.textMuted }}>GPS Preview</Text>
      </View>
    );
  }

  const width = 320;
  const pad = 18;
  const lats = points.map((p) => p.latitude);
  const lons = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const latSpan = Math.max(0.0001, maxLat - minLat);
  const lonSpan = Math.max(0.0001, maxLon - minLon);

  const coords = points.map((p) => {
    const x = pad + ((p.longitude - minLon) / lonSpan) * (width - pad * 2);
    const y = height - pad - ((p.latitude - minLat) / latSpan) * (height - pad * 2);
    return { x, y };
  });

  const polylineStr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Polyline
          points={polylineStr}
          fill="none"
          stroke={colors.primary}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={first.x} cy={first.y} r={5} fill={colors.success} />
        <Circle cx={last.x} cy={last.y} r={5} fill={colors.danger} />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  empty: {
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
