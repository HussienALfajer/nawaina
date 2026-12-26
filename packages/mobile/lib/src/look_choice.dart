import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;
import 'package:shared_preferences/shared_preferences.dart';

/// Light, dark, or as the phone is set. Kept on this phone, so it works without internet.
class LookChoice extends ValueNotifier<ThemeMode> {
  LookChoice._(super.look, this._kept);

  static const _key = 'nawaina-look';
  final SharedPreferences? _kept;

  static Future<LookChoice> load() async {
    try {
      final kept = await SharedPreferences.getInstance();
      return LookChoice._(switch (kept.getString(_key)) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        _ => ThemeMode.system,
      }, kept);
    } on Object catch (error) {
      // The app opens all the same. Then the phone decides, and a choice holds until it is closed.
      debugPrint('The choice of the look could not be read: $error');
      return LookChoice._(ThemeMode.system, null);
    }
  }

  Future<void> choose(ThemeMode look) async {
    value = look;
    await (look == ThemeMode.system ? _kept?.remove(_key) : _kept?.setString(_key, look.name));
  }
}
