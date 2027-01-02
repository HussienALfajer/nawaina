// S-014: what the tests of the captain app share: a phone that says where it is and what it allows, and a small
// Nawaina that answers like the real one, whose line can be cut. The real server and a real phone are in
// captain_ride.dart.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'customer_world.dart' show Json, TestMap, hospital, id, landmark, market, quba, requestId, wait;

import 'safety_world.dart';

export 'customer_world.dart'
    show
        Json,
        TestMap,
        close,
        hospital,
        loadFont,
        market,
        place,
        plain,
        press,
        quba,
        says,
        screen,
        shows,
        wait;

/// Where the customer is met, in front of the mosque.
final meeting = quba;

/// The phone of the captain: what the person allowed, where it is, and what it does while nobody looks at it.
class CaptainPhone {
  CaptainPhone(this.tester);
  final WidgetTester tester;

  static const _channel = MethodChannel('nawaina/work');

  /// «always», «using», «refused», or «off» when the location of the phone is switched off.
  String location = 'always';
  bool notifications = true;
  bool battery = true;

  /// What the app asked the person for, one after the other.
  final asked = <String>[];

  /// The visible service that keeps the connection while the captain is at work.
  bool isWorking = false;

  /// What stands on the locked screen while at work.
  String standing = '';

  /// The order that the phone rings for, with everything that it says on the locked screen.
  String? ringing;
  int rings = 0;

  void listen() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(_channel, _answer);

  Map<String, Object> get _allowed => {
    'location': location,
    'notifications': notifications,
    'battery': battery,
  };

  static String _words(Object? of) => (of! as Map).entries
      .where((entry) => entry.key != 'id')
      .expand((entry) => entry.value is List ? entry.value as List : [entry.value])
      .whereType<String>()
      .join('\n')
      .replaceAll('\u00a0', ' ')
      .replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '');

  Future<Object?> _answer(MethodCall call) async {
    switch (call.method) {
      case 'check':
        return _allowed;
      case 'ask':
        asked.add(call.arguments as String);
        switch (call.arguments) {
          case 'location':
            location = 'always';
          case 'notifications':
            notifications = true;
          case 'battery':
            battery = true;
        }
        return _allowed;
      case 'start':
        isWorking = true;
        standing = _words(call.arguments);
      case 'stop':
        isWorking = false;
        standing = '';
      case 'tell':
        standing = _words(call.arguments);
      case 'ring':
        ringing = _words(call.arguments);
        rings += 1;
      case 'quiet':
        ringing = null;
    }
    return null;
  }

  /// The phone found itself here, as it does all the time.
  Future<void> standAt(Json place, {double accuracy = 8, bool? isFaked}) async {
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      _channel.name,
      _channel.codec.encodeMethodCall(
        MethodCall('position', {
          'longitude': place['longitude'],
          'latitude': place['latitude'],
          'accuracy': accuracy,
          'age': 0,
          'isFaked': ?isFaked,
        }),
      ),
      (_) {},
    );
    await wait(tester, 100);
  }

  /// Somebody switched it off or on in the settings of the phone.
  Future<void> setLocation(String now) async {
    location = now;
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      _channel.name,
      _channel.codec.encodeMethodCall(const MethodCall('changed')),
      (_) {},
    );
    await wait(tester, 400);
  }
}

/// A Nawaina in this process, as a captain sees it.
class CaptainWorld with SafetyWorld {
  bool isCut = false;
  String? losesAnswerTo;
  final refusals = <String, (int, Json)>{};
  final requests = <http.Request>[];

  /// How long the answer to a request with this name takes.
  final slow = <String, Duration>{};

  /// The server's clock is ahead of the phone's.
  Duration ahead = Duration.zero;

  DateTime get _nowIs => clock.now().add(ahead);
  String get now => _nowIs.toUtc().toIso8601String();
  String after(Duration time) => _nowIs.add(time).toUtc().toIso8601String();

  Json me = {'firstName': 'أحمد', 'lastName': 'العلي', 'number': '+963933000456'};
  Json car = {'vehicleType': 'taxi', 'model': 'كيا ريو', 'colour': 'أصفر', 'plate': 'حلب 123456'};
  Json home = {
    ...{'supportPhone': null, 'announcement': null, 'ordersPaused': null, 'pricesRiseAt': null},
    ...{'resendOrderMinutes': 2, 'captainsPerRound': 3, 'serviceArea': null, 'policePhone': policePhone},
  };
  List<Json> landmarks = [
    landmark(hospital, 'hospital'),
    landmark(market, 'market'),
    landmark(quba, 'mosque'),
  ];
  List<Json> rides = [];

  // What the office decides about the captain (S-018).
  /// Without a word about it as long as a ride is on, like the real server.
  Json? suspension;
  String? news;
  int account = 1;
  List<Json> papers = [];
  Json? portrait;
  Json? carChange;

  /// Every picture that did something here: whose («own» or «car»), paper, side and the picture itself.
  final pictures = <(String, String, int, String)>[];

  bool atWork = false;
  Json? asksIfHere;
  Json? offer;
  Json? lastOffer;
  Json? ride;
  String code = '4827';
  int _tries = 0;
  int _count = 500;

  /// By the key of the request, as the real server remembers it (INV-11).
  final _done = <String, http.Response>{};

  /// The open connections, each with the way that it sent last.
  final _lines = <StreamController<List<int>>, String?>{};

  late final client = MockClient.streaming((request, body) async {
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = await body.toBytes();
    if (isCut) throw const SocketException('cut');
    requests.add(whole);
    final name = _nameOf(whole);
    if (name == 'GET live') {
      final line = StreamController<List<int>>();
      _lines[line] = null;
      line.add(_message(line));
      // As over the network: whoever hangs up hears nothing more.
      if (request case http.Abortable(:final abortTrigger?)) {
        unawaited(
          abortTrigger.whenComplete(() {
            _lines.remove(line);
            if (line.isClosed) return;
            line.addError(http.RequestAbortedException(request.url));
            unawaited(line.close());
          }),
        );
      }
      return http.StreamedResponse(line.stream, 200);
    }
    final answer = _once(name, whole);
    if (slow[name] case final long?) await Future<void>.delayed(long);
    if (losesAnswerTo == name) {
      losesAnswerTo = null;
      throw const SocketException('the answer is lost');
    }
    return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode, headers: answer.headers);
  });

  Iterable<http.Request> to(String what) => requests.where((request) => _nameOf(request) == what);
  Json bodyOf(http.Request request) => jsonDecode(request.body) as Json;
  String keyOf(http.Request request) =>
      request.headers.entries.firstWhere((header) => header.key.toLowerCase() == 'idempotency-key').value;

  /// What was done to rides, in the order in which it arrived: «arrive», «start».
  List<String> get steps => [
    for (final request in requests)
      if (request.url.pathSegments case ['v1', 'captain', 'rides', _, final what]) what,
  ];

  static String _nameOf(http.BaseRequest request) =>
      '${request.method} ${request.url.path.replaceFirst('/v1/', '')}'.replaceAll(
        RegExp(r'[0-9a-f-]{36}'),
        'ID',
      );

  /// The way, its turns and its prices are sent once, and again when they are others.
  List<int> _message(StreamController<List<int>> line) {
    final whole = {...work};
    if (ride case final ride?) {
      final way = jsonEncode([ride['id'], ride['line'], ride['priceAlong']]);
      if (_lines[line] == way) {
        whole['ride'] = {...ride}
          ..removeWhere((key, _) => const {'line', 'turns', 'priceAlong'}.contains(key));
      }
      _lines[line] = way;
    }
    return utf8.encode('event: state\ndata: ${jsonEncode(whole)}\n\n');
  }

  /// Tells every open connection at once, as the real server does.
  void tell() {
    if (isCut) return;
    for (final line in _lines.keys) {
      if (!line.isClosed) line.add(_message(line));
    }
  }

  void cut() {
    isCut = true;
    for (final line in _lines.keys) {
      if (!line.isClosed) line.addError(const SocketException('cut'));
    }
    _lines.clear();
  }

  void restore() => isCut = false;

  Json get work => {
    ...{'now': now, 'atWork': atWork, 'asksIfHere': asksIfHere, 'offer': offer, 'lastOffer': lastOffer},
    'ride': ride,
    'suspension': _isRiding ? null : suspension,
    'warnings': [
      for (final paper in papers)
        if ((paper['daysLeft'] as int) <= 30 || (paper['newer'] as Json?)?['state'] == 'sentBack')
          {
            ...{'kind': paper['kind'], 'daysLeft': paper['daysLeft']},
            'newer': (paper['newer'] as Json?)?['state'],
            'reason': (paper['newer'] as Json?)?['reason'],
          },
    ],
    ...{'news': news, 'account': account},
  };
  bool get _isRiding => const {'accepted', 'arrived', 'in_progress'}.contains(ride?['state']);

  Json get about => {
    ...{'firstName': me['firstName'], 'lastName': me['lastName'], 'number': me['number'], 'car': car},
    ...{'papers': papers, 'portrait': portrait, 'change': carChange, 'draftKeptDays': 30},
    ...{'nearMetres': 150, 'noShowMinutes': 5, 'account': account},
  };

  http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);
  http.Response _problem(int status, Json more) => _json(status, {
    ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
    ...more,
  });

  bool _isBeside = false;

  http.Response _once(String name, http.Request request) {
    if (request.method == 'GET') return _of(name, request);
    return _done.putIfAbsent(keyOf(request), () => _of(name, request));
  }

  http.Response _of(String name, http.Request request) {
    if (refusals[name] case (final status, final more)?) return _problem(status, more);
    if (ofSafety(name, request, now: now) case (final status, final shown)?) {
      return shown == null ? http.Response('', status) : _json(status, shown);
    }
    final body = request.body.isEmpty ? <String, dynamic>{} : bodyOf(request);
    // What was done without internet to a ride that had ended is only noted. The first of it has to be late.
    if (name.startsWith('POST captain/rides/ID/') && ride?['state'] == 'cancelled') {
      final late = DateTime.parse(
        body['sentAt'] as String,
      ).difference(DateTime.parse(body['happenedAt'] as String));
      if (late <= const Duration(seconds: 10) && !_isBeside) return _problem(409, {'code': 'refused'});
      _isBeside = true;
      return _json(200, ride!);
    }
    if (_office(name, body) case final answer?) return answer;
    switch (name) {
      case 'GET me':
        return _json(200, me);
      case 'GET home':
        return _json(200, {'now': now, ...home});
      case 'GET landmarks':
        return _json(200, {'landmarks': landmarks});
      case 'GET captain/about':
        return _json(200, about);
      case 'GET captain/work':
        return _json(200, work);
      case 'POST captain/work':
        if (suspension != null && body['atWork'] == true) return _problem(409, {'code': 'suspended'});
        atWork = body['atWork'] as bool;
        if (atWork) news = null;
        asksIfHere = null;
        if (!atWork) offer = null;
        return _json(200, work);
      case 'POST captain/position':
        return http.Response('', 204);
      case 'POST captain/offers/ID/accept':
        if (offer == null) return _problem(409, {'code': 'offer_gone', 'reason': 'expired'});
        _take();
        return _json(200, ride!);
      case 'POST captain/offers/ID/refuse':
        if (offer != null) lastOffer = {'id': offer!['id'], 'answer': 'refused'};
        offer = null;
        return _json(200, work);
      case 'GET captain/rides':
        return _json(200, {'rides': rides});
      case 'POST captain/rides/ID/withdraw':
        ride = null;
        return _json(200, work);
      case 'POST captain/rides/ID/arrive':
        change({
          ...{'state': 'arrived', 'toPickup': null, 'noShowAt': after(const Duration(minutes: 5))},
        });
      case 'POST captain/rides/ID/start':
        final isLate =
            DateTime.parse(
              body['sentAt'] as String,
            ).difference(DateTime.parse(body['happenedAt'] as String)) >
            const Duration(seconds: 10);
        if (body['code'] != code && !isLate) {
          _tries += 1;
          return _tries < 5
              ? _problem(401, {'code': 'code_wrong', 'triesLeft': 5 - _tries})
              : _problem(429, {'code': 'too_many_tries', 'waitsUntil': after(const Duration(seconds: 5))});
        }
        change({
          ...{'state': 'in_progress', 'noShowAt': null},
          if (body['code'] != code) 'wrongCode': 'asked',
        });
      case 'POST captain/rides/ID/no-show':
        change({'state': 'no_show', 'endedBy': 'captain'});
      case 'POST captain/rides/ID/stop':
        change({
          'stop': {'reason': body['reason'], 'isDisputed': false},
          if (body['reason'] == 'car_broken') ...{
            'state': 'cancelled',
            'endedBy': 'captain',
            'price': 0,
          } else
            'price': body['shownPrice'] ?? 100_00,
        });
      case 'POST captain/rides/ID/finish':
        change({
          ...{'state': 'completed', 'endedBy': 'captain'},
          'receipt': {'price': ride!['price'], 'received': body['received'], 'at': now},
        });
        if (suspension != null) atWork = false;
        final paid = past(1041, hospital, at: clock.now(), received: body['received'] as int);
        rides = [
          {...paid, 'id': ride!['id']},
          ...rides,
        ];
      default:
        return _problem(404, {'code': 'not_found'});
    }
    return _json(200, ride!);
  }

  // --- papers, car and suspension

  /// How many pictures belong to each paper.
  static const _parts = {
    ...{'portrait': 1, 'identityCard': 2, 'drivingLicence': 2, 'carPapers': 2, 'insurance': 1},
    ...{'carPhotos': 4, 'transportPermit': 1, 'ownerConsent': 1, 'ownerIdentityCard': 2},
  };

  http.Response? _office(String name, Json body) {
    final picture = RegExp(r'^PUT captain/(documents|car-change/documents)/(\w+)/pictures/(\d)$');
    if (picture.firstMatch(name) case final match?) {
      final (kind, part) = (match[2]!, int.parse(match[3]!));
      final isOfCar = match[1] != 'documents';
      final paper = isOfCar
          ? (carChange!['papers'] as List<Json>).firstWhere((one) => one['kind'] == kind)
          : kind == 'portrait'
          ? portrait ??= _newer()
          : (papers.firstWhere((one) => one['kind'] == kind)['newer'] ??= _newer()) as Json;
      if (paper['state'] == 'sent' && !(isOfCar && carChange!['state'] == 'draft')) {
        return _problem(409, {'code': 'transition_refused'});
      }
      if (paper['state'] != 'arriving') paper['arrived'] = <int>[];
      final arrived = {...paper['arrived'] as List<int>, part}.toList()..sort();
      paper.addAll({
        ...{'arrived': arrived, 'reason': null},
        'state': arrived.length == _parts[kind] ? 'sent' : 'arriving',
      });
      pictures.add((isOfCar ? 'car' : 'own', kind, part, body['picture'] as String));
      account += 1;
      return _json(200, about);
    }
    switch (name) {
      case 'PUT captain/car-change':
        final car = body['car'] as Json;
        carChange = {
          ...{'state': 'draft', 'car': car, 'reason': null},
          'papers': [
            for (final kind in [
              ...['carPapers', 'insurance', 'carPhotos'],
              if (car['type'] == 'private') 'transportPermit',
              if (car['isOwn'] == false) ...['ownerConsent', 'ownerIdentityCard'],
            ])
              {'kind': kind, 'pictures': _parts[kind], ..._newer(), 'state': 'missing'},
          ],
        };
      case 'POST captain/car-change/send':
        carChange!['state'] = 'sent';
      case 'POST captain/reminders':
        return http.Response('', 204);
      case 'POST captain/appeals':
        if (suspension == null) return _problem(409, {'code': 'transition_refused'});
        suspension!['appeal'] = {
          ...{'words': body['words'], 'hasPicture': body['picture'] != null, 'at': now},
          ...{'answerBy': after(const Duration(hours: 48)), 'isWithOwner': false},
          ...{'answer': null, 'answeredAt': null},
        };
        account += 1;
        return _json(200, work);
      default:
        return null;
    }
    account += 1;
    return _json(200, about);
  }

  static Json _newer() => {'state': 'arriving', 'arrived': <int>[], 'reason': null};

  /// A paper of this captain that ends in so many days.
  void has(String kind, int daysLeft) {
    final date = clock.now().toUtc().add(Duration(days: daysLeft)).toIso8601String().substring(0, 10);
    papers = [
      for (final one in papers)
        if (one['kind'] != kind) one,
      {'kind': kind, 'pictures': _parts[kind], 'date': date, 'daysLeft': daysLeft, 'newer': null},
    ];
    _changed();
  }

  void sendBack(String kind, String why) {
    final paper = kind == 'portrait'
        ? portrait!
        : papers.firstWhere((one) => one['kind'] == kind)['newer'] as Json;
    paper.addAll({'state': 'sentBack', 'reason': why});
    _changed();
  }

  /// The newer one took the place of the old one.
  void accept(String kind) => has(kind, 400);

  void sendBackOfCar(String kind, String why) {
    (carChange!['papers'] as List<Json>).firstWhere((one) => one['kind'] == kind).addAll({
      'state': 'sentBack',
      'reason': why,
      'arrived': <int>[],
    });
    _changed();
  }

  void rejectCar(String why) {
    carChange = {...carChange!, 'state': 'rejected', 'reason': why, 'papers': <Json>[]};
    _changed();
  }

  void acceptCar({String? because}) {
    final now = carChange!['car'] as Json;
    car = {
      for (final part in const ['model', 'colour', 'plate']) part: now[part],
      'vehicleType': now['type'],
    };
    carChange = null;
    if (because != null) {
      news = because;
      atWork = false;
    }
    _changed();
  }

  void suspend(String why, {String? paper}) {
    suspension = {'reason': why, 'at': now, 'paper': paper, 'appeal': null};
    if (!_isRiding) {
      atWork = false;
      offer = null;
      news = null;
    }
    _changed();
  }

  void keep(String answer) {
    suspension!['appeal'] = {...suspension!['appeal'] as Json, 'answer': answer, 'answeredAt': now};
    _changed();
  }

  /// 48 hours passed.
  void beLate() {
    suspension!['appeal'] = {...suspension!['appeal'] as Json, 'isWithOwner': true};
    _changed();
  }

  void lift() {
    suspension = null;
    news = 'back';
    _changed();
  }

  void _changed() {
    account += 1;
    tell();
  }

  // --- what customers and other captains do

  static List<Json> _line(Json from, Json to) => [
    for (var part = 0; part <= 10; part += 1)
      {
        'longitude': _between(from['longitude'], to['longitude'], part / 10),
        'latitude': _between(from['latitude'], to['latitude'], part / 10),
      },
  ];
  static double _between(Object? a, Object? b, double part) =>
      (a! as double) + ((b! as double) - (a as double)) * part;

  /// A point of the way to the hospital: 0 is the mosque and 1 the hospital.
  static Json onTheWay(double part) => {
    'longitude': _between(meeting['longitude'], hospital['longitude'], part),
    'latitude': _between(meeting['latitude'], hospital['latitude'], part),
  };

  /// Khaled orders, and this phone is asked.
  void order({
    int seconds = 15,
    String? note = 'معي أغراض كثيرة',
    Json? from,
    Json? to,
    int price = 160_00,
    Json more = const {},
  }) {
    offer = {
      ...{'id': id(_count++), 'sentAt': now, 'endsAt': after(Duration(seconds: seconds))},
      ...{'vehicleType': 'taxi', 'from': from ?? meeting, 'to': to ?? hospital, 'note': note},
      ...{'price': price, 'payment': 'cash', 'metres': 1510, 'minutes': 4},
      ...{'metresToPickup': 850, 'minutesToPickup': 3, 'line': _line(from ?? meeting, to ?? hospital)},
      'customer': {'firstName': 'خالد', 'rides': 12},
      ...more,
    };
    lastOffer = null;
    tell();
  }

  /// The offer is over without this captain: «taken», «expired» or «cancelled».
  void loseOffer(String how) {
    lastOffer = {'id': offer!['id'], 'answer': how};
    offer = null;
    tell();
  }

  void _take() {
    final taken = offer!;
    offer = null;
    lastOffer = {'id': taken['id'], 'answer': 'accepted'};
    _tries = 0;
    ride = {
      ...{'id': id(_count++), 'number': 'N-1041', 'version': 1, 'state': 'accepted', 'vehicleType': 'taxi'},
      ...{'from': taken['from'], 'to': taken['to'], 'note': taken['note'], 'price': taken['price']},
      'way': ?taken['way'],
      'terms': ?taken['terms'],
      ...{'metres': 1510, 'minutes': 4, 'createdAt': now, 'endedBy': null, 'stop': null, 'receipt': null},
      'steps': [
        {'state': 'searching', 'at': now},
        {'state': 'accepted', 'at': now},
      ],
      ...{'payment': 'cash', 'customer': taken['customer'], 'turns': <Json>[], 'line': taken['line']},
      // From 50 at the mosque to the whole price at the hospital.
      'priceAlong': [
        for (final (index, point) in (taken['line'] as List<Json>).indexed)
          {...point, 'price': 100_00 + index * ((taken['price'] as int) - 100_00) ~/ 10 ~/ 1000 * 1000},
      ],
      ...{'wrongCode': null, 'noShowAt': null},
      'toPickup': {'minutes': 3, 'line': _line(market, meeting)},
    };
  }

  /// Something happened to the ride.
  void change(Json what) {
    final state = what['state'] ?? ride!['state'];
    ride = {
      ...ride!,
      ...what,
      'version': (ride!['version'] as int) + 1,
      'steps': [
        ...ride!['steps'] as List,
        if (state != ride!['state']) {'state': state, 'at': now},
      ],
    };
    tell();
  }

  void cancel() => change({'state': 'cancelled', 'endedBy': 'customer', 'toPickup': null});
  void changeDestination(Json to, int price) =>
      change({'to': to, 'price': price, 'line': _line(meeting, to), 'metres': 900});

  /// Khaled says whether he is in the car.
  void sayInHisCar({required bool isIn}) => change({
    'wrongCode': isIn ? 'in_his_car' : 'not_in_his_car',
    if (!isIn) ...{'state': 'cancelled', 'endedBy': 'customer'},
  });

  void askIfHere() {
    asksIfHere = {'until': after(const Duration(minutes: 2))};
    lastOffer = {'id': id(_count++), 'answer': 'expired'};
    offer = null;
    tell();
  }

  /// The work ended by itself.
  void endWork() {
    atWork = false;
    asksIfHere = null;
    tell();
  }

  /// A ride as `GET /v1/captain/rides` lists it.
  Json past(int number, Json to, {required DateTime at, int received = 160_00, String state = 'completed'}) =>
      {
        ...{'id': id(number), 'number': 'N-$number', 'state': state, 'vehicleType': 'taxi'},
        ...{'from': quba, 'to': to, 'price': 160_00, 'received': state == 'completed' ? received : null},
        ...{'createdAt': at.toUtc().toIso8601String(), 'captain': 'أحمد', 'customer': 'ليلى'},
        'startedAt': at.toUtc().toIso8601String(),
        'endedAt': at.add(const Duration(minutes: 9)).toUtc().toIso8601String(),
        ...{'endedBy': state == 'cancelled' ? 'customer' : 'captain', 'stopReason': null},
      };
}

class CaptainApp {
  CaptainApp(this.tester, this.world, this.phone, this.map, this.hands);

  /// The dialler and what else the phone opens.
  final SafetyPhone hands;
  final WidgetTester tester;
  final CaptainWorld world;
  final CaptainPhone phone;
  final TestMap map;
}

/// Opens the app of Ahmad, who is signed in, on a phone of 360 × 640. With [again] everything that the phone kept
/// is still there. [isPrepared] says that he has seen the page about his phone before.
Future<CaptainApp> open(
  WidgetTester tester, {
  CaptainWorld? world,
  CaptainPhone? phone,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
  bool again = false,
  bool isPrepared = true,
}) async {
  tester.view
    ..physicalSize = const Size(360, 640)
    ..devicePixelRatio = 1;
  tester.platformDispatcher
    ..platformBrightnessTestValue = setting
    ..textScaleFactorTestValue = textSize
    ..accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: still);
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final nawainaWorld = world ?? CaptainWorld();
  final his = (phone ?? CaptainPhone(tester))..listen();
  final hands = SafetyPhone(tester)..listen();
  if (!again) {
    FlutterSecureStorage.setMockInitialValues({
      'nawaina-signed-in': jsonEncode({'token': 'a-token', ...nawainaWorld.me}),
    });
    SharedPreferences.setMockInitialValues({'installed': true});
  }
  final map = TestMap();
  mapEngine = map.build;
  await tester.pumpWidget(await nawaina(MobileApp.captain, nawainaWorld.client));
  await wait(tester, 1500);
  addTearDown(() => tester.pumpWidget(const SizedBox()));
  final app = CaptainApp(tester, nawainaWorld, his, map, hands);
  if (isPrepared && !again) {
    // Everything is allowed already, so it only takes one press.
    final ready = find.byWidgetPredicate(
      (widget) => widget is RichText && widget.text.toPlainText() == 'هاتفي جاهز',
    );
    if (ready.evaluate().isNotEmpty) {
      await tester.ensureVisible(ready);
      await tester.tap(ready);
      await wait(tester, 1100);
    }
  }
  return app;
}
