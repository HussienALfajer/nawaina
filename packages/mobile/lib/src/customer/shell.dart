import 'dart:async';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show AboutMe, DeletionBlocked2, NamedPlace, NewSavedPlace, NewSavedPlaceKind, PublishedPrice, RideSummary;

import '../amount.dart';
import '../api.dart';
import '../calls/call_button.dart';
import '../calls/call_keeper.dart';
import '../calls/call_page.dart';
import '../calls/call_ways.dart';
import '../cases/complain_page.dart';
import '../cases/complaint_page.dart';
import '../cases/lost_item.dart';
import '../floating_bar.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../leaving/agree_again.dart';
import '../leaving/leave_sheet.dart';
import '../look_choice.dart';
import '../noon.dart';
import '../number.dart';
import '../safety/help.dart';
import '../penalties/owed_page.dart';
import '../penalties/penalty_page.dart';
import '../signed_in.dart';
import '../theme.dart';
import '../writing/talk_page.dart';
import 'account_page.dart';
import 'cancel_sheet.dart';
import 'cars.dart';
import 'customer_api.dart';
import 'destination_sheet.dart';
import 'doors.dart';
import 'end_page.dart';
import 'from_aleppo.dart';
import 'home_page.dart';
import 'kept.dart';
import 'map_file.dart';
import 'new_number_page.dart';
import 'order_page.dart';
import 'pieces.dart';
import 'pin_page.dart';
import 'places.dart';
import 'ride.dart';
import 'ride_banner.dart';
import 'ride_page.dart';
import 'rides_page.dart';
import 'search_page.dart';
import 'session.dart';
import 'suspended_page.dart';
import 'turning.dart';

enum CustomerTab { home, rides, help, account }

/// A page that lies over the four of the bar.
sealed class _Page {
  const _Page(this.id);

  /// Which page it is. Two pages with the same one are never beside each other.
  final String id;
}

class _Search extends _Page {
  const _Search() : super('search');
}

class _Pin extends _Page {
  _Pin(this.what, {this.isInAleppo = false}) : super('pin:${what.name}${isInAleppo ? ':aleppo' : ''}');
  final PinFor what;

  /// The map begins there, and not at the customer.
  final bool isInAleppo;
}

class _Order extends _Page {
  const _Order() : super('order');
}

/// Whether a car is near somebody in Aleppo, and the answer that none is.
class _Ask extends _Page {
  const _Ask() : super('ask');
}

class _Nobody extends _Page {
  const _Nobody(this.price) : super('nobody');
  final int? price;
}

class _Before extends _Page {
  _Before(this.ride) : super('sub:ride');
  final RideSummary ride;
}

class _Me extends _Page {
  const _Me() : super('sub:me');
}

class _NewNumber extends _Page {
  const _NewNumber() : super('sub:me:number');
}

class _Places extends _Page {
  const _Places() : super('sub:places');
}

class _Team extends _Page {
  const _Team() : super('sub:team');
}

/// What went wrong on a ride of before.
class _Complain extends _Page {
  _Complain(this.ride, this.kind) : super('sub:ride:complain');
  final RideSummary ride;
  final String kind;
}

class _Case extends _Page {
  _Case(this.caseId) : super('sub:case:$caseId');
  final String caseId;
}

/// What is owed to captains who were let down: all of it, or the page that comes before the next order.
class _Owed extends _Page {
  const _Owed() : super('sub:owed');
}

class _Talk extends _Page {
  const _Talk() : super('sub:talk');
}

class _Penalty extends _Page {
  _Penalty(this.penaltyId) : super('sub:owed:$penaltyId');
  final String penaltyId;
}

class _Lost extends _Page {
  _Lost(this.ride) : super('sub:ride:lost');
  final RideSummary ride;
}

class _AboutApp extends _Page {
  const _AboutApp() : super('sub:app');
}

class _Licences extends _Page {
  _Licences(this.title, this.names) : super('sub:app:licences');
  final String title;
  final List<String>? names;
}

/// All that a signed-in customer sees: the four pages of the bar, what lies over them, and the ride, which
/// comes to the front by itself.
class CustomerShell extends StatefulWidget {
  const CustomerShell({
    required this.api,
    required this.client,
    required this.person,
    required this.kept,
    required this.look,
    required this.after,
    required this.isLeaving,
    required this.onPerson,
    required this.onSignedOut,
    required this.onSignOut,
    required this.onGone,
    super.key,
  });

  final Api api;
  final http.Client client;
  final SignedIn person;
  final KeptCustomer kept;
  final LookChoice? look;

  /// How long the first contents wait, while the city still covers them.
  final Duration after;

  /// The person has left, and the page only falls away.
  final bool isLeaving;
  final ValueChanged<SignedIn> onPerson;

  /// The server does not know this phone any more.
  final VoidCallback onSignedOut;
  final VoidCallback onSignOut;

  /// They deleted the account.
  final void Function({required bool wasSuspended}) onGone;

  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> with WidgetsBindingObserver {
  late final _session = CustomerSession(
    CustomerApi(widget.api, widget.person.token, onSignedOut: () => widget.onSignedOut()),
    widget.kept,
  );

  CustomerTab _tab = CustomerTab.home;
  final _stack = <_Page>[];

  /// The last step led back.
  bool _isBack = false;

  /// The customer left the page of the ride to look at something else.
  bool _isAway = false;

  /// The page of the alarm lies over everything, as long as the person looks at it.
  bool _showsHelp = false;

  /// The conversation of the ride lies over its page, also when the ride ends meanwhile: then it says so itself.
  bool _talks = false;
  String? _talksIn;

  /// Asks for the new destination on the map, while a ride is on.
  bool _asksOnMap = false;

  Place? _from;
  OrderDraft? _draft;

  /// The order begins where the phone is, and nobody chose another place.
  bool _isFromPhone = false;
  bool _wasLooking = false;
  String? _said;
  String? _saidOnRide;

  /// While a place of their own is saved.
  final _placeIntention = Intention();
  bool _isSavingPlace = false;
  String? _placeFailure;

  /// Ends the first look at the home page, which waits for the city of the sign-in.
  late Duration _after = widget.after;

  String? _rideBefore;
  bool _wasSent = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _rideBefore = _session.ride?.id;
    _session
      ..addListener(_onSession)
      ..start();
    unawaited(MapFile.load(widget.client));
  }

  @override
  void didUpdateWidget(CustomerShell old) {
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

  void _onSession() {
    if (!mounted) return;
    _followCall();
    final ride = _session.ride;
    final isSent = _session.waitingOrder != null;
    // A new ride, or an order without an answer, comes to the front.
    if (ride != null && ride.id != _rideBefore || isSent && !_wasSent || _session.hadRideAlready && _hasWay) {
      _isAway = false;
      _talks = false;
      _saidOnRide = null;
      _asksOnMap = false;
      _isBack = false;
      _stack.clear();
      // It is ordered. The next one begins where the customer is then.
      _forgetDraft();
      _closeSheets();
    }
    // How it ended is told also to somebody who looks at another page of the bar.
    if (ride != null && !ride.stage.isOn && _stack.isEmpty) _isAway = false;
    if (ride?.stage != RideStage.inProgress) {
      _asksOnMap = false;
      _saidOnRide = null;
    }
    // The next captain gets an empty one, also when this phone never heard that the last one left.
    if (ride?.chat?.id != _talksIn) _talks = false;
    _rideBefore = ride?.id;
    _wasSent = isSent;
    if (_session.refusal case final refusal?) {
      final code = refusal.problem.code;
      if (code == 'ride_active') {
        _session.takeRefusal();
      } else if (code == 'account_suspended' && _session.kept.isSuspended) {
        // The first page says why.
        _session.takeRefusal();
        _toFirst();
      } else if (code == 'penalties_open') {
        // Also when the page of the price was left meanwhile.
        _session.takeRefusal();
        _toFirst();
        _isBack = false;
        _stack.add(const _Talk());
      } else if (code == 'no_captain_near') {
        // The last one went while the price was read.
        final sent = _session.takeRefusal();
        if (!_hasWay) _draft = _draftOf(_session.refused!);
        if (sent != null) {
          // The price that was agreed to. The offer itself went with the order.
          _nobodyNear(_session.refused!.price);
        }
      } else if (!_hasOrder) {
        // The page of the price was left when nobody answered. Now it has to say why.
        _draft = _draftOf(_session.refused!);
        _stack
          ..clear()
          ..add(const _Order());
      }
    }
    // Closed while nobody looked at its page: the red line goes away with it.
    if (_session.alarm.isClosed && !_showsHelp) return _session.alarm.forget();
    if (_showsHelp && !_session.alarm.isOpen && !_session.alarm.isClosed) _showsHelp = false;
    // Suspended while they looked for a way: nothing of it can be ordered.
    if (_session.kept.isSuspended &&
        _stack.any((page) => page is _Order || page is _Search || page is _Ask || page is _Nobody)) {
      _toFirst();
    }
    _tellPerson(_session.kept.about);
    _followPhone();
    _followConsent();
    setState(() {});
  }

  /// The place that the phone knew when somebody chose where to go may be an old one.
  void _followPhone() {
    final hasLooked = _wasLooking && !_session.isLooking;
    _wasLooking = _session.isLooking;
    final draft = _draft;
    if (draft == null || !_isFromPhone || !_hasWay) return;
    final texts = Texts.of(context);
    final spot = hasLooked ? _session.pickupOfNow : draft.from.spot;
    if (spot != null) {
      final from = _session.nameOf(spot, texts.nearPlace);
      if (from.spot != draft.from.spot || draft.from.name == null && from.name != null) {
        final now = draft.but(from: from);
        _draft = now;
        // They went from one city to the other since the phone looked last.
        if (_asksFirst(now) != _asksFirst(draft)) _showOrder(now);
      }
    } else {
      // It does not know. Then the customer shows it on the map.
      _forgetDraft();
      _goal = (from) => draft.but(from: from);
      _stack
        ..removeLast()
        ..add(_Pin(PinFor.meeting));
    }
  }

  void _toFirst() {
    _closeSheets();
    _isBack = true;
    _stack.clear();
    _tab = CustomerTab.home;
    _forgetDraft();
  }

  /// Rises over the first page alone, never over a ride, a call for help or something they are doing.
  void _followConsent() {
    final isFirst = _stack.isEmpty && _tab == CustomerTab.home && !_showsHelp && !_session.alarm.isOpen;
    final hasRide = _session.waitingOrder != null || _session.ride != null;
    if (!_session.asksConsent || !isFirst || hasRide || _session.kept.isSuspended || widget.isLeaving) return;
    _session.asksConsent = false;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(askToAgreeAgain(context, _session));
    });
  }

  // --- leaving for good

  Future<void> _delete() async {
    final how = await askToLeave(
      context,
      _session.api,
      isCustomer: true,
      now: () => _session.now,
      knowsRide: (id) => _session.rides.any((one) => one.id == id),
    );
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
    final ride = _session.rides.where((one) => one.id == what.rideId).firstOrNull;
    switch (what.reason.toJson()) {
      case 'ride':
        setState(() => _isAway = false);
        unawaited(_session.refresh());
      case 'alarm':
        setState(() => _showsHelp = _session.alarm.isOpen);
      case _ when (what.isMine ?? false) || (what.canAnswer ?? false):
        _open(_Case(what.caseId!));
      case _ when ride != null:
        _openRide(ride);
    }
  }

  bool get _hasOrder => _stack.lastOrNull is _Order;

  /// The price, or what is asked before it.
  bool get _hasWay => _hasOrder || _stack.lastOrNull is _Ask || _stack.lastOrNull is _Nobody;

  static OrderDraft _draftOf(SentOrder sent) => OrderDraft(
    from: Place.fromJson(sent.from),
    to: Place.fromJson(sent.to),
    type: sent.type,
    note: sent.note ?? '',
  );

  /// Our captains are in Azaz. Nobody orders from Aleppo before one of them is known to be near (RIDE-43).
  bool _asksFirst(OrderDraft draft) =>
      _session.isInAleppo(draft.from.spot) && !_session.isInAleppo(draft.to.spot);

  void _nobodyNear(int? price) {
    _stack
      ..removeWhere((page) => page is _Order || page is _Ask || page is _Nobody)
      ..add(_Nobody(price));
  }

  void _tellPerson(AboutMe? me) {
    if (me == null) return;
    final now = SignedIn(
      token: widget.person.token,
      firstName: me.firstName,
      lastName: me.lastName,
      number: me.number,
    );
    if (now.name != widget.person.name || now.number != widget.person.number) widget.onPerson(now);
  }

  /// Every sheet asked about something that is over.
  void _closeSheets() => Navigator.of(context).popUntil((route) => route.isFirst);

  // --- the ways between the pages

  void _open(_Page page) => setState(() {
    _session.locateAgain();
    // Somebody only looks at where they are met. The place of an earlier order is not meant.
    if (page case _Pin(what: PinFor.meeting)) _goal = null;
    FocusManager.instance.primaryFocus?.unfocus();
    _after = Duration.zero;
    _isBack = false;
    _said = null;
    _placeFailure = null;
    _stack.add(page);
  });

  /// In the place of the page in front.
  void _instead(_Page page) => setState(() {
    _isBack = false;
    _stack
      ..removeLast()
      ..add(page);
  });

  void _back() => setState(() {
    FocusManager.instance.primaryFocus?.unfocus();
    _isBack = true;
    if (_stack.isNotEmpty) _stack.removeLast();
    if (_stack.isEmpty) _forgetDraft();
  });

  void _choose(CustomerTab tab) => setState(() {
    if (tab == CustomerTab.home) _session.locateAgain();
    _after = Duration.zero;
    _stack.clear();
    _tab = tab;
  });

  void _forgetDraft() {
    _from = null;
    _draft = null;
    _goal = null;
    _isFromPhone = false;
  }

  /// Where the captain would meet the customer now.
  Place? _meeting(Texts texts) =>
      _from ?? (_session.pickup == null ? null : _session.nameOf(_session.pickup!, texts.nearPlace));

  /// To a place from a list or from the map. One with several doors is asked about first.
  Future<void> _choosePlace(Place chosen) async {
    final to = await withDoor(context, _session, chosen);
    if (to != null && mounted && !widget.isLeaving) _go(to);
  }

  Future<void> _chooseMeeting(Place chosen) async {
    final from = await withDoor(context, _session, chosen, isMeeting: true);
    if (from != null && mounted && !widget.isLeaving) _meetAt(from);
  }

  Future<void> _chooseOnRide(Place chosen) async {
    final to = await withDoor(context, _session, chosen);
    if (to == null || !mounted) return;
    setState(() => _asksOnMap = false);
    await _newDestination(to: to);
  }

  /// To this place, with everything else as it was chosen before.
  void _go(Place to) {
    final from = _draft?.from ?? _meeting(Texts.of(context));
    if (_draft == null) _isFromPhone = _from == null;
    _session.locateAgain();
    _wasLooking = _session.isLooking;
    setState(() {
      FocusManager.instance.primaryFocus?.unfocus();
      _after = Duration.zero;
      _isBack = false;
      _goal = (from) => OrderDraft(from: from, to: to);
      if (from == null) {
        _stack.add(_Pin(PinFor.meeting));
        return;
      }
      _showOrder(_draft == null ? OrderDraft(from: from, to: to) : _draft!.but(to: to));
    });
  }

  /// What is ordered as soon as the meeting point is known.
  OrderDraft Function(Place from)? _goal;

  void _showOrder(OrderDraft draft) {
    // Also from an earlier ride: the first page says why nothing can be ordered.
    if (_session.kept.isSuspended) return _toFirst();
    _draft = draft;
    // Back from the price leads to where the place was found, never to a price of before.
    _stack
      ..removeWhere((page) => page is _Order || page is _Ask || page is _Nobody)
      ..removeWhere((page) => page is _Pin && page.what == PinFor.meeting)
      ..add(_asksFirst(draft) ? const _Ask() : const _Order());
  }

  void _meetAt(Place place) => setState(() {
    _isBack = false;
    _from = place;
    _isFromPhone = false;
    final isFromSearch = _stack.length > 1 && _stack[_stack.length - 2] is _Search;
    if (_draft case final draft?
        when isFromSearch && _session.isInAleppo(place.spot) && _session.isInAleppo(draft.to.spot)) {
      // Back from Aleppo they go somewhere else than they went to it. That is chosen now.
      _draft = draft.but(from: place);
      _isBack = true;
      _stack.removeLast();
    } else if (_draft case final draft?) {
      _showOrder(draft.but(from: place));
    } else if (_goal case final goal?) {
      _showOrder(goal(place));
    } else {
      _isBack = true;
      _stack.removeLast();
    }
  });

  void _openSaved(String kind) {
    final saved = savedPlace(_session, kind);
    if (saved == null) {
      _open(_Pin(kind == 'home' ? PinFor.home : PinFor.work));
    } else {
      unawaited(_choosePlace(Place.fromJson(saved.place.toJson())));
    }
  }

  Future<void> _save(PinFor what, Place place, String name) async {
    if (_isSavingPlace) return;
    setState(() {
      _isSavingPlace = true;
      _placeFailure = null;
    });
    final body = NewSavedPlace(
      kind: NewSavedPlaceKind.fromJson(what.name),
      name: what == PinFor.other ? name : null,
      place: NamedPlace.fromJson(place.toJson()),
    );
    final answer = await _session.api.savePlace(body, key: _placeIntention.keyFor('${body.toJson()}'));
    if (!mounted) return;
    final texts = Texts.of(context);
    setState(() {
      _isSavingPlace = false;
      switch (answer) {
        case Got():
          _placeIntention.end();
        case Refused(:final problem) when problem.reason == 'too_many_places':
          _placeFailure = texts.tooManyPlaces;
        case final Failed<AboutMe> failed:
          _placeFailure = failureText(texts, failed);
      }
    });
    if (answer case Got(:final value)) {
      _session.takeAbout(value);
      if (_stack.lastOrNull is _Pin) _back();
    }
  }

  /// The same way once more, at the price of now.
  void _orderAgain(Place from, Place to, CarType type) {
    _session.forgetOffers();
    setState(() {
      _isBack = false;
      _showOrder(OrderDraft(from: from, to: to, type: type));
    });
  }

  // --- how a ride goes on

  void _leaveRide() => setState(() {
    _isAway = true;
    _talks = false;
    _isBack = true;
    _tab = CustomerTab.home;
    _stack.clear();
    _forgetDraft();
  });

  void _closeEnd() {
    _forgetDraft();
    _tab = CustomerTab.home;
    _stack.clear();
    _session.closeRide();
  }

  void _orderAfterEnd(CustomerRide ride, {CarType? type, bool isFromHere = true}) {
    if (_session.kept.isSuspended) return _closeEnd();
    final here = isFromHere ? _session.pickupOfNow : null;
    final from = !isFromHere
        ? ride.from
        : here == null
        ? null
        : _session.nameOf(here, Texts.of(context).nearPlace);
    OrderDraft again(Place from) =>
        OrderDraft(from: from, to: ride.to, type: type ?? ride.type, note: ride.note ?? '');
    _session.forgetOffers();
    _isBack = false;
    _stack.clear();
    _forgetDraft();
    if (from == null) {
      // They are somewhere on the way, and the phone does not know where.
      _goal = again;
      _stack.add(_Pin(PinFor.meeting));
    } else {
      _isFromPhone = here != null;
      _showOrder(again(from));
    }
    _session.closeRide();
  }

  /// Orders the same again without another page, unless it became dearer or cannot be had.
  Future<void> _tryAgain(CustomerRide ride) async {
    _session.forgetOffers();
    final answer = await _session.offer(ride.from, ride.to, ride.type);
    if (!mounted) return;
    if (answer case Got(:final value) when value.price <= ride.price && value.cash <= ride.cash) {
      await _session.sendOrder(value, ride.note);
    } else {
      _orderAfterEnd(ride, isFromHere: false);
    }
  }

  Future<void> _newDestination({Place? to}) async {
    final answer = await showDestination(context, _session, to: to);
    if (answer == null || !mounted) return;
    final texts = Texts.of(context);
    setState(() {
      _asksOnMap = answer.wantsMap;
      if (answer.agreed case final place?) {
        _saidOnRide = texts.destinationChanged(placeText(texts, place), amount(answer.price));
      }
    });
  }

  /// The button of emergencies. During an open alarm it only leads to its page (AC-14 of S-023).
  Future<void> _help() async {
    if (_session.alarm.isOpen) return setState(() => _showsHelp = true);
    _asksHelp = true;
    final hasCalled = await askForHelp(context, _session);
    _asksHelp = false;
    if (hasCalled && mounted) setState(() => _showsHelp = true);
  }

  void _leaveHelp() {
    setState(() => _showsHelp = false);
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
    _openTalk();
  }

  bool _wasCalling = false;
  bool _asksHelp = false;
  void _call() => unawaited(callOther(context, _session, onWrite: _openTalk));

  void _openTalk() {
    _session.calls.seeMissed();
    setState(() {
      _talks = true;
      _talksIn = _session.ride?.chat?.id;
    });
  }

  void _closeTalk() => setState(() {
    FocusManager.instance.primaryFocus?.unfocus();
    _talks = false;
  });

  /// From the conversation that is over. Back from there leads to how the ride ended.
  void _writeToTeam() {
    _closeTalk();
    _isAway = true;
    _open(const _Team());
  }

  // --- which page stands there

  /// The page in front, by its name, and whether the bar belongs to it.
  (String, Widget, bool) _page(BuildContext context) {
    final texts = Texts.of(context);
    if (_showsHelp) return ('sos', AlarmPage(who: _session, onBack: _leaveHelp), false);
    final ride = _session.ride;
    final sent = _session.waitingOrder;
    if (!_isAway || ride != null && !ride.stage.isOn && _stack.isEmpty) {
      if (sent != null) {
        return (
          'searching',
          SearchingPage(
            session: _session,
            from: Place.fromJson(sent.from),
            to: Place.fromJson(sent.to),
            type: sent.type,
            price: sent.cash,
            ride: null,
            onBack: _leaveRide,
            onCancel: () {},
            onGiveUp: _session.giveUpOrder,
          ),
          false,
        );
      }
      // The page of the next price lies over the end of the last ride.
      if (ride != null && !(_hasWay && !ride.stage.isOn)) return _ofRide(ride);
    }
    final hasBanner = _banner(context, texts) != null;
    final name = _session.kept.about?.firstName ?? widget.person.firstName;
    return switch (_stack.lastOrNull) {
      null => switch (_tab) {
        CustomerTab.home when _session.kept.isSuspended => (
          'home:stopped',
          SuspendedPage(
            session: _session,
            suspension: _session.kept.suspension!,
            hasBanner: hasBanner,
            onHelp: () => unawaited(_help()),
            onCase: (id) => _open(_Case(id)),
            onPenalty: (id) => _open(_Penalty(id)),
            onPenalties: _openOwed,
            onTeam: () => _open(const _Team()),
            onRides: () => _choose(CustomerTab.rides),
            onDelete: () => unawaited(_delete()),
          ),
          true,
        ),
        CustomerTab.home => (
          'home:home',
          HomePage(
            session: _session,
            name: name,
            after: _after,
            hasBanner: hasBanner,
            onFind: () => _open(const _Search()),
            onPin: () => _open(_Pin(PinFor.destination)),
            onSaved: _openSaved,
            onGo: (place) => unawaited(_choosePlace(place)),
            onAccount: () => _choose(CustomerTab.account),
            onCase: (id) => _open(_Case(id)),
            onPenalty: (id) => _open(_Penalty(id)),
            onPenalties: _openOwed,
            onHelp: () => unawaited(_help()),
          ),
          true,
        ),
        CustomerTab.rides => (
          'home:rides',
          RidesPage(
            session: _session,
            hasBanner: hasBanner,
            onRide: _openRide,
            onFirst: () => _choose(CustomerTab.home),
          ),
          true,
        ),
        CustomerTab.help => (
          'home:help',
          HelpPage(
            session: _session,
            hasBanner: hasBanner,
            onRide: _openRide,
            onTeam: () => _open(const _Team()),
          ),
          true,
        ),
        CustomerTab.account => (
          'home:account',
          AccountPage(
            session: _session,
            person: widget.person,
            look: widget.look,
            hasBanner: hasBanner,
            onMe: () => _open(const _Me()),
            onPlaces: () => _open(const _Places()),
            onRides: () => _choose(CustomerTab.rides),
            onAboutApp: () => _open(const _AboutApp()),
            onSignOut: widget.onSignOut,
            onDelete: () => unawaited(_delete()),
          ),
          true,
        ),
      },
      final _Page page => (page.id, _over(page, texts), false),
    };
  }

  void _openOwed() => _open(_session.cases.penalties.mustTalk ? const _Talk() : const _Owed());

  void _openRide(RideSummary ride) {
    if (ride.id == _session.ride?.id && _session.ride!.stage.isOn) {
      setState(() => _isAway = false);
    } else {
      _open(_Before(ride));
    }
  }

  Widget _over(_Page page, Texts texts) => switch (page) {
    _Search() => SearchPage(
      session: _session,
      from: _draft?.from ?? _meeting(texts),
      onFrom: () => _open(_Pin(PinFor.meeting)),
      onPin: () => _open(_Pin(PinFor.destination)),
      onPinInAleppo: () => _open(_Pin(PinFor.destination, isInAleppo: true)),
      onFromAleppo: () => _open(_Pin(PinFor.meeting, isInAleppo: true)),
      onGo: (place) => unawaited(_choosePlace(place)),
      onBack: _back,
    ),
    _Pin(:final what, :final isInAleppo) => PinPage(
      key: ValueKey(page.id),
      session: _session,
      what: what,
      around: isInAleppo
          ? [
              for (final point in _session.road?.points ?? const <PublishedPrice>[])
                placeOfPoint(_session, point).spot,
            ]
          : null,
      start: switch (what) {
        _ when isInAleppo => null,
        PinFor.meeting => (_draft?.from ?? _from)?.spot,
        PinFor.destination => _draft?.to.spot,
        PinFor.home || PinFor.work => switch (savedPlace(_session, what.name)) {
          null => null,
          final saved => Place.fromJson(saved.place.toJson()).spot,
        },
        PinFor.other => null,
      },
      isBusy: _isSavingPlace,
      failure: _placeFailure,
      onChosen: (place, name) => switch (what) {
        PinFor.destination => unawaited(_choosePlace(place)),
        PinFor.meeting => unawaited(_chooseMeeting(place)),
        _ => unawaited(_save(what, place, name)),
      },
      onBack: _back,
    ),
    _Order() => OrderPage(
      session: _session,
      draft: _draft!,
      isFinding: _isFromPhone && _session.isLooking && _session.isPlaceOld,
      onChange: (draft) => setState(() {
        final isOtherCar = draft.type != _draft?.type;
        _draft = draft;
        // Another car is another captain.
        if (isOtherCar && _asksFirst(draft)) _showOrder(draft);
      }),
      onFrom: () => _open(_Pin(PinFor.meeting)),
      onTo: () => _open(const _Search()),
      onTalk: () => _instead(const _Talk()),
      onBack: _back,
    ),
    _Ask() => AskNearPage(
      session: _session,
      draft: _draft!,
      isFinding: _isFromPhone && _session.isLooking && _session.isPlaceOld,
      // The page that leaves still hears its answer. Whoever went back is not called again.
      onYes: () {
        if (_stack.lastOrNull is _Ask) _instead(const _Order());
      },
      onNo: (price) {
        if (_stack.lastOrNull is _Ask) setState(() => _nobodyNear(price));
      },
      onBack: _back,
    ),
    _Nobody(:final price) => NobodyNearPage(
      session: _session,
      type: _draft!.type,
      price: price,
      onAgain: () => setState(() => _showOrder(_draft!)),
      onOther: (type) => setState(() => _showOrder(_draft!.but(type: type))),
      onBack: _back,
    ),
    _Before(:final ride) => RideOfBefore(
      session: _session,
      ride: _session.rides.where((one) => one.id == ride.id).firstOrNull ?? ride,
      onAgain: () => _orderAgain(startOf(ride), endOf(ride), CarType.of(ride.vehicleType.toJson())),
      onComplain: (kind) => _open(_Complain(ride, kind)),
      onCase: (id) => _open(_Case(id)),
      onPenalty: (id) => _open(_Penalty(id)),
      onLost: () => _open(_Lost(ride)),
      onTeam: () => _open(const _Team()),
      onBack: _back,
    ),
    _Complain(:final ride, :final kind) => ComplainPage(
      who: _session,
      ride: ride,
      kind: kind,
      // Back from the complaint leads to the ride, not to what was sent.
      onSent: (made) => _instead(_Case(made.id)),
      onBack: _back,
    ),
    _Case(:final caseId) => ComplaintPage(
      who: _session,
      id: caseId,
      onTeam: () => _open(const _Team()),
      onOrder: () => _choose(CustomerTab.home),
      onBack: _back,
    ),
    _Owed() => OwedPage(who: _session, onOne: (id) => _open(_Penalty(id)), onBack: _back),
    _Talk() => TalkFirstPage(
      who: _session,
      phone: _session.teamPhone,
      onOne: (id) => _open(_Penalty(id)),
      onTeam: () => _open(const _Team()),
      onBack: _back,
    ),
    _Penalty(:final penaltyId) => PenaltyPage(
      who: _session,
      id: penaltyId,
      onTeam: () => _open(const _Team()),
      onDone: () => _choose(CustomerTab.home),
      onBack: _back,
    ),
    _Lost(:final ride) => LostItemPage(who: _session, ride: ride, onSent: _back, onBack: _back),
    _Me() => MePage(
      session: _session,
      said: _said,
      onNumber: () => _open(const _NewNumber()),
      onSaved: _back,
      onBack: _back,
    ),
    _NewNumber() => NewNumberPage(
      session: _session,
      onDone: (number) {
        _back();
        setState(() => _said = texts.numberChanged(ltr(shownNumber(number).replaceAll(' ', '\u00a0'))));
      },
      onBack: _back,
    ),
    _Places() => PlacesPage(
      session: _session,
      onSet: (kind) => _open(_Pin(PinFor.values.byName(kind))),
      onGo: (place) => unawaited(_choosePlace(place)),
      onBack: _back,
    ),
    _Team() => TeamTalkPage(who: _session, onBack: _back),
    _AboutApp() => AboutAppPage(onLicences: (title, names) => _open(_Licences(title, names)), onBack: _back),
    _Licences(:final title, :final names) => LicencesPage(title: title, names: names, onBack: _back),
  };

  (String, Widget, bool) _ofRide(CustomerRide ride) => switch (ride.stage) {
    _ when _talks && ride.captain != null => (
      'talk',
      RideTalkPage(
        who: _session,
        name: ride.captain!.firstName,
        state: _howFar(ride),
        onTeam: _writeToTeam,
        onBack: _closeTalk,
        onCall: _call,
      ),
      false,
    ),
    RideStage.searching => (
      'searching',
      SearchingPage(
        session: _session,
        from: ride.from,
        to: ride.to,
        type: ride.type,
        price: ride.cash,
        ride: ride,
        onBack: _leaveRide,
        onCancel: () => unawaited(showCancel(context, _session)),
        onGiveUp: () {},
      ),
      false,
    ),
    _ when ride.stage.isOn && _asksOnMap => (
      'pin:ride',
      PinPage(
        session: _session,
        what: PinFor.destination,
        start: ride.to.spot,
        onChosen: (place, _) => unawaited(_chooseOnRide(place)),
        onBack: () => setState(() => _asksOnMap = false),
      ),
      false,
    ),
    _ when ride.stage.isOn => (
      'ride',
      RidePage(
        session: _session,
        ride: ride,
        said: _saidOnRide,
        onBack: _leaveRide,
        onCancel: () => unawaited(showCancel(context, _session)),
        onDestination: () => unawaited(_newDestination()),
        onTalk: _openTalk,
        onCall: _call,
        onHelp: () => unawaited(_help()),
      ),
      false,
    ),
    _ => (
      'done:${ride.stage.name}',
      EndPage(
        key: ValueKey('end ${ride.id}'),
        session: _session,
        ride: ride,
        onDone: _closeEnd,
        onAgain: () => _tryAgain(ride),
        onOrder: ({type, isFromHere = true}) => _orderAfterEnd(ride, type: type, isFromHere: isFromHere),
        onPenalty: (penalty) {
          _session.cases.penalties.meet(penalty);
          _closeEnd();
          _open(_Penalty(penalty.id));
        },
      ),
      false,
    ),
  };

  /// The words of the page of the ride, below the name of the captain.
  String _howFar(CustomerRide ride) {
    final texts = Texts.of(context);
    final captain = ride.captain!;
    final isOld =
        captain.positionAt != null &&
        _session.now.difference(captain.positionAt!) >= const Duration(minutes: 1);
    final minutes = isOld || _session.isOffline ? null : captain.minutes;
    final time = minutes == null ? null : texts.minutes(max(1, minutes));
    return switch (ride.stage) {
      RideStage.arrived => texts.captainHere,
      RideStage.accepted => time == null ? texts.comesSoon : texts.arrivesIn(time),
      _ => time == null ? texts.onTheWay : texts.youArriveIn(time),
    };
  }

  /// `custKind` of the drawing.
  Turn _turn(String from, String to) {
    String kind(String page) => page.split(':').first;
    final (a, b) = (kind(from), kind(to));
    const tabs = ['home:home', 'home:rides', 'home:help', 'home:account'];
    const ways = ['home', 'search', 'pin', 'ask', 'nobody', 'order'];
    if (from == 'sos' || to == 'sos') return from == 'sos' ? Turn.drop : Turn.rise;
    if (from == 'pin:ride' || to == 'pin:ride') return from == 'pin:ride' ? Turn.drop : Turn.rise;
    if (b == 'talk') return Turn.push;
    if (a == 'talk') return b == 'sub' ? Turn.push : Turn.pop;
    if (from == 'sub:team' && b == 'done') return Turn.pop;
    if (b == 'searching') return Turn.circle;
    if (b == 'ride' || b == 'done') return a == 'home' ? Turn.rise : Turn.circle;
    if (a == 'home' && b == 'home') {
      int order(String page) => page == 'home:stopped' ? 0 : tabs.indexOf(page);
      final (i, j) = (order(from), order(to));
      return i == j ? Turn.fade : (j > i ? Turn.push : Turn.pop);
    }
    if (a == 'sub' || b == 'sub') return _isBack ? Turn.pop : Turn.push;
    if (a == 'done' || a == 'searching' || a == 'ride') return Turn.drop;
    if (from == 'home:home' && b == 'search' || a == 'search' && to == 'home:home') return Turn.fade;
    final (i, j) = (ways.indexOf(a), ways.indexOf(b));
    return j > i || j == i && !_isBack ? Turn.push : Turn.pop;
  }

  ({Widget picture, String text})? _banner(BuildContext context, Texts texts) {
    if (!_isAway) return null;
    final ride = _session.ride;
    final sent = _session.waitingOrder;
    if (sent == null && !(ride?.stage.isOn ?? false)) return null;
    final captain = ride?.captain;
    final minutes = captain?.minutes == null ? null : texts.minutes(max(1, captain!.minutes!));
    final text = switch (ride?.stage) {
      _ when sent != null => _session.isUnsure ? texts.doNotKnowOrder : texts.orderOnItsWay,
      RideStage.accepted when captain != null =>
        minutes == null || _session.isOffline
            ? texts.nameOnTheWay(captain.firstName)
            : texts.nameArrivesIn(captain.firstName, minutes),
      RideStage.arrived when captain != null => texts.nameWaits(captain.firstName, ltr(captain.plate)),
      RideStage.inProgress =>
        minutes == null || _session.isOffline ? texts.onTheWay : texts.onTheWayAbout(minutes),
      _ => texts.lookingForCaptain,
    };
    return (
      picture: captain == null
          ? const SizedBox(width: 56, child: Center(child: NoonInCircle()))
          : CarSide(ride!.type, width: 56),
      text: text,
    );
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final (id, page, hasBar) = _page(context);
    final banner = hasBar ? _banner(context, texts) : null;
    final isCalled = _session.calls.stage != null && !_showsHelp;
    final isOnRide = id == 'searching' || id == 'ride' || id == 'pin:ride';
    final bottom = MediaQuery.paddingOf(context).bottom;
    return PopScope(
      canPop: !isCalled && (id == 'home:home' || id == 'home:stopped') || widget.isLeaving,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (isCalled) {
          _session.calls.closePage();
        } else if (id == 'sos') {
          _leaveHelp();
        } else if (id == 'talk') {
          _closeTalk();
        } else if (id == 'pin:ride') {
          setState(() => _asksOnMap = false);
        } else if (isOnRide) {
          _leaveRide();
        } else if (id.startsWith('done')) {
          _closeEnd();
        } else if (id == 'sub:me:number') {
          // It asks itself, because the code lies over the number.
        } else if (_stack.isNotEmpty) {
          _back();
        } else {
          _choose(CustomerTab.home);
        }
      },
      child: Scaffold(
        backgroundColor: coloursOf(context).ground,
        body: Stack(
          fit: StackFit.expand,
          children: [
            UnderHelp(
              strip: _session.alarm.isOpen && !_showsHelp
                  ? HelpStrip(_session.alarm, onOpen: () => setState(() => _showsHelp = true))
                  : _callOverAlarm(),
              child: Turning(at: id, turn: _turn, child: page),
            ),
            if (banner != null)
              PositionedDirectional(
                start: 14,
                end: 14,
                bottom: 100 + bottom,
                child: RideBanner(
                  picture: banner.picture,
                  text: banner.text,
                  onPress: () => setState(() => _isAway = false),
                ),
              ),
            PositionedDirectional(
              start: 14,
              end: 14,
              bottom: 14 + bottom,
              child: FloatingBar(
                tabs: [
                  (word: texts.tabHome, icon: LookIcons.home),
                  (word: texts.tabRides, icon: LookIcons.time),
                  (word: texts.tabHelp, icon: LookIcons.messages),
                  (word: texts.myAccount, icon: LookIcons.account),
                ],
                chosen: _tab.index,
                onChoose: (tab) => _choose(CustomerTab.values[tab]),
                isShown: hasBar,
                newsAt: _session.writing.team.hasNews ? CustomerTab.help.index : null,
              ),
            ),
            CallCover(_session, onWrite: _openTalk, isHeld: _showsHelp),
          ],
        ),
      ),
    );
  }
}
