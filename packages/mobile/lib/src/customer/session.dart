import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart' show Widget;
import 'package:nawaina_api_client/nawaina_api_client.dart' hide Landmarks;
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../calls/call_keeper.dart';
import '../cases/case_keeper.dart';
import '../l10n/texts_ar.dart';
import '../live_line.dart';
import '../safety/alarm.dart';
import '../safety/help.dart';
import '../safety/share.dart';
import '../sign_in/about_page.dart' show consentVersion;
import '../writing/writing.dart';
import 'customer_api.dart';
import 'kept.dart';
import 'location.dart';
import 'map_scene.dart';
import 'places.dart';
import 'ride.dart';

/// All that the pages of a customer show, kept on the phone and brought up to date behind them. The pages ask
/// nothing by themselves about the ride: whoever is without internet sees what was last known, and everything
/// goes on by itself afterwards (AC-6 and AC-7 of S-013).
class CustomerSession extends ChangeNotifier implements WhoMayNeedHelp, WhoHasCases, WhoCalls {
  CustomerSession(this.api, this.kept);

  final CustomerApi api;
  final KeptCustomer kept;

  @override
  late final alarm = AlarmKeeper(api, kept.alarm, onChanged: _tell);

  @override
  late final writing = Writing(api, kept.writing, onChanged: _tell, heard: _heard);

  @override
  late final cases = CaseKeeper(api, kept.cases, this, onChanged: _tell, heard: _heard);

  @override
  late final calls = CallKeeper(
    api,
    isCustomer: true,
    onChanged: _tell,
    heard: _heard,
    isOffline: () => isOffline,
    isTold: () => _line.isOpen,
    now: () => now,
    ask: _askRide,
  );

  /// With a ride or an order under way the phone asks this often when it has no open connection.
  static const _beat = Duration(seconds: 3);

  Timer? _timer;
  Timer? _caseTimer;
  Duration? _caseEvery;
  int _beats = 0;
  bool _isAsking = false;
  bool _isOver = false;
  bool _isAway = false;

  /// The network did not answer the last time.
  @override
  bool isOffline = false;

  Whereabouts? whereabouts;
  DateTime? _foundAt;

  /// Where the phone is, when that is somewhere we drive. Somebody who orders from abroad for their parents is
  /// asked with the pin over the city.
  Spot? get here => switch (whereabouts) {
    Here(:final spot) when isInArea(spot) => spot,
    _ => null,
  };

  /// Where a captain would meet the customer. Nobody is sent to a place that the phone only guesses.
  Spot? get pickup => switch (whereabouts) {
    Here(isExact: true) => here,
    _ => null,
  };

  /// The same, for somebody who has just been driven somewhere else.
  Spot? get pickupOfNow => isPlaceOld ? null : pickup;

  /// They may have gone somewhere else since the phone found itself.
  bool get isPlaceOld => _isOlderThan(const Duration(minutes: 2));

  /// The phone looks for itself, which takes seconds.
  bool get isLooking => _looks > 0;
  int _looks = 0;

  bool _isOlderThan(Duration age) => _foundAt == null || clock.now().difference(_foundAt!) > age;

  /// Whether rides begin and end there. The server decides; this only keeps us from asking for nothing.
  bool isInArea(Spot spot) => sideOf(spot) != null;

  /// The one published price between Azaz and Aleppo. Null while nobody sells this road.
  HomeAleppo? get road => kept.home?.aleppo;

  /// On which side of the road it lies, or null where we do not drive.
  CitySide? sideOf(Spot spot) {
    bool isIn(List<CityPlace> line) => isWithin(spot, [
      for (final corner in line)
        (longitude: corner.longitude.toDouble(), latitude: corner.latitude.toDouble()),
    ]);
    if (road case final road? when isIn(road.area)) return CitySide.aleppo;
    final line = kept.home?.serviceArea;
    return line == null || isIn(line) ? CitySide.azaz : null;
  }

  bool isInAleppo(Spot? spot) => spot != null && sideOf(spot) == CitySide.aleppo;

  PlaceList? _places;
  @override
  PlaceList get places => _places ??= PlaceList(kept.landmarks, kept.aleppo);

  /// Whether the server was asked for the rides since the app opened, and whether it has older ones.
  bool hasRides = false;
  bool hasAllRides = false;
  List<RideSummary>? _allRides;
  List<RideSummary> get rides => _allRides ?? kept.rides;
  @override
  List<RideSummary> get knownRides => rides;

  CustomerRide? get ride => kept.ride;
  SentOrder? get order => kept.order;

  /// The order was refused because this ride was on already.
  bool hadRideAlready = false;

  /// The server's present moment, as well as this phone knows it.
  @override
  DateTime get now => clock.now().add(kept.ahead);

  // --- opening, leaving and coming back

  void start() {
    alarm.start();
    _followAlarm();
    _followTalk();
    writing.team.start();
    unawaited(refresh());
    _keepBeating();
  }

  @override
  void dispose() {
    _isOver = true;
    _timer?.cancel();
    _caseTimer?.cancel();
    alarm.end();
    calls.end();
    writing.end();
    cases.end();
    _line.hangUp();
    super.dispose();
  }

  void _tell() {
    if (_isOver) return;
    _followAlarm();
    _followTalk();
    _listenForCases();
    notifyListeners();
  }

  void _followTalk() {
    final ride = this.ride;
    writing.ride.follow(
      ride?.id,
      ride?.chat,
      isOn: ride?.stage.isOn ?? false,
      name: ride?.captain?.firstName,
    );
    calls.follow(
      rideId: ride?.id,
      chat: ride?.chat,
      isOn: ride?.stage.isOn ?? false,
      canCall: ride?.canCall ?? false,
      call: ride?.call,
      name: ride?.captain?.firstName,
    );
    // Behind a dark screen a call goes on, and with its end the app rests.
    if (_isAway) _keepBeating();
  }

  /// The person signed out of this phone.
  void leave() {
    calls.end();
    rest();
    alarm.end();
    writing.end();
    cases.end();
    if (_isFollowed) unawaited(PhoneLocation.unfollow());
  }

  // --- a call for help

  static final _texts = TextsAr();
  bool _isFollowed = false;

  /// As long as an alarm is open the phone says where it is, also behind the dialler, and at no other time.
  void _followAlarm() {
    if (alarm.isOpen == _isFollowed) return;
    _isFollowed = alarm.isOpen;
    unawaited(_isFollowed ? _follow() : PhoneLocation.unfollow());
  }

  Future<void> _follow() => PhoneLocation.follow(
    _texts.askedForHelp,
    _texts.sendingPlaceText,
    onFound: (spot, accuracy, age) {
      if (_isOver) return;
      _foundAt = clock.now().subtract(age);
      whereabouts = Here(spot, accuracy: accuracy);
      alarm.found(spot, accuracy, _foundAt!);
      _tell();
    },
  );

  @override
  String? get policePhone => kept.home?.policePhone;
  @override
  String? get teamPhone => kept.home?.supportPhone;
  @override
  bool get isCustomer => true;
  @override
  Spot? get spot => switch (whereabouts) {
    Here(:final spot) when !_isOlderThan(WhoMayNeedHelp.placeHolds) => spot,
    _ => null,
  };
  @override
  void findPlace() {
    if (!isLooking) unawaited(locate());
  }

  @override
  RideInDanger? get rideInDanger => alarm.rideOf(_rideNow);
  RideInDanger? get _rideNow => switch (ride) {
    CustomerRide(:final id, :final from, :final to, :final type, :final stage, captain: final captain?)
        when stage.hasCaptain || id == alarm.rideId =>
      (
        id: id,
        from: from,
        to: to,
        type: type,
        model: captain.model,
        colour: captain.colour,
        plate: captain.plate,
      ),
    _ => null,
  };
  @override
  Widget get family => SendPlaceToFamily(this);
  @override
  void allowPlace() => unawaited(PhoneLocation.openSettings());

  // --- the family that follows the ride

  /// The link, which the server makes the first time.
  Future<Answer<String>> share({Duration within = giveUpAfter}) async {
    final on = ride!;
    final answer = _heard(await api.share(on.id, within: within));
    if (answer case Got(:final value)) _setShared(on.id, value);
    return answer;
  }

  Future<Answer<void>> stopSharing() async {
    final on = ride!;
    final answer = _heard(await api.stopSharing(on.id));
    if (answer is Got) _setShared(on.id, null);
    return answer;
  }

  void _setShared(String id, String? url) {
    if (_isOver || ride?.id != id) return;
    kept.ride = CustomerRide({...ride!.json, 'shareUrl': url});
    unawaited(kept.keepRide());
    _tell();
  }

  /// The app went out of sight. An open connection would only cost battery and data, unless somebody is on the phone.
  void rest() {
    _isAway = true;
    _listenForCases();
    writing.team.rest();
    _keepBeating();
  }

  void wake() {
    if (!_isAway) return;
    _isAway = false;
    writing.team.wake();
    unawaited(refresh());
    _keepBeating();
  }

  Future<void> refresh() async {
    unawaited(locate());
    // What decides about the first page comes before what only completes it.
    await [_askRide(), _askHome(), _askAbout(), askRides()].wait;
    if (_isOver) return;
    // Afterwards, because nobody is asked during a ride.
    await [_askLandmarks(), _askConsent()].wait;
  }

  Future<void> locate() async {
    _looks += 1;
    final Whereabouts found;
    try {
      found = await PhoneLocation.find();
    } finally {
      _looks -= 1;
    }
    if (_isOver) return;
    // A place that was found a moment ago is better than none.
    if (found is LocationOff && whereabouts is Here && !_isOlderThan(const Duration(minutes: 5))) {
      _tell();
      return;
    }
    final old = whereabouts;
    final wasRefused = alarm.isRefused;
    alarm.isRefused = found is LocationRefused;
    if (found is Here) {
      // Somebody has allowed it in the settings meanwhile.
      if (wasRefused && _isFollowed) unawaited(_follow());
      _foundAt = clock.now();
      alarm.found(found.spot, found.accuracy, _foundAt!);
    }
    // A phone that lies still says every time something a little different. The prices of here stay.
    if (found is! Here ||
        old is! Here ||
        old.isExact != found.isExact ||
        metresBetween(old.spot, found.spot) > 20) {
      whereabouts = found;
    }
    _tell();
    if (pickup case final spot?) unawaited(findStreet(spot));
  }

  /// Before somebody orders: the place of an hour ago may be on the other side of the city.
  void locateAgain() {
    if (isLooking) return;
    if (whereabouts is! Here || _isOlderThan(const Duration(seconds: 30))) unawaited(locate());
  }

  /// Notes whether the network answered, and what it answered.
  Answer<T> _heard<T>(Answer<T> answer) {
    if (_isOver) return answer;
    final wasOffline = isOffline;
    isOffline = answer is NotReachable<T>;
    if (wasOffline != isOffline) {
      _keepBeating();
      _tell();
      if (!isOffline) unawaited(_afterSilence());
    }
    return answer;
  }

  /// What could not be asked for without internet.
  Future<void> _afterSilence() async {
    writing.goOn();
    await [_askHome(), _askAbout(), if (!hasRides) askRides()].wait;
    // Doors and places may have changed since this phone last heard. An unchanged list costs nothing.
    if (!_isOver) await _askLandmarks();
  }

  Future<void> _askHome() async {
    if (_heard(await api.home()) case Got(:final value) when !_isOver) {
      kept.ahead = value.now.difference(clock.now());
      unawaited(kept.keepHome(value));
      _keepBeating();
      _tell();
    }
  }

  bool get _isPaused => kept.home?.ordersPaused != null;

  /// Whether orders are taken again, for a page that waits for it.
  void askWhetherPaused() {
    if (_isPaused) unawaited(_askHome());
  }

  Future<void> _askAbout() async {
    if (_heard(await api.about()) case Got(:final value) when !_isOver) takeAbout(value);
  }

  void takeAbout(AboutMe value) {
    unawaited(kept.keepAbout(value));
    if (value.photo != kept.photoVersion) unawaited(_askPhoto(value.photo));
    _tell();
  }

  /// They agreed to an older text about their data, and this app knows the newer one (AC-16 of S-027). Asked once
  /// each time the app is opened, until they agree.
  bool asksConsent = false;
  bool _knowsConsent = false;

  Future<void> _askConsent() async {
    if (_knowsConsent) return;
    if (await api.consent() case Got(:final value) when !_isOver) {
      _knowsConsent = true;
      asksConsent = value.current == consentVersion && value.agreed.compareTo(consentVersion) < 0;
      if (asksConsent) _tell();
    }
  }

  Future<Answer<void>> agreeAgain({required String key}) async =>
      _heard(await api.agreeAgain(consentVersion, key: key));

  Future<void> _askPhoto(String? version) async {
    if (version == null) {
      unawaited(kept.keepPhoto(null, null));
    } else if (await api.myPhoto() case Got(:final value) when !_isOver) {
      unawaited(kept.keepPhoto(version, Uint8List.fromList(value)));
    }
    _tell();
  }

  @override
  Future<void> askRides() async {
    if (_heard(await api.rides()) case Got(:final value) when !_isOver) {
      hasRides = true;
      _allRides = value;
      hasAllRides = value.length < 50;
      unawaited(kept.keepRides(value));
      _tell();
    }
  }

  /// Those before the oldest that is shown.
  Future<Answer<List<RideSummary>>> askOlderRides() async {
    final answer = _heard(await api.rides(before: rides.lastOrNull?.id));
    if (answer case Got(:final value) when !_isOver) {
      _allRides = [...rides, ...value];
      hasAllRides = value.length < 50;
      _tell();
    }
    return answer;
  }

  Future<void> _askLandmarks() async {
    if (_heard(await api.landmarks(kept.landmarks.isEmpty ? null : kept.landmarksMark))
        case Got(value: (:final places, :final aleppo, :final mark)?) when !_isOver) {
      unawaited(kept.keepLandmarks(places, aleppo, mark));
      _places = null;
      _tell();
    }
  }

  // --- the ride

  bool get _isWatching => order != null || (ride?.stage.isOn ?? false);

  /// Whoever is on a ride hears it with the ride. The others have no open line, so the phone asks.
  void _listenForCases() {
    // Whoever is suspended waits for the end of it on the same page.
    final waits = cases.asksAgain ?? (kept.isSuspended ? const Duration(seconds: 30) : null);
    final every = _isOver || _isAway || _isWatching || isOffline ? null : waits;
    if (every == _caseEvery) return;
    _caseEvery = every;
    _caseTimer?.cancel();
    _caseTimer = every == null ? null : Timer.periodic(every, (_) => unawaited(_askRide()));
  }

  void _keepBeating() {
    if (_isOver) return;
    if (_isAway && !calls.isOn) {
      _timer?.cancel();
      _timer = null;
      _line.hangUp();
      return;
    }
    if (_isWatching || isOffline || _isPaused) {
      _timer ??= Timer.periodic(_beat, (_) => unawaited(_onBeat()));
    } else {
      _timer?.cancel();
      _timer = null;
    }
    if (_isWatching && order == null) {
      unawaited(_line.keep());
    } else {
      _line.hangUp();
    }
  }

  Future<void> _onBeat() async {
    _beats += 1;
    // The minutes and the age of a position go on also when nothing comes.
    _tell();
    if (_isAsking) return;
    _isAsking = true;
    try {
      final sent = order;
      if (sent != null && sent.giveUpKey != null) {
        await _sendGiveUp(sent);
      } else if (sent != null && !isUnsure) {
        await _send(sent);
      } else if (_isWatching && !_line.isOpen) {
        await _askRide();
      } else if (!_isWatching && (isOffline && _beats.isEven || _isPaused && _beats % 20 == 0)) {
        await _askHome();
      }
    } finally {
      _isAsking = false;
    }
  }

  Future<void> _askRide() async {
    if (_heard(await api.current()) case Got(:final value)) _take(value);
  }

  /// Brings what the server says about the ride, from whichever of the two ways.
  void _take(Present present) {
    if (_isOver) return;
    kept.ahead = present.now.difference(clock.now());
    final isNews = cases.take(present.cases, discount: present.discount);
    if (cases.penalties.take(present.penalties, mustTalk: present.mustTalk) || isNews) _tell();
    if (present.suspension?.at != kept.suspension?.at) {
      unawaited(kept.keepSuspension(present.suspension));
      _tell();
    }
    final (old, now) = (ride, present.ride);
    final sent = order;
    if (sent != null) {
      // The order had arrived after all.
      if (now != null && now.quoteId == sent.quoteId && sent.giveUpKey == null) {
        unawaited(kept.keepOrder(null));
        _change(now);
      }
      return;
    }
    if (now == null) {
      // Its end was long ago, and nobody was told here. The list of rides has it.
      if (old != null && old.stage.isOn) unawaited(_askEndOf(old));
      return;
    }
    if (old?.id != now.id) {
      // One that has ended belongs to the past, unless this phone followed it.
      if (now.stage.isOn) _change(now);
      return;
    }
    if (now.version > old!.version) {
      _change(now);
    } else if (now.version == old.version) {
      // The same state with a newer place of the car.
      kept.ride = now;
      _tell();
    }
  }

  Future<void> _askEndOf(CustomerRide old) async {
    if (await api.ride(old.id) case Got(:final value) when !_isOver && ride?.id == old.id) {
      if (value.version >= old.version) _change(value);
    }
  }

  void _change(CustomerRide news) {
    final old = ride;
    final now = news.withWayOf(old);
    if (now.ending?.penalty case final penalty?) {
      cases.penalties.meet(RidePenalty.fromJson(penalty.toJson()));
    }
    if (now.wasGivenUp && now.ending == null) {
      // They did it themselves before anybody was on the way, so there is nothing to tell.
      kept
        ..ride = null
        ..withdrew = null;
      unawaited(kept.keepRide());
      _keepBeating();
      unawaited(askRides());
      _tell();
      return;
    }
    kept.ride = now;
    if (now.wasWithdrawn) {
      if (old?.id == now.id && old!.captain != null) kept.withdrew = old.captain!.firstName;
    } else {
      kept.withdrew = null;
    }
    unawaited(kept.keepRide());
    _keepBeating();
    if (!now.stage.isOn) {
      unawaited(askRides());
      // They were driven, so where they were found before is over.
      if (old?.stage == RideStage.inProgress || now.stage == RideStage.completed) _foundAt = null;
      unawaited(locate());
      // What they owe now comes with this question.
      if (now.ending != null) unawaited(_askRide());
    }
    _tell();
  }

  /// The customer has seen how the ride ended.
  void closeRide() {
    if (ride?.stage.isOn ?? true) return;
    kept
      ..ride = null
      ..withdrew = null;
    hadRideAlready = false;
    unawaited(kept.keepRide());
    _keepBeating();
    _tell();
  }

  // --- how it was

  /// Once for each ride (RIDE-32). A second try whose first had arrived hears that it was given.
  Future<Answer<GivenRating>> rate(String rideId, int stars, Set<String> words, {required String key}) async {
    final answer = _heard(await api.rate(rideId, stars, words, key: key));
    if (_isOver) return answer;
    final given = switch (answer) {
      Got(:final value) => value.toJson(),
      Refused(:final problem) when problem.reason == 'given' => {'stars': stars, 'tags': words.toList()},
      _ => null,
    };
    if (given == null) return answer;
    if (ride case final on? when on.id == rideId) {
      kept.ride = CustomerRide({...on.json, 'myRating': given});
      unawaited(kept.keepRide());
    }
    if (rides.where((one) => one.id == rideId).firstOrNull case final one?) {
      takeSummary(RideSummary.fromJson({...one.toJson(), 'myRating': given}));
    } else {
      _tell();
    }
    return answer;
  }

  @override
  void takeSummary(RideSummary news) {
    if (_isOver) return;
    _allRides = [for (final one in rides) one.id == news.id ? news : one];
    unawaited(kept.keepRides(rides));
    _tell();
  }

  // --- the open connection

  late final _line = LiveLine(
    open: api.live,
    onState: (present) {
      if (_isOver) return;
      _heard(const Got(null));
      _take(present);
    },
    // The questions every 3 seconds go on meanwhile.
    onLost: () {
      if (!_isOver) unawaited(_askRide());
    },
  );

  // --- the order

  /// The 2 minutes are over without an answer.
  bool get isUnsure => order != null && !order!.until.isAfter(clock.now());

  Duration get _tries => Duration(minutes: kept.home?.resendOrderMinutes ?? 2);

  /// Sends it, and goes on by itself while nobody answers. The answer is the first one.
  Future<Answer<CustomerRide>> sendOrder(HeldPrice offer, String? note) async {
    hadRideAlready = false;
    if (order case final sent?) {
      // First the one that was given up, or it would come back beside this one.
      if (sent.giveUpKey != null) await _sendGiveUp(sent);
      if (order != null) return const NotReachable();
    }
    // One price is one ride: the next order of the same way needs another.
    _offers.removeWhere((_, held) => held.id == offer.id);
    final sent = SentOrder({
      'key': const Uuid().v4(),
      'quoteId': offer.id,
      'note': note,
      'price': offer.price,
      'cash': offer.cash,
      'type': offer.type.name,
      'from': offer.from.toJson(),
      'to': offer.to.toJson(),
      'until': clock.now().add(_tries).toIso8601String(),
    });
    // Before it leaves, so that an app that is closed now sends the same one again.
    await kept.keepOrder(sent);
    if (_isOver) return const NotReachable();
    _isAsking = true;
    _isFirstTry = true;
    try {
      return await _send(sent);
    } finally {
      _isAsking = false;
      _isFirstTry = false;
      _tell();
    }
  }

  Future<Answer<CustomerRide>> _send(SentOrder sent) async {
    final answer = _heard(await api.order(sent.quoteId, sent.note, key: sent.key));
    if (_isOver || order?.key != sent.key) return answer;
    // Given up while it was on its way: the give-up follows with the next beat.
    if (order!.giveUpKey != null) return answer;
    switch (answer) {
      case Got(:final value):
        await kept.keepOrder(null);
        if (_isOver) return answer;
        kept.ahead = value.now.difference(clock.now());
        _change(value);
      case final Failed<CustomerRide> failed when isPassing(failed):
        _keepBeating();
        _tell();
      case Refused(:final problem):
        await kept.keepOrder(null);
        if (problem.code == 'ride_active') {
          await _askRide();
          hadRideAlready = ride?.stage.isOn ?? false;
        }
        if (problem.code == 'orders_paused') unawaited(_askHome());
        // Its reason, and what is owed, come with the question about the ride.
        if (const {'account_suspended', 'penalties_open'}.contains(problem.code)) await _askRide();
        refusal = Refused(problem);
        refused = sent;
        _keepBeating();
        _tell();
      case Failed():
        break;
    }
    return answer;
  }

  /// Why the last order was not taken, until the page of the price has said it.
  Refused<CustomerRide>? refusal;
  Refused<CustomerRide>? takeRefusal() {
    final refused = refusal;
    refusal = null;
    return refused;
  }

  /// What was refused, for a page of the price that is not open any more.
  SentOrder? refused;

  /// The first try is still under way, and the pull shows it.
  bool _isFirstTry = false;

  /// The order that nobody has answered yet.
  SentOrder? get waitingOrder => _isFirstTry || isGivingUp ? null : order;

  /// Goes on trying: the same order for as long again.
  void goOnSending() {
    final sent = order;
    if (sent == null) return;
    unawaited(kept.keepOrder(sent.but({'until': clock.now().add(_tries).toIso8601String()})));
    _keepBeating();
    _tell();
    unawaited(_onBeat());
  }

  /// Cancels: ends the order whether it had arrived or not.
  void giveUpOrder() {
    final sent = order;
    if (sent == null || sent.giveUpKey != null) return;
    unawaited(kept.keepOrder(sent.but({'giveUpKey': const Uuid().v4()})));
    _keepBeating();
    _tell();
    unawaited(_onBeat());
  }

  bool get isGivingUp => order?.giveUpKey != null;

  Future<void> _sendGiveUp(SentOrder sent) async {
    final answer = _heard(await api.giveUp(sent.key, key: sent.giveUpKey!));
    if (_isOver || order?.key != sent.key) return;
    if (answer case final Failed<CustomerRide?> failed when isPassing(failed)) return;
    await kept.keepOrder(null);
    // Somebody had accepted it long ago, and nothing is cancelled that costs something without a word about it.
    if (answer case Got(value: final still?) when still.stage.isOn) _change(still);
    unawaited(askRides());
    _keepBeating();
    _tell();
  }

  // --- what a customer does to a ride. None of it is kept for later.

  /// [shown] is what the page said it costs. A higher amount ends nothing (RIDE-41).
  Future<Answer<CustomerRide>> cancel(String key, {required int shown}) =>
      _act((ride) => api.cancel(ride.id, shown: shown, key: key));

  Future<Answer<HeldPrice>> proposeDestination(Place to) async =>
      _heard(await api.proposeDestination(ride!.id, places.known(to)));

  Future<Answer<CustomerRide>> agree(HeldPrice offer, String key) => _act(
    (ride) => api.answer(
      ride.id,
      RideAnswer(
        question: RideAnswerQuestion.newDestination,
        answer: RideAnswerAnswer.yes,
        quoteId: offer.id,
      ),
      key: key,
    ),
  );

  Future<Answer<CustomerRide>> sayInHisCar({required bool isIn, required String key}) => _act(
    (ride) => api.answer(
      ride.id,
      RideAnswer(
        question: RideAnswerQuestion.inHisCar,
        answer: isIn ? RideAnswerAnswer.yes : RideAnswerAnswer.no,
      ),
      key: key,
    ),
  );

  /// Whether the customer wanted to get out, as the captain said. A no is an objection.
  Future<Answer<CustomerRide>> sayWhyStopped({required bool isTrue, required String key}) => _act(
    (ride) => api.answer(
      ride.id,
      RideAnswer(
        question: RideAnswerQuestion.stopReason,
        answer: isTrue ? RideAnswerAnswer.yes : RideAnswerAnswer.no,
      ),
      key: key,
    ),
  );

  Future<Answer<CustomerRide>> _act(Future<Answer<CustomerRide>> Function(CustomerRide ride) send) async {
    final on = ride!;
    final answer = _heard(await send(on));
    if (_isOver || ride?.id != on.id) return answer;
    if (answer case Got(:final value) when value.version >= ride!.version) {
      _change(value);
    } else if (answer is Refused) {
      // Something happened meanwhile, and the page has to show it.
      unawaited(_askRide());
    }
    return answer;
  }

  // --- names and prices

  /// The words for a point: the place itself, or «near» with [near].
  Place nameOf(Spot spot, String Function(String name) near) => switch (places.near(spot)) {
    null when _streets[spot] != null => Place(spot, _streets[spot], type: 'street'),
    null => Place(spot, null),
    (:final place, :final door?, isThere: _) => Place(
      spot,
      _texts.doorOf(door.name, place.name),
      type: place.type,
    ),
    (:final place, door: _, isThere: true) => Place(spot, place.name, type: place.type),
    (:final place, door: _, isThere: false) => Place(spot, near(place.name), type: place.type),
  };

  /// What somebody means who puts the pin there: the door or the place that it stands on, and else the point.
  Place chosenAt(Spot spot, String Function(String name) near) => switch (places.near(spot)) {
    (:final place, :final door?, isThere: _) => doorOf(place, door),
    (:final place, door: _, isThere: true) when doorsOf(place).isNotEmpty => Place.landmark(place),
    _ => switch (nameOf(spot, near)) {
      // No street has a name here. The captain and the receipt say at least in which city it is.
      Place(name: null) when isInAleppo(spot) => Place(spot, _texts.placeInAleppo),
      final place => place,
    },
  };

  Place doorOf(Landmark place, LandmarkDoor door) =>
      Place.door(place, door, _texts.doorOf(door.name, place.name));

  /// The names of streets, where no place is near.
  final _streets = <Spot, String?>{};

  Future<void> findStreet(Spot spot) async {
    if (_streets.containsKey(spot) || places.near(spot) != null || !isInArea(spot)) return;
    if (_heard(await api.street(spot)) case Got(:final value) when !_isOver) {
      _streets[spot] = value;
      if (value != null) _tell();
    }
  }

  final _offers = <(CarType, Spot, Spot), HeldPrice>{};

  /// A price that still holds for a while, or a new one.
  Future<Answer<HeldPrice>> offer(Place from, Place to, CarType type) async {
    final what = (type, from.spot, to.spot);
    // The ride carries the name of its price, and the name of a street comes a little later than the place.
    if (offerFor(from, to, type) case final offer? when offer.from.name != null || from.name == null) {
      return Got(offer);
    }
    final answer = _heard(await api.quote(places.known(from), places.known(to), type));
    if (answer case Got(:final value)) _offers[what] = value;
    if (answer case Refused(:final problem) when problem.code == 'orders_paused' && !_isPaused) {
      unawaited(_askHome());
    }
    return answer;
  }

  HeldPrice? offerFor(Place from, Place to, CarType type) {
    final offer = _offers[(type, from.spot, to.spot)];
    // As long as it takes to read it and to pull.
    return offer != null && offer.endsAt.difference(now) > const Duration(seconds: 45) ? offer : null;
  }

  void forgetOffers() => _offers.clear();

  /// Whether a car of ours stands near somebody in Aleppo. Yes or no, and nothing is ordered by it (RIDE-43).
  Future<Answer<bool>> isCaptainNear(HeldPrice offer) async => _heard(await api.isCaptainNear(offer.id));
}
