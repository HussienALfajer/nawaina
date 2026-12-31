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

/// Hands a message to the list of people and apps of the phone itself. The person chooses who gets it.
Future<bool> shareText(String text) async {
  try {
    await _phone.invokeMethod<Object?>('share', text);
    return true;
  } on Object catch (error) {
    debugPrint('Nothing could be shared: ${error.runtimeType}');
    return false;
  }
}

/// What the phone calls itself for our app alone. The server keeps only a mark of it that nobody can read, to see when
/// one phone holds many accounts (S-027). Null where the phone does not say it.
Future<String?> phoneId() async {
  try {
    return await _phone.invokeMethod<String>('id');
  } on Object catch (error) {
    debugPrint('The phone has no name: ${error.runtimeType}');
    return null;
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
