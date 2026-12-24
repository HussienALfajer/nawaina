import 'dart:io';

/// Refuses every connection without encryption, a redirect to one included. Android's own rule does
/// not reach Dart: a release build would send `http` without asking anybody.
class EncryptedOnly extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) =>
      super.createHttpClient(context)
        ..connectionFactory = (url, _, _) => url.isScheme('https')
            ? SecureSocket.startConnect(url.host, url.port, context: context)
            : throw UnsupportedError('$url is not encrypted, and only a development build may use it');
}
