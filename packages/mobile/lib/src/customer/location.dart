import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'map_scene.dart';

/// Where the phone is, or why nobody may know.
sealed class Whereabouts {
  const Whereabouts();
}

class Here extends Whereabouts {
  const Here(this.spot, {this.accuracy = 0});
  final Spot spot;

  /// The phone is somewhere within this many metres.
  final double accuracy;

  /// A captain would find somebody there. Further off, the customer shows on the map where they are.
  bool get isExact => accuracy <= 100;
}

/// The person did not allow it.
class LocationRefused extends Whereabouts {
  const LocationRefused();
}

/// It is switched off, or the phone finds nothing.
class LocationOff extends Whereabouts {
  const LocationOff();
}

/// Asks the phone itself, without a service of Google (ADR-0004). The other side is in the customer app.
abstract final class PhoneLocation {
  static const _channel = MethodChannel('nawaina/location');

  /// Asks for the permission when it was never asked for.
  static Future<Whereabouts> find() async {
    try {
      final answer = await _channel.invokeMapMethod<String, Object?>('find');
      return switch (answer) {
        {'state': 'on', 'longitude': final double longitude, 'latitude': final double latitude} => Here((
          longitude: longitude,
          latitude: latitude,
        ), accuracy: (answer['accuracy'] as num?)?.toDouble() ?? 0),
        {'state': 'refused'} => const LocationRefused(),
        _ => const LocationOff(),
      };
    } on Object catch (error) {
      debugPrint('The phone does not say where it is: ${error.runtimeType}');
      return const LocationOff();
    }
  }

  /// Says from now on where the phone is, also behind another app. The words stand on the phone meanwhile. Called
  /// before the other app opens, because from behind it nobody may begin (Android).
  static Future<void> follow(
    String title,
    String text, {
    required void Function(Spot spot, double accuracy, Duration age) onFound,
  }) {
    _channel.setMethodCallHandler((call) async {
      if (call.method != 'position') return;
      final found = call.arguments as Map<Object?, Object?>;
      onFound(
        (
          longitude: (found['longitude']! as num).toDouble(),
          latitude: (found['latitude']! as num).toDouble(),
        ),
        (found['accuracy']! as num).toDouble(),
        Duration(milliseconds: (found['age'] as num?)?.toInt() ?? 0),
      );
    });
    return _do('follow', {'title': title, 'text': text});
  }

  static Future<void> unfollow() {
    _channel.setMethodCallHandler(null);
    return _do('unfollow');
  }

  static Future<void> _do(String method, [Object? what]) async {
    try {
      await _channel.invokeMethod<Object?>(method, what);
    } on Object catch (error) {
      debugPrint('The phone did not do «$method»: ${error.runtimeType}');
    }
  }

  /// The page of the phone where it can be switched on or allowed.
  static Future<void> openSettings() async {
    try {
      await _channel.invokeMethod<Object?>('openSettings');
    } on Object catch (error) {
      debugPrint('The settings could not be opened: ${error.runtimeType}');
    }
  }
}
