# LoveIn Local

一个 **100% 本地离线运行** 的 React Native + Expo（iOS / Android / Web）隐私空间与定时上锁应用。采用与现代跨端原生应用一致的架构：TypeScript + React Native + Expo，搭配 5 个自定义 iOS Swift 原生 Expo 模块、1 个 SwiftUI WidgetKit / ActivityKit 灵动岛扩展，以及完整的 Web 端运行与模拟能力。

## 核心本地功能

1. **定时上锁与 AES-256-GCM 密码封印（上锁页）**
   - 三种锁定模式：标准倒计时、随机隐藏时长（盲盒模式）、严格密码封印模式
   - 使用 `LocalSealed`（iOS `CryptoKit` AES-256-GCM / Web `Web Crypto` AES-256-GCM + SHA-256 完整性校验）本地加密封存组合锁密码、私密口令或锁盒钥匙照片
   - 支持加减时、冻结/恢复、随机轮盘、锁盒拍照打卡存证、密文完整性校验、紧急破封解锁与完整历史日志
   - 支持绑定蓝牙锁盒，定时上锁期间阻止蓝牙提前开锁，到期自动联动发送开锁指令
2. **应用隐私锁（设置页 + 全局遮罩层）**
   - `LocalAppLock`：100,000 轮 `PBKDF2-HMAC-SHA256` + 随机盐派生 PIN 哈希，保存在本机 Keychain / SecureStore
   - 支持 Face ID / 生物识别解锁、切后台自动上锁超时、隐私模糊遮罩（`SceneDelegate` / Web visibilitychange）与防截屏保护
3. **蓝牙锁盒与硬件控制（锁盒页）**
   - 原生支持 CoreBluetooth / `react-native-ble-plx`，Web 端支持 Web Bluetooth API 及内置虚拟锁盒模拟器（含 GATT 帧十六进制日志）
4. **私密语音与图文日记（日记页）**
   - 本地录音与回放、照片附件、情绪与标签筛选，支持单条正文 AES-256-GCM 加密封存与临时解密查看
5. **本地运动轨迹与步数校验（轨迹页）**
   - 支持跑步/散步/骑行/徒步 GPS 记录与桌面路线模拟演示
   - 本地步幅与里程一致性核验（`CMPedometer` / 步数校验）
   - 本地起终点裁剪与自定义私密地点屏蔽区，运动达标可联动减少上锁时间
6. **灵动岛 / 实时活动 & 本地存储管理**
   - `targets/live-widget/` 提供完整 SwiftUI + WidgetKit + ActivityKit 灵动岛与锁屏实时活动代码，Web/Android 端同步展示顶部灵动岛实时状态条
   - 支持中英文即时切换、浅色/深色主题、缓存上限设置、全量本地 JSON 导出/导入与一键清空

## 目录结构

- `App.tsx`：主应用壳层、底部导航与全局锁屏层
- `src/core/`：类型定义、主题配色、中英文国际化、AsyncStorage 持久化状态库
- `src/native/`：跨平台原生桥接（自动优先调用 iOS Swift 原生模块，Web/Expo Go 下使用真实 Web Crypto / Geolocation / Web Bluetooth 实现）
- `src/screens/`：上锁、锁盒、日记、轨迹、设置五大功能页
- `modules/`：5 个 iOS Swift 本地 Expo 模块（`local-app-lock`、`local-sealed`、`local-live`、`local-track`、`local-storage`）
- `targets/live-widget/`：iOS SwiftUI WidgetKit + ActivityKit 灵动岛扩展源码
- `plugins/`：3 个自定义 Expo Config Plugin（`with-ios-scene-delegate.cjs`、`with-image-cache.cjs`、`with-version-code.cjs`）

## 本地运行与构建

### 1. Windows / macOS / Linux 浏览器直接预览
```bash
npm run web
```

### 2. 生成 iOS / Android 原生工程（需 macOS + Xcode 编译 iOS）
```bash
npx expo prebuild --platform ios
npx expo run:ios
```
如需启用蓝牙原生库与灵动岛 Target，可在构建原生开发包时安装并配置 `react-native-ble-plx` 与 `@bacons/apple-targets`。
