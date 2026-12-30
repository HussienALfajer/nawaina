import 'package:nawaina_api_client/nawaina_api_client.dart' show Joining;

import '../../personal_shelf.dart';
import 'kept_pictures.dart';

/// What the phone still has of an application: how it looked last, and the pictures that wait.
class KeptJoining extends KeptPictures {
  KeptJoining(this._shelf) : super(KeptPictures.papers);

  final PersonalShelf _shelf;

  Joining? joining;

  /// The answer about the criminal record that has not arrived yet.
  ({bool isGiven, String key})? consent;

  static const name = 'nawaina-joining';

  void read(dynamic json) {
    final kept = json as Map<String, dynamic>;
    final answer = kept['consent'] as Map<String, dynamic>?;
    joining = kept['joining'] == null ? null : Joining.fromJson(kept['joining'] as Map<String, dynamic>);
    consent = answer == null ? null : (isGiven: answer['isGiven'] as bool, key: answer['key'] as String);
    waiting = [
      for (final one in kept['waiting'] as List) WaitingPicture.fromJson(one as Map<String, dynamic>),
    ];
  }

  @override
  Future<void> keep() => _shelf.write(name, {
    'joining': joining?.toJson(),
    'consent': consent == null ? null : {'isGiven': consent!.isGiven, 'key': consent!.key},
    'waiting': [for (final one in waiting) one.toJson()],
  });

  /// The application is over, or became a captain's. Nothing of it stays.
  Future<void> clear() async {
    joining = null;
    consent = null;
    waiting = const [];
    await _shelf.write(name, null);
    await wipe();
  }
}
