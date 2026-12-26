// S-003 AC-9, ADR-0005 point 2: an installed app meets answers from a newer server.
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:test/test.dart';

NawainaApi _answering(int status, Map<String, Object> body) => NawainaApi(
  MockClient(
    (_) async => http.Response.bytes(
      utf8.encode(
        jsonEncode({
          ...body,
          'aFieldFromTheFuture': {
            'nested': [1, 2, 3],
          },
        }),
      ),
      status,
      headers: {'content-type': 'application/json'},
    ),
  ),
  baseUrl: Uri.parse('https://nawaina.test'),
);

void main() {
  test('AC-9 an unknown field still gives the person', () async {
    final api = _answering(200, {'firstName': 'خالد', 'lastName': 'الحسن', 'number': '+963944000123'});
    final person = switch (await api.phoneSignIn.getMe(authorization: 'Bearer x')) {
      GetMe200(:final value) => value,
      GetMeDefault(:final value) => fail('refused with ${value.code}'),
    };
    expect(person.firstName, 'خالد');
  });

  test('AC-9 an unknown code of a refusal still gives the code and the number of the request', () async {
    final api = _answering(429, {
      'type': 'about:blank',
      'title': 'later',
      'status': 429,
      'code': 'a-code-from-the-future',
      'requestId': 'abc',
    });
    final result = await api.phoneSignIn.createSignInCode(
      idempotencyKey: '01981111-2222-4333-8444-555555555555',
      body: const NewSignInCode(number: '+963944000123', app: NewSignInCodeApp.customer),
    );
    final problem = switch (result) {
      CreateSignInCodeDefault(:final value) => value,
      _ => fail('taken for a success'),
    };
    expect((problem.code, problem.requestId), ('a-code-from-the-future', 'abc'));
  });
}
