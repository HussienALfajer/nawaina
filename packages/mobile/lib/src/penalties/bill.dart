import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show RideCash, RideDiscount, RideEnding, RideTerms, RideWaiting;

import '../amount.dart';
import '../cases/pieces.dart' show minus, plus;
import '../customer/pieces.dart' show NameAndValue;
import '../l10n/texts.dart';

/// What is paid in cash, in its parts (MON-21). Every amount is the server's; only while a captain waits the phone
/// counts on between two of its answers (RIDE-22).
class Bill {
  const Bill({
    required this.price,
    required this.due,
    this.waiting = 0,
    this.discount = 0,
    this.penalties = 0,
    this.own = 0,
    this.count = 0,
  });

  /// From a price, an offer or a ride. Older servers know a price and a discount.
  factory Bill.of(Map<String, dynamic> json) {
    final price = json['price'] as int;
    final own = json['ownPenalties'] as int? ?? 0;
    if (json['cash'] case final Map<String, dynamic> parts?) {
      final cash = RideCash.fromJson(parts);
      return Bill(
        price: cash.price,
        waiting: cash.waiting,
        discount: cash.discount,
        penalties: cash.penalties,
        own: own,
        count: json['penaltyCount'] as int? ?? 0,
        due: cash.due,
      );
    }
    final discount = json['discount'] == null
        ? null
        : RideDiscount.fromJson(json['discount'] as Map<String, dynamic>);
    return Bill(price: price, discount: discount?.used ?? 0, due: discount?.cash ?? price);
  }

  /// In minor units, without the waiting.
  final int price;
  final int waiting;

  /// What comes off the price, and never off the rest.
  final int discount;

  /// For captains who were let down before, and how many of them there are.
  final int penalties;
  final int count;

  /// What of them belongs to the captain who takes this cash.
  final int own;

  /// All of it together.
  final int due;

  /// What is paid for this ride alone.
  int get forRide => due - penalties;

  /// What goes from the balance of this captain to others.
  int get moved => penalties - own;
  bool get isPriceAlone => waiting == 0 && discount == 0 && penalties == 0;

  Bill withWaiting(int now) => Bill(
    price: price,
    waiting: now,
    discount: discount,
    penalties: penalties,
    own: own,
    count: count,
    due: due - waiting + now,
  );

  /// So much was received. The ride comes first, and a penalty that is not paid whole waits for another ride. Of
  /// several only the server knows which one was paid.
  Bill paidWith(int received) =>
      received >= due ? this : Bill(price: price, waiting: waiting, discount: discount, due: forRide);

  /// The same ride for another price, worked out here while there is no internet.
  Bill at(int fare, {int? fixed}) {
    final used = min(fixed ?? discount, fare);
    return Bill(
      price: fare,
      waiting: waiting,
      discount: used,
      penalties: penalties,
      own: own,
      count: count,
      due: fare - used + waiting + penalties,
    );
  }

  /// As it stands in what the server says of a ride.
  Map<String, dynamic> toJson() => {
    'cash': {'price': price, 'waiting': waiting, 'discount': discount, 'penalties': penalties, 'due': due},
    ...{'penaltyCount': count, 'ownPenalties': own},
  };
}

/// What a wait costs: full minutes after the free ones, never more than the most of them, in whole tens (RIDE-22).
int costOfWaiting(RideTerms terms, Duration waited) {
  final minutes = (waited.inMinutes - terms.freeMinutes).clamp(0, terms.mostMinutes);
  return minutes * terms.minutePrice ~/ 1000 * 1000;
}

/// The rules of an order, its waiting and how it ended, which both sides read in the same way.
mixin WithBill {
  Map<String, dynamic> get json;

  Bill get bill => Bill.of(json);

  /// Fixed with the price of the order. Null for one from before there were any.
  RideTerms? get terms => switch (json['terms']) {
    final Map<String, dynamic> its => RideTerms.fromJson(its),
    _ => null,
  };
  RideWaiting? get waiting => switch (json['waiting']) {
    final Map<String, dynamic> its => RideWaiting.fromJson(its),
    _ => null,
  };
  RideEnding? get ending => switch (json['ending']) {
    final Map<String, dynamic> its => RideEnding.fromJson(its),
    _ => null,
  };

  /// When the captain said that the car would come.
  DateTime? get promisedAt => switch (json['promisedAt']) {
    final String moment => DateTime.parse(moment),
    _ => null,
  };

  /// What the wait costs at this moment, while the captain stands there.
  int waitingAt(DateTime now) => switch ((waiting?.since, terms)) {
    (final since?, final terms?) => costOfWaiting(terms, now.difference(since)),
    _ => 0,
  };
}

/// What is paid, line by line. A part that is nothing is not there.
List<Widget> billOf(Texts texts, Bill bill, {String? sum, bool hasSum = true}) => bill.isPriceAlone
    ? [NameAndValue(texts.lockedPrice, texts.inCash(amount(bill.due)))]
    : [
        NameAndValue(texts.lockedPrice, amount(bill.price)),
        if (bill.waiting > 0) NameAndValue(texts.waitingWord, plus(bill.waiting)),
        if (bill.discount > 0) NameAndValue(texts.discountFromTeam, minus(bill.discount)),
        if (bill.penalties > 0)
          NameAndValue(texts.penaltyForCaptains(max(1, bill.count)), plus(bill.penalties)),
        if (hasSum) NameAndValue(sum ?? texts.youPayCash, amount(bill.due), isLarge: true),
      ];
