import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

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
    Answer<Value> Function(Result) read, {
    Duration within = giveUpAfter,
  }) async {
    final answer = await api.ask(send, read, within: within);
    if (answer case Refused(:final problem) when problem.code == 'signed_out') onSignedOut();
    return answer;
  }

  Future<Answer<Home>> home() => api.home();

  /// The list, or null when it is still the one with this [mark].
  Future<Answer<({List<Landmark> places, List<Landmark> aleppo, String? mark})?>> landmarks(String? mark) =>
      ask(
        (givenUp) async {
          // Not with the generated client, which knows no answer without a list.
          final request = http.AbortableRequest(
            'GET',
            Uri.parse('$apiUrl/v1/landmarks'),
            abortTrigger: givenUp,
          );
          if (mark != null) request.headers['If-None-Match'] = mark;
          final answer = await http.Response.fromStream(await api.client.send(request));
          return (answer.statusCode, answer.headers['etag'], answer.bodyBytes);
        },
        (result) {
          final (status, newMark, bytes) = result;
          if (status == 304) return const Got(null);
          final json = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
          if (status != 200) return Refused(Problem.fromJson(json));
          final Landmarks(:landmarks, :aleppo) = Landmarks.fromJson(json);
          return Got((places: landmarks, aleppo: aleppo ?? const [], mark: newMark));
        },
      );

  // --- a call for help

  Future<Answer<PhoneAlarm>> pressAlarm(Map<String, dynamic> alarm, {required String key}) => ask(
    (givenUp) => api.server.phoneAlarm.pressAlarm(
      idempotencyKey: key,
      body: NewAlarm.fromJson(alarm),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      PressAlarm201(:final value) => Got(value),
      PressAlarmDefault(:final value) => Refused(value),
    },
  );

  /// The open one, or one that was closed a moment ago.
  Future<Answer<PhoneAlarm?>> currentAlarm() => ask(
    (givenUp) => api.server.phoneAlarm.getCurrentAlarm(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetCurrentAlarm200(:final value) => Got(
        value.alarm == null ? null : PhoneAlarm.fromJson(value.alarm!.toJson()),
      ),
      GetCurrentAlarmDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<PhoneAlarm>> sendAlarmPlace(String id, Map<String, dynamic> place) => ask(
    (givenUp) => api.server.phoneAlarm.sendAlarmPlace(
      id: id,
      // The next one is another place, so nothing is sent again.
      idempotencyKey: const Uuid().v4(),
      body: AlarmPlace.fromJson(place),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      SendAlarmPlace200(:final value) => Got(value),
      SendAlarmPlaceDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<PhoneAlarm>> sayFine(String id, {required String key}) => ask(
    (givenUp) =>
        api.server.phoneAlarm.sayFine(id: id, idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      SayFine200(:final value) => Got(value),
      SayFineDefault(:final value) => Refused(value),
    },
  );

  // --- what customer, captain and team write to each other, and how a ride was

  /// What the two of a ride have written after this number, and whether they still can.
  Future<Answer<Chat>> rideChat(String rideId, {required int after}) => ask(
    (givenUp) =>
        api.server.phoneChat.getRideChat(id: rideId, after: after, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetRideChat200(:final value) => Got(value),
      GetRideChatDefault(:final value) => Refused(value),
    },
  );

  /// Names the conversation, so that what waited on the phone never reaches the next captain.
  Future<Answer<ChatMessage>> write(
    String rideId,
    String conversationId,
    String text, {
    required String key,
  }) => ask(
    (givenUp) => api.server.phoneChat.writeMessage(
      id: rideId,
      idempotencyKey: key,
      body: NewMessage(conversationId: conversationId, text: text),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      WriteMessage201(:final value) => Got(value),
      WriteMessageDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> readRideChat(String rideId, String conversationId, int number) => ask(
    (givenUp) => api.server.phoneChat.readRideChat(
      id: rideId,
      idempotencyKey: const Uuid().v4(),
      body: ReadChat(conversationId: conversationId, number: number),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadRideChat204() => const Got(null),
      ReadRideChatDefault(:final value) => Refused(value),
    },
  );

  // --- calls inside the app

  /// So long one of these waits for an answer. Somebody listens to it, and a second try is better than a long wait.
  static const _callWaits = Duration(seconds: 6);

  /// Names the conversation, so that a press that waited never rings at the next captain.
  Future<Answer<RideCall>> call(String rideId, String conversationId, {required String key}) => ask(
    (givenUp) => api.server.calls.callInRide(
      id: rideId,
      idempotencyKey: key,
      body: NewCall(conversationId: conversationId),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      CallInRide201(:final value) => Got(value),
      CallInRideDefault(:final value) => Refused(value),
    },
    within: _callWaits,
  );

  Future<Answer<void>> callRings(String id, {required String key}) => ask(
    (givenUp) =>
        api.server.calls.callRings(id: id, idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      CallRings204() => const Got(null),
      CallRingsDefault(:final value) => Refused(value),
    },
    within: _callWaits,
  );

  Future<Answer<RideCall>> answerCall(String id, {required String key}) => ask(
    (givenUp) =>
        api.server.calls.answerCall(id: id, idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      AnswerCall200(:final value) => Got(value),
      AnswerCallDefault(:final value) => Refused(value),
    },
    within: _callWaits,
  );

  Future<Answer<void>> refuseCall(String id, {required String key}) => ask(
    (givenUp) =>
        api.server.calls.refuseCall(id: id, idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      RefuseCall204() => const Got(null),
      RefuseCallDefault(:final value) => Refused(value),
    },
    within: _callWaits,
  );

  /// `done`, `lost` or `phone_call`.
  Future<Answer<void>> endCall(String id, String how, {required String key}) => ask(
    (givenUp) => api.server.calls.endCall(
      id: id,
      idempotencyKey: key,
      body: EndedCall(how: EndedCallHow.fromJson(how)),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      EndCall204() => const Got(null),
      EndCallDefault(:final value) => Refused(value),
    },
    within: _callWaits,
  );

  /// What the other phone has to know to connect.
  Future<Answer<void>> signalInCall(String id, int round, String kind, String text, {required String key}) =>
      ask(
        (givenUp) => api.server.calls.signalInCall(
          id: id,
          idempotencyKey: key,
          body: NewCallSignal(round: round, kind: CallSignalKind.fromJson(kind), text: text),
          abortTrigger: givenUp,
          options: options,
        ),
        (result) => switch (result) {
          SignalInCall204() => const Got(null),
          SignalInCallDefault(:final value) => Refused(value),
        },
        within: _callWaits,
      );

  Future<Answer<TeamChat>> teamChat({required int after}) => ask(
    (givenUp) => api.server.phoneChat.getTeamChat(after: after, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetTeamChat200(:final value) => Got(value),
      GetTeamChatDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<TeamMessage>> writeToTeam(String text, {required String key}) => ask(
    (givenUp) => api.server.phoneChat.writeToTeam(
      idempotencyKey: key,
      body: NewTeamMessage(text: text),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      WriteToTeam201(:final value) => Got(value),
      WriteToTeamDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> readTeamChat(int number) => ask(
    (givenUp) => api.server.phoneChat.readTeamChat(
      idempotencyKey: const Uuid().v4(),
      body: ReadTeamChat(number: number),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadTeamChat204() => const Got(null),
      ReadTeamChatDefault(:final value) => Refused(value),
    },
  );

  /// Once for each ride. The other side only ever hears of many together.
  Future<Answer<GivenRating>> rate(String rideId, int stars, Iterable<String> tags, {required String key}) =>
      ask(
        (givenUp) => api.server.rating.rateRide(
          id: rideId,
          idempotencyKey: key,
          body: NewRating(stars: stars, tags: [for (final tag in tags) RatingTag.fromJson(tag)]),
          abortTrigger: givenUp,
          options: options,
        ),
        (result) => switch (result) {
          RateRide200(:final value) => Got(value),
          RateRideDefault(:final value) => Refused(value),
        },
      );

  // --- complaints and forgotten things

  Future<Answer<Complaint>> complain(String rideId, NewComplaint body, {required String key}) => ask(
    (givenUp) => api.server.phoneCase.complain(
      id: rideId,
      idempotencyKey: key,
      body: body,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      Complain201(:final value) => Got(value),
      ComplainDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Complaint>> complaint(String id) => ask(
    (givenUp) => api.server.phoneCase.getComplaint(id: id, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetComplaint200(:final value) => Got(value),
      GetComplaintDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Complaint>> answerComplaint(String id, String words, {required String key}) => ask(
    (givenUp) => api.server.phoneCase.answerComplaint(
      id: id,
      idempotencyKey: key,
      body: OwnWords(words: words),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AnswerComplaint200(:final value) => Got(value),
      AnswerComplaintDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Complaint>> readComplaint(String id, {required String key}) => ask(
    (givenUp) => api.server.phoneCase.readComplaint(
      id: id,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadComplaint200(:final value) => Got(value),
      ReadComplaintDefault(:final value) => Refused(value),
    },
  );

  // --- what a customer owes a captain who was let down

  Future<Answer<RidePenalty>> penalty(String id) => ask(
    (givenUp) => api.server.phonePenalty.getPenalty(id: id, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetPenalty200(:final value) => Got(value),
      GetPenaltyDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<RidePenalty>> objectTo(String id, String words, {required String key}) => ask(
    (givenUp) => api.server.phonePenalty.objectToPenalty(
      id: id,
      idempotencyKey: key,
      body: PenaltyWords(words: words),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ObjectToPenalty201(:final value) => Got(value),
      ObjectToPenaltyDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<RidePenalty>> answerPenalty(String id, String words, {required String key}) => ask(
    (givenUp) => api.server.phonePenalty.answerPenalty(
      id: id,
      idempotencyKey: key,
      body: PenaltyWords(words: words),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AnswerPenalty200(:final value) => Got(value),
      AnswerPenaltyDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<RidePenalty>> readPenalty(String id, {required String key}) => ask(
    (givenUp) => api.server.phonePenalty.readPenalty(
      id: id,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadPenalty200(:final value) => Got(value),
      ReadPenaltyDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> readWarning(String id, {required String key}) => ask(
    (givenUp) => api.server.phoneCase.readWarning(
      id: id,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadWarning204() => const Got(null),
      ReadWarningDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<LostItem>> askForLostItem(String rideId, String words, {required String key}) => ask(
    (givenUp) => api.server.phoneCase.askForLostItem(
      id: rideId,
      idempotencyKey: key,
      body: NewLostItem(words: words),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AskForLostItem201(:final value) => Got(value),
      AskForLostItemDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<LostItem>> answerLostItem(String id, {required bool found, required String key}) => ask(
    (givenUp) => api.server.phoneCase.answerLostItem(
      id: id,
      idempotencyKey: key,
      body: FoundLostItem(found: found),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AnswerLostItem200(:final value) => Got(value),
      AnswerLostItemDefault(:final value) => Refused(value),
    },
  );

  // --- leaving for good

  /// What stands in the way, and what would be lost.
  Future<Answer<Deletion>> deletion() => ask(
    (givenUp) => api.server.leaving.getDeletion(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetDeletion200(:final value) => Got(value),
      GetDeletionDefault(:final value) => Refused(value),
    },
  );

  /// Also done when an earlier try had worked and its answer was lost.
  Future<Answer<void>> deleteMe({required String key}) async {
    final answer = await api.ask<DeleteMeResult, void>(
      (givenUp) => api.server.leaving.deleteMe(idempotencyKey: key, abortTrigger: givenUp, options: options),
      (result) => switch (result) {
        DeleteMe200() => const Got(null),
        DeleteMeDefault(:final value) when value.reason == 'account_deleted' => const Got(null),
        DeleteMeDefault(:final value) => Refused(value),
      },
    );
    if (answer case Refused(:final problem) when problem.code == 'signed_out') onSignedOut();
    return answer;
  }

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
