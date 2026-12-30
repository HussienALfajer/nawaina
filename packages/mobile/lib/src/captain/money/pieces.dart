import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CaptainMoney, CaptainMoneyHandover;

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
import 'words.dart';

/// What is left of the 15 minutes, in whole minutes and near the end in seconds.
String timeLeft(Texts texts, Duration left) {
  final seconds = left.isNegative ? 0 : (left.inMilliseconds / 1000).ceil();
  return seconds > 60 ? texts.minutesLeft((seconds / 60).ceil()) : texts.secondsOnly(seconds);
}

/// What a page of money is about, large on yellow. When the balance runs out it stands on the ground of a warning,
/// and there nothing moves.
class MoneyHead extends StatelessWidget {
  const MoneyHead({
    required this.title,
    required this.number,
    this.text,
    this.button,
    this.isPoor = false,
    super.key,
  });
  final String title;
  final Widget number;
  final String? text;
  final Widget? button;
  final bool isPoor;

  static Color inkOf(BuildContext context, {bool isPoor = false}) =>
      isPoor ? coloursOf(context).ink : LookColours.day.onBrand;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final words = LookType.text.copyWith(color: inkOf(context, isPoor: isPoor));
    return Container(
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(
        color: isPoor ? colours.warnGround : LookColours.day.brand,
        borderRadius: const BorderRadius.all(LookCorner.card),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.hair,
        children: [
          Text(title, textAlign: TextAlign.center, style: words),
          Center(child: number),
          if (text case final text?)
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: LookSpace.tight,
              children: [
                if (isPoor) LookIcon(LookIcons.warning, colour: colours.warn),
                Flexible(
                  child: Text(text, textAlign: TextAlign.center, style: words),
                ),
              ],
            ),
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

/// The balance, large on yellow.
class BalanceHead extends StatelessWidget {
  const BalanceHead(this.balance, {this.from, this.text, this.button, this.isPoor = false, super.key});
  final int balance;

  /// What it was a moment ago. Its digits turn from there.
  final int? from;
  final String? text;
  final Widget? button;
  final bool isPoor;

  @override
  Widget build(BuildContext context) => MoneyHead(
    title: Texts.of(context).balanceNow,
    number: LargeAmount(
      balance,
      from: from ?? balance,
      colour: MoneyHead.inkOf(context, isPoor: isPoor),
      stands: isPoor,
    ),
    text: text,
    button: button,
    isPoor: isPoor,
  );
}

class LargeAmount extends StatelessWidget {
  const LargeAmount(this.minor, {required this.colour, this.from, this.stands = false, super.key});
  final int minor;

  /// What the digits turn from. Without it they begin at zero.
  final int? from;
  final Color colour;

  /// Nothing turns beside a debt.
  final bool stands;

  @override
  Widget build(BuildContext context) {
    final style = (isLowScreen(context) ? LookType.orderPriceLow : LookType.price).copyWith(color: colour);
    return FittedBox(
      fit: BoxFit.scaleDown,
      child: MediaQuery(
        data: MediaQuery.of(context)
            .copyWith(disableAnimations: stands || MediaQuery.disableAnimationsOf(context)),
        child: Rolling(
          minor,
          from: from,
          style: style,
          end: currency,
          apart: LookSpace.close,
          endStyle: LookType.cardTitle.copyWith(color: colour),
        ),
      ),
    );
  }
}

/// Cash that goes from hand to hand, on the ground of a sheet.
class CashOnPaper extends StatelessWidget {
  const CashOnPaper(this.minor, {required this.text, this.title, super.key});
  final int minor;
  final String? title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final words = LookType.text.copyWith(color: colours.ink);
    return Container(
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(color: colours.ground, borderRadius: const BorderRadius.all(LookCorner.card)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.hair,
        children: [
          if (title case final title?) Text(title, textAlign: TextAlign.center, style: words),
          Center(
            child: LargeAmount(minor, from: minor, colour: colours.ink),
          ),
          Text(text, textAlign: TextAlign.center, style: words),
        ],
      ),
    );
  }
}

/// On the map of the work.
class BalancePill extends StatelessWidget {
  const BalancePill(this.money, {required this.onPress, super.key});
  final CaptainMoney money;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final standing = money.standing;
    final isPoor = standing?.isPoor ?? false;
    final words = standing != null && standing.isFree ? standing.freeWords(texts) : signed(money.balance);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: [texts.myBalance, words].join(texts.comma),
      onPress: onPress,
      corners: corners,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.hair),
        decoration: BoxDecoration(
          color: isPoor ? colours.warnGround : colours.card,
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
            LookIcon(
              isPoor ? LookIcons.warning : LookIcons.wallet,
              colour: isPoor ? colours.warn : colours.ink,
            ),
            // On one line, or the pill would lie over what the map owes its makers.
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(words, maxLines: 1, style: LookType.strong.copyWith(color: colours.ink)),
              ),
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
          final title = one.isPayout
              ? texts.didYouReceiveAmount(amount(one.amount))
              : texts.didYouPayAmount(amount(one.amount));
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

String titleOfHandover(Texts texts, CaptainMoneyHandover one, HandoverState state) => switch (state) {
  HandoverState.cancelled when one.isOutdated ?? false => texts.balanceUnchanged,
  HandoverState.waiting when one.isPayout => texts.didYouReceive,
  HandoverState.confirmed when one.isPayout => texts.moneyGivenBack,
  HandoverState.cancelled when one.isPayout => texts.teamTookItBack,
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
  final minutes = texts.minutesLeft(one.endsAt.difference(one.createdAt).inMinutes);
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
                from: session.purse.money!.balance - one.change,
                text: one.isPayout
                    ? texts.shrankBy(digits(one.amount))
                    : texts.grewBy(digits(one.amount), one.shop),
              ),
              HandoverState.cancelled => Say(
                one.isOutdated ?? false
                    ? texts.balanceChangedMeanwhile(sum)
                    : one.isPayout
                    ? texts.teamTookItBackWhat(sum)
                    : texts.tookItBackWhat(sum),
              ),
              HandoverState.expired => Say(
                one.isPayout ? texts.timeIsOverPayout(minutes) : texts.timeIsOverWhat(minutes),
              ),
              _ => Say(one.isPayout ? texts.declinedPayout : texts.declinedWhat),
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
    CashOnPaper(
      one.amount,
      text: one.isPayout
          ? texts.inCashFrom([one.by, texts.ourOffice].nonNulls.join(texts.comma))
          : texts.inCashTo(one.shop),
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
      Say(
        one.isPayout
            ? texts.answerAfterCounting(signed(purse.money!.balance + one.change))
            : texts.answerAfterPaying(signed(purse.money!.balance + one.change)),
      ),
    Button(
      text: one.isPayout ? texts.yesReceived(digits(one.amount)) : texts.yesPaid(digits(one.amount)),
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
