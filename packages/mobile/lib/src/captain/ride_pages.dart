import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../calls/call_button.dart';
import '../cases/pieces.dart';
import '../code_boxes.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/ride_page.dart' show YellowPage;
import '../customer/rolling.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../pressable.dart';
import '../rows.dart';
import '../safety/help.dart';
import '../sheet.dart';
import '../theme.dart';
import '../ticket.dart';
import '../writing/news_card.dart';
import '../writing/write_button.dart';
import 'money/stays.dart';
import 'pieces.dart';
import 'session.dart';
import 'work.dart';
import 'written_amount.dart';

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
  const GoPage({
    required this.session,
    required this.ride,
    required this.onTalk,
    required this.onCall,
    required this.onHelp,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;

  /// To what the customer and the captain write to each other.
  final VoidCallback onTalk;

  /// Rings at the customer.
  final VoidCallback onCall;
  final VoidCallback onHelp;

  Future<void> _withdraw(BuildContext context) async {
    final texts = Texts.of(context);
    final intention = Intention();
    Failed<Object?>? failure;
    String? sending;
    await _ask<void>(
      context,
      session,
      title: texts.cannotReachQuestion,
      children: (context) => [
        StatefulBuilder(
          builder: (context, change) {
            Future<void> leave(String reason) async {
              if (sending != null) return;
              change(() {
                sending = reason;
                failure = null;
              });
              final answer = await session.withdraw(reason, intention.keyFor('${ride.id} $reason'));
              if (!context.mounted) return;
              // When it worked the ride is gone, and the page closes its sheets.
              change(() {
                sending = null;
                failure = answer;
              });
            }

            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.tight,
              children: [
                // Nobody leaves without internet: the customer would wait for somebody who does not come.
                if (session.isOffline) ...[
                  Notice(
                    kind: NoticeKind.offline,
                    text: session.kept.home?.supportPhone == null
                        ? texts.withdrawOffline(ride.name)
                        : texts.withdrawOfflineCall(ride.name),
                  ),
                  if (session.kept.home?.supportPhone case final phone?)
                    Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
                ] else ...[
                  if (failure case final failure?)
                    Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
                  for (final (reason, icon, title, text) in [
                    ('unsafe_area', LookIcons.emergency, texts.areaUnsafe, texts.neverCounts),
                    ('car_broken', LookIcons.taxi, texts.carBrokeNow, null),
                    ('road_closed', LookIcons.close, texts.roadClosed, null),
                    ('emergency', LookIcons.attention, texts.sudden, null),
                  ])
                    LineRow(
                      icon: icon,
                      isAlone: true,
                      title: title,
                      text: text,
                      end: sending == reason ? const NoonInCircle() : null,
                      onPress: sending == null ? () => unawaited(leave(reason)) : null,
                    ),
                ],
                Button(
                  text: texts.goOnDriving,
                  kind: ButtonKind.quiet,
                  onPress: () => Navigator.of(context).pop(),
                ),
              ],
            );
          },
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
          map: DriveMap(session: session, ride: ride, line: ride.lineToPickup, onHelp: onHelp),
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
            if (session.calls.missedAt != null) MissedCall(session.calls, onCall: onCall),
            if (session.writing.ride.news case final news?)
              NewsCard(name: ride.name, count: news.count, text: news.text, onOpen: onTalk),
            ..._troubles(context, session),
            if (session.hasNewDestination) _NewDestination(session: session, ride: ride),
            StillToGo(session: session, ride: ride),
            Who(name: ride.name, more: Text(texts.nameWaitsAt(placeText(texts, ride.from)))),
            if (session.writing.ride.isOpen) CallOrWrite(onCall: onCall, onWrite: onTalk),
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
  const ArrivedPage({
    required this.session,
    required this.ride,
    required this.onTalk,
    required this.onCall,
    required this.onHelp,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;

  /// To what the customer and the captain write to each other.
  final VoidCallback onTalk;

  /// Rings at the customer.
  final VoidCallback onCall;
  final VoidCallback onHelp;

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
    final news = session.writing.ride.news;
    final help = HelpButton(session, onPress: widget.onHelp);
    // A message pushes the title below what is seen. Then the button for an emergency stands beside the message.
    final helpsAbove = isLarge && news != null;
    final title = Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: LookSpace.tight,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [PageTitle(texts.askForCode(ride.name)), Say(texts.notBeforeHeSits)],
          ),
        ),
        if (!helpsAbove) help,
      ],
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
          if (session.calls.missedAt != null) MissedCall(session.calls, onCall: widget.onCall),
          if (news != null)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: LookSpace.tight,
              children: [
                Expanded(
                  child: NewsCard(name: ride.name, count: news.count, text: news.text, onOpen: widget.onTalk),
                ),
                if (helpsAbove) help,
              ],
            ),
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
                end: session.writing.ride.isOpen
                    ? WriteButton(isSmall: true, isOnCard: true, onPress: widget.onTalk)
                    : null,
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
  const RidingPage({
    required this.session,
    required this.ride,
    required this.onTalk,
    required this.onCall,
    required this.onHelp,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;

  /// To what the customer and the captain write to each other.
  final VoidCallback onTalk;

  /// Rings at the customer.
  final VoidCallback onCall;
  final VoidCallback onHelp;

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
          map: DriveMap(session: session, ride: ride, line: ride.line, onHelp: onHelp),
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
            if (session.calls.missedAt != null) MissedCall(session.calls, onCall: onCall),
            if (session.writing.ride.news case final news?)
              NewsCard(name: ride.name, count: news.count, text: news.text, onOpen: onTalk),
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
                            ride.cash == 0
                                ? texts.withoutCash(ride.name)
                                : texts.withAndPrice(ride.name, amount(ride.cash)),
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
                  if (ride.discount case final its? when its.used > 0)
                    Text(
                      ride.cash == 0 ? texts.withoutCash(ride.name) : texts.cashShouldBe(amount(ride.cash)),
                      style: LookType.strong.copyWith(color: ink),
                    ),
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
  const CashPage({required this.session, required this.ride, required this.onHelp, super.key});
  final CaptainSession session;
  final CaptainRide ride;
  final VoidCallback onHelp;

  Future<void> _other(BuildContext context) async {
    final written = await showSheet<int>(
      context,
      title: Texts.of(context).howMuch,
      children: (context) => [_OtherAmount(price: ride.cash)],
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
              text: ride.cash == 0 ? texts.doneWithoutCash : texts.iReceived(amount(ride.cash)),
              kind: ButtonKind.onBrand,
              busy: isBusy,
              onPress: () => unawaited(session.finish(ride.cash)),
            ),
            if (ride.cash > 0)
              Button(
                text: texts.iReceivedOther,
                kind: ButtonKind.secondary,
                onPress: isBusy ? () {} : () => unawaited(_other(context)),
              ),
            if (canGoBack && !isLarge) back,
          ],
          children: [
            one(
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: LookSpace.tight,
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        ride.cash == 0 ? texts.takeNoCash(ride.name) : texts.receiveFrom(ride.name),
                        style: LookType.pageTitle.copyWith(color: ink),
                      ),
                    ),
                  ),
                  HelpButton(session, onPress: onHelp),
                ],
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
                  vertical: isLowScreen(context) || ride.cash != ride.price ? LookSpace.near : LookSpace.far,
                ),
                child: Column(
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Rolling(ride.cash, style: LookType.cash.copyWith(color: ink)),
                    ),
                    Text(texts.poundsCash, style: LookType.captain.copyWith(color: ink)),
                  ],
                ),
              ),
            ),
            if (ride.discount case final its? when its.used > 0)
              one(
                BlankTicket(
                  children: [
                    NameAndValue(texts.lockedPrice, amount(ride.price)),
                    NameAndValue(texts.discountToBalance, plus(its.used)),
                    if (ride.commission case final cut? when cut.amount > 0)
                      NameAndValue(texts.commissionOfWhole, minus(cut.amount)),
                  ],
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
class _OtherAmount extends StatelessWidget {
  const _OtherAmount({required this.price});
  final int price;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final soft = coloursOf(context).soft;
    return WrittenAmount(
      about: (minor) => (minor ?? 0) > price * 3
          ? LineComes(
              key: const ValueKey('far'),
              child: Notice(kind: NoticeKind.warning, text: texts.farAbovePrice(digits(price))),
            )
          : Text(
              minor == null
                  ? texts.lockedPriceIs(amount(price))
                  : minor < price
                  ? texts.belowPrice(amount(price - minor))
                  : minor > price
                  ? texts.abovePrice(amount(minor - price))
                  : texts.samePrice,
              textAlign: TextAlign.center,
              style: LookType.text.copyWith(color: soft),
            ),
      button: (minor) => Button(
        text: texts.recordAmount(amount(minor ?? 0)),
        missing: minor == null ? texts.amountFirst : null,
        onPress: () => Navigator.of(context).pop(minor),
      ),
      foot: Text(
        texts.customerSeesAmount,
        textAlign: TextAlign.center,
        style: LookType.small.copyWith(color: soft),
      ),
    );
  }
}

/// The ride was left. What it means for the captain comes first, and then what happens to the customer.
class LeftPage extends StatelessWidget {
  const LeftPage({required this.session, super.key});
  final CaptainSession session;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final (:name, :isUnsafe) = session.left!;
    final colours = coloursOf(context);
    return PaperPage(
      isMiddle: true,
      foot: [Button(text: texts.fine, onPress: session.readLeft)],
      children: [
        InTheMiddle(
          picture: RoundMark(LookIcons.success, ground: colours.goodGround, colour: colours.good),
          title: texts.youLeft,
          text: [if (isUnsafe) texts.safetyFirst, texts.anotherCarFor(name)].join(' '),
        ),
      ],
    );
  }
}
