export interface ThemeColors {
  bg: string;
  bgGradientTop: string;
  heroBg: string;
  heroBgDeep: string;
  heroRingOuter: string;
  heroRingMid: string;
  heroRingInner: string;
  heroGlass: string;
  glassBg: string;
  glassBorder: string;
  glassShadow: string;
  surface: string;
  surfaceAlt: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  islandBg: string;
  islandText: string;
  tabBarBg: string;
  overlayBg: string;
}

export const LIGHT_THEME: ThemeColors = {
  bg: '#EDF4FC',
  bgGradientTop: '#DCEBFF',
  heroBg: '#2F80ED',
  heroBgDeep: '#1E63D0',
  heroRingOuter: 'rgba(255, 255, 255, 0.14)',
  heroRingMid: 'rgba(255, 255, 255, 0.24)',
  heroRingInner: 'rgba(255, 255, 255, 0.34)',
  heroGlass: 'rgba(255, 255, 255, 0.24)',
  glassBg: 'rgba(255, 255, 255, 0.72)',
  glassBorder: 'rgba(255, 255, 255, 0.92)',
  glassShadow: 'rgba(30, 99, 208, 0.12)',
  surface: 'rgba(255, 255, 255, 0.80)',
  surfaceAlt: 'rgba(232, 242, 255, 0.78)',
  surfaceElevated: 'rgba(255, 255, 255, 0.92)',
  border: 'rgba(180, 210, 245, 0.65)',
  text: '#0F2342',
  textSecondary: '#3E587D',
  textMuted: '#728BAE',
  primary: '#2575FC',
  primarySoft: 'rgba(37, 117, 252, 0.12)',
  primaryText: '#FFFFFF',
  accent: '#0EA5E9',
  accentSoft: 'rgba(14, 165, 233, 0.14)',
  success: '#109E6B',
  successSoft: 'rgba(16, 158, 107, 0.14)',
  warning: '#D98218',
  warningSoft: 'rgba(217, 130, 24, 0.14)',
  danger: '#DC3B4B',
  dangerSoft: 'rgba(220, 59, 75, 0.13)',
  islandBg: 'rgba(15, 35, 66, 0.88)',
  islandText: '#F4F9FF',
  tabBarBg: 'rgba(255, 255, 255, 0.78)',
  overlayBg: 'rgba(10, 25, 47, 0.56)',
};

export const DARK_THEME: ThemeColors = {
  bg: '#08111F',
  bgGradientTop: '#0E203D',
  heroBg: '#1954B8',
  heroBgDeep: '#103982',
  heroRingOuter: 'rgba(160, 210, 255, 0.09)',
  heroRingMid: 'rgba(160, 210, 255, 0.16)',
  heroRingInner: 'rgba(185, 224, 255, 0.24)',
  heroGlass: 'rgba(255, 255, 255, 0.14)',
  glassBg: 'rgba(18, 33, 56, 0.72)',
  glassBorder: 'rgba(130, 185, 255, 0.24)',
  glassShadow: 'rgba(0, 0, 0, 0.35)',
  surface: 'rgba(19, 34, 58, 0.80)',
  surfaceAlt: 'rgba(26, 46, 77, 0.80)',
  surfaceElevated: 'rgba(30, 54, 90, 0.90)',
  border: 'rgba(84, 134, 204, 0.28)',
  text: '#F0F6FF',
  textSecondary: '#B3C9E8',
  textMuted: '#7591B8',
  primary: '#539BFF',
  primarySoft: 'rgba(83, 155, 255, 0.18)',
  primaryText: '#071426',
  accent: '#38BDF8',
  accentSoft: 'rgba(56, 189, 248, 0.18)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  islandBg: 'rgba(7, 16, 31, 0.92)',
  islandText: '#F0F7FF',
  tabBarBg: 'rgba(14, 27, 48, 0.82)',
  overlayBg: 'rgba(4, 10, 20, 0.82)',
};
