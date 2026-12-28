import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:nawaina_api_client/nawaina_api_client.dart';

import 'api.dart';

/// What both apps ask our server for the one who is signed in.
abstract class PersonApi {
  PersonApi(this.api, this._token, {required this.onSignedOut});

  @protected
  final Api api;
  final String _token;

  /// The server does not know this phone any more.
  final void Function() onSignedOut;

  @protected
  late final options = Api.asPerson(_token);

  @protected
  Future<Answer<Value>> ask<Result, Value>(
    Future<Result> Function(Future<void> givenUp) send,
    Answer<Value> Function(Result) read,
  ) async {
    final answer = await api.ask(send, read);
    if (answer case Refused(:final problem) when problem.code == 'signed_out') onSignedOut();
    return answer;
  }

  Future<Answer<Home>> home() => ask(
    (givenUp) => api.server.home.getHome(abortTrigger: givenUp),
    (result) => switch (result) {
      GetHome200(:final value) => Got(value),
      GetHomeDefault(:final value) => Refused(value),
    },
  );

  /// The list, or null when it is still the one with this [mark].
  Future<Answer<({List<Landmark> places, String? mark})?>> landmarks(String? mark) => ask(
    (givenUp) async {
      // Not with the generated client, which knows no answer without a list.
      final request = http.AbortableRequest('GET', Uri.parse('$apiUrl/v1/landmarks'), abortTrigger: givenUp);
      if (mark != null) request.headers['If-None-Match'] = mark;
      final answer = await http.Response.fromStream(await api.client.send(request));
      return (answer.statusCode, answer.headers['etag'], answer.bodyBytes);
    },
    (result) {
      final (status, newMark, bytes) = result;
      if (status == 304) return const Got(null);
      final json = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
      return status == 200
          ? Got((places: Landmarks.fromJson(json).landmarks, mark: newMark))
          : Refused(Problem.fromJson(json));
    },
  );

  /// The open connection, one state after the other. It ends when the network does, and says nothing for longer
  /// than 15 s only then. Throws where it cannot be opened.
  @protected
  Future<Stream<Map<String, dynamic>>> states(Future<void> closed) async {
    final request = http.AbortableRequest('GET', Uri.parse('$apiUrl/v1/live'), abortTrigger: closed)
      ..headers['Authorization'] = 'Bearer $_token'
      ..headers['Accept'] = 'text/event-stream';
    final answer = await api.client.send(request).timeout(giveUpAfter);
    if (answer.statusCode != 200) {
      await answer.stream.listen(null).cancel();
      throw http.ClientException('HTTP ${answer.statusCode}', request.url);
    }
    return answer.stream
        .timeout(const Duration(seconds: 35))
        .transform(utf8.decoder)
        .transform(const LineSplitter())
        .where((line) => line.startsWith('data: '))
        .map((line) => jsonDecode(line.substring(6)) as Map<String, dynamic>);
  }
}
