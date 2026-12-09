import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  useWindowDimensions,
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

export type BleUnlockMode = 'session_complete' | 'hygiene' | 'post_unlock';

interface Props {
  visible: boolean;
  mode: BleUnlockMode;
  boundDeviceId?: string;
  boundDeviceName?: string;
  onClose: () => void;
  onFinishSession?: () => Promise<void>;
}

/**
 * Dedicated Bluetooth LockBox Unlock Control Sheet (single non-nested iOS Modal).
 *
 * Guarantees the user NEVER gets stuck with a single blind unlock pulse:
 * 1. Verifies live GATT link on open (never trusts stale persisted state).
 * 2. Provides one-tap Reconnect AND inline Nearby Scan to re-establish iOS CoreBluetooth connection.
 * 3. Once connected, enables repeated manual Unlock taps (01 06) with live 6s auto-relock countdown
 *    and live TX/RX log feedback.
 * 4. Keeps the session open until the user explicitly confirms they retrieved the key.
 */
export const BleUnlockControlModal: React.FC<Props> = ({
  visible,
  mode,
  boundDeviceId,
  boundDeviceName,
  onClose,
  onFinishSession,
}) => {
  const {
    colors,
    settings,
    bleDevices,
    bleLogs,
    verifyBleConnection,
    reconnectBleDevice,
    refreshBleDeviceStatus,
    commandBleDevice,
    connectBridgeBleDevice,
    scanWebBleDevice,
  } = useApp();

  const isZh = settings.language === 'zh-Hans';
  const { height: winHeight } = useWindowDimensions();
  const scrollMaxH = Math.min(480, Math.max(250, Math.round(winHeight * 0.54)));

  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(boundDeviceId);
  const [checkingConn, setCheckingConn] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [sendingUnlock, setSendingUnlock] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [unlockTapCount, setUnlockTapCount] = useState(0);
  const [autoRelockCountdown, setAutoRelockCountdown] = useState<number>(0);
  const [notice, setNotice] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null);

  // Inline re-scan state (if iOS CoreBluetooth needs fresh scan after days of sleep/reboot)
  const [showScanner, setShowScanner] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [connectingAddr, setConnectingAddr] = useState<string | null>(null);
  const [scannedList, setScannedList] = useState<BleScannedDevice[]>([]);
  const [showUnnamed, setShowUnnamed] = useState(false);
  const [filter, setFilter] = useState('');
  const [bridgeOnline, setBridgeOnline] = useState(false);

  const relockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeDevice: BleDeviceState | undefined = useMemo(() => {
    if (activeDeviceId) {
      const found = bleDevices.find((d) => d.id === activeDeviceId);
      if (found) return found;
    }
    if (boundDeviceId) {
      const found = bleDevices.find((d) => d.id === boundDeviceId);
      if (found) return found;
    }
    return bleDevices[0];
  }, [bleDevices, activeDeviceId, boundDeviceId]);

  const deviceLogs = useMemo(() => {
    if (!activeDevice) return bleLogs.slice(0, 5);
    return bleLogs.filter((l) => l.deviceId === activeDevice.id).slice(0, 5);
  }, [bleLogs, activeDevice]);

  const filteredScan = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return scannedList.filter((d) => {
      if (!showUnnamed && !d.hasName) return false;
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.address.toLowerCase().includes(q);
    });
  }, [scannedList, showUnnamed, filter]);

  const clearRelockTimer = () => {
    if (relockTimerRef.current) {
      clearInterval(relockTimerRef.current);
      relockTimerRef.current = null;
    }
  };

  // On open: sync bound device & verify real live BLE connection status
  useEffect(() => {
    if (!visible) {
      clearRelockTimer();
      setAutoRelockCountdown(0);
      setShowScanner(false);
      return;
    }
    setActiveDeviceId(boundDeviceId);
    setUnlockTapCount(0);
    setNotice(null);

    let mounted = true;
    void checkWindowsBleBridge().then((ok) => {
      if (mounted) setBridgeOnline(ok);
    });

    const targetId = boundDeviceId ?? bleDevices[0]?.id;
    if (targetId) {
      setCheckingConn(true);
      void verifyBleConnection(targetId).then((alive) => {
        if (!mounted) return;
        setCheckingConn(false);
        if (alive) {
          setNotice({
            kind: 'success',
            text: isZh
              ? '蓝牙锁盒已连接，点击下方「手动开锁」即可控制开盒（支持多次点击）'
              : 'Bluetooth lockbox connected — tap Manual Unlock as many times as needed',
          });
        } else {
          setNotice({
            kind: 'info',
            text: isZh
              ? '检测到蓝牙尚未建立实时连接，请先点击「连接锁盒」后再手动解锁'
              : 'Not currently connected — tap Connect first, then Manual Unlock',
          });
        }
      });
    }

    return () => {
      mounted = false;
      clearRelockTimer();
    };
  }, [visible, boundDeviceId]);

  const handleReconnect = async () => {
    if (!activeDevice || connecting) return;
    setConnecting(true);
    setNotice(null);
    try {
      const res = await reconnectBleDevice(activeDevice.id);
      if (res.ok && res.device) {
        setActiveDeviceId(res.device.id);
        setNotice({
          kind: 'success',
          text: isZh
            ? `已成功连接「${res.device.name}」（电量 ${res.device.battery}%），现在可以点击下方手动开锁`
            : `Connected to ${res.device.name} (${res.device.battery}%) — ready to unlock`,
        });
      } else {
        setNotice({
          kind: 'error',
          text:
            res.error ||
            (isZh
              ? '直连超时或锁盒处于休眠，请靠近锁盒并点击「重新扫描附近锁盒」连接'
              : 'Reconnect failed — move closer and tap Scan Nearby LockBoxes'),
        });
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleScanNearby = async () => {
    if (scanning) return;
    setShowScanner(true);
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
        setNotice({
          kind: 'info',
          text: isZh
            ? `扫描完成：发现 ${list.length} 台蓝牙设备（${named} 台带广播名），点选你的锁盒连接`
            : `Found ${list.length} BLE devices (${named} named)`,
        });
      } catch (e) {
        setNotice({ kind: 'error', text: String(e instanceof Error ? e.message : e) });
      } finally {
        setScanning(false);
      }
      return;
    }

    if (isWebBluetoothAvailable()) {
      try {
        const dev = await scanWebBleDevice();
        setActiveDeviceId(dev.id);
        setShowScanner(false);
        setNotice({
          kind: 'success',
          text: isZh ? `已重新连接「${dev.name}」，现在可以手动开锁` : `Connected ${dev.name} — ready to unlock`,
        });
      } catch (e) {
        setNotice({ kind: 'error', text: String(e instanceof Error ? e.message : e) });
      }
      return;
    }

    setNotice({
      kind: 'error',
      text: isZh
        ? '当前环境未检测到原生蓝牙，请在 iOS App 真机或启动 Windows ble-bridge 后扫描'
        : 'No native BLE available in this environment',
    });
  };

  const handleConnectScanned = async (item: BleScannedDevice) => {
    if (connectingAddr) return;
    setConnectingAddr(item.address);
    setNotice(null);
    try {
      const dev = await connectBridgeBleDevice(item);
      setActiveDeviceId(dev.id);
      setShowScanner(false);
      setNotice({
        kind: 'success',
        text: isZh
          ? `已连接「${dev.name}」（电量 ${dev.battery}%），现在可以手动点击开锁`
          : `Connected ${dev.name} (${dev.battery}%) — ready to unlock`,
      });
    } catch (e) {
      setNotice({ kind: 'error', text: String(e instanceof Error ? e.message : e) });
    } finally {
      setConnectingAddr(null);
    }
  };

  const handleManualUnlock = async () => {
    if (!activeDevice || sendingUnlock) return;
    if (!activeDevice.connected) {
      setNotice({
        kind: 'error',
        text: isZh
          ? '锁盒尚未连接，请先点击上方「连接 / 重连锁盒」确认已连接后再开锁'
          : 'Lockbox not connected — tap Connect first',
      });
      return;
    }

    setSendingUnlock(true);
    setNotice(null);
    try {
      const res = await commandBleDevice(activeDevice.id, 'UNLOCK');
      if (res.blocked) {
        setNotice({
          kind: 'error',
          text: isZh ? '当前仍在锁定期内，系统已拦截开锁指令' : 'Blocked while lock session is active',
        });
      } else if (res.ok) {
        const nextCount = unlockTapCount + 1;
        setUnlockTapCount(nextCount);
        const autoSec = activeDevice.protocol?.autoRelockOnly
          ? activeDevice.protocol.autoRelockSec ?? 6
          : 0;
        if (autoSec > 0) {
          clearRelockTimer();
          setAutoRelockCountdown(autoSec);
          let rem = autoSec;
          relockTimerRef.current = setInterval(() => {
            rem -= 1;
            if (rem <= 0) {
              clearRelockTimer();
              setAutoRelockCountdown(0);
            } else {
              setAutoRelockCountdown(rem);
            }
          }, 1000);
        }
        const hex = activeDevice.protocol?.unlockHex || '01 06';
        setNotice({
          kind: 'success',
          text: isZh
            ? `第 ${nextCount} 次开锁指令 (${hex}) 发送成功！${autoSec > 0 ? `锁盒约 ${autoSec} 秒后自动回锁，若未取出可随时再次点击。` : '请取出钥匙。'}`
            : `Manual unlock #${nextCount} (${hex}) sent! Tap again anytime if needed.`,
        });
      } else {
        setNotice({
          kind: 'error',
          text:
            res.error ||
            (isZh
              ? '发送开锁指令失败，请点击「连接 / 重连锁盒」后重试'
              : 'Failed to send unlock command — reconnect and retry'),
        });
      }
    } finally {
      setSendingUnlock(false);
    }
  };

  const handleManualLock = async () => {
    if (!activeDevice || !activeDevice.connected) return;
    const res = await commandBleDevice(activeDevice.id, 'LOCK');
    if (res.ok) {
      setNotice({
        kind: 'info',
        text: isZh ? '已发送手动上锁指令' : 'Manual lock command sent',
      });
    } else if (res.error) {
      setNotice({ kind: 'error', text: res.error });
    }
  };

  const handleRefreshFfe2 = async () => {
    if (!activeDevice) return;
    const res = await refreshBleDeviceStatus(activeDevice.id);
    if (res.ok) {
      const parsed = parseKunshouFfe2Hex(res.valueHex);
      setNotice({
        kind: 'info',
        text: parsed
          ? isZh
            ? `已读取锁盒状态：电压 ${(parsed.voltageMv / 1000).toFixed(2)}V · 原始帧 ${res.valueHex}`
            : `Read FFE2: ${(parsed.voltageMv / 1000).toFixed(2)}V (${res.valueHex})`
          : isZh
            ? `已刷新状态：${res.valueHex || 'OK'}`
            : `Refreshed: ${res.valueHex || 'OK'}`,
      });
    } else {
      setNotice({
        kind: 'error',
        text: res.error || (isZh ? '读取失败，请先重新连接锁盒' : 'Read failed — reconnect first'),
      });
    }
  };

  const ffe2 = activeDevice?.discoveredServices
    ?.flatMap((s) => s.characteristics)
    .find((c) => c.uuid.toLowerCase().includes('ffe2'));
  const kunshouStatus = parseKunshouFfe2Hex(ffe2?.valueHex);
  const isConnected = Boolean(activeDevice?.connected);
  const unlockHex = activeDevice?.protocol?.unlockHex || '01 06';
  const isAutoRelock = Boolean(activeDevice?.protocol?.autoRelockOnly);

  const headerTitle =
    mode === 'session_complete'
      ? isZh
        ? '计时已到 · 蓝牙解锁控制'
        : 'Ready · BLE Unlock Console'
      : mode === 'hygiene'
        ? isZh
          ? '清洁开锁 · 蓝牙手动控制'
          : 'Hygiene · BLE Unlock Console'
        : isZh
          ? '蓝牙锁盒手动控制'
          : 'BLE LockBox Control';

  const headerSub =
    mode === 'session_complete'
      ? isZh
        ? '请先确认连接锁盒，再手动点击开锁（支持多次发送），取出钥匙后再结束本次锁定。'
        : 'Confirm BLE connection, tap Manual Unlock as needed, then finish the session.'
      : mode === 'hygiene'
        ? isZh
          ? '清洁窗口期间可随时重连并多次手动开锁，清洁完毕请归位锁好。'
          : 'Reconnect and unlock manually during your hygiene window.'
        : isZh
          ? '当前未锁定，可随时连接锁盒并多次手动开锁，防止自动回锁后卡住钥匙。'
          : 'Unlocked — reconnect and unlock manually anytime.';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, { backgroundColor: colors.overlayBg }]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        />
        <LiquidGlass variant="sheet" intensity={74} style={styles.sheetOuter}>
          <View style={styles.sheetInner}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />

            {/* Header */}
            <View style={styles.headerRow}>
              <View style={{ width: 32 }} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={[styles.title, { color: colors.text }]}>{headerTitle}</Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>{headerSub}</Text>
              </View>
              <Pressable hitSlop={10} onPress={onClose} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: scrollMaxH }}
              contentContainerStyle={{ gap: 12, paddingBottom: 14 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* STEP 1: CONNECTION STATUS CARD */}
              <View
                style={[
                  styles.statusCard,
                  {
                    backgroundColor: isConnected ? colors.successSoft : colors.warningSoft,
                    borderColor: isConnected ? colors.success : colors.warning,
                  },
                ]}
              >
                <View style={styles.statusTop}>
                  <View
                    style={[
                      styles.btBadge,
                      {
                        backgroundColor: isConnected
                          ? 'rgba(16, 158, 107, 0.20)'
                          : 'rgba(217, 130, 24, 0.20)',
                      },
                    ]}
                  >
                    {checkingConn || connecting ? (
                      <ActivityIndicator size="small" color={isConnected ? colors.success : colors.warning} />
                    ) : (
                      <Ionicons
                        name={isConnected ? 'bluetooth' : 'bluetooth-outline'}
                        size={20}
                        color={isConnected ? colors.success : colors.warning}
                      />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
                        {activeDevice?.name || boundDeviceName || (isZh ? '未找到已绑定锁盒' : 'No LockBox')}
                      </Text>
                      <View
                        style={[
                          styles.connPill,
                          { backgroundColor: isConnected ? colors.success : colors.warning },
                        ]}
                      >
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#FFFFFF' }}>
                          {checkingConn
                            ? isZh
                              ? '检测中'
                              : 'CHECKING'
                            : isConnected
                              ? isZh
                                ? '已连接'
                                : 'CONNECTED'
                              : isZh
                                ? '未连接'
                                : 'DISCONNECTED'}
                        </Text>
                      </View>
                    </View>

                    <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 3 }}>
                      {activeDevice
                        ? `${isZh ? '电量' : 'Bat'} ${activeDevice.battery}% · ${activeDevice.rssi} dBm${
                            kunshouStatus ? ` · ${(kunshouStatus.voltageMv / 1000).toFixed(2)}V` : ''
                          } · ${isZh ? '指令' : 'Cmd'} ${unlockHex}`
                        : isZh
                          ? '请点击下方「重新扫描附近锁盒」选择你的设备'
                          : 'Tap Scan Nearby below to find your lockbox'}
                    </Text>
                  </View>
                </View>

                {/* Step 1 Action Row */}
                <View style={styles.step1BtnRow}>
                  {activeDevice ? (
                    <Pressable
                      disabled={connecting}
                      onPress={() => void handleReconnect()}
                      style={[
                        styles.step1Btn,
                        {
                          backgroundColor: isConnected ? colors.surface : colors.primary,
                          borderColor: isConnected ? colors.success : colors.primary,
                          opacity: connecting ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name="link-outline"
                        size={15}
                        color={isConnected ? colors.success : '#FFFFFF'}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '800',
                          color: isConnected ? colors.success : '#FFFFFF',
                        }}
                      >
                        {connecting
                          ? isZh
                            ? '正在连接...'
                            : 'Connecting...'
                          : isConnected
                            ? isZh
                              ? '重新连接'
                              : 'Reconnect'
                            : isZh
                              ? '第 1 步：连接锁盒'
                              : 'Step 1: Connect'}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    disabled={scanning}
                    onPress={() => void handleScanNearby()}
                    style={[
                      styles.step1Btn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.primary,
                      },
                    ]}
                  >
                    {scanning ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons name="radio-outline" size={15} color={colors.primary} />
                    )}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      {scanning ? (isZh ? '扫描中...' : 'Scanning...') : isZh ? '扫描附近锁盒' : 'Scan Nearby'}
                    </Text>
                  </Pressable>

                  {activeDevice && isConnected ? (
                    <Pressable
                      hitSlop={6}
                      onPress={() => void handleRefreshFfe2()}
                      style={[
                        styles.refreshIconBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons name="refresh-outline" size={16} color={colors.primary} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* Inline Nearby Scanner (when user needs to re-discover peripheral on iOS) */}
              {showScanner ? (
                <View style={[styles.scanBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <View style={styles.scanHead}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>
                      {isZh ? `附近蓝牙设备 (${filteredScan.length})` : `Nearby (${filteredScan.length})`}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 11, color: colors.textMuted }}>
                        {isZh ? '无名' : 'Unnamed'}
                      </Text>
                      <Switch value={showUnnamed} onValueChange={setShowUnnamed} />
                      <Pressable hitSlop={8} onPress={() => setShowScanner(false)}>
                        <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  </View>

                  <TextInput
                    value={filter}
                    onChangeText={setFilter}
                    placeholder={isZh ? '过滤设备名（如 KS-CB-Trapped）...' : 'Filter name...'}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.filterInput,
                      { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
                    ]}
                  />

                  {filteredScan.length === 0 && !scanning ? (
                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                      {isZh ? '暂无设备，请靠近锁盒后重新点击「扫描附近锁盒」' : 'No devices found yet'}
                    </Text>
                  ) : (
                    filteredScan.slice(0, 12).map((item) => {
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
                            onPress={() => void handleConnectScanned(item)}
                            style={[styles.miniConnectBtn, { backgroundColor: colors.primary }]}
                          >
                            {busy ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                                {isZh ? '连接' : 'Connect'}
                              </Text>
                            )}
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </View>
              ) : null}

              {/* Feedback Notice */}
              {notice ? (
                <View
                  style={[
                    styles.noticeBox,
                    {
                      backgroundColor:
                        notice.kind === 'error'
                          ? colors.dangerSoft
                          : notice.kind === 'success'
                            ? colors.successSoft
                            : colors.primarySoft,
                      borderColor:
                        notice.kind === 'error'
                          ? colors.danger
                          : notice.kind === 'success'
                            ? colors.success
                            : colors.primary,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      notice.kind === 'error'
                        ? 'alert-circle'
                        : notice.kind === 'success'
                          ? 'checkmark-circle'
                          : 'information-circle'
                    }
                    size={16}
                    color={
                      notice.kind === 'error'
                        ? colors.danger
                        : notice.kind === 'success'
                          ? colors.success
                          : colors.primary
                    }
                  />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text, flex: 1, lineHeight: 17 }}>
                    {notice.text}
                  </Text>
                </View>
              ) : null}

              {/* STEP 2: REPEATED MANUAL UNLOCK CONTROL PANEL */}
              <View style={[styles.controlCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.controlHead}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                    {isZh ? '第 2 步：手动控制开锁' : 'Step 2: Manual Unlock Control'}
                  </Text>
                  {unlockTapCount > 0 ? (
                    <View style={[styles.countBadge, { backgroundColor: colors.primarySoft }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
                        {isZh ? `已发送 ${unlockTapCount} 次` : `Sent ${unlockTapCount}x`}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={{ fontSize: 12, color: colors.textMuted, lineHeight: 17 }}>
                  {isAutoRelock
                    ? isZh
                      ? `困兽锁盒收到 ${unlockHex} 后会弹开锁舌，约 ${activeDevice?.protocol?.autoRelockSec ?? 6} 秒自动回锁。连接后可反复点击开锁，直到确认取出钥匙。`
                      : `Auto-relocks ~${activeDevice?.protocol?.autoRelockSec ?? 6}s after ${unlockHex}. Tap again anytime until key is retrieved.`
                    : isZh
                      ? `连接确认后，点击下方按钮手动发送开锁指令 (${unlockHex})，支持多次重试。`
                      : `Tap below to send manual unlock (${unlockHex}). Repeatable anytime.`}
                </Text>

                {autoRelockCountdown > 0 ? (
                  <View style={[styles.relockBanner, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
                    <Ionicons name="lock-open" size={16} color={colors.success} />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.success, flex: 1 }}>
                      {isZh
                        ? `锁舌已弹开！请在 ${autoRelockCountdown} 秒自动回锁前开盒（超时可再次点击开锁）`
                        : `Latch open! Auto-relocking in ${autoRelockCountdown}s (tap unlock again if needed)`}
                    </Text>
                  </View>
                ) : null}

                {/* Primary Manual Unlock Button (only enabled when connected!) */}
                <Pressable
                  disabled={!isConnected || sendingUnlock}
                  onPress={() => void handleManualUnlock()}
                  style={[
                    styles.manualUnlockBtn,
                    {
                      backgroundColor: isConnected ? colors.success : colors.border,
                      opacity: !isConnected || sendingUnlock ? 0.6 : 1,
                    },
                  ]}
                >
                  {sendingUnlock ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="lock-open-outline" size={20} color="#FFFFFF" />
                  )}
                  <Text style={styles.manualUnlockText}>
                    {!isConnected
                      ? isZh
                        ? '请先完成第 1 步连接锁盒'
                        : 'Connect LockBox First'
                      : sendingUnlock
                        ? isZh
                          ? '正在发送开锁指令...'
                          : 'Sending Unlock...'
                        : unlockTapCount > 0
                          ? isZh
                            ? `再次手动开锁 (${unlockHex})`
                            : `Manual Unlock Again (${unlockHex})`
                          : isZh
                            ? `手动开锁 (${unlockHex})`
                            : `Manual Unlock (${unlockHex})`}
                  </Text>
                </Pressable>

                {/* Optional Manual Lock button for non-auto-relock generic lockboxes */}
                {!isAutoRelock && Boolean(activeDevice?.protocol?.lockHex) ? (
                  <Pressable
                    disabled={!isConnected}
                    onPress={() => void handleManualLock()}
                    style={[
                      styles.secondaryActionBtn,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: colors.border,
                        opacity: isConnected ? 1 : 0.5,
                      },
                    ]}
                  >
                    <Ionicons name="lock-closed-outline" size={15} color={colors.text} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
                      {isZh ? '手动发送上锁指令' : 'Manual Lock'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Recent BLE TX/RX Logs */}
              {deviceLogs.length > 0 ? (
                <View style={[styles.logCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary, marginBottom: 4 }}>
                    {isZh ? '最近蓝牙指令回执' : 'Recent BLE Frames'}
                  </Text>
                  {deviceLogs.map((lg) => (
                    <View key={lg.id} style={styles.logRow}>
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: lg.direction === 'TX' ? colors.primary : colors.success,
                          width: 22,
                        }}
                      >
                        {lg.direction}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.text, flex: 1 }} numberOfLines={1}>
                        {lg.command} [{lg.payloadHex}] {lg.ok ? '✓' : '✗'}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted, fontVariant: ['tabular-nums'] }}>
                        {new Date(lg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>

            {/* STEP 3 / FOOTER ACTION */}
            {mode === 'session_complete' && onFinishSession ? (
              <View style={styles.footerBtns}>
                <Pressable
                  onPress={onClose}
                  style={[styles.footerSecondary, { backgroundColor: colors.surfaceAlt }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                    {isZh ? '稍后再关' : 'Keep Open'}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={finishing}
                  onPress={async () => {
                    if (finishing) return;
                    setFinishing(true);
                    try {
                      await onFinishSession();
                    } finally {
                      setFinishing(false);
                    }
                  }}
                  style={[styles.footerPrimary, { backgroundColor: colors.primary, opacity: finishing ? 0.65 : 1 }]}
                >
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFFFFF' }}>
                    {isZh ? '已取走钥匙 · 结束锁定' : 'Key Retrieved · Finish Lock'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={onClose} style={[styles.singleFooterBtn, { backgroundColor: colors.primary }]}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFFFFF' }}>
                  {mode === 'hygiene'
                    ? isZh
                      ? '返回清洁倒计时'
                      : 'Back to Hygiene Timer'
                    : isZh
                      ? '关闭控制台'
                      : 'Close Console'}
                </Text>
              </Pressable>
            )}
          </View>
        </LiquidGlass>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheetOuter: { width: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  sheetInner: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, gap: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 3, textAlign: 'center', lineHeight: 16 },
  statusCard: { borderRadius: 18, borderWidth: 1.5, padding: 13, gap: 11 },
  statusTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btBadge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  connPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  step1BtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step1Btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  refreshIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBox: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 8 },
  scanHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12 },
  scanRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, borderWidth: 1 },
  miniConnectBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, minWidth: 58, alignItems: 'center' },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  controlCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  controlHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  relockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  manualUnlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 999,
  },
  manualUnlockText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  logCard: { borderRadius: 14, borderWidth: 1, padding: 11, gap: 4 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerBtns: { flexDirection: 'row', gap: 10, marginTop: 2 },
  footerSecondary: {
    flex: 0.85,
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerPrimary: {
    flex: 1.5,
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  singleFooterBtn: {
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
});
