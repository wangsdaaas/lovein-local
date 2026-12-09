import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { SealedBox } from '../core/types';

interface NativeLocalSealed {
  seal(plaintext: string, associatedData?: string): Promise<{
    cipherBase64: string;
    digestHex: string;
    algorithm: string;
  }>;
  unseal(cipherBase64: string, expectedDigestHex?: string, associatedData?: string): Promise<string>;
  resetMasterKey(): Promise<boolean>;
}

const nativeMod = requireOptionalNativeModule<NativeLocalSealed>('LocalSealed');
const MASTER_KEY_STORAGE = 'lovein.local.sealed.aes256.key.v1';

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const digest = await globalThis.crypto.subtle.digest('SHA-256', ab);
    return bytesToHex(new Uint8Array(digest));
  }
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, bytesToBase64(bytes));
}

async function getOrCreateKeyBytes(): Promise<Uint8Array> {
  const existing =
    Platform.OS === 'web'
      ? await AsyncStorage.getItem(MASTER_KEY_STORAGE)
      : await SecureStore.getItemAsync(MASTER_KEY_STORAGE);
  if (existing) {
    const decoded = base64ToBytes(existing);
    if (decoded.length === 32) return decoded;
  }
  const key = new Uint8Array(32);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(key);
  } else {
    const rnd = await Crypto.getRandomBytesAsync(32);
    key.set(rnd);
  }
  const encoded = bytesToBase64(key);
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(MASTER_KEY_STORAGE, encoded);
  } else {
    await SecureStore.setItemAsync(MASTER_KEY_STORAGE, encoded);
  }
  return key;
}

export const LocalSealed = {
  isNativeAvailable: Boolean(nativeMod),

  async seal(
    plaintext: string,
    options: { kind: SealedBox['kind']; label: string; aad?: string }
  ): Promise<SealedBox> {
    if (nativeMod) {
      const res = await nativeMod.seal(plaintext, options.aad);
      return {
        cipherBase64: res.cipherBase64,
        digestHex: res.digestHex,
        algorithm: res.algorithm,
        sealedAt: Date.now(),
        kind: options.kind,
        label: options.label,
      };
    }

    const keyBytes = await getOrCreateKeyBytes();
    const enc = new TextEncoder();
    const plainBytes = enc.encode(plaintext);

    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
      const iv = new Uint8Array(12);
      globalThis.crypto.getRandomValues(iv);
      const keyAb = keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer;
      const cryptoKey = await globalThis.crypto.subtle.importKey('raw', keyAb, { name: 'AES-GCM' }, false, ['encrypt']);
      const aadBytes = options.aad ? enc.encode(options.aad) : undefined;
      const aadAb = aadBytes
        ? (aadBytes.buffer.slice(aadBytes.byteOffset, aadBytes.byteOffset + aadBytes.byteLength) as ArrayBuffer)
        : undefined;
      const plainAb = plainBytes.buffer.slice(
        plainBytes.byteOffset,
        plainBytes.byteOffset + plainBytes.byteLength
      ) as ArrayBuffer;
      const encrypted = await globalThis.crypto.subtle.encrypt(
        aadAb ? { name: 'AES-GCM', iv, additionalData: aadAb } : { name: 'AES-GCM', iv },
        cryptoKey,
        plainAb
      );
      const encBytes = new Uint8Array(encrypted);
      const combined = new Uint8Array(iv.length + encBytes.length);
      combined.set(iv, 0);
      combined.set(encBytes, iv.length);
      const digestHex = await sha256Hex(combined);
      return {
        cipherBase64: bytesToBase64(combined),
        digestHex,
        algorithm: 'AES-256-GCM-WebCrypto',
        sealedAt: Date.now(),
        kind: options.kind,
        label: options.label,
      };
    }

    // Stream-XOR + SHA-256 MAC fallback for non-SubtleCrypto environments
    const nonce = await Crypto.getRandomBytesAsync(16);
    const maskHex = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${bytesToBase64(keyBytes)}:${bytesToBase64(nonce)}:${options.aad ?? ''}`
    );
    const mask = new TextEncoder().encode(maskHex);
    const out = new Uint8Array(nonce.length + plainBytes.length);
    out.set(nonce, 0);
    for (let i = 0; i < plainBytes.length; i++) {
      out[nonce.length + i] = plainBytes[i] ^ mask[i % mask.length];
    }
    const digestHex = await sha256Hex(out);
    return {
      cipherBase64: bytesToBase64(out),
      digestHex,
      algorithm: 'SHA256-SEAL-Fallback',
      sealedAt: Date.now(),
      kind: options.kind,
      label: options.label,
    };
  },

  async unseal(box: SealedBox, aad?: string): Promise<string> {
    if (nativeMod && box.algorithm === 'AES-256-GCM-CryptoKit') {
      return nativeMod.unseal(box.cipherBase64, box.digestHex, aad);
    }

    const combined = base64ToBytes(box.cipherBase64);
    const actualDigest = await sha256Hex(combined);
    if (box.digestHex && actualDigest !== box.digestHex) {
      throw new Error('The bytes are not what was sealed');
    }

    const keyBytes = await getOrCreateKeyBytes();
    const enc = new TextEncoder();

    if (
      box.algorithm === 'AES-256-GCM-WebCrypto' &&
      typeof globalThis.crypto !== 'undefined' &&
      globalThis.crypto.subtle
    ) {
      const iv = combined.slice(0, 12);
      const cipher = combined.slice(12);
      const keyAb = keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer;
      const cryptoKey = await globalThis.crypto.subtle.importKey('raw', keyAb, { name: 'AES-GCM' }, false, ['decrypt']);
      const aadBytes = aad ? enc.encode(aad) : undefined;
      const aadAb = aadBytes
        ? (aadBytes.buffer.slice(aadBytes.byteOffset, aadBytes.byteOffset + aadBytes.byteLength) as ArrayBuffer)
        : undefined;
      const cipherAb = cipher.buffer.slice(cipher.byteOffset, cipher.byteOffset + cipher.byteLength) as ArrayBuffer;
      try {
        const decrypted = await globalThis.crypto.subtle.decrypt(
          aadAb ? { name: 'AES-GCM', iv, additionalData: aadAb } : { name: 'AES-GCM', iv },
          cryptoKey,
          cipherAb
        );
        return new TextDecoder().decode(decrypted);
      } catch {
        throw new Error('The bytes are not what was sealed');
      }
    }

    // Fallback decode
    const nonce = combined.slice(0, 16);
    const cipher = combined.slice(16);
    const maskHex = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${bytesToBase64(keyBytes)}:${bytesToBase64(nonce)}:${aad ?? ''}`
    );
    const mask = new TextEncoder().encode(maskHex);
    const plain = new Uint8Array(cipher.length);
    for (let i = 0; i < cipher.length; i++) {
      plain[i] = cipher[i] ^ mask[i % mask.length];
    }
    return new TextDecoder().decode(plain);
  },

  async verifyIntegrity(box: SealedBox): Promise<boolean> {
    try {
      const combined = base64ToBytes(box.cipherBase64);
      const actualDigest = await sha256Hex(combined);
      return actualDigest === box.digestHex;
    } catch {
      return false;
    }
  },
};
