import 'package:clock/clock.dart';

import 'call_phone.dart';

/// Whether the other one is heard, from what the line counts every second.
class LineHealth {
  /// Without a packet for so long, the other one is away.
  static const _gone = Duration(milliseconds: 2500);

  /// So long the first packet may need after the answer.
  static const _first = Duration(seconds: 6);

  /// From this share on, of the last five seconds, words are missing. It has to become much better before the page
  /// says so, or the message would blink.
  static const _weak = .15;
  static const _clear = .07;
  static const _looksBack = 5;

  CallSound sound = CallSound.connecting;
  bool hasHeard = false;
  num _received = 0;
  late DateTime _last = clock.now();
  final _counted = <({num samples, num filled})>[];

  /// The two talk from now on.
  void begin() => _last = clock.now();

  CallSound after({required num received, required num samples, required num filled}) {
    final now = clock.now();
    // While the line is made anew it counts nothing for some seconds, and then it begins at zero.
    if (received > 0 && received != _received) {
      if (received < _received) _counted.clear();
      _received = received;
      _last = now;
      hasHeard = true;
    }
    if (now.difference(_last) >= (hasHeard ? _gone : _first)) {
      // What was filled in during a standstill says nothing about the time after it.
      _counted.clear();
      return sound = CallSound.gone;
    }
    if (!hasHeard) return sound;
    _counted.add((samples: samples, filled: filled));
    if (_counted.length > _looksBack + 1) _counted.removeAt(0);
    final all = samples - _counted.first.samples;
    final share = all <= 0 ? 0 : (filled - _counted.first.filled) / all;
    final isLong = _counted.length > 3;
    return sound = switch (sound) {
      CallSound.weak => share < _clear ? CallSound.clear : CallSound.weak,
      _ => isLong && share > _weak ? CallSound.weak : CallSound.clear,
    };
  }
}
