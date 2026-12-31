import 'package:clock/clock.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:nawaina_mobile/src/calls/line_health.dart';

/// Lets seconds pass, each with so many packets and such a share of the sound filled in.
class _Line {
  final health = LineHealth();
  var _now = DateTime(2026, 12, 31, 12);
  num _received = 0;
  num _samples = 0;
  num _filled = 0;

  _Line() {
    withClock(Clock(() => _now), health.begin);
  }

  /// The line is made anew: it says nothing, and then counts from the beginning.
  CallSound isMadeAnew(int seconds) {
    _received = _samples = _filled = 0;
    return passes(seconds, packets: 0, samples: 0);
  }

  CallSound passes(int seconds, {int packets = 25, int samples = 48000, double filled = 0}) {
    late CallSound sound;
    for (var second = 0; second < seconds; second += 1) {
      _now = _now.add(const Duration(seconds: 1));
      _received += packets;
      _samples += samples;
      _filled += samples * filled;
      sound = withClock(
        Clock(() => _now),
        () => health.after(received: _received, samples: _samples, filled: _filled),
      );
    }
    return sound;
  }
}

void main() {
  test('it connects until the first packet, and somebody who never comes is away', () {
    final line = _Line();
    expect(line.passes(5, packets: 0), CallSound.connecting);
    expect(line.passes(1, packets: 0), CallSound.gone);
    expect(line.passes(1), CallSound.clear);
  });

  test('without a packet for three seconds the other one is away, and comes back with the first', () {
    final line = _Line()..passes(5);
    expect(line.passes(2, packets: 0), CallSound.clear);
    expect(line.passes(1, packets: 0), CallSound.gone);
    expect(line.passes(1), CallSound.clear);
  });

  test('a line that is made anew is no voice, however long that takes', () {
    final line = _Line()..passes(5);
    expect(line.passes(3, packets: 0), CallSound.gone);
    expect(line.isMadeAnew(8), CallSound.gone);
    expect(line.passes(1), CallSound.clear);
  });

  test('words that are missing are said, and the message does not blink', () {
    final line = _Line()..passes(5);
    expect(line.passes(6, filled: .3), CallSound.weak);
    expect(line.passes(6, filled: .1), CallSound.weak);
    expect(line.passes(6, filled: .02), CallSound.clear);
  });

  test('a network that loses 8% and is understood is not called weak', () {
    expect((_Line()..passes(5)).passes(20, filled: .1), CallSound.clear);
  });
}
