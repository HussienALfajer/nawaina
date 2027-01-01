import 'dart:async';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show CaptainMoneyHandover, DeletionBlocked2, RideSummary;

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../calls/call_button.dart';
import '../calls/call_keeper.dart';
import '../calls/call_page.dart';
import '../calls/call_ways.dart';
import '../cases/complain_page.dart';
import '../cases/complaint_page.dart';
import '../customer/account_page.dart' show AboutAppPage, LicencesPage;
import '../customer/map_file.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/turning.dart';
import '../floating_bar.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../leaving/leave_sheet.dart';
import '../look_choice.dart';
import '../notice.dart';
import '../penalties/penalty_page.dart';
import '../pressable.dart';
import '../safety/help.dart';
import '../sheet.dart';
import '../signed_in.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../writing/talk_page.dart';
import 'captain_api.dart';
import 'end_pages.dart';
import 'joining/car_form.dart';
import 'joining/paper_now.dart';
import 'joining/papers.dart';
import 'joining/shoot_page.dart';
import 'kept.dart';
import 'money/balance_page.dart';
import 'money/earnings_page.dart';
import 'money/pieces.dart';
import 'money/purse.dart';
import 'money/words.dart';
import 'other_pages.dart';
import 'own_rating_page.dart';
import 'pieces.dart';
import 'ready_page.dart';
import 'ride_pages.dart';
import 'session.dart';
import 'work.dart' show CaptainRide;
import 'work_pages.dart';
import 'working/car_pages.dart';
import 'working/own_papers_page.dart';
import 'working/stop_page.dart';

enum CaptainTab { home, rides, help, account }

/// A page that lies over the four of the bar.
sealed class _Page {
  const _Page(this.id);
  final String id;
}

class _Before extends _Page {
  const _Before(this.ride) : super('sub:ride');
  final RideSummary ride;
}

/// What went wrong on a ride of before.
class _Complain extends _Page {
  const _Complain(this.ride, this.kind) : super('sub:ride:complain');
  final RideSummary ride;
  final String kind;
}

class _Case extends _Page {
  const _Case(this.caseId) : super('sub:case:$caseId');
  final String caseId;
}

class _Penalty extends _Page {
  const _Penalty(this.penaltyId) : super('sub:penalty:$penaltyId');
  final String penaltyId;
}

class _Car extends _Page {
  const _Car() : super('sub:car');
}

class _OtherCar extends _Page {
  const _OtherCar() : super('sub:car:other');
}

class _CarPapers extends _Page {
  const _CarPapers() : super('sub:car:papers');
}

class _Papers extends _Page {
  const _Papers() : super('sub:papers');
}

class _Appeal extends _Page {
  const _Appeal() : super('appeal');
}

/// Whose picture is taken.
enum _Of { captain, otherCar, appeal }

/// The camera. Every opened one is a page of its own.
class _Shoot extends _Page {
  _Shoot(this.of, this.kind, this.parts) : super('shoot:${_count += 1}');
  final _Of of;

  /// Null for what an appeal shows.
  final PaperKind? kind;
  final List<int> parts;
  static int _count = 0;
}

class _Balance extends _Page {
  const _Balance() : super('sub:balance');
}

class _Earnings extends _Page {
  const _Earnings() : super('sub:earnings');
}

class _Voice extends _Page {
  const _Voice() : super('sub:voice');
}

class _Ready extends _Page {
  const _Ready() : super('sub:ready');
}

class _Team extends _Page {
  const _Team() : super('sub:team');
}

class _Stars extends _Page {
  const _Stars() : super('sub:stars');
}

class _AboutApp extends _Page {
  const _AboutApp() : super('sub:app');
}

class _Licences extends _Page {
  const _Licences(this.title, this.names) : super('sub:app:licences');
  final String title;
  final List<String>? names;
}

/// All that a signed-in captain sees: the four pages of the bar, and the order and the ride, which come to the
/// front by themselves.
class CaptainShell extends StatefulWidget {
  const CaptainShell({
    required this.api,
    required this.client,
    required this.person,
    required this.kept,
    required this.look,
    required this.after,
    required this.isLeaving,
    required this.onSignedOut,
    required this.onSignOut,
    required this.onGone,
    super.key,
  });

  final Api api;
  final http.Client client;
  final SignedIn person;
  final KeptCaptain kept;
  final LookChoice? look;

  /// How long the first contents wait, while the city still covers them.
  final Duration after;

  /// The person has left, and the page only falls away.
  final bool isLeaving;

  /// The server does not know this phone any more.
  final VoidCallback onSignedOut;
  final VoidCallback onSignOut;

  /// They deleted the account.
  final void Function({required bool wasSuspended}) onGone;

  @override
  State<CaptainShell> createState() => _CaptainShellState();
}

class _CaptainShellState extends State<CaptainShell> with WidgetsBindingObserver {
  late final _session = CaptainSession(
    CaptainApi(widget.api, widget.person.token, onSignedOut: () => widget.onSignedOut()),
    widget.kept,
  );

  CaptainTab _tab = CaptainTab.home;
  final _stack = <_Page>[];

  /// The last step led back.
  bool _isBack = false;

  /// The page of the alarm lies over everything but an order, as long as the captain looks at it.
  bool _showsHelp = false;

  /// The conversation of the ride lies over its page, until something happens to the ride.
  bool _talks = false;

  late Duration _after = widget.after;

  /// The question whether somebody is still there is open.
  bool _isAsking = false;
  late String _shown = _pageId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _session
      ..addListener(_onSession)
      ..start();
    unawaited(MapFile.load(widget.client));
  }

  @override
  void didUpdateWidget(CaptainShell old) {
    super.didUpdateWidget(old);
    if (widget.isLeaving && !old.isLeaving) {
      _session
        ..removeListener(_onSession)
        ..leave();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _session.dispose();
    _car.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (widget.isLeaving) return;
    if (state == AppLifecycleState.paused) _session.rest();
    if (state == AppLifecycleState.resumed) {
      _session.wake();
      unawaited(MapFile.load(widget.client));
    }
  }

  // --- which page stands there

  static const _tabs = ['home', 'rides', 'help', 'account'];

  String get _pageId {
    if (!_session.kept.isPrepared) return 'prepare';
    if (_session.wasLate) return 'lost';
    if (_session.offer != null) return 'offer';
    if (_showsHelp) return 'sos';
    if (_talks && _ofWay.contains(_pageBelowHelp)) return 'talk';
    return _pageBelowHelp;
  }

  String get _pageBelowHelp {
    if (_session.left != null) return 'left';
    if (_session.ride case final ride?) {
      return switch (ride.stage) {
        RideStage.accepted || RideStage.searching => 'go',
        RideStage.arrived => 'arrived',
        // The right code shows itself for a moment.
        RideStage.inProgress when _session.isCodeRight => 'arrived',
        RideStage.inProgress => _session.isAtCash ? 'cash' : 'riding',
        RideStage.completed => 'fin',
        _ => 'end',
      };
    }
    return _stack.lastOrNull?.id ??
        (_tab != CaptainTab.home
            ? _tabs[_tab.index]
            : _session.suspension != null
            ? 'stop'
            : _session.atWork
            ? 'idle'
            : 'off');
  }

  static const _ofBar = {'idle', 'off', 'stop', 'rides', 'help', 'account'};
  static const _ofRide = {'offer', 'lost', 'go', 'arrived', 'riding', 'cash', 'fin', 'end', 'left', 'talk'};

  /// Where customer and captain can write to each other.
  static const _ofWay = {'go', 'arrived', 'riding'};

  void _onSession() {
    if (!mounted) return;
    _followCall();
    // Closed while nobody looked at its page: the red line goes away with it.
    if (_session.alarm.isClosed && !_showsHelp) return _session.alarm.forget();
    if (_showsHelp && !_session.alarm.isOpen && !_session.alarm.isClosed) _showsHelp = false;
    _followOffice();
    // Whoever is asked for help goes on hearing how the ride ended.
    if (_showsHelp && _pageBelowHelp == 'end' && _below != 'end') _showsHelp = false;
    if (_pageBelowHelp != _below ||
        _session.hasNewDestination && !_hadNewDestination ||
        _session.ride?.wrongCode == 'asked' && !_wasAsked) {
      _talks = false;
    }
    _below = _pageBelowHelp;
    final now = _pageId;
    if (now != _shown) {
      // Every sheet asked about something that is over.
      _closeSheets();
      if (_ofRide.contains(now)) {
        // An order, and whatever happens to a ride, comes to the front.
        _stack.clear();
        _tab = CaptainTab.home;
        _isBack = false;
        if (!_ofRide.contains(_shown) || now == 'end') unawaited(HapticFeedback.heavyImpact());
      }
      _shown = now;
    } else if (_session.hasNewDestination != _hadNewDestination && _session.hasNewDestination) {
      _closeSheets();
      unawaited(HapticFeedback.heavyImpact());
    } else if (_session.ride?.wrongCode == 'asked' && !_wasAsked) {
      _closeSheets();
      unawaited(HapticFeedback.heavyImpact());
    }
    _hadNewDestination = _session.hasNewDestination;
    _wasAsked = _session.ride?.wrongCode == 'asked';
    setState(() {});
    // Not over an order: whoever answers that one is there.
    if (_session.asksUntil != null && !_isAsking && _session.offer == null) unawaited(_askIfHere());
    if (_session.asksUntil == null && _isAsking) _closeSheets();
    if (_session.carIsBusy != null && !_showsBusyCar) unawaited(_showBusyCar());
    if (_awaited != null) _followAwaited();
    _followMoney();
  }

  late String _below = _pageBelowHelp;

  /// The button of emergencies. During an open alarm it only leads to its page (AC-14 of S-023).
  Future<void> _help() async {
    if (_session.alarm.isOpen) return _openHelp();
    _asksHelp = true;
    final hasCalled = await askForHelp(context, _session);
    _asksHelp = false;
    if (hasCalled) _openHelp();
  }

  void _openHelp() {
    if (!mounted) return;
    setState(() {
      _showsHelp = true;
      _shown = _pageId;
    });
  }

  void _leaveHelp() {
    setState(() {
      _showsHelp = false;
      _shown = _pageId;
    });
    _session.alarm.forget();
  }

  /// Somebody calls, or the call is over: a sheet would lie above its page, or asks about something that is past. Only
  /// the question whether somebody is in danger stays.
  void _followCall() {
    final isOn = _session.calls.isOn;
    if (isOn == _wasCalling) return;
    _wasCalling = isOn;
    if (isOn) FocusManager.instance.primaryFocus?.unfocus();
    if (!_asksHelp && !_showsHelp) _closeSheets();
  }

  /// The page of an alarm is never covered, and the call has a line above it.
  Widget? _callOverAlarm() => !_showsHelp || _session.calls.stage == null
      ? null
      : CallStrip(
          _session,
          ask: (what) => unawaited(showHindrance(context, _session, what, onWrite: _writeInstead)),
        );

  /// From the page of the alarm, which goes behind its red line: the conversation would stay hidden below it.
  void _writeInstead() {
    if (_session.calls.stage == CallStage.coming) _session.calls.refuse();
    _leaveHelp();
    _talk(isOpen: true);
  }

  bool _wasCalling = false;
  bool _asksHelp = false;
  void _call() => unawaited(callOther(context, _session, onWrite: () => _talk(isOpen: true)));

  void _talk({required bool isOpen}) {
    if (isOpen) _session.calls.seeMissed();
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _talks = isOpen;
      _shown = _pageId;
    });
  }

  late DateTime? _suspendedAt = _session.suspension?.at;

  /// Suspended, or working again, comes to the front. Whoever holds a paper before the camera finishes that first.
  void _followOffice() {
    final at = _session.suspension?.at;
    if (at != _suspendedAt) {
      _suspendedAt = at;
      _stack.removeWhere((page) => page is! _Shoot || page.of == _Of.appeal);
      _tab = CaptainTab.home;
      _isBack = false;
    }
    final state = _session.office.changeState;
    _stack.removeWhere(
      (page) => switch (page) {
        _CarPapers() => state != 'draft',
        _Shoot(of: _Of.otherCar) => state != 'draft' && state != 'sent',
        _ => false,
      },
    );
  }

  /// The newer paper whose pictures were all taken a moment ago.
  PaperKind? _awaited;

  /// Says that it is there. Where it takes longer, its row and its notice say how far it is.
  void _followAwaited() {
    final kind = _awaited!;
    switch (_session.office.newerOf(kind)?.look) {
      case PaperLook.sending:
        return;
      case PaperLook.arrived when _ofRide.contains(_pageId):
        _awaited = null;
      case PaperLook.arrived:
        _awaited = null;
        final texts = Texts.of(context);
        unawaited(
          showSheet<void>(
            context,
            title: texts.newerIsHere,
            children: (context) => [
              Notice(kind: NoticeKind.success, text: texts.newerIsHereWhat(kind.title(texts))),
              Button(
                text: texts.fine,
                kind: ButtonKind.secondary,
                onPress: () => Navigator.of(context).pop(),
              ),
            ],
          ),
        );
      default:
        _awaited = null;
    }
  }

  bool _showsBusyCar = false;

  /// Two captains share a car, and the other one is at work. Trying again is one press away.
  Future<void> _showBusyCar() async {
    _showsBusyCar = true;
    final texts = Texts.of(context);
    final phone = _session.kept.home?.supportPhone;
    await showSheet<void>(
      context,
      title: texts.carIsBusy,
      children: (context) => [
        Say(texts.carIsBusyWhat(ltr(_session.car?.plate ?? ''))),
        ListenableBuilder(
          listenable: _session,
          builder: (context, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.close,
            children: [
              if (_session.trouble case final trouble? when !_session.isOffline)
                LineComes(
                  child: Notice(kind: NoticeKind.error, text: failureText(texts, trouble)),
                )
              else if ((_session.carIsBusy ?? 0) > 1 && !_session.isStartingWork)
                LineComes(
                  child: Notice(kind: NoticeKind.warning, text: texts.carStillBusy),
                ),
              Button(
                text: texts.tryCarAgain,
                busy: _session.isStartingWork,
                offline: _session.isOffline,
                onPress: () => unawaited(_session.startWork()),
              ),
            ],
          ),
        ),
        Button(text: texts.iWait, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
        if (phone != null)
          Center(
            child: UnderlinedAction(
              texts.whoDrivesIt,
              colour: coloursOf(context).bad,
              onPress: () => unawaited(dial(phone)),
            ),
          ),
      ],
    );
    _showsBusyCar = false;
    if (mounted && !widget.isLeaving) _session.forgetBusyCar();
  }

  bool _asksMoney = false;
  bool _moneyWasClosed = false;

  /// The question of a shop, or what became of it, rises over whatever stands there. A ride is never disturbed: then
  /// the question is a yellow line afterwards (CAP-15).
  void _followMoney() {
    if (!mounted || widget.isLeaving) return;
    final purse = _session.purse;
    final one = purse.asked;
    if (one == null) return;
    final page = _pageId;
    if (page == 'sos') return;
    if (_ofRide.contains(page)) {
      if (purse.stateOf(one) == HandoverState.waiting) purse.putAside(one);
      return;
    }
    if (_asksMoney || _isAsking || page == 'prepare' || _stack.lastOrNull is _Shoot) return;
    unawaited(_askMoney(one));
  }

  Future<void> _askMoney(CaptainMoneyHandover one) async {
    final purse = _session.purse;
    var shown = one;
    _asksMoney = true;
    _closeSheets();
    _moneyWasClosed = false;
    unawaited(HapticFeedback.heavyImpact());
    final texts = Texts.of(context);
    // A finger may already be on its way to the yes, so another amount never takes the place of this one.
    CaptainMoneyHandover now() => shown = purse.followed(shown);
    await showSheet<void>(
      context,
      title: '',
      follows: (by: _session, title: () => titleOfHandover(texts, now(), purse.stateOf(shown))),
      children: (context) =>
          handoverSheet(context, _session, now(), onDone: () => Navigator.of(context).pop()),
    );
    _asksMoney = false;
    if (!mounted || widget.isLeaving) return;
    // What the app closed for something else than a ride comes back after it.
    if (!_moneyWasClosed) purse.putAside(shown);
    _onSession();
  }

  bool _hadNewDestination = false;
  bool _wasAsked = false;

  void _closeSheets() {
    _wasClosed = _moneyWasClosed = true;
    Navigator.of(context).popUntil((route) => route.isFirst);
  }

  /// The app closed the question itself, and nobody has answered it.
  bool _wasClosed = false;

  /// After two orders without an answer. Closing it is an answer too: somebody is there.
  Future<void> _askIfHere() async {
    _isAsking = true;
    _closeSheets();
    _wasClosed = false;
    final texts = Texts.of(context);
    final stops = await showSheet<bool>(
      context,
      title: texts.stillHere,
      children: (context) => [
        Say(texts.stillHereWhat),
        Button(text: texts.yesHere, onPress: () => Navigator.of(context).pop(false)),
        Button(
          text: texts.stopWork,
          kind: ButtonKind.secondary,
          onPress: () => Navigator.of(context).pop(true),
        ),
        EverySecond(
          builder: (context) {
            final until = _session.asksUntil;
            return Say(
              texts.stillHereEnds(clockOf(until == null ? Duration.zero : until.difference(_session.now))),
            );
          },
        ),
      ],
    );
    _isAsking = false;
    if (!mounted || widget.isLeaving || _wasClosed || _session.asksUntil == null) return;
    if (stops ?? false) {
      _session.stopWork();
    } else {
      await _session.sayHere();
    }
  }

  void _open(_Page page) => setState(() {
    _after = Duration.zero;
    _isBack = false;
    _stack.add(page);
    _shown = _pageId;
  });

  void _openCase(String id) => _open(_Case(id));
  void _openPenalty(String id) => _open(_Penalty(id));

  /// In the place of the page in front: back from there leads to the ride, not to what was sent.
  void _instead(_Page page) => setState(() {
    _isBack = false;
    _stack
      ..removeLast()
      ..add(page);
    _shown = _pageId;
  });

  void _back() {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _isBack = true;
      if (_stack.isNotEmpty) _stack.removeLast();
      _shown = _pageId;
    });
    if (_stack.lastOrNull case _Car() || _Papers()) unawaited(_session.askAbout());
    _followMoney();
  }

  // --- papers, car and appeal

  /// Off work nobody tells the phone what the office has done meanwhile.
  void _openOffice(_Page page) {
    _session.office.forgetFailure();
    unawaited(_session.askAbout());
    _open(page);
  }

  void _photograph(PaperKind kind) => _shoot(_Of.captain, _session.office.newerOf(kind), kind);
  void _photographOfCar(PaperKind kind) =>
      _shoot(_Of.otherCar, _session.office.carPapers.where((one) => one.kind == kind).firstOrNull, kind);

  void _shoot(_Of of, PaperNow? paper, PaperKind kind) {
    final lacks = paper?.lacks ?? const <int>[];
    final all = [for (var part = 1; part <= kind.parts(Texts.of(context)).length; part += 1) part];
    _session.office.forgetFailure();
    _open(_Shoot(of, kind, lacks.isEmpty ? all : lacks));
  }

  Future<void> _keep(_Shoot page, int part, Uint8List picture) async {
    final office = _session.office;
    if (page.of == _Of.appeal) return office.addPicture(picture);
    await office.keepPicture(page.kind!, part, picture, isOfOtherCar: page.of == _Of.otherCar);
  }

  void _photographed(_Shoot page) {
    if (_stack.lastOrNull == page) _back();
    if (page.of != _Of.captain) return;
    _awaited = page.kind;
    _followAwaited();
  }

  final _car = CarForm();

  void _nameCar({required bool isAnew}) {
    if (isAnew) {
      if (_session.office.changeState == 'rejected') _car.fill(null);
    } else {
      _car.fill(_session.office.change?.car);
    }
    _session.office.forgetFailure();
    _open(const _OtherCar());
  }

  Future<void> _carNamed() async {
    FocusManager.instance.primaryFocus?.unfocus();
    if (!await _session.office.nameCar(_car.toCar()) || !mounted || widget.isLeaving) return;
    _car.fill(null);
    // Whoever went back meanwhile finds the car on its page.
    if (_stack.lastOrNull is! _OtherCar) return;
    setState(() {
      _isBack = _stack.any((page) => page is _CarPapers);
      _stack
        ..removeWhere((page) => page is _OtherCar || page is _CarPapers)
        ..add(const _CarPapers());
      _shown = _pageId;
    });
  }

  Future<void> _aboutMe() async {
    final texts = Texts.of(context);
    final sends = await showSheet<bool>(
      context,
      title: texts.aboutMeTitle,
      children: (context) => aboutMeSheet(context, _session, widget.person),
    );
    if ((sends ?? false) && mounted && !widget.isLeaving) _photograph(PaperKind.portrait);
  }

  // --- leaving for good

  Future<void> _delete() async {
    final hasUnsent = ValueNotifier(_session.hasUnsent);
    void follow() => hasUnsent.value = _session.hasUnsent;
    _session.addListener(follow);
    final how = await askToLeave(
      context,
      _session.api,
      isCustomer: false,
      now: () => _session.now,
      office: _session.kept.home?.office,
      hasUnsent: hasUnsent,
      knowsRide: (id) => _session.kept.rides.any((one) => one.id == id),
    );
    _session.removeListener(follow);
    hasUnsent.dispose();
    if (!mounted || widget.isLeaving) return;
    switch (how) {
      case Gone(:final wasSuspended):
        widget.onGone(wasSuspended: wasSuspended);
      case Opens(:final what):
        _openWhatWaits(what);
      case null:
        break;
    }
  }

  void _openWhatWaits(DeletionBlocked2 what) {
    final ride = _session.kept.rides.where((one) => one.id == what.rideId).firstOrNull;
    switch (what.reason.toJson()) {
      case 'ride':
        _choose(CaptainTab.home);
        _session.wake();
      case 'alarm':
        if (_session.alarm.isOpen) _openHelp();
      case 'handover':
        _open(const _Balance());
        _session.purse.askAgain();
      case _ when (what.isMine ?? false) || (what.canAnswer ?? false):
        _openCase(what.caseId!);
      case _ when ride != null:
        _open(_Before(ride));
    }
  }

  void _choose(CaptainTab tab) {
    setState(() {
      _after = Duration.zero;
      _stack.clear();
      _tab = tab;
      _shown = _pageId;
    });
    if (tab == CaptainTab.account) unawaited(_session.askOwnRating());
    // The answer to a report may be there.
    if (tab == CaptainTab.rides) unawaited(_session.askRides());
  }

  void _prepared() {
    unawaited(_session.kept.keepPrepared());
    setState(() {
      _after = Duration.zero;
      _shown = _pageId;
    });
    _followMoney();
  }

  void _endAndStop() {
    _session
      ..closeRide()
      ..stopWork();
  }

  Widget _page(String id) {
    final session = _session;
    void openCar() => _openOffice(const _Car());
    void openReady() => _open(const _Ready());
    void openRides() => _choose(CaptainTab.rides);
    void openBalance() => _open(const _Balance());
    void openEarnings() => _open(const _Earnings());
    void help() => unawaited(_help());
    void talk() => _talk(isOpen: true);
    return switch (id) {
      'prepare' => ReadyPage(session: session, after: _after, onReady: _prepared, onBack: null),
      'offer' => OfferPage(key: ValueKey(session.offer!.id), session: session, offer: session.offer!),
      'lost' => LatePage(onDone: session.closeLate),
      'sos' => AlarmPage(who: session, onBack: _leaveHelp),
      'left' => LeftPage(session: session),
      'talk' => RideTalkPage(
        who: session,
        name: session.ride!.name,
        state: _howFar(session.ride!),
        // It is only open as long as the ride is on.
        onTeam: () {},
        onBack: () => _talk(isOpen: false),
        onCall: _call,
      ),
      'go' => GoPage(session: session, ride: session.ride!, onTalk: talk, onCall: _call, onHelp: help),
      'arrived' => ArrivedPage(
        session: session,
        ride: session.ride!,
        onTalk: talk,
        onCall: _call,
        onHelp: help,
      ),
      'riding' => RidingPage(
        session: session,
        ride: session.ride!,
        onTalk: talk,
        onCall: _call,
        onHelp: help,
      ),
      'cash' => CashPage(session: session, ride: session.ride!, onHelp: help),
      'fin' => FinishedPage(
        session: session,
        ride: session.ride!,
        onGoOn: session.closeRide,
        onStop: _endAndStop,
      ),
      'end' => CaptainEnded(
        session: session,
        ride: session.ride!,
        onGoOn: session.closeRide,
        onStop: _endAndStop,
      ),
      'stop' => StopPage(
        session: session,
        suspension: session.suspension!,
        onPhotograph: _photograph,
        onAppeal: () {
          session.office.forgetFailure();
          _open(const _Appeal());
        },
        onHelp: help,
        onCase: _openCase,
        onPenalty: _openPenalty,
        onBalance: openBalance,
      ),
      'idle' => IdlePage(
        session: session,
        onCase: _openCase,
        onPenalty: _openPenalty,
        onRides: openRides,
        onBalance: openBalance,
        onHelp: help,
        onPhotograph: _photograph,
      ),
      'off' => OffPage(
        session: session,
        onCase: _openCase,
        onPenalty: _openPenalty,
        after: _after,
        onRides: openRides,
        onCar: openCar,
        onReady: openReady,
        onBalance: openBalance,
        onHelp: help,
        onPhotograph: _photograph,
      ),
      'rides' => CaptainRidesPage(
        session: session,
        onRide: (ride) => _open(_Before(ride)),
        onWork: () => _choose(CaptainTab.home),
        onEarnings: openEarnings,
      ),
      'help' => CaptainHelpPage(session: session, onReady: openReady, onTeam: () => _open(const _Team())),
      'account' => CaptainAccountPage(
        session: session,
        person: widget.person,
        look: widget.look,
        onAboutMe: () => unawaited(_aboutMe()),
        onBalance: openBalance,
        onEarnings: openEarnings,
        onRating: () => _open(const _Stars()),
        onCar: openCar,
        onPapers: () => _openOffice(const _Papers()),
        onReady: openReady,
        onVoice: () => _open(const _Voice()),
        onAboutApp: () => _open(const _AboutApp()),
        onSignOut: widget.onSignOut,
        onDelete: () => unawaited(_delete()),
      ),
      _ => switch (_stack.last) {
        _Before(:final ride) => RideOfCaptain(
          session: session,
          ride: session.kept.rides.where((one) => one.id == ride.id).firstOrNull ?? ride,
          onComplain: (kind) => _open(_Complain(ride, kind)),
          onCase: _openCase,
          onTeam: () => _open(const _Team()),
          onBack: _back,
        ),
        _Complain(:final ride, :final kind) => ComplainPage(
          who: session,
          ride: ride,
          kind: kind,
          onSent: (made) => _instead(_Case(made.id)),
          onBack: _back,
        ),
        _Case(:final caseId) => ComplaintPage(
          who: session,
          id: caseId,
          onTeam: () => _open(const _Team()),
          balance: session.purse.money == null ? null : signed(session.purse.money!.balance),
          onBack: _back,
        ),
        _Penalty(:final penaltyId) => PenaltyPage(
          who: session,
          id: penaltyId,
          onTeam: () => _open(const _Team()),
          onBack: _back,
        ),
        _Car() => CarPage(
          session: session,
          onBack: _back,
          onOtherCar: () => _nameCar(isAnew: true),
          onPapers: () => _open(const _CarPapers()),
          onPhotograph: _photographOfCar,
        ),
        _OtherCar() => OtherCarPage(
          form: _car,
          office: session.office,
          onBack: _back,
          onNext: () => unawaited(_carNamed()),
        ),
        _CarPapers() => OtherCarPapersPage(
          office: session.office,
          onBack: _back,
          onPhotograph: _photographOfCar,
          onCorrect: () => _nameCar(isAnew: false),
        ),
        _Papers() => OwnPapersPage(session: session, onBack: _back, onPhotograph: _photograph),
        _Appeal() => AppealPage(
          office: session.office,
          reason: session.suspension?.reason ?? '',
          onBack: _back,
          onPicture: () => _open(_Shoot(_Of.appeal, null, const [1])),
          onSent: _back,
        ),
        final _Shoot page => ShootPage(
          kind: page.kind,
          parts: page.parts,
          onPicture: (part, picture) => _keep(page, part, picture),
          onDone: () => _photographed(page),
          onClose: _back,
        ),
        _Balance() => BalancePage(
          session: session,
          onBack: _back,
          onHelp: () => _choose(CaptainTab.help),
          onCase: _openCase,
          onPenalty: _openPenalty,
        ),
        _Earnings() => EarningsPage(session: session, onBack: _back),
        _Team() => TeamTalkPage(who: session, onBack: _back),
        _Stars() => OwnRatingPage(session: session, onBack: _back),
        _Voice() => VoicePage(session: session, onBack: _back),
        _Ready() => ReadyPage(session: session, after: Duration.zero, onReady: null, onBack: _back),
        _AboutApp() => AboutAppPage(
          captain: true,
          onLicences: (title, names) => _open(_Licences(title, names)),
          onBack: _back,
        ),
        _Licences(:final title, :final names) => LicencesPage(title: title, names: names, onBack: _back),
      },
    };
  }

  /// Below the name of the customer.
  String _howFar(CaptainRide ride) {
    final texts = Texts.of(context);
    return ride.stage == RideStage.inProgress
        ? texts.rideTo(placeText(texts, ride.to))
        : texts.nameWaitsAt(placeText(texts, ride.from));
  }

  /// `kindOf` of the drawing.
  Turn _turn(String a, String b) {
    if (a == 'prepare') return Turn.push;
    if (b == 'offer' || b == 'sos') return Turn.rise;
    if (a == 'sos') return Turn.drop;
    if (b == 'talk') return a == 'offer' ? Turn.drop : Turn.push;
    if (a == 'talk' && _ofWay.contains(b)) return Turn.pop;
    if (a == 'offer') return b == 'go' ? Turn.circle : Turn.drop;
    // A step that the server did not take leads back.
    if (b == 'go' || b == 'arrived' && a != 'go') return Turn.pop;
    if (b == 'arrived') return Turn.push;
    if (b == 'riding' && a == 'cash') return Turn.pop;
    if (b == 'riding' || b == 'cash') return Turn.circle;
    if (a == 'cash') return b == 'fin' ? Turn.fade : Turn.drop;
    if (b == 'end' || b == 'left') return Turn.rise;
    if (a == 'fin' || a == 'end' || a == 'left' || a == 'lost' || b == 'off') {
      return b == 'off' && _tabs.contains(a) ? Turn.pop : Turn.drop;
    }
    if (a == 'off' && b == 'idle') return Turn.circle;
    bool rises(String page) => page == 'appeal' || page.startsWith('shoot');
    if (rises(b) && !(_isBack && rises(a))) return Turn.rise;
    if (rises(a)) return Turn.drop;
    if (a.startsWith('sub') || b.startsWith('sub')) {
      return _isBack || !b.startsWith('sub') ? Turn.pop : Turn.push;
    }
    int order(String page) => const {'off', 'idle', 'stop'}.contains(page) ? 0 : _tabs.indexOf(page);
    final (i, j) = (order(a), order(b));
    return i < 0 || j < 0 || i == j ? Turn.fade : (j > i ? Turn.push : Turn.pop);
  }

  String _lastArrived(Texts texts, DateTime? at) =>
      at == null ? texts.retriesAlone : lastArrived(texts, at, _session.now);

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final id = _pageId;
    final hasBar = _ofBar.contains(id);
    final bottom = MediaQuery.paddingOf(context).bottom;
    // The other pages say it themselves, beside what it means there.
    final strip = !_session.isOffline
        ? null
        : switch (id) {
            'go' || 'riding' => texts.netStripRide,
            'off' ||
            'stop' ||
            'help' ||
            'account' ||
            'end' ||
            'appeal' ||
            'sub:car:other' => texts.retriesAlone,
            'sub:papers' || 'sub:car:papers' => texts.picturesWaitHere,
            'sub:balance' => switch (_session.kept.money.at) {
              final at? => texts.lastArrived(syrianTime(at)),
              _ => texts.retriesAlone,
            },
            'sub:earnings' => _lastArrived(texts, _session.income.shown?.now),
            _ => null,
          };
    final isCalled = _session.calls.stage != null && id != 'sos';
    return PopScope(
      canPop:
          !isCalled && (id == 'idle' || id == 'off' || id == 'stop' || id == 'prepare') || widget.isLeaving,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (isCalled) return _session.calls.closePage();
        if (id == 'talk') return _talk(isOpen: false);
        if (_ofRide.contains(id)) return;
        if (id == 'sos') return _leaveHelp();
        if (_stack.isNotEmpty) {
          _back();
        } else {
          _choose(CaptainTab.home);
        }
      },
      child: Scaffold(
        backgroundColor: coloursOf(context).ground,
        body: Stack(
          fit: StackFit.expand,
          children: [
            UnderHelp(
              strip: _session.alarm.isOpen && id != 'sos' && id != 'offer'
                  ? HelpStrip(_session.alarm, onOpen: _openHelp)
                  : id == 'sos'
                  ? _callOverAlarm()
                  : null,
              child: UnderStrip(
                strip: strip,
                child: Turning(at: id, turn: _turn, child: _page(id)),
              ),
            ),
            PositionedDirectional(
              start: 14,
              end: 14,
              bottom: 14 + bottom,
              child: FloatingBar(
                tabs: [
                  (word: texts.tabWork, icon: LookIcons.taxi),
                  (word: texts.tabRides, icon: LookIcons.time),
                  (word: texts.tabHelp, icon: LookIcons.messages),
                  (word: texts.myAccount, icon: LookIcons.account),
                ],
                chosen: _tab.index,
                onChoose: (tab) => _choose(CaptainTab.values[tab]),
                isShown: hasBar,
                newsAt: _session.writing.team.hasNews ? CaptainTab.help.index : null,
              ),
            ),
            CallCover(_session, onWrite: () => _talk(isOpen: true), isHeld: id == 'sos'),
          ],
        ),
      ),
    );
  }
}
