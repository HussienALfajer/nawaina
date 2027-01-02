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
import '../customer/ride.dart' show RideStage, RideWay;
import '../customer/ride_page.dart' show YellowPage;
import '../customer/rolling.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../penalties/bill.dart';
import '../penalties/meter.dart';
import '../penalties/rules_sheet.dart' show stopRuleOf;
import '../pressable.dart';
import '../rows.dart';
import '../safety/help.dart';
import '../sheet.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../ticket.dart';
import '../writing/news_card.dart';
import '../writing/write_button.dart';
import 'money/calculation.dart' show ThinLine;
import 'money/stays.dart';
import 'money/words.dart';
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
            if (ride.isLateAt(session.now))
              LineComes(
                key: const ValueKey('late'),
                child: Notice(
                  kind: NoticeKind.warning,
                  text: texts.youAreLate(syrianTime(ride.promisedAt!), ride.name),
                ),
              ),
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

/// What the captain chose at a door where nobody came.
enum _Leaving { goes, calls, waits }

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
    final session = widget.session;
    final name = widget.ride.name;
    final what = await _ask<_Leaving>(
      context,
      session,
      title: texts.didNameNotCome(name),
      children: (context) {
        final ride = session.ride ?? widget.ride;
        void close(_Leaving what) => Navigator.of(context).pop(what);
        return [
          EverySecond(
            builder: (context) {
              final left = _leftToWait;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.close,
                children: [
                  for (final text in _whatFollows(texts, ride, isEarly: left > Duration.zero)) Say(text),
                  Button(
                    text: texts.nobodyCameGo,
                    missing: left > Duration.zero ? texts.leftToWait(clockOf(left)) : null,
                    onPress: () => close(_Leaving.goes),
                  ),
                ],
              );
            },
          ),
          if (session.writing.ride.isOpen)
            Button(text: texts.callName(name), kind: ButtonKind.call, onPress: () => close(_Leaving.calls)),
          Button(text: texts.iWait, kind: ButtonKind.quiet, onPress: () => close(_Leaving.waits)),
        ];
      },
    );
    if (!mounted) return;
    if (what == _Leaving.calls) widget.onCall();
    if (what == _Leaving.goes) await session.sayNobodyCame();
  }

  Duration get _leftToWait => widget.ride.noShowAt?.difference(widget.session.now) ?? Duration.zero;

  /// What leaving brings and what waiting brings, as far as the phone knows it. The server has the last word.
  List<String> _whatFollows(Texts texts, CaptainRide ride, {required bool isEarly}) {
    final session = widget.session;
    final terms = ride.terms;
    if (isEarly) {
      return [texts.waitFirst(texts.minutes(terms?.freeMinutes ?? session.noShowMinutes))];
    }
    final cost = ride.waitingAt(session.now);
    return [
      if (terms == null)
        texts.leaveWithoutPenalty
      else if (session.isOffline || session.waitsFor(ride))
        '${texts.leaveWithoutPenalty} ${texts.penaltyWhenOnline}'
      else if (ride.isLateAt(session.now))
        '${texts.leaveWithoutPenalty} ${texts.noPenaltyLateThere}'
      else if (ride.waiting?.since == null || session.isTooFarFrom(ride.from))
        '${texts.leaveWithoutPenalty} ${texts.noPenaltyPlace}'
      else
        texts.weRecordPenalty(amount(terms.penalty), ride.name),
      if (cost > 0) texts.ifHeComesNow(amount(cost)) else if (ride.waiting?.since != null) texts.ifHeComes,
    ];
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
    final (terms, counts) = (ride.terms, ride.waiting?.since);
    final hasNoMeter = terms != null && counts == null;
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
          one(
            EverySecond(
              builder: (context) => _leftToWait > Duration.zero
                  ? _Link(texts.nameDidNotCome(ride.name), onPress: () => unawaited(_nobodyCame()))
                  : Button(
                      text: texts.nobodyCameGo,
                      kind: ButtonKind.secondary,
                      onPress: () => unawaited(_nobodyCame()),
                    ),
            ),
          ),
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
              child: Notice(
                kind: NoticeKind.offline,
                text: [
                  texts.typeAndGo,
                  if (hasNoMeter && session.waitsFor(ride)) texts.noChargeOffline,
                ].join(' '),
              ),
            ),
          if (hasNoMeter && !session.waitsFor(ride))
            LineComes(
              key: const ValueKey('no charge'),
              child: Notice(kind: NoticeKind.information, text: texts.noChargeUnsure),
            ),
          ..._troubles(context, session),
          if (session.hasNewDestination) _NewDestination(session: session, ride: ride, hasButton: true),
          // With large text what went wrong stands where it is seen without scrolling.
          if (isLarge) one(title),
          if (terms != null && counts != null)
            one(
              EverySecond(
                builder: (context) => WaitingMeter(
                  terms: terms,
                  since: counts,
                  now: session.now,
                  name: ride.name,
                  isCustomer: false,
                ),
              ),
            ),
          one(
            PaperCard(
              child: Who(
                name: ride.name,
                end: session.writing.ride.isOpen
                    ? WriteButton(isSmall: true, isOnCard: true, onPress: widget.onTalk)
                    : null,
                more: counts != null
                    ? Text(placeText(texts, ride.from))
                    : EverySecond(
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
    final rule = stopRuleOf(texts, session.ride?.terms, session.ride?.way ?? RideWay.azaz);
    final whatTheyPay = rule == null ? texts.wantsOutWhat : '${rule.lines}\n${texts.wantsOutRoad}';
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
          Say(rule == null ? '${texts.wantsOut}: $whatTheyPay.' : '${texts.wantsOut}:\n$whatTheyPay'),
          Say('${texts.carBrokeHere}: ${texts.carBrokeHereWhat}.'),
        ] else ...[
          LineRow(
            icon: LookIcons.man,
            isAlone: true,
            title: texts.wantsOut,
            text: whatTheyPay,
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
            if (ride.bill.waiting > 0) Say(texts.ofItWaiting(amount(ride.bill.waiting)), isCentred: true),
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
                  if (ride.cash != ride.price)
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
    final texts = Texts.of(context);
    // The one thing that is likely needs no typing: for the ride, and nothing for anybody else (MON-21).
    final Bill(:penalties, :forRide) = ride.bill;
    if (penalties > 0) {
      final isPriceAlone = await showSheet<bool>(
        context,
        title: texts.howMuch,
        children: (context) => [
          Group(
            children: [
              LineRow(
                icon: LookIcons.cash,
                title: forRide == 0 ? texts.onlyNothing : texts.onlyThePrice(amount(forRide)),
                text: texts.onlyThePriceWhat(ride.name),
                onPress: () => Navigator.of(context).pop(true),
              ),
              LineRow(
                icon: LookIcons.price,
                title: texts.anotherAmount,
                text: texts.anotherAmountWhat,
                onPress: () => Navigator.of(context).pop(false),
              ),
            ],
          ),
        ],
      );
      if (isPriceAlone == null || !context.mounted) return;
      if (isPriceAlone) return session.finish(forRide);
    }
    final written = await showSheet<int>(
      context,
      title: texts.howMuch,
      children: (context) => [_OtherAmount(price: ride.cash)],
    );
    if (written != null && context.mounted) await session.finish(written);
  }

  /// What is in the hand, what happens to the balance, and what stays, so that everything can be worked out again
  /// (INV-4).
  List<Widget> _slip(Texts texts) {
    final bill = ride.bill;
    final whole = bill.price + bill.waiting;
    final its = ride.commission;
    // What we take for a price that only this phone has worked out is known when it has arrived.
    final isKnown = its != null && !session.waitsFor(ride);
    return [
      if (!bill.isPriceAlone) ...[
        _PartOfSlip(texts.inYourHand),
        NameAndValue(texts.lockedPrice, amount(bill.price)),
        if (bill.waiting > 0) NameAndValue(texts.waitingWord, plus(bill.waiting)),
        if (bill.discount > 0) NameAndValue(texts.discountOfCustomer, minus(bill.discount)),
        if (bill.moved > 0) NameAndValue(texts.penaltyOfOther, plus(bill.moved)),
        if (bill.own > 0) NameAndValue(texts.ownPenalty, plus(bill.own)),
        if (bill.discount > 0 || bill.moved > 0 || isKnown) _PartOfSlip(texts.inYourBalance),
        if (bill.discount > 0) NameAndValue(texts.discountToBalance, plus(bill.discount)),
        if (bill.moved > 0) NameAndValue(texts.weMovePenalty, minus(bill.moved)),
      ],
      if (isKnown) ...[
        NameAndValue(
          bill.discount > 0 && bill.waiting == 0 && bill.penalties == 0
              ? texts.commissionOfWhole
              : texts.ourCommissionFrom(amount(whole)),
          commissionWords(texts, its),
        ),
        const ThinLine(),
        NameAndValue(texts.staysForYou, signed(whole + bill.own - its.amount), isLarge: true),
      ] else if (its != null && !bill.isPriceAlone)
        Say(texts.commissionComesLater),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ink = LookColours.day.onBrand;
    final isBusy = session.acting == 'finish' || session.acting == 'stop';
    final isLarge = hasLargeText(context);
    final canGoBack = !ride.isStopped && !isBusy;
    final back = _Link(texts.notThereYet, onPress: session.goBackToWay);
    final roadRule = ride.isStopped ? stopRuleOf(texts, ride.terms, ride.way) : null;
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
            if (ride.isStopped)
              one(
                Text(
                  roadRule == null ? texts.gotOutEarly : texts.gotOutOnTheRoad,
                  style: LookType.strong.copyWith(color: ink),
                ),
              ),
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
            if (_slip(texts) case final rows when rows.isNotEmpty) one(BlankTicket(children: rows)),
            // Under the amount, for a customer who asks where it comes from.
            if (roadRule != null) one(Text(roadRule.lines, style: LookType.small.copyWith(color: ink))),
            // The amount has to be seen whole beside the buttons that say it was received.
            if (canGoBack && isLarge) back,
          ],
        ),
      ),
    );
  }
}

class _PartOfSlip extends StatelessWidget {
  const _PartOfSlip(this.name);
  final String name;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(name, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
  );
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
