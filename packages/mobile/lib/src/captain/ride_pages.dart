import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../code_boxes.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/ride_page.dart' show YellowPage;
import '../customer/rolling.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../pressable.dart';
import '../rows.dart';
import '../sheet.dart';
import '../theme.dart';
import 'money/stays.dart';
import 'pieces.dart';
import 'session.dart';
import 'work.dart';

/// A question over the page, which goes on hearing what happens meanwhile.
Future<T?> _ask<T>(
  BuildContext context,
  CaptainSession session, {
  required String title,
  required List<Widget> Function(BuildContext context) children,
}) => showSheet<T>(
  context,
  title: title,
  children: (sheet) => [
    Driving(
      child: ListenableBuilder(
        listenable: session,
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: children(context),
        ),
      ),
    ),
  ],
);

/// What went wrong with the last step, and that the phone does not know where the car is.
List<Widget> _troubles(BuildContext context, CaptainSession session) {
  final texts = Texts.of(context);
  return [
    if (!session.canWork)
      LineComes(
        key: const ValueKey('location'),
        child: Notice(
          kind: NoticeKind.warning,
          text: texts.locationOffOnRide,
          action: (text: texts.turnOnLocation, onPress: () => unawaited(session.allow('location'))),
        ),
      ),
    if (session.trouble case final trouble? when !session.isOffline)
      LineComes(
        child: Notice(
          kind: NoticeKind.error,
          text: trouble is Refused ? texts.wentBack : failureText(texts, trouble),
        ),
      ),
  ];
}

class _Link extends StatelessWidget {
  const _Link(this.text, {required this.onPress});
  final String text;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) => Center(
    child: DefaultTextStyle.merge(
      textAlign: TextAlign.center,
      child: UnderlinedAction(text, colour: coloursOf(context).link, onPress: onPress),
    ),
  );
}

/// On the way to the customer.
class GoPage extends StatelessWidget {
  const GoPage({required this.session, required this.ride, super.key});
  final CaptainSession session;
  final CaptainRide ride;

  Future<void> _withdraw(BuildContext context) async {
    final texts = Texts.of(context);
    final intention = Intention();
    Failed<Object?>? failure;
    var isSending = false;
    await _ask<void>(
      context,
      session,
      title: texts.cannotReachQuestion,
      children: (context) => [
        StatefulBuilder(
          builder: (context, change) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.close,
            children: [
              if (session.isOffline)
                Notice(
                  kind: NoticeKind.offline,
                  text: session.kept.home?.supportPhone == null
                      ? texts.withdrawOffline(ride.name)
                      : texts.withdrawOfflineCall(ride.name),
                )
              else
                Say(texts.cannotReachWhat(ride.name)),
              if (failure case final failure? when !session.isOffline)
                Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
              if (session.kept.home?.supportPhone case final phone? when session.isOffline)
                Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
              Button(
                text: texts.withdraw,
                kind: ButtonKind.danger,
                busy: isSending,
                offline: session.isOffline,
                onPress: () async {
                  change(() {
                    isSending = true;
                    failure = null;
                  });
                  final answer = await session.withdraw(intention.keyFor(ride.id));
                  if (!context.mounted) return;
                  // When it worked the ride is gone, and the page closes its sheets.
                  change(() {
                    isSending = false;
                    failure = answer;
                  });
                },
              ),
              Button(
                text: texts.goOnDriving,
                kind: ButtonKind.quiet,
                onPress: () => Navigator.of(context).pop(),
              ),
            ],
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final cannot = _Link(texts.cannotReach, onPress: () => unawaited(_withdraw(context)));
    return Driving(
      child: Builder(
        builder: (context) => MapPage(
          map: DriveMap(session: session, ride: ride, line: ride.lineToPickup),
          least: DriveMap.leastOf(context),
          foot: [
            if (hasLargeText(context) && session.hasNewDestination)
              Button(text: texts.understood, onPress: session.readDestination)
            else
              Button(
                text: texts.iArrived,
                busy: session.acting == 'arrive',
                missing: session.isTooFarFrom(ride.from) ? texts.comeCloser : null,
                onPress: () => unawaited(session.arrive()),
              ),
            if (!hasLargeText(context)) cannot,
          ],
          children: [
            ..._troubles(context, session),
            if (session.hasNewDestination) _NewDestination(session: session, ride: ride),
            StillToGo(session: session, ride: ride),
            Who(name: ride.name, more: Text(texts.nameWaitsAt(placeText(texts, ride.from)))),
            if (ride.note case final note?) NoteOfCustomer(note),
            // What is read has to be seen beside the main button, and large letters leave little room.
            if (hasLargeText(context)) cannot,
          ],
        ),
      ),
    );
  }
}

/// At the door of the customer: the ride begins with the code that only the customer has.
class ArrivedPage extends StatefulWidget {
  const ArrivedPage({required this.session, required this.ride, super.key});
  final CaptainSession session;
  final CaptainRide ride;

  @override
  State<ArrivedPage> createState() => _ArrivedPageState();
}

class _ArrivedPageState extends State<ArrivedPage> {
  static const _length = 4;
  String _code = '';
  late int _refusals = widget.session.refusals;

  @override
  void didUpdateWidget(ArrivedPage old) {
    super.didUpdateWidget(old);
    if (_refusals != widget.session.refusals) {
      _refusals = widget.session.refusals;
      _code = '';
    }
  }

  void _type(String digit) {
    if (_code.length == _length) return;
    setState(() => _code += digit);
    if (_code.length == _length) unawaited(widget.session.begin(_code));
  }

  Future<void> _nobodyCame() async {
    final texts = Texts.of(context);
    final CaptainRide(:name, :noShowAt) = widget.ride;
    final session = widget.session;
    final goes = await _ask<bool>(
      context,
      session,
      title: texts.nobodyCameQuestion(name),
      children: (context) => [
        Say(texts.nobodyCameWhat(texts.minutes(session.noShowMinutes))),
        EverySecond(
          builder: (context) {
            final left = noShowAt?.difference(session.now) ?? Duration.zero;
            return Button(
              text: texts.nobodyCameGo,
              missing: left > Duration.zero ? texts.leftToWait(clockOf(left)) : null,
              onPress: () => Navigator.of(context).pop(true),
            );
          },
        ),
        Button(text: texts.iWait, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop(false)),
      ],
    );
    if ((goes ?? false) && mounted) await session.sayNobodyCame();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ArrivedPage(:session, :ride) = widget;
    final isLow = isLowScreen(context);
    final triesLeft = session.codeTriesLeft;
    final isRight = session.isCodeRight;
    final isShut = isRight || session.acting != null || _code.length == _length;
    final since = ride.since(RideStage.arrived);
    final isLarge = hasLargeText(context);
    final title = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [PageTitle(texts.askForCode(ride.name)), Say(texts.notBeforeHeSits)],
    );
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        gap: isLow ? LookSpace.tight : LookSpace.close,
        foot: [
          one(
            CodeBoxes(
              length: _length,
              label: texts.startCodeDigits(_code.length),
              code: _code,
              isRight: isRight,
              isWrong: triesLeft != null && _code.isEmpty,
              wrongTimes: session.wrongCodes,
              height: isLow ? 54 : 62,
            ),
          ),
          one(
            NumberKeys(
              height: isLow ? LookSize.touch : 62,
              gap: isLow ? 7 : 9,
              onDigit: isShut ? null : _type,
              onErase: isShut || _code.isEmpty
                  ? null
                  : () => setState(() => _code = _code.substring(0, _code.length - 1)),
            ),
          ),
          one(_Link(texts.nobodyCame, onPress: () => unawaited(_nobodyCame()))),
        ],
        children: [
          if (!isLarge) one(title),
          if (triesLeft != null)
            LineComes(
              key: ValueKey('wrong ${session.wrongCodes}'),
              child: Notice(
                kind: NoticeKind.error,
                text: triesLeft == 0 ? texts.startCodeDead : texts.notThisCode(ride.name, triesLeft),
              ),
            )
          else if (session.isOffline)
            LineComes(
              key: const ValueKey('offline'),
              child: Notice(kind: NoticeKind.offline, text: texts.typeAndGo),
            ),
          ..._troubles(context, session),
          if (session.hasNewDestination) _NewDestination(session: session, ride: ride, hasButton: true),
          // With large text what went wrong stands where it is seen without scrolling.
          if (isLarge) one(title),
          one(
            PaperCard(
              child: Who(
                name: ride.name,
                more: EverySecond(
                  builder: (context) => Text(
                    texts.waitingSince(
                      clockOf(since == null ? Duration.zero : session.now.difference(since)),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// With the customer, to the destination.
class RidingPage extends StatelessWidget {
  const RidingPage({required this.session, required this.ride, super.key});
  final CaptainSession session;
  final CaptainRide ride;

  Future<void> _stop(BuildContext context) async {
    final texts = Texts.of(context);
    final forCustomer = await _ask<bool>(
      context,
      session,
      title: texts.whyStopped,
      children: (context) => [
        // With large text both reasons come first, so that nobody takes the one that is seen for the only one.
        if (hasLargeText(context)) ...[
          for (final (icon, title, isCustomer) in [
            (LookIcons.man, texts.wantsOut, true),
            (LookIcons.taxi, texts.carBrokeHere, false),
          ])
            LineRow(
              icon: icon,
              isAlone: true,
              title: title,
              onPress: () => Navigator.of(context).pop(isCustomer),
            ),
          Say('${texts.wantsOut}: ${texts.wantsOutWhat}.'),
          Say('${texts.carBrokeHere}: ${texts.carBrokeHereWhat}.'),
        ] else ...[
          LineRow(
            icon: LookIcons.man,
            isAlone: true,
            title: texts.wantsOut,
            text: texts.wantsOutWhat,
            onPress: () => Navigator.of(context).pop(true),
          ),
          LineRow(
            icon: LookIcons.taxi,
            isAlone: true,
            title: texts.carBrokeHere,
            text: texts.carBrokeHereWhat,
            onPress: () => Navigator.of(context).pop(false),
          ),
        ],
        Say(texts.customerSeesWhy),
        Button(text: texts.goOnRiding, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
      ],
    );
    if (forCustomer == null || !context.mounted) return;
    await (forCustomer ? session.stopForCustomer() : session.stopForCar());
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isLarge = hasLargeText(context);
    final stopped = _Link(texts.stoppedEarly, onPress: () => unawaited(_stop(context)));
    return Driving(
      child: Builder(
        builder: (context) => MapPage(
          map: DriveMap(session: session, ride: ride, line: ride.line),
          least: DriveMap.leastOf(context),
          foot: [
            if (isLarge && session.hasNewDestination)
              Button(text: texts.understood, onPress: session.readDestination)
            else
              Button(
                text: texts.weArrived,
                busy: session.acting != null,
                missing: session.isTooFarFrom(ride.to) ? texts.endsAtArrival : null,
                onPress: session.reach,
              ),
            if (!isLarge) stopped,
          ],
          children: [
            if (ride.wrongCode == 'asked')
              Notice(kind: NoticeKind.error, text: texts.codeWasWrong(ride.name))
            else if (session.isCodeUnchecked)
              Notice(kind: NoticeKind.information, text: texts.codeCheckedLater),
            ..._troubles(context, session),
            if (session.hasNewDestination) _NewDestination(session: session, ride: ride),
            StillToGo(session: session, ride: ride),
            MergeSemantics(
              child: PaperCard(
                child: Row(
                  spacing: 14,
                  children: [
                    if (!hasLargeText(context)) PlaceTile(session.typeOf(ride.to)),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            placeText(texts, ride.to),
                            style: LookType.captain.copyWith(color: colours.ink),
                          ),
                          Text(
                            texts.withAndPrice(ride.name, amount(ride.price)),
                            style: LookType.driving.copyWith(color: colours.soft),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (isLarge) stopped,
          ],
        ),
      ),
    );
  }
}

/// It stays until the captain has read it. On the way nothing about it moves.
class _NewDestination extends StatelessWidget {
  const _NewDestination({required this.session, required this.ride, this.hasButton = false});

  /// Also with large text, where the pages with a map have it at their foot.
  final bool hasButton;
  final CaptainSession session;
  final CaptainRide ride;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ink = LookColours.day.onBrand;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
      decoration: BoxDecoration(
        color: LookColours.day.brand,
        borderRadius: const BorderRadius.all(LookCorner.choice),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          Semantics(
            liveRegion: true,
            child: MergeSemantics(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(texts.nameChangedDestination(ride.name), style: LookType.driving.copyWith(color: ink)),
                  Text(placeText(texts, ride.to), style: LookType.captain.copyWith(color: ink)),
                  Text(texts.newPrice(amount(ride.price)), style: LookType.strong.copyWith(color: ink)),
                  if (ride.commission case final its?)
                    WhatStays(price: ride.price, its: its, standing: session.purse.standing, colour: ink),
                ],
              ),
            ),
          ),
          if (hasButton || !hasLargeText(context))
            Button(text: texts.understood, kind: ButtonKind.onBrand, onPress: session.readDestination),
        ],
      ),
    );
  }
}

/// The page turns light on its yellow ground, whatever the phone is set to.
class _Yellow extends StatelessWidget {
  const _Yellow({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => YellowPage(
    child: Theme(data: themeOf(Brightness.light), child: child),
  );
}

/// The captain takes the cash and says how much it was.
class CashPage extends StatelessWidget {
  const CashPage({required this.session, required this.ride, super.key});
  final CaptainSession session;
  final CaptainRide ride;

  Future<void> _other(BuildContext context) async {
    final written = await showSheet<int>(
      context,
      title: Texts.of(context).howMuch,
      children: (context) => [_OtherAmount(price: ride.price)],
    );
    if (written != null && context.mounted) await session.finish(written);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ink = LookColours.day.onBrand;
    final isBusy = session.acting == 'finish' || session.acting == 'stop';
    final isLarge = hasLargeText(context);
    final canGoBack = !ride.isStopped && !isBusy;
    final back = _Link(texts.notThereYet, onPress: session.goBackToWay);
    return _Yellow(
      child: Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          foot: [
            Button(
              text: texts.iReceived(amount(ride.price)),
              kind: ButtonKind.onBrand,
              busy: isBusy,
              onPress: () => unawaited(session.finish(ride.price)),
            ),
            Button(
              text: texts.iReceivedOther,
              kind: ButtonKind.secondary,
              onPress: isBusy ? () {} : () => unawaited(_other(context)),
            ),
            if (canGoBack && !isLarge) back,
          ],
          children: [
            one(
              Semantics(
                header: true,
                child: Text(texts.receiveFrom(ride.name), style: LookType.pageTitle.copyWith(color: ink)),
              ),
            ),
            if (ride.wrongCode == 'asked')
              LineComes(
                child: Notice(kind: NoticeKind.error, text: texts.codeWrongAtEnd(ride.name)),
              ),
            if (ride.isStopped) one(Text(texts.gotOutEarly, style: LookType.strong.copyWith(color: ink))),
            if (session.isOffline)
              LineComes(
                child: Notice(kind: NoticeKind.offline, text: texts.keptOnPhone),
              ),
            ..._troubles(context, session),
            one(
              Padding(
                padding: EdgeInsets.symmetric(
                  vertical: isLowScreen(context) ? LookSpace.near : LookSpace.far,
                ),
                child: Column(
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Rolling(ride.price, style: LookType.cash.copyWith(color: ink)),
                    ),
                    Text(texts.poundsCash, style: LookType.captain.copyWith(color: ink)),
                  ],
                ),
              ),
            ),
            // The amount has to be seen whole beside the buttons that say it was received.
            if (canGoBack && isLarge) back,
          ],
        ),
      ),
    );
  }
}

/// What the customer really gave, in whole pounds. One far above the price is asked about before it is sent.
class _OtherAmount extends StatefulWidget {
  const _OtherAmount({required this.price});
  final int price;

  @override
  State<_OtherAmount> createState() => _OtherAmountState();
}

class _OtherAmountState extends State<_OtherAmount> {
  static const _most = 5;
  String _typed = '';

  int get _minor => (int.tryParse(_typed) ?? 0) * 100;

  void _type(String digit) {
    if (_typed.length == _most) return;
    // Nothing at all is an amount too: the customer did not pay.
    setState(() => _typed = _typed == '0' ? digit : _typed + digit);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final price = widget.price;
    final isLow = isLowScreen(context);
    final isTyped = _typed.isNotEmpty;
    final isLarge = hasLargeText(context);
    final seen = Text(
      texts.customerSeesAmount,
      textAlign: TextAlign.center,
      style: LookType.small.copyWith(color: colours.soft),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: isLow ? LookSpace.tight : LookSpace.close,
      children: [
        Semantics(
          label: isTyped ? texts.amountTyped(amount(_minor)) : texts.amountFirst,
          liveRegion: true,
          excludeSemantics: true,
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text.rich(
              TextSpan(
                text: digits(_minor),
                children: [TextSpan(text: '\u00a0$currency', style: LookType.strong)],
              ),
              style: (isLow ? LookType.orderPriceLow : LookType.price).copyWith(
                color: isTyped ? colours.ink : colours.soft,
              ),
            ),
          ),
        ),
        if (_minor > price * 3)
          LineComes(
            key: const ValueKey('far'),
            child: Notice(kind: NoticeKind.warning, text: texts.farAbovePrice(digits(price))),
          )
        else
          Text(
            !isTyped
                ? texts.lockedPriceIs(amount(price))
                : _minor < price
                ? texts.belowPrice(amount(price - _minor))
                : _minor > price
                ? texts.abovePrice(amount(_minor - price))
                : texts.samePrice,
            textAlign: TextAlign.center,
            style: LookType.text.copyWith(color: colours.soft),
          ),
        NumberKeys(
          height: isLow ? LookSize.touch : 62,
          gap: isLow ? 7 : 9,
          onDigit: _type,
          onErase: isTyped ? () => setState(() => _typed = _typed.substring(0, _typed.length - 1)) : null,
        ),
        if (!isLarge) seen,
        Button(
          text: texts.recordAmount(amount(_minor)),
          missing: isTyped ? null : texts.amountFirst,
          onPress: () => Navigator.of(context).pop(_minor),
        ),
        if (isLarge) seen,
      ],
    );
  }
}
