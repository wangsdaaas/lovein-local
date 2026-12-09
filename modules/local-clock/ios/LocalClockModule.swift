import ExpoModulesCore
import Foundation

public final class LocalClockModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LocalClock")

    Function("getClockSnapshot") { () -> [String: Double] in
      let wallMs = Date().timeIntervalSince1970 * 1000.0
      let uptimeMs = ProcessInfo.processInfo.systemUptime * 1000.0
      let bootMs = self.getKernelBootTimeMs() ?? (wallMs - uptimeMs)
      return [
        "wallTimeMs": wallMs,
        "monotonicMs": uptimeMs,
        "bootEpochMs": bootMs
      ]
    }
  }

  private func getKernelBootTimeMs() -> Double? {
    var tv = timeval()
    var size = MemoryLayout<timeval>.stride
    var mib: [Int32] = [CTL_KERN, KERN_BOOTTIME]
    let status = sysctl(&mib, UInt32(mib.count), &tv, &size, nil, 0)
    guard status == 0 else { return nil }
    return Double(tv.tv_sec) * 1000.0 + Double(tv.tv_usec) / 1000.0
  }
}
