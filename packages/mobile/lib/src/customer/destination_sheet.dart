import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../penalties/bill.dart';
import '../notice.dart';
import '../rows.dart';
import '../sheet.dart';
import '../theme.dart';
import 'doors.dart';
import 'pieces.dart';
import 'places.dart';
import 'ride.dart';
import 'rolling.dart';
import 'session.dart';

/// Another place on the way (RIDE-7): the server says what it costs, and nothing changes before the customer
/// agrees. Answers with the place that was agreed to, or asks for the map.
Future<({Place? agreed, int price, bool wantsMap})?> showDestination(
  BuildContext context,
  CustomerSession session, {
  Place? to,
}) => showSheet(context, title: Texts.of(context).whereNow, children: (_) => [_Destination(session, to)]);

class _Destination extends StatefulWidget {
  const _Destination(this.session, this.to);
  final CustomerSession session;
  final Place? to;

  @override
  State<_Destination> createState() => _DestinationState();
}

class _DestinationState extends State<_Destination> {
  final _typed = TextEditingController();
  final _intention = Intention();
  late Place? _to = widget.to;
  HeldPrice? _offer;
  bool _isAgreeing = false;
  Failed<Object?>? _failure;

  @override
  void initState() {
    super.initState();
    widget.session.addListener(_onChange);
    if (_to case final to?) unawaited(_ask(to));
  }

  @override
  void dispose() {
    widget.session.removeListener(_onChange);
    _typed.dispose();
    super.dispose();
  }

  /// The ride ended meanwhile, so it goes nowhere else.
  void _onChange() {
    if (widget.session.ride?.stage == RideStage.inProgress) return;
    if (mounted && (ModalRoute.of(context)?.isCurrent ?? false)) Navigator.of(context).pop();
  }

  Future<void> _choose(Place chosen) async {
    final to = await withDoor(context, widget.session, chosen);
    if (!mounted) return;
    _onChange();
    if (to != null && widget.session.ride?.stage == RideStage.inProgress) await _ask(to);
  }

  Future<void> _ask(Place to) async {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _to = to;
      _offer = null;
      _failure = null;
    });
    final answer = await widget.session.proposeDestination(to);
    if (!mounted || _to != to) return;
    setState(() {
      switch (answer) {
        case Got(:final value):
          _offer = value;
        case final Failed<HeldPrice> failed:
          _failure = failed;
      }
    });
  }

  Future<void> _agree(HeldPrice offer) async {
    setState(() {
      _isAgreeing = true;
      _failure = null;
    });
    final answer = await widget.session.agree(offer, _intention.keyFor(offer.id));
    if (!mounted) return;
    switch (answer) {
      case Got():
        Navigator.of(context).pop((agreed: _to, price: offer.cash, wantsMap: false));
      case Refused(:final problem) when problem.code == 'quote_expired':
        // It takes a moment too long to read, and then the price is another one.
        setState(() => _isAgreeing = false);
        await _ask(_to!);
      case final Failed<CustomerRide> failed:
        setState(() {
          _isAgreeing = false;
          _failure = failed;
        });
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([widget.session, _typed]),
    builder: (context, _) {
      final texts = Texts.of(context);
      final session = widget.session;
      final to = _to;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.close,
        children: [if (to == null) ..._search(texts, session) else ..._price(texts, session, to)],
      );
    },
  );

  /// Between Azaz and Aleppo no door makes it cheaper (D-098).
  static String _beside(Texts texts, HeldPrice offer, int now) => offer.way == RideWay.azaz
      ? texts.insteadOf(amount(now))
      : offer.cash == now
      ? texts.sameRoadPrice
      : texts.insteadOfRoad(amount(now));

  List<Widget> _search(Texts texts, CustomerSession session) {
    final found = session.places
        .find(
          _typed.text,
          from: session.ride?.captain?.position ?? session.here,
          // The other side of the road is another ride (RIDE-43).
          among: session.ride?.way == RideWay.toAleppo ? session.places.aleppo : null,
        )
        // It goes there already.
        .where((place) => !(session.ride?.to.isAt(Place.landmark(place)) ?? false))
        .take(5);
    return [
      Field(
        label: texts.newDestination,
        controller: _typed,
        icon: LookIcons.search,
        example: texts.newDestinationExample,
        isLast: true,
      ),
      if (found.isEmpty)
        Say(texts.notFoundWhat)
      else
        RowList(
          children: [
            for (final place in found)
              ListRow(
                place: place.type,
                title: place.name,
                text: doorsOf(place).isEmpty ? null : doorWords(texts, place),
                onPress: () => unawaited(_choose(Place.landmark(place))),
              ),
          ],
        ),
      LineRow(
        icon: LookIcons.place,
        isYellow: true,
        title: texts.setOnMap,
        onPress: () => Navigator.of(context).pop((agreed: null, price: 0, wantsMap: true)),
      ),
    ];
  }

  List<Widget> _price(Texts texts, CustomerSession session, Place to) {
    final offer = _offer;
    final failure = _failure;
    return [
      Text(
        texts.toPlace(placeText(texts, pricedPlace(to, offer?.to))),
        style: LookType.cardTitle.copyWith(color: coloursOf(context).ink),
      ),
      if (isOtherDoor(to, offer?.to))
        LineComes(
          child: Notice(kind: NoticeKind.warning, text: texts.doorGone(offer!.to.name!)),
        ),
      if (failure != null)
        LineComes(
          child: Notice(
            kind: failure is NotReachable ? NoticeKind.offline : NoticeKind.warning,
            text: switch (failure) {
              NotReachable() => texts.noPrice,
              Refused(:final problem) => switch (problem.code) {
                'captain_unreachable' => texts.captainUnreachable,
                'outside_service_area' => session.road == null ? texts.outsideArea : texts.outsideBothAreas,
                'other_kind_of_ride' => texts.otherKindOfRide,
                'no_route' => texts.noPrice,
                _ => failureText(texts, failure),
              },
            },
          ),
        )
      else if (offer != null)
        LineComes(
          child: Column(
            spacing: LookSpace.tight,
            children: [
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Rolling(
                  offer.cash,
                  style: LookType.price.copyWith(color: coloursOf(context).ink),
                  end: currency,
                  endStyle: LookType.cardTitle.copyWith(color: coloursOf(context).soft),
                ),
              ),
              Say(_beside(texts, offer, session.ride?.cash ?? offer.cash), isCentred: true),
              if (offer.bill.waiting > 0 || offer.bill.penalties > 0)
                ...billOf(texts, offer.bill, hasSum: false)
              else if (offer.discount case final its? when its.used > 0)
                Say(texts.priceLessDiscount(amount(offer.price), amount(its.used)), isCentred: true),
            ],
          ),
        )
      else
        Loading(texts.countingPrice),
      if (offer != null)
        Button(
          text: texts.agreeTo(amount(offer.cash)),
          busy: _isAgreeing,
          offline: session.isOffline,
          onPress: () => unawaited(_agree(offer)),
        )
      else if (failure != null)
        Button(text: texts.retry, onPress: () => unawaited(_ask(to))),
      Button(text: texts.keepDestination, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
    ];
  }
}
