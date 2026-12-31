import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import 'app.dart';
import 'customer/phone.dart' show phoneId;
import 'l10n/texts.dart';

const giveUpAfter = Duration(seconds: 15);

/// Where the server is. `pnpm phone` lets the phone reach the server of this computer there.
const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://127.0.0.1:3400');

/// What came of a request. It never throws: every way to fail has a text on the screen.
sealed class Answer<Value> {
  const Answer();
}

class Got<Value> extends Answer<Value> {
  const Got(this.value);
  final Value value;
}

sealed class Failed<Value> extends Answer<Value> {
  const Failed();
}

/// Our server said no, and why.
class Refused<Value> extends Failed<Value> {
  const Refused(this.problem);
  final Problem problem;
}

/// No answer, or one that is not ours, for example from a network that asks for a sign-in.
class NotReachable<Value> extends Failed<Value> {
  const NotReachable();
}

/// The words for a failure that means the same everywhere.
String failureText(Texts texts, Failed<Object?> failed) => switch (failed) {
  NotReachable() => texts.notReachable,
  Refused(:final problem) when problem.code == 'database_unavailable' => texts.databaseDown,
  // On a line of its own, so that the end of the sentence does not cut it in two.
  Refused(:final problem) => texts.unexpected('\n${ltr(problem.requestId)}'),
};

/// Keeps a number or a code from left to right inside the Arabic sentence.
String ltr(String value) => '\u2066$value\u2069';

/// INV-11: one key for one intention. A retry of the same thing carries the same key, because the lost
/// request may have arrived.
class Intention {
  Intention({this.lasts});

  /// After this a press means something new, even when nothing was answered.
  final Duration? lasts;
  final _since = Stopwatch();
  String? _key;
  String? _what;

  String keyFor(String what) {
    final isOver = lasts != null && _since.elapsed > lasts!;
    if (what != _what || isOver) _key = null;
    _what = what;
    if (_key == null) {
      _since
        ..reset()
        ..start();
    }
    return _key ??= const Uuid().v4();
  }

  /// It was answered, so the next press means something new.
  void end() => _key = null;
}

/// Every request of the apps, with the time limit they share.
class Api {
  Api(this.client, this.app) {
    unawaited(phoneId().then((id) => _phoneId = id));
  }

  final http.Client client;
  final MobileApp app;
  late final server = NawainaApi(client, baseUrl: Uri.parse(apiUrl));

  /// Asked at the start, and nobody ever waits for it: a phone that does not say it signs in as well.
  String? _phoneId;

  /// Every request goes through here, so that each has a time limit and none throws.
  Future<Answer<Value>> ask<Result, Value>(
    Future<Result> Function(Future<void> givenUp) send,
    Answer<Value> Function(Result) read, {
    Duration within = giveUpAfter,
  }) async {
    final givenUp = Completer<void>();
    try {
      return read(await send(givenUp.future).timeout(within));
    } catch (_) {
      return NotReachable<Value>();
    } finally {
      // After the time limit nobody waits for the answer any more.
      givenUp.complete();
    }
  }

  static HttpRequestOptions asPerson(String token) =>
      HttpRequestOptions(headers: {'Authorization': 'Bearer $token'});

  Future<Answer<SignInCode>> sendCode(String number, {required String key}) => ask(
    (givenUp) => server.phoneSignIn.createSignInCode(
      idempotencyKey: key,
      abortTrigger: givenUp,
      body: NewSignInCode(
        number: number,
        app: switch (app) {
          MobileApp.customer => NewSignInCodeApp.customer,
          MobileApp.captain => NewSignInCodeApp.captain,
        },
      ),
    ),
    (result) => switch (result) {
      CreateSignInCode201(:final value) => Got(value),
      CreateSignInCodeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<PhoneSession>> enter(String number, String code, {required String key}) => ask(
    (givenUp) => server.phoneSignIn.createPhoneSession(
      idempotencyKey: key,
      abortTrigger: givenUp,
      body: NewPhoneSession(
        number: number,
        app: switch (app) {
          MobileApp.customer => NewPhoneSessionApp.customer,
          MobileApp.captain => NewPhoneSessionApp.captain,
        },
        code: code,
        phoneId: _phoneId,
      ),
    ),
    (result) => switch (result) {
      CreatePhoneSession201(:final value) => Got(value),
      CreatePhoneSessionDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<PhoneSession>> signUp(String token, NewCustomer about, {required String key}) => ask(
    (givenUp) => server.phoneSignIn.createCustomer(
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: asPerson(token),
      body: NewCustomer.fromJson({...about.toJson(), 'phoneId': ?_phoneId}),
    ),
    (result) => switch (result) {
      CreateCustomer201(:final value) => Got(value),
      CreateCustomerDefault(:final value) => Refused(value),
    },
  );

  /// Begins an application, with the token of a number without a captain.
  Future<Answer<PhoneSession>> join(String token, {required String consentVersion, required String key}) =>
      ask(
        (givenUp) => server.joining.startJoining(
          idempotencyKey: key,
          abortTrigger: givenUp,
          options: asPerson(token),
          body: JoiningStart(consentVersion: consentVersion),
        ),
        (result) => switch (result) {
          StartJoining201(:final value) => Got(value),
          StartJoiningDefault(:final value) => Refused(value),
        },
      );

  Future<Answer<Home>> home() => ask(
    (givenUp) => server.home.getHome(abortTrigger: givenUp),
    (result) => switch (result) {
      GetHome200(:final value) => Got(value),
      GetHomeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Me>> me(String token) => ask(
    (givenUp) => server.phoneSignIn.getMe(abortTrigger: givenUp, options: asPerson(token)),
    (result) => switch (result) {
      GetMe200(:final value) => Got(value),
      GetMeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> leave(String token) => ask(
    (givenUp) => server.phoneSignIn.endPhoneSession(
      idempotencyKey: const Uuid().v4(),
      abortTrigger: givenUp,
      options: asPerson(token),
    ),
    (result) => switch (result) {
      EndPhoneSession204() => const Got(null),
      EndPhoneSessionDefault(:final value) => Refused(value),
    },
  );
}

/// Our server cannot answer at the moment. The same request may work a little later.
bool isPassing(Failed<Object?> failed) => switch (failed) {
  NotReachable() => true,
  Refused(:final problem) => problem.status >= 500,
};
