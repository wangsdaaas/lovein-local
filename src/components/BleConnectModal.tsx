import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { BleDeviceState, BleScannedDevice } from '../core/types';
import {
  checkWindowsBleBridge,
  isNativeBleAvailable,
  isWebBluetoothAvailable,
  parseKunshouFfe2Hex,
  scanNearbyBleDevices,
} from '../native/bleLockBox';
import { LiquidGlass } from './LiquidGlass';

interface Props {
  visible: boolean;
  selectedDeviceId?: string;
  onSelectDevice: (device: BleDeviceState) => void;
  onClose: () => void;
}

/**
 * Inline Bluetooth LockBox scanner & pairing modal — only opened from the
 * "开始上锁 -> 钥匙放哪 -> 蓝牙锁盒 -> 连接锁盒" flow so there is no standalone BLE tab.
 */
export const BleConnectModal: React.FC<Props> = ({
  visible,
  selectedDeviceId,
  onSelectDevice,
  onClose,
}) => {
  const {
    colors,
    settings,
    bleDevices,
    addKunshouVirtualDevice,
    scanWebBleDevice,
    connectBridgeBleDevice,
    commandBleDevice,
    refreshBleDeviceStatus,
    removeBleDevice,
  } = useApp();

  const isZh = settings.language === 'zh-Hans';
  const [bridgeOnline, setBridgeOnline] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [connectingAddr, setConnectingAddr] = useState<string | null>(null);
  const [scannedList, setScannedList] = useState<BleScannedDevice[]>([]);
  const [showUnnamed, setShowUnnamed] = useState(false);
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void checkWindowsBleBridge().then((ok) => {
      if (active) setBridgeOnline(ok);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const filteredScan = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return scannedList.filter((d) => {
      if (!showUnnamed && !d.hasName) return false;
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.address.toLowerCase().includes(q);
    });
  }, [scannedList, showUnnamed, filter]);

  const handleScan = async () => {
    if (scanning) return;
    setNotice(null);
    const nativeReady = isNativeBleAvailable();
    const ok = nativeReady || bridgeOnline || (await checkWindowsBleBridge());

    if (ok) {
      if (!nativeReady) setBridgeOnline(true);
      setScanning(true);
      try {
        const list = await scanNearbyBleDevices(5);
        setScannedList(list);
        const named = list.filter((d) => d.hasName).length;
        setNotice(
          isZh
            ? `扫描完成：发现 ${list.length} 台蓝牙设备（${named} 台带广播名），请点击你的 KS-CB-Trapped 连接`
            : `Found ${list.length} BLE devices (${named} named)`
        );
      } catch (e) {
        setNotice(String(e instanceof Error ? e.message : e));
      } finally {
        setScanning(false);
      }
      return;
    }

    if (isWebBluetoothAvailable()) {
      try {
        const dev = await scanWebBleDevice();
        onSelectDevice(dev);
        setNotice(isZh ? `已连接并绑定「${dev.name}」` : `Connected & bound ${dev.name}`);
      } catch (e) {
        setNotice(String(e instanceof Error ? e.message : e));
      }
      return;
    }

    setNotice(
      isZh
        ? '当前环境未检测到原生蓝牙，可启动本机 ble-bridge 或先添加「困兽虚拟锁盒」测试。'
        : 'No native BLE available here — start ble-bridge or use the virtual Kunshou simulator.'
    );
  };

  const handleConnect = async (item: BleScannedDevice) => {
    if (connectingAddr) return;
    setConnectingAddr(item.address);
    setNotice(null);
    try {
      const dev = await connectBridgeBleDevice(item);
      onSelectDevice(dev);
      setNotice(isZh ? `已连接并绑定「${dev.name}」（电量 ${dev.battery}%）` : `Connected ${dev.name} (${dev.battery}%)`);
    } catch (e) {
      setNotice(String(e instanceof Error ? e.message : e));
    } finally {
      setConnectingAddr(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={[styles.backdrop, { backgroundColor: colors.overlayBg }]}>
        <LiquidGlass variant="sheet" style={styles.sheet}>
          <View style={styles.sheetInner}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]}>
                  {isZh ? '连接蓝牙锁盒' : 'Connect Bluetooth LockBox'}
                </Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>
                  {isZh
                    ? '支持困兽科技 KS-CB-Trapped（自动回锁 01 06）及通用 FFE0 / FEE7 / 8AC0 锁盒'
                    : 'Supports Kunshou KS-CB-Trapped (01 06 auto-relock) & standard BLE lockboxes'}
                </Text>
              </View>
              <Pressable onPress={onClose} style={{ padding: 6 }}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            {/* Mode status pill */}
            <View
              style={[
                styles.statusBar,
                {
                  backgroundColor:
                    isNativeBleAvailable() || bridgeOnline ? colors.successSoft : colors.surfaceAlt,
                },
              ]}
            >
              <Ionicons
                name="bluetooth"
                size={14}
                color={isNativeBleAvailable() || bridgeOnline ? colors.success : colors.primary}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: isNativeBleAvailable() || bridgeOnline ? colors.success : colors.textSecondary,
                }}
              >
                {isNativeBleAvailable()
                  ? isZh
                    ? 'iOS / Android 原生蓝牙 CoreBluetooth 就绪'
                    : 'Native CoreBluetooth Ready'
                  : bridgeOnline
                    ? isZh
                      ? 'Windows 原生 BLE 桥接在线 (127.0.0.1:8082)'
                      : 'Windows WinRT BLE Bridge Online'
                    : isZh
                      ? 'Web 浏览器模式（支持 Web Bluetooth / 虚拟锁盒）'
                      : 'Web Mode (Web Bluetooth / Simulator)'}
              </Text>
            </View>

            <View style={styles.btnRow}>
              <Pressable
                disabled={scanning}
                onPress={() => void handleScan()}
                style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: scanning ? 0.7 : 1 }]}
              >
                {scanning ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="radio-outline" size={16} color="#FFFFFF" />
                )}
                <Text style={styles.primaryBtnText}>
                  {scanning ? (isZh ? '正在扫描 (5秒)...' : 'Scanning...') : isZh ? '扫描附近锁盒' : 'Scan LockBoxes'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  addKunshouVirtualDevice();
                  setNotice(isZh ? '已添加困兽虚拟锁盒，点下方卡片绑定即可' : 'Added virtual Kunshou box');
                }}
                style={[styles.secondaryBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  {isZh ? '模拟困兽锁盒' : 'Simulator'}
                </Text>
              </Pressable>
            </View>

            {notice ? (
              <View style={[styles.notice, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
                <Text style={{ fontSize: 12, color: colors.text, flex: 1 }}>{notice}</Text>
              </View>
            ) : null}

            <ScrollView style={styles.scroll} contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
              {/* Already paired devices */}
              {bleDevices.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.secLbl, { color: colors.textSecondary }]}>
                    {isZh ? '已连接 / 已配对锁盒' : 'Paired LockBoxes'}
                  </Text>
                  {bleDevices.map((dev) => {
                    const selected = selectedDeviceId === dev.id;
                    const ffe2 = dev.discoveredServices
                      ?.flatMap((s) => s.characteristics)
                      .find((c) => c.uuid.toLowerCase().includes('ffe2'));
                    const st = parseKunshouFfe2Hex(ffe2?.valueHex);
                    return (
                      <Pressable
                        key={dev.id}
                        onPress={() => onSelectDevice(dev)}
                        style={[
                          styles.devCard,
                          {
                            backgroundColor: selected ? colors.primarySoft : colors.surface,
                            borderColor: selected ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <View style={styles.devTop}>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'bluetooth'}
                            size={20}
                            color={selected ? colors.primary : colors.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                              {dev.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textMuted }}>
                              {dev.battery}% · {dev.rssi} dBm
                              {st ? ` · ${(st.voltageMv / 1000).toFixed(2)}V` : ''}
                            </Text>
                          </View>
                          <Pressable
                            onPress={async () => {
                              const r = await commandBleDevice(dev.id, 'UNLOCK');
                              if (r.blocked) setNotice(isZh ? '当前锁期拦截中' : 'Blocked by active lock');
                              else if (r.ok) setNotice(isZh ? `已向 ${dev.name} 发送测试开锁 (${dev.protocol?.unlockHex ?? '01 06'})` : 'Test unlock sent');
                            }}
                            style={[styles.miniPill, { backgroundColor: colors.successSoft }]}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.success }}>
                              {isZh ? '测试开锁' : 'Test'}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void refreshBleDeviceStatus(dev.id)}
                            style={{ padding: 4 }}
                          >
                            <Ionicons name="refresh-outline" size={16} color={colors.textMuted} />
                          </Pressable>
                          <Pressable onPress={() => removeBleDevice(dev.id)} style={{ padding: 4 }}>
                            <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                          </Pressable>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Nearby scan results */}
              {scannedList.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.scanHead}>
                    <Text style={[styles.secLbl, { color: colors.textSecondary }]}>
                      {isZh ? `附近蓝牙设备 (${filteredScan.length})` : `Nearby (${filteredScan.length})`}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 11, color: colors.textMuted }}>
                        {isZh ? '无名设备' : 'Unnamed'}
                      </Text>
                      <Switch value={showUnnamed} onValueChange={setShowUnnamed} />
                    </View>
                  </View>
                  <TextInput
                    value={filter}
                    onChangeText={setFilter}
                    placeholder={isZh ? '过滤设备名（如 KS-CB-Trapped）...' : 'Filter name...'}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                  />
                  {filteredScan.slice(0, 20).map((item) => {
                    const busy = connectingAddr === item.address;
                    return (
                      <View
                        key={item.address}
                        style={[styles.scanRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                            {item.name}
                          </Text>
                          <Text style={{ fontSize: 10, color: colors.textMuted, fontFamily: 'monospace' }}>
                            {item.address} · {item.rssi} dBm
                          </Text>
                        </View>
                        <Pressable
                          disabled={Boolean(connectingAddr)}
                          onPress={() => void handleConnect(item)}
                          style={[styles.connectBtn, { backgroundColor: colors.primary }]}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                              {isZh ? '连接绑定' : 'Bind'}
                            </Text>
                          )}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </ScrollView>

            <Pressable onPress={onClose} style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.primaryBtnText}>{isZh ? '完成并返回上锁' : 'Done'}</Text>
            </Pressable>
          </View>
        </LiquidGlass>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '86%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  sheetInner: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 22, gap: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 11, marginTop: 3, lineHeight: 16 },
  statusBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  btnRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 999,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  secondaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
  },
  notice: { padding: 10, borderRadius: 12, borderWidth: 1 },
  scroll: { maxHeight: 330 },
  secLbl: { fontSize: 12, fontWeight: '700' },
  devCard: { borderRadius: 14, borderWidth: 1.5, padding: 12 },
  devTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  scanHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8, fontSize: 12 },
  scanRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, borderWidth: 1 },
  connectBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, minWidth: 68, alignItems: 'center' },
  doneBtn: { paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
});
