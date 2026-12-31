import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Earnings, EarningsPart;

import '../../amount.dart';
import '../../api.dart' show ltr;
import '../../arrive.dart';
import '../../cases/pieces.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../notice.dart';
import '../../pressable.dart';
import '../../sheet.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import '../session.dart';
import 'balance_page.dart' show MoneyLoading;
import 'calculation.dart';
import 'income.dart';
import 'pieces.dart';
import 'words.dart';

/// What the captain earned, by day, week and month, with every ride that made it (CAP-13).
class EarningsPage extends StatefulWidget {
  const EarningsPage({required this.session, required this.onBack, super.key});
  final CaptainSession session;
  final VoidCallback onBack;

  @override
  State<EarningsPage> createState() => _EarningsPageState();
}

class _EarningsPageState extends State<EarningsPage> {
  Income get _income => widget.session.income;

  @override
  void initState() {
    super.initState();
    scheduleMicrotask(_income.open);
  }

  @override
  void dispose() {
    _income.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isOffline = widget.session.isOffline;
    final shown = _income.shown;
    final period = _income.period;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.myEarnings, onBack: widget.onBack),
        children: [
          one(_Periods(chosen: period, onChoose: _income.choose)),
          if (shown == null)
            if (isOffline)
              LineComes(
                key: const ValueKey('offline'),
                child: Notice(kind: NoticeKind.information, text: texts.notHereYet),
              )
            else if (_income.trouble != null)
              _failed(texts)
            else ...[
              const MoneyLoading(),
              const MoneyLoading(),
            ]
          else ...[
            one(
              _Stepper(
                words: _spanWords(texts, period, shown.from, shown.to),
                onEarlier: _stepTo(shown.earlier),
                onLater: _stepTo(shown.later),
              ),
            ),
            if (_income.trouble != null && !isOffline) _failed(texts),
            one(
              MoneyHead(
                title: texts.stayedYours,
                number: LargeAmount(shown.kept, colour: LookColours.day.onBrand),
                text: shown.rides == 0
                    ? switch (period) {
                        Period.day => texts.noRidesThatDay,
                        Period.week => texts.noRidesThatWeek,
                        Period.month => texts.noRidesThatMonth,
                      }
                    : texts.fromRides(texts.afterRides(shown.rides)),
              ),
            ),
            if (shown.rides > 0) ...[
              one(
                PaperCard(
                  child: Values([
                    NameAndValue(texts.receivedOfCustomers, amount(shown.received)),
                    if (shown.discount case final added? when added > 0)
                      NameAndValue(texts.discountsOfCustomers, plus(added)),
                    NameAndValue(
                      texts.ourCommission,
                      shown.isFree ? texts.nothingBecauseFree : signed(-shown.commission),
                    ),
                  ]),
                ),
              ),
              one(
                Group(
                  title: switch (period) {
                    Period.day => texts.rideByRide,
                    Period.week => texts.dayByDay,
                    Period.month => texts.weekByWeek,
                  },
                  children: [for (final part in shown.parts) _part(context, part, shown)],
                ),
              ),
            ],
            one(
              Text(
                [
                  if (shown.first case final first? when period == Period.month)
                    texts.firstRideOn(syrianDayAndMonth(texts, noonOf(first))),
                  texts.withoutPetrol,
                ].join(' '),
                style: LookType.small.copyWith(color: colours.soft),
              ),
            ),
          ],
        ],
      ),
    );
  }

  VoidCallback? _stepTo(String? day) => day == null ? null : () => _income.goTo(day);

  Widget _failed(Texts texts) => LineComes(
    key: const ValueKey('failed'),
    child: Notice(
      kind: NoticeKind.error,
      text: switch (_income.shown?.now) {
        null => texts.earningsFailed,
        final at => '${texts.earningsNotRenewed} ${lastArrived(texts, at, widget.session.now)}',
      },
      action: (text: texts.retry, onPress: () => unawaited(_income.ask())),
    ),
  );

  Widget _part(BuildContext context, EarningsPart part, Earnings whole) {
    final texts = Texts.of(context);
    final (title, time) = switch (_income.period) {
      Period.day => (part.destination ?? texts.placeOnMap, part.at == null ? null : syrianTime(part.at!)),
      Period.week => (_dayWords(texts, part.from), null),
      Period.month => (_spanWords(texts, Period.week, part.from, part.to), null),
    };
    final ride = part.ride;
    final added = part.discount ?? 0;
    final stayed = part.received + added - part.commission;
    return _Part(
      title: title,
      text: [
        ?time,
        texts.iReceived(digits(part.received)),
        if (added > 0) '${texts.addedToBalance}\u00a0${digits(added)}',
        if (!part.isFree)
          part.commission == 0
              ? texts.noCommission
              : '${texts.ourCommission}\u00a0${digits(part.commission)}',
      ].join(texts.comma),
      sum: ltr(digits(stayed)),
      onPress: ride == null
          ? null
          : () => unawaited(
              showSheet<void>(
                context,
                title: title,
                children: (context) => [
                  if (part.at case final at?)
                    Say(texts.dayAndTime(syrianDay(texts, at, widget.session.now), syrianTime(at))),
                  Values([
                    ...calculationOf(texts, price: ride.price, its: Commission(ride.toJson())),
                    if (ride.isReturned ?? false) NameAndValue(texts.reportYes, amount(ride.amount)),
                    const ThinLine(),
                    NameAndValue(texts.received, amount(part.received)),
                    if (added > 0) NameAndValue(texts.addedToBalance, amount(added)),
                    NameAndValue(texts.stayedYours, signed(stayed)),
                  ]),
                ],
              ),
            ),
    );
  }

  static String _dayWords(Texts texts, String day) {
    final date = DateTime.parse(day);
    return texts.dayAndTime(texts.weekday('d${date.weekday}'), '${date.day}');
  }

  /// The month is said once where both ends are in it.
  static String _spanWords(Texts texts, Period period, String from, String to) {
    final (first, last) = (DateTime.parse(from), DateTime.parse(to));
    return switch (period) {
      Period.day => syrianDate(texts, noonOf(from)),
      Period.month => '${texts.month('m${first.month}')} ${first.year}',
      Period.week when from == to => syrianDayAndMonth(texts, noonOf(from)),
      Period.week => texts.fromTo(
        first.month == last.month ? '${first.day}' : syrianDayAndMonth(texts, noonOf(from)),
        syrianDayAndMonth(texts, noonOf(to)),
      ),
    };
  }
}

/// Of three one is chosen: by a thicker frame and bold words, never by colour alone.
class _Periods extends StatelessWidget {
  const _Periods({required this.chosen, required this.onChoose});
  final Period chosen;
  final ValueChanged<Period> onChoose;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.full);
    return Row(
      spacing: LookSpace.tight,
      children: [
        for (final (period, word) in [
          (Period.day, texts.aDay),
          (Period.week, texts.aWeek),
          (Period.month, texts.aMonth),
        ])
          Expanded(
            child: Pressable(
              label: word,
              isChecked: period == chosen,
              onPress: () => onChoose(period),
              corners: corners,
              child: Container(
                constraints: const BoxConstraints(minHeight: LookSize.touch),
                padding: const EdgeInsets.symmetric(horizontal: LookSpace.close),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: colours.card,
                  borderRadius: corners,
                  border: Border.all(
                    color: period == chosen ? colours.ink : colours.edge,
                    width: period == chosen ? 2.5 : 1.5,
                  ),
                ),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    word,
                    style: (period == chosen ? LookType.strong : LookType.text).copyWith(color: colours.ink),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Which day, week or month it is, and the way to the ones beside it.
class _Stepper extends StatelessWidget {
  const _Stepper({required this.words, required this.onEarlier, required this.onLater});
  final String words;
  final VoidCallback? onEarlier;
  final VoidCallback? onLater;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    Widget step(String label, VoidCallback? onPress, {required bool isBack}) {
      const corners = BorderRadius.all(LookCorner.full);
      final icon = LookIcon(
        LookIcons.onward,
        colour: onPress == null ? colours.edge : colours.ink,
        size: 20,
        line: 2.5,
      );
      return Pressable(
        label: label,
        onPress: onPress,
        corners: corners,
        child: Container(
          width: LookSize.touch,
          height: LookSize.touch,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: onPress == null ? null : colours.card, borderRadius: corners),
          child: isBack ? Transform.flip(flipX: true, child: icon) : icon,
        ),
      );
    }

    return Row(
      spacing: LookSpace.tight,
      children: [
        step(texts.earlier, onEarlier, isBack: true),
        Expanded(
          child: Semantics(
            liveRegion: true,
            child: Text(
              words,
              textAlign: TextAlign.center,
              style: LookType.strong.copyWith(color: colours.ink),
            ),
          ),
        ),
        step(texts.next, onLater, isBack: false),
      ],
    );
  }
}

/// One ride, day or week: what stayed, and below its name what came in and what was taken.
class _Part extends StatelessWidget {
  const _Part({required this.title, required this.text, required this.sum, required this.onPress});
  final String title;
  final String text;
  final String sum;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final row = Container(
      constraints: const BoxConstraints(minHeight: LookSize.row),
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
      child: Row(
        spacing: LookSpace.close,
        children: [
          Expanded(
            child: BesideOrBelow(
              first: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(text, style: LookType.small.copyWith(color: colours.soft)),
                ],
              ),
              second: Text(sum, style: LookType.strong.copyWith(color: colours.ink)),
            ),
          ),
          if (onPress != null) const Onward(),
        ],
      ),
    );
    return onPress == null
        ? MergeSemantics(child: row)
        : Pressable(label: [title, sum, text].join(texts.comma), onPress: onPress, isWide: true, child: row);
  }
}
