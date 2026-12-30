// S-024: what customer, captain and team write to each other, and how a ride was, as the small Nawainas of these tests
// answer it. The real server is in apps/server/acceptance/writing.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'captain_world.dart' show CaptainWorld;
import 'customer_world.dart' show Json, World, id, requestId;

/// Whoever holds this phone writes with [isMine].
typedef Written = ({bool isMine, String text, DateTime at, String? from});

mixin Writes {
  // What the world of the app already has.
  bool get isCut;
  List<http.Request> get requests;
  Json? get shownRide;
  set shownRide(Json? ride);
  void told();
  http.Client get rest;
  DateTime get moment;

  final chat = <Written>[];
  final team = <Written>[];

  /// The messages of others up to this number were read on this phone.
  int readTo = 0;
  int teamReadTo = 0;
  bool isTeamWaiting = false;
  int perPage = 100;

  String? _chatId;
  int _chats = 0;
  DateTime? _closedAt;
  Json? given;
  DateTime? rateUntil;
  static const _onWay = {'accepted', 'arrived', 'in_progress'};

  /// The next request with this name arrives, and its answer is lost.
  String? losesAnswer;

  /// How long an answer takes, and what is refused.
  final takes = <String, Duration>{};
  final refuses = <String, (int, Json)>{};

  /// Every message that did something here, by its key.
  final _byKey = <String, (int, Object?)>{};
  final ratings = <Json>[];
  Json ownRating = {
    ...{'average': 4.9, 'count': 87, 'covers': 100, 'shownFrom': 5, 'perChange': 5},
    'tags': [
      {'tag': 'clean_car', 'count': 41},
      {'tag': 'polite', 'count': 33},
      {'tag': 'on_time', 'count': 12},
    ],
  };

  Json? dressed(Json? ride) {
    if (ride == null) {
      _chatId = null;
      return null;
    }
    final state = ride['state'];
    if (state == 'searching') {
      _chatId = null;
    } else if (_onWay.contains(state) && _chatId == null) {
      _chatId = id(9000 + ++_chats);
      _closedAt = given = rateUntil = null;
      chat.clear();
      readTo = 0;
    } else if (!_onWay.contains(state) && _chatId != null && _closedAt == null) {
      _closedAt = moment;
      if (state == 'completed') rateUntil = moment.add(const Duration(days: 7));
    }
    final news = [
      for (final (at, one) in chat.indexed)
        if (!one.isMine && at + 1 > readTo) one,
    ];
    return {
      ...ride,
      'chat': _chatId == null
          ? null
          : {
              ...{'id': _chatId, 'isOpen': _onWay.contains(state), 'last': chat.length},
              ...{'unread': news.length, 'text': news.lastOrNull?.text},
            },
      ...{'myRating': given, 'rateUntil': rateUntil?.toUtc().toIso8601String()},
    };
  }

  /// The other one on the ride writes.
  void says(String text) {
    chat.add((isMine: false, text: text, at: moment, from: null));
    shownRide = shownRide;
    told();
  }

  /// Reem answers for the team.
  void answers(String text, {String from = 'ريم'}) {
    team.add((isMine: false, text: text, at: moment, from: from));
    isTeamWaiting = false;
  }

  static String nameOf(http.BaseRequest request) =>
      '${request.method} ${request.url.path.replaceFirst('/v1/', '')}'.replaceAll(
        RegExp(r'[0-9a-f-]{36}'),
        'ID',
      );
  static http.Response json(int status, Object? body) =>
      body == null ? http.Response('', status) : http.Response.bytes(utf8.encode(jsonEncode(body)), status);

  (int, Object?) _problem(int status, Json more) => (
    status,
    {
      ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
      ...more,
    },
  );

  List<Json> _after(List<Written> all, int after, {bool isTeam = false}) => [
    for (final (at, one) in all.indexed.skip(after).take(perPage))
      {
        ...{'number': at + 1, 'isMine': one.isMine, 'text': one.text},
        ...{'sentAt': one.at.toUtc().toIso8601String(), if (isTeam) 'from': one.from},
      },
  ];

  (int, Object?)? ofWriting(String name, http.Request request) {
    if (refuses[name] case (final status, final more)?) return _problem(status, more);
    final body = request.body.isEmpty || request.method == 'GET'
        ? <String, dynamic>{}
        : jsonDecode(request.body) as Json;
    final after = int.parse(request.url.queryParameters['after'] ?? '0');
    switch (name) {
      case 'GET rides/ID/messages':
        if (_chatId == null) return _problem(404, {'code': 'not_found'});
        return (
          200,
          {
            ...{'id': _chatId, 'isOpen': _closedAt == null, 'closedAt': _closedAt?.toUtc().toIso8601String()},
            ...{'messages': _after(chat, after), 'hasMore': after + perPage < chat.length, 'keptDays': 30},
          },
        );
      case 'POST rides/ID/messages':
        if (body['conversationId'] != _chatId) return _problem(404, {'code': 'not_found'});
        if (_closedAt != null) return _problem(409, {'code': 'chat_closed'});
        chat.add((isMine: true, text: body['text'] as String, at: moment, from: null));
        shownRide = shownRide;
        return (201, _after(chat, chat.length - 1).single);
      case 'POST rides/ID/messages/read':
        readTo = max(readTo, body['number'] as int);
        shownRide = shownRide;
        return (204, null);
      case 'GET team/messages':
        return (
          200,
          {
            'messages': _after(team, after, isTeam: true),
            ...{'hasMore': after + perPage < team.length, 'last': team.length, 'isWaiting': isTeamWaiting},
            'unread': [
              for (final (at, one) in team.indexed)
                if (!one.isMine && at + 1 > teamReadTo) one,
            ].length,
          },
        );
      case 'POST team/messages':
        team.add((isMine: true, text: body['text'] as String, at: moment, from: null));
        isTeamWaiting = true;
        return (201, _after(team, team.length - 1, isTeam: true).single);
      case 'POST team/messages/read':
        teamReadTo = max(teamReadTo, body['number'] as int);
        return (204, null);
      case 'POST rides/ID/rating':
        if (given != null) return _problem(409, {'code': 'rating_closed', 'reason': 'given'});
        ratings.add(body);
        given = {'stars': body['stars'], 'tags': body['tags']};
        shownRide = shownRide;
        return (200, given);
      case 'GET captain/rating':
        return (200, ownRating);
    }
    return null;
  }

  late final MockClient outer = MockClient.streaming((request, body) async {
    final name = nameOf(request);
    final bytes = await body.toBytes();
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = bytes;
    final isOurs = RegExp('messages|/rating').hasMatch(request.url.path);
    if (!isOurs || isCut) {
      final again =
          http.AbortableRequest(
              request.method,
              request.url,
              abortTrigger: request is http.Abortable ? request.abortTrigger : null,
            )
            ..headers.addAll(request.headers)
            ..bodyBytes = bytes;
      return rest.send(again);
    }
    requests.add(whole);
    final key = whole.headers.entries
        .where((header) => header.key.toLowerCase() == 'idempotency-key')
        .firstOrNull
        ?.value;
    // INV-11: the same press again changes nothing, and hears the same.
    final (status, shown) = _byKey[key] ?? ofWriting(name, whole)!;
    if (key != null && status < 300) _byKey[key] = (status, shown);
    if (takes[name] case final long?) await Future<void>.delayed(long);
    if (losesAnswer == name || isCut) {
      losesAnswer = null;
      throw const SocketException('the answer is lost');
    }
    final answer = json(status, shown);
    return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode);
  });

  /// What was written on this phone and has arrived, in the order of the server.
  List<String> get mine => [
    for (final one in chat)
      if (one.isMine) one.text,
  ];
}

class CustomerWriting extends World with Writes {
  @override
  MockClient get client => outer;
  @override
  http.Client get rest => super.client;
  @override
  DateTime get moment => this.clock();
  // ignore: unnecessary_overrides
  @override
  Json? get ride => super.ride;
  @override
  set ride(Json? now) => super.ride = dressed(now);
  @override
  Json? get shownRide => ride;
  @override
  set shownRide(Json? now) => ride = now;
  @override
  void told() {}

  /// What customers say of Ahmad all together, or nothing yet.
  void average(num? average) => ride = {
    ...ride!,
    'captain': {...ride!['captain'] as Json, 'rating': average},
  };
}

class CaptainWriting extends CaptainWorld with Writes {
  @override
  MockClient get client => outer;
  @override
  http.Client get rest => super.client;
  @override
  DateTime get moment => clock.now().add(ahead);
  // ignore: unnecessary_overrides
  @override
  Json? get ride => super.ride;
  @override
  set ride(Json? now) => super.ride = dressed(now);
  @override
  Json? get shownRide => ride;
  @override
  set shownRide(Json? now) => ride = now;
  @override
  void told() => tell();
}
