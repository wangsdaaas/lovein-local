import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';

interface NativeLocalAppLock {
  setPin(pin: string): Promise<boolean>;
  verifyPin(pin: string): Promise<boolean>;
  hasPin(): Promise<boolean>;
  clearPin(): Promise<boolean>;
  authenticateBiometric(reason: string): Promise<{ success: boolean; error?: string }>;
  setPrivacyShieldEnabled(enabled: boolean): void;
}

const nativeMod = requireOptionalNativeModule<NativeLocalAppLock>('LocalAppLock');
const FALLBACK_KEY = 'lovein.local.applock.pbkdf2.v1';
const PBKDF2_ROUNDS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Fallback(pin: string, saltHex: string, rounds: number): Promise<string> {
  // Prefer Web Crypto PBKDF2-HMAC-SHA256 when available (real 100k-round KDF in browser)
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const enc = new TextEncoder();
    const baseKey = await globalThis.crypto.subtle.importKey(
      'raw',
      enc.encode(pin),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(saltHex);
    const saltBuf = saltBytes.buffer.slice(
      saltBytes.byteOffset,
      saltBytes.byteOffset + saltBytes.byteLength
    ) as ArrayBuffer;
    const bits = await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: saltBuf, iterations: rounds },
      baseKey,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }
  // Fallback for runtimes without SubtleCrypto (e.g. Expo Go Android/iOS without dev build)
  let digest = `${saltHex}:${pin}`;
  const iter = Math.min(rounds, 2000);
  for (let i = 0; i < iter; i++) {
    digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${digest}:${saltHex}`);
  }
  return digest;
}

async function randomSaltHex(): Promise<string> {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return bytesToHex(bytes);
  }
  const rnd = await Crypto.getRandomBytesAsync(16);
  return bytesToHex(rnd);
}

async function writeSecret(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(FALLBACK_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(FALLBACK_KEY, value);
}

async function readSecret(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(FALLBACK_KEY);
  }
  return SecureStore.getItemAsync(FALLBACK_KEY);
}

async function deleteSecret(): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(FALLBACK_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(FALLBACK_KEY);
}

export const LocalAppLock = {
  isNativeAvailable: Boolean(nativeMod),

  async setPin(pin: string): Promise<boolean> {
    if (nativeMod) {
      return nativeMod.setPin(pin);
    }
    const saltHex = await randomSaltHex();
    const derived = await derivePbkdf2Fallback(pin, saltHex, PBKDF2_ROUNDS);
    await writeSecret(`${PBKDF2_ROUNDS}:${saltHex}:${derived}`);
    return true;
  },

  async verifyPin(pin: string): Promise<boolean> {
    if (nativeMod) {
      return nativeMod.verifyPin(pin);
    }
    const stored = await readSecret();
    if (!stored) return false;
    const [roundsStr, saltHex, expected] = stored.split(':');
    const rounds = Number(roundsStr);
    if (!rounds || !saltHex || !expected) return false;
    const actual = await derivePbkdf2Fallback(pin, saltHex, rounds);
    return constantTimeEq(actual, expected);
  },

  async hasPin(): Promise<boolean> {
    if (nativeMod) {
      return nativeMod.hasPin();
    }
    return (await readSecret()) !== null;
  },

  async clearPin(): Promise<boolean> {
    if (nativeMod) {
      return nativeMod.clearPin();
    }
    await deleteSecret();
    return true;
  },

  async isBiometricAvailable(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      return hasHw && enrolled;
    } catch {
      return false;
    }
  },

  async authenticateBiometric(reason: string): Promise<{ success: boolean; error?: string }> {
    if (nativeMod) {
      return nativeMod.authenticateBiometric(reason);
    }
    if (Platform.OS === 'web') {
      return { success: false, error: 'Biometrics require iOS / Android device' };
    }
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: reason,
        fallbackLabel: 'Use PIN',
      });
      return { success: res.success, error: res.success ? undefined : res.error };
    } catch (e) {
      return { success: false, error: String(e) };
    }
  },

  setPrivacyShieldEnabled(enabled: boolean): void {
    if (nativeMod) {
      nativeMod.setPrivacyShieldEnabled(enabled);
    }
  },

  async setScreenCaptureProtection(prevent: boolean): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      if (prevent) {
        await ScreenCapture.preventScreenCaptureAsync('lovein-local-privacy');
      } else {
        await ScreenCapture.allowScreenCaptureAsync('lovein-local-privacy');
      }
    } catch {
      // Ignore on unsupported simulators
    }
  },
};
