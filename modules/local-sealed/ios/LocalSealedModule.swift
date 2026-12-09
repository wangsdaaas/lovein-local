import ExpoModulesCore
import CryptoKit
import Security

public final class LocalSealedModule: Module {
  private let keyService = "fun.lovein.local.sealed"
  private let keyAccount = "aes256.master.v1"

  public func definition() -> ModuleDefinition {
    Name("LocalSealed")

    AsyncFunction("seal") { (plaintext: String, associatedData: String?) -> [String: String] in
      let key = try self.loadOrCreateMasterKey()
      let data = Data(plaintext.utf8)
      let aad = associatedData.map { Data($0.utf8) }
      let sealedBox: AES.GCM.SealedBox
      if let aad = aad {
        sealedBox = try AES.GCM.seal(data, using: key, authenticating: aad)
      } else {
        sealedBox = try AES.GCM.seal(data, using: key)
      }
      guard let combined = sealedBox.combined else {
        throw NSError(domain: "E_SEALED_ENCODE", code: 1, userInfo: [
          NSLocalizedDescriptionKey: "Could not serialize sealed box"
        ])
      }
      let digest = SHA256.hash(data: combined).map { String(format: "%02x", $0) }.joined()
      return [
        "cipherBase64": combined.base64EncodedString(),
        "digestHex": digest,
        "algorithm": "AES-256-GCM-CryptoKit"
      ]
    }

    AsyncFunction("unseal") { (cipherBase64: String, expectedDigestHex: String?, associatedData: String?) -> String in
      guard let combined = Data(base64Encoded: cipherBase64) else {
        throw NSError(domain: "E_SEALED_DECODE", code: 1, userInfo: [
          NSLocalizedDescriptionKey: "The bytes are not what was sealed"
        ])
      }
      if let expected = expectedDigestHex, !expected.isEmpty {
        let actual = SHA256.hash(data: combined).map { String(format: "%02x", $0) }.joined()
        guard actual == expected else {
          throw NSError(domain: "E_SEALED_TAMPER", code: 2, userInfo: [
            NSLocalizedDescriptionKey: "The bytes are not what was sealed"
          ])
        }
      }
      let key = try self.loadOrCreateMasterKey()
      let box = try AES.GCM.SealedBox(combined: combined)
      let opened: Data
      do {
        if let aad = associatedData.map({ Data($0.utf8) }) {
          opened = try AES.GCM.open(box, using: key, authenticating: aad)
        } else {
          opened = try AES.GCM.open(box, using: key)
        }
      } catch {
        throw NSError(domain: "E_SEALED_OPEN", code: 3, userInfo: [
          NSLocalizedDescriptionKey: "The bytes are not what was sealed"
        ])
      }
      guard let text = String(data: opened, encoding: .utf8) else {
        throw NSError(domain: "E_SEALED_UTF8", code: 4, userInfo: [
          NSLocalizedDescriptionKey: "Decoded bytes are not valid UTF-8"
        ])
      }
      return text
    }

    AsyncFunction("resetMasterKey") { () -> Bool in
      let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: self.keyService,
        kSecAttrAccount as String: self.keyAccount
      ]
      let status = SecItemDelete(query as CFDictionary)
      return status == errSecSuccess || status == errSecItemNotFound
    }
  }

  private func loadOrCreateMasterKey() throws -> SymmetricKey {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: keyService,
      kSecAttrAccount as String: keyAccount,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecSuccess, let data = item as? Data, data.count == 32 {
      return SymmetricKey(data: data)
    }

    var randomBytes = [UInt8](repeating: 0, count: 32)
    let rndStatus = SecRandomCopyBytes(kSecRandomDefault, randomBytes.count, &randomBytes)
    guard rndStatus == errSecSuccess else {
      throw NSError(domain: "E_SEALED_RANDOM", code: Int(rndStatus), userInfo: [
        NSLocalizedDescriptionKey: "No random bytes (\(rndStatus))"
      ])
    }
    let keyData = Data(randomBytes)
    let addQuery: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: keyService,
      kSecAttrAccount as String: keyAccount,
      kSecValueData as String: keyData,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    ]
    let addStatus = SecItemAdd(addQuery as CFDictionary, nil)
    guard addStatus == errSecSuccess else {
      throw NSError(domain: "E_SEALED_KEYCHAIN", code: Int(addStatus), userInfo: [
        NSLocalizedDescriptionKey: "Could not write master key (\(addStatus))"
      ])
    }
    return SymmetricKey(data: keyData)
  }
}
