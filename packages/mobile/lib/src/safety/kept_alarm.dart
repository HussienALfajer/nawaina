import '../personal_shelf.dart';

/// The alarm of this phone, as it lies on it: whoever closes the app or loses the network has pressed all the same.
class KeptAlarm {
  KeptAlarm(this._shelf);
  final PersonalShelf _shelf;

  static const name = 'nawaina-alarm';

  /// A press that nobody has answered yet: its key, and what is sent with it.
  Map<String, dynamic>? press;

  /// The ride of the press with its car, as the phone knew them then. Null outside a ride.
  Map<String, dynamic>? ride;

  /// The key of «all is well», as long as nobody has answered it.
  String? fineKey;

  /// As the server said it last.
  Map<String, dynamic>? alarm;

  void read(dynamic json) {
    press = (json as Map)['press'] as Map<String, dynamic>?;
    ride = json['ride'] as Map<String, dynamic>?;
    fineKey = json['fineKey'] as String?;
    alarm = json['alarm'] as Map<String, dynamic>?;
  }

  Future<void> keep() => _shelf.write(
    name,
    press == null && alarm == null
        ? null
        : {'press': press, 'ride': ride, 'fineKey': fineKey, 'alarm': alarm},
  );
}
