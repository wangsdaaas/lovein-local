import { Platform } from 'react-native';
import {
  BleDeviceState,
  BleDiscoveredService,
  BleProtocolConfig,
  BleScannedDevice,
} from '../core/types';

export const WIN_BLE_BRIDGE_URL = 'http://127.0.0.1:8082';
export const LOCKBOX_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
export const LOCKBOX_CHAR_UUID = '0000ffe3-0000-1000-8000-00805f9b34fb';

export const BLE_PROTOCOL_PRESETS: BleProtocolConfig[] = [
  {
    profileId: 'kunshou_cb_trapped',
    profileName: '困兽科技锁盒 (KS-CB-Trapped · 自动回锁)',
    serviceUuid: '0000ffe0-0000-1000-8000-00805f9b34fb',
    readCharUuid: '0000ffe2-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000ffe3-0000-1000-8000-00805f9b34fb',
    notifyCharUuid: '0000ffe4-0000-1000-8000-00805f9b34fb',
    lockHex: '',
    unlockHex: '01 06',
    writeWithoutResponse: true,
    autoRelockOnly: true,
    autoRelockSec: 6,
  },
  {
    profileId: 'fee7_micro',
    profileName: '通用蓝牙锁盒 / 微锁 (FEE7 / 36F5)',
    serviceUuid: '0000fee7-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '000036f5-0000-1000-8000-00805f9b34fb',
    notifyCharUuid: '000036f6-0000-1000-8000-00805f9b34fb',
    lockHex: '05 01 01',
    unlockHex: '05 01 02',
    writeWithoutResponse: false,
  },
  {
    profileId: 'suoji_8ac0',
    profileName: 'SUOJI / Lockink (8AC0 / 8AC1)',
    serviceUuid: '00008ac0-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '00008ac1-0000-1000-8000-00805f9b34fb',
    notifyCharUuid: '00008ac1-0000-1000-8000-00805f9b34fb',
    lockHex: 'AA 01 01',
    unlockHex: 'AA 01 02',
    writeWithoutResponse: false,
  },
  {
    profileId: 'fff0_wechat',
    profileName: '小程序常见锁控透传 (FFF0 / FFF1 / FFF2)',
    serviceUuid: '0000fff0-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000fff2-0000-1000-8000-00805f9b34fb',
    notifyCharUuid: '0000fff1-0000-1000-8000-00805f9b34fb',
    lockHex: 'A5 01 01 A5',
    unlockHex: 'A5 01 02 A6',
    writeWithoutResponse: false,
  },
  {
    profileId: 'nus_uart',
    profileName: 'Nordic UART / ESP32 DIY (6E400001)',
    serviceUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    writeCharUuid: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
    notifyCharUuid: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
    lockHex: '4C 4F 43 4B',
    unlockHex: '55 4E 4C 4F 43 4B',
    writeWithoutResponse: true,
  },
];

const COMMON_LOCKBOX_SERVICES: string[] = [
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ffe5-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000fee0-0000-1000-8000-00805f9b34fb',
  '0000ff40-0000-1000-8000-00805f9b34fb',
  '00008ac0-0000-1000-8000-00805f9b34fb',
  '0000ae00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '00001910-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  'battery_service',
  'device_information',
];

// Minimal ambient types for Web Bluetooth
interface WebBleCharacteristicLike {
  uuid: string;
  value?: DataView;
  properties: {
    read?: boolean;
    write?: boolean;
    writeWithoutResponse?: boolean;
    notify?: boolean;
    indicate?: boolean;
  };
  readValue(): Promise<DataView>;
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  startNotifications(): Promise<WebBleCharacteristicLike>;
  addEventListener(type: string, listener: (event: { target: WebBleCharacteristicLike }) => void): void;
}

interface WebBleServiceLike {
  uuid: string;
  getCharacteristics(): Promise<WebBleCharacteristicLike[]>;
  getCharacteristic(uuid: string): Promise<WebBleCharacteristicLike>;
}

interface WebBluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{
      getPrimaryServices(): Promise<WebBleServiceLike[]>;
      getPrimaryService(uuid: string): Promise<WebBleServiceLike>;
    }>;
    disconnect(): void;
  };
}

interface NavigatorWithBluetooth {
  bluetooth?: {
    requestDevice(options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }): Promise<WebBluetoothDeviceLike>;
  };
}

// Minimal ambient types for react-native-ble-plx (loaded only on iOS/Android)
interface NativeBleCharacteristic {
  uuid: string;
  value?: string | null;
  isReadable?: boolean;
  isWritableWithResponse?: boolean;
  isWritableWithoutResponse?: boolean;
  isNotifiable?: boolean;
  isIndicatable?: boolean;
  read(): Promise<NativeBleCharacteristic>;
  monitor(listener: (error: Error | null, char: NativeBleCharacteristic | null) => void): { remove(): void };
}

interface NativeBleService {
  uuid: string;
  characteristics(): Promise<NativeBleCharacteristic[]>;
}

interface NativeBleDevice {
  id: string;
  name?: string | null;
  localName?: string | null;
  rssi?: number | null;
  serviceUUIDs?: string[] | null;
  isConnected(): Promise<boolean>;
  connect(): Promise<NativeBleDevice>;
  discoverAllServicesAndCharacteristics(): Promise<NativeBleDevice>;
  services(): Promise<NativeBleService[]>;
  readCharacteristicForService(serviceUuid: string, charUuid: string): Promise<NativeBleCharacteristic>;
  writeCharacteristicWithResponseForService(serviceUuid: string, charUuid: string, base64Val: string): Promise<NativeBleCharacteristic>;
  writeCharacteristicWithoutResponseForService(serviceUuid: string, charUuid: string, base64Val: string): Promise<NativeBleCharacteristic>;
  cancelConnection(): Promise<NativeBleDevice>;
}

interface NativeBleManagerLike {
  startDeviceScan(
    uuids: string[] | null,
    options: Record<string, unknown> | null,
    listener: (error: Error | null, device: NativeBleDevice | null) => void
  ): void;
  stopDeviceScan(): void;
  connectToDevice(deviceId: string): Promise<NativeBleDevice>;
  isDeviceConnected(deviceId: string): Promise<boolean>;
  cancelDeviceConnection(deviceId: string): Promise<NativeBleDevice>;
}

type NotifyCallback = (deviceId: string, deviceName: string, charUuid: string, hex: string) => void;

const liveWebDevices = new Map<string, WebBluetoothDeviceLike>();
const liveNativeDevices = new Map<string, NativeBleDevice>();
let nativeBleManager: NativeBleManagerLike | null = null;
let notifyListener: NotifyCallback | null = null;

function getNativeBleManager(): NativeBleManagerLike | null {
  if (Platform.OS === 'web') return null;
  if (nativeBleManager) return nativeBleManager;
  try {
    // Dynamically required so Web builds never pull native BLE modules
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const plx = require('react-native-ble-plx') as { BleManager: new () => NativeBleManagerLike };
    nativeBleManager = new plx.BleManager();
    return nativeBleManager;
  } catch {
    return null;
  }
}

export function isNativeBleAvailable(): boolean {
  return Platform.OS !== 'web' && getNativeBleManager() !== null;
}

export function setBleNotifyListener(cb: NotifyCallback | null): void {
  notifyListener = cb;
}

export function normalizeUuid(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (/^[0-9a-f]{4}$/.test(s)) {
    return `0000${s}-0000-1000-8000-00805f9b34fb`;
  }
  return s;
}

export function parseHexString(hex: string): Uint8Array {
  const cleaned = hex.replace(/[^0-9a-fA-F]/g, '');
  if (cleaned.length === 0 || cleaned.length % 2 !== 0) {
    throw new Error('Hex payload must contain an even number of hex digits (e.g. "01 06")');
  }
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHexString(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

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

export interface KunshouStatusDecoded {
  stateByte: number;
  voltageMv: number;
  timerSeconds: number;
}

export function parseKunshouFfe2Hex(hex?: string): KunshouStatusDecoded | null {
  if (!hex) return null;
  try {
    const bytes = parseHexString(hex);
    if (bytes.length < 7) return null;
    const stateByte = bytes[0];
    const voltageMv = (bytes[1] << 8) | bytes[2];
    const timerSeconds =
      ((bytes[3] << 24) >>> 0) + (bytes[4] << 16) + (bytes[5] << 8) + bytes[6];
    return { stateByte, voltageMv, timerSeconds };
  } catch {
    return null;
  }
}

export function isWebBluetoothAvailable(): boolean {
  if (Platform.OS !== 'web') return false;
  const nav = globalThis.navigator as unknown as NavigatorWithBluetooth | undefined;
  return Boolean(nav?.bluetooth?.requestDevice);
}

export async function checkWindowsBleBridge(): Promise<boolean> {
  if (Platform.OS !== 'web') return false;
  try {
    const res = await fetch(`${WIN_BLE_BRIDGE_URL}/health`, { method: 'GET' });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

/**
 * Unified nearby scanner:
 * - iOS / Android native build: uses react-native-ble-plx CoreBluetooth / Android BLE
 * - Windows Web: uses local Windows WinRT BLE Bridge (127.0.0.1:8082)
 */
export async function scanNearbyBleDevices(timeoutSec = 5): Promise<BleScannedDevice[]> {
  if (Platform.OS !== 'web') {
    const mgr = getNativeBleManager();
    if (!mgr) throw new Error('Native BLE requires an iOS/Android custom build (IPA/APK).');
    const seen = new Map<string, BleScannedDevice>();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        mgr.stopDeviceScan();
        const list = Array.from(seen.values()).sort(
          (a, b) => Number(!a.hasName) - Number(!b.hasName) || b.rssi - a.rssi
        );
        resolve(list);
      }, timeoutSec * 1000);

      mgr.startDeviceScan(null, { allowDuplicates: false }, (err, dev) => {
        if (err) {
          clearTimeout(timer);
          mgr.stopDeviceScan();
          reject(err);
          return;
        }
        if (!dev) return;
        const name = (dev.localName || dev.name || '').trim();
        seen.set(dev.id, {
          address: dev.id,
          name: name || '(Unnamed BLE Device)',
          hasName: Boolean(name),
          rssi: dev.rssi ?? -95,
          serviceUuids: (dev.serviceUUIDs ?? []).map((u) => u.toLowerCase()),
          manufacturerData: {},
        });
      });
    });
  }

  const res = await fetch(`${WIN_BLE_BRIDGE_URL}/scan?timeout=${timeoutSec}`);
  const data = (await res.json()) as { ok?: boolean; devices?: BleScannedDevice[]; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Windows BLE scan failed');
  }
  return data.devices ?? [];
}

export const scanWindowsBleDevices = scanNearbyBleDevices;

export async function connectScannedBleDevice(target: BleScannedDevice): Promise<BleDeviceState> {
  if (Platform.OS !== 'web') {
    const mgr = getNativeBleManager();
    if (!mgr) throw new Error('Native BLE manager unavailable');
    const connected = await mgr.connectToDevice(target.address);
    const dev = await connected.discoverAllServicesAndCharacteristics();
    liveNativeDevices.set(dev.id, dev);

    const svcs = await dev.services();
    const discoveredServices: BleDiscoveredService[] = [];
    let battery = 100;
    let autoServiceUuid = BLE_PROTOCOL_PRESETS[0].serviceUuid;
    let autoWriteUuid = BLE_PROTOCOL_PRESETS[0].writeCharUuid;
    let autoNotifyUuid = BLE_PROTOCOL_PRESETS[0].notifyCharUuid;
    let autoWriteNoResp = true;
    let foundWrite = false;

    for (const s of svcs) {
      const sUuid = s.uuid.toLowerCase();
      const isStd =
        sUuid.startsWith('00001800') ||
        sUuid.startsWith('00001801') ||
        sUuid.startsWith('0000180a') ||
        sUuid.startsWith('0000180f');
      const chs = await s.characteristics();
      const chOut = [];
      for (const ch of chs) {
        const cUuid = ch.uuid.toLowerCase();
        const props: string[] = [];
        if (ch.isReadable) props.push('read');
        if (ch.isWritableWithResponse) props.push('write');
        if (ch.isWritableWithoutResponse) props.push('write-without-response');
        if (ch.isNotifiable) props.push('notify');
        if (ch.isIndicatable) props.push('indicate');

        let valueHex: string | undefined;
        if (ch.isReadable && (cUuid.includes('2a19') || cUuid.includes('ffe2'))) {
          try {
            const readRes = await ch.read();
            if (readRes.value) {
              const rawBytes = base64ToBytes(readRes.value);
              valueHex = bytesToHexString(rawBytes);
              if (cUuid.includes('2a19') && rawBytes.length > 0) {
                battery = rawBytes[0];
              }
            }
          } catch {
            // Ignore unreadable chars
          }
        }

        if (!isStd && !foundWrite && (ch.isWritableWithoutResponse || ch.isWritableWithResponse)) {
          autoServiceUuid = sUuid;
          autoWriteUuid = cUuid;
          autoWriteNoResp = Boolean(ch.isWritableWithoutResponse && !ch.isWritableWithResponse);
          foundWrite = true;
        }
        if (!isStd && (ch.isNotifiable || ch.isIndicatable)) {
          autoNotifyUuid = cUuid;
          ch.monitor((_e, updated) => {
            if (updated?.value) {
              notifyListener?.(
                dev.id,
                dev.name || target.name,
                cUuid,
                bytesToHexString(base64ToBytes(updated.value))
              );
            }
          });
        }
        chOut.push({ uuid: cUuid, properties: props, valueHex });
      }
      discoveredServices.push({ uuid: sUuid, characteristics: chOut });
    }

    const name = dev.name || dev.localName || target.name || dev.id;
    const isKunshou = name.toLowerCase().includes('ks-cb-trapped');
    return {
      id: dev.id,
      name,
      model: isKunshou ? `困兽科技 KS-CB-Trapped (iOS CoreBluetooth)` : `Native BLE (${discoveredServices.length} Services)`,
      kind: 'lockbox',
      source: 'native_ble',
      connected: true,
      locked: isKunshou ? true : false,
      battery,
      rssi: target.rssi,
      protocol: {
        ...BLE_PROTOCOL_PRESETS[0],
        serviceUuid: autoServiceUuid,
        writeCharUuid: autoWriteUuid,
        notifyCharUuid: autoNotifyUuid,
        writeWithoutResponse: isKunshou ? true : autoWriteNoResp,
        autoRelockOnly: isKunshou ? true : BLE_PROTOCOL_PRESETS[0].autoRelockOnly,
        autoRelockSec: isKunshou ? 6 : BLE_PROTOCOL_PRESETS[0].autoRelockSec,
      },
      discoveredServices,
      lastUpdatedAt: Date.now(),
    };
  }

  // Windows BLE bridge path
  const res = await fetch(`${WIN_BLE_BRIDGE_URL}/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: target.address, name: target.name }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    address: string;
    name: string;
    connected: boolean;
    battery: number;
    services: BleDiscoveredService[];
    autoServiceUuid?: string | null;
    autoWriteCharUuid?: string | null;
    autoNotifyCharUuid?: string | null;
    autoWriteWithoutResponse?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Windows BLE connect failed');
  }

  const isKunshou = (data.name || target.name || '').toLowerCase().includes('ks-cb-trapped');
  return {
    id: data.address,
    name: data.name || target.name || data.address,
    model: isKunshou
      ? `困兽科技 KS-CB-Trapped (${data.services.length} Services)`
      : `WinRT BLE (${data.services.length} Services)`,
    kind: 'lockbox',
    source: 'win_bridge',
    connected: data.connected,
    locked: isKunshou ? true : false,
    battery: data.battery ?? 100,
    rssi: target.rssi,
    protocol: {
      ...BLE_PROTOCOL_PRESETS[0],
      serviceUuid: data.autoServiceUuid || BLE_PROTOCOL_PRESETS[0].serviceUuid,
      writeCharUuid: data.autoWriteCharUuid || BLE_PROTOCOL_PRESETS[0].writeCharUuid,
      notifyCharUuid: data.autoNotifyCharUuid || BLE_PROTOCOL_PRESETS[0].notifyCharUuid,
      writeWithoutResponse:
        typeof data.autoWriteWithoutResponse === 'boolean'
          ? data.autoWriteWithoutResponse
          : BLE_PROTOCOL_PRESETS[0].writeWithoutResponse,
      autoRelockOnly: isKunshou ? true : BLE_PROTOCOL_PRESETS[0].autoRelockOnly,
      autoRelockSec: isKunshou ? 6 : BLE_PROTOCOL_PRESETS[0].autoRelockSec,
    },
    discoveredServices: data.services,
    lastUpdatedAt: Date.now(),
  };
}

export const connectWindowsBleDevice = connectScannedBleDevice;

/**
 * Verify whether a paired BLE lockbox currently has an active live GATT link
 * (never trusting stale AsyncStorage `connected: true` after app restart or sleep).
 */
export async function checkBleDeviceLiveConnection(device: BleDeviceState): Promise<boolean> {
  if (device.source === 'simulated') {
    return device.connected;
  }
  if (device.source === 'native_ble') {
    const mgr = getNativeBleManager();
    if (!mgr) return false;
    try {
      const alive = await mgr.isDeviceConnected(device.id);
      if (!alive) {
        liveNativeDevices.delete(device.id);
      }
      return alive;
    } catch {
      return false;
    }
  }
  if (device.source === 'web_bluetooth') {
    const dev = liveWebDevices.get(device.id);
    return Boolean(dev?.gatt?.connected);
  }
  if (device.source === 'win_bridge') {
    const bridgeUp = await checkWindowsBleBridge();
    if (!bridgeUp) return false;
    const readUuid = device.protocol?.readCharUuid || '0000ffe2-0000-1000-8000-00805f9b34fb';
    const probe = await readWindowsBleChar(device.id, readUuid);
    return probe.ok;
  }
  return false;
}

/**
 * Re-establish a live GATT link to a previously paired BLE lockbox before manual unlock.
 */
export async function reconnectPairedBleDevice(device: BleDeviceState): Promise<BleDeviceState> {
  if (device.source === 'simulated') {
    await new Promise((r) => setTimeout(r, 220));
    return {
      ...device,
      connected: true,
      lastCommand: 'RECONNECTED',
      lastUpdatedAt: Date.now(),
    };
  }

  if (device.source === 'native_ble') {
    liveNativeDevices.delete(device.id);
    const reconnected = await connectScannedBleDevice({
      address: device.id,
      name: device.name,
      hasName: true,
      rssi: device.rssi,
      serviceUuids: device.protocol?.serviceUuid ? [device.protocol.serviceUuid] : [],
      manufacturerData: {},
    });
    return {
      ...reconnected,
      protocol: device.protocol ?? reconnected.protocol,
    };
  }

  if (device.source === 'win_bridge') {
    const reconnected = await connectScannedBleDevice({
      address: device.id,
      name: device.name,
      hasName: true,
      rssi: device.rssi,
      serviceUuids: device.protocol?.serviceUuid ? [device.protocol.serviceUuid] : [],
      manufacturerData: {},
    });
    return {
      ...reconnected,
      protocol: device.protocol ?? reconnected.protocol,
    };
  }

  if (device.source === 'web_bluetooth') {
    const dev = liveWebDevices.get(device.id);
    if (dev?.gatt) {
      await dev.gatt.connect();
      return {
        ...device,
        connected: Boolean(dev.gatt.connected),
        lastCommand: 'RECONNECTED',
        lastUpdatedAt: Date.now(),
      };
    }
    throw new Error('Web Bluetooth 会话已过期，请点击下方「重新扫描附近锁盒」连接。');
  }

  return { ...device, connected: true, lastUpdatedAt: Date.now() };
}

export async function readBleCharacteristic(
  device: BleDeviceState,
  charUuid: string
): Promise<{ ok: boolean; valueHex?: string; valueText?: string; error?: string }> {
  if (device.source === 'native_ble') {
    const nativeDev = liveNativeDevices.get(device.id);
    if (!nativeDev) return { ok: false, error: 'Native BLE device not connected' };
    try {
      const svcUuid = device.protocol?.serviceUuid || LOCKBOX_SERVICE_UUID;
      const ch = await nativeDev.readCharacteristicForService(normalizeUuid(svcUuid), normalizeUuid(charUuid));
      if (!ch.value) return { ok: true, valueHex: '' };
      const bytes = base64ToBytes(ch.value);
      return { ok: true, valueHex: bytesToHexString(bytes) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  return readWindowsBleChar(device.id, charUuid);
}

export async function readWindowsBleChar(
  address: string,
  charUuid: string
): Promise<{ ok: boolean; valueHex?: string; valueText?: string; error?: string }> {
  try {
    const res = await fetch(`${WIN_BLE_BRIDGE_URL}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, charUuid: normalizeUuid(charUuid) }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      valueHex?: string;
      valueText?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Read failed' };
    }
    return { ok: true, valueHex: data.valueHex, valueText: data.valueText };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

let lastBridgeNotifId = 0;

export async function pollWindowsBleNotifications(): Promise<void> {
  if (Platform.OS !== 'web' || !notifyListener) return;
  try {
    const res = await fetch(`${WIN_BLE_BRIDGE_URL}/notifications?since=${lastBridgeNotifId}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      items?: Array<{
        id: number;
        address: string;
        deviceName: string;
        charUuid: string;
        payloadHex: string;
      }>;
    };
    if (!data.ok || !data.items) return;
    for (const item of data.items) {
      if (item.id > lastBridgeNotifId) lastBridgeNotifId = item.id;
      notifyListener(item.address, item.deviceName, item.charUuid, item.payloadHex);
    }
  } catch {
    // Ignore transient poll failure
  }
}

export async function scanRealBluetoothDevice(extraServiceUuids: string[] = []): Promise<BleDeviceState> {
  if (Platform.OS !== 'web') {
    throw new Error('Use scanNearbyBleDevices on native iOS/Android.');
  }
  const nav = globalThis.navigator as unknown as NavigatorWithBluetooth | undefined;
  if (!nav?.bluetooth?.requestDevice) {
    throw new Error('WEB_BLUETOOTH_UNAVAILABLE');
  }

  const optionalServices = Array.from(
    new Set([
      ...COMMON_LOCKBOX_SERVICES,
      ...extraServiceUuids.map(normalizeUuid).filter(Boolean),
    ])
  );

  const dev = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices,
  });
  liveWebDevices.set(dev.id, dev);

  let connected = false;
  let battery = 100;
  const discoveredServices: BleDiscoveredService[] = [];
  let autoServiceUuid = BLE_PROTOCOL_PRESETS[0].serviceUuid;
  let autoWriteUuid = BLE_PROTOCOL_PRESETS[0].writeCharUuid;
  let autoNotifyUuid: string | undefined = BLE_PROTOCOL_PRESETS[0].notifyCharUuid;
  let autoWriteNoResp = true;
  let foundWritable = false;

  if (dev.gatt) {
    try {
      const server = await dev.gatt.connect();
      connected = dev.gatt.connected;
      const services = await server.getPrimaryServices();

      for (const svc of services) {
        const svcItem: BleDiscoveredService = { uuid: svc.uuid, characteristics: [] };
        try {
          const chars = await svc.getCharacteristics();
          for (const ch of chars) {
            const props: string[] = [];
            if (ch.properties.read) props.push('read');
            if (ch.properties.write) props.push('write');
            if (ch.properties.writeWithoutResponse) props.push('writeNoResp');
            if (ch.properties.notify) props.push('notify');
            if (ch.properties.indicate) props.push('indicate');
            svcItem.characteristics.push({ uuid: ch.uuid, properties: props });

            if (ch.uuid.toLowerCase().includes('2a19') && ch.properties.read) {
              try {
                const dv = await ch.readValue();
                if (dv.byteLength > 0) battery = dv.getUint8(0);
              } catch {
                // Ignore
              }
            }

            const isStd =
              svc.uuid.toLowerCase().startsWith('00001800') ||
              svc.uuid.toLowerCase().startsWith('00001801') ||
              svc.uuid.toLowerCase().startsWith('0000180a') ||
              svc.uuid.toLowerCase().startsWith('0000180f');
            if (!isStd && !foundWritable && (ch.properties.write || ch.properties.writeWithoutResponse)) {
              autoServiceUuid = svc.uuid;
              autoWriteUuid = ch.uuid;
              autoWriteNoResp = Boolean(!ch.properties.write && ch.properties.writeWithoutResponse);
              foundWritable = true;
            }

            if (!isStd && (ch.properties.notify || ch.properties.indicate)) {
              autoNotifyUuid = ch.uuid;
              try {
                await ch.startNotifications();
                ch.addEventListener('characteristicvaluechanged', (ev) => {
                  const dv = ev.target.value;
                  if (!dv) return;
                  const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
                  notifyListener?.(
                    dev.id,
                    dev.name || 'KS-CB-Trapped',
                    ch.uuid,
                    bytesToHexString(bytes)
                  );
                });
              } catch {
                // Ignore
              }
            }
          }
        } catch {
          // Ignore
        }
        discoveredServices.push(svcItem);
      }
    } catch {
      connected = false;
    }
  }

  const name = dev.name || 'KS-CB-Trapped (BLE)';
  const isKunshou = name.toLowerCase().includes('ks-cb-trapped');
  return {
    id: dev.id,
    name,
    model: discoveredServices.length > 0 ? `GATT (${discoveredServices.length} Services)` : 'Web Bluetooth GATT',
    kind: 'lockbox',
    source: 'web_bluetooth',
    connected,
    locked: isKunshou ? true : false,
    battery,
    rssi: -56,
    protocol: {
      ...BLE_PROTOCOL_PRESETS[0],
      serviceUuid: autoServiceUuid,
      writeCharUuid: autoWriteUuid,
      notifyCharUuid: autoNotifyUuid,
      writeWithoutResponse: autoWriteNoResp,
      autoRelockOnly: isKunshou ? true : BLE_PROTOCOL_PRESETS[0].autoRelockOnly,
      autoRelockSec: isKunshou ? 6 : BLE_PROTOCOL_PRESETS[0].autoRelockSec,
    },
    discoveredServices,
    lastUpdatedAt: Date.now(),
  };
}

export function createKunshouSimulatedLockBox(index: number): BleDeviceState {
  return {
    id: `sim-kunshou-${Date.now()}-${index}`,
    name: index === 0 ? '困兽科技蓝牙锁盒 (演示)' : `困兽科技蓝牙锁盒 #${index + 1}`,
    model: 'KS-CB-Trapped · 自动回锁模拟',
    kind: 'lockbox',
    source: 'simulated',
    connected: true,
    locked: true,
    battery: 94 - ((index * 5) % 25),
    rssi: -49 - ((index * 4) % 15),
    protocol: { ...BLE_PROTOCOL_PRESETS[0] },
    discoveredServices: [
      {
        uuid: '0000ffe0-0000-1000-8000-00805f9b34fb',
        characteristics: [
          { uuid: '0000ffe2-0000-1000-8000-00805f9b34fb', properties: ['read'], valueHex: '02 0E 90 00 00 00 00' },
          { uuid: '0000ffe3-0000-1000-8000-00805f9b34fb', properties: ['write-without-response'] },
          { uuid: '0000ffe4-0000-1000-8000-00805f9b34fb', properties: ['notify'] },
        ],
      },
      {
        uuid: '0000180f-0000-1000-8000-00805f9b34fb',
        characteristics: [
          { uuid: '00002a19-0000-1000-8000-00805f9b34fb', properties: ['read', 'notify'], valueHex: '47' },
        ],
      },
    ],
    lastCommand: 'AUTO_RELOCK_READY',
    lastUpdatedAt: Date.now(),
  };
}

export function createSimulatedLockBox(index: number): BleDeviceState {
  const presets: Array<{ name: string; model: string; kind: BleDeviceState['kind']; presetIdx: number }> = [
    { name: '困兽科技蓝牙锁盒', model: 'KS-CB-Trapped (Sim)', kind: 'lockbox', presetIdx: 0 },
    { name: 'LoveIn LockBox Pro', model: 'LB-2026-BLE', kind: 'lockbox', presetIdx: 1 },
    { name: 'Smart Padlock S2', model: 'SP-S2-5.3', kind: 'padlock', presetIdx: 2 },
  ];
  const p = presets[index % presets.length];
  return {
    id: `sim-ble-${Date.now()}-${index}`,
    name: `${p.name} #${index + 1}`,
    model: p.model,
    kind: p.kind,
    source: 'simulated',
    connected: true,
    locked: p.presetIdx === 0,
    battery: 90 - ((index * 7) % 35),
    rssi: -52 - ((index * 5) % 20),
    protocol: { ...BLE_PROTOCOL_PRESETS[p.presetIdx] },
    lastCommand: 'INIT_READY',
    lastUpdatedAt: Date.now(),
  };
}

export async function sendRawHexToBleDevice(
  device: BleDeviceState,
  hexString: string
): Promise<{ ok: boolean; payloadHex: string; error?: string }> {
  let frame: Uint8Array;
  try {
    frame = parseHexString(hexString);
  } catch (e) {
    return {
      ok: false,
      payloadHex: hexString,
      error: e instanceof Error ? e.message : String(e),
    };
  }
  const payloadHex = bytesToHexString(frame);
  const proto = device.protocol ?? BLE_PROTOCOL_PRESETS[0];

  if (device.source === 'native_ble') {
    const mgr = getNativeBleManager();
    let nativeDev = liveNativeDevices.get(device.id);
    const ensureConnected = async (): Promise<NativeBleDevice> => {
      if (nativeDev) {
        try {
          const alive = await nativeDev.isConnected();
          if (alive) return nativeDev;
        } catch {
          // Stale handle; fall through to reconnect
        }
        liveNativeDevices.delete(device.id);
      }
      if (!mgr) throw new Error('Native BLE manager unavailable');
      const c = await mgr.connectToDevice(device.id);
      const discovered = await c.discoverAllServicesAndCharacteristics();
      liveNativeDevices.set(device.id, discovered);
      nativeDev = discovered;
      return discovered;
    };

    const writeOnce = async (target: NativeBleDevice) => {
      const b64 = bytesToBase64(frame);
      if (proto.writeWithoutResponse) {
        await target.writeCharacteristicWithoutResponseForService(
          normalizeUuid(proto.serviceUuid),
          normalizeUuid(proto.writeCharUuid),
          b64
        );
      } else {
        await target.writeCharacteristicWithResponseForService(
          normalizeUuid(proto.serviceUuid),
          normalizeUuid(proto.writeCharUuid),
          b64
        );
      }
    };

    try {
      const target = await ensureConnected();
      await writeOnce(target);
      return { ok: true, payloadHex };
    } catch (firstErr) {
      // Retry once after dropping stale peripheral handle (handles iOS BLE sleep reconnect)
      liveNativeDevices.delete(device.id);
      nativeDev = undefined;
      try {
        const retried = await ensureConnected();
        await writeOnce(retried);
        return { ok: true, payloadHex };
      } catch (retryErr) {
        const msg =
          retryErr instanceof Error
            ? retryErr.message
            : firstErr instanceof Error
              ? firstErr.message
              : String(retryErr);
        return { ok: false, payloadHex, error: msg };
      }
    }
  }

  if (device.source === 'win_bridge') {
    try {
      const res = await fetch(`${WIN_BLE_BRIDGE_URL}/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: device.id,
          charUuid: normalizeUuid(proto.writeCharUuid),
          hex: payloadHex,
          writeWithoutResponse: Boolean(proto.writeWithoutResponse),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; payloadHex?: string; error?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, payloadHex, error: data.error || 'WinRT BLE write failed' };
      }
      return { ok: true, payloadHex: data.payloadHex || payloadHex };
    } catch (e) {
      return { ok: false, payloadHex, error: e instanceof Error ? e.message : String(e) };
    }
  }

  if (device.source === 'web_bluetooth') {
    const dev = liveWebDevices.get(device.id);
    if (!dev?.gatt) {
      return { ok: false, payloadHex, error: 'Bluetooth device handle lost — reconnect via Scan.' };
    }
    try {
      const server = await dev.gatt.connect();
      const svc = await server.getPrimaryService(normalizeUuid(proto.serviceUuid));
      const ch = await svc.getCharacteristic(normalizeUuid(proto.writeCharUuid));
      const ab = frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength) as ArrayBuffer;
      if (proto.writeWithoutResponse && ch.writeValueWithoutResponse) {
        await ch.writeValueWithoutResponse(ab);
      } else if (ch.writeValueWithResponse) {
        await ch.writeValueWithResponse(ab);
      } else {
        await ch.writeValue(ab);
      }
      return { ok: true, payloadHex };
    } catch (e) {
      return { ok: false, payloadHex, error: e instanceof Error ? e.message : String(e) };
    }
  }

  await new Promise((r) => setTimeout(r, 110));
  return { ok: true, payloadHex };
}

export async function sendBleLockCommand(
  device: BleDeviceState,
  action: 'LOCK' | 'UNLOCK'
): Promise<{ ok: boolean; payloadHex: string; error?: string; autoRelockSkipped?: boolean }> {
  const proto = device.protocol ?? BLE_PROTOCOL_PRESETS[0];
  if (action === 'LOCK' && (proto.autoRelockOnly || !proto.lockHex.trim())) {
    return { ok: true, payloadHex: 'AUTO-RELOCK (No TX)', autoRelockSkipped: true };
  }
  const hex = action === 'LOCK' ? proto.lockHex : proto.unlockHex;
  return sendRawHexToBleDevice(device, hex);
}

export function disconnectWebBluetoothDevice(deviceId: string): void {
  const dev = liveWebDevices.get(deviceId);
  if (dev?.gatt?.connected) {
    dev.gatt.disconnect();
  }
  const nativeDev = liveNativeDevices.get(deviceId);
  if (nativeDev) {
    void nativeDev.cancelConnection().catch(() => undefined);
    liveNativeDevices.delete(deviceId);
  }
  if (Platform.OS === 'web') {
    void fetch(`${WIN_BLE_BRIDGE_URL}/disconnect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: deviceId }),
    }).catch(() => undefined);
  }
}
