// S-015: what the tests of the navigation share: the recorded drive through Azaz, a Nawaina that knows a new way, and
// a phone that finds itself every second.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'captain_test.dart' show onTheWay, typeCode;
import 'captain_world.dart';
import 'customer_world.dart' show landmark;

final Json _recorded = jsonDecode(File('acceptance/azaz-drive.generated.json').readAsStringSync()) as Json;

double _apart(Json a, Json b) {
  final east =
      ((a['longitude'] as num) - (b['longitude'] as num)) * 111195 * cos((b['latitude'] as num) * pi / 180);
  return sqrt(pow(east, 2) + pow(((a['latitude'] as num) - (b['latitude'] as num)) * 111195, 2));
}

Json _spot(Object? pair) => {
  'longitude': ((pair! as List)[0] as num).toDouble(),
  'latitude': (pair as List)[1] as double,
};

/// A way with its turns, in the shape of the contract, and how far along it each turn stands.
class KnownWay {
  KnownWay(Json json)
    : metres = json['metres'] as int,
      seconds = json['seconds'] as int,
      line = [for (final point in json['line'] as List) _spot(point)],
      turns = [
        for (final turn in (json['turns'] as List).cast<Json>()) {...turn, 'at': _spot(turn['at'])},
      ];

  final int metres;
  final int seconds;
  final List<Json> line;
  final List<Json> turns;

  Json get answer => {'metres': metres, 'seconds': seconds, 'line': line, 'turns': turns};

  double get length =>
      [for (var i = 1; i < line.length; i += 1) _apart(line[i - 1], line[i])]
          .fold(0, (sum, one) => sum + one);

  /// What a captain has to be told, with the metres from the start: `until` is behind it, also behind a roundabout.
  late final List<({double at, double until, String word, String part})> told = () {
    final all = <({double at, double until, String word, String part})>[];
    var passed = 0.0;
    final starts = [
      for (final turn in turns)
        () {
          final at = passed / metres * length;
          passed += turn['metres'] as int;
          return at;
        }(),
    ];
    for (final (index, turn) in turns.indexed) {
      final words = switch ((turn['type'], turn['modifier'], turn['exit'])) {
        ('depart' || 'arrive' || 'exit roundabout' || 'new name', _, _) => null,
        ('roundabout', _, 1) => ('عند الدوار، المخرج الأول', 'roundabout-1'),
        ('roundabout', _, 2) => ('عند الدوار، المخرج الثاني', 'roundabout-2'),
        ('roundabout', _, 3) => ('عند الدوار، المخرج الثالث', 'roundabout-3'),
        ('fork', 'slight left' || 'left', _) => ('يسارًا عند المفترق', 'fork-left'),
        ('fork', 'slight right' || 'right', _) => ('يمينًا عند المفترق', 'fork-right'),
        (_, 'right' || 'sharp right', _) => ('يمينًا', 'right'),
        (_, 'left' || 'sharp left', _) => ('يسارًا', 'left'),
        (_, 'slight right', _) => ('يمينًا قليلًا', 'slight-right'),
        (_, 'slight left', _) => ('يسارًا قليلًا', 'slight-left'),
        (_, 'uturn', _) => ('استدر للخلف', 'u-turn'),
        _ => null,
      };
      if (words == null) continue;
      final isRound = turn['type'] == 'roundabout' && turns[index + 1]['type'] == 'exit roundabout';
      all.add((
        at: starts[index],
        until: isRound ? starts[index + 1] : starts[index],
        word: words.$1,
        part: words.$2,
      ));
    }
    return all;
  }();

  /// The place after so many metres, and [beside] so many metres to the right of the way there.
  Json placeAt(double metres, {double beside = 0}) {
    var left = metres;
    for (var i = 1; i < line.length; i += 1) {
      final (a, b) = (line[i - 1], line[i]);
      final long = _apart(a, b);
      if (left > long && i < line.length - 1) {
        left -= long;
        continue;
      }
      final part = long == 0 ? 0.0 : min(1, left / long);
      final wide = 111195 * cos((a['latitude'] as double) * pi / 180);
      final east = ((b['longitude'] as double) - (a['longitude'] as double)) * wide / long;
      final north = ((b['latitude'] as double) - (a['latitude'] as double)) * 111195 / long;
      return {
        'longitude': (a['longitude'] as double) + (east * part * long + north * beside) / wide,
        'latitude': (a['latitude'] as double) + (north * part * long - east * beside) / 111195,
      };
    }
    return line.last;
  }

  /// How far this place is from the nearest piece of the way, and how far along that piece is.
  ({double away, double along}) nearest(double longitude, double latitude) {
    var best = (away: double.infinity, along: 0.0);
    var passed = 0.0;
    final wide = 111195 * cos(latitude * pi / 180);
    for (var i = 1; i < line.length; i += 1) {
      final (a, b) = (line[i - 1], line[i]);
      final dx = ((b['longitude'] as double) - (a['longitude'] as double)) * wide;
      final dy = ((b['latitude'] as double) - (a['latitude'] as double)) * 111195;
      final px = (longitude - (a['longitude'] as double)) * wide;
      final py = (latitude - (a['latitude'] as double)) * 111195;
      final long = dx * dx + dy * dy;
      final part = long == 0 ? 0.0 : ((px * dx + py * dy) / long).clamp(0.0, 1.0);
      final away = sqrt(pow(px - dx * part, 2) + pow(py - dy * part, 2));
      if (away < best.away) best = (away: away, along: passed + part * sqrt(long));
      passed += sqrt(long);
    }
    return best;
  }
}

/// The way of the ride, from the town hall of Azaz to the village of Sijraz.
final way = KnownWay(_recorded['way'] as Json);

/// Second by second: where the phone found itself, and how many metres of the way the car had really driven.
final List<({Json at, double accuracy, double metres})> drive = [
  for (final one in (_recorded['drive'] as List).cast<Json>())
    (
      at: _spot(one['at']),
      accuracy: (one['accuracy'] as num).toDouble(),
      metres: (one['metres'] as num).toDouble(),
    ),
];

/// 60 m beside the way, and the way that begins there.
final Json asideAt = _spot((_recorded['aside'] as Json)['at']);
final double asideMetres = ((_recorded['aside'] as Json)['metres'] as num).toDouble();
final newWay = KnownWay((_recorded['aside'] as Json)['way'] as Json);

/// A Nawaina that also answers `POST captain/way`.
class NavigationWorld extends CaptainWorld {
  /// The next answers, one after the other; the last one stays.
  List<KnownWay> ways = [newWay];

  /// How long the answer takes. Null: it never comes.
  Duration? answersAfter = const Duration(milliseconds: 300);

  /// What the phone sent with each question for a way.
  final asked = <Json>[];

  /// What this Nawaina knew of the ride at each of these questions.
  final askedIn = <Object?>[];

  @override
  MockClient get client => _client;
  late final _client = MockClient.streaming((request, body) async {
    final bytes = await body.toBytes();
    if (!isCut && request.url.path.endsWith('captain/way')) {
      asked.add(jsonDecode(utf8.decode(bytes)) as Json);
      askedIn.add(ride?['state']);
      final answer = ways.length > 1 ? ways.removeAt(0) : ways.single;
      final after = answersAfter;
      if (after == null) {
        final givenUp = request is http.Abortable ? request.abortTrigger : null;
        await (givenUp ?? Completer<void>().future);
        throw http.RequestAbortedException(request.url);
      }
      await Future<void>.delayed(after);
      if (isCut) throw const SocketException('cut');
      return http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(answer.answer))), 200);
    }
    final trigger = request is http.Abortable ? request.abortTrigger : null;
    final again = http.AbortableRequest(request.method, request.url, abortTrigger: trigger)
      ..headers.addAll(request.headers)
      ..bodyBytes = bytes;
    return super.client.send(again);
  });

  /// The ride goes from the town hall to Sijraz, over the recorded streets.
  void takeTheRecordedWay() {
    ride = {
      ...ride!,
      ...{'line': way.line, 'turns': way.turns, 'metres': way.metres, 'minutes': 6},
      ...{'from': place('البلدية', 37.043491, 36.585287), 'to': place('سيجراز', 37.014262, 36.575373)},
      'priceAlong': [
        for (final point in way.line) {...point, 'price': 160_00},
      ],
    };
  }
}

/// Everything that the phone was asked to say, each with the parts of its sentence.
class HeardVoice {
  HeardVoice(this.tester, this.phone);
  final WidgetTester tester;
  final CaptainPhone phone;
  final said = <List<String>>[];

  /// Answers instead of the phone, and notes what it was asked to say.
  void listen() {
    const channel = MethodChannel('nawaina/work');
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMessageHandler(channel.name, (message) async {
      final call = channel.codec.decodeMethodCall(message);
      if (call.method == 'say') {
        said.add([
          for (final file in (call.arguments as Map)['files'] as List)
            (file as String).split('/').last.split('.').first,
        ]);
        return channel.codec.encodeSuccessEnvelope(null);
      }
      if (call.method == 'hush') return channel.codec.encodeSuccessEnvelope(null);
      // As the phone of the other tests answers.
      return channel.codec.encodeSuccessEnvelope(switch (call.method) {
        'check' ||
        'ask' => {'location': phone.location, 'notifications': phone.notifications, 'battery': phone.battery},
        _ => null,
      });
    });
  }
}

/// The car stands or drives there for one second.
Future<void> second(WidgetTester tester, CaptainApp app, Json at, {double accuracy = 8}) async {
  await app.phone.standAt(at, accuracy: accuracy);
  await tester.pump(const Duration(milliseconds: 450));
  await tester.pump(const Duration(milliseconds: 450));
}

/// Where a second of the recorded drive begins that is so many metres along.
int secondAt(double metres) => drive.indexWhere((one) => one.metres >= metres);

/// Drives along [on] with 10 m a second, from one metre to another.
Future<void> driveOn(WidgetTester tester, CaptainApp app, KnownWay on, double from, double to) async {
  for (var metres = from; metres <= to; metres += 10) {
    await second(tester, app, on.placeAt(metres));
  }
}

final landmarksOfAzaz = [landmark(hospital, 'hospital'), landmark(market, 'market')];

/// Khaled sits in the car, at the town hall, and the way to Sijraz begins.
Future<CaptainApp> atTheStart(WidgetTester tester, {NavigationWorld? world}) async {
  final nawaina = world ?? (NavigationWorld()..landmarks = [...landmarksOfAzaz]);
  final app = await onTheWay(tester, world: nawaina);
  await app.phone.standAt(meeting);
  await press(tester, 'وصلت');
  await wait(tester, 1000);
  nawaina.takeTheRecordedWay();
  nawaina.tell();
  await wait(tester, 300);
  await app.phone.standAt(way.line.first);
  // A new destination of the invented server, which the captain reads.
  if (shows('فهمت').evaluate().isNotEmpty) await press(tester, 'فهمت');
  await typeCode(tester, nawaina.code);
  expect(shows('توقفنا قبل الوجهة'), findsOneWidget, reason: screen(tester));
  return app;
}

/// The bar over the map with what to do next. Every navigation has one, and it is called so.
final nextTurn = find.byKey(const ValueKey('next-turn'));

/// All that stands in the bar, one text after the other.
List<String> barOf(WidgetTester tester) => [
  for (final paragraph in tester.renderObjectList<RenderParagraph>(
    find.descendant(of: nextTurn.last, matching: find.byType(RichText)),
  ))
    plain(paragraph.text.toPlainText()).replaceAll('\n', ' '),
];
String bar(WidgetTester tester) => barOf(tester).join(' | ');

/// The metres that the bar says, or 0 for «الآن».
double? metresIn(String bar) {
  if (bar.contains('الآن')) return 0;
  if (RegExp(r'([\d.]+) كم').firstMatch(bar) case final found?) return double.parse(found[1]!) * 1000;
  if (RegExp(r'([\d.]+) متر').firstMatch(bar) case final found?) return double.parse(found[1]!);
  return null;
}

Finder button(String label) => find.bySemanticsLabel(RegExp('^$label'));

/// The next one that a car at this metre has to be told, and the one behind it.
int indexAt(double metres) => way.told.indexWhere((turn) => turn.until > metres);
