import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Small things that only the phone itself can do. The other side is in the customer app.
const _phone = MethodChannel('nawaina/phone');

/// Opens the phone with the number written in it. The person starts the call themselves.
Future<void> dial(String number) async {
  try {
    await _phone.invokeMethod<Object?>('dial', number);
  } on Object catch (error) {
    // A tablet has no phone.
    debugPrint('No call could be opened: ${error.runtimeType}');
  }
}

/// Which version of the app this is. Null where nobody can say it.
Future<String?> appVersion() async {
  try {
    return await _phone.invokeMethod<String>('version');
  } on Object catch (error) {
    debugPrint('The version is not known: ${error.runtimeType}');
    return null;
  }
}
