// S-027: the account that is suspended or deleted, as the small Nawainas of these tests answer. The real server is in
// apps/server/acceptance/leaving and signals.
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'cases_world.dart';
import 'customer_world.dart' show requestId;

const getDeletion = 'GET me/deletion';
const deleteMe = 'POST me/deletion';
const agree = 'POST me/consent';

const nothingLost = <String, Object?>{
  'discount': 0,
  'refund': 0,
  'rest': 0,
  'gifts': 0,
  'debt': 0,
  'isSuspended': false,
};

mixin Leaves on Cases {
  /// What the server says before a deletion.
  Json leaving = {'blocked': null, ...nothingLost};
  bool isGone = false;

  /// What the team wrote when it suspended this customer.
  String? stopped;
  bool refusesOrders = false;

  /// The text about their data that they agreed to.
  String agreed = '2026-12-31';
  String current = '2026-12-31';

  Json blockedBy(String reason, [Json more = const {}]) => leaving = {
    ...leaving,
    'blocked': {'reason': reason, ...more},
  };

  MockClient inFront(http.Client others) => _LeavingClient(this, others);
}

class _LeavingClient extends MockClient {
  _LeavingClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final Leaves world;
  final http.Client others;

  static http.StreamedResponse _json(int status, Object body) =>
      http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(body))), status);
  static http.StreamedResponse _problem(int status, Json more) => _json(status, {
    ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
    ...more,
  });
  static final _gone = {'code': 'signed_out', 'reason': 'account_deleted'};

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final name = Cases.nameOf(request);
    final isOurs = const {getDeletion, deleteMe, 'GET me/consent', agree}.contains(name);
    if (!isOurs) {
      if (world.isGone && !world.isCut) return _problem(401, _gone);
      if (name == 'POST rides' && world.stopped != null) return _problem(403, {'code': 'account_suspended'});
      final answer = await others.send(request);
      if (name != 'GET rides/current' || world.stopped == null || answer.statusCode != 200) return answer;
      final body = jsonDecode(utf8.decode(await answer.stream.toBytes())) as Json;
      return _json(200, {
        ...body,
        'suspension': {'reason': world.stopped, 'at': world.at(const Duration(hours: -2))},
      });
    }
    if (world.isCut) throw const SocketException('cut');
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = await request.finalize().toBytes();
    world.requests.add(whole);
    final answer = _of(name, whole);
    if (world.takesLong[name] case final long?) await Future<void>.delayed(long);
    if (world.losesAnswerOf == name) {
      world.losesAnswerOf = null;
      throw const SocketException('the answer is lost');
    }
    return answer;
  }

  http.StreamedResponse _of(String name, http.Request request) {
    if (world.refusesCase[name] case (final status, final more)?) return _problem(status, more);
    if (world.isGone) return _problem(401, _gone);
    switch (name) {
      case getDeletion:
        return _json(200, world.leaving);
      case deleteMe:
        if (world.leaving['blocked'] case {'reason': final reason}) {
          return _problem(409, {'code': 'deletion_blocked', 'reason': reason});
        }
        world.isGone = true;
        return _json(200, <String, dynamic>{});
      case agree:
        world.agreed = (jsonDecode(request.body) as Json)['version'] as String;
    }
    return _json(200, {'agreed': world.agreed, 'current': world.current});
  }
}

class CustomerLeaving extends CustomerCases with Leaves {
  late final MockClient _front = inFront(super.client);
  @override
  MockClient get client => _front;
}

class CaptainLeaving extends CaptainCases with Leaves {
  CaptainLeaving({super.balance});
  late final MockClient _front = inFront(super.client);
  @override
  MockClient get client => _front;
}
