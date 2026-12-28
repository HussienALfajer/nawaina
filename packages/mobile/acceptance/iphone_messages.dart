import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// iOS lets only a person allow the messages of an app, and here nobody holds the phone. Everything else that it
/// says about itself stays as it is.
void allowMessages(TestDefaultBinaryMessenger messenger) {
  const name = 'nawaina/work';
  const codec = StandardMethodCodec();
  messenger.setMockMessageHandler(name, (message) async {
    final answer = await messenger.delegate.send(name, message);
    final isAsked = const ['check', 'ask'].contains(codec.decodeMethodCall(message).method);
    if (!isAsked || answer == null) return answer;
    final allowed = codec.decodeEnvelope(answer) as Map<Object?, Object?>;
    return codec.encodeSuccessEnvelope({...allowed, 'notifications': true});
  });
}
