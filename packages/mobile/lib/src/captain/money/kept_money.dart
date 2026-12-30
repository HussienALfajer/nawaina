import 'package:nawaina_api_client/nawaina_api_client.dart' show Balance, CaptainMoney, Earnings, Shops;

import '../../personal_shelf.dart';

/// What the phone still knows of the money without internet: the balance with its last lines, and where to pay.
class KeptMoney {
  KeptMoney(this._shelf);

  final PersonalShelf _shelf;
  static const name = 'nawaina-money';

  /// Null as long as the server has said nothing of money.
  CaptainMoney? money;

  /// When the server said it last, by its own clock.
  DateTime? at;

  /// The newest lines of the account.
  Balance? statement;
  Shops? shops;

  /// Of the present day, week and month, by the name of the period.
  final earnings = <String, Earnings>{};

  /// The question that the captain wants to answer later.
  String? aside;

  /// The hand-over whose end was read.
  String? closed;

  void read(dynamic json) {
    final all = json as Map<String, dynamic>;
    T? part<T>(String name, T Function(Map<String, dynamic>) of) =>
        all[name] == null ? null : of(all[name] as Map<String, dynamic>);
    money = part('money', CaptainMoney.fromJson);
    statement = part('statement', Balance.fromJson);
    shops = part('shops', Shops.fromJson);
    earnings
      ..clear()
      ..addAll({
        for (final MapEntry(:key, :value) in (all['earnings'] as Map<String, dynamic>? ?? const {}).entries)
          key: Earnings.fromJson(value as Map<String, dynamic>),
      });
    at = all['at'] == null ? null : DateTime.parse(all['at'] as String);
    aside = all['aside'] as String?;
    closed = all['closed'] as String?;
  }

  Future<void> keep() => _shelf.write(name, {
    'money': money?.toJson(),
    'statement': statement?.toJson(),
    'shops': shops?.toJson(),
    'earnings': {for (final MapEntry(:key, :value) in earnings.entries) key: value.toJson()},
    'at': at?.toUtc().toIso8601String(),
    'aside': aside,
    'closed': closed,
  });
}
