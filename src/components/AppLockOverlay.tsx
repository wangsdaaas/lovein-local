import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';

export const AppLockOverlay: React.FC = () => {
  const {
    colors,
    t,
    settings,
    isAppLocked,
    isPrivacyCurtainVisible,
    unlockAppWithPin,
    unlockAppWithBiometric,
    dismissPrivacyCurtain,
  } = useApp();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isAppLocked && !isPrivacyCurtainVisible) return null;

  // Privacy curtain (shown when returning from background if app lock isn't triggered)
  if (!isAppLocked && isPrivacyCurtainVisible) {
    return (
      <Pressable
        onPress={dismissPrivacyCurtain}
        style={[styles.fullOverlay, { backgroundColor: colors.overlayBg }]}
      >
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="eye-off" size={38} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text, marginTop: 12 }]}>
            {t.appLock.privacyCurtain}
          </Text>
        </View>
      </Pressable>
    );
  }

  const submitPin = async (candidate: string) => {
    if (busy || candidate.length < 4) return;
    setBusy(true);
    setError(null);
    const ok = await unlockAppWithPin(candidate);
    setBusy(false);
    if (ok) {
      setPin('');
    } else {
      setError(t.appLock.wrongPin);
      setPin('');
    }
  };

  const handleDigit = (d: string) => {
    setError(null);
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
  };

  const handleBiometric = async () => {
    setError(null);
    const res = await unlockAppWithBiometric();
    if (!res.success && res.error) {
      setError(res.error);
    }
  };

  return (
    <View style={[styles.fullOverlay, { backgroundColor: colors.overlayBg }]}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{t.appLock.lockedTitle}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {t.appLock.lockedSubtitle}
        </Text>

        {/* PIN dots + hidden/keyboard input */}
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  borderColor: idx < pin.length ? colors.primary : colors.border,
                  backgroundColor: idx < pin.length ? colors.primary : 'transparent',
                },
              ]}
            />
          ))}
        </View>

        <TextInput
          value={pin}
          onChangeText={(txt) => {
            setError(null);
            setPin(txt.replace(/[^0-9]/g, '').slice(0, 6));
          }}
          placeholder={t.appLock.enterPin}
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          keyboardType="number-pad"
          maxLength={6}
          onSubmitEditing={() => void submitPin(pin)}
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: error ? colors.danger : colors.border,
              color: colors.text,
            },
          ]}
        />

        {error ? <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text> : null}

        {/* Tactile numeric keypad */}
        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
            <Pressable
              key={key}
              onPress={() => {
                if (key === 'C') {
                  setPin('');
                  setError(null);
                } else if (key === '⌫') {
                  setPin((p) => p.slice(0, -1));
                } else {
                  handleDigit(key);
                }
              }}
              style={[
                styles.keyBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.keyText, { color: colors.text }]}>{key}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => void submitPin(pin)}
          disabled={pin.length < 4 || busy}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: pin.length >= 4 ? colors.primary : colors.border,
            },
          ]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
            {t.appLock.unlockBtn}
          </Text>
        </Pressable>

        {settings.appLock.biometricEnabled ? (
          <Pressable onPress={() => void handleBiometric()} style={styles.bioBtn}>
            <Ionicons name="scan-outline" size={18} color={colors.primary} />
            <Text style={[styles.bioText, { color: colors.primary }]}>
              {t.appLock.useBiometric}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fullOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 370,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  input: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'center',
    fontSize: 15,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
    marginVertical: 8,
  },
  keyBtn: {
    width: '30.5%',
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  keyText: {
    fontSize: 18,
    fontWeight: '600',
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  bioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingVertical: 6,
  },
  bioText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
