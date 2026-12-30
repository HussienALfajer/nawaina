import 'dart:async';

import 'package:clock/clock.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../customer/map_scene.dart' show Spot;
import '../customer/places.dart' show Place;
import '../customer/ride.dart' show CarType;
import '../person_api.dart';
import 'kept_alarm.dart';

/// The ride somebody is on, as far as the police and the family have to know it.
typedef RideInDanger = ({
  String id,
  Place from,
  Place to,
  CarType type,
  String model,
  String colour,
  String plate,
});

/// How far a call for help is, in the words of its page.
enum HelpState {
  /// It leaves the phone.
  sending,

  /// It leaves as soon as there is internet.
  unsent,

  /// It rings at the team.
  ringing,

  /// Nobody has answered, and it rings at everybody.
  unanswered,

  /// The person said that all is well, and the team has heard it. Nobody follows it yet.
  fine,

  /// Whoever followed it is gone, and it rings at everybody.
  abandoned,

  /// Somebody follows it.
  followed,

  /// It arrived without a place.
  placeless,

  /// It arrived, and since then the internet is gone.
  cut,
  closed,
}

/// Brings one alarm to the team, whatever happens to the network and to the app, and then says every 5 seconds where
/// the phone is, until the team has closed it. Both apps have one, and it goes on when their pages rest.
class AlarmKeeper {
  AlarmKeeper(this._api, this._kept, {required this.onChanged});

  final PersonApi _api;
  final KeptAlarm _kept;

  /// Something about it is different, and the phone may have to follow itself or to stop that.
  final void Function() onChanged;

  static const _every = Duration(seconds: 5);

  Timer? _timer;
  bool _isOver = false;
  bool _isSending = false;

  /// Something came up while the last answer was awaited, and does not wait for the next beat.
  bool _hasMore = false;

  /// The network did not answer the last time.
  bool isOffline = false;

  ({Spot spot, double accuracy, DateTime at})? _found;

  /// The person does not allow the app to know the place. Only while nothing is known the team hears why.
  bool isRefused = false;

  PhoneAlarm? _alarm;

  bool get isOpen => _kept.press != null || _alarm != null && _alarm!.closedAt == null;

  /// The team has closed it, and the person has not seen that yet.
  bool get isClosed => _kept.press == null && _alarm?.closedAt != null;

  /// Where the phone is, as long as somebody has to know it.
  Spot? get spot => _found?.spot;
  String? get rideId => switch (_kept.press) {
    null => _alarm?.rideId,
    final press => press['rideId'] as String?,
  };
  DateTime? get pressedAt => switch ((_alarm, _kept.press)) {
    (final alarm?, _) => alarm.pressedAt,
    (_, final press?) => DateTime.parse(press['pressedAt'] as String),
    _ => null,
  };
  String? get follower => _alarm?.follower;
  String? get lostFollower => _alarm?.lostFollower;

  /// The person said that all is well, and whether the team has heard it.
  bool get isFine => _kept.fineKey != null || _kept.press == null && _alarm?.fineAt != null;
  bool get isFineHeard => _kept.fineKey == null;

  /// Nobody is told to hurry who has just said that all is well. What is true of the team stands below it: [news].
  HelpState get state => switch (news) {
    HelpState.abandoned ||
    HelpState.unanswered ||
    HelpState.placeless ||
    HelpState.ringing when isFine && isFineHeard => HelpState.fine,
    final news => news,
  };

  /// How far the call for help is, whatever the person has said since.
  HelpState get news => switch (_alarm) {
    _ when isClosed => HelpState.closed,
    null => isOffline ? HelpState.unsent : HelpState.sending,
    _ when isOffline => HelpState.cut,
    PhoneAlarm(follower: _?) => HelpState.followed,
    PhoneAlarm(lostFollower: _?) => HelpState.abandoned,
    PhoneAlarm(isAtEverybody: true) => HelpState.unanswered,
    PhoneAlarm(hasPlace: false) => HelpState.placeless,
    _ => HelpState.ringing,
  };

  /// It has arrived without a place, whoever follows it.
  bool get lacksPlace => !(_alarm?.hasPlace ?? true);

  void start() {
    if (_kept.alarm case final json?) {
      try {
        _alarm = PhoneAlarm.fromJson(json);
      } on Object {
        // An older version wrote it. The server knows it.
        _kept.alarm = null;
      }
    }
    if (isOpen) {
      _go();
    } else {
      unawaited(_askWhetherOpen());
    }
  }

  void end() {
    _isOver = true;
    _timer?.cancel();
  }

  /// The police are called. Everything here counts at once: the dialler must not wait for any of it.
  void press(RideInDanger? ride) {
    final now = clock.now();
    if (isClosed) _alarm = null;
    if (!isOpen) _kept.ride = ride == null ? null : _written(ride);
    final found = isRefused ? null : _found;
    _kept
      ..press = switch (_kept.press) {
        null => {
          'key': const Uuid().v4(),
          'rideId': ride?.id,
          'plate': ride?.plate,
          'pressedAt': _text(now),
          ..._placeOf(found),
          'takenAt': found == null ? null : _text(found.at),
        },
        // It has waited since then, and the first time and ride count. Only where the phone is may be newer. The key is
        // another one: the first press may have arrived without an answer and be closed by now, and this one has to ring.
        final waiting => {
          ...waiting,
          if (found != null) ...{..._placeOf(found), 'takenAt': _text(found.at)},
          'key': const Uuid().v4(),
        },
      }
      // Whoever presses again is not fine any more.
      ..fineKey = null
      ..alarm = _alarm?.toJson();
    unawaited(_kept.keep());
    onChanged();
    _go();
  }

  void sayFine() {
    if (!isOpen || isFine) return;
    _kept.fineKey = const Uuid().v4();
    unawaited(_kept.keep());
    onChanged();
    _hurry();
  }

  /// What to tell the police: the car of the press as long as the alarm is open, whoever drives that ride now. On
  /// another ride since then it is the one that the person sits in.
  RideInDanger? rideOf(RideInDanger? now) => switch (_kept.ride) {
    final ride? when isOpen && (now == null || now.id == ride['id']) => _read(ride),
    _ => now,
  };

  static Map<String, dynamic> _written(RideInDanger ride) => {
    ...{'id': ride.id, 'from': ride.from.toJson(), 'to': ride.to.toJson(), 'type': ride.type.name},
    ...{'model': ride.model, 'colour': ride.colour, 'plate': ride.plate},
  };
  static RideInDanger _read(Map<String, dynamic> ride) => (
    id: ride['id'] as String,
    from: Place.fromJson(ride['from'] as Map<String, dynamic>),
    to: Place.fromJson(ride['to'] as Map<String, dynamic>),
    type: CarType.of(ride['type']),
    model: ride['model'] as String,
    colour: ride['colour'] as String,
    plate: ride['plate'] as String,
  );

  /// The person has read that it is closed.
  void forget() {
    if (!isClosed) return;
    _alarm = null;
    _kept
      ..alarm = null
      ..ride = null
      ..fineKey = null;
    unawaited(_kept.keep());
    onChanged();
  }

  /// The phone knows where it is.
  void found(Spot spot, double accuracy, DateTime at) {
    isRefused = false;
    _found = (spot: spot, accuracy: accuracy, at: at);
    // The first place is what everybody waits for.
    if (isOpen && lacksPlace) _hurry();
  }

  // --- to the team

  void _go() {
    _timer?.cancel();
    _timer = Timer.periodic(_every, (_) => unawaited(_beat()));
    unawaited(_beat());
  }

  void _hurry() {
    _hasMore = true;
    unawaited(_beat());
  }

  Future<void> _beat() async {
    if (_isSending || _isOver || !isOpen) return;
    _isSending = true;
    try {
      do {
        _hasMore = false;
        await _send();
      } while (_hasMore && !_isOver && !isOffline && isOpen);
    } finally {
      _isSending = false;
    }
  }

  Future<void> _send() async {
    if (_kept.press case final press?) return _sendPress(press);
    final id = _alarm!.id;
    if (_kept.fineKey case final key?) {
      final answer = _heard(await _api.sayFine(id, key: key));
      if (_isOver || _kept.fineKey != key) return;
      if (answer case final Failed<PhoneAlarm> failed when isPassing(failed)) return;
      _kept.fineKey = null;
      unawaited(_kept.keep());
      if (answer case Got(:final value)) _take(value);
      if (!isOpen) return;
    }
    final now = clock.now();
    final found = isRefused ? null : _found;
    final answer = _heard(
      await _api.sendAlarmPlace(id, {
        ..._placeOf(found),
        'takenAt': _text(found?.at ?? now),
        'sentAt': _text(now),
      }),
    );
    // A press that came meanwhile is about more than this answer knows.
    if (_isOver || _kept.press != null) return;
    switch (answer) {
      case Got(:final value):
        _take(value);
      case Refused(:final problem) when problem.status == 404:
        // The server knows nothing of it any more.
        _alarm = _kept.alarm = null;
        _kept
          ..ride = null
          ..fineKey = null;
        unawaited(_kept.keep());
        _timer?.cancel();
        onChanged();
      case Failed():
        break;
    }
  }

  Future<void> _sendPress(Map<String, dynamic> press) async {
    final key = press['key'] as String;
    final answer = _heard(
      await _api.pressAlarm({
        for (final MapEntry(key: name, :value) in press.entries)
          if (name != 'key') name: value,
        'sentAt': _text(clock.now()),
      }, key: key),
    );
    if (_isOver) return;
    if (_kept.press?['key'] != key) {
      // Pressed once more while this one was on its way.
      _hasMore = true;
      return;
    }
    switch (answer) {
      case Got(:final value):
        _kept.press = null;
        _take(value, isNew: true);
        // What the phone found out since the press.
        _hasMore = _kept.fineKey != null || _found != null && _text(_found!.at) != press['takenAt'];
      case final Failed<PhoneAlarm> failed when isPassing(failed):
        break;
      case Failed():
        // Nothing may keep a call for help on the phone: the next try is a press of its own.
        _kept.press = {..._kept.press!, 'key': const Uuid().v4()};
        unawaited(_kept.keep());
    }
  }

  void _take(PhoneAlarm news, {bool isNew = false}) {
    final old = _alarm;
    _alarm = news;
    if (news.closedAt != null) {
      _timer?.cancel();
      _found = null;
      _kept.fineKey = null;
    }
    if (isNew || old == null || _whatMatters(old) != _whatMatters(news)) {
      _kept.alarm = news.toJson();
      unawaited(_kept.keep());
      onChanged();
    }
  }

  static Object _whatMatters(PhoneAlarm alarm) => (
    alarm.id,
    alarm.state.toJson(),
    alarm.isAtEverybody,
    alarm.follower,
    alarm.lostFollower,
    alarm.fineAt,
    alarm.hasPlace,
    alarm.closedAt,
  );

  /// One that was pressed before the app was put on this phone again, or whose answer was lost with what was kept.
  Future<void> _askWhetherOpen() async {
    final answer = await _api.currentAlarm();
    if (_isOver || isOpen) return;
    if (answer case Got(value: final alarm?) when alarm.closedAt == null) {
      _take(alarm);
      _go();
    }
  }

  Answer<T> _heard<T>(Answer<T> answer) {
    final wasOffline = isOffline;
    isOffline = answer is NotReachable<T>;
    if (wasOffline != isOffline && !_isOver) onChanged();
    return answer;
  }

  Map<String, dynamic> _placeOf(({Spot spot, double accuracy, DateTime at})? found) => {
    'place': found == null ? null : {'longitude': found.spot.longitude, 'latitude': found.spot.latitude},
    'accuracy': found?.accuracy,
    'noPlace': found != null
        ? null
        : isRefused
        ? 'refused'
        : 'unknown',
  };

  static String _text(DateTime moment) => moment.toUtc().toIso8601String();
}
