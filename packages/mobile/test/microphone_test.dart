import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/calls/microphone.dart';

void main() {
  tearDown(() => debugDefaultTargetPlatformOverride = null);

  Map<Object?, Object?> on(TargetPlatform platform) {
    debugDefaultTargetPlatformOverride = platform;
    final settings = microphoneSettings();
    // The library looks for these two and reads nothing beside them.
    expect(settings.keys, unorderedEquals(['mandatory', 'optional']));
    return settings['mandatory']! as Map<Object?, Object?>;
  }

  test('on Android the library filters the noise itself, and lifts no breath', () {
    expect(on(TargetPlatform.android), {
      'googEchoCancellation': 'true',
      'googNoiseSuppression': 'true',
      'noiseSuppressionMode': 'software',
      'googAutoGainControl': 'false',
      'googHighpassFilter': 'true',
    });
  });

  test('on an iPhone the system keeps echo and noise together', () {
    expect(on(TargetPlatform.iOS), {
      'googEchoCancellation': 'true',
      'googNoiseSuppression': 'true',
      'googAutoGainControl': 'true',
      'googHighpassFilter': 'true',
    });
  });
}
