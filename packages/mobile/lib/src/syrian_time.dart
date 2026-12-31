import 'package:timezone/data/latest_10y.dart' as zones;
import 'package:timezone/timezone.dart';

import 'l10n/texts.dart';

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

/// Today, yesterday, the day of this week, or the date, as it is in Syria.
String syrianDay(Texts texts, DateTime moment, DateTime now) {
  final there = TZDateTime.from(moment, _syria);
  final today = TZDateTime.from(now, _syria);
  final days = DateTime.utc(
    today.year,
    today.month,
    today.day,
  ).difference(DateTime.utc(there.year, there.month, there.day)).inDays;
  return switch (days) {
    0 => texts.today,
    1 => texts.yesterday,
    > 1 && < 7 => texts.weekday('d${there.weekday}'),
    _ => '${there.day}/${there.month}',
  };
}

/// A moment after «before» or «until»: its hour today, tomorrow, the day of this week, or the date.
String syrianDeadline(Texts texts, DateTime moment, DateTime now) {
  final there = TZDateTime.from(moment, _syria);
  final today = TZDateTime.from(now, _syria);
  final days = DateTime.utc(
    there.year,
    there.month,
    there.day,
  ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
  final time = syrianTime(moment);
  return switch (days) {
    0 => texts.atHour(time),
    1 => texts.dayAndTime(texts.tomorrow, time),
    // «Before yesterday» would mean another day.
    > -7 && < 7 => texts.dayAndTime(texts.weekday('d${there.weekday}'), time),
    _ => texts.dayAndTime('${there.day}/${there.month}', time),
  };
}

/// The weekday, the day and its month: a day that somebody has to keep in mind.
String syrianDate(Texts texts, DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  return '${texts.weekday('d${there.weekday}')} ${there.day} ${texts.month('m${there.month}')}';
}

/// The day and its month, without the weekday.
String syrianDayAndMonth(Texts texts, DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  return texts.dayAndMonth('${there.day}', texts.month('m${there.month}'));
}

/// The Syrian day of a moment, as the server names it.
String nameOfSyrianDay(DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  String two(int value) => value.toString().padLeft(2, '0');
  return '${there.year}-${two(there.month)}-${two(there.day)}';
}

/// A moment in the middle of a day that the server names as `2026-12-29`.
DateTime noonOf(String day) {
  final date = DateTime.parse(day);
  return TZDateTime(_syria, date.year, date.month, date.day, 12);
}

/// The month and its year, for the titles of a long list.
({int month, int year}) syrianMonth(DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  return (month: there.month, year: there.year);
}

/// A date without an hour, as it is printed on a paper.
String printedDate(Texts texts, DateTime date) => '${date.day} ${texts.month('m${date.month}')} ${date.year}';

/// The day of the week, from Monday as 1, and the hour as they are in Syria.
({int weekday, int hour}) syrianHour(DateTime moment) {
  final there = TZDateTime.from(moment, _syria);
  return (weekday: there.weekday, hour: there.hour);
}
