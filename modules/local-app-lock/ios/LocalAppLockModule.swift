import ExpoModulesCore
import CommonCrypto
import LocalAuthentication
import Security
import UIKit

public final class LocalAppLockModule: Module {
  private let service = "fun.lovein.local.applock"
  private let account = "pin.pbkdf2.v1"
  private let defaultRounds: UInt32 = 100_000
  private let keyLength = 32
  private var privacyOverlay: UIVisualEffectView?
  private var resignObserver: NSObjectProtocol?
  private var activeObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("LocalAppLock")

    OnCreate {
      self.resignObserver = NotificationCenter.default.addObserver(
        forName: UIApplication.willResignActiveNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.showPrivacyBlur()
      }
      self.activeObserver = NotificationCenter.default.addObserver(
        forName: UIApplication.didBecomeActiveNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.hidePrivacyBlur()
      }
    }

    OnDestroy {
      if let obs = self.resignObserver { NotificationCenter.default.removeObserver(obs) }
      if let obs = self.activeObserver { NotificationCenter.default.removeObserver(obs) }
    }

    AsyncFunction("derivePinHash") { (pin: String, saltHex: String, rounds: Int) -> String in
      guard rounds >= 10_000, let salt = Data(hexString: saltHex), salt.count >= 16 else {
        throw NSError(domain: "E_APPLOCK_PBKDF2", code: 1, userInfo: [
          NSLocalizedDescriptionKey: "Bad salt or rounds"
        ])
      }
      return try self.pbkdf2(password: pin, salt: salt, rounds: UInt32(rounds)).hexString
    }

    AsyncFunction("setPin") { (pin: String) -> Bool in
      var saltBytes = [UInt8](repeating: 0, count: 16)
      let status = SecRandomCopyBytes(kSecRandomDefault, saltBytes.count, &saltBytes)
      guard status == errSecSuccess else {
        throw NSError(domain: "E_APPLOCK_RANDOM", code: Int(status), userInfo: [
          NSLocalizedDescriptionKey: "No random bytes (\(status))"
        ])
      }
      let salt = Data(saltBytes)
      let derived = try self.pbkdf2(password: pin, salt: salt, rounds: self.defaultRounds)
      let payload = "\(self.defaultRounds):\(salt.hexString):\(derived.hexString)"
      return self.saveKeychain(value: payload)
    }

    AsyncFunction("verifyPin") { (pin: String) -> Bool in
      guard let stored = self.readKeychain() else { return false }
      let parts = stored.split(separator: ":")
      guard parts.count == 3,
            let rounds = UInt32(parts[0]),
            let salt = Data(hexString: String(parts[1])),
            let expected = Data(hexString: String(parts[2])) else {
        return false
      }
      let actual = try self.pbkdf2(password: pin, salt: salt, rounds: rounds)
      return self.constantTimeEquals(actual, expected)
    }

    AsyncFunction("hasPin") { () -> Bool in
      return self.readKeychain() != nil
    }

    AsyncFunction("clearPin") { () -> Bool in
      return self.deleteKeychain()
    }

    AsyncFunction("authenticateBiometric") { (reason: String, promise: Promise) in
      let context = LAContext()
      var error: NSError?
      guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
        promise.resolve([
          "success": false,
          "error": error?.localizedDescription ?? "Biometrics unavailable"
        ])
        return
      }
      context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { ok, evalErr in
        promise.resolve([
          "success": ok,
          "error": evalErr?.localizedDescription ?? ""
        ])
      }
    }

    Function("setPrivacyShieldEnabled") { (enabled: Bool) in
      UserDefaults.standard.set(enabled, forKey: "lovein.local.privacyShieldEnabled")
    }
  }

  private func showPrivacyBlur() {
    guard UserDefaults.standard.bool(forKey: "lovein.local.privacyShieldEnabled") else { return }
    guard privacyOverlay == nil else { return }
    let window = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    guard let win = window else { return }
    let blur = UIBlurEffect(style: .systemUltraThinMaterialDark)
    let view = UIVisualEffectView(effect: blur)
    view.frame = win.bounds
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    win.addSubview(view)
    privacyOverlay = view
  }

  private func hidePrivacyBlur() {
    privacyOverlay?.removeFromSuperview()
    privacyOverlay = nil
  }

  private func pbkdf2(password: String, salt: Data, rounds: UInt32) throws -> Data {
    let passwordData = Data(password.utf8)
    var derived = [UInt8](repeating: 0, count: keyLength)
    let status = derived.withUnsafeMutableBytes { derivedBuf in
      salt.withUnsafeBytes { saltBuf in
        passwordData.withUnsafeBytes { passBuf in
          CCKeyDerivationPBKDF(
            CCPBKDFAlgorithm(kCCPBKDF2),
            passBuf.bindMemory(to: Int8.self).baseAddress,
            passwordData.count,
            saltBuf.bindMemory(to: UInt8.self).baseAddress,
            salt.count,
            CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
            rounds,
            derivedBuf.bindMemory(to: UInt8.self).baseAddress,
            keyLength
          )
        }
      }
    }
    guard status == kCCSuccess else {
      throw NSError(domain: "E_APPLOCK_PBKDF2", code: Int(status), userInfo: [
        NSLocalizedDescriptionKey: "PBKDF2 derivation failed"
      ])
    }
    return Data(derived)
  }

  private func constantTimeEquals(_ a: Data, _ b: Data) -> Bool {
    guard a.count == b.count else { return false }
    var diff: UInt8 = 0
    for i in 0..<a.count {
      diff |= a[i] ^ b[i]
    }
    return diff == 0
  }

  private func saveKeychain(value: String) -> Bool {
    _ = deleteKeychain()
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecValueData as String: Data(value.utf8),
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    ]
    return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
  }

  private func readKeychain() -> String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    guard status == errSecSuccess, let data = item as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  private func deleteKeychain() -> Bool {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account
    ]
    let status = SecItemDelete(query as CFDictionary)
    return status == errSecSuccess || status == errSecItemNotFound
  }
}

private extension Data {
  var hexString: String {
    map { String(format: "%02x", $0) }.joined()
  }

  init?(hexString: String) {
    let len = hexString.count
    guard len % 2 == 0 else { return nil }
    var data = Data(capacity: len / 2)
    var idx = hexString.startIndex
    while idx < hexString.endIndex {
      let next = hexString.index(idx, offsetBy: 2)
      guard let byte = UInt8(hexString[idx..<next], radix: 16) else { return nil }
      data.append(byte)
      idx = next
    }
    self = data
  }
}
