import 'package:nawaina_api_client/nawaina_api_client.dart' show RideDiscount, RideSummary;

import '../amount.dart';
import '../l10n/texts.dart';
import '../penalties/bill.dart';

Bill billOfSummary(RideSummary ride) => Bill.of(ride.toJson());

/// What had to change hands, with everything, and nothing for a ride that did not end as it should.
int cashDueOf(RideSummary ride) => ride.state.toJson() == 'completed' ? billOfSummary(ride).due : 0;

/// What stays for the ride after it, as the customer reads it when this one is over.
String leftWords(Texts texts, RideDiscount discount) => switch (discount.left ?? 0) {
  0 => texts.discountAllUsed,
  final left => texts.discountStillLeft(amount(left)),
};
