import ExpoModulesCore
import Foundation

public final class LocalStorageModule: Module {
  private let cacheLimitKey = "loveinlocal.storage.imageCacheBytes"

  public func definition() -> ModuleDefinition {
    Name("LocalStorage")

    AsyncFunction("setImageCacheLimit") { (bytes: Int) -> Bool in
      let clamped = max(10 * 1024 * 1024, min(bytes, 1024 * 1024 * 1024))
      UserDefaults.standard.set(clamped, forKey: self.cacheLimitKey)
      URLCache.shared.diskCapacity = clamped
      return true
    }

    AsyncFunction("getCacheStats") { () -> [String: Any] in
      let limit = UserDefaults.standard.integer(forKey: self.cacheLimitKey)
      let effectiveLimit = limit > 0 ? limit : 128 * 1024 * 1024
      let cachesDir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      let diskBytes = cachesDir.map { self.directorySize(url: $0) } ?? 0
      return [
        "diskBytes": diskBytes,
        "limitBytes": effectiveLimit,
        "urlCacheBytes": URLCache.shared.currentDiskUsage
      ]
    }

    AsyncFunction("clearImageCache") { () -> Bool in
      URLCache.shared.removeAllCachedResponses()
      if let cachesDir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first {
        let items = (try? FileManager.default.contentsOfDirectory(at: cachesDir, includingPropertiesForKeys: nil)) ?? []
        for item in items {
          try? FileManager.default.removeItem(at: item)
        }
      }
      return true
    }
  }

  private func directorySize(url: URL) -> Int {
    guard let enumerator = FileManager.default.enumerator(
      at: url,
      includingPropertiesForKeys: [.fileSizeKey],
      options: [.skipsHiddenFiles]
    ) else { return 0 }
    var total = 0
    for case let fileURL as URL in enumerator {
      if let size = try? fileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize {
        total += size
      }
    }
    return total
  }
}
