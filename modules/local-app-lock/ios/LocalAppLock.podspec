Pod::Spec.new do |s|
  s.name           = 'LocalAppLock'
  s.version        = '1.0.0'
  s.summary        = 'Native iOS PBKDF2 PIN hashing, Keychain storage, and Face ID app lock'
  s.homepage       = 'https://github.com/local/lovein-local'
  s.license        = 'MIT'
  s.author         = 'LoveIn Local'
  s.source         = { :path => '.' }
  s.platform       = :ios, '16.4'
  s.swift_version  = '5.9'
  s.source_files   = '**/*.swift'
  s.dependency     'ExpoModulesCore'
  s.frameworks     = 'LocalAuthentication', 'Security', 'UIKit'
end
