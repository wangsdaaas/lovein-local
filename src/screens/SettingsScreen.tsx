import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { LocalAppLock } from '../native/localAppLock';
import { LocalClock } from '../native/localClock';
import { LocalSealed } from '../native/localSealed';
import { LocalLive } from '../native/localLive';
import { LocalTrack } from '../native/localTrack';
import { LocalStorage } from '../native/localStorage';
import { LiquidGlass } from '../components/LiquidGlass';
import { formatBytes } from '../core/format';

export const SettingsScreen: React.FC = () => {
  const {
    colors,
    t,
    settings,
    hasPinSet,
    setupAppPin,
    disableAndClearPin,
    lockAppNow,
    updateSettings,
    updateAppLockSettings,
    exportBackupJson,
    importBackupJson,
    wipeAllLocalData,
  } = useApp();

  const [storageBytes, setStorageBytes] = useState(0);
  const [storageKeys, setStorageKeys] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [showPinModal, setShowPinModal] = useState(false);
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinErr, setPinErr] = useState<string | null>(null);

  const [showBackupModal, setShowBackupModal] = useState<'export' | 'import' | null>(null);
  const [backupText, setBackupText] = useState('');
  const [showWipeModal, setShowWipeModal] = useState(false);

  const refreshStats = async () => {
    const st = await LocalStorage.getStorageStats();
    setStorageBytes(st.usedBytes);
    setStorageKeys(st.keysCount);
  };

  useEffect(() => {
    void refreshStats();
  }, [settings]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleSavePin = async () => {
    const clean1 = pin1.replace(/[^0-9]/g, '');
    const clean2 = pin2.replace(/[^0-9]/g, '');
    if (clean1.length < 4 || clean1.length > 6 || clean1 !== clean2) {
      setPinErr(t.settings.pinMismatch);
      return;
    }
    await setupAppPin(clean1);
    setPin1('');
    setPin2('');
    setPinErr(null);
    setShowPinModal(false);
    showToast(t.settings.pinSaved);
  };

  const handleExport = () => {
    const json = exportBackupJson();
    setBackupText(json);
    setShowBackupModal('export');
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lovein-local-backup-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } catch {
        // Modal still displays raw JSON
      }
    }
  };

  const handleImport = async () => {
    const ok = await importBackupJson(backupText);
    if (ok) {
      setShowBackupModal(null);
      setBackupText('');
      showToast('Backup restored locally');
      void refreshStats();
    } else {
      showToast('Invalid backup JSON');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.screenTitle, { color: colors.text }]}>{t.settings.title}</Text>

      {toast ? (
        <View style={[styles.toast, { backgroundColor: colors.islandBg, borderColor: colors.primary }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.islandText, flex: 1 }}>
            {toast}
          </Text>
        </View>
      ) : null}

      {/* App Privacy Lock Section */}
      <LiquidGlass contentStyle={styles.cardInner}>
        <View style={styles.sectionHead}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.appLockSection}</Text>
        </View>

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings.enableAppLock}</Text>
          <Switch
            value={settings.appLock.enabled && hasPinSet}
            onValueChange={(val) => {
              if (val && !hasPinSet) {
                setShowPinModal(true);
              } else {
                updateAppLockSettings({ enabled: val });
              }
            }}
          />
        </View>

        <View style={styles.btnRow}>
          <Pressable
            onPress={() => setShowPinModal(true)}
            style={[styles.btn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryText }}>
              {t.settings.setPinBtn}
            </Text>
          </Pressable>
          {hasPinSet ? (
            <>
              <Pressable
                onPress={lockAppNow}
                style={[styles.btn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  {t.settings.lockNowBtn}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void disableAndClearPin()}
                style={[styles.btn, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.danger }}>
                  {t.settings.clearPinBtn}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings.biometricToggle}</Text>
          <Switch
            value={settings.appLock.biometricEnabled}
            onValueChange={(v) => updateAppLockSettings({ biometricEnabled: v })}
          />
        </View>

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings.privacyBlurToggle}</Text>
          <Switch
            value={settings.appLock.privacyBlurEnabled}
            onValueChange={(v) => updateAppLockSettings({ privacyBlurEnabled: v })}
          />
        </View>

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings.screenCaptureToggle}</Text>
          <Switch
            value={settings.appLock.preventScreenCapture}
            onValueChange={(v) => updateAppLockSettings({ preventScreenCapture: v })}
          />
        </View>

        <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>
          {t.settings.autoLockTimeout}
        </Text>
        <View style={styles.chipRow}>
          {[
            { sec: 0, label: t.settings.timeoutImmediate },
            { sec: 60, label: t.settings.timeout1m },
            { sec: 300, label: t.settings.timeout5m },
          ].map((opt) => {
            const sel = settings.appLock.autoLockTimeoutSec === opt.sec;
            return (
              <Pressable
                key={opt.sec}
                onPress={() => updateAppLockSettings({ autoLockTimeoutSec: opt.sec })}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </LiquidGlass>

      {/* Appearance & Language */}
      <LiquidGlass contentStyle={styles.cardInner}>
        <View style={styles.sectionHead}>
          <Ionicons name="color-palette-outline" size={18} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.appearanceSection}</Text>
        </View>

        <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>{t.settings.language}</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'zh-Hans', label: '简体中文' },
              { id: 'en', label: 'English' },
            ] as const
          ).map((lang) => {
            const sel = settings.language === lang.id;
            return (
              <Pressable
                key={lang.id}
                onPress={() => updateSettings({ language: lang.id })}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                  {lang.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>{t.settings.theme}</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'system', label: t.settings.themeSystem },
              { id: 'light', label: t.settings.themeLight },
              { id: 'dark', label: t.settings.themeDark },
            ] as const
          ).map((th) => {
            const sel = settings.themeMode === th.id;
            return (
              <Pressable
                key={th.id}
                onPress={() => updateSettings({ themeMode: th.id })}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                  {th.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings.liveActivityToggle}</Text>
          <Switch
            value={settings.liveActivityEnabled}
            onValueChange={(v) => updateSettings({ liveActivityEnabled: v })}
          />
        </View>
      </LiquidGlass>

      {/* Storage & Cache */}
      <LiquidGlass contentStyle={styles.cardInner}>
        <View style={styles.sectionHead}>
          <Ionicons name="server-outline" size={18} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.storageSection}</Text>
        </View>
        <Text style={{ fontSize: 13, color: colors.textSecondary }}>
          {t.settings.currentUsage}: {formatBytes(storageBytes)} ({storageKeys} keys)
        </Text>
        <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>
          {t.settings.cacheLimit}: {settings.imageCacheLimitMB} MB
        </Text>
        <View style={styles.chipRow}>
          {[64, 128, 256, 512].map((mb) => {
            const sel = settings.imageCacheLimitMB === mb;
            return (
              <Pressable
                key={mb}
                onPress={() => updateSettings({ imageCacheLimitMB: mb })}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                    borderColor: sel ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                  {mb} MB
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={async () => {
            await LocalStorage.clearCache();
            await refreshStats();
            showToast('Cache cleared');
          }}
          style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
            {t.settings.clearCacheBtn}
          </Text>
        </Pressable>
      </LiquidGlass>

      {/* Backup & Data Ownership */}
      <LiquidGlass contentStyle={styles.cardInner}>
        <View style={styles.sectionHead}>
          <Ionicons name="archive-outline" size={18} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.backupSection}</Text>
        </View>
        <View style={styles.btnRow}>
          <Pressable
            onPress={handleExport}
            style={[styles.btn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
              {t.settings.exportJson}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setBackupText('');
              setShowBackupModal('import');
            }}
            style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
              {t.settings.importJson}
            </Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => setShowWipeModal(true)}
          style={[styles.btn, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.danger }}>
            {t.settings.wipeAll}
          </Text>
        </Pressable>
      </LiquidGlass>

      {/* Native Architecture Status */}
      <LiquidGlass contentStyle={styles.cardInner}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.architectureNote}</Text>
        {[
          { name: 'LocalAppLock (PBKDF2 / Face ID)', native: LocalAppLock.isNativeAvailable },
          { name: 'LocalClock (SystemUptime Anti-Tamper)', native: LocalClock.isNativeAvailable },
          { name: 'LocalSealed (CryptoKit / WebCrypto AES-256-GCM)', native: LocalSealed.isNativeAvailable },
          { name: 'LocalLive (ActivityKit Dynamic Island)', native: LocalLive.isNativeAvailable },
          { name: 'LocalTrack (CoreLocation + CMPedometer)', native: LocalTrack.isNativeAvailable },
          { name: 'LocalStorage (Cache Quota Manager)', native: LocalStorage.isNativeAvailable },
        ].map((m) => (
          <View key={m.name} style={styles.row}>
            <Text style={{ fontSize: 12, color: colors.textSecondary, flex: 1 }}>{m.name}</Text>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: m.native ? colors.success : colors.primary,
              }}
            >
              {m.native ? 'iOS Swift Native' : Platform.OS === 'web' ? 'Web Runtime' : 'Expo JS Bridge'}
            </Text>
          </View>
        ))}
      </LiquidGlass>

      {/* PIN Setup Modal */}
      <Modal visible={showPinModal} transparent animationType="fade" onRequestClose={() => setShowPinModal(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShowPinModal(false);
            }}
          />
          <LiquidGlass variant="card" intensity={72} style={styles.modalCardWrap} contentStyle={styles.modalCardInner}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t.settings.pinSetupTitle}</Text>
            <Text style={{ fontSize: 12, color: colors.textMuted, marginVertical: 8 }}>
              {t.settings.pinSetupDesc}
            </Text>
            <TextInput
              value={pin1}
              onChangeText={(v) => {
                setPinErr(null);
                setPin1(v.replace(/[^0-9]/g, '').slice(0, 6));
              }}
              placeholder={t.settings.pinPlaceholder}
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              keyboardType="number-pad"
              style={[
                styles.input,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
              ]}
            />
            <TextInput
              value={pin2}
              onChangeText={(v) => {
                setPinErr(null);
                setPin2(v.replace(/[^0-9]/g, '').slice(0, 6));
              }}
              placeholder={t.settings.pinConfirmPlaceholder}
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              keyboardType="number-pad"
              style={[
                styles.input,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
              ]}
            />
            {pinErr ? <Text style={{ fontSize: 12, color: colors.danger }}>{pinErr}</Text> : null}
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setShowPinModal(false)}
                style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSavePin()}
                style={[styles.btn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
              >
                <Text style={{ color: colors.primaryText, fontWeight: '700' }}>{t.common.save}</Text>
              </Pressable>
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>

      {/* Export / Import Backup Modal */}
      <Modal visible={Boolean(showBackupModal)} transparent animationType="fade" onRequestClose={() => setShowBackupModal(null)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShowBackupModal(null);
            }}
          />
          <LiquidGlass variant="card" intensity={72} style={styles.modalCardWrap} contentStyle={styles.modalCardInner}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>
              {showBackupModal === 'export' ? t.settings.exportJson : t.settings.importJson}
            </Text>
            <TextInput
              value={backupText}
              onChangeText={setBackupText}
              editable={showBackupModal === 'import'}
              multiline
              style={[
                styles.input,
                {
                  minHeight: 160,
                  fontFamily: 'monospace',
                  fontSize: 11,
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setShowBackupModal(null)}
                style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.close}</Text>
              </Pressable>
              {showBackupModal === 'import' ? (
                <Pressable
                  onPress={() => void handleImport()}
                  style={[styles.btn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                >
                  <Text style={{ color: colors.primaryText, fontWeight: '700' }}>{t.common.confirm}</Text>
                </Pressable>
              ) : null}
            </View>
          </LiquidGlass>
        </KeyboardAvoidingView>
      </Modal>

      {/* Wipe Confirm Modal */}
      <Modal visible={showWipeModal} transparent animationType="fade" onRequestClose={() => setShowWipeModal(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowWipeModal(false)} />
          <LiquidGlass variant="card" intensity={72} style={styles.modalCardWrap} contentStyle={styles.modalCardInner}>
            <Text style={[styles.cardTitle, { color: colors.danger }]}>{t.settings.wipeAll}</Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, marginVertical: 12 }}>
              {t.settings.wipeConfirm}
            </Text>
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setShowWipeModal(false)}
                style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t.common.cancel}</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  setShowWipeModal(false);
                  await wipeAllLocalData();
                  void refreshStats();
                  showToast('All local data wiped');
                }}
                style={[styles.btn, { backgroundColor: colors.danger, borderColor: colors.danger }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.common.confirm}</Text>
              </Pressable>
            </View>
          </LiquidGlass>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 120, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  cardInner: { padding: 16, gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowLabel: { fontSize: 13, flex: 1 },
  smallLabel: { fontSize: 12, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btn: { flex: 1, minWidth: 100, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  modalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCardWrap: { width: '100%', maxWidth: 420 },
  modalCardInner: { padding: 20, gap: 8 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
});
