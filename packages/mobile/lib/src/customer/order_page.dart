import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../cases/pieces.dart';
import '../choices.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../penalties/rules_sheet.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../pull.dart';
import '../sheet.dart';
import '../sign_in/about_page.dart' show keepWithin, writtenWords;
import '../theme.dart';
import 'cars.dart';
import 'city_map.dart';
import 'map_scene.dart';
import 'pieces.dart';
import 'phone.dart';
import 'places.dart';
import 'ride.dart';
import 'rolling.dart';
import 'session.dart';
import 'turning.dart';

/// What is ordered. It survives every page on the way.
class OrderDraft {
  const OrderDraft({required this.from, required this.to, this.type = CarType.taxi, this.note = ''});

  final Place from;
  final Place to;
  final CarType type;
  final String note;

  OrderDraft but({Place? from, Place? to, CarType? type, String? note}) => OrderDraft(
    from: from ?? this.from,
    to: to ?? this.to,
    type: type ?? this.type,
    note: note ?? this.note,
  );
}

/// The way, the cars and what they cost, and the pull that orders. Nobody orders before the price stands there.
class OrderPage extends StatefulWidget {
  const OrderPage({
    required this.session,
    required this.draft,
    required this.onChange,
    required this.onFrom,
    required this.onTo,
    required this.onTalk,
    required this.onBack,
    this.isFinding = false,
    super.key,
  });

  final CustomerSession session;
  final OrderDraft draft;

  /// The phone still looks where it is now. Nobody orders to where it was before.
  final bool isFinding;
  final ValueChanged<OrderDraft> onChange;
  final VoidCallback onFrom;
  final VoidCallback onTo;

  /// Too much is not paid: they talk to us first.
  final VoidCallback onTalk;
  final VoidCallback onBack;

  @override
  State<OrderPage> createState() => _OrderPageState();
}

class _OrderPageState extends State<OrderPage> {
  var _offers = <CarType, HeldPrice>{};
  Failed<HeldPrice>? _failure;
  bool _isAsking = false;

  /// Something about the price or the last order that the customer has to read.
  String? _said;

  /// The sentence under which somebody can call us instead.
  String? _calls;
  Timer? _renews;
  int _round = 0;
  bool _wasOffline = false;
  bool _wasPaused = false;

  bool get _isPaused => widget.session.kept.home?.ordersPaused != null;

  @override
  void initState() {
    super.initState();
    _wasOffline = widget.session.isOffline;
    _wasPaused = _isPaused;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_ask());
      _hearRefusal();
      widget.session.askWhetherPaused();
    });
    final (from, to) = (widget.draft.from, widget.draft.to);
    _offers = {for (final type in CarType.values) type: ?widget.session.offerFor(from, to, type)};
    // One price beside a gap would look like the only car.
    if (_offers.length < CarType.values.length) _offers = {};
  }

  @override
  void didUpdateWidget(OrderPage old) {
    super.didUpdateWidget(old);
    final isOffline = widget.session.isOffline;
    if (old.draft.from.spot != widget.draft.from.spot || old.draft.to.spot != widget.draft.to.spot) {
      _offers = {};
      _said = null;
      unawaited(_ask());
    } else if (old.draft.from.name != widget.draft.from.name) {
      unawaited(_ask());
    } else if ((_wasOffline && !isOffline || _wasPaused && !_isPaused) && _offers.length < 2) {
      unawaited(_ask());
    }
    _wasOffline = isOffline;
    _wasPaused = _isPaused;
    if (widget.session.refusal != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _hearRefusal();
      });
    }
  }

  @override
  void dispose() {
    _renews?.cancel();
    super.dispose();
  }

  Future<void> _ask() async {
    final round = _round += 1;
    _renews?.cancel();
    setState(() {
      _isAsking = true;
      _failure = null;
    });
    final OrderDraft(:from, :to) = widget.draft;
    final answers = await [for (final type in CarType.values) widget.session.offer(from, to, type)].wait;
    if (!mounted || round != _round) return;
    final offers = <CarType, HeldPrice>{};
    Failed<HeldPrice>? failure;
    for (final (index, answer) in answers.indexed) {
      switch (answer) {
        case Got(:final value):
          offers[CarType.values[index]] = value;
        case final Failed<HeldPrice> failed:
          failure ??= failed;
      }
    }
    // Both or none: a price beside a gap would look like the only car.
    final isWhole = offers.length == CarType.values.length;
    final isOther = _offers.entries.any((old) => offers[old.key]?.cash != old.value.cash);
    setState(() {
      _isAsking = false;
      _failure = isWhole ? null : failure;
      if (isWhole && isOther && _offers.isNotEmpty) _said = Texts.of(context).priceChanged;
      _offers = isWhole ? offers : {};
    });
    if (isWhole) {
      final first = offers.values.map((offer) => offer.endsAt).reduce((a, b) => a.isBefore(b) ? a : b);
      final left = first.difference(widget.session.now) - const Duration(seconds: 44);
      _renews = Timer(left.isNegative ? const Duration(seconds: 5) : left, () => unawaited(_ask()));
    }
  }

  /// The last order was not taken. What was chosen stays.
  void _hearRefusal() {
    final refused = widget.session.takeRefusal();
    if (refused == null) return;
    final texts = Texts.of(context);
    final problem = refused.problem;
    switch (problem.code) {
      case 'quote_expired':
        widget.session.forgetOffers();
        // Nobody pulls for the price that ran out.
        setState(() {
          _offers = {};
          _said = texts.priceChanged;
        });
        unawaited(_ask());
      case 'orders_paused' || 'outside_service_area' || 'no_route':
        setState(() {
          _offers = {};
          _failure = Refused(problem);
        });
      case 'too_many_tries':
        setState(() => _calls = _said = askedTooOften(texts, problem, widget.session.now));
      case 'account_suspended':
        setState(() => _said = texts.cannotOrderSuspended);
      case 'penalties_open':
        widget.onTalk();
      case 'ride_active' || 'signed_out':
        break;
      default:
        setState(() => _said = failureText(texts, refused));
    }
  }

  Future<void> _order() async {
    final offer = _offers[widget.draft.type];
    if (offer == null) return;
    unawaited(HapticFeedback.mediumImpact());
    setState(() => _said = null);
    final note = writtenWords(widget.draft.note, _NoteFormState._most);
    final answer = await widget.session.sendOrder(offer, note.isEmpty ? null : note);
    if (!mounted) return;
    if (answer case final Failed<CustomerRide> failed when widget.session.order?.giveUpKey != null) {
      // The one before it is still to be cancelled, and that needs the internet.
      setState(() => _said = failureText(Texts.of(context), failed));
    }
    _hearRefusal();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final OrderPage(:session, :draft) = widget;
    final offer = _offers[draft.type];
    // Beside the price stands something else that is paid with it.
    final due = offer != null && (offer.bill.penalties > 0 || offer.road != null);
    final paused = session.kept.home?.ordersPaused;
    final failed = _failure;
    final (problem, missing) = _problem(texts, failed);
    final line = offer?.line ?? const <Spot>[];
    final from = pricedPlace(draft.from, offer?.from);
    final to = pricedPlace(draft.to, offer?.to);
    final doors = [if (isOtherDoor(draft.from, offer?.from)) from, if (isOtherDoor(draft.to, offer?.to)) to];
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => MapPage(
        map: CityMap(
          MapScene(
            view: [from.spot, to.spot, ...line],
            // On a low map the way stands between the way back and how long it is.
            room: isLowScreen(context)
                ? EdgeInsets.fromLTRB(
                    76,
                    34 + MediaQuery.paddingOf(context).top,
                    _labelWidth(texts, offer) + 34,
                    46,
                  )
                : EdgeInsets.fromLTRB(44, 60 + MediaQuery.paddingOf(context).top, 44, 60),
            mayLie: session.isInAleppo(from.spot) || session.isInAleppo(to.spot),
            start: from.spot,
            end: to.spot,
            route: line,
            drawsRoute: true,
          ),
          creditAbove: 29,
        ),
        // The credit of the map stands free below the way back.
        least: isLowScreen(context) ? 132 : 120,
        onBack: widget.onBack,
        onMap: [
          if (offer != null)
            PositionedDirectional(
              start: 16,
              // Clear of the way back, which a low map has at the same height.
              end: 76,
              bottom: 40,
              child: Align(
                alignment: AlignmentDirectional.centerStart,
                child: Pops(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                    decoration: BoxDecoration(
                      color: LookColours.day.onBrand,
                      borderRadius: const BorderRadius.all(LookCorner.full),
                    ),
                    // A long way in the largest text is wider than the smallest phone.
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        _howFar(texts, offer),
                        style: LookType.label.copyWith(color: LookColours.day.onDark),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
        foot: [
          // With large letters the cars stand below the edge, and nobody pulls for a price that they have not seen.
          if (offer != null && MediaQuery.textScalerOf(context).scale(1) >= 1.6)
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                '${texts.youPayCash} ${amount(offer.cash)}',
                style: LookType.strong.copyWith(color: coloursOf(context).ink),
              ),
            ),
          // The sentence in the card may lie below the edge, and nobody orders without having seen that there is a rule.
          if (offer?.terms case final terms? when stopRuleOf(texts, terms, offer!.way) != null)
            Center(
              child: Pill(
                text: texts.readRuleGetsOut,
                icon: LookIcons.information,
                onPress: () => unawaited(showPriceRules(context, terms, way: offer.way)),
              ),
            ),
          Pull(
            text: texts.pullToOrder,
            sending: texts.sendingOrder,
            offline: session.isOffline && offer == null,
            missing: paused != null
                ? texts.ordersStand
                : widget.isFinding
                ? texts.findingYou
                : missing ?? (offer == null ? texts.countingPrice : null),
            onOrder: _order,
          ),
        ],
        children: [
          Travels(
            name: 'find',
            child: JourneyCard(
              from: startText(texts, from, here: session.here),
              to: placeText(texts, to),
              onFrom: widget.onFrom,
              onTo: widget.onTo,
            ),
          ),
          if (paused != null)
            one(Notice(kind: NoticeKind.warning, text: texts.stopped(paused.reason.toJson()))),
          for (final door in doors)
            LineComes(
              key: ValueKey(door.name),
              child: Notice(kind: NoticeKind.warning, text: texts.doorGone(door.name!)),
            ),
          if (_said case final said?)
            LineComes(
              key: ValueKey(said),
              child: Notice(kind: NoticeKind.warning, text: said),
            ),
          if (_said != null && _said == _calls)
            if (session.teamPhone case final phone?)
              LineComes(
                child: Button(
                  text: texts.callToLook,
                  kind: ButtonKind.call,
                  onPress: () => unawaited(dial(phone)),
                ),
              ),
          if (problem != null)
            LineComes(child: problem)
          else if (_offers.isEmpty)
            one(const LoadingChoices(count: 2, hasPrice: true))
          else
            one(
              _Cars(
                hasDue: due,
                offers: _offers,
                chosen: draft.type,
                isNew: !_isAsking,
                onChoose: (type) => widget.onChange(draft.but(type: type)),
              ),
            ),
          if (due)
            LineComes(
              key: const ValueKey('due'),
              child: _Due(offer, isBack: session.isInAleppo(draft.from.spot)),
            )
          else if (offer?.discount case final its? when its.used > 0)
            LineComes(
              child: DiscountCard(
                key: const ValueKey('discount'),
                title: offer!.cash == 0
                    ? texts.payNothing
                    : texts.payInsteadOf(amount(offer.cash), amount(offer.price)),
                text: (its.left ?? 0) > 0
                    ? texts.discountLeaves(amount(its.left!))
                    : texts.discountOfYours(amount(its.used)),
              ),
            ),
          one(
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: LookSpace.tight,
              children: [
                Pill(
                  text: draft.note.trim().isEmpty ? texts.noteForCaptain : draft.note.trim(),
                  icon: LookIcons.messages,
                  onPress: _note,
                ),
                if (offer?.terms case final terms?)
                  Pill(
                    text: texts.whenDearer,
                    icon: LookIcons.information,
                    onPress: () => unawaited(showPriceRules(context, terms, way: offer!.way)),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  String _howFar(Texts texts, HeldPrice offer) => texts.farAndLong(
    (offer.road == null ? farText : shortFar)(texts, offer.metres),
    texts.minutes(offer.minutes),
  );

  /// How much of a low map the words about the way cover. The way is drawn beside them.
  double _labelWidth(Texts texts, HeldPrice? offer) {
    if (offer == null) return 166;
    final words = TextPainter(
      text: TextSpan(text: _howFar(texts, offer), style: LookType.label),
      textDirection: TextDirection.rtl,
      textScaler: MediaQuery.textScalerOf(context),
    )..layout();
    final width = words.width + 28;
    words.dispose();
    // Some room is left for the way itself.
    return min(width, MediaQuery.sizeOf(context).width - 76 - 34 - 60);
  }

  /// In place of the cars, with what helps, and what the pull says meanwhile.
  (Widget?, String?) _problem(Texts texts, Failed<HeldPrice>? failed) {
    Notice notice(NoticeKind kind, String text, String action, VoidCallback onPress) =>
        Notice(kind: kind, text: text, action: (text: action, onPress: onPress));
    return switch (failed) {
      null => (null, null),
      // The end that is outside is the one to change.
      Refused(:final problem)
          when problem.code == 'outside_service_area' && !widget.session.isInArea(widget.draft.from.spot) =>
        (notice(NoticeKind.warning, _outside(texts), texts.changeStart, widget.onFrom), texts.changeStart),
      Refused(:final problem) when problem.code == 'outside_service_area' => (
        notice(NoticeKind.warning, _outside(texts), texts.changeDestination, widget.onTo),
        texts.chooseNearer,
      ),
      Refused(:final problem) when problem.code == 'orders_paused' => (
        Notice(kind: NoticeKind.warning, text: texts.stopped(problem.reason ?? '')),
        texts.ordersStand,
      ),
      _ => (
        notice(NoticeKind.error, texts.noPrice, texts.retry, () => unawaited(_ask())),
        texts.waitingForPrice,
      ),
    };
  }

  /// With what we do sell.
  String _outside(Texts texts) => widget.session.road == null ? texts.outsideArea : texts.outsideBothAreas;

  Future<void> _note() async {
    final note = await showSheet<String>(
      context,
      title: Texts.of(context).noteForCaptain,
      children: (context) => [_NoteForm(widget.draft.note)],
    );
    if (note != null) widget.onChange(widget.draft.but(note: note));
  }
}

/// What is paid in the car, and what it is for, before anybody orders (MON-21).
class _Due extends StatelessWidget {
  const _Due(this.offer, {required this.isBack});
  final HeldPrice offer;

  /// From Aleppo.
  final bool isBack;

  /// Between Azaz and Aleppo it is the published price, and how much of it is for a door behind the point.
  String _price(Texts texts) => switch (offer.road) {
    null => texts.dueForRide(digits(offer.bill.price)),
    (furtherPrice: 0, furtherMetres: _, point: _, pointPrice: _) => texts.dueWholeCar,
    final road => (isBack ? texts.dueWholeCarFurtherBack : texts.dueWholeCarFurther)(
      digits(road.pointPrice),
      road.point,
      digits(road.furtherPrice),
      shortFar(texts, road.furtherMetres),
    ),
  };

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final bill = offer.bill;
    return MergeSemantics(
      child: PaperCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: LookSpace.close,
              children: [
                Text(texts.youPayCash, style: LookType.strong.copyWith(color: colours.ink)),
                Rolling(
                  bill.due,
                  from: bill.due,
                  style: LookType.cardTitle.copyWith(color: colours.ink),
                  end: currency,
                  endStyle: LookType.small.copyWith(color: colours.soft),
                ),
              ],
            ),
            Text(
              [
                _price(texts),
                if (bill.penalties > 0) texts.duePenalty(digits(bill.penalties), max(1, bill.count)),
                if (bill.discount > 0) texts.dueDiscount(digits(bill.discount)),
              ].join(),
              style: LookType.small.copyWith(color: colours.soft),
            ),
            if (stopRuleOf(texts, offer.terms, offer.way) case final stop?)
              Text(
                texts.ruleGetsOutShort(stop.city, stop.part),
                style: LookType.small.copyWith(color: colours.soft),
              ),
          ],
        ),
      ),
    );
  }
}

class _NoteForm extends StatefulWidget {
  const _NoteForm(this.note);
  final String note;

  @override
  State<_NoteForm> createState() => _NoteFormState();
}

class _NoteFormState extends State<_NoteForm> {
  late final _note = TextEditingController(text: widget.note);

  /// As long as the server takes it.
  static const _most = 120;

  @override
  void initState() {
    super.initState();
    keepWithin(_note, _most);
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        Field(label: texts.whatShouldHeKnow, controller: _note, example: texts.noteDoor),
        Wrap(
          spacing: LookSpace.tight,
          runSpacing: LookSpace.tight,
          children: [
            for (final words in [texts.noteDoor, texts.noteThings, texts.noteElder])
              _Ground(
                child: Pill(text: words, onPress: () => _note.text = words),
              ),
          ],
        ),
        Button(text: texts.done, onPress: () => Navigator.of(context).pop(_note.text)),
      ],
    );
  }
}

/// On a sheet a card has the colour of the sheet, so its edge shows where it is.
class _Ground extends StatelessWidget {
  const _Ground({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    position: DecorationPosition.foreground,
    decoration: BoxDecoration(
      borderRadius: const BorderRadius.all(LookCorner.full),
      border: Border.all(color: coloursOf(context).edge, width: 1.5),
    ),
    child: child,
  );
}

/// The two kinds of car with their prices. The chosen one drives by, and its price grows.
class _Cars extends StatelessWidget {
  const _Cars({
    required this.hasDue,
    required this.offers,
    required this.chosen,
    required this.isNew,
    required this.onChoose,
  });

  /// The sum of everything stands below, so a car says its own price.
  final bool hasDue;
  final Map<CarType, HeldPrice> offers;
  final CarType chosen;
  final bool isNew;
  final ValueChanged<CarType> onChoose;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isLarge = hasLargeText(context);
    final isStill = MediaQuery.disableAnimationsOf(context);
    const corners = BorderRadius.all(LookCorner.choice);
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: texts.carKind,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          for (final type in CarType.values)
            if (offers[type] case final offer?)
              Pressable(
                label: [
                  carWord(texts, type),
                  if (hasDue || offer.cash == offer.price)
                    amount(offer.price)
                  else
                    texts.payInsteadOf(amount(offer.cash), amount(offer.price)),
                ].join(texts.comma),
                isChecked: type == chosen,
                isWide: true,
                corners: corners,
                onPress: () => onChoose(type),
                child: Container(
                  constraints: const BoxConstraints(minHeight: 84),
                  padding: const EdgeInsetsDirectional.fromSTEB(LookSpace.tight, 10, 18, 10),
                  decoration: BoxDecoration(color: colours.card, borderRadius: corners),
                  foregroundDecoration: BoxDecoration(
                    borderRadius: corners,
                    border: Border.all(color: type == chosen ? colours.ink : Colors.transparent, width: 2.5),
                  ),
                  child: Row(
                    spacing: 9,
                    children: [
                      Opacity(
                        opacity: type == chosen ? 1 : .8,
                        child: CarSide(type, width: 94, isChosen: type == chosen),
                      ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(carWord(texts, type), style: LookType.strong.copyWith(color: colours.ink)),
                            Text(
                              type == CarType.taxi ? texts.taxiWhat : texts.privateWhat,
                              style: LookType.office.copyWith(color: colours.soft),
                            ),
                            if (isLarge)
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                child: _price(texts, offer, colours, isChosen: type == chosen),
                              ),
                          ],
                        ),
                      ),
                      if (!isLarge)
                        AnimatedScale(
                          scale: type == chosen ? 1.18 : .82,
                          duration: isStill ? Duration.zero : LookMotion.pressEnds,
                          curve: spring,
                          child: _price(texts, offer, colours, isChosen: type == chosen, isEndBelow: true),
                        ),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }

  Widget _price(
    Texts texts,
    HeldPrice offer,
    LookColours colours, {
    required bool isChosen,
    bool isEndBelow = false,
  }) {
    final cash = Rolling(
      hasDue ? offer.price : offer.cash,
      style: LookType.cardTitle.copyWith(color: isChosen ? colours.ink : colours.soft, height: 1.2),
      end: hasDue || offer.cash != offer.price ? currency : texts.inCashShort(currency),
      isEndBelow: isEndBelow,
      endStyle: LookType.small.copyWith(color: colours.soft),
    );
    if (hasDue || offer.cash == offer.price) return cash;
    return Column(
      crossAxisAlignment: isEndBelow ? CrossAxisAlignment.end : CrossAxisAlignment.start,
      children: [
        Text(
          digits(offer.price),
          style: LookType.small.copyWith(color: colours.soft, decoration: TextDecoration.lineThrough),
        ),
        cash,
      ],
    );
  }
}
