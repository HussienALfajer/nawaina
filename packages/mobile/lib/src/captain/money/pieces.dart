import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CaptainMoneyHandover;

import '../../amount.dart';
import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../customer/pieces.dart';
import '../../customer/rolling.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../notice.dart';
import '../../pressable.dart';
import '../../theme.dart';
import '../pieces.dart';
import '../session.dart';
import 'purse.dart';

/// What is left of the 15 minutes, in whole minutes and near the end in seconds.
String timeLeft(Texts texts, Duration left) {
  final seconds = left.isNegative ? 0 : (left.inMilliseconds / 1000).ceil();
  return seconds > 60 ? texts.minutesLeft((seconds / 60).ceil()) : texts.secondsOnly(seconds);
}

/// The balance, large on yellow.
class BalanceHead extends StatelessWidget {
  const BalanceHead(this.balance, {this.from, this.text, this.button, super.key});
  final int balance;

  /// What it was a moment ago. Its digits turn from there.
  final int? from;
  final String? text;
  final Widget? button;

  @override
  Widget build(BuildContext context) {
    final ink = LookColours.day.onBrand;
    final words = LookType.text.copyWith(color: ink);
    return Container(
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(
        color: LookColours.day.brand,
        borderRadius: const BorderRadius.all(LookCorner.card),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.hair,
        children: [
          Text(Texts.of(context).balanceNow, textAlign: TextAlign.center, style: words),
          Center(
            child: _Large(balance, from: from, colour: ink),
          ),
          if (text case final text?) Text(text, textAlign: TextAlign.center, style: words),
          if (button case final button?)
            Padding(
              padding: const EdgeInsets.only(top: LookSpace.tight),
              child: button,
            ),
        ],
      ),
    );
  }
}

class _Large extends StatelessWidget {
  const _Large(this.minor, {required this.colour, this.from});
  final int minor;

  /// Nobody may read another amount than this one, not even for a moment.
  final int? from;
  final Color colour;

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    child: Rolling(
      minor,
      from: from ?? minor,
      style: (isLowScreen(context) ? LookType.orderPriceLow : LookType.price).copyWith(color: colour),
      end: currency,
      apart: LookSpace.close,
      endStyle: LookType.cardTitle.copyWith(color: colour),
    ),
  );
}

/// On the map of the work.
class BalancePill extends StatelessWidget {
  const BalancePill(this.balance, {required this.onPress, super.key});
  final int balance;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: [Texts.of(context).myBalance, amount(balance)].join(Texts.of(context).comma),
      onPress: onPress,
      corners: corners,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.hair),
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: corners,
          boxShadow: [
            BoxShadow(
              color: LookColours.day.onBrand.withValues(alpha: .2),
              blurRadius: 10,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: LookSpace.tight,
          children: [
            LookIcon(LookIcons.wallet, colour: colours.ink),
            Flexible(
              child: Text(amount(balance), style: LookType.strong.copyWith(color: colours.ink)),
            ),
          ],
        ),
      ),
    );
  }
}

/// Two things beside each other, and with large letters below each other.
class BesideOrBelow extends StatelessWidget {
  const BesideOrBelow({required this.first, required this.second, super.key});
  final Widget first;
  final Widget second;

  @override
  Widget build(BuildContext context) => hasLargeText(context)
      ? Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: LookSpace.tight,
          children: [first, second],
        )
      : Row(
          spacing: LookSpace.close,
          children: [
            Expanded(child: first),
            second,
          ],
        );
}

/// A question that the captain put aside. It goes away with its time.
class WaitingLine extends StatelessWidget {
  const WaitingLine(this.session, {super.key});
  final CaptainSession session;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ink = LookColours.day.onBrand;
    return LineComes(
      child: EverySecond(
        builder: (context) {
          final one = session.purse.aside;
          if (one == null) return const SizedBox.shrink();
          final title = texts.didYouPayAmount(amount(one.amount));
          final text = texts.waitsForYou(timeLeft(texts, one.endsAt.difference(session.now)));
          const corners = BorderRadius.all(LookCorner.card);
          return Pressable(
            label: [title, text].join(texts.comma),
            onPress: session.purse.askAgain,
            isWide: true,
            corners: corners,
            child: Container(
              constraints: const BoxConstraints(minHeight: LookSize.row),
              padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
              decoration: BoxDecoration(color: LookColours.day.brandPale, borderRadius: corners),
              child: Row(
                spacing: LookSpace.close,
                children: [
                  // Large letters need its room.
                  if (!hasLargeText(context))
                    Container(
                      width: 42,
                      height: 42,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: ink,
                        borderRadius: const BorderRadius.all(LookCorner.tile),
                      ),
                      child: LookIcon(LookIcons.wallet, colour: LookColours.day.brand),
                    ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: LookType.strong.copyWith(color: ink)),
                        Text(text, style: LookType.small.copyWith(color: ink)),
                      ],
                    ),
                  ),
                  LookIcon(LookIcons.onward, colour: ink, size: 20, line: 2.5),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

String titleOfHandover(Texts texts, HandoverState state) => switch (state) {
  HandoverState.waiting => texts.didYouPay,
  HandoverState.confirmed => texts.topUpArrived,
  HandoverState.expired => texts.timeIsOver,
  HandoverState.cancelled => texts.shopTookItBack,
  HandoverState.declined => texts.balanceUnchanged,
};

/// The question of a shop, and in its place what became of it.
List<Widget> handoverSheet(
  BuildContext context,
  CaptainSession session,
  CaptainMoneyHandover one, {
  required VoidCallback onDone,
}) {
  final texts = Texts.of(context);
  final state = session.purse.stateOf(one);
  if (state == HandoverState.waiting) return _question(context, session, one);
  final sum = amount(one.amount);
  return [
    LineComes(
      key: ValueKey((one.id, state)),
      child: Semantics(
        liveRegion: true,
        // The button comes with the words: the finger that said yes is still there.
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            switch (state) {
              HandoverState.confirmed => BalanceHead(
                session.purse.money!.balance,
                from: session.purse.money!.balance - one.amount,
                text: texts.grewBy(digits(one.amount), one.shop),
              ),
              HandoverState.cancelled => Say(texts.tookItBackWhat(sum)),
              HandoverState.expired => Say(
                texts.timeIsOverWhat(texts.minutesLeft(one.endsAt.difference(one.createdAt).inMinutes)),
              ),
              _ => Say(texts.declinedWhat),
            },
            Button(text: texts.done, kind: ButtonKind.secondary, onPress: onDone),
          ],
        ),
      ),
    ),
  ];
}

List<Widget> _question(BuildContext context, CaptainSession session, CaptainMoneyHandover one) {
  final texts = Texts.of(context);
  final colours = coloursOf(context);
  final purse = session.purse;
  final isOffline = session.isOffline;
  final small = LookType.small.copyWith(color: colours.soft);
  return [
    Container(
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(color: colours.ground, borderRadius: const BorderRadius.all(LookCorner.card)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.hair,
        children: [
          Center(child: _Large(one.amount, colour: colours.ink)),
          Text(
            texts.inCashTo(one.shop),
            textAlign: TextAlign.center,
            style: LookType.text.copyWith(color: colours.ink),
          ),
        ],
      ),
    ),
    if (isOffline)
      LineComes(
        key: const ValueKey('offline'),
        child: Notice(kind: NoticeKind.offline, text: texts.answerNeedsInternet),
      )
    else if (purse.troubleWith(one) case final trouble?)
      LineComes(
        key: const ValueKey('trouble'),
        child: Notice(kind: NoticeKind.error, text: failureText(texts, trouble)),
      )
    else
      Say(texts.answerAfterPaying(amount(purse.money!.balance + one.amount))),
    Button(
      text: texts.yesPaid(digits(one.amount)),
      busy: purse.answeringTo(one) ?? false,
      offline: isOffline,
      onPress: () => unawaited(purse.answer(one, isPaid: true)),
    ),
    if (!isOffline)
      Button(
        text: texts.notThisAmount,
        kind: ButtonKind.quiet,
        busy: purse.answeringTo(one) == false,
        onPress: () => unawaited(purse.answer(one, isPaid: false)),
      ),
    EverySecond(
      builder: (context) => Text(
        texts.leftToAnswer(timeLeft(texts, one.endsAt.difference(session.now))),
        textAlign: TextAlign.center,
        style: small,
      ),
    ),
  ];
}
