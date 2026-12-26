import 'l10n/texts_ar.dart';

/// An amount of minor units as digits: `44.50`, `1,850` (MON-6). The separators are proposed, not
/// decided. The web writes the same (packages/web/src/amount.ts).
String digits(int minor) {
  final whole = '${minor.abs() ~/ 100}'.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');
  final rest = minor.abs() % 100;
  final fraction = rest == 0 ? '' : '.${'$rest'.padLeft(2, '0')}';
  return '${minor < 0 ? '-' : ''}$whole$fraction';
}

final currency = TextsAr().currency;

/// With its currency, which stays on the same line.
String amount(int minor) => '${digits(minor)}\u00a0$currency';
