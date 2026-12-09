Pod::Spec.new do |s|
  s.name           = 'LocalTrack'
  s.version        = '1.0.0'
  s.summary        = 'Native iOS CoreLocation + CMPedometer workout tracker with local privacy trimming'
  s.homepage       = 'https://github.com/local/lovein-local'
  s.license        = 'MIT'
  s.author         = 'LoveIn Local'
  s.source         = { :path => '.' }
  s.platform       = :ios, '16.4'
  s.swift_version  = '5.9'
  s.source_files   = '**/*.swift'
  s.dependency     'ExpoModulesCore'
  s.frameworks     = 'CoreLocation', 'CoreMotion'
end
