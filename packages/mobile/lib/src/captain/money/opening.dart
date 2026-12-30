import 'package:nawaina_api_client/nawaina_api_client.dart' show Shop;

import '../../l10n/texts.dart';
import '../../syrian_time.dart';

/// Whether a shop is open in Syria now, and until when or when it opens again.
({bool isOpen, String words}) openingOf(Texts texts, Shop shop, DateTime now) {
  final (:weekday, :hour) = syrianHour(now);
  // The server counts from Sunday as 0.
  bool isClosedOn(int day) => shop.closedDay == day % 7;
  final opens = '${shop.opensAt}:00';
  if (!isClosedOn(weekday) && hour >= shop.opensAt && hour < shop.closesAt) {
    return (
      isOpen: true,
      words: shop.closesAt < 24
          ? texts.openUntil('${shop.closesAt}:00')
          : shop.opensAt == 0
          ? texts.openAllDay
          : texts.openUntilMidnight,
    );
  }
  if (!isClosedOn(weekday) && hour < shop.opensAt) {
    return (isOpen: false, words: texts.closedOpensAt(opens));
  }
  final isTomorrow = !isClosedOn(weekday + 1);
  final after = isTomorrow
      ? texts.opensTomorrow(opens)
      : texts.opensOn(texts.weekday('d${(weekday + 1) % 7 + 1}'), opens);
  return (
    isOpen: false,
    words: isClosedOn(weekday) ? texts.closedTodayAnd(after) : texts.closedNowAnd(after),
  );
}
