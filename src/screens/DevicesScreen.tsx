import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { BleDeviceState, BleProtocolConfig, BleScannedDevice } from '../core/types';
import {
  BLE_PROTOCOL_PRESETS,
  checkWindowsBleBridge,
  isNativeBleAvailable,
  isWebBluetoothAvailable,
  parseKunshouFfe2Hex,
  readWindowsBleChar,
  scanNearbyBleDevices,
} from '../native/bleLockBox';

export const DevicesScreen: React.FC = () => {
  const {
    colors,
    t,
    settings,
    activeLock,
    bleDevices,
    bleLogs,
    addKunshouVirtualDevice,
    addVirtualBleDevice,
    scanWebBleDevice,
    connectBridgeBleDevice,
    refreshBleDeviceStatus,
    toggleBleConnection,
    commandBleDevice,
    sendCustomBleHex,
    updateBleDeviceProtocol,
    removeBleDevice,
  } = useApp();

  const isZh = settings.language === 'zh-Hans';
  const [bridgeOnline, setBridgeOnline] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [connectingAddr, setConnectingAddr] = useState<string | null>(null);
  const [scannedList, setScannedList] = useState<BleScannedDevice[]>([]);
  const [scanFilter, setScanFilter] = useState('');
  const [showUnnamed, setShowUnnamed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [extraServiceInput, setExtraServiceInput] = useState('');
  const [expandedDeviceId, setExpandedDeviceId] = useState<string | null>(null);
  const [rawHexInputs, setRawHexInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    let mounted = true;
    const probe = async () => {
      const ok = await checkWindowsBleBridge();
      if (mounted) setBridgeOnline(ok);
    };
    void probe();
    const id = setInterval(() => void probe(), 5000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((c) => (c === msg ? null : c)), 5000);
  };

  const filteredScanList = useMemo(() => {
    const q = scanFilter.trim().toLowerCase();
    return scannedList.filter((d) => {
      if (!showUnnamed && !d.hasName) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.address.toLowerCase().includes(q) ||
        d.serviceUuids.some((u) => u.toLowerCase().includes(q))
      );
    });
  }, [scannedList, scanFilter, showUnnamed]);

  const handleScanReal = async () => {
    if (scanning) return;

    // 1. Native iOS / Android CoreBluetooth (react-native-ble-plx) OR Windows WinRT BLE Bridge
    const nativeReady = isNativeBleAvailable();
    const ok = nativeReady || bridgeOnline || (await checkWindowsBleBridge());
    if (ok) {
      if (!nativeReady) setBridgeOnline(true);
      setScanning(true);
      try {
        const list = await scanNearbyBleDevices(5);
        setScannedList(list);
        const namedCount = list.filter((d) => d.hasName).length;
        showNotice(
          isZh
            ? `${nativeReady ? '手机原生蓝牙' : 'Windows 原生蓝牙'}扫描完成：共发现 ${list.length} 台 BLE 设备（其中 ${namedCount} 台带广播名称）`
            : `${nativeReady ? 'Native BLE' : 'Windows BLE'} scan found ${list.length} devices (${namedCount} named)`
        );
      } catch (e) {
        showNotice(String(e instanceof Error ? e.message : e));
      } finally {
        setScanning(false);
      }
      return;
    }

    // 2. Fallback to browser Web Bluetooth API (Chrome / Edge)
    if (!isWebBluetoothAvailable()) {
      showNotice(
        isZh
          ? '内置浏览器不支持 Web Bluetooth，请确保本机蓝牙桥接服务（bridge/ble_bridge.py）已启动，或用 Chrome/Edge 打开。'
          : 'Web Bluetooth unavailable here. Start bridge/ble_bridge.py for Windows BLE or open in Chrome/Edge.'
      );
      return;
    }
    try {
      const extras = extraServiceInput
        .split(/[\s,，]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const dev = await scanWebBleDevice(extras);
      setExpandedDeviceId(dev.id);
      const svcCount = dev.discoveredServices?.length ?? 0;
      showNotice(
        isZh
          ? `已连接「${dev.name}」，自动探测到 ${svcCount} 个 GATT 服务`
          : `Connected to ${dev.name}, discovered ${svcCount} GATT services`
      );
    } catch (e) {
      showNotice(String(e instanceof Error ? e.message : e));
    }
  };

  const handleConnectScanned = async (item: BleScannedDevice) => {
    if (connectingAddr) return;
    setConnectingAddr(item.address);
    try {
      const dev = await connectBridgeBleDevice(item);
      setExpandedDeviceId(dev.id);
      const svcCount = dev.discoveredServices?.length ?? 0;
      showNotice(
        isZh
          ? `已连接「${dev.name}」并探测到 ${svcCount} 个 GATT 服务，已自动展开协议面板`
          : `Connected to ${dev.name} (${svcCount} GATT services discovered)`
      );
    } catch (e) {
      showNotice(
        isZh
          ? `连接失败：${e instanceof Error ? e.message : String(e)}（请确保锁盒已唤醒且未连着微信小程序）`
          : `Connect failed: ${e instanceof Error ? e.message : String(e)}`
      );
    } finally {
      setConnectingAddr(null);
    }
  };

  const handleCommand = async (deviceId: string, action: 'LOCK' | 'UNLOCK') => {
    const dev = bleDevices.find((d) => d.id === deviceId);
    const res = await commandBleDevice(deviceId, action);
    if (res.blocked) {
      showNotice(t.devices.blockedBySession);
    } else if (res.error) {
      showNotice(res.error);
    } else if (res.ok && action === 'UNLOCK' && dev?.protocol?.autoRelockOnly) {
      const sec = dev.protocol.autoRelockSec ?? 6;
      showNotice(
        isZh
          ? `已向 ${dev.name} 下发开锁指令 (${dev.protocol.unlockHex})，请在约 ${sec} 秒自动回锁前开启盒盖`
          : `Sent unlock pulse (${dev.protocol.unlockHex}) to ${dev.name} — auto-relocks in ~${sec}s`
      );
    }
  };

  const handleRefreshStatus = async (dev: BleDeviceState) => {
    const r = await refreshBleDeviceStatus(dev.id);
    if (r.ok) {
      showNotice(
        isZh ? `已刷新 ${dev.name} 状态 (FFE2): ${r.valueHex}` : `Refreshed FFE2: ${r.valueHex}`
      );
    } else if (r.error) {
      showNotice(r.error);
    }
  };

  const patchProtocol = (dev: BleDeviceState, patch: Partial<BleProtocolConfig>) => {
    const current = dev.protocol ?? BLE_PROTOCOL_PRESETS[0];
    updateBleDeviceProtocol(dev.id, { ...current, ...patch });
  };

  const handleSendRawHex = async (dev: BleDeviceState) => {
    const hex = (rawHexInputs[dev.id] || '').trim();
    if (!hex) return;
    const res = await sendCustomBleHex(dev.id, hex, 'CUSTOM_HEX');
    if (!res.ok && res.error) {
      showNotice(res.error);
    } else {
      showNotice(isZh ? `已发送自定义帧：${hex}` : `Sent custom frame: ${hex}`);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.screenTitle, { color: colors.text }]}>{t.devices.title}</Text>
      <Text style={[styles.screenSub, { color: colors.textMuted }]}>{t.devices.subtitle}</Text>

      {/* Dedicated Kunshou Technology LockBox Adapter Card */}
      <View
        style={[
          styles.kunshouCard,
          { backgroundColor: colors.surface, borderColor: colors.primary },
        ]}
      >
        <View style={styles.deviceHead}>
          <View style={[styles.devIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="paw" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.devName, { color: colors.text }]}>
              {isZh ? '困兽科技蓝牙锁盒适配（本机真实蓝牙扫描）' : 'Kunshou Tech BLE LockBox Adapter'}
            </Text>
            <Text style={[styles.devMeta, { color: colors.textSecondary }]}>
              {bridgeOnline
                ? isZh
                  ? '已连接本机 Windows 原生 BLE 桥接（WinRT），无需浏览器 Web Bluetooth 权限，直接扫描并连接身边实体困兽锁盒。'
                  : 'Connected to local Windows WinRT BLE Bridge — scans & connects real nearby lock boxes directly.'
                : isZh
                  ? '未检测到本机 Windows BLE 桥接，将使用浏览器 Web Bluetooth API（需 Chrome/Edge）。'
                  : 'Windows BLE bridge offline — will use browser Web Bluetooth API.'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.bridgeBadge,
            { backgroundColor: bridgeOnline ? colors.successSoft : colors.surfaceAlt },
          ]}
        >
          <View
            style={[
              styles.bridgeDot,
              { backgroundColor: bridgeOnline ? colors.success : colors.textMuted },
            ]}
          />
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: bridgeOnline ? colors.success : colors.textMuted,
            }}
          >
            {bridgeOnline
              ? isZh
                ? 'Windows 原生 BLE 桥接在线 (127.0.0.1:8082)'
                : 'Windows WinRT BLE Bridge Online (127.0.0.1:8082)'
              : isZh
                ? 'Windows BLE 桥接离线（可运行 python bridge/ble_bridge.py）'
                : 'Windows BLE Bridge Offline'}
          </Text>
        </View>

        {!bridgeOnline ? (
          <TextInput
            value={extraServiceInput}
            onChangeText={setExtraServiceInput}
            placeholder={
              isZh
                ? '可选：补充自定义 Service UUID（如 fff0 或 128位UUID）'
                : 'Optional: extra Service UUIDs'
            }
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
        ) : null}

        <View style={styles.btnRow}>
          <Pressable
            disabled={scanning}
            onPress={() => void handleScanReal()}
            style={[
              styles.actionPill,
              { backgroundColor: colors.primary, borderColor: colors.primary, opacity: scanning ? 0.7 : 1 },
            ]}
          >
            {scanning ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <Ionicons name="bluetooth" size={17} color={colors.primaryText} />
            )}
            <Text style={[styles.actionPillText, { color: colors.primaryText }]}>
              {scanning
                ? isZh
                  ? '正在扫描附近蓝牙 (5秒)...'
                  : 'Scanning nearby BLE (5s)...'
                : isZh
                  ? '扫描困兽实体锁盒 & 探测 GATT'
                  : 'Scan Real LockBox & Inspect GATT'}
            </Text>
          </Pressable>
          <Pressable
            onPress={addKunshouVirtualDevice}
            style={[styles.actionPill, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Ionicons name="cube-outline" size={17} color={colors.primary} />
            <Text style={[styles.actionPillText, { color: colors.primary }]}>
              {isZh ? '添加困兽虚拟锁盒' : 'Add Kunshou Simulator'}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={addVirtualBleDevice}
          style={[styles.ghostBtn, { borderColor: colors.border }]}
        >
          <Ionicons name="add-circle-outline" size={15} color={colors.textSecondary} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary }}>
            {t.devices.addSimulated}
          </Text>
        </Pressable>
      </View>

      {notice ? (
        <View style={[styles.notice, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
          <Ionicons name="information-circle" size={16} color={colors.warning} />
          <Text style={[styles.noticeText, { color: colors.text }]}>{notice}</Text>
        </View>
      ) : null}

      {/* Live Nearby Real BLE Scan Results */}
      {scannedList.length > 0 ? (
        <View style={[styles.deviceCard, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
          <View style={styles.scanHeader}>
            <Text style={[styles.devName, { color: colors.text }]}>
              {isZh
                ? `附近扫描到的真实 BLE 设备 (${filteredScanList.length}/${scannedList.length})`
                : `Nearby Real BLE Devices (${filteredScanList.length}/${scannedList.length})`}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {isZh ? '显示无名设备' : 'Unnamed'}
              </Text>
              <Switch value={showUnnamed} onValueChange={setShowUnnamed} />
            </View>
          </View>

          <TextInput
            value={scanFilter}
            onChangeText={setScanFilter}
            placeholder={isZh ? '按设备名 / MAC 地址 / UUID 过滤...' : 'Filter by name, MAC, or UUID...'}
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />

          {filteredScanList.slice(0, 25).map((item) => {
            const busy = connectingAddr === item.address;
            return (
              <View
                key={item.address}
                style={[styles.scanRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                    {item.name}
                  </Text>
                  <Text style={[styles.monoUuid, { color: colors.textMuted }]}>
                    {item.address} · {item.rssi} dBm
                  </Text>
                  {item.serviceUuids.length > 0 ? (
                    <Text style={[styles.monoUuid, { color: colors.primary }]} numberOfLines={1}>
                      UUID: {item.serviceUuids.join(', ')}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  disabled={Boolean(connectingAddr)}
                  onPress={() => void handleConnectScanned(item)}
                  style={[
                    styles.connectSmallBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: connectingAddr && !busy ? 0.4 : 1,
                    },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={colors.primaryText} />
                  ) : (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primaryText }}>
                      {isZh ? '连接探测' : 'Connect'}
                    </Text>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Paired / Connected Devices */}
      {bleDevices.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="hardware-chip-outline" size={34} color={colors.textMuted} />
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.devices.noDevices}</Text>
        </View>
      ) : (
        bleDevices.map((dev) => {
          const isBoundActive =
            activeLock?.boundBleDeviceId === dev.id &&
            (activeLock.status === 'locked' || activeLock.status === 'frozen');
          const proto = dev.protocol ?? BLE_PROTOCOL_PRESETS[0];
          const isExpanded = expandedDeviceId === dev.id;
          const ffe2Char = dev.discoveredServices
            ?.flatMap((s) => s.characteristics)
            .find((c) => c.uuid.toLowerCase().includes('ffe2'));
          const kunshouStatus = parseKunshouFfe2Hex(ffe2Char?.valueHex);

          return (
            <View
              key={dev.id}
              style={[
                styles.deviceCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: isBoundActive ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={styles.deviceHead}>
                <View style={[styles.devIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons
                    name={dev.locked ? 'lock-closed' : 'lock-open-outline'}
                    size={22}
                    color={colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.devName, { color: colors.text }]}>{dev.name}</Text>
                  <Text style={[styles.devMeta, { color: colors.textMuted }]}>
                    {dev.model} · {dev.id}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setExpandedDeviceId(isExpanded ? null : dev.id)}
                  style={{ padding: 6 }}
                >
                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'options-outline'}
                    size={19}
                    color={colors.primary}
                  />
                </Pressable>
                <Pressable onPress={() => removeBleDevice(dev.id)} style={{ padding: 6 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              <View style={styles.statRow}>
                <View
                  style={[
                    styles.statPill,
                    { backgroundColor: dev.connected ? colors.successSoft : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: dev.connected ? colors.success : colors.textMuted,
                    }}
                  >
                    {dev.connected ? t.devices.connected : t.devices.disconnected}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statPill,
                    { backgroundColor: dev.locked ? colors.primarySoft : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: dev.locked ? colors.primary : colors.textSecondary,
                    }}
                  >
                    {dev.locked ? t.devices.locked : t.devices.unlocked}
                  </Text>
                </View>
                <Text style={[styles.metaStat, { color: colors.textSecondary }]}>
                  {t.devices.battery} {dev.battery}% · {t.devices.signal} {dev.rssi} dBm
                </Text>
              </View>

              {kunshouStatus ? (
                <View style={[styles.boundBanner, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name="pulse-outline" size={14} color={colors.primary} />
                  <Text style={{ fontSize: 11, color: colors.textSecondary, flex: 1 }}>
                    {isZh
                      ? `FFE2 实时状态: 0x${kunshouStatus.stateByte.toString(16).padStart(2, '0').toUpperCase()} · 电压 ${(kunshouStatus.voltageMv / 1000).toFixed(3)}V · 锁内倒计时 ${kunshouStatus.timerSeconds}s`
                      : `FFE2 Status: 0x${kunshouStatus.stateByte.toString(16).padStart(2, '0').toUpperCase()} · ${(kunshouStatus.voltageMv / 1000).toFixed(3)}V · Timer ${kunshouStatus.timerSeconds}s`}
                  </Text>
                </View>
              ) : null}

              {isBoundActive ? (
                <View style={[styles.boundBanner, { backgroundColor: colors.warningSoft }]}>
                  <Ionicons name="shield-outline" size={14} color={colors.warning} />
                  <Text style={{ fontSize: 11, color: colors.warning, fontWeight: '600', flex: 1 }}>
                    {t.devices.blockedBySession}
                  </Text>
                </View>
              ) : null}

              {proto.autoRelockOnly ? (
                <View style={[styles.boundBanner, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="time-outline" size={14} color={colors.primary} />
                  <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', flex: 1 }}>
                    {isZh
                      ? `自动回锁型锁盒：合盖或约 ${proto.autoRelockSec ?? 6} 秒自动上锁，仅下发 ${proto.unlockHex} 触发开锁`
                      : `Auto-relock box: locks automatically after ~${proto.autoRelockSec ?? 6}s; sends ${proto.unlockHex} to unlock`}
                  </Text>
                </View>
              ) : null}

              <View style={styles.cmdRow}>
                <Pressable
                  onPress={() => toggleBleConnection(dev.id)}
                  style={[styles.cmdBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                >
                  <Text style={[styles.cmdBtnText, { color: colors.text }]}>
                    {dev.connected ? t.devices.disconnect : t.devices.connect}
                  </Text>
                </Pressable>
                {proto.autoRelockOnly ? (
                  <Pressable
                    disabled={!dev.connected}
                    onPress={() => void handleRefreshStatus(dev)}
                    style={[
                      styles.cmdBtn,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: colors.primary,
                        opacity: dev.connected ? 1 : 0.4,
                      },
                    ]}
                  >
                    <Text style={[styles.cmdBtnText, { color: colors.primary }]}>
                      {isZh ? '刷新状态 (FFE2)' : 'Refresh Status'}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    disabled={!dev.connected}
                    onPress={() => void handleCommand(dev.id, 'LOCK')}
                    style={[
                      styles.cmdBtn,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                        opacity: dev.connected ? 1 : 0.4,
                      },
                    ]}
                  >
                    <Text style={[styles.cmdBtnText, { color: colors.primaryText }]}>
                      {t.devices.sendLock}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  disabled={!dev.connected}
                  onPress={() => void handleCommand(dev.id, 'UNLOCK')}
                  style={[
                    styles.cmdBtn,
                    {
                      backgroundColor: isBoundActive ? colors.dangerSoft : colors.successSoft,
                      borderColor: isBoundActive ? colors.danger : colors.success,
                      opacity: dev.connected ? 1 : 0.4,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.cmdBtnText,
                      { color: isBoundActive ? colors.danger : colors.success },
                    ]}
                  >
                    {proto.autoRelockOnly
                      ? isZh
                        ? `开锁 (${proto.unlockHex})`
                        : `Unlock (${proto.unlockHex})`
                      : t.devices.sendUnlock}
                  </Text>
                </Pressable>
              </View>

              {/* Expandable GATT Inspector & Protocol Config Panel */}
              {isExpanded ? (
                <View style={[styles.protocolPanel, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <Text style={[styles.panelTitle, { color: colors.text }]}>
                    {isZh ? 'GATT 协议配置与指令调试' : 'GATT Protocol Config & Raw Hex Debugger'}
                  </Text>

                  <View style={styles.presetRow}>
                    {BLE_PROTOCOL_PRESETS.map((preset) => {
                      const active = proto.profileId === preset.profileId;
                      return (
                        <Pressable
                          key={preset.profileId}
                          onPress={() => updateBleDeviceProtocol(dev.id, { ...preset })}
                          style={[
                            styles.presetChip,
                            {
                              backgroundColor: active ? colors.primary : colors.surface,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '600',
                              color: active ? colors.primaryText : colors.text,
                            }}
                          >
                            {preset.profileName.split(' ')[0]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {dev.discoveredServices && dev.discoveredServices.length > 0 ? (
                    <View style={styles.discoveredBox}>
                      <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>
                        {isZh
                          ? '已探测到的 GATT 服务（点击特征值一键填入写入通道）：'
                          : 'Discovered GATT Services (tap characteristic to select):'}
                      </Text>
                      {dev.discoveredServices.map((svc) => (
                        <View key={svc.uuid} style={{ marginTop: 4, gap: 3 }}>
                          <Text selectable style={[styles.monoUuid, { color: colors.primary }]}>
                            SVC: {svc.uuid}
                          </Text>
                          {svc.characteristics.map((ch) => (
                            <Pressable
                              key={ch.uuid}
                              onPress={async () => {
                                if (
                                  ch.properties.includes('write') ||
                                  ch.properties.includes('writeNoResp') ||
                                  ch.properties.includes('write-without-response')
                                ) {
                                  patchProtocol(dev, {
                                    serviceUuid: svc.uuid,
                                    writeCharUuid: ch.uuid,
                                    writeWithoutResponse:
                                      !ch.properties.includes('write') &&
                                      (ch.properties.includes('writeNoResp') ||
                                        ch.properties.includes('write-without-response')),
                                  });
                                  showNotice(
                                    isZh ? `已选中写入特征：${ch.uuid.slice(4, 8).toUpperCase()}` : `Selected write char ${ch.uuid}`
                                  );
                                } else if (ch.properties.includes('read') && dev.source === 'win_bridge') {
                                  const r = await readWindowsBleChar(dev.id, ch.uuid);
                                  if (r.ok) {
                                    showNotice(
                                      `READ [${ch.uuid.slice(4, 8).toUpperCase()}]: ${r.valueText ? `"${r.valueText}" (${r.valueHex})` : r.valueHex || '(empty)'}`
                                    );
                                  } else if (r.error) {
                                    showNotice(r.error);
                                  }
                                }
                              }}
                              style={[styles.charRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
                            >
                              <View style={{ flex: 1, gap: 2 }}>
                                <Text selectable style={[styles.monoUuid, { color: colors.text }]}>
                                  {ch.uuid}
                                </Text>
                                {ch.valueHex || ch.valueText ? (
                                  <Text selectable style={[styles.monoUuid, { color: colors.success }]}>
                                    {ch.valueText ? `"${ch.valueText}" · ` : ''}
                                    HEX: {ch.valueHex}
                                  </Text>
                                ) : null}
                              </View>
                              <Text style={{ fontSize: 10, fontWeight: '700', color: colors.accent }}>
                                {ch.properties.join('/')}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>Service UUID</Text>
                  <TextInput
                    value={proto.serviceUuid}
                    onChangeText={(v) => patchProtocol(dev, { serviceUuid: v })}
                    style={[styles.monoInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  />

                  <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>Write Characteristic UUID</Text>
                  <TextInput
                    value={proto.writeCharUuid}
                    onChangeText={(v) => patchProtocol(dev, { writeCharUuid: v })}
                    style={[styles.monoInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  />

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>
                        {proto.autoRelockOnly
                          ? isZh
                            ? '上锁方式（自动回锁）'
                            : 'Lock Mode (Auto-Relock)'
                          : isZh
                            ? '上锁指令 (Hex)'
                            : 'Lock Frame (Hex)'}
                      </Text>
                      <TextInput
                        value={proto.lockHex}
                        onChangeText={(v) => patchProtocol(dev, { lockHex: v })}
                        placeholder={proto.autoRelockOnly ? (isZh ? '合盖/6秒自动上锁，无需发送' : 'Auto-relocks') : ''}
                        placeholderTextColor={colors.textMuted}
                        editable={!proto.autoRelockOnly}
                        style={[
                          styles.monoInput,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                            color: colors.text,
                            opacity: proto.autoRelockOnly ? 0.6 : 1,
                          },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>
                        {isZh ? '开锁指令 (Hex)' : 'Unlock Frame (Hex)'}
                      </Text>
                      <TextInput
                        value={proto.unlockHex}
                        onChangeText={(v) => patchProtocol(dev, { unlockHex: v })}
                        style={[styles.monoInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                      />
                    </View>
                  </View>

                  <View style={styles.switchRow}>
                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                      Write Without Response
                    </Text>
                    <Switch
                      value={Boolean(proto.writeWithoutResponse)}
                      onValueChange={(v) => patchProtocol(dev, { writeWithoutResponse: v })}
                    />
                  </View>

                  <Text style={[styles.fieldLbl, { color: colors.textSecondary }]}>
                    {isZh ? '调试：发送任意自定义 Hex 帧' : 'Debug: Send Custom Raw Hex'}
                  </Text>
                  <View style={styles.rawRow}>
                    <TextInput
                      value={rawHexInputs[dev.id] || ''}
                      onChangeText={(v) => setRawHexInputs((prev) => ({ ...prev, [dev.id]: v }))}
                      placeholder="A5 01 00 A4"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.monoInput,
                        { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
                      ]}
                    />
                    <Pressable
                      disabled={!dev.connected}
                      onPress={() => void handleSendRawHex(dev)}
                      style={[
                        styles.sendRawBtn,
                        { backgroundColor: colors.primary, opacity: dev.connected ? 1 : 0.4 },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryText }}>
                        {isZh ? '发送' : 'Send'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      {/* GATT Frame Log (TX & RX) */}
      <View style={[styles.logCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.logTitle, { color: colors.text }]}>{t.devices.gattLogs}</Text>
        {bleLogs.length === 0 ? (
          <Text style={[styles.devMeta, { color: colors.textMuted }]}>—</Text>
        ) : (
          bleLogs.slice(0, 20).map((l) => (
            <View key={l.id} style={styles.logRow}>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '800',
                  color: l.direction === 'RX' ? colors.success : colors.primary,
                  width: 22,
                }}
              >
                {l.direction ?? 'TX'}
              </Text>
              <Text style={[styles.logCmd, { color: colors.text }]} numberOfLines={1}>
                {l.deviceName} · {l.command}
              </Text>
              <Text selectable style={[styles.logHex, { color: l.ok ? colors.primary : colors.danger }]}>
                {l.payloadHex}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  screenSub: { fontSize: 12, lineHeight: 18 },
  kunshouCard: { borderRadius: 18, borderWidth: 1.5, padding: 16, gap: 10 },
  bridgeBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  bridgeDot: { width: 8, height: 8, borderRadius: 4 },
  input: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12 },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionPill: {
    flex: 1,
    minWidth: 145,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  actionPillText: { fontSize: 12, fontWeight: '700' },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 12, borderWidth: 1 },
  noticeText: { fontSize: 12, flex: 1 },
  scanHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  scanRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1 },
  connectSmallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, minWidth: 68, alignItems: 'center' },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 28, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13, textAlign: 'center' },
  deviceCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  deviceHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  devIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  devName: { fontSize: 15, fontWeight: '700' },
  devMeta: { fontSize: 11, marginTop: 2, lineHeight: 16 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  statPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  metaStat: { fontSize: 12 },
  boundBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: 10 },
  cmdRow: { flexDirection: 'row', gap: 8 },
  cmdBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, borderWidth: 1, alignItems: 'center' },
  cmdBtnText: { fontSize: 12, fontWeight: '700' },
  protocolPanel: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8, marginTop: 4 },
  panelTitle: { fontSize: 13, fontWeight: '700' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  discoveredBox: { gap: 4, marginVertical: 4 },
  charRow: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 7, borderRadius: 8, borderWidth: 1 },
  fieldLbl: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  monoUuid: { fontSize: 10, fontFamily: 'monospace' },
  monoInput: { borderRadius: 9, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 7, fontSize: 11, fontFamily: 'monospace' },
  twoCol: { flexDirection: 'row', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rawRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sendRawBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9 },
  logCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8 },
  logTitle: { fontSize: 15, fontWeight: '700' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logCmd: { fontSize: 12, flex: 1 },
  logHex: { fontSize: 11, fontFamily: 'monospace', fontWeight: '700' },
});
