import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/core/store';
import { AmbientBackdrop } from './src/components/AmbientBackdrop';
import { DynamicIslandPill } from './src/components/DynamicIslandPill';
import { AppLockOverlay } from './src/components/AppLockOverlay';
import { LiquidGlass } from './src/components/LiquidGlass';
import { HomeScreen } from './src/screens/HomeScreen';
import { LockScreen } from './src/screens/LockScreen';
import { JournalScreen } from './src/screens/JournalScreen';
import { TrackScreen } from './src/screens/TrackScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

type TabKey = 'home' | 'journal' | 'lock' | 'track' | 'settings';

const MainShell: React.FC = () => {
  const { ready, colors, isDark, settings, activeLock } = useApp();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [autoOpenLockCreator, setAutoOpenLockCreator] = useState(false);

  const isZh = settings.language === 'zh-Hans';

  if (!ready) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const hasBlueHero = tab === 'home' || tab === 'lock';
  const topSafeBg = hasBlueHero ? (isDark ? '#1A52B8' : '#3C8DFF') : 'transparent';

  const openLockView = (openCreator = false) => {
    setAutoOpenLockCreator(Boolean(openCreator && !activeLock));
    setTab('lock');
  };

  const renderTabButton = (
    key: TabKey,
    label: string,
    icon: keyof typeof Ionicons.glyphMap,
    activeIcon: keyof typeof Ionicons.glyphMap
  ) => {
    const active = tab === key;
    return (
      <Pressable
        key={key}
        hitSlop={6}
        onPress={() => setTab(key)}
        style={[
          styles.tabItem,
          active && { backgroundColor: colors.primarySoft },
        ]}
      >
        <Ionicons
          name={active ? activeIcon : icon}
          size={20}
          color={active ? colors.primary : colors.textMuted}
        />
        <Text
          style={[
            styles.tabLabel,
            {
              color: active ? colors.primary : colors.textMuted,
              fontWeight: active ? '800' : '600',
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  const centerOrbShadow: Record<string, unknown> =
    Platform.OS === 'web'
      ? { boxShadow: '0 10px 26px rgba(37, 117, 252, 0.45), inset 0 1.5px 2px rgba(255,255,255,0.75)' }
      : {
          shadowColor: '#1E64D8',
          shadowOpacity: 0.44,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        };

  return (
    <View style={styles.root}>
      {/* Full-bleed atmospheric blue-white mesh backdrop behind ALL screens for true Liquid Glass refraction */}
      <AmbientBackdrop />

      <StatusBar style={hasBlueHero || isDark ? 'light' : 'dark'} />

      {/* Top safe-area inset bar matching blue hero or transparent mesh */}
      <View style={{ height: insets.top, backgroundColor: topSafeBg }} />

      {/* Persistent Dynamic Island / Live Activity Pill */}
      <DynamicIslandPill onPress={() => openLockView(false)} />

      {/* Active Screen Container (transparent so AmbientBackdrop shines through LiquidGlass surfaces) */}
      <View style={styles.body}>
        {tab === 'home' && (
          <HomeScreen
            onOpenLock={openLockView}
            onOpenJournal={() => setTab('journal')}
            onOpenTrack={() => setTab('track')}
          />
        )}
        {tab === 'lock' && (
          <LockScreen
            onBack={() => setTab('home')}
            autoOpenCreator={autoOpenLockCreator}
            onConsumedAutoOpen={() => setAutoOpenLockCreator(false)}
          />
        )}
        {tab === 'journal' && <JournalScreen />}
        {tab === 'track' && <TrackScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </View>

      {/* Floating Liquid Glass Bottom Navigation Dock (100% inside UIKit hit-test bounds!) */}
      <View
        style={[
          styles.floatingDockOuter,
          { paddingBottom: Math.max(10, insets.bottom + 4) },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.dockAnchor} pointerEvents="box-none">
          <LiquidGlass variant="dock" intensity={68} style={styles.floatingBar}>
            <View style={styles.tabBarRow}>
              {renderTabButton('home', isZh ? '首页' : 'Home', 'home-outline', 'home')}
              {renderTabButton('journal', isZh ? '日记' : 'Journal', 'book-outline', 'book')}

              {/* Spacer for elevated center orb */}
              <View style={{ width: 68 }} />

              {renderTabButton('track', isZh ? '轨迹' : 'Track', 'walk-outline', 'walk')}
              {renderTabButton('settings', isZh ? '我的' : 'Me', 'person-outline', 'person')}
            </View>
          </LiquidGlass>

          {/* Elevated Liquid Glass '+' / Lock Orb — positioned at top: 0 inside paddingTop: 18 dockAnchor so 100% of orb is inside iOS hit bounds */}
          <Pressable
            hitSlop={6}
            onPress={() => openLockView(!activeLock)}
            style={({ pressed }) => [
              styles.centerOrb,
              {
                backgroundColor: colors.primary,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
              centerOrbShadow,
            ]}
          >
            <Ionicons
              name={activeLock ? 'lock-closed' : 'add'}
              size={activeLock ? 24 : 30}
              color="#FFFFFF"
            />
            {activeLock ? (
              <View
                style={[
                  styles.orbLiveDot,
                  {
                    backgroundColor:
                      activeLock.status === 'ready_to_unlock' ? '#4ADE80' : '#FBBF24',
                  },
                ]}
              />
            ) : null}
          </Pressable>
        </View>
      </View>

      {/* Full-screen App Privacy Lock & Background Blur Curtain */}
      <AppLockOverlay />
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: {
    flex: 1,
    position: 'relative',
  },
  body: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  floatingDockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  dockAnchor: {
    width: '100%',
    maxWidth: 460,
    paddingTop: 18,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  floatingBar: {
    width: '100%',
  },
  tabBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 58,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  tabLabel: {
    fontSize: 11,
  },
  centerOrb: {
    position: 'absolute',
    top: 0,
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  orbLiveDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
