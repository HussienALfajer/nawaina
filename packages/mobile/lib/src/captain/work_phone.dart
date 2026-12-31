import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../customer/map_scene.dart';

/// What the person allowed and what is switched on: without it no order rings.
typedef Allowed = ({String location, bool notifications, bool battery});

/// Where the phone found itself, within [accuracy] metres.
typedef Found = ({Spot spot, double accuracy, DateTime at, bool isFaked});

/// What only the phone itself can do for a captain at work: stay awake, say where it is, and ring on a locked
/// screen. The other side is in the captain app, for Android and for the iPhone.
class WorkPhone {
  WorkPhone({required this.onFound, required this.onChanged});

  static const _channel = MethodChannel('nawaina/work');

  /// `isFaked`: the system of the phone says that another program made this place up.
  final void Function(Spot spot, double accuracy, Duration age, {bool isFaked}) onFound;

  /// Something was switched on or off outside the app.
  final VoidCallback onChanged;

  void listen() => _channel.setMethodCallHandler((call) async {
    switch (call.method) {
      case 'position':
        final found = call.arguments as Map<Object?, Object?>;
        onFound(
          (
            longitude: (found['longitude']! as num).toDouble(),
            latitude: (found['latitude']! as num).toDouble(),
          ),
          (found['accuracy']! as num).toDouble(),
          Duration(milliseconds: (found['age'] as num?)?.toInt() ?? 0),
          isFaked: found['isFaked'] as bool? ?? false,
        );
      case 'changed':
        onChanged();
    }
    return null;
  });

  void hangUp() => _channel.setMethodCallHandler(null);

  /// Where no other side answers, as in a test of the sign-in, nothing stands in the way.
  static const _everything = (location: 'always', notifications: true, battery: true);

  Future<Allowed> check() => _allowed('check');

  /// Asks the person, or opens the page of the phone where it can be allowed. [what] is `location`,
  /// `notifications` or `battery`.
  Future<Allowed> ask(String what) => _allowed('ask', what);

  Future<Allowed> _allowed(String method, [String? what]) async {
    final answer = await _call<Map<Object?, Object?>>(method, what);
    return answer == null
        ? _everything
        : (
            location: answer['location']! as String,
            notifications: answer['notifications']! as bool,
            battery: answer['battery']! as bool,
          );
  }

  /// From now on the phone keeps the app alive and says where it is. The words stand on its locked screen.
  /// Without [follows] it only stays awake, and nobody asks where it is.
  Future<void> start(String title, String text, {required bool follows}) =>
      _call('start', {'title': title, 'text': text, 'follows': follows});
  Future<void> tell(String title, String text) => _call('tell', {'title': title, 'text': text});
  Future<void> stop() => _call('stop');

  /// On the way the screen stays lit, and the phone looks more often where it is.
  Future<void> drive({required bool isDriving}) => _call('drive', isDriving);

  /// Rings until [quiet], or until the time of the offer is over.
  Future<void> ring({
    required String id,
    required String title,
    required List<String> lines,
    required Duration left,
    required bool isLoud,
  }) => _call('ring', {
    'id': id,
    'title': title,
    'lines': lines,
    'left': left.inMilliseconds,
    'isLoud': isLoud,
  });
  Future<void> quiet() => _call('quiet');

  /// Speaks these files one after the other. Other sound gets lower for it, and during a call the phone says nothing.
  Future<void> say(List<String> files) => _call('say', {'files': files});
  Future<void> hush() => _call('hush');

  Future<T?> _call<T>(String method, [Object? what]) async {
    try {
      return await _channel.invokeMethod<T>(method, what);
    } on MissingPluginException {
      return null;
    } on Object catch (error) {
      debugPrint('The phone did not do «$method»: ${error.runtimeType}');
      return null;
    }
  }
}
