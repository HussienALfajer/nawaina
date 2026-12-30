import 'package:nawaina_api_client/nawaina_api_client.dart' show BalanceStanding, CommissionTerms;

import '../../amount.dart';
import '../../api.dart' show ltr;
import '../../l10n/texts.dart';
import '../../syrian_time.dart';

/// An amount that may be below zero. Its minus stays before the digits inside an Arabic sentence.
String signed(int minor) => minor < 0 ? '${ltr(digits(minor))}\u00a0$currency' : amount(minor);

/// «10%» of a rate in hundredths of a percent.
String percent(int rate) => ltr('${digits(rate).replaceFirst(RegExp(r'(?<=\.\d)0$'), '')}%');

/// What the server says that is taken from one ride: before it, after it and in the account.
class Commission {
  const Commission(this.json);
  static Commission? of(Object? json) => json == null ? null : Commission(json as Map<String, dynamic>);

  final Map<String, dynamic> json;

  int get amount => json['amount'] as int;

  /// The same while it is free: what it would have been.
  int get wouldBe => json['wouldBe'] as int;
  bool get isFree => json['isFree'] as bool;

  /// It was taken, and given back whole.
  bool get isReturned => json['isReturned'] == true;
  int get rate => json['rate'] as int;

  /// `ride`, `day` or `month`: the cap that made it less than the rate says.
  String? get limit => json['limit'] as String?;
  int? get cap => json['cap'] as int?;
  int? get left => json['left'] as int?;

  /// Nothing is taken any more until the next day or month.
  bool get isFull => !isFree && amount == 0 && (limit == 'day' || limit == 'month');
}

/// Beside our commission on a receipt.
String commissionWords(Texts texts, Commission its) => its.isFree
    ? texts.nothingBecauseFree
    : its.isFull
    ? texts.nothingBecauseFull
    : signed(-its.amount);

/// How far the balance goes (CAP-16, CAP-17).
extension StandingWords on BalanceStanding {
  String get _state => state.toJson();
  bool get isFree => _state == 'free';
  bool get isPaused => _state == 'paused';
  bool get isBelowZero => _state == 'belowZero';
  bool get isPoor => isPaused || isBelowZero || _state == 'low';

  /// Free, and until when if that is known.
  String freeWords(Texts texts) => switch (freeUntil) {
    final end? => texts.freeUntil(lastFreeDay(texts, end)),
    _ => texts.freeNow,
  };

  /// How many rides it is enough for. Empty as long as the server says nothing of it.
  String lasts(Texts texts) => switch (covers) {
    null => '',
    < 1 => texts.lastsForNone,
    final rides => texts.lastsFor(texts.afterRides(rides)),
  };

  String ordersUntil(Texts texts) => texts.ordersUntil(signed(-margin));
}

/// With the day when it is another one, because «today» on such a page means that day.
String lastArrived(Texts texts, DateTime at, DateTime now) {
  final day = syrianDay(texts, at, now);
  return texts.lastArrived(day == texts.today ? syrianTime(at) : texts.dayAndTime(day, syrianTime(at)));
}

/// The end is the first moment at which something is taken again. People read the last day before it.
String lastFreeDay(Texts texts, DateTime end) =>
    syrianDayAndMonth(texts, end.subtract(const Duration(seconds: 1)));

/// Every part that is another one, with the new and the old value.
String changesIn(Texts texts, CommissionTerms before, CommissionTerms now) => [
  for (final (name, old, next, words) in [
    (texts.termRate, before.rate, now.rate, percent),
    (texts.termCapRide, before.capRide, now.capRide, amount),
    (texts.termCapDay, before.capDay, now.capDay, amount),
    (texts.termCapMonth, before.capMonth, now.capMonth, amount),
    (texts.termMargin, before.margin, now.margin, amount),
  ])
    if (old != next) texts.announcedChange(name, words(next), words(old)),
].join(texts.comma);
