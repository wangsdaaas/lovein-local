import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface NativeLocalStorage {
  setImageCacheLimit(bytes: number): Promise<boolean>;
  getCacheStats(): Promise<{ diskBytes: number; limitBytes: number; urlCacheBytes: number }>;
  clearImageCache(): Promise<boolean>;
}

const nativeMod = requireOptionalNativeModule<NativeLocalStorage>('LocalStorage');
const CACHE_LIMIT_KEY = 'lovein.local.storage.imageCacheMB';

export const LocalStorage = {
  isNativeAvailable: Boolean(nativeMod),

  async setImageCacheLimitMB(limitMB: number): Promise<void> {
    const clamped = Math.max(16, Math.min(limitMB, 1024));
    await AsyncStorage.setItem(CACHE_LIMIT_KEY, String(clamped));
    if (nativeMod) {
      await nativeMod.setImageCacheLimit(clamped * 1024 * 1024);
    }
  },

  async getStorageStats(): Promise<{ usedBytes: number; limitBytes: number; keysCount: number }> {
    const storedLimit = Number((await AsyncStorage.getItem(CACHE_LIMIT_KEY)) || '128');
    const limitBytes = storedLimit * 1024 * 1024;

    if (nativeMod) {
      const nativeStats = await nativeMod.getCacheStats();
      return {
        usedBytes: nativeStats.diskBytes,
        limitBytes: nativeStats.limitBytes,
        keysCount: (await AsyncStorage.getAllKeys()).length,
      };
    }

    const keys = await AsyncStorage.getAllKeys();
    const pairs = await AsyncStorage.multiGet(keys);
    let total = 0;
    for (const [k, v] of pairs) {
      total += k.length * 2 + (v ? v.length * 2 : 0);
    }
    return {
      usedBytes: total,
      limitBytes,
      keysCount: keys.length,
    };
  },

  async clearCache(): Promise<void> {
    if (nativeMod) {
      await nativeMod.clearImageCache();
    }
    if (Platform.OS === 'web' && typeof caches !== 'undefined') {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      } catch {
        // Ignore
      }
    }
  },
};
