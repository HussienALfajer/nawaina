import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideTerms;

import '../amount.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../sheet.dart';
import '../theme.dart';
import 'meter.dart' show waitingRule;

/// When the price rises: every way in which a customer pays more than the price, before they order (RIDE-3).
Future<void> showPriceRules(BuildContext context, RideTerms terms) {
  final texts = Texts.of(context);
  final penalty = amount(terms.penalty);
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
        (texts.ruleDestination, texts.ruleDestinationWhat),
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
