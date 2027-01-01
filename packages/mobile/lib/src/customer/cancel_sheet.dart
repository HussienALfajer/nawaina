import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../button.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../sheet.dart';
import '../syrian_time.dart';
import 'phone.dart';
import 'pieces.dart';
import 'ride.dart';
import 'session.dart';

/// Asks once more before a cancellation, because a captain may be on the way, and says what it costs before anything
/// is sent (RIDE-41).
Future<void> showCancel(BuildContext context, CustomerSession session) {
  final texts = Texts.of(context);
  final ask = _Ask(session);
  return showSheet<void>(
    context,
    title: '',
    follows: (by: Listenable.merge([session, ask]), title: () => ask.title(texts)),
    children: (_) => [_Cancel(ask)],
  ).whenComplete(ask.dispose);
}

/// What the sheet knows while it is open.
class _Ask extends ChangeNotifier {
  _Ask(this.session);
  final CustomerSession session;
  final _intention = Intention();
  bool isSending = false;
  Failed<CustomerRide>? failure;
  bool _isOver = false;

  /// What our server said when it refused: it costs more than this page had shown. It holds until the next state of the
  /// ride, which says it itself.
  ({int costs, CustomerRide? of})? _told;
  bool isDearer = false;

  /// What was on the page when the customer pressed. Nothing on it moves from then on, also while the sheet closes.
  ({CustomerRide? ride, DateTime at})? _pressed;

  CustomerRide? get ride => _pressed == null ? session.ride : _pressed!.ride;
  DateTime get now => _pressed?.at ?? session.now;
  bool get isSearch => ride?.stage == RideStage.searching;
  bool get isUnheard => !isSearch && (session.isOffline || failure is NotReachable);
  int get costs => max(
    _told != null && identical(_told!.of, session.ride) ? _told!.costs : 0,
    ride?.costOfCancelling(now).costs ?? 0,
  );

  String title(Texts texts) => isSearch
      ? texts.cancelOrderQuestion
      : isUnheard
      ? texts.cancelNotNow
      : costs > 0
      ? texts.cancelCostsTitle(amount(costs))
      : texts.cancelRideQuestion;

  /// Sends what the customer has read: nobody pays what the page did not say.
  Future<bool> send(int shown) async {
    isSending = true;
    failure = null;
    _pressed = (ride: session.ride, at: session.now);
    notifyListeners();
    final answer = await session.cancel(_intention.keyFor('${ride?.id} $shown'), shown: shown);
    if (_isOver) return false;
    isSending = false;
    if (answer is! Got) _pressed = null;
    switch (answer) {
      case Got():
        break;
      case Refused(:final problem) when problem.code == 'cancel_costs_more':
        _told = (costs: problem.costs ?? 0, of: session.ride);
        isDearer = true;
      case final Failed<CustomerRide> failed:
        failure = failed;
    }
    notifyListeners();
    return answer is Got;
  }

  @override
  void dispose() {
    _isOver = true;
    super.dispose();
  }
}

class _Cancel extends StatefulWidget {
  const _Cancel(this.ask);
  final _Ask ask;

  @override
  State<_Cancel> createState() => _CancelState();
}

class _CancelState extends State<_Cancel> {
  @override
  void initState() {
    super.initState();
    widget.ask.session.addListener(_onChange);
  }

  @override
  void dispose() {
    widget.ask.session.removeListener(_onChange);
    super.dispose();
  }

  /// The ride began or ended meanwhile, so there is nothing to ask any more.
  void _onChange() {
    final stage = widget.ask.ride?.stage;
    if (widget.ask.isSending ||
        const {RideStage.searching, RideStage.accepted, RideStage.arrived}.contains(stage)) {
      return;
    }
    if (mounted && (ModalRoute.of(context)?.isCurrent ?? false)) Navigator.of(context).pop();
  }

  Future<void> _send(int shown) async {
    final isCancelled = await widget.ask.send(shown);
    if (isCancelled && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ask = widget.ask;
    final ride = ask.ride;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        if (ask.isUnheard)
          ..._unheard(texts)
        else if (ask.isSearch || ride?.cancelling == null)
          ..._asBefore(texts)
        else
          ..._priced(texts, ride!),
      ],
    );
  }

  void _stay() => Navigator.of(context).pop();

  /// Nothing waits on the phone to be sent later: then the ride would be cancelled when nobody expects it any more.
  List<Widget> _unheard(Texts texts) {
    final ask = widget.ask;
    final phone = ask.session.kept.home?.supportPhone;
    final name = ask.ride?.captain?.firstName ?? texts.theCaptain;
    final isHere = ask.ride?.stage == RideStage.arrived;
    return [
      Notice(
        kind: NoticeKind.offline,
        text: [
          isHere ? texts.cancelNotNowHere(name) : texts.cancelNotNowWay(name),
          if (phone == null) texts.cancelWhenBack else texts.callToCancel,
          if (ask.costs > 0) texts.callToCancelCosts(amount(ask.costs)),
          if (phone != null) texts.callTimeCounts,
        ].join(' '),
      ),
      if (phone != null)
        Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
      Button(text: texts.goOnWithRide, kind: ButtonKind.quiet, onPress: _stay),
    ];
  }

  List<Widget> _priced(Texts texts, CustomerRide ride) {
    final ask = widget.ask;
    final name = ride.captain?.firstName ?? texts.theCaptain;
    final costs = ask.costs;
    final minutes = ride.terms?.freeCancelMinutes ?? 0;
    final say = costs > 0
        ? [
            if (ride.stage == RideStage.arrived)
              texts.cancelHereCosts(name)
            else if (minutes > 0)
              texts.cancelWayCosts(texts.minutesAlone(minutes), name)
            else
              texts.cancelOnWay(name),
            texts.heGetsAll,
          ].join(' ')
        : switch (ride.costOfCancelling(ask.now).why) {
            FreeBecause.justAccepted => texts.cancelFreeWhat(syrianTime(ride.cancelling!.freeUntil)),
            FreeBecause.late => texts.cancelLateWhat(name),
            FreeBecause.notNearer => texts.cancelFreeFar,
            _ => '${texts.cancelFree}.',
          };
    return [
      if (ask.isDearer && costs > 0)
        Notice(kind: NoticeKind.warning, text: texts.cancelDearerNow(amount(costs))),
      if (ask.failure case final failure?) Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
      Say(say),
      Button(text: costs > 0 ? texts.goOnWithRide : texts.noGoOnWithRide, onPress: _stay),
      Button(
        text: texts.yesCancelRide,
        kind: ButtonKind.danger,
        busy: ask.isSending,
        onPress: () => unawaited(_send(costs)),
      ),
    ];
  }

  /// A search, where nobody is on the way yet, and a ride from a server that names no costs.
  List<Widget> _asBefore(Texts texts) {
    final ask = widget.ask;
    final ride = ask.ride;
    final captain = ride?.captain;
    return [
      if (ask.session.isOffline || ask.failure is NotReachable)
        Notice(kind: NoticeKind.offline, text: texts.searchingOffline)
      else if (ask.failure case final failure?)
        Notice(kind: NoticeKind.error, text: failureText(texts, failure))
      else
        Say(
          ask.isSearch || captain == null
              ? texts.cancelOrderWhat
              : ride?.stage == RideStage.arrived
              ? texts.cancelRideHere(captain.firstName)
              : captain.minutes == null
              ? texts.cancelRideThere(captain.firstName)
              : texts.cancelRideWhat(captain.firstName, texts.minutes(max(1, captain.minutes!))),
        ),
      Button(
        text: ask.isSearch ? texts.yesCancelOrder : texts.yesCancelRide,
        kind: ButtonKind.danger,
        busy: ask.isSending,
        onPress: () => unawaited(_send(0)),
      ),
      Button(
        text: ask.isSearch ? texts.goOnSearching : texts.noIWait,
        kind: ButtonKind.quiet,
        onPress: _stay,
      ),
    ];
  }
}
