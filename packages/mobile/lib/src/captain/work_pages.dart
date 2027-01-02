import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../app.dart' show MobileApp;
import '../arrive.dart';
import '../button.dart';
import '../cases/on_home.dart';
import '../customer/cars.dart';
import '../customer/city_map.dart';
import '../customer/map_scene.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show CarType, RideWay;
import '../customer/rolling.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../penalties/bill.dart';
import '../penalties/on_home.dart';
import '../pressable.dart';
import '../rating/stars.dart';
import '../safety/help.dart';
import '../sign_in/city.dart';
import '../theme.dart';
import 'joining/papers.dart' show PaperKind;
import 'money/balance_page.dart';
import 'money/pieces.dart';
import 'money/stays.dart';
import 'money/words.dart';
import 'pieces.dart';
import 'session.dart';
import 'work.dart';
import 'working/pieces.dart';

/// Off work: no orders, and nobody knows where the captain is.
class OffPage extends StatefulWidget {
  const OffPage({
    required this.session,
    required this.after,
    required this.onRides,
    required this.onCar,
    required this.onReady,
    required this.onBalance,
    required this.onPhotograph,
    required this.onHelp,
    required this.onCase,
    required this.onPenalty,
    super.key,
  });
  final CaptainSession session;

  /// To a complaint that waits for the captain, or that was decided.
  final ValueChanged<String> onCase;

  /// To a penalty that we ask this captain about.
  final ValueChanged<String> onPenalty;

  final Duration after;
  final VoidCallback onRides;
  final VoidCallback onCar;
  final VoidCallback onReady;
  final VoidCallback onBalance;

  final VoidCallback onHelp;

  /// The newer one of a paper that ends.
  final ValueChanged<PaperKind> onPhotograph;

  @override
  State<OffPage> createState() => _OffPageState();
}

class _OffPageState extends State<OffPage> {
  final _world = PassingWorld();

  @override
  void dispose() {
    _world.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final session = widget.session;
    final shape = isLowScreen(context) ? CityShape.low : CityShape.small;
    final top = MediaQuery.paddingOf(context).top;
    final car = session.car;
    final (:received, :stays, :count) = session.today();
    final allowed = session.allowed;
    final standing = session.purse.standing;
    final isStopped = standing?.isPaused ?? false;
    void turnOn() => unawaited(session.allow('location'));
    final (String text, String action, VoidCallback press)? notice = !session.canWork
        ? (texts.locationOff, texts.turnOnLocation, turnOn)
        : !allowed.notifications
        ? (texts.mayNotRing, texts.prepareIt, widget.onReady)
        : allowed.location != 'always'
        ? (texts.mayNotFind, texts.prepareIt, widget.onReady)
        : !allowed.battery
        ? (texts.mayStop, texts.prepareIt, widget.onReady)
        : null;
    return Arriving(
      after: widget.after > Duration.zero ? widget.after : waitOf(context),
      builder: (context, one) => MapPage(
        // The city takes the place of the map, and stands still: nobody drives.
        share: 0,
        least: shape.height + top,
        isTab: true,
        map: TickerMode(
          enabled: false,
          child: City(app: MobileApp.captain, shape: shape, world: _world, inset: top),
        ),
        onMap: [
          PositionedDirectional(
            top: 14 + top,
            end: 16,
            child: HelpButton(session, onPress: widget.onHelp),
          ),
        ],
        children: [
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: isStopped
                  ? [
                      PageTitle(texts.ordersStopped),
                      Say(texts.stoppedOffWork(signed(session.purse.money!.balance))),
                    ]
                  : [PageTitle(texts.offWork), Say(texts.offWorkWhat)],
            ),
          ),
          if (switch (session.kept.account.news) {
                'back' => (NoticeKind.success, texts.backAtWork),
                'car_busy' => (NoticeKind.warning, texts.newCarBusy),
                _ => null,
              }
              case (final kind, final text)?)
            LineComes(
              key: ValueKey(text),
              child: Notice(kind: kind, text: text),
            ),
          ...casesOnHome(context, session, onCase: widget.onCase),
          ...penaltiesOnHome(context, session, onOne: widget.onPenalty, onAll: widget.onBalance),
          if (session.purse.aside != null) WaitingLine(session),
          if (session.office.papers.any((one) => one.isSaid))
            PaperNotices(office: session.office, onPhotograph: widget.onPhotograph),
          if (notice case (final text, final action, final press)?)
            LineComes(
              key: ValueKey(text),
              child: Notice(kind: NoticeKind.warning, text: text, action: (text: action, onPress: press)),
            ),
          if (session.trouble case final trouble? when !session.isOffline)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failureText(texts, trouble)),
            ),
          one(
            isStopped
                ? Button(text: texts.howToTopUp, onPress: () => unawaited(showWhereToPay(context, session)))
                : Button(
                    text: texts.startWork,
                    busy: session.isStartingWork,
                    offline: session.isOffline,
                    missing: session.canWork ? null : texts.turnOnLocationFirst,
                    onPress: () => unawaited(session.startWork()),
                  ),
          ),
          if (session.purse.money case final money?)
            one(
              LineRow(
                icon: (standing?.isPoor ?? false) ? LookIcons.warning : LookIcons.wallet,
                isWarning: standing?.isPoor ?? false,
                title: standing != null && standing.isFree
                    ? standing.freeWords(texts)
                    // With the largest text it is wider than the line: then it breaks here, and not inside the currency.
                    : texts.balanceIs(signed(money.balance).replaceAll('\u00a0', ' ')),
                text: switch (standing) {
                  null => texts.everyInAndOut,
                  final it when it.isFree => texts.weTakeNothing,
                  final it when it.isPaused => texts.everyInAndOut,
                  final it when it.isBelowZero => it.ordersUntil(texts),
                  final it => it.lasts(texts),
                },
                isAlone: true,
                onPress: widget.onBalance,
              ),
            ),
          one(
            Today(
              received: received,
              stays: standing == null ? null : stays,
              count: count,
              onPress: widget.onRides,
            ),
          ),
          if (car != null)
            one(
              Pressable(
                label: [
                  texts.carAndColour(car.model, carWord(texts, CarType.of(car.vehicleType.toJson()))),
                  texts.plateIs(ltr(car.plate)),
                ].join(texts.comma),
                onPress: widget.onCar,
                isWide: true,
                corners: const BorderRadius.all(LookCorner.card),
                child: PaperCard(
                  child: Row(
                    spacing: LookSpace.close,
                    children: [
                      if (!hasLargeText(context)) CarSide(CarType.of(car.vehicleType.toJson()), width: 92),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              texts.carAndColour(
                                car.model,
                                carWord(texts, CarType.of(car.vehicleType.toJson())),
                              ),
                              style: LookType.strong.copyWith(color: colours.ink),
                            ),
                            Text(
                              texts.plateIs(ltr(car.plate)),
                              style: LookType.small.copyWith(color: colours.soft),
                            ),
                          ],
                        ),
                      ),
                      const Onward(),
                    ],
                  ),
                ),
              ),
            ),
          one(Text(texts.followedAtWork, style: LookType.small.copyWith(color: colours.soft))),
        ],
      ),
    );
  }
}

/// How much of the map its two pills need, with the edge of the paper that lies over it.
double _pillsEnd(BuildContext context) {
  final line = MediaQuery.textScalerOf(context).scale(LookType.strong.fontSize!) * LookType.strong.height!;
  return MediaQuery.paddingOf(context).top +
      14 +
      2 * max(LookSize.touch, line + 8) +
      3 * LookSpace.tight +
      26;
}

/// At work, until the next order comes.
class IdlePage extends StatelessWidget {
  const IdlePage({
    required this.session,
    required this.onRides,
    required this.onBalance,
    required this.onCase,
    required this.onPenalty,
    required this.onPhotograph,
    required this.onHelp,
    super.key,
  });
  final CaptainSession session;

  /// To a complaint that waits for the captain, or that was decided.
  final ValueChanged<String> onCase;

  /// To a penalty that we ask this captain about.
  final ValueChanged<String> onPenalty;
  final VoidCallback onHelp;
  final VoidCallback onBalance;
  final VoidCallback onRides;
  final ValueChanged<PaperKind> onPhotograph;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final here = session.here;
    final knows = session.canWork;
    final works = knows && !session.isOffline;
    final (:received, :stays, :count) = session.today();
    final said = wordOf(texts, session.said);
    final isLow = isLowScreen(context);
    final hasPaper = session.office.papers.any((one) => one.isSaid);
    final cases = [
      ...casesOnHome(context, session, onCase: onCase),
      ...penaltiesOnHome(context, session, onOne: onPenalty, onAll: onBalance),
    ];
    final asks = session.purse.aside != null;
    final standing = session.purse.standing;
    final isStopped = standing?.isPaused ?? false;
    final isPoor = standing?.isPoor ?? false;
    final hasNotice = said != null || !works || hasPaper || asks || isPoor || cases.isNotEmpty;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => MapPage(
        share: isLow
            ? (hasNotice ? .22 : .32)
            : hasNotice
            ? .37
            : .46,
        // The two pills stay free of the paper.
        least: session.purse.money == null ? 120 : _pillsEnd(context),
        isTab: true,
        map: CityMap(
          MapScene(
            view: here == null
                ? [
                    for (final place in session.places.all.take(8))
                      (longitude: place.longitude.toDouble(), latitude: place.latitude.toDouble()),
                  ]
                : [here],
            me: knows ? here : null,
            names: here == null ? const [] : session.places.namesNear(here),
          ),
          hasPulse: works && !isStopped && here != null,
          creditAbove: 29,
        ),
        onMap: [
          PositionedDirectional(
            top: 14 + MediaQuery.paddingOf(context).top,
            start: 16,
            end: 16 + HelpButton.room,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: LookSpace.tight,
              children: [
                _Status(
                  !knows
                      ? texts.unknownPlace
                      : session.isOffline
                      ? texts.offline
                      : isStopped
                      ? texts.ordersStand
                      : texts.atWork,
                  isOn: works && !isStopped,
                ),
                if (session.purse.money case final money?) BalancePill(money, onPress: onBalance),
              ],
            ),
          ),
          PositionedDirectional(
            top: 14 + MediaQuery.paddingOf(context).top,
            end: 16,
            child: HelpButton(session, onPress: onHelp),
          ),
        ],
        children: [
          ...cases,
          if (asks) WaitingLine(session),
          if (said != null)
            LineComes(
              key: ValueKey(said),
              child: Notice(kind: NoticeKind.information, text: said),
            ),
          if (session.trouble case final trouble? when !session.isOffline)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failureText(texts, trouble)),
            ),
          if (!knows)
            LineComes(
              key: const ValueKey('location'),
              child: Notice(
                kind: NoticeKind.warning,
                text: texts.locationOffAtWork,
                action: (text: texts.turnOnLocation, onPress: () => unawaited(session.allow('location'))),
              ),
            )
          else if (session.isOffline)
            LineComes(
              key: const ValueKey('offline'),
              child: Notice(kind: NoticeKind.offline, text: texts.backToWorkAlone),
            )
          else if (standing != null && isStopped) ...[
            LineComes(
              key: const ValueKey('stopped'),
              child: Semantics(
                liveRegion: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    PageTitle(texts.ordersStopped),
                    Say(texts.stoppedAtWork(signed(session.purse.money!.balance))),
                  ],
                ),
              ),
            ),
            Button(text: texts.howToTopUp, onPress: () => unawaited(showWhereToPay(context, session))),
          ] else if (standing != null && isPoor) ...[
            LineComes(
              key: ValueKey(standing.state),
              child: Notice(
                kind: NoticeKind.warning,
                text: standing.isBelowZero
                    ? texts.belowZeroWarning(signed(-standing.margin))
                    : texts.yourBalance(standing.lasts(texts)),
                action: (text: texts.howToTopUp, onPress: () => unawaited(showWhereToPay(context, session))),
              ),
            ),
            // Nothing drives beside a warning.
            Say(session.isPlaceOld ? texts.findingPlace : texts.waitForNext, isCentred: true),
          ] else
            one(Waiting(session.isPlaceOld ? texts.findingPlace : texts.waitForNext)),
          if (hasPaper) PaperNotices(office: session.office, onPhotograph: onPhotograph),
          one(
            Today(received: received, stays: standing == null ? null : stays, count: count, onPress: onRides),
          ),
          one(Button(text: texts.stopWork, kind: ButtonKind.secondary, onPress: session.stopWork)),
        ],
      ),
    );
  }
}

/// Whether orders come, on the map. The words say it, and the dot only repeats it.
class _Status extends StatelessWidget {
  const _Status(this.text, {required this.isOn});
  final String text;
  final bool isOn;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      constraints: const BoxConstraints(minHeight: 46),
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 4),
      decoration: BoxDecoration(
        color: LookColours.day.onBrand,
        borderRadius: const BorderRadius.all(LookCorner.full),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 9,
        children: [
          Container(
            width: 12,
            height: 12,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: isOn ? LookColours.day.brand : null,
              border: isOn ? null : Border.all(color: LookColours.day.onDark, width: 2.5),
            ),
          ),
          // On one line, beside the button of emergencies, or the pill below would lie over what the map owes its makers.
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                text,
                maxLines: 1,
                style: LookType.label.copyWith(
                  color: LookColours.day.onDark,
                  fontWeight: LookType.strong.fontWeight,
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Of a price that a discount takes something off: what comes into the hand, and what the team adds to the balance.
class CashAndBalance extends StatelessWidget {
  const CashAndBalance(this.its, {super.key});
  final Bill its;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isLarge = hasLargeText(context);
    Widget part(String name, int sum) => MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: LookType.driving.copyWith(color: colours.ink, height: 1.35)),
          Text(amount(sum), style: LookType.cardTitle.copyWith(color: colours.ink)),
        ],
      ),
    );
    final (cash, balance) = (part(texts.youTakeCash, its.due), part(texts.weAddToBalance, its.discount));
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: LookSpace.close),
      decoration: BoxDecoration(
        color: colours.goodGround,
        borderRadius: const BorderRadius.all(LookCorner.choice),
      ),
      child: isLarge
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.tight,
              children: [cash, balance],
            )
          : Row(
              spacing: LookSpace.close,
              children: [
                Expanded(child: cash),
                ExcludeSemantics(
                  child: Text('+', style: LookType.cardTitle.copyWith(color: colours.ink)),
                ),
                Expanded(child: balance),
              ],
            ),
    );
  }
}

/// An order that three captains are asked for: where, how far, how much, and two answers.
class OfferPage extends StatelessWidget {
  const OfferPage({required this.session, required this.offer, super.key});
  final CaptainSession session;
  final Offer offer;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isLow = isLowScreen(context);
    final isLarge = hasLargeText(context);
    final here = session.here;
    final bill = offer.bill;
    final stays = switch (offer.commission) {
      null => null,
      // Cash that was owed to this captain stays theirs too.
      final its => WhatStays(price: offer.price + bill.own, its: its, standing: session.purse.standing),
    };
    final free = Text(
      texts.refusingIsFree,
      textAlign: TextAlign.center,
      style: LookType.small.copyWith(color: colours.soft),
    );
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        gap: isLow ? LookSpace.tight : LookSpace.close,
        foot: [
          if (session.cancelledBefore case final ride?)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: texts.nameCancelled(ride.name)),
            ),
          if (session.trouble != null)
            LineComes(
              child: Notice(
                kind: session.isOffline ? NoticeKind.offline : NoticeKind.warning,
                text: texts.acceptDidNotArrive,
              ),
            ),
          Button(
            text: session.isAccepting ? texts.checkingFirst : texts.acceptRide,
            busy: session.isAccepting,
            onPress: () => unawaited(session.accept()),
          ),
          Button(
            text: texts.noThanks,
            kind: ButtonKind.secondary,
            onPress: () => unawaited(session.refuse()),
          ),
          if (!isLow && !isLarge) free,
        ],
        children: [
          one(
            Row(
              spacing: LookSpace.close,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Semantics(
                        header: true,
                        liveRegion: true,
                        child: Text(
                          orderWord(texts, offer.way),
                          style: LookType.captain.copyWith(color: colours.ink),
                        ),
                      ),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Rolling(
                          bill.penalties > 0 ? bill.due : offer.price,
                          style: (isLow ? LookType.orderPriceLow : LookType.orderPrice).copyWith(
                            color: colours.ink,
                          ),
                          // With a discount the two parts of it stand below.
                          end: bill.penalties > 0 || bill.discount == 0
                              ? texts.inCashShort(currency)
                              : currency,
                          endStyle: LookType.strong.copyWith(color: colours.ink),
                        ),
                      ),
                      if (stays != null && bill.penalties == 0) stays,
                    ],
                  ),
                ),
                Ring(session: session, offer: offer, stands: session.isAccepting),
              ],
            ),
          ),
          // Across the whole page, because beside the ring these words break.
          for (final words in [
            if (bill.moved > 0) texts.withPenalty(amount(bill.moved)),
            if (bill.own > 0) texts.withOwnPenalty(amount(bill.own)),
          ])
            one(Text(words, style: LookType.driving.copyWith(color: colours.ink, height: 1.35))),
          // What is in the large sum comes first, and then what stays of it.
          if (stays != null && bill.penalties > 0) one(stays),
          if (bill.discount > 0) one(CashAndBalance(bill)),
          // Large letters need the room: where it goes comes before its picture.
          if (!isLarge)
            one(
              ClipRRect(
                borderRadius: const BorderRadius.all(LookCorner.journey),
                child: SizedBox(
                  height: isLow ? 84 : 150,
                  child: CityMap(
                    MapScene(
                      view: [?here, offer.from.spot, offer.to.spot, ...offer.line],
                      room: EdgeInsets.all(isLow ? 22 : 36),
                      mayLie: offer.way != RideWay.azaz,
                      me: here,
                      start: offer.from.spot,
                      end: offer.to.spot,
                      route: offer.line,
                      drawsRoute: true,
                      names: session.places.namesNear(offer.to.spot),
                    ),
                  ),
                ),
              ),
            ),
          one(
            JourneyFrame(
              from: EndOfOffer(
                place: offer.from,
                how: texts.awayAndLong(
                  farText(texts, offer.metresToPickup),
                  texts.minutes(offer.minutesToPickup),
                ),
              ),
              to: EndOfOffer(
                place: offer.to,
                how: texts.rideFar(farText(texts, offer.metres), texts.minutes(offer.minutes)),
              ),
            ),
          ),
          one(
            PaperCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  Who(
                    name: offer.name,
                    title: NameAndAverage(offer.name, offer.rating),
                    more: Text(texts.ridesWithUs(offer.customerRides)),
                  ),
                  if (offer.note case final note?) NoteOfCustomer(note),
                ],
              ),
            ),
          ),
          if (isLow || isLarge) free,
        ],
      ),
    );
  }
}

/// Another captain was first. It leaves by itself.
class LatePage extends StatefulWidget {
  const LatePage({required this.onDone, super.key});
  final VoidCallback onDone;

  @override
  State<LatePage> createState() => _LatePageState();
}

class _LatePageState extends State<LatePage> {
  late final Timer _leaves;

  @override
  void initState() {
    super.initState();
    _leaves = Timer(LookMotion.readsLate, widget.onDone);
  }

  @override
  void dispose() {
    _leaves.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return PaperPage(
      isMiddle: true,
      foot: [Button(text: texts.done, kind: ButtonKind.secondary, onPress: widget.onDone)],
      children: [
        InTheMiddle(
          picture: const CarSide(CarType.taxi, width: 180),
          title: texts.someoneFirst,
          text: texts.someoneFirstWhat,
        ),
      ],
    );
  }
}
