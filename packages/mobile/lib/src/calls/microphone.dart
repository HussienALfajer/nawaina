import 'package:flutter/foundation.dart';

/// How the microphone listens. The library reads these names only, and only inside `mandatory` and `optional`: the
/// names of a browser (`noiseSuppression`) are dropped without a word, and then it goes its own way.
///
/// Its own way on Android is the noise filter of the phone, where there is one, and a fixed gain on top. That gain
/// lifts a breath and every small movement as much as the words. So the filter of the library is taken there, on every
/// phone the same one, and no gain. On an iPhone echo and noise are one part of the system, which a filter of
/// the library would switch off, so it stays as it is.
Map<String, Object> microphoneSettings() {
  final isAndroid = defaultTargetPlatform == TargetPlatform.android;
  return {
    'mandatory': {
      'googEchoCancellation': 'true',
      'googNoiseSuppression': 'true',
      if (isAndroid) 'noiseSuppressionMode': 'software',
      'googAutoGainControl': isAndroid ? 'false' : 'true',
      // What lies below a voice: a breath on the microphone, the car.
      'googHighpassFilter': 'true',
    },
    'optional': const <Object>[],
  };
}
