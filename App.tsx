import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/core/store';
import { DynamicIslandPill } from './src/components/DynamicIslandPill';
import { AppLockOverlay } from './src/components/AppLockOverlay';
import { LockScreen } from './src/screens/LockScreen';
import { DevicesScreen } from './src/screens/DevicesScreen';
import { JournalScreen } from './src/screens/JournalScreen';
import { TrackScreen } from './src/screens/TrackScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

type TabKey = 'lock' | 'devices' | 'journal' | 'track' | 'settings';

const MainShell: React.FC = () => {
  const { ready, colors, isDark, t, activeLock } = useApp();
  const [tab, setTab] = useState<TabKey>('lock');

  if (!ready) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
    { key: 'lock', label: t.tabs.lock, icon: activeLock ? 'lock-closed' : 'lock-open-outline' },
    { key: 'devices', label: t.tabs.devices, icon: 'bluetooth-outline' },
    { key: 'journal', label: t.tabs.journal, icon: 'book-outline' },
    { key: 'track', label: t.tabs.track, icon: 'walk-outline' },
    { key: 'settings', label: t.tabs.settings, icon: 'shield-checkmark-outline' },
  ];

  const topSafeBg = tab === 'lock' ? colors.heroBg : colors.bg;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: topSafeBg }]} edges={['top']}>
      <StatusBar style={tab === 'lock' || isDark ? 'light' : 'dark'} />

      {/* Persistent Dynamic Island / Live Activity Pill */}
      <DynamicIslandPill onPress={() => setTab('lock')} />

      {/* Active Screen */}
      <View style={[styles.body, { backgroundColor: colors.bg }]}>
        {tab === 'lock' && <LockScreen />}
        {tab === 'devices' && <DevicesScreen />}
        {tab === 'journal' && <JournalScreen />}
        {tab === 'track' && <TrackScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </View>

      {/* Bottom Tab Bar */}
      <SafeAreaView
        edges={['bottom']}
        style={[
          styles.tabBarWrap,
          { backgroundColor: colors.tabBarBg, borderTopColor: colors.border },
        ]}
      >
        <View style={styles.tabBar}>
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                style={styles.tabItem}
              >
                <View style={styles.tabIconWrap}>
                  <Ionicons
                    name={item.icon}
                    size={21}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  {item.key === 'lock' && activeLock ? (
                    <View
                      style={[
                        styles.liveDot,
                        {
                          backgroundColor:
                            activeLock.status === 'ready_to_unlock' ? colors.success : colors.primary,
                        },
                      ]}
                    />
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? colors.primary : colors.textMuted, fontWeight: active ? '700' : '500' },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>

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
  tabBarWrap: {
    borderTopWidth: 1,
  },
  tabBar: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingBottom: 10,
    justifyContent: 'space-around',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 58,
  },
  tabIconWrap: {
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    top: -2,
    right: -5,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tabLabel: {
    fontSize: 11,
  },
});
