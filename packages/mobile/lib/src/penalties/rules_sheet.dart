import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideTerms;

import '../amount.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideWay;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../sheet.dart';
import '../theme.dart';
import 'meter.dart' show waitingRule;

/// What getting out before the destination costs between Azaz and Aleppo (D-098), and null for every other ride.
({String city, String from, String part})? stopRuleOf(Texts texts, RideTerms? terms, RideWay way) {
  final percent = terms?.stopRestPercent;
  if (percent == null || way == RideWay.azaz) return null;
  final goes = way == RideWay.toAleppo;
  return (
    city: goes ? texts.cityAleppo : texts.cityAzaz,
    from: goes ? texts.cityAzaz : texts.cityAleppo,
    part: switch (percent) {
      0 => texts.partOnly,
      50 => texts.partAndHalf,
      _ => texts.partAndPercent('$percent'),
    },
  );
}

/// When the price rises: every way in which a customer pays more than the price, before they order (RIDE-3). Between
/// Azaz and Aleppo also what getting out early costs.
Future<void> showPriceRules(BuildContext context, RideTerms terms, {RideWay way = RideWay.azaz}) {
  final texts = Texts.of(context);
  final penalty = amount(terms.penalty);
  final stop = stopRuleOf(texts, terms, way);
  return showSheet<void>(
    context,
    title: texts.whenDearer,
    children: (context) => [
      for (final (rule, what) in [
        (texts.ruleWaits, waitingRule(texts, terms)),
        (
          texts.ruleCancels,
          terms.freeCancelMinutes == 0
              ? texts.ruleCancelsAtOnce(penalty)
              : texts.ruleCancelsWhat(texts.minutes(terms.freeCancelMinutes), penalty),
        ),
        (texts.ruleNobody, texts.ruleNobodyWhat(texts.minutes(terms.freeMinutes), penalty)),
        (texts.ruleDestination, stop == null ? texts.ruleDestinationWhat : texts.ruleDestinationRoad),
        if (stop != null)
          (
            texts.ruleGetsOut,
            [
              texts.ruleGetsOutThere(stop.city, stop.part),
              texts.ruleGetsOutEarly(stop.from, penalty),
              texts.ruleGetsOutBroken,
            ].join(' '),
          ),
      ])
        MergeSemantics(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(rule, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
              Text(what, style: LookType.small.copyWith(color: coloursOf(context).soft)),
            ],
          ),
        ),
      Say(texts.ruleNever),
      Button(text: texts.understood, onPress: () => Navigator.of(context).pop()),
    ],
  );
}
