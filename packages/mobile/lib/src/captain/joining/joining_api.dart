import 'dart:convert';
import 'dart:typed_data';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../../person_api.dart';
import 'papers.dart';

/// Of the sentence under the button that begins an application, and of the one beside the picture of the criminal
/// record. Whoever changes a sentence raises its version, here and in `apps/server/src/captains/papers.ts`.
const joiningConsentVersion = '2026-12-29';
const recordConsentVersion = '2026-12-29';

/// A picture of a paper is heavy, and the network of many who apply is slow.
const _pictureTakes = Duration(seconds: 90);

/// What an applicant asks our server. No answer has a picture in it.
class JoiningApi extends PersonApi {
  JoiningApi(super.api, super.token, {required super.onSignedOut});

  JoiningClient get _joining => api.server.joining;

  Future<Answer<Joining>> read() => ask(
    (givenUp) => _joining.readJoining(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      ReadJoining200(:final value) => Got(value),
      ReadJoiningDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Joining>> say(JoiningAbout about, {required String key}) => ask(
    (givenUp) =>
        _joining.sayAboutMe(idempotencyKey: key, body: about, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      SayAboutMe200(:final value) => Got(value),
      SayAboutMeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Joining>> consent({required bool isGiven, required String key}) => ask(
    (givenUp) => _joining.answerRecordConsent(
      idempotencyKey: key,
      body: RecordConsent(isGiven: isGiven, version: recordConsentVersion),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AnswerRecordConsent200(:final value) => Got(value),
      AnswerRecordConsentDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Joining>> photograph(PaperKind kind, int part, Uint8List picture, {required String key}) =>
      ask(
        within: _pictureTakes,
        (givenUp) => _joining.sendPaperPicture(
          idempotencyKey: key,
          kind: SendPaperPictureKind.fromJson(kind.name),
          part: part,
          body: JoiningPicture(picture: base64Encode(picture)),
          abortTrigger: givenUp,
          options: options,
        ),
        (result) => switch (result) {
          SendPaperPicture200(:final value) => Got(value),
          SendPaperPictureDefault(:final value) => Refused(value),
        },
      );

  Future<Answer<Joining>> send({required String key}) => ask(
    (givenUp) => _joining.sendJoining(idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      SendJoining200(:final value) => Got(value),
      SendJoiningDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Joining>> again({required String key}) => ask(
    (givenUp) => _joining.joinAgain(
      idempotencyKey: key,
      body: const JoiningStart(consentVersion: joiningConsentVersion),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      JoinAgain200(:final value) => Got(value),
      JoinAgainDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> withdraw({required String key}) => ask(
    (givenUp) => _joining.withdrawJoining(idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      WithdrawJoining204() => const Got(null),
      WithdrawJoiningDefault(:final value) => Refused(value),
    },
  );
}
