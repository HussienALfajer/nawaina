import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:nawaina_api_client/nawaina_api_client.dart';

import 'app.dart';

const slowAfter = Duration(seconds: 3);
const giveUpAfter = Duration(seconds: 15);

/// Where the server is. `pnpm phone` lets the phone reach the server of this computer there.
const _apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://127.0.0.1:3400');

sealed class Outcome {
  const Outcome();
}

class Saved extends Outcome {
  const Saved(this.number, this.receivedAt);
  final int number;
  final DateTime receivedAt;
}

class NotReachable extends Outcome {
  const NotReachable();
}

class DatabaseDown extends Outcome {
  const DatabaseDown();
}

class Unexpected extends Outcome {
  const Unexpected(this.code);
  final String code;
}

/// Sends one connection check. Never throws: every way to fail has a text on the screen.
Future<Outcome> checkConnection(http.Client client, MobileApp app, String key) async {
  final givenUp = Completer<void>();
  try {
    final result = await NawainaApi(client, baseUrl: Uri.parse(_apiUrl)).connectionChecks
        .createConnectionCheck(
          idempotencyKey: key,
          abortTrigger: givenUp.future,
          body: NewConnectionCheck(
            app: switch (app) {
              MobileApp.customer => NewConnectionCheckApp.customer,
              MobileApp.captain => NewConnectionCheckApp.captain,
            },
          ),
        )
        .timeout(giveUpAfter);
    return switch (result) {
      CreateConnectionCheck200(:final value) ||
      CreateConnectionCheck201(:final value) => Saved(value.number, value.receivedAt),
      CreateConnectionCheckDefault(:final value) when value.code == 'database_unavailable' =>
        const DatabaseDown(),
      CreateConnectionCheckDefault(:final value) => Unexpected(value.requestId),
    };
  } catch (_) {
    // Only our server answers in the shape of the contract. No answer, or one that cannot be read,
    // is something between us and it, for example a network that asks for a sign-in.
    return const NotReachable();
  } finally {
    // After the time limit nobody waits for the answer any more.
    givenUp.complete();
  }
}
