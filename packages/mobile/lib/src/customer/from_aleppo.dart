import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../rows.dart';
import 'cars.dart';
import 'city_map.dart';
import 'map_scene.dart';
import 'order_page.dart';
import 'phone.dart';
import 'pieces.dart';
import 'ride.dart';
import 'session.dart';
import 'turning.dart';

/// Our captains work from Azaz. So whoever wants to go back from Aleppo hears first whether one of them is near, and
/// nobody waits for a car that cannot come (RIDE-43).
class AskNearPage extends StatefulWidget {
  const AskNearPage({
    required this.session,
    required this.draft,
    required this.isFinding,
    required this.onYes,
    required this.onNo,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;
  final OrderDraft draft;

  /// The phone still looks where it is now.
  final bool isFinding;

  /// There is one, or it is the page of the price that has to say why there is no price.
  final VoidCallback onYes;

  /// None, for this price.
  final ValueChanged<int> onNo;
  final VoidCallback onBack;

  @override
  State<AskNearPage> createState() => _AskNearPageState();
}

class _AskNearPageState extends State<AskNearPage> {
  HeldPrice? _offer;
  Failed<Object?>? _failure;
  int _round = 0;
  late bool _wasOffline = widget.session.isOffline;

  @override
  void initState() {
    super.initState();
    final OrderDraft(:from, :to, :type) = widget.draft;
    _offer = widget.session.offerFor(from, to, type);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_ask());
    });
  }

  @override
  void didUpdateWidget(AskNearPage old) {
    super.didUpdateWidget(old);
    final isOffline = widget.session.isOffline;
    final isElsewhere =
        old.draft.from.spot != widget.draft.from.spot ||
        old.draft.to.spot != widget.draft.to.spot ||
        old.draft.type != widget.draft.type;
    if (isElsewhere) _offer = null;
    if (isElsewhere || old.isFinding && !widget.isFinding || _wasOffline && !isOffline && _failure != null) {
      unawaited(_ask());
    }
    _wasOffline = isOffline;
  }

  Future<void> _ask() async {
    final round = _round += 1;
    setState(() => _failure = null);
    // Asked about the place of an hour ago, the answer would be about somebody else.
    if (widget.isFinding) return;
    final OrderDraft(:from, :to, :type) = widget.draft;
    bool isPast() => !mounted || round != _round;
    final offer = await widget.session.offer(from, to, type);
    if (isPast()) return;
    switch (offer) {
      case Refused():
        return widget.onYes();
      case NotReachable():
        return setState(() => _failure = offer);
      case Got(:final value):
        setState(() => _offer = value);
        final answer = await widget.session.isCaptainNear(value);
        if (isPast()) return;
        switch (answer) {
          case Got(value: true):
            widget.onYes();
          case Got():
            widget.onNo(value.price);
          case final Failed<bool> failed:
            setState(() => _failure = failed);
        }
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final OrderDraft(:from, :to) = widget.draft;
    final offer = _offer;
    final line = offer?.line ?? const <Spot>[];
    final failure = _failure;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => MapPage(
        share: .31,
        onBack: widget.onBack,
        map: CityMap(
          MapScene(
            view: [from.spot, to.spot, ...line],
            mayLie: true,
            start: from.spot,
            end: to.spot,
            route: line,
          ),
          creditAbove: 29,
        ),
        foot: [
          if (failure is Refused)
            if (widget.session.teamPhone case final phone?)
              Button(text: texts.callToLook, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
          if (failure != null) Button(text: texts.askNearAgain, onPress: () => unawaited(_ask())),
        ],
        children: [
          if (failure == null) ...[
            one(Waiting(texts.askingNear)),
            one(Say(texts.nothingOrderedYet, isCentred: true)),
          ] else
            LineComes(
              child: Notice(
                kind: failure is NotReachable ? NoticeKind.offline : NoticeKind.warning,
                text: switch (failure) {
                  NotReachable() => texts.askingNeedsNet,
                  Refused(:final problem) when problem.code == 'too_many_tries' => askedTooOften(
                    texts,
                    problem,
                    widget.session.now,
                  ),
                  Refused() => failureText(texts, failure),
                },
              ),
            ),
          Travels(
            name: 'find',
            child: JourneyCard(
              from: startText(texts, pricedPlace(from, offer?.from), here: widget.session.here),
              to: placeText(texts, pricedPlace(to, offer?.to)),
            ),
          ),
          if (offer != null)
            LineComes(child: NameAndValue(texts.priceWholeCar, amount(offer.price), isLarge: true)),
        ],
      ),
    );
  }
}

/// Said before an order, and with what still helps: somebody of ours who looks for one on the phone.
class NobodyNearPage extends StatelessWidget {
  const NobodyNearPage({
    required this.session,
    required this.type,
    required this.price,
    required this.onAgain,
    required this.onOther,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;
  final CarType type;

  /// What it would have cost. Null where the order was refused and the price is no longer known.
  final int? price;
  final VoidCallback onAgain;

  /// The question was only about one type of car. One of the other type may stand around the corner.
  final ValueChanged<CarType> onOther;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final phone = session.teamPhone;
    final other = type == CarType.taxi ? CarType.private : CarType.taxi;
    return PaperPage(
      top: PageTop(onBack: onBack),
      isMiddle: true,
      foot: [
        if (phone != null)
          Button(text: texts.callToLook, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
        Button(
          text: texts.askNearAgain,
          kind: phone == null ? ButtonKind.main : ButtonKind.secondary,
          offline: session.isOffline,
          onPress: onAgain,
        ),
      ],
      children: [
        Nothing(
          picture: CarSide(type, width: 160, isGrey: true),
          title: texts.nobodyNear,
          text: texts.nobodyNearWhat(type.name),
        ),
        if (price case final price?) NameAndValue(texts.priceWholeCar, amount(price), isLarge: true),
        Button(
          text: texts.askForOtherCar(other.name),
          kind: ButtonKind.secondary,
          offline: session.isOffline,
          onPress: () => onOther(other),
        ),
      ],
    );
  }
}
