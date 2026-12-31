import 'package:nawaina_api_client/nawaina_api_client.dart' show Cases;

import '../personal_shelf.dart';

/// What the phone still knows of complaints and forgotten things without internet, and the words that somebody has
/// begun and not sent: they outlive the page, and the app too.
class KeptCases {
  KeptCases(this._shelf);
  final PersonalShelf _shelf;

  static const name = 'nawaina-cases';

  Cases? now;

  /// The discount of a customer, in minor units. Null from a server that has none.
  int? discount;

  /// By the page they belong to.
  final drafts = <String, String>{};

  void take(dynamic json) {
    final its = json as Map<String, dynamic>;
    for (final MapEntry(:key, :value) in (its['drafts'] as Map<String, dynamic>).entries) {
      drafts[key] = value as String;
    }
    discount = its['discount'] as int?;
    now = its['now'] == null ? null : Cases.fromJson(its['now'] as Map<String, dynamic>);
  }

  Future<void> keep() => _shelf.write(
    name,
    now == null && discount == null && drafts.isEmpty
        ? null
        : {'now': now?.toJson(), 'discount': discount, 'drafts': drafts},
  );
}
