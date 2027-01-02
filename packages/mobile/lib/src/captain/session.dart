import 'dart:async';
import 'dart:convert';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart' show Widget;
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show
        AboutCaptain,
        CaptainCar,
        CaptainMoney,
        Cases,
        GivenRating,
        OwnRating,
        RidePenalty,
        RideSummary,
        WorkSuspension;
import 'package:uuid/uuid.dart';

import '../amount.dart';
import '../api.dart';
import '../calls/call_keeper.dart';
import '../cases/case_keeper.dart';
import '../customer/map_scene.dart';
import '../customer/pieces.dart' show farText, placeText;
import '../customer/places.dart';
import '../customer/ride.dart' show RideStage;
import '../l10n/texts_ar.dart';
import '../live_line.dart';
import '../safety/alarm.dart';
import '../safety/help.dart';
import '../syrian_time.dart';
import '../writing/writing.dart';
import 'captain_api.dart';
import 'kept.dart';
import 'leading.dart';
import 'money/income.dart';
import 'money/purse.dart';
import 'money/words.dart';
import 'reports.dart';
import 'way_voice.dart';
import 'work.dart';
import 'work_phone.dart';
import 'working/office.dart';

/// How the last order ended, for the page that waits for the next one.
enum LastWord { taken, expired, cancelled }

/// All that the pages of a captain show, kept on the phone and brought up to date behind them, also while the
/// screen is dark. What the captain does counts at once: without internet it waits here and is sent in its order
/// (AC-5 of S-014).
class CaptainSession extends ChangeNotifier implements WhoMayNeedHelp, WhoHasCases, WhoCalls {
  CaptainSession(this.api, this.kept);

  /// Papers, car and suspension: what the captain sends to the office and hears from it.
  late final office = Office(this);

  /// The balance and whoever tops it up.
  late final purse = Purse(this);
  late final income = Income(this);
  late final reports = Reports(this);

  final CaptainApi api;
  final KeptCaptain kept;

  @override
  late final alarm = AlarmKeeper(api, kept.alarm, onChanged: _tell);

  @override
  late final writing = Writing(api, kept.writing, onChanged: _tell, heard: _heardBeside);

  @override
  late final cases = CaseKeeper(api, kept.cases, this, onChanged: _tell, heard: _heardBeside);

  @override
  late final calls = CallKeeper(
    api,
    isCustomer: false,
    onChanged: _tell,
    heard: _heardBeside,
    isOffline: () => isOffline,
    isTold: () => _line.isOpen && !isOffline,
    now: () => now,
    ask: _askWork,
  );

  static final _texts = TextsAr();

  static const _beat = Duration(seconds: 3);

  /// How long a page waits for an answer before it goes on as it does without internet.
  static const _patience = Duration(seconds: 6);

  /// A place that is older says nothing about where the car is.
  static const _fresh = Duration(seconds: 30);

  late final phone = WorkPhone(onFound: _onFound, onChanged: () => unawaited(look()));
  late final _line = LiveLine(
    open: api.live,
    onState: (state) {
      _heard(const Got(null));
      _take(state);
    },
    onLost: () => unawaited(_onBeat()),
  );

  /// The next turn, and a new way for whoever drives another street.
  late final leading = Leading(
    ask: (rideId, here, heading) async => _heardBeside(await api.wayFrom(rideId, here, heading)),
    keep: (way) => unawaited(kept.keepWay(way)),
    places: () => places,
    isOffline: () => isOffline,
    isWaiting: () => kept.steps.isNotEmpty,
    say: speak,
    choice: () => kept.voice,
    onChanged: _tell,
  );

  Timer? _timer;
  bool _isAsking = false;
  bool _isOver = false;
  bool _isAway = false;
  int _beats = 0;

  /// The network did not answer the last time.
  @override
  bool isOffline = false;

  /// What the phone allows. Until it has said it nothing stands in the way.
  Allowed allowed = (location: 'always', notifications: true, battery: true);
  bool get canWork => allowed.location == 'always' || allowed.location == 'using';
  bool get isPhoneReady => allowed.location == 'always' && allowed.notifications && allowed.battery;

  /// The server's present moment, as well as this phone knows it.
  @override
  DateTime get now => clock.now().add(kept.ahead);

  bool get atWork => kept.atWork;

  // --- opening, leaving and coming back

  void start() {
    phone.listen();
    alarm.start();
    _count();
    _followTalk();
    writing.team.start();
    leading.follow(_shown, kept.way);
    unawaited(refresh());
    office.start();
    _follow();
  }

  @override
  void dispose() {
    _isOver = true;
    for (final timer in [_timer, _patient, _offerEnds, _workEnds, _greenEnds]) {
      timer?.cancel();
    }
    alarm.end();
    office.end();
    purse.end();
    income.end();
    leading.end();
    calls.end();
    writing.end();
    cases.end();
    phone.hangUp();
    _line.hangUp();
    super.dispose();
  }

  /// The person signed out of this phone.
  void leave() {
    _isOver = true;
    _timer?.cancel();
    calls.end();
    alarm.end();
    office.end();
    purse.end();
    income.end();
    writing.end();
    cases.end();
    _line.hangUp();
    unawaited(phone.quiet());
    unawaited(phone.stop());
  }

  /// The app went out of sight. At work and on a ride it goes on all the same.
  void rest() {
    _isAway = true;
    writing.team.rest();
    _follow();
  }

  void wake() {
    if (!_isAway) return;
    _isAway = false;
    writing.team.wake();
    unawaited(refresh());
    office.sendAgain();
    _follow();
  }

  Future<void> refresh() async {
    unawaited(look());
    // What waits here comes first: whoever asks was heard, and then nobody believes that they had no internet.
    if (kept.steps.isNotEmpty) await _drain();
    if (_isOver) return;
    await [
      if (kept.steps.isEmpty && kept.workKey == null) _askWork(),
      _askHome(),
      _askAbout(),
      askRides(),
    ].wait;
    if (_isOver) return;
    await _askLandmarks();
  }

  /// What the phone allows now.
  Future<void> look() async => _allow(await phone.check());
  Future<void> allow(String what) async => _allow(await phone.ask(what));
  void _allow(Allowed now) {
    if (_isOver) return;
    allowed = now;
    alarm.isRefused = !canWork;
    _tell();
  }

  /// Everybody hears it, and the phone does what belongs to it.
  void tell() => _tell();
  void _tell() {
    if (_isOver) return;
    _count();
    _followTalk();
    leading.follow(_shown, kept.way);
    _follow();
    notifyListeners();
  }

  void _followTalk() {
    final ride = _shown;
    final isOn = ride?.stage.isOn ?? false;
    writing.ride.follow(ride?.id, ride?.chat, isOn: isOn, name: ride?.name);
    final wasCalling = calls.isOn;
    calls.follow(
      rideId: ride?.id,
      chat: ride?.chat,
      isOn: isOn,
      canCall: ride?.canCall ?? false,
      call: ride?.call,
      name: ride?.name,
      // A place without a name would say nothing.
      from: ride?.stage == RideStage.accepted ? ride!.from.name : null,
    );
    // Also in the middle of a sentence of the way.
    if (calls.isOn && !wasCalling) unawaited(phone.hush());
  }

  /// Notes whether the network answered, and what it answered.
  Answer<T> heard<T>(Answer<T> answer) => _heard(answer);
  Answer<T> _heard<T>(Answer<T> answer) {
    if (_isOver) return answer;
    final wasOffline = isOffline;
    isOffline = answer is NotReachable<T>;
    if (wasOffline != isOffline) {
      _tell();
      if (!isOffline) unawaited(_afterSilence());
    }
    return answer;
  }

  /// As [_heard], for what the work does not need. When the server has no answer to one of these, whether there is
  /// internet is decided by the question about the work: a captain without the list of cities can still drive.
  Answer<T> _heardBeside<T>(Answer<T> answer) {
    if (answer is! NotReachable<T>) return _heard(answer);
    if (!_isOver && !isOffline && kept.steps.isEmpty && kept.workKey == null) unawaited(_askWork());
    return answer;
  }

  Answer<T> heardBeside<T>(Answer<T> answer) => _heardBeside(answer);

  /// As [_heardBeside], and waits until it is known whether there is internet.
  Future<Answer<T>> settled<T>(Answer<T> answer) async {
    if (answer is! NotReachable<T>) return _heard(answer);
    if (!_isOver && !isOffline && kept.steps.isEmpty && kept.workKey == null) await _askWork();
    return answer;
  }

  bool _isCatchingUp = false;

  /// What could not be sent or asked for without internet. One at a time: where only some questions are answered,
  /// each answer would otherwise begin it again.
  Future<void> _afterSilence() async {
    if (_isCatchingUp) return;
    _isCatchingUp = true;
    try {
      writing.goOn();
      await _onBeat();
      office.sendAgain();
      purse.askAnew();
      income.askAnew();
      if (_isOver || kept.steps.isNotEmpty) return;
      await [_askHome(), _askAbout(), askRides()].wait;
      // Places may have changed since this phone last heard. An unchanged list costs nothing.
      if (!_isOver) await _askLandmarks();
    } finally {
      _isCatchingUp = false;
    }
  }

  Future<void> _askHome() async {
    if (_heardBeside(await api.home()) case Got(:final value) when !_isOver) {
      unawaited(kept.keepHome(value));
      _tell();
    }
  }

  Future<void> askAbout() => _askAbout();

  bool _isAskingAbout = false;

  /// One at a time: with every state it may be asked for again.
  Future<void> _askAbout() async {
    if (_isAskingAbout || _isOver) return;
    _isAskingAbout = true;
    final answer = _heardBeside(await api.about());
    _isAskingAbout = false;
    if (answer case Got(:final value)) takeAbout(value);
  }

  /// An answer that was on its way while something was sent may be older than what is known.
  void takeAbout(AboutCaptain about) {
    if (_isOver || about.account < (kept.about?.account ?? 0)) return;
    final before = kept.about;
    unawaited(kept.keepAbout(about));
    office.took(before);
    _tell();
  }

  /// Null as long as the account is open, and also during a ride: the news comes after its receipt.
  WorkSuspension? get suspension => kept.account.suspension;

  CaptainCar? get car => kept.about?.car;
  int get _nearMetres => kept.about?.nearMetres ?? 150;
  int get noShowMinutes => kept.about?.noShowMinutes ?? 5;

  /// Whether the server was asked for the rides since the app opened.
  bool hasRides = false;

  @override
  List<RideSummary> get knownRides => kept.rides;

  @override
  Future<bool> askRides() async {
    if (_heardBeside(await api.rides()) case Got(:final value) when !_isOver) {
      hasRides = true;
      // One that ended here a moment ago may not have arrived there yet.
      if (kept.steps.isEmpty) unawaited(kept.keepRides(value));
      _tell();
      return true;
    }
    return false;
  }

  /// A ride of the list became another one.
  @override
  void takeSummary(RideSummary news) {
    if (_isOver) return;
    unawaited(kept.keepRides([for (final one in kept.rides) one.id == news.id ? news : one]));
    if (kept.ride case final ride? when ride.id == news.id) {
      final json = news.toJson();
      kept.ride = ride.but({
        for (final part in const ['report', 'reportUntil', 'myRating', 'rateUntil']) part: json[part],
      });
      unawaited(kept.keepWork());
    }
    _tell();
  }

  // --- how it was

  /// Once for each ride (RIDE-32). A second try whose first had arrived hears that it was given.
  Future<Answer<GivenRating>> rate(String rideId, int stars, Set<String> words, {required String key}) async {
    final answer = _heardBeside(await api.rate(rideId, stars, words, key: key));
    if (_isOver) return answer;
    final given = switch (answer) {
      Got(:final value) => value.toJson(),
      Refused(:final problem) when problem.reason == 'given' => {'stars': stars, 'tags': words.toList()},
      _ => null,
    };
    if (given == null) return answer;
    final summary = switch (kept.ride) {
      final ride? when ride.id == rideId =>
        kept.rides.where((one) => one.id == rideId).firstOrNull ?? summaryOf(ride),
      _ => kept.rides.where((one) => one.id == rideId).firstOrNull,
    };
    if (summary != null) takeSummary(RideSummary.fromJson({...summary.toJson(), 'myRating': given}));
    return answer;
  }

  /// The last answer, as long as the app is open.
  OwnRating? ownRating;

  Future<Answer<OwnRating>> askOwnRating() async {
    final answer = _heardBeside(await api.ownRating());
    if (answer case Got(:final value) when !_isOver) {
      ownRating = value;
      _tell();
    }
    return answer;
  }

  Future<void> _askLandmarks() async {
    if (_heardBeside(await api.landmarks(kept.landmarks.isEmpty ? null : kept.landmarksMark))
        case Got(value: (:final places, :final aleppo, :final mark)?) when !_isOver) {
      unawaited(kept.keepLandmarks(places, aleppo, mark));
      _places = null;
      _tell();
    }
  }

  PlaceList? _places;
  @override
  PlaceList get places => _places ??= PlaceList(kept.landmarks, kept.aleppo);

  /// The type of a place that we know, for its icon.
  String typeOf(Place place) => places.near(place.spot)?.place.type ?? place.type;

  // --- the clock behind the pages

  bool get _isWatching => atWork || (_shown?.stage.isOn ?? false);

  /// Somebody in the office decides, and nobody tells a phone that is off work.
  bool get _awaitsOffice => suspension != null || office.isUnderReview;

  /// Off work a shop reaches only a captain who looks at the app.
  bool get _awaitsShop => !_isAway && purse.listens;

  /// Nor what we decide about a complaint of one's own.
  bool get _awaitsCases => !_isAway && cases.asksAgain != null;
  bool get _hasWaiting => kept.steps.isNotEmpty || kept.workKey != null;

  /// What has to go on for what is known now: the questions, the open connection, the service of the phone, the
  /// ringing, and what ends by itself.
  void _follow() {
    if (_isOver) return;
    if (_isWatching ||
        _hasWaiting ||
        (isOffline || _awaitsOffice || _awaitsShop || _awaitsCases) && !_isAway) {
      _timer ??= Timer.periodic(_beat, (_) {
        // The minutes and the age of a place go on also when nothing comes.
        _tell();
        unawaited(_onBeat());
      });
    } else {
      _timer?.cancel();
      _timer = null;
    }
    if (_isWatching) {
      unawaited(_line.keep());
    } else {
      _line.hangUp();
    }
    _followPhone();
    _followOffer();
    _followQuestion();
  }

  Future<void> _onBeat() async {
    _beats += 1;
    if (_isAsking || _isOver) return;
    _isAsking = true;
    try {
      if (kept.steps.isNotEmpty) {
        await _drain();
      } else if (kept.workKey != null) {
        await _sendStop();
      } else if (_isWatching && (!_line.isOpen || isOffline)) {
        await _askWork();
      } else if (isOffline && !_isWatching && _beats.isEven) {
        await _askWork();
      } else if (_awaitsShop && !_isWatching && _beats.isEven) {
        await _askWork();
      } else if (_awaitsCases && !_isWatching && _beats % 20 == 0) {
        await _askWork();
      } else if (_awaitsOffice && !_isWatching && _beats % 3 == 0) {
        await _askWork();
      }
    } finally {
      _isAsking = false;
    }
  }

  // --- where the car is

  Found? _found;
  DateTime? _sentPlaceAt;
  bool _isSendingPlace = false;

  /// The server said that the car is too far. Until the phone finds itself again that counts.
  bool _isFar = false;

  /// Where the car is, for the map.
  Spot? get here => _found?.spot;
  bool get isPlaceOld => _found == null || clock.now().difference(_found!.at) > _fresh;

  Found? get _known => isPlaceOld ? null : _found;

  /// Whether the phone knows that it is not there yet. What it does not know keeps nobody back: the server marks
  /// such a ride (RIDE-19).
  bool isTooFarFrom(Place place) {
    if (_isFar) return true;
    final known = _known;
    return known != null &&
        known.accuracy <= _nearMetres &&
        metresBetween(known.spot, place.spot) > _nearMetres;
  }

  void _onFound(Spot spot, double accuracy, Duration age, {bool isFaked = false}) {
    if (_isOver) return;
    final at = clock.now().subtract(age);
    alarm.found(spot, accuracy, at);
    leading.found(spot, accuracy, at);
    final before = _known;
    // A guess does not replace what the phone knew well a moment ago.
    if (before != null && accuracy > _nearMetres && before.accuracy <= _nearMetres) return;
    _found = (spot: spot, accuracy: accuracy, at: at, isFaked: isFaked);
    _isFar = false;
    unawaited(_sendPlace());
    _tell();
  }

  Future<void> _sendPlace() async {
    final found = _found!;
    final isOnRide = kept.ride?.stage.isOn ?? false;
    final every = Duration(seconds: isOnRide ? 3 : 10) - const Duration(milliseconds: 200);
    final sentAt = clock.now();
    if (!_isWatching || _hasWaiting || _isSendingPlace) return;
    if (_sentPlaceAt != null && sentAt.difference(_sentPlaceAt!) < every) return;
    _sentPlaceAt = sentAt;
    _isSendingPlace = true;
    try {
      _heard(
        await api.position({
          'place': {'longitude': found.spot.longitude, 'latitude': found.spot.latitude},
          'accuracy': found.accuracy,
          'takenAt': found.at.toUtc().toIso8601String(),
          'sentAt': sentAt.toUtc().toIso8601String(),
          if (found.isFaked) 'isFaked': true,
        }),
      );
    } finally {
      _isSendingPlace = false;
    }
  }

  // --- going to work and leaving it

  bool isStartingWork = false;

  /// Why the work did not begin, or what the server refused. Gone with the next press.
  Failed<Object?>? trouble;

  final _startIntention = Intention();

  /// How often in a row the server said that somebody else works with the car (CAP-8). Null: nobody does.
  int? carIsBusy;

  void forgetBusyCar() {
    if (carIsBusy == null) return;
    carIsBusy = null;
    _tell();
  }

  Future<void> startWork() async {
    if (isStartingWork || !canWork) return;
    isStartingWork = true;
    trouble = null;
    said = null;
    _tell();
    // Whatever was switched off meanwhile: the page then says what is missing.
    await look();
    if (_isOver) return;
    if (!canWork) {
      isStartingWork = false;
      return _tell();
    }
    // A stop that has not arrived yet would end the work that begins now.
    if (kept.workKey != null) await _sendStop();
    final answer = kept.workKey != null
        ? const NotReachable<Map<String, dynamic>>()
        : _heard(await api.setWork(atWork: true, key: _startIntention.keyFor('start')));
    if (_isOver) return;
    isStartingWork = false;
    switch (answer) {
      case Got(:final value):
        _startIntention.end();
        carIsBusy = null;
        _take(value);
      case Refused(:final problem) when problem.code == 'car_busy':
        // The next try asks anew.
        _startIntention.end();
        carIsBusy = (carIsBusy ?? 0) + 1;
      case Refused(:final problem) when problem.code == 'suspended':
        _startIntention.end();
        // The reason comes with the work.
        await _askWork();
      case final Failed<Map<String, dynamic>> failed:
        trouble = failed;
    }
    _tell();
  }

  /// At once, also without internet: from here on nobody knows where the captain is.
  void stopWork() {
    if (_shown?.stage.isOn ?? false) return;
    kept
      ..atWork = false
      ..workKey = const Uuid().v4();
    unawaited(kept.keepWork());
    _offer = null;
    _asksUntil = null;
    said = null;
    trouble = null;
    _tell();
    unawaited(_onBeat());
  }

  Future<void> _sendStop() async {
    final key = kept.workKey!;
    final answer = _heard(await api.setWork(atWork: false, key: key));
    if (_isOver || kept.workKey != key) return;
    if (answer case final Failed<Map<String, dynamic>> failed when isPassing(failed)) return;
    kept.workKey = null;
    unawaited(kept.keepWork());
    if (answer case Got(:final value)) {
      _take(value);
    } else {
      await _askWork();
    }
  }

  /// Is somebody still there, until when. The work ends then by itself.
  DateTime? get asksUntil =>
      atWork && !(_shown?.stage.isOn ?? false) && _asksUntil != _answeredUntil ? _asksUntil : null;
  DateTime? _asksUntil;
  DateTime? _answeredUntil;
  Timer? _workEnds;
  DateTime? _workEndsAt;

  Future<void> sayHere() async {
    final until = _answeredUntil = _asksUntil;
    if (until == null) return;
    _tell();
    final answer = _heard(await api.setWork(atWork: true, key: const Uuid().v4()));
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        _take(value);
      case Failed():
        // Nobody heard it, so it is still asked.
        _answeredUntil = null;
        _tell();
    }
  }

  /// An order rings, or the phone only shakes.
  void ringLoud({required bool isLoud}) {
    unawaited(kept.keepLoud(isLoud: isLoud));
    _tell();
  }

  /// A sentence of the voice of the way.
  void speak(List<String> sentence) {
    // Nobody hears two voices at once, and the other one would hear it too.
    if (calls.isOn) return;
    final files = chosenVoice?.filesOf(sentence) ?? const [];
    if (files.isNotEmpty) unawaited(phone.say(files));
  }

  /// Also in the middle of a sentence.
  void chooseVoice(VoiceChoice choice) {
    unawaited(kept.keepVoice(choice));
    if (choice == VoiceChoice.none) unawaited(phone.hush());
    _tell();
  }

  /// The button on the map. Pressed again it speaks as it did before.
  void muteVoice() {
    if (kept.voice == VoiceChoice.none) return chooseVoice(_voiceBefore);
    _voiceBefore = kept.voice;
    chooseVoice(VoiceChoice.none);
  }

  VoiceChoice _voiceBefore = VoiceChoice.all;

  /// How an order sounds on this phone, for some seconds.
  Future<void> tryRing() => phone.ring(
    id: 'try',
    title: _texts.newOrder,
    lines: [_texts.ringTried],
    left: const Duration(seconds: 5),
    isLoud: kept.isLoud,
  );

  /// Enough of the trial. An order that rings meanwhile goes on.
  void endTrial() {
    if (!_isRinging) unawaited(phone.quiet());
  }

  void _followQuestion() {
    final until = asksUntil;
    if (until == _workEndsAt) return;
    _workEndsAt = until;
    _workEnds?.cancel();
    if (until == null) return;
    // The server ends it by itself. The phone does it when nobody tells it so.
    _workEnds = Timer(until.difference(now) + const Duration(seconds: 2), stopWork);
  }

  // --- what the phone does by itself

  bool _isWorking = false;
  bool _isFollowing = false;
  bool _isDriving = false;
  (String, String)? _standing;

  void _followPhone() {
    // Also while the location is switched off: the phone tells it when it is on again. And after the work until the
    // last step has arrived, but then without looking where the car is.
    // And as long as an alarm is open, whether at work or not.
    final follows = (_isWatching || alarm.isOpen) && allowed.location != 'refused';
    final works = follows || kept.steps.isNotEmpty && allowed.location != 'refused';
    final ride = _shown;
    final minutes = ride?.stage == RideStage.accepted ? wayTo(ride!).minutes : null;
    final words = switch (ride?.stage) {
      RideStage.accepted => (
        minutes == null
            ? _texts.nameWaitsShort(ride!.name)
            : _texts.nameWaitsMinutes(ride!.name, _texts.minutes(minutes)),
        _texts.meetsAt(placeText(_texts, ride.from)),
      ),
      RideStage.arrived => (_texts.askForCode(ride!.name), _texts.notBeforeHeSits),
      RideStage.inProgress => (
        _texts.rideTo(placeText(_texts, ride!.to)),
        ride.cash == 0 ? _texts.withoutCash(ride.name) : _texts.withAndPrice(ride.name, amount(ride.cash)),
      ),
      _ when !_isWatching && alarm.isOpen => (_texts.askedForHelp, _texts.sendingPlaceText),
      _ when !follows => (_texts.sendsLastRide, _texts.placeUnknownNow),
      _ => (_texts.atWorkLong, _texts.ringsWhenOrder),
    };
    if (works && (!_isWorking || follows != _isFollowing)) {
      unawaited(phone.start(words.$1, words.$2, follows: follows));
    } else if (!works && _isWorking) {
      unawaited(phone.stop());
    } else if (works && words != _standing) {
      unawaited(phone.tell(words.$1, words.$2));
    }
    final drives = works && (ride?.stage.isOn ?? false);
    if (drives != _isDriving) unawaited(phone.drive(isDriving: drives));
    _isDriving = drives;
    _isWorking = works;
    _isFollowing = follows;
    _standing = words;
  }

  // --- an order that this phone is asked for

  Offer? _offer;

  /// Those that this captain has answered, or that are over. An older message must not bring them back.
  final _answered = <String>{};
  final _acceptKeys = <String, String>{};
  (String, int)? _promised;
  String? _toldOffer;
  LastWord? said;
  bool isAccepting = false;

  /// Another captain was first, although this one had accepted. Gone after some seconds.
  bool wasLate = false;

  /// Also while the end of a ride still stands there: for the server this captain is free, and an order that nobody
  /// sees would count as missed.
  /// But whoever still has to let somebody get out safely reads that first.
  Offer? get offer => switch (_shown) {
    CaptainRide(:final stage, :final wrongCode) when stage.isOn || wrongCode == 'not_in_his_car' => null,
    _ => _offer,
  };

  /// The ride that the customer has just cancelled, when an order comes before the captain has read it.
  CaptainRide? get cancelledBefore =>
      _offer != null && _shown?.stage == RideStage.cancelled && _shown?.endedBy == 'customer' ? _shown : null;

  String? _rung;
  bool _isRinging = false;
  Timer? _offerEnds;
  String? _offerEndsFor;

  void _followOffer() {
    final offer = this.offer;
    if (offer == null || isAccepting) {
      if (_isRinging) unawaited(phone.quiet());
      _isRinging = false;
    } else if (_rung != offer.id) {
      _rung = offer.id;
      _isRinging = true;
      unawaited(
        phone.ring(
          id: offer.id,
          title: _texts.newOrderFor(orderWord(_texts, offer.way), amount(offer.price)),
          lines: [
            _texts.orderFrom(placeText(_texts, offer.from), farText(_texts, offer.metresToPickup)),
            _texts.toPlace(placeText(_texts, offer.to)),
            _texts.pressToSee,
          ],
          left: offer.endsAt.difference(now),
          isLoud: kept.isLoud,
        ),
      );
    }
    if (offer?.id == _offerEndsFor) return;
    _offerEndsFor = offer?.id;
    _offerEnds?.cancel();
    if (offer == null) return;
    // The server tells how it ended. Whoever hears nothing sees that its time is over.
    _offerEnds = Timer(offer.endsAt.difference(now) + const Duration(milliseconds: 2500), _expire);
  }

  void _expire() {
    final over = _offer;
    if (over == null || isAccepting || over.endsAt.isAfter(now)) return;
    _toldOffer = over.id;
    _answered.add(over.id);
    _offer = null;
    said = LastWord.expired;
    _tell();
  }

  /// Not kept for later: another captain may have it by then.
  Future<void> accept() async {
    final offer = this.offer;
    if (offer == null || isAccepting) return;
    isAccepting = true;
    trouble = null;
    // The next ride is on its way, and nothing stands before it.
    left = null;
    _tell();
    final key = _acceptKeys[offer.id] ??= const Uuid().v4();
    final answer = _heard(await api.accept(offer.id, key: key));
    if (_isOver) return;
    isAccepting = false;
    switch (answer) {
      case Got(:final value):
        _answered.add(offer.id);
        _offer = null;
        said = null;
        _promised = (value.id, offer.metresToPickup);
        _takeRide(value);
      case final Failed<CaptainRide> failed when isPassing(failed):
        // It may have arrived. Then the ride comes with the next state.
        trouble = failed;
        _expire();
        unawaited(_onBeat());
      case Refused(:final problem):
        _answered.add(offer.id);
        _toldOffer = offer.id;
        _offer = null;
        switch (problem.reason) {
          case 'taken':
            wasLate = true;
          case 'cancelled':
            said = LastWord.cancelled;
          case 'expired':
            said = LastWord.expired;
          default:
            trouble = Refused(problem);
            unawaited(_askWork());
        }
      case Failed():
        break;
    }
    _tell();
  }

  void closeLate() {
    wasLate = false;
    _tell();
  }

  /// A refusal. Nobody waits for the answer.
  Future<void> refuse() async {
    final offer = this.offer;
    if (offer == null || isAccepting) return;
    _answered.add(offer.id);
    _offer = null;
    trouble = null;
    _tell();
    final key = const Uuid().v4();
    while (!_isOver) {
      final answer = _heard(await api.refuse(offer.id, key: key));
      if (answer case Got(:final value)) return _take(value);
      if (!isPassing(answer as Failed) || !offer.endsAt.isAfter(now)) return;
      await Future<void>.delayed(_beat);
    }
  }

  // --- the ride

  /// The ride as this captain has left it, also when the server has not heard of it yet.
  CaptainRide? get ride => _shown;
  CaptainRide? _shown;

  /// The step whose answer a page is waiting for.
  String? get acting => kept.steps.where((step) => step.key == _held).firstOrNull?.what;
  String? _held;
  Timer? _patient;
  bool _isDraining = false;

  /// The code was typed without internet, and nobody has checked it.
  bool get isCodeUnchecked =>
      _shown?.stage == RideStage.inProgress &&
      kept.steps.any((step) => step.what == 'start' && step.rideId == _shown!.id);

  /// What the captain did to this ride has not arrived yet, so only the server knows what follows from it.
  bool waitsFor(CaptainRide ride) => kept.steps.any((step) => step.rideId == ride.id);

  /// The last code was wrong: how many tries are left, and 0 when the customer has another one now.
  int? codeTriesLeft;
  int wrongCodes = 0;

  /// So many steps were not taken by the server. What was typed for one of them is empty again.
  int refusals = 0;

  /// Something the captain did has not arrived yet. Whoever signs out now would lose it.
  bool get hasUnsent => kept.steps.isNotEmpty;

  /// The right one shows itself for a moment before the ride begins.
  bool isCodeRight = false;
  String? _greenFor;
  Timer? _greenEnds;

  /// It had ended for the customer before what the captain did without internet arrived.
  bool get wasOvertaken => _shown?.id == _overtaken;
  String? _overtaken;

  /// The customer goes somewhere else now, and the captain has not read it yet.
  bool hasNewDestination = false;

  /// The captain takes the cash.
  bool get isAtCash {
    final ride = _shown;
    return ride?.stage == RideStage.inProgress && (ride!.isStopped || kept.reached?.rideId == ride.id);
  }

  void _count() {
    var ride = kept.ride;
    if (ride == null || ride.id == kept.closedRide) {
      _shown = null;
      return;
    }
    for (final step in kept.steps) {
      if (step.rideId != ride!.id || step.key == _held) break;
      ride =
          step.on(
            ride,
            ahead: kept.ahead,
            noShowAfter: Duration(minutes: noShowMinutes),
          ) ??
          ride;
    }
    _shown = ride;
  }

  Future<void> arrive() => _do('arrive');
  Future<void> begin(String code) => _do('start', more: {'code': code});
  Future<void> sayNobodyCame() => _do('no-show');
  Future<void> stopForCustomer() =>
      _do('stop', more: {'reason': 'customer_wants_out', 'shownPrice': _shown!.stopPrice(_known?.spot)});
  Future<void> stopForCar() => _do('stop', more: {'reason': 'car_broken'});
  Future<void> finish(int received) {
    final reached = _shown!.isStopped ? null : kept.reached;
    return _do(
      'finish',
      more: {'received': received},
      at: reached == null ? null : (spot: reached.spot, accuracy: reached.accuracy),
    );
  }

  /// The destination is reached: only this phone knows it, until the amount is written.
  void reach() {
    final found = _known;
    kept.reached = (rideId: _shown!.id, spot: found?.spot, accuracy: found?.accuracy ?? 0);
    unawaited(kept.keepWork());
    _tell();
  }

  /// The captain is still looking for the door. Only this phone knows the end so far.
  void goBackToWay() {
    kept.reached = null;
    unawaited(kept.keepWork());
    _tell();
  }

  Future<void> _do(
    String what, {
    Map<String, dynamic> more = const {},
    ({Spot? spot, double accuracy})? at,
  }) async {
    final ride = _shown;
    if (ride == null || _held != null) return;
    final known = _known;
    final place = at == null
        ? (known == null ? null : (spot: known.spot, accuracy: known.accuracy))
        : (at.spot == null ? null : (spot: at.spot!, accuracy: at.accuracy));
    final step = Step.now(
      key: const Uuid().v4(),
      rideId: ride.id,
      what: what,
      more: more,
      at: place,
      happenedAt: clock.now(),
    );
    trouble = null;
    codeTriesLeft = null;
    if (!isOffline && kept.steps.isEmpty) {
      _held = step.key;
      _patient = Timer(_patience, () {
        _release();
        _tell();
      });
    }
    // Before it leaves, so that an app that is closed now sends the same one again.
    final written = kept.keepSteps([...kept.steps, step]);
    _tell();
    await written;
    if (!_isOver) await _drain();
  }

  void _release() {
    _held = null;
    _patient?.cancel();
    _patient = null;
  }

  /// Sends what waits, one after the other, each only when the one before it was answered.
  Future<void> _drain() async {
    if (_isDraining) return;
    _isDraining = true;
    try {
      while (kept.steps.isNotEmpty && !_isOver) {
        final step = kept.steps.first;
        final answer = _heard(await api.send(step, clock.now()));
        if (_isOver) return;
        final wasHeld = _held == step.key;
        if (wasHeld) _release();
        switch (answer) {
          case Got(:final value):
            unawaited(kept.keepSteps(kept.steps.skip(1).toList()));
            if (value.stage == RideStage.cancelled && value.endedBy != 'captain') _overtaken = value.id;
            if (step.what == 'start' && wasHeld) _showGreen(step.key);
            _takeRide(value);
          case final Failed<CaptainRide> failed when isPassing(failed):
            _tell();
            return;
          case Refused(:final problem):
            if (problem.code == 'signed_out') return;
            await _refused(step, Refused(problem));
          case Failed():
            break;
        }
        _tell();
      }
    } finally {
      _isDraining = false;
    }
    if (!_isOver && !(kept.ride?.stage.isOn ?? false)) unawaited(askRides());
  }

  /// The server does not take this step, so none that followed it happened either.
  Future<void> _refused(Step step, Refused<CaptainRide> refusal) async {
    unawaited(
      kept.keepSteps([
        for (final one in kept.steps)
          if (one.rideId != step.rideId) one,
      ]),
    );
    refusals += 1;
    if (kept.closedRide == step.rideId) kept.closedRide = null;
    if (step.what != 'finish') kept.reached = null;
    switch (refusal.problem.code) {
      case 'code_wrong' || 'too_many_tries':
        codeTriesLeft = refusal.problem.triesLeft ?? 0;
        wrongCodes += 1;
      case 'too_far':
        _isFar = true;
        kept.reached = null;
      default:
        trouble = refusal;
        await _askWork();
    }
    unawaited(kept.keepWork());
  }

  void _showGreen(String key) {
    if (_greenFor == key) return;
    _greenFor = key;
    isCodeRight = true;
    _greenEnds?.cancel();
    _greenEnds = Timer(const Duration(milliseconds: 520), () {
      isCodeRight = false;
      _tell();
    });
  }

  /// Only with a connection: until then the customer would wait for somebody who does not come.
  /// [reason] is one of the contract: a dangerous street counts for nothing, and the team reads all of them (AC-10 of
  /// S-023).
  Future<Failed<Object?>?> withdraw(String reason, String key) async {
    final ride = kept.ride;
    if (ride == null) return null;
    final answer = _heard(await api.withdraw(ride.id, reason, key: key));
    if (_isOver) return null;
    switch (answer) {
      case Got(:final value):
        if (kept.ride?.id == ride.id) kept.ride = null;
        left = (name: ride.name, isUnsafe: reason == 'unsafe_area');
        _take(value);
        unawaited(kept.keepWork());
        return null;
      case final Failed<Map<String, dynamic>> failed:
        if (!isPassing(failed)) unawaited(_askWork());
        return failed;
    }
  }

  /// The ride that the captain has just left, until they have read what follows from it.
  ({String name, bool isUnsafe})? left;

  void readLeft() {
    left = null;
    _tell();
  }

  // --- a call for help

  @override
  String? get policePhone => kept.home?.policePhone;
  @override
  String? get teamPhone => kept.home?.supportPhone;
  @override
  bool get isCustomer => false;
  @override
  Spot? get spot => switch (_found) {
    final found? when clock.now().difference(found.at) <= WhoMayNeedHelp.placeHolds => found.spot,
    _ => null,
  };
  @override
  void findPlace() {
    // At work the phone says all the time where it is, and otherwise from the press on.
  }
  @override
  Widget? get family => null;
  @override
  RideInDanger? get rideInDanger => alarm.rideOf(_rideNow);
  RideInDanger? get _rideNow {
    final (ride, car) = (_shown, this.car);
    if (ride == null || car == null || !ride.stage.isOn && ride.id != alarm.rideId) return null;
    return (
      id: ride.id,
      from: ride.from,
      to: ride.to,
      type: ride.type,
      model: car.model,
      colour: car.colour,
      plate: car.plate,
    );
  }

  @override
  void allowPlace() => unawaited(allow('location'));

  void readDestination() {
    hasNewDestination = false;
    _tell();
  }

  /// The captain has seen how the ride ended.
  void closeRide() {
    final ride = _shown;
    if (ride == null || ride.stage.isOn) return;
    kept
      ..closedRide = ride.id
      ..reached = null;
    if (kept.rides.every((one) => one.id != ride.id)) {
      unawaited(kept.keepRides([summaryOf(ride), ...kept.rides]));
    }
    if (kept.steps.isEmpty) kept.ride = null;
    unawaited(kept.keepWork());
    trouble = null;
    _tell();
  }

  RideSummary summaryOf(CaptainRide ride) => RideSummary.fromJson({
    for (final part in const [
      'id',
      'number',
      'state',
      'vehicleType',
      'from',
      'to',
      'price',
      'discount',
      'cash',
      'penaltyCount',
      'ownPenalties',
      'createdAt',
      'endedBy',
      'myRating',
      'rateUntil',
    ])
      part: ride.json[part],
    'received': ride.received,
    'startedAt': ride.since(RideStage.inProgress)?.toUtc().toIso8601String(),
    'endedAt': (ride.since(ride.stage) ?? now).toUtc().toIso8601String(),
    'stopReason': ride.stopReason,
    'captain': null,
    'customer': ride.name,
    // Until the server lists it: the order came a moment before the acceptance.
    'commission': switch ((ride.commission, ride.since(RideStage.accepted))) {
      (final its?, final since?) when !waitsForCommissionOf(ride) => {
        ...its.json,
        'day': nameOfSyrianDay(since),
      },
      _ => null,
    },
  });

  /// What was received today, what of it stays, and with how many rides, by the clock of Syria. [without] a ride: as
  /// it was before it. What a discount brought to the balance stays too. What stays is not known until the server has said the commission of each.
  ({int received, int? stays, int count}) today({String? without}) {
    final done = [
      for (final ride in kept.rides)
        if (ride.id != without && ride.state.toJson() == 'completed' && isToday(ride)) ride,
    ];
    final received = done.fold(0, (sum, one) => sum + keptFrom(one, reports.of(one.toJson())));
    final taken = done.fold(
      0,
      (sum, one) =>
          sum +
          switch (Commission.of(one.commission?.toJson())) {
            final its? => cutOf(its, reports.of(one.toJson())),
            _ => 0,
          },
    );
    final added = done.fold(0, (sum, one) => sum + (one.discount?.used ?? 0));
    final waits = done.any((one) => one.commission == null);
    return (received: received, stays: waits ? null : received + added - taken, count: done.length);
  }

  bool isToday(RideSummary ride) => syrianDay(_texts, dayOf(ride), now) == _texts.today;

  /// The day to which a ride belongs everywhere: the one of its offer, also when it ended after midnight.
  static DateTime dayOf(RideSummary ride) => switch (ride.commission?.day) {
    final day? => noonOf(day),
    _ => ride.endedAt ?? ride.createdAt,
  };

  /// How far it still is and how long it takes, worked out here between two answers and without internet.
  ({double metres, int? minutes}) wayTo(CaptainRide ride) {
    if (ride.id == _shown?.id) {
      if (leading.rest case final rest?) return rest;
    }
    final isRiding = ride.stage == RideStage.inProgress;
    final line = isRiding ? ride.line : ride.lineToPickup;
    final target = isRiding ? ride.to.spot : ride.from.spot;
    final whole = isRiding ? ride.minutes : ride.minutesToPickup;
    if (line.length < 2) {
      // The server works the way out some seconds after the acceptance. Until then what the order said holds.
      final accepted = ride.since(RideStage.accepted);
      if (_promised case (final id, final metres)
          when id == ride.id &&
              !isRiding &&
              accepted != null &&
              now.difference(accepted) < const Duration(seconds: 10)) {
        return (metres: metres.toDouble(), minutes: whole);
      }
      final straight = here == null ? 0.0 : metresBetween(here!, target);
      return (metres: straight, minutes: whole);
    }
    final rest = restOf(line, here);
    return (
      metres: rest.metres,
      minutes: whole == null ? null : (whole * rest.share).ceil().clamp(1, 24 * 60),
    );
  }

  // --- what the server says

  DateTime? _toldAt;

  /// The completed ride whose commission is in the balance that the server told last.
  String? _paidFor;
  bool knowsBalanceAfter(CaptainRide ride) => kept.steps.isEmpty && _paidFor == ride.id;

  /// The end, or a stop before it, waits on this phone, and only the server says what it cost.
  bool waitsForCommissionOf(CaptainRide ride) =>
      waitsFor(ride) && (isOffline || kept.steps.length > 1 || kept.steps.single.what != 'finish');

  Future<void> askWork() => _askWork();
  void takeWork(Map<String, dynamic> work) => _take(work);

  Future<void> _askWork() async {
    if (_heard(await api.work()) case Got(:final value)) _take(value);
  }

  /// Brings a whole state, from whichever way. One that was written before another is too old.
  void _take(Map<String, dynamic> work) {
    if (_isOver) return;
    final at = DateTime.parse(work['now'] as String);
    if (_toldAt?.isAfter(at) ?? false) return;
    _toldAt = at;
    kept.ahead = at.difference(clock.now());
    final (wasAtWork, before) = (kept.atWork, kept.ride);

    _takeAccount(Account.ofWork(work));
    if (work['cases'] case final Map<String, dynamic> json) cases.take(Cases.fromJson(json));
    if (work['penalties'] case final List<dynamic> all) {
      cases.penalties.take([for (final one in all) RidePenalty.fromJson(one as Map<String, dynamic>)]);
    }
    if (work['money'] case final Map<String, dynamic> money) {
      final balance = purse.money?.balance;
      purse.take(CaptainMoney.fromJson(money), at);
      // A yes gives the commission back, and the list of rides says of which one.
      if (balance != purse.money?.balance && kept.rides.any((one) => one.report?.state.toJson() == 'sent')) {
        unawaited(askRides());
      }
    }
    // Balance and ride come in one message, so this balance is the one after the ride.
    if (work['ride'] case {'id': final String id, 'state': 'completed'}) {
      _paidFor = id;
    } else if (work['ride'] == null && kept.steps.isEmpty && kept.ride?.stage == RideStage.completed) {
      _paidFor = kept.ride!.id;
    }
    if (kept.workKey == null) kept.atWork = work['atWork'] as bool;
    // It began, also when the answer to the press was lost. The next start is another one.
    if (kept.atWork) _startIntention.end();
    _asksUntil = switch (work['asksIfHere']) {
      {'until': final String until} => DateTime.parse(until),
      _ => null,
    };
    if (work['ride'] case final Map<String, dynamic> json) {
      final ride = CaptainRide(json);
      // One that has ended belongs to the past, unless this phone followed it.
      if (ride.stage.isOn || ride.id == before?.id) _takeRide(ride);
    } else if (before != null && before.stage.isOn && kept.steps.isEmpty && !isAccepting) {
      final since = before.since(RideStage.accepted);
      if (since == null || at.isAfter(since)) {
        kept.ride = null;
        _lost = before;
      }
    }

    final offerBefore = _offer?.id;
    _offer = switch (work['offer']) {
      final Map<String, dynamic> json when !_answered.contains(json['id']) && kept.workKey == null => Offer(
        json,
      ),
      _ when isAccepting => _offer,
      _ => null,
    };
    if (_offer != null) said = null;
    if (_offer != null && _offer!.id != offerBefore) trouble = null;
    if (work['lastOffer'] case {'id': final String id, 'answer': final String how}
        when id != _toldOffer && !_answered.contains(id) && kept.atWork) {
      _toldOffer = id;
      _answered.add(id);
      said = switch (how) {
        'taken' => LastWord.taken,
        'expired' => LastWord.expired,
        'cancelled' => LastWord.cancelled,
        _ => said,
      };
    }
    if (!kept.atWork) said = null;
    unawaited(_tellEndOfLost());
    if (wasAtWork != kept.atWork || (before == null) != (kept.ride == null)) unawaited(kept.keepWork());
    _tell();
  }

  static const _asksAboutAgain = Duration(seconds: 30);
  ({int number, DateTime at})? _wantedAbout;

  void _takeAccount(Account now) {
    if (jsonEncode(now.json) != jsonEncode(kept.account.json)) unawaited(kept.keepAccount(now));
    // Papers and the car are not in this state. The number says that something of them is another.
    if (now.number <= (kept.about?.account ?? 0)) return;
    // It may have no answer to that now. Every state would ask again, and a failure asks for the state.
    final last = _wantedAbout;
    final at = clock.now();
    if (last != null && last.number == now.number && at.difference(last.at) < _asksAboutAgain) return;
    _wantedAbout = (number: now.number, at: at);
    unawaited(_askAbout());
  }

  /// The server speaks of an ended ride for some minutes only. Whoever was away for longer hears it all the same.
  /// Asked again with the next state, until the answer has come.
  Future<void> _tellEndOfLost() async {
    final lost = _lost;
    if (lost == null || _isAskingEnd || _offer != null) return;
    if (kept.ride != null) return _lost = null;
    // A failed question asks for the work, which leads here again: never at once.
    if (_askedEndAt case final last? when clock.now().difference(last) < _beat) return;
    _askedEndAt = clock.now();
    _isAskingEnd = true;
    final hasAnswer = await askRides();
    _isAskingEnd = false;
    if (_isOver || !hasAnswer || _offer != null) return;
    _lost = null;
    if (kept.ride != null) return;
    final end = kept.rides.where((one) => one.id == lost.id).firstOrNull?.toJson();
    if (end == null || RideStage.of(end['state']).isOn) return;
    kept.ride = lost.but({
      for (final part in const ['state', 'endedBy', 'price', 'cash', 'penaltyCount', 'ownPenalties'])
        part: end[part],
      if (end['stopReason'] case final reason?) 'stop': {'reason': reason, 'isDisputed': false},
      if (end['received'] case final received?) 'receipt': {'price': end['price'], 'received': received},
      'steps': [
        ...lost.json['steps'] as List,
        {'state': end['state'], 'at': end['endedAt'] ?? now.toUtc().toIso8601String()},
      ],
    });
    unawaited(kept.keepWork());
    _tell();
  }

  CaptainRide? _lost;
  bool _isAskingEnd = false;
  DateTime? _askedEndAt;

  /// The newest that the server knows of a ride.
  void _takeRide(CaptainRide news) {
    // A late answer about a ride that is over does not end the one that has begun since.
    if (kept.ride case final now? when now.id != news.id && now.stage.isOn && !news.stage.isOn) return;
    final old = kept.ride?.id == news.id ? kept.ride : null;
    if (old != null && news.version < old.version) return;
    if (kept.closedRide == news.id && kept.steps.isEmpty && !news.stage.isOn) {
      // The captain closed it as something else: it ended before that, and nobody has told them.
      if (_overtaken != news.id) {
        kept.ride = null;
        return;
      }
      kept.closedRide = null;
    }
    final now = news.withWayOf(old);
    if (_held != null &&
        old?.stage == RideStage.arrived &&
        now.stage == RideStage.inProgress &&
        acting == 'start') {
      // The open connection was faster than the answer.
      _showGreen(_held!);
    }
    if (old != null && old.stage.isOn && now.stage.isOn && !now.to.isAt(old.to)) {
      hasNewDestination = true;
      if (kept.reached?.rideId == now.id) kept.reached = null;
    }
    if (old == null || !now.stage.isOn) hasNewDestination = false;
    kept.ride = now;
    // Every place of the car raises the version. Only what the captain would miss is written down.
    if (old == null || _worth(old) != _worth(now)) unawaited(kept.keepWork());
    if (old != null && old.stage.isOn && !now.stage.isOn && kept.steps.isEmpty) unawaited(askRides());
  }

  static String _worth(CaptainRide ride) => [
    for (final part in const [
      ...['state', 'price', 'commission', 'to', 'stop', 'wrongCode', 'noShowAt', 'report', 'reportUntil'],
      ...['myRating', 'rateUntil', 'cash', 'waiting', 'ending', 'terms'],
    ])
      ride.json[part],
    ride.lineToPickup.length,
  ].join('|');
}
