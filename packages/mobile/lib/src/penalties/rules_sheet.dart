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
({String city, String part, String lines})? stopRuleOf(Texts texts, RideTerms? terms, RideWay way) {
  final percent = terms?.stopRestPercent;
  if (percent == null || way == RideWay.azaz) return null;
  final goes = way == RideWay.toAleppo;
  final (from, city) = goes ? (texts.cityAzaz, texts.cityAleppo) : (texts.cityAleppo, texts.cityAzaz);
  final part = switch (percent) {
    0 => texts.partOnly,
    50 => texts.partAndHalf,
    _ => texts.partAndPercent('$percent'),
  };
  return (
    city: city,
    part: part,
    // In the order of the journey, each on a line of its own.
    lines: [
      texts.ruleGetsOutEarly(from, amount(terms!.penalty)),
      texts.ruleGetsOutRoad(part),
      texts.ruleGetsOutIn(city),
    ].join('\n'),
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
        if (stop != null) (texts.ruleGetsOut, '${stop.lines}\n${texts.ruleGetsOutBroken}'),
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
      Say(stop == null ? texts.ruleNever : texts.ruleNeverRoad),
      Button(text: texts.understood, onPress: () => Navigator.of(context).pop()),
    ],
  );
}
