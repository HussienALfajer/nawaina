// S-013: what the tests of the customer app share: a phone of 360 × 640, and a small Nawaina that answers
// like the real one, whose line can be cut. The real server and a real phone are in customer_ride.dart.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'drawn_map.dart';
import 'pictures.dart';
import 'safety_world.dart';

typedef Json = Map<String, dynamic>;

const requestId = '01981111-2222-7333-8444-555555555555';
Json place(String? name, double longitude, double latitude) => {
  'name': name,
  'longitude': longitude,
  'latitude': latitude,
};
const herePlace = (longitude: 37.0421743, latitude: 36.5854085);
final hospital = place('مستشفى الحكمة التخصصي', 37.0517722, 36.5847925);
final market = place('سوق الخضار', 37.047307, 36.590766);
final quba = place('مسجد قباء', 37.0423, 36.5856);

Json landmark(Json of, String type, [List<String> nicknames = const []]) => {
  'id':
      '01981111-2222-7333-8444-${(of['name'] as String).hashCode.toRadixString(16).padLeft(12, '0').substring(0, 12)}',
  'nicknames': nicknames,
  'type': type,
  ...of,
};

String id(int number) => '01981111-2222-7333-8444-${'$number'.padLeft(12, '0')}';

/// A Nawaina in this process.
class World with SafetyWorld {
  /// Nothing arrives and nothing comes back.
  bool isCut = false;

  /// The next request with this name arrives, and its answer is lost.
  String? losesAnswerTo;

  /// The answer to a request with this name is this refusal.
  final refusals = <String, (int, Json)>{};
  final requests = <http.Request>[];

  Json me = {'firstName': 'خالد', 'lastName': 'الحسن', 'number': '+963944000123'};
  Json about = {'gender': 'man', 'birthDate': null, 'photo': null, 'places': <Json>[]};
  Json home = {
    ...{'supportPhone': null, 'announcement': null, 'ordersPaused': null, 'pricesRiseAt': null},
    ...{'resendOrderMinutes': 2, 'captainsPerRound': 3, 'serviceArea': null, 'policePhone': policePhone},
  };
  List<Json> landmarks = [
    landmark(hospital, 'hospital', ['الوطني']),
    landmark(market, 'market'),
    landmark(quba, 'mosque'),
    landmark(place('مشفى التوليد', 37.0540614, 36.588885), 'hospital'),
    landmark(place('المدرسة الأولى', 37.0540614, 36.587), 'school'),
  ];

  /// The places inside «حدود حلب». Null from a server that does not know them yet.
  List<Json>? aleppo;

  /// More about a price than where it goes: what it is made of, and how far it is.
  Json Function(Json quote, {required Json to})? priced;

  /// Whether a car of ours stands near somebody in Aleppo.
  bool isCaptainNear = false;

  /// An answer to a request with this name takes so long.
  final slow = <String, Duration>{};
  List<Json> rides = [];

  /// The street at every point, when the map has a name for it.
  String? street;

  /// The present ride, as `GET /v1/rides/current` shows it.
  Json? ride;
  final _quotes = <String, Json>{};

  /// Of every order that became a ride: its key, and the price it used up.
  final _ordered = <String, String>{};
  var _count = 100;

  /// Minor units of a taxi. A private car costs 10 SYP less.
  int price = 160_00;
  Duration quoteHolds = const Duration(minutes: 5);

  /// The app waits by the clock of the test, so the times of the server follow it.
  DateTime Function() clock = DateTime.now;

  String get _now => clock().toUtc().toIso8601String();

  late final client = MockClient(_answer);

  Iterable<http.Request> to(String what) => requests.where((request) => _nameOf(request) == what);
  Json bodyOf(http.Request request) => jsonDecode(request.body) as Json;

  static String _nameOf(http.BaseRequest request) =>
      '${request.method} ${request.url.path.replaceFirst('/v1/', '')}'.replaceAll(
        RegExp(r'[0-9a-f-]{36}'),
        'ID',
      );

  http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);
  http.Response _problem(int status, Json more) => _json(status, {
    ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
    ...more,
  });

  /// An answer that waits until the test lets it go.
  final held = <String, Completer<void>>{};

  Future<http.Response> _answer(http.Request request) async {
    if (isCut) throw const SocketException('cut');
    requests.add(request);
    final name = _nameOf(request);
    final answer = _of(name, request);
    await held[name]?.future;
    if (slow[name] case final long?) await Future<void>.delayed(long);
    if (losesAnswerTo == name) {
      losesAnswerTo = null;
      throw const SocketException('the answer is lost');
    }
    return answer;
  }

  http.Response _of(String name, http.Request request) {
    if (refusals[name] case (final status, final more)?) return _problem(status, more);
    if (ofSafety(name, request, now: _now) case (final status, final shown)?) {
      return shown == null ? http.Response('', status) : _json(status, shown);
    }
    final body = request.body.isEmpty || name == 'GET map.pmtiles' ? <String, dynamic>{} : bodyOf(request);
    switch (name) {
      case 'GET me':
        return _json(200, me);
      case 'GET me/about':
        return _json(200, {...me, ...about});
      case 'PUT me':
        me = {...me, 'firstName': body['firstName'], 'lastName': body['lastName']};
        about = {...about, 'gender': body['gender'], 'birthDate': body['birthDate']};
        return _json(200, {...me, ...about});
      case 'POST sign-in/codes':
        return _json(201, {
          'number': body['number'],
          'expiresAt': clock().add(const Duration(minutes: 5)).toUtc().toIso8601String(),
        });
      case 'PUT me/phone':
        if (body['code'] != '123456') return _problem(401, {'code': 'code_wrong', 'triesLeft': 4});
        me = {...me, 'number': body['number']};
        return _json(200, {...me, ...about});
      case 'POST me/places':
        final kept = [
          for (final one in about['places'] as List)
            if (body['kind'] == 'other' || (one as Json)['kind'] != body['kind']) one,
        ];
        about = {
          ...about,
          'places': [
            ...kept,
            {'id': id(_count++), 'name': null, ...body},
          ],
        };
        return _json(200, {...me, ...about});
      case 'DELETE me/places/ID':
        final gone = request.url.pathSegments.last;
        about = {
          ...about,
          'places': [
            for (final one in about['places'] as List)
              if ((one as Json)['id'] != gone) one,
          ],
        };
        return _json(200, {...me, ...about});
      case 'GET home':
        return _json(200, {'now': _now, ...home});
      case 'GET landmarks':
        return _json(200, {'landmarks': landmarks, 'aleppo': ?aleppo});
      case 'POST street':
        return _json(200, {'name': street});
      case 'POST quotes':
        for (final end in ['from', 'to']) {
          if (!_takes((body[end] as Json)['name'], 80)) return _problem(400, {'code': 'validation_failed'});
        }
        return _json(201, _quote(body['from'] as Json, body['to'] as Json, body['vehicleType'] as String));
      case 'GET quotes/ID':
        final quote = _quotes[request.url.pathSegments.last];
        return quote == null ? _problem(404, {'code': 'not_found'}) : _json(200, quote);
      case 'POST quotes/ID/captain-near':
        return _json(200, {'isNear': isCaptainNear});
      case 'POST rides':
        if (!_takes(body['note'], 120)) return _problem(400, {'code': 'validation_failed'});
        final quote = _quotes[body['quoteId']]!;
        // INV-11: the same order again is the same ride.
        final key = request.headers.entries
            .firstWhere((header) => header.key.toLowerCase() == 'idempotency-key')
            .value;
        // One price is one ride, as on the server.
        if (!_ordered.containsKey(key) && _ordered.containsValue(quote['id'])) {
          return _problem(409, {'code': 'quote_expired'});
        }
        if (!_ordered.containsKey(key)) {
          _ordered[key] = quote['id'] as String;
          if (ride == null || ride!['endedBy'] != null || ride!['state'] == 'completed') {
            ride = newRide(quote, note: body['note'] as String?);
          }
        }
        return _json(201, ride!);
      case 'GET rides/current':
        return _json(200, {
          'now': _now,
          'ride': ride == null ? null : {...ride!, 'now': _now, 'shareUrl': isShared ? sharedUrl : null},
        });
      case 'GET rides':
        return _json(200, {'rides': request.url.queryParameters.containsKey('before') ? <Json>[] : rides});
      case 'GET rides/ID':
        return ride == null ? _problem(404, {'code': 'not_found'}) : _json(200, ride!);
      case 'POST rides/ID/cancel':
        change({'state': 'cancelled', 'endedBy': 'customer', 'searchEndsAt': null, 'code': null});
        return _json(200, ride!);
      case 'POST rides/give-up':
        final given = ride;
        if (given != null) change({'state': 'cancelled', 'endedBy': 'customer', 'searchEndsAt': null});
        return _json(200, {'ride': ride});
      case 'POST rides/ID/destination':
        final quote = _quote(
          (ride!['from'] as Map).cast(),
          body['to'] as Json,
          ride!['vehicleType'] as String,
        );
        // D-098: between Azaz and Aleppo it is never less than what was agreed.
        if (quote['aleppo'] != null && (quote['price'] as int) < (ride!['price'] as int)) {
          quote['price'] = ride!['price'];
        }
        return _json(201, quote);
      case 'POST rides/ID/answers':
        if (body['question'] == 'new_destination' && body['answer'] == 'yes') {
          final quote = _quotes[body['quoteId']]!;
          change({'to': quote['to'], 'price': quote['price'], 'quoteId': quote['id']});
        }
        if (body['question'] == 'in_his_car') {
          change({
            'question': null,
            // D-057: a ride that has ended stays as it ended.
            if (body['answer'] == 'no' && ride!['state'] == 'in_progress') ...{
              'state': 'cancelled',
              'endedBy': 'customer',
            },
          });
        }
        if (body['question'] == 'stop_reason') {
          change({
            'stop': {
              ...ride!['stop'] as Json,
              'isAsked': false,
              if (body['answer'] == 'no') 'isDisputed': true,
            },
          });
        }
        return _json(200, ride!);
    }
    return _problem(404, {'code': 'not_found'});
  }

  /// `Words` of the server.
  static bool _takes(Object? words, int most) =>
      words == null ||
      words is String &&
          words.trim().isNotEmpty &&
          words.trim().length <= most &&
          !RegExp('[\x00-\x1f\x7f-\x9f\u200e\u200f\u202a-\u202e\u2066-\u2069]').hasMatch(words.trim());

  Json _quote(Json from, Json to, String type) {
    final quote = <String, dynamic>{
      ...{
        'id': id(_count++),
        'vehicleType': type,
        for (final (end, its) in [('from', from), ('to', to)])
          end: {
            for (final part in const ['name', 'longitude', 'latitude']) part: its[part],
          },
      },
      ...{'price': type == 'taxi' ? price : price - 10_00, 'metres': 1510, 'minutes': 4},
      'line': [
        {'longitude': from['longitude'], 'latitude': from['latitude']},
        {'longitude': to['longitude'], 'latitude': to['latitude']},
      ],
      'endsAt': clock().add(quoteHolds).toUtc().toIso8601String(),
    };
    return _quotes[quote['id'] as String] = {...quote, ...?priced?.call(quote, to: to)};
  }

  Json quoteOf(Json from, Json to) => _quote(from, to, 'taxi');

  Json newRide(Json quote, {String? note}) => {
    ...{'id': id(1), 'number': 'N-1041', 'version': 1, 'state': 'searching', 'note': note},
    ...{'vehicleType': quote['vehicleType'], 'from': quote['from'], 'to': quote['to']},
    ...{'price': quote['price'], 'metres': quote['metres'], 'minutes': quote['minutes'], 'createdAt': _now},
    'steps': [
      {'state': 'searching', 'at': _now},
    ],
    ...{'endedBy': null, 'stop': null, 'receipt': null, 'now': _now, 'quoteId': quote['id']},
    for (final part in const ['way', 'terms']) part: ?quote[part],
    'searchEndsAt': clock()
        .add(Duration(seconds: (quote['way'] ?? 'azaz') == 'azaz' ? 90 : 180))
        .toUtc()
        .toIso8601String(),
    ...{'captain': null, 'code': null, 'question': null},
  };

  /// Something happened to the ride. The next answer says so.
  void change(Json what) {
    final state = what['state'] ?? ride!['state'];
    ride = {
      ...ride!,
      ...what,
      'version': (ride!['version'] as int) + 1,
      'steps': [
        ...ride!['steps'] as List,
        if (state != ride!['state']) {'state': state, 'at': _now},
      ],
    };
  }

  void accept({int minutes = 4}) => change({
    ...{'state': 'accepted', 'searchEndsAt': null, 'code': '4827'},
    'captain': {
      ...{'firstName': 'أحمد', 'lastName': 'العلي', 'vehicleType': ride!['vehicleType'], 'model': 'كيا ريو'},
      ...{'colour': 'أصفر', 'plate': 'حلب 123456', 'hasPhoto': false, 'positionAt': _now, 'minutes': minutes},
      'position': {'longitude': 37.047307, 'latitude': 36.590766},
      'line': [
        {'longitude': 37.047307, 'latitude': 36.590766},
        {'longitude': herePlace.longitude, 'latitude': herePlace.latitude},
      ],
    },
  });
  void arrive() => change({
    'state': 'arrived',
    'captain': {...ride!['captain'] as Json, 'minutes': null, 'line': null},
  });
  void start() => change({
    ...{'state': 'in_progress', 'code': null},
    'captain': {...ride!['captain'] as Json, 'minutes': 3, 'line': null},
  });
  void finish({int? received}) => change({
    ...{'state': 'completed', 'endedBy': 'captain'},
    'receipt': {'price': ride!['price'], 'received': received ?? ride!['price'], 'at': _now},
  });

  /// A ride as `GET /v1/rides` lists it.
  Json past(int number, Json to, {required DateTime at, String state = 'completed'}) => {
    ...{'id': id(number), 'number': 'N-$number', 'state': state, 'vehicleType': 'taxi'},
    ...{'from': quba, 'to': to, 'price': 160_00, 'received': state == 'completed' ? 160_00 : null},
    ...{'createdAt': at.toUtc().toIso8601String(), 'captain': state == 'completed' ? 'أحمد' : null},
    'startedAt': state == 'completed' ? at.add(const Duration(minutes: 5)).toUtc().toIso8601String() : null,
    'endedAt': at.add(const Duration(minutes: 14)).toUtc().toIso8601String(),
    ...{'endedBy': state == 'cancelled' ? 'customer' : 'captain', 'stopReason': null},
  };
}

String plain(String text) =>
    text.replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '').replaceAll('\u00a0', ' ');
String screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => plain(paragraph.text.toPlainText()).replaceAll('\n', ' '))
    .join('\n');
Finder shows(String text) => find.byWidgetPredicate(
  (widget) => widget is RichText && plain(widget.text.toPlainText()).replaceAll('\n', ' ') == text,
);

/// Whether a screen reader hears it. Digits that turn one by one are read as one number.
bool says(WidgetTester tester, String text) {
  final found = <String>[];
  void look(SemanticsNode node) {
    if (node.isMergedIntoParent) return;
    final data = node.getSemanticsData();
    found
      ..add(plain('${data.label} ${data.value} ${data.hint}').replaceAll('\n', ' '))
      ..addAll([data.tooltip]);
    node.visitChildren((child) {
      look(child);
      return true;
    });
  }

  final root =
      // ignore: deprecated_member_use
      tester.binding.pipelineOwner.semanticsOwner?.rootSemanticsNode ??
      tester.binding.renderViews.first.owner!.semanticsOwner!.rootSemanticsNode!;
  look(root);
  return found.any((one) => one.contains(text));
}

/// Time passes in small steps, as on a phone.
Future<void> wait(WidgetTester tester, int milliseconds) async {
  for (var passed = 0; passed < milliseconds; passed += 20) {
    await tester.pump(const Duration(milliseconds: 20));
  }
}

Future<void> press(WidgetTester tester, String button) async {
  expect(shows(button), findsWidgets, reason: screen(tester));
  // In a picture the upper edge lies below the bar of the phone, where nobody presses.
  await Scrollable.ensureVisible(tester.element(shows(button).last), alignment: drawing ? .5 : 0);
  await tester.pump();
  await tester.tap(shows(button).last);
  await wait(tester, 1100);
}

/// The pull, from its circle on the right to the left edge.
Future<void> pull(WidgetTester tester, [String words = 'اسحب لتطلب']) async {
  expect(shows(words), findsOneWidget, reason: screen(tester));
  await tester.ensureVisible(shows(words));
  await tester.pump();
  final height = tester.getCenter(shows(words)).dy;
  await tester.timedDragFrom(Offset(310, height), const Offset(-290, 0), const Duration(milliseconds: 300));
  await wait(tester, 700);
}

/// Where the map of the app looks at, and what is on it. A test has no graphics for a real one, and a picture has
/// one that is drawn.
class TestMap {
  MapScene? scene;

  Widget build(BuildContext context, MapScene now) {
    scene = now;
    return drawing ? DrawnMap(now) : const SizedBox.expand();
  }

  /// A finger moves the map until the pin stands here.
  Future<void> moveTo(WidgetTester tester, double longitude, double latitude) async {
    scene!.onMoved!((longitude: longitude, latitude: latitude));
    await wait(tester, 700);
  }
}

Json at(double longitude, double latitude, {double accuracy = 12}) => {
  ...{'state': 'on', 'longitude': longitude, 'latitude': latitude, 'accuracy': accuracy},
};

/// How the phone answers when the app asks where it is.
enum Location { on, refused, off }

class Customer {
  Customer(this.tester, this.world, this.map, this.phone);
  final SafetyPhone phone;
  final WidgetTester tester;
  final World world;
  final TestMap map;
}

/// Opens the app on a phone of 360 × 640. Khaled is signed in. Whatever the phone kept before stays when
/// [again] says so.
Future<Customer> open(
  WidgetTester tester, {
  World? world,
  Location location = Location.on,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
  bool again = false,
  FutureOr<Json> Function()? phoneSays,
  SafetyPhone? phone,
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
  final nawainaWorld = world ?? World();
  if (!again) {
    FlutterSecureStorage.setMockInitialValues({
      'nawaina-signed-in': jsonEncode({'token': 'a-token', ...nawainaWorld.me}),
    });
    SharedPreferences.setMockInitialValues({'installed': true});
  }
  final map = TestMap();
  mapEngine = map.build;
  final his = (phone ?? SafetyPhone(tester))..listen();
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('nawaina/location'), (
    call,
  ) async {
    if (his.followed(call)) return null;
    if (phoneSays != null && call.method == 'find') return phoneSays();
    return switch ((location, call.method)) {
      (_, 'openSettings') => true,
      (Location.on, _) => {
        ...{
          'state': 'on',
          'longitude': herePlace.longitude,
          'latitude': herePlace.latitude,
          'accuracy': 12.0,
        },
      },
      (Location.refused, _) => {'state': 'refused'},
      (Location.off, _) => {'state': 'off'},
    };
  });
  await tester.pumpWidget(await nawaina(MobileApp.customer, nawainaWorld.client));
  await wait(tester, 1500);
  addTearDown(() => tester.pumpWidget(const SizedBox()));
  return Customer(tester, nawainaWorld, map, his);
}

/// Closes the app. What it kept is still on the phone.
Future<void> close(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox());
  await tester.pump(const Duration(seconds: 1));
}

Future<void> loadFont() async {
  final font = File('fonts/Alexandria.ttf').readAsBytes().then(ByteData.sublistView);
  await (FontLoader('packages/nawaina_mobile/Alexandria')..addFont(font)).load();
  showPhone();
}

/// Everything that the app kept, wherever it keeps it.
Future<Map<String, Object?>> keptOnThePhone() async {
  final open = await SharedPreferences.getInstance();
  return {
    ...await const FlutterSecureStorage().readAll(),
    for (final key in open.getKeys()) key: open.get(key),
  };
}
