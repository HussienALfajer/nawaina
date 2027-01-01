import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideTerms;

import '../amount.dart';
import '../arrive.dart';
import '../customer/rolling.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'bill.dart';

/// A price for each minute that is no whole ten reads as one for every two of them, because the sum is rounded down to
/// whole tens.
({int amount, bool isForTwo}) _pace(RideTerms terms) =>
    terms.minutePrice % 1000 != 0 && terms.minutePrice % 500 == 0
    ? (amount: terms.minutePrice * 2, isForTwo: true)
    : (amount: terms.minutePrice, isForTwo: false);

/// The free minutes, what each step costs and the most, as a whole sentence of the rules.
String waitingRule(Texts texts, RideTerms terms) {
  final (amount: step, :isForTwo) = _pace(terms);
  final (free, most) = (texts.minutes(terms.freeMinutes), amount(terms.mostWaiting));
  return isForTwo
      ? texts.ruleWaitsWhat(free, amount(step), most)
      : texts.ruleWaitsEach(free, amount(step), most);
}

/// The free minutes as pieces that fill, and then the amount that grows. Both phones show the same one (RIDE-22).
class WaitingMeter extends StatelessWidget {
  const WaitingMeter({
    required this.terms,
    required this.since,
    required this.now,
    required this.name,
    required this.isCustomer,
    this.isFreeToLeave = false,
    super.key,
  });

  final RideTerms terms;

  /// When we heard that the car stood there, by the clock of the server.
  final DateTime since;
  final DateTime now;

  /// Of the captain.
  final String name;
  final bool isCustomer;

  /// The captain came too late to get anything when nobody comes.
  final bool isFreeToLeave;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final waited = now.difference(since);
    final free = Duration(minutes: terms.freeMinutes);
    final isFree = waited < free;
    final cost = costOfWaiting(terms, waited);
    final isAtTop = waited >= free + Duration(minutes: terms.mostMinutes);
    final most = amount(terms.mostWaiting);
    final (amount: step, :isForTwo) = _pace(terms);
    final until = syrianTime(since.add(free));
    final small = LookType.small.copyWith(color: colours.ink);
    final title = isFree
        ? texts.freeLeft
        : isAtTop
        ? texts.waitingAtTop
        : cost == 0
        ? texts.freeOver
        : texts.dearerByWaiting;
    final how = isFree
        ? (isForTwo ? texts.freeUntilThen(until, amount(step)) : texts.freeUntilThenEach(until, amount(step)))
        : isCustomer
        ? [
            if (isAtTop)
              texts.notMoreNow
            else if (cost > 0)
              texts.notMoreThan(most)
            else
              isForTwo ? texts.growsUntil(amount(step), most) : texts.growsEachUntil(amount(step), most),
            isFreeToLeave ? texts.heMayLeaveFree(name) : texts.heMayLeave(name, amount(terms.penalty)),
          ].join(' ')
        : [if (isAtTop) texts.notMoreNow else texts.notMoreThan(most), texts.yoursIfHeSits].join(' ');
    final left = ((free - waited).inSeconds / 60).ceil().clamp(1, terms.freeMinutes);
    return Semantics(
      container: true,
      liveRegion: true,
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
        decoration: BoxDecoration(
          color: isFree ? colours.goodGround : colours.warnGround,
          borderRadius: const BorderRadius.all(LookCorner.tile),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.tight,
          children: [
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: LookSpace.close,
              children: [
                LineComes(
                  key: ValueKey(title),
                  child: Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                ),
                if (isFree)
                  Text(texts.minutesAlone(left), style: LookType.cardTitle.copyWith(color: colours.ink))
                else
                  Rolling(
                    cost,
                    from: cost,
                    style: LookType.cardTitle.copyWith(color: colours.ink),
                    end: currency,
                    endStyle: small,
                  ),
              ],
            ),
            if (isFree)
              ExcludeSemantics(
                child: Row(
                  spacing: LookSpace.hair,
                  children: [
                    for (var minute = 0; minute < terms.freeMinutes; minute += 1)
                      Expanded(child: _Piece((waited.inMilliseconds / 60000 - minute).clamp(0, 1))),
                  ],
                ),
              ),
            Text(how, style: small),
          ],
        ),
      ),
    );
  }
}

/// One of the free minutes. It fills from the right, as Arabic is read.
class _Piece extends StatelessWidget {
  const _Piece(this.share);
  final double share;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      height: LookSpace.tight,
      alignment: AlignmentDirectional.centerStart,
      foregroundDecoration: BoxDecoration(
        borderRadius: const BorderRadius.all(LookCorner.full),
        border: Border.all(color: colours.edge, width: 1.5),
      ),
      decoration: BoxDecoration(color: colours.card, borderRadius: const BorderRadius.all(LookCorner.full)),
      clipBehavior: Clip.antiAlias,
      child: FractionallySizedBox(
        widthFactor: share,
        heightFactor: 1,
        child: ColoredBox(color: colours.ink),
      ),
    );
  }
}
