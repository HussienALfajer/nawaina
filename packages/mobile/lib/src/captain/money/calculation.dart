import 'package:material_ui/material_ui.dart';

import '../../amount.dart';
import '../../customer/pieces.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../theme.dart';
import 'words.dart';

/// What was taken from a ride, step by step, so that it can be worked out again by hand (CAP-14, INV-4).
List<Widget> calculationOf(Texts texts, {required int price, required Commission its}) => [
  NameAndValue(texts.priceOfRide, amount(price)),
  if (its.isFree) ...[
    NameAndValue(texts.ourCommission, texts.nothingBecauseFree),
    NameAndValue(texts.wouldHaveBeen, amount(its.wouldBe)),
  ] else ...[
    NameAndValue(texts.ourCommissionOf(percent(its.rate)), amount(price * its.rate ~/ 10000)),
    if (switch (its.limit) {
          'ride' => (texts.termCapRide, its.cap),
          'day' => (texts.leftOfDay, its.left),
          'month' => (texts.leftOfMonth, its.left),
          _ => null,
        }
        case (final name, final most?)?)
      NameAndValue(name, amount(most)),
    NameAndValue(texts.takenFromBalance, signed(-its.amount)),
  ],
];

/// Below each other on the ground of a sheet, as far apart as on every other list of names and values.
class Values extends StatelessWidget {
  const Values(this.children, {super.key});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: LookSpace.tight, children: children);
}

class ThinLine extends StatelessWidget {
  const ThinLine({super.key});

  @override
  Widget build(BuildContext context) => Container(height: 1, color: coloursOf(context).line);
}
