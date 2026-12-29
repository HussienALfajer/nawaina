import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Whoever is signed in on this phone, as the app may show them without internet.
class SignedIn {
  const SignedIn({
    required this.token,
    required this.firstName,
    required this.lastName,
    required this.number,
    this.isApplicant = false,
  });

  final String token;
  final String firstName;
  final String lastName;
  final String number;

  /// No captain yet: behind their sign-in is their application. The names are empty as long as it has none.
  final bool isApplicant;

  String get name => '$firstName $lastName';
}

/// What belongs to a person lies here, and nothing of it stays when they sign out.
const personalStorage = FlutterSecureStorage(
  iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
);

/// Where the phone keeps them: encrypted, never in a backup, and nowhere but on this phone (INV-12).
abstract final class KeptSignIn {
  static const _key = 'nawaina-signed-in';
  static const _installed = 'installed';

  static Future<SignedIn?> load() async {
    try {
      final kept = await SharedPreferences.getInstance();
      if (kept.getBool(_installed) != true) {
        // An iPhone keeps its keychain when an app is deleted. Whoever installs it again, perhaps on a
        // phone they bought, must not find the last person in it.
        await personalStorage.deleteAll();
        await kept.setBool(_installed, true);
        return null;
      }
      final text = await personalStorage.read(key: _key);
      if (text == null) return null;
      final person = jsonDecode(text) as Map<String, dynamic>;
      return SignedIn(
        token: person['token'] as String,
        firstName: person['firstName'] as String,
        lastName: person['lastName'] as String,
        number: person['number'] as String,
        isApplicant: person['isApplicant'] as bool? ?? false,
      );
    } on Object catch (error) {
      // The person signs in again. The kind of the error only, because its text may hold what was read.
      debugPrint('Who is signed in could not be read: ${error.runtimeType}');
      return null;
    }
  }

  static Future<void> keep(SignedIn person) => _quietly(
    'kept',
    () => personalStorage.write(
      key: _key,
      value: jsonEncode({
        'token': person.token,
        'firstName': person.firstName,
        'lastName': person.lastName,
        'number': person.number,
        if (person.isApplicant) 'isApplicant': true,
      }),
    ),
  );

  static Future<void> forget() => _quietly('deleted', personalStorage.deleteAll);

  /// The person goes on all the same. At worst they sign in again after a restart.
  static Future<void> _quietly(String what, Future<void> Function() write) async {
    try {
      await write();
    } on Object catch (error) {
      debugPrint('Who is signed in could not be $what: ${error.runtimeType}');
    }
  }
}
