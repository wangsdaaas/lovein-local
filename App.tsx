import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/core/store';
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
  const topSafeBg = hasBlueHero ? (isDark ? '#1A52B8' : '#3B8CFF') : colors.bg;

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
      <Pressable key={key} onPress={() => setTab(key)} style={styles.tabItem}>
        <Ionicons
          name={active ? activeIcon : icon}
          size={21}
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
      ? { boxShadow: '0 8px 22px rgba(37, 117, 252, 0.42), inset 0 1px 2px rgba(255,255,255,0.65)' }
      : {
          shadowColor: '#2575FC',
          shadowOpacity: 0.42,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: topSafeBg }]} edges={['top']}>
      <StatusBar style={hasBlueHero || isDark ? 'light' : 'dark'} />

      {/* Persistent Dynamic Island / Live Activity Pill */}
      <DynamicIslandPill onPress={() => openLockView(false)} />

      {/* Active Screen */}
      <View style={[styles.body, { backgroundColor: colors.bg }]}>
        {tab === 'home' && (
          <HomeScreen
            onOpenLock={openLockView}
            onOpenJournal={() => setTab('journal')}
            onOpenTrack={() => setTab('track')}
            onOpenSettings={() => setTab('settings')}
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

      {/* Floating Liquid Glass Bottom Navigation Bar (4 tabs + center '+' lock orb; no standalone BLE tab) */}
      <View style={styles.floatingDockOuter} pointerEvents="box-none">
        <SafeAreaView edges={['bottom']} style={styles.floatingDockSafe}>
          <View style={styles.dockAnchor}>
            <LiquidGlass variant="pill" intensity={50} style={styles.floatingBar}>
              <View style={styles.tabBarRow}>
                {renderTabButton('home', isZh ? '首页' : 'Home', 'home-outline', 'home')}
                {renderTabButton('journal', isZh ? '日记' : 'Journal', 'book-outline', 'book')}

                {/* Spacer for elevated center orb */}
                <View style={{ width: 64 }} />

                {renderTabButton('track', isZh ? '轨迹' : 'Track', 'walk-outline', 'walk')}
                {renderTabButton('settings', isZh ? '我的' : 'Me', 'person-outline', 'person')}
              </View>
            </LiquidGlass>

            {/* Elevated Liquid Glass '+' / Lock Orb (matching screenshot 2) */}
            <Pressable
              onPress={() => openLockView(!activeLock)}
              style={[
                styles.centerOrb,
                { backgroundColor: colors.primary },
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
        </SafeAreaView>
      </View>

      {/* Full-screen App Privacy Lock & Background Blur Curtain */}
      <AppLockOverlay />
    </SafeAreaView>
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
  },
  body: {
    flex: 1,
  },
  floatingDockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  floatingDockSafe: {
    width: '100%',
    maxWidth: 460,
  },
  dockAnchor: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBar: {
    width: '100%',
  },
  tabBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 56,
  },
  tabLabel: {
    fontSize: 11,
  },
  centerOrb: {
    position: 'absolute',
    top: -16,
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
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
