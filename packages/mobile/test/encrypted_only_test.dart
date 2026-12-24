import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/encrypted_only.dart';

void main() {
  test('without encryption nothing is even connected, while https goes on to the handshake', () async {
    var connections = 0;
    final server = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((socket) {
      connections += 1;
      socket.destroy();
    });
    addTearDown(server.close);
    final client = EncryptedOnly().createHttpClient(null);

    await expectLater(
      () => client.getUrl(Uri.parse('http://127.0.0.1:${server.port}')),
      throwsUnsupportedError,
    );
    expect(connections, 0);

    // The server above speaks no TLS. That it was asked shows that only http is refused.
    await expectLater(
      client.getUrl(Uri.parse('https://127.0.0.1:${server.port}')),
      throwsA(isA<IOException>()),
    );
    expect(connections, 1);
  });
}
