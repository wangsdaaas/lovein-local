export interface ThemeColors {
  bg: string;
  heroBg: string;
  heroRingOuter: string;
  heroRingMid: string;
  heroRingInner: string;
  heroGlass: string;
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
  bg: '#F8F4EE',
  heroBg: '#8B6043',
  heroRingOuter: 'rgba(255, 255, 255, 0.08)',
  heroRingMid: 'rgba(255, 255, 255, 0.16)',
  heroRingInner: 'rgba(255, 255, 255, 0.24)',
  heroGlass: 'rgba(255, 255, 255, 0.16)',
  surface: '#FFFFFF',
  surfaceAlt: '#F2EAE0',
  surfaceElevated: '#FFFDF9',
  border: '#E6DACD',
  text: '#281A12',
  textSecondary: '#5D483A',
  textMuted: '#8D796C',
  primary: '#926247',
  primarySoft: '#F1E3D8',
  primaryText: '#FFFFFF',
  accent: '#B87D56',
  success: '#2E7D5B',
  successSoft: '#E2F3EB',
  warning: '#C07A20',
  warningSoft: '#FBF0DC',
  danger: '#B93B3B',
  dangerSoft: '#FCE6E6',
  islandBg: '#1C130E',
  islandText: '#FBF3EC',
  tabBarBg: '#FFFDF9',
  overlayBg: 'rgba(24, 15, 10, 0.88)',
};

export const DARK_THEME: ThemeColors = {
  bg: '#0C0908',
  heroBg: '#83593E',
  heroRingOuter: 'rgba(255, 255, 255, 0.07)',
  heroRingMid: 'rgba(255, 255, 255, 0.14)',
  heroRingInner: 'rgba(255, 255, 255, 0.22)',
  heroGlass: 'rgba(255, 255, 255, 0.14)',
  surface: '#14100E',
  surfaceAlt: '#1C1613',
  surfaceElevated: '#231B17',
  border: '#2B221D',
  text: '#F9F3EE',
  textSecondary: '#C8B6A8',
  textMuted: '#8A786B',
  primary: '#B98766',
  primarySoft: '#2E2119',
  primaryText: '#FFFFFF',
  accent: '#D8A684',
  success: '#5CC494',
  successSoft: '#162F23',
  warning: '#E5A84B',
  warningSoft: '#332410',
  danger: '#E36B6B',
  dangerSoft: '#391A1A',
  islandBg: '#090706',
  islandText: '#FDF6F0',
  tabBarBg: '#0F0B0A',
  overlayBg: 'rgba(8, 6, 5, 0.94)',
};
