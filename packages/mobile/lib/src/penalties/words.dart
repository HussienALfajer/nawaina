import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../api.dart';
import '../l10n/texts.dart';
import '../syrian_time.dart';

bool isNoShow(RidePenalty one) => one.why.toJson() == 'no_show';

/// Why the customer owes it, as they read it.
String whyOwed(Texts texts, RidePenalty one) => isNoShow(one) ? texts.captainDidNotFind : texts.lateCancel;

/// When it was, and on which ride.
String whenOwed(Texts texts, RidePenalty one, DateTime now) => texts.dayAndRide(
  texts.dayAndTime(syrianDay(texts, one.madeAt, now), syrianTime(one.madeAt)),
  ltr(one.ride.number),
);

/// What a customer may mean, without writing it.
List<String> whysOf(Texts texts, RidePenalty one) => isNoShow(one)
    ? [texts.whyThereNotFound, texts.whyElsewhere, texts.whyNoCall]
    : [texts.whyAskedToCancel, texts.whyNotMoving, texts.whyWasLate];

/// Why the server took no objection.
String penaltyClosed(Texts texts, String? reason) => switch (reason) {
  'collecting' => texts.penaltyIsCollected,
  'paid' => texts.penaltyWasPaid,
  'late' => texts.answerTooLate,
  _ => texts.penaltyIsOver,
};

/// The hour on the day itself, and the day when it was another one.
String momentOf(Texts texts, DateTime moment, DateTime now) {
  final day = syrianDay(texts, moment, now);
  return day == texts.today ? syrianTime(moment) : texts.dayAndTime(day, syrianTime(moment));
}

/// The same for one that is still to come.
String momentToCome(Texts texts, DateTime moment, DateTime now) =>
    syrianDay(texts, moment, now) == texts.today ? syrianTime(moment) : syrianDeadline(texts, moment, now);
