import 'package:timezone/data/latest_10y.dart' as zones;
import 'package:timezone/timezone.dart';

final _syria = () {
  zones.initializeTimeZones();
  return getLocation('Asia/Damascus');
}();

/// The hour in Syria, whatever the phone is set to (ADR-0005 point 6). Digits are 123 (Q-15).
String syrianTime(DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(there.hour)}:${two(there.minute)}';
}
