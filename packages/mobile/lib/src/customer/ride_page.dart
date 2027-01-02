import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../calls/call_button.dart';
import '../captain/pieces.dart' show EverySecond;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../penalties/bill.dart';
import '../penalties/meter.dart';
import '../pressable.dart';
import '../rating/stars.dart';
import '../safety/help.dart';
import '../safety/share.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../ticket.dart';
import '../writing/lost_notice.dart';
import '../writing/news_card.dart';
import 'city_map.dart';
import 'map_scene.dart';
import 'pieces.dart';
import 'places.dart';
import 'ride.dart';
import 'session.dart';
import 'turning.dart';

/// Yellow by day and by night, with dark signs of the phone above it.
class YellowPage extends StatelessWidget {
  const YellowPage({required this.child, super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: systemBarsOf(context).copyWith(
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
      systemNavigationBarColor: LookColours.day.brand,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
    child: ColoredBox(color: LookColours.day.brand, child: child),
  );
}

/// The captain typed a wrong code without internet (RIDE-28). It is asked also after the ride has ended.
class InHisCar extends StatefulWidget {
  const InHisCar(this.session, {this.yes = ButtonKind.onBrand, this.onSaid, super.key});
  final CustomerSession session;

  /// How the first button looks where this stands.
  final ButtonKind yes;

  /// The answer is with the server.
  final ValueChanged<bool>? onSaid;

  @override
  State<InHisCar> createState() => _InHisCarState();
}

class _InHisCarState extends State<InHisCar> {
  final _answer = Intention();
  bool? _answering;
  Failed<Object?>? _failure;

  Future<void> _say({required bool isIn}) async {
    if (_answering != null) return;
    setState(() {
      _answering = isIn;
      _failure = null;
    });
    final onSaid = widget.onSaid;
    final answer = await widget.session.sayInHisCar(isIn: isIn, key: _answer.keyFor('$isIn'));
    if (answer is Got) onSaid?.call(isIn);
    if (!mounted) return;
    setState(() {
      _answering = null;
      _failure = answer is Failed<CustomerRide> ? answer : null;
    });
    if (answer is Got) _answer.end();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        LineComes(
          child: Notice(kind: NoticeKind.error, text: texts.wrongCodeTyped),
        ),
        if (_failure case final failure?) Notice(kind: NoticeKind.warning, text: failureText(texts, failure)),
        Button(
          text: texts.yesInHisCar,
          kind: widget.yes,
          busy: _answering ?? false,
          onPress: () => _say(isIn: true),
        ),
        Button(
          text: texts.notInHisCar,
          kind: ButtonKind.danger,
          busy: _answering == false,
          onPress: () => _say(isIn: false),
        ),
      ],
    );
  }
}

/// An order that is on its way to us, or a captain who is looked for.
class SearchingPage extends StatelessWidget {
  const SearchingPage({
    required this.session,
    required this.from,
    required this.to,
    required this.type,
    required this.price,
    required this.ride,
    required this.onBack,
    required this.onCancel,
    required this.onGiveUp,
    super.key,
  });

  final CustomerSession session;
  final Place from;
  final Place to;
  final CarType type;
  final int price;

  /// Null while nobody knows whether the order arrived.
  final CustomerRide? ride;
  final VoidCallback onBack;
  final VoidCallback onCancel;
  final VoidCallback onGiveUp;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ride = this.ride;
    final isUnsure = ride == null && session.isUnsure;
    final ends = ride?.searchEndsAt;
    final isLate = ends != null && ends.difference(session.now) < const Duration(seconds: 60);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => MapPage(
        share: .31,
        onBack: onBack,
        map: CityMap(
          MapScene(view: [from.spot], start: from.spot, names: session.places.namesNear(from.spot)),
          hasPulse: !isUnsure,
          creditAbove: 29,
        ),
        foot: [
          if (isUnsure) Button(text: texts.goOnTrying, onPress: session.goOnSending),
          Button(
            text: texts.cancelOrder,
            kind: ButtonKind.danger,
            offline: ride != null && session.isOffline,
            onPress: ride == null ? onGiveUp : onCancel,
          ),
        ],
        children: [
          if (isUnsure)
            LineComes(
              key: const ValueKey('unsure'),
              child: Notice(kind: NoticeKind.warning, text: texts.doNotKnowOrder),
            )
          else
            one(
              Waiting(
                ride == null
                    ? texts.orderOnItsWay
                    : isLate
                    ? texts.askingFurther
                    : texts.askingNearest(session.kept.home?.captainsPerRound ?? 3),
                more: switch (ride?.searchLasts) {
                  _ when ride == null => null,
                  // To Aleppo everybody has longer to decide.
                  final its? when its > const Duration(seconds: 100) => texts.answerWithin(
                    texts.minutes((its.inSeconds / 60).ceil()),
                  ),
                  _ => texts.answerSoon,
                },
              ),
            ),
          if (ride?.wasWithdrawn ?? false)
            LineComes(
              child: Notice(
                kind: NoticeKind.information,
                text: session.kept.withdrew == null
                    ? texts.withdrewNoName
                    : texts.withdrew(session.kept.withdrew!),
              ),
            ),
          if (LostNotice.isDue(session.writing.ride)) LostNotice(session.writing.ride),
          if (session.hadRideAlready)
            LineComes(
              child: Notice(kind: NoticeKind.information, text: texts.rideAlready),
            ),
          if (session.isOffline && !isUnsure)
            LineComes(
              child: Notice(
                kind: NoticeKind.offline,
                text: ride == null ? texts.orderOffline : texts.searchingOffline,
              ),
            ),
          one(
            JourneyCard(
              from: startText(texts, from, here: session.here),
              to: placeText(texts, to),
              moves: !isUnsure,
            ),
          ),
          one(CarSummary(type: type, text: texts.cashToCaptain, price: price)),
        ],
      ),
    );
  }
}

/// The ticket of a ride that is on: who comes, how to know the car, the code and the locked price.
class RidePage extends StatefulWidget {
  const RidePage({
    required this.session,
    required this.ride,
    required this.said,
    required this.onBack,
    required this.onCancel,
    required this.onDestination,
    required this.onTalk,
    required this.onCall,
    required this.onHelp,
    super.key,
  });

  final CustomerSession session;
  final CustomerRide ride;

  /// What just changed, such as the destination.
  final String? said;
  final VoidCallback onBack;
  final VoidCallback onCancel;
  final VoidCallback onDestination;

  /// To what the captain and the customer write to each other.
  final VoidCallback onTalk;

  /// Rings at the captain.
  final VoidCallback onCall;
  final VoidCallback onHelp;

  @override
  State<RidePage> createState() => _RidePageState();
}

class _RidePageState extends State<RidePage> {
  /// The photo of the captain, for as long as the page is open.
  Uint8List? _photo;
  String? _photoOf;

  @override
  void initState() {
    super.initState();
    unawaited(_askPhoto());
  }

  @override
  void didUpdateWidget(RidePage old) {
    super.didUpdateWidget(old);
    unawaited(_askPhoto());
    if (old.ride.stage != widget.ride.stage) unawaited(HapticFeedback.mediumImpact());
  }

  Future<void> _askPhoto() async {
    final ride = widget.ride;
    final who = '${ride.id} ${ride.captain?.plate}';
    if (!(ride.captain?.hasPhoto ?? false) || _photoOf == who || widget.session.isOffline) return;
    _photoOf = who;
    final answer = await widget.session.api.captainPhoto(ride.id);
    if (!mounted || _photoOf != who) return;
    switch (answer) {
      case Got(:final value):
        setState(() => _photo = Uint8List.fromList(value));
      case NotReachable():
        _photoOf = null;
      case Failed():
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final RidePage(:session, :ride) = widget;
    final captain = ride.captain;
    final isComing = ride.stage == RideStage.accepted;
    final isHere = ride.stage == RideStage.arrived;
    final age = captain?.positionAt == null ? null : session.now.difference(captain!.positionAt!);
    final isOld = !isHere && age != null && age >= const Duration(minutes: 1);
    // A number of minutes from a while ago would be a promise that nobody made.
    final minutes = isOld ? null : captain?.minutes;
    final isLate = isComing && captain != null && ride.promisedAt != null && ride.isTooLate(session.now);
    final hasMeter = ride.waiting?.since != null && ride.terms != null;
    final (title, text) = isHere
        ? (texts.captainHere, texts.lookForPlate)
        : isLate
        ? (
            texts.nameIsLate(captain.firstName),
            minutes == null
                ? texts.lateWas(syrianTime(ride.promisedAt!))
                : texts.lateAndComes(
                    syrianTime(ride.promisedAt!),
                    syrianTime(session.now.add(Duration(minutes: max(1, minutes)))),
                  ),
          )
        : isComing
        ? (
            minutes == null ? texts.comesSoon : texts.arrivesIn(texts.minutes(max(1, minutes))),
            ride.from.name == null ? texts.meetsYouPin : texts.meetsYou(ride.from.name!),
          )
        : (
            minutes == null ? texts.onTheWay : texts.youArriveIn(texts.minutes(max(1, minutes))),
            texts.toPlace(placeText(texts, ride.to)),
          );
    final goesOn = isComing ? texts.stillComing : texts.rideGoesOn;
    final where = isOld ? '${texts.positionAgo(texts.minutes(age.inMinutes))} $goesOn' : goesOn;
    final ink = LookColours.day.onBrand;
    // Where a cancellation has its price, it stands in the ticket beside it.
    final button = ride.cancelling != null && (isComing || isHere)
        ? null
        : isComing || isHere
        ? Button(text: texts.cancelRide, kind: ButtonKind.danger, onPress: widget.onCancel)
        : ride.stage == RideStage.inProgress && !ride.asksWhetherInHisCar
        ? Button(
            text: texts.changeDestination,
            kind: ButtonKind.onBrand,
            offline: session.isOffline,
            onPress: widget.onDestination,
          )
        : null;
    final needsRoom = _needsRoom(context);
    final isPinned = _isPinned(context);
    // Large letters push the map out of the page, and this button with it. So it stands still beside what scrolls.
    final standsStill = hasLargeText(context) && !needsRoom;
    return YellowPage(
      child: Column(
        children: [
          Expanded(
            child: Stack(
              fit: StackFit.expand,
              children: [
                LayoutBuilder(
                  builder: (context, space) => SingleChildScrollView(
                    child: ConstrainedBox(
                      constraints: BoxConstraints(minHeight: space.maxHeight),
                      child: IntrinsicHeight(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(
                            14,
                            14 + MediaQuery.paddingOf(context).top,
                            14,
                            // The paper goes on under the stub.
                            isPinned ? 0 : 14,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            spacing: LookSpace.close,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                spacing: LookSpace.tight,
                                children: [
                                  Expanded(
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 6),
                                      child: LineComes(
                                        key: ValueKey('${ride.stage} $isLate'),
                                        child: Semantics(
                                          liveRegion: true,
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(title, style: LookType.pageTitle.copyWith(color: ink)),
                                              Text(
                                                text,
                                                style: LookType.text.copyWith(
                                                  color: LookColours.day.onBrandSoft,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  // The map, which has this button otherwise, gave its room to the code.
                                  if (needsRoom) HelpButton(session, onPress: widget.onHelp),
                                  if (standsStill) const SizedBox.square(dimension: HelpButton.size),
                                  BackPress(widget.onBack),
                                ],
                              ),
                              if (session.calls.missedAt != null)
                                MissedCall(session.calls, onCall: widget.onCall),
                              if (session.writing.ride.news case final news? when captain != null)
                                NewsCard(
                                  name: captain.firstName,
                                  count: news.count,
                                  text: news.text,
                                  isOnYellow: true,
                                  onOpen: widget.onTalk,
                                ),
                              if (session.hadRideAlready)
                                LineComes(
                                  child: Notice(kind: NoticeKind.information, text: texts.rideAlready),
                                ),
                              if (LostNotice.isDue(session.writing.ride)) LostNotice(session.writing.ride),
                              if (widget.said case final said?)
                                LineComes(
                                  key: ValueKey(said),
                                  child: Notice(kind: NoticeKind.information, text: said),
                                ),
                              if (session.isOffline)
                                LineComes(
                                  key: ValueKey('offline ${ride.stage}'),
                                  child: Notice(
                                    kind: NoticeKind.offline,
                                    text: isHere
                                        ? (hasMeter ? texts.waitsAndCounts : texts.codeWorksOffline)
                                        : where,
                                  ),
                                )
                              else if (isOld)
                                LineComes(
                                  key: const ValueKey('old'),
                                  child: Notice(
                                    kind: NoticeKind.warning,
                                    text: texts.positionLost(texts.minutes(age.inMinutes)),
                                  ),
                                ),
                              if (ride.asksWhetherInHisCar) InHisCar(session),
                              Expanded(child: _ticket(context, texts, captain, isOld: isOld)),
                              if (needsRoom) ?button,
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                if (standsStill)
                  PositionedDirectional(
                    top: 14 + MediaQuery.paddingOf(context).top,
                    end: 14 + LookSize.touch + LookSpace.tight,
                    child: HelpButton(session, onPress: widget.onHelp),
                  ),
              ],
            ),
          ),
          // Below what scrolls, so that nobody has to look for it.
          Padding(
            padding: EdgeInsets.fromLTRB(14, 0, 14, 14 + MediaQuery.paddingOf(context).bottom),
            child: isPinned ? _stub() : (needsRoom ? null : button),
          ),
        ],
      ),
    );
  }

  /// The captain waits for the code. With large letters, or beside the meter, a small phone has no room for the map.
  bool _needsRoom(BuildContext context) =>
      widget.ride.stage == RideStage.arrived &&
      isLowScreen(context) &&
      (hasLargeText(context) || widget.ride.waiting?.since != null);

  /// The meter and the code together are higher than a small phone. Then the code stands still, and the rest scrolls.
  bool _isPinned(BuildContext context) => _needsRoom(context) && widget.ride.waiting?.since != null;

  final _stubKey = GlobalKey();
  Widget _stub() => TornStub(key: _stubKey, code: widget.ride.code);

  Widget _ticket(BuildContext context, Texts texts, RideCaptain? captain, {required bool isOld}) {
    final RidePage(:session, :ride) = widget;
    final isHere = ride.stage == RideStage.arrived;
    final hasMeter = ride.waiting?.since != null && ride.terms != null;
    final isRiding = ride.stage == RideStage.inProgress;
    final route = captain?.line ?? const <Spot>[];
    final car = captain?.position;
    final goal = isRiding ? ride.to.spot : ride.from.spot;
    return Lands(
      // The paper of a ticket is white at night too.
      child: Theme(
        data: themeOf(Brightness.light),
        child: Builder(
          builder: (context) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: ClipRRect(
                  borderRadius: BorderRadius.vertical(
                    top: LookCorner.card,
                    bottom: ride.code == null ? LookCorner.card : Radius.zero,
                  ),
                  child: ColoredBox(
                    color: LookColours.day.paper,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (!_needsRoom(context))
                          Expanded(
                            child: Stack(
                              children: [
                                SizedBox(width: double.infinity, height: isLowScreen(context) ? 96 : 130),
                                Positioned.fill(
                                  child: CityMap(
                                    MapScene(
                                      view: [goal, ?car, ...route],
                                      room: const EdgeInsets.fromLTRB(40, 48, 40, 32),
                                      start: isRiding ? null : ride.from.spot,
                                      end: isRiding ? ride.to.spot : null,
                                      route: route,
                                      car: car == null ? null : (type: ride.type, spot: car),
                                      isStale: isOld || session.isOffline,
                                      names: session.places.namesNear(goal),
                                    ),
                                  ),
                                ),
                                PositionedDirectional(
                                  top: 10,
                                  start: 10,
                                  end: 10,
                                  child: Row(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    spacing: LookSpace.tight,
                                    children: [
                                      Expanded(
                                        child: Align(
                                          alignment: AlignmentDirectional.centerStart,
                                          child: captain == null
                                              ? null
                                              : SharePill(
                                                  isShared: ride.shareUrl != null,
                                                  onPress: () => unawaited(showShare(context, session)),
                                                ),
                                        ),
                                      ),
                                      if (!hasLargeText(context)) HelpButton(session, onPress: widget.onHelp),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            spacing: LookSpace.tight,
                            children: [
                              if (captain != null && isHere) _BigPlate(captain.plate),
                              if (captain != null) _who(context, texts, captain, hasPlate: !isHere),
                              if (!isRiding && session.writing.ride.isOpen)
                                CallOrWrite(isOnCard: true, onCall: widget.onCall, onWrite: widget.onTalk),
                              if (isRiding)
                                JourneyCard(
                                  isPlain: true,
                                  from: ride.from.name ?? texts.placeOnMap,
                                  to: placeText(texts, ride.to),
                                ),
                              if (ride.note case final note? when !isRiding && !isHere)
                                NameAndValue(texts.noteForCaptain, note),
                              if (isHere && hasMeter)
                                EverySecond(
                                  builder: (context) => Column(
                                    crossAxisAlignment: CrossAxisAlignment.stretch,
                                    spacing: LookSpace.tight,
                                    children: [
                                      WaitingMeter(
                                        terms: ride.terms!,
                                        since: ride.waiting!.since!,
                                        now: session.now,
                                        name: captain?.firstName ?? texts.theCaptain,
                                        isCustomer: true,
                                        isFreeToLeave: ride.cameLate,
                                      ),
                                      ..._now(texts, ride.bill.withWaiting(ride.waitingAt(session.now))),
                                    ],
                                  ),
                                )
                              else
                                ...billOf(texts, ride.bill),
                              if (!isRiding && ride.cancelling != null)
                                CancelLine(ride, now: session.now, onPress: widget.onCancel),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              if (!_isPinned(context)) _stub(),
            ],
          ),
        ),
      ),
    );
  }

  /// While the wait grows. Its own part stands in the meter above, and what else changes the sum stands here.
  List<Widget> _now(Texts texts, Bill bill) => bill.discount == 0 && bill.penalties == 0
      ? [NameAndValue(texts.priceNow, texts.inCash(amount(bill.due)))]
      : billOf(texts, bill, sum: texts.priceNow);

  Widget _who(BuildContext context, Texts texts, RideCaptain captain, {required bool hasPlate}) {
    final colours = coloursOf(context);
    final plate = Plate(captain.plate);
    final words = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          spacing: LookSpace.tight,
          children: [
            Expanded(child: NameAndAverage(captain.firstName, captain.rating)),
            if (hasPlate && !hasLargeText(context)) plate,
          ],
        ),
        Text(switch (widget.ride.type) {
          // The word says its colour already.
          CarType.taxi => '${texts.taxi}${texts.comma}${captain.model}',
          CarType.private => texts.carWords(texts.privateCar, captain.model, captain.colour),
        }, style: LookType.office.copyWith(color: colours.soft)),
        if (hasPlate && hasLargeText(context)) plate,
      ],
    );
    return MergeSemantics(
      child: Row(
        spacing: LookSpace.close,
        children: [
          Face(name: captain.firstName, photo: _photo),
          Expanded(child: words),
        ],
      ),
    );
  }
}

/// What a cancellation costs at this moment, always there to be read, and quiet: nobody should press it by mistake.
class CancelLine extends StatelessWidget {
  const CancelLine(this.ride, {required this.now, required this.onPress, super.key});
  final CustomerRide ride;
  final DateTime now;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final (:costs, :why) = ride.costOfCancelling(now);
    final says = costs > 0
        ? texts.cancelCosts(amount(costs))
        : switch (why) {
            FreeBecause.justAccepted => texts.cancelFreeUntil(syrianTime(ride.cancelling!.freeUntil)),
            FreeBecause.late => texts.cancelFreeLate,
            _ => texts.cancelFree,
          };
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: colours.line)),
      ),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: LookSpace.close,
        children: [
          Text(says, style: LookType.small.copyWith(color: colours.soft)),
          UnderlinedAction(texts.cancelRide, colour: colours.bad, onPress: onPress),
        ],
      ),
    );
  }
}

/// The number plate, framed as on the car.
class Plate extends StatelessWidget {
  const Plate(this.plate, {this.isLarge = false, super.key});
  final String plate;
  final bool isLarge;

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    child: Container(
      padding: EdgeInsets.symmetric(horizontal: isLarge ? 14 : 10, vertical: 2),
      decoration: BoxDecoration(
        border: Border.all(color: coloursOf(context).ink, width: 2),
        borderRadius: const BorderRadius.all(LookCorner.plate),
      ),
      child: Text(
        plate,
        softWrap: false,
        style: (isLarge ? LookType.largePlate : LookType.plate).copyWith(color: coloursOf(context).ink),
      ),
    ),
  );
}

class _BigPlate extends StatelessWidget {
  const _BigPlate(this.plate);
  final String plate;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Wrap(
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: LookSpace.close,
      children: [
        if (!isLowScreen(context) || hasLargeText(context))
          Text(Texts.of(context).plate, style: LookType.text.copyWith(color: coloursOf(context).soft)),
        Pops(child: Plate(plate, isLarge: true)),
      ],
    ),
  );
}

/// The ticket falls into its place when a captain has accepted.
class Lands extends StatelessWidget {
  const Lands({required this.child, super.key});
  final Widget child;

  static const _waits = Duration(milliseconds: 160);

  @override
  Widget build(BuildContext context) => MediaQuery.disableAnimationsOf(context)
      ? child
      : TweenAnimationBuilder(
          tween: Tween(begin: 0.0, end: 1.0),
          duration: _waits + LookMotion.ticketLands,
          curve: Interval(
            _waits.inMilliseconds / (_waits + LookMotion.ticketLands).inMilliseconds,
            1,
            curve: const Cubic(.2, 1.1, .3, 1),
          ),
          builder: (context, there, child) => Transform.translate(
            offset: Offset(0, MediaQuery.sizeOf(context).height * .85 * (1 - there)),
            child: Transform.rotate(angle: -9 * pi / 180 * (1 - there), child: child),
          ),
          child: child,
        );
}

/// The stub with the code. It is torn off when the ride starts, because then nobody needs the code.
class TornStub extends StatefulWidget {
  const TornStub({required this.code, super.key});
  final String? code;

  @override
  State<TornStub> createState() => _TornStubState();
}

class _TornStubState extends State<TornStub> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.stubTears)
    ..addStatusListener((status) {
      if (status.isCompleted) setState(() => _torn = null);
    });
  String? _torn;

  static final _turns = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 0.0, end: 7.0), weight: 35),
    TweenSequenceItem(tween: Tween(begin: 7.0, end: -16.0), weight: 65),
  ]);
  static final _falls = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 0.0, end: 6.0), weight: 35),
    TweenSequenceItem(tween: Tween(begin: 6.0, end: 320.0), weight: 65),
  ]);

  @override
  void didUpdateWidget(TornStub old) {
    super.didUpdateWidget(old);
    if (old.code != null && widget.code == null && !MediaQuery.disableAnimationsOf(context)) {
      _torn = old.code;
      _time.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.code case final code?) return _stub(context, code, isTorn: false);
    final torn = _torn;
    if (torn == null) return const SizedBox.shrink();
    // It has no place any more. It only falls.
    return SizedBox(
      height: 0,
      child: OverflowBox(
        alignment: Alignment.topCenter,
        maxHeight: 400,
        child: ExcludeSemantics(
          child: AnimatedBuilder(
            animation: _time,
            builder: (context, stub) {
              final at = const Cubic(.5, 0, .6, 1).transform(_time.value);
              return Transform.translate(
                offset: Offset(0, _falls.transform(at)),
                child: Transform.rotate(
                  angle: _turns.transform(at) * pi / 180,
                  alignment: Alignment.topLeft,
                  child: stub,
                ),
              );
            },
            child: _stub(context, torn, isTorn: true),
          ),
        ),
      ),
    );
  }

  Widget _stub(BuildContext context, String code, {required bool isTorn}) {
    final texts = Texts.of(context);
    const colours = LookColours.day;
    final digits = LookType.screenTitle.copyWith(color: colours.brand, letterSpacing: 5);
    return Semantics(
      container: true,
      excludeSemantics: true,
      label: texts.startCodeSaid(code.split('').join(' ')),
      child: CustomPaint(
        foregroundPainter: TicketCut(colours.brand),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          decoration: BoxDecoration(
            color: colours.onBrand,
            borderRadius: const BorderRadius.vertical(bottom: LookCorner.card),
          ),
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: LookSpace.close,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(texts.startCode, style: LookType.strong.copyWith(color: colours.onDark)),
                  Text(texts.startCodeWhat, style: LookType.office.copyWith(color: colours.onDarkSoft)),
                ],
              ),
              // The code is over with the ride. The torn stub only looks as if it still had it.
              if (isTorn)
                CustomPaint(
                  painter: _Digits(code, digits, MediaQuery.textScalerOf(context)),
                  child: SizedBox(width: MediaQuery.textScalerOf(context).scale(110), height: 40),
                )
              else
                Text(code, textDirection: TextDirection.ltr, style: digits),
            ],
          ),
        ),
      ),
    );
  }
}

class _Digits extends CustomPainter {
  _Digits(this.code, this.style, this.scaler);
  final String code;
  final TextStyle style;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) => (TextPainter(
    text: TextSpan(text: code, style: style),
    textDirection: TextDirection.ltr,
    textScaler: scaler,
  )..layout()).paint(canvas, Offset.zero);

  @override
  bool shouldRepaint(_Digits old) => old.code != code;
}
