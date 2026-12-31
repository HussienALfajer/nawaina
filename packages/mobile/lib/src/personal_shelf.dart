import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'signed_in.dart';

/// Everything that the phone knows of the person in this app.
abstract interface class Kept {
  /// For the next person on this phone: nothing of the one before.
  Kept fresh();

  /// The team has stopped this account. Read before the phone forgets it.
  bool get isSuspended;

  /// The person left. What is still on its way to the storage must not arrive after it was emptied.
  Future<void> end();
}

/// Where an app keeps what belongs to a person: encrypted, and gone when they sign out.
class PersonalShelf {
  static Future<Map<String, String>> readAll() async {
    try {
      return await personalStorage.readAll();
    } on Object catch (error) {
      debugPrint('What is personal could not be read: ${error.runtimeType}');
      return const {};
    }
  }

  /// Each for itself: what an older version wrote in another form must not take the rest with it.
  static void read(String name, String? text, void Function(dynamic json) take) {
    if (text == null) return;
    try {
      take(jsonDecode(text));
    } on Object catch (error) {
      debugPrint('$name could not be read: ${error.runtimeType}');
    }
  }

  /// One after the other, so that an older state never overwrites a newer one.
  Future<void> _last = Future.value();
  bool _isOver = false;

  Future<void> write(String name, Object? json) {
    // As it is now, not as it is when its turn comes.
    final text = json == null ? null : jsonEncode(json);
    return _last = _last.then((_) async {
      if (_isOver) return;
      try {
        await (text == null
            ? personalStorage.delete(key: name)
            : personalStorage.write(key: name, value: text));
      } on Object catch (error) {
        // The app goes on. After a restart it asks the server.
        debugPrint('$name could not be kept: ${error.runtimeType}');
      }
    });
  }

  Future<void> end() {
    _isOver = true;
    return _last;
  }
}
