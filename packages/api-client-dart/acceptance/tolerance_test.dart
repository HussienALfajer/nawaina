// S-003 AC-9, ADR-0005 point 2: an installed app meets answers from a newer server.
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:test/test.dart';

void main() {
  for (final status in [200, 201]) {
    test('AC-9 with $status an unknown field and an unknown app value still give the number', () async {
      final answer = {
        'id': '01981111-2222-7333-8444-555555555555',
        'number': 12,
        'app': 'an-app-from-the-future',
        'receivedAt': '2026-12-24T11:05:00.000Z',
        'aFieldFromTheFuture': {
          'nested': [1, 2, 3],
        },
      };
      final server = MockClient(
        (_) async => http.Response(jsonEncode(answer), status, headers: {'content-type': 'application/json'}),
      );
      final result = await NawainaApi(server, baseUrl: Uri.parse('https://nawaina.test')).connectionChecks
          .createConnectionCheck(
            idempotencyKey: '01981111-2222-4333-8444-555555555555',
            body: const NewConnectionCheck(app: NewConnectionCheckApp.customer),
          );
      final saved = switch (result) {
        CreateConnectionCheck200(:final value) || CreateConnectionCheck201(:final value) => value,
        CreateConnectionCheckDefault(:final value) => fail('refused with ${value.code}'),
      };
      expect(saved.number, 12);
    });
  }
}
