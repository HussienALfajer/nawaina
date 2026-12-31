import 'package:flutter/widgets.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideDiscount, RideSummary;

import '../amount.dart';
import '../customer/pieces.dart' show NameAndValue;
import '../l10n/texts.dart';
import 'pieces.dart';

/// What had to change hands: the price less the discount, and nothing for a ride that did not end as it should.
int cashDueOf(RideSummary ride) => ride.state.toJson() == 'completed' ? ride.discount?.cash ?? ride.price : 0;

/// What a customer pays: the price, what comes off it, and what is left for the captain. Without a discount one line.
List<Widget> billOf(Texts texts, int price, RideDiscount? discount) => discount == null || discount.used == 0
    ? [NameAndValue(texts.lockedPrice, texts.inCash(amount(price)))]
    : [
        NameAndValue(texts.lockedPrice, amount(price)),
        NameAndValue(texts.discountFromTeam, minus(discount.used)),
        NameAndValue(texts.youPayCash, amount(discount.cash), isLarge: true),
      ];

/// What stays for the ride after it, as the customer reads it when this one is over.
String leftWords(Texts texts, RideDiscount discount) => switch (discount.left ?? 0) {
  0 => texts.discountAllUsed,
  final left => texts.discountStillLeft(amount(left)),
};
