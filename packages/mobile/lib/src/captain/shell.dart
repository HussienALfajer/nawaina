import 'dart:async';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideSummary;

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/account_page.dart' show AboutAppPage, LicencesPage;
import '../customer/map_file.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/turning.dart';
import '../floating_bar.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_choice.dart';
import '../notice.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../signed_in.dart';
import '../theme.dart';
import 'captain_api.dart';
import 'end_pages.dart';
import 'kept.dart';
import 'other_pages.dart';
import 'pieces.dart';
import 'ready_page.dart';
import 'ride_pages.dart';
import 'session.dart';
import 'work_pages.dart';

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

class _Car extends _Page {
  const _Car() : super('sub:car');
}

class _Voice extends _Page {
  const _Voice() : super('sub:voice');
}

class _Ready extends _Page {
  const _Ready() : super('sub:ready');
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
        (_tab == CaptainTab.home ? (_session.atWork ? 'idle' : 'off') : _tabs[_tab.index]);
  }

  static const _ofBar = {'idle', 'off', 'rides', 'help', 'account'};
  static const _ofRide = {'offer', 'lost', 'go', 'arrived', 'riding', 'cash', 'fin', 'end'};

  void _onSession() {
    if (!mounted) return;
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

  bool _hadNewDestination = false;
  bool _wasAsked = false;

  void _closeSheets() {
    _wasClosed = true;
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

  void _back() => setState(() {
    _isBack = true;
    if (_stack.isNotEmpty) _stack.removeLast();
    _shown = _pageId;
  });

  void _choose(CaptainTab tab) => setState(() {
    _after = Duration.zero;
    _stack.clear();
    _tab = tab;
    _shown = _pageId;
  });

  void _prepared() {
    unawaited(_session.kept.keepPrepared());
    setState(() {
      _after = Duration.zero;
      _shown = _pageId;
    });
  }

  void _endAndStop() {
    _session
      ..closeRide()
      ..stopWork();
  }

  Widget _page(String id) {
    final session = _session;
    void openCar() => _open(const _Car());
    void openReady() => _open(const _Ready());
    void openRides() => _choose(CaptainTab.rides);
    return switch (id) {
      'prepare' => ReadyPage(session: session, after: _after, onReady: _prepared, onBack: null),
      'offer' => OfferPage(key: ValueKey(session.offer!.id), session: session, offer: session.offer!),
      'lost' => LatePage(onDone: session.closeLate),
      'go' => GoPage(session: session, ride: session.ride!),
      'arrived' => ArrivedPage(session: session, ride: session.ride!),
      'riding' => RidingPage(session: session, ride: session.ride!),
      'cash' => CashPage(session: session, ride: session.ride!),
      'fin' => FinishedPage(
        session: session,
        ride: session.ride!,
        onGoOn: session.closeRide,
        onStop: _endAndStop,
      ),
      'end' => EndedPage(
        session: session,
        ride: session.ride!,
        onGoOn: session.closeRide,
        onStop: _endAndStop,
      ),
      'idle' => IdlePage(session: session, onRides: openRides),
      'off' => OffPage(
        session: session,
        after: _after,
        onRides: openRides,
        onCar: openCar,
        onReady: openReady,
      ),
      'rides' => CaptainRidesPage(
        session: session,
        onRide: (ride) => _open(_Before(ride)),
        onWork: () => _choose(CaptainTab.home),
      ),
      'help' => CaptainHelpPage(session: session, onReady: openReady),
      'account' => CaptainAccountPage(
        session: session,
        person: widget.person,
        look: widget.look,
        onCar: openCar,
        onReady: openReady,
        onVoice: () => _open(const _Voice()),
        onAboutApp: () => _open(const _AboutApp()),
        onSignOut: widget.onSignOut,
      ),
      _ => switch (_stack.last) {
        _Before(:final ride) => RideOfCaptain(session: session, ride: ride, onBack: _back),
        _Car() => CarPage(session: session, onBack: _back),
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

  /// `kindOf` of the drawing.
  Turn _turn(String a, String b) {
    if (a == 'prepare') return Turn.push;
    if (b == 'offer') return Turn.rise;
    if (a == 'offer') return b == 'go' ? Turn.circle : Turn.drop;
    // A step that the server did not take leads back.
    if (b == 'go' || b == 'arrived' && a != 'go') return Turn.pop;
    if (b == 'arrived') return Turn.push;
    if (b == 'riding' && a == 'cash') return Turn.pop;
    if (b == 'riding' || b == 'cash') return Turn.circle;
    if (a == 'cash') return b == 'fin' ? Turn.fade : Turn.drop;
    if (b == 'end') return Turn.rise;
    if (a == 'fin' || a == 'end' || a == 'lost' || b == 'off') {
      return b == 'off' && _tabs.contains(a) ? Turn.pop : Turn.drop;
    }
    if (a == 'off' && b == 'idle') return Turn.circle;
    if (a.startsWith('sub') || b.startsWith('sub')) {
      return _isBack || !b.startsWith('sub') ? Turn.pop : Turn.push;
    }
    int order(String page) => page == 'off' || page == 'idle' ? 0 : _tabs.indexOf(page);
    final (i, j) = (order(a), order(b));
    return i < 0 || j < 0 || i == j ? Turn.fade : (j > i ? Turn.push : Turn.pop);
  }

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
            'off' || 'help' || 'account' || 'end' => texts.retriesAlone,
            _ => null,
          };
    return PopScope(
      canPop: id == 'idle' || id == 'off' || id == 'prepare' || widget.isLeaving,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop || _ofRide.contains(id)) return;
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
            UnderStrip(
              strip: strip,
              child: Turning(at: id, turn: _turn, child: _page(id)),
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
              ),
            ),
          ],
        ),
      ),
    );
  }
}
