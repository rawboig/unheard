Pod::Spec.new do |s|
  s.name           = 'UnheardNowPlaying'
  s.version        = '1.0.0'
  s.summary        = 'UNHEARD native Now Playing integration'
  s.description    = 'Adds a synchronized Like command to iOS Now Playing controls.'
  s.author         = 'UNHEARD'
  s.homepage       = 'https://github.com/rawboig/unheard'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => 'https://github.com/rawboig/unheard.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MediaPlayer'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
