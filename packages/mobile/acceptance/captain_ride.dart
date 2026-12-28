// S-014 on a phone: a captain goes to work, takes the order of an invented customer from the real server, drives with
// the places that the phone finds, and loses the line on the way. `pnpm check:phone` starts it. The locked phone is
// in acceptance/phone/captain-rings.test.mjs.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _control = String.fromEnvironment('CONTROL_URL');

Future<Map<String, dynamic>> _ask(String what, [Map<String, Object> how = const {}]) async {
  final client = HttpClient();
  try {
    final request = await client.postUrl(Uri.parse('$_control/$what'));
    request.write(jsonEncode(how));
    final response = await request.close();
    final answer = await response.transform(utf8.decoder).join();
    if (response.statusCode != 200) fail('$what: $answer');
    return jsonDecode(answer) as Map<String, dynamic>;
  } finally {
    client.close();
  }
}

String _plain(String text) =>
    text.replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '').replaceAll('\u00a0', ' ');
String _screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => _plain(paragraph.text.toPlainText()).replaceAll('\n', ' '))
    .join('\n');
Finder _text(String text) => find.byWidgetPredicate(
  (widget) => widget is RichText && _plain(widget.text.toPlainText()).replaceAll('\n', ' ') == text,
);

Future<void> _until(WidgetTester tester, String what, bool Function() holds, {int seconds = 20}) async {
  final clock = Stopwatch()..start();
  while (!holds()) {
    if (clock.elapsed > Duration(seconds: seconds)) {
      await _ask('screenshot', {'name': 'captain-ride-failed'});
      fail('$what did not come within $seconds s. On the screen:\n${_screen(tester)}');
    }
    await tester.pump(const Duration(milliseconds: 50));
  }
}

Future<void> _shows(WidgetTester tester, String text, {int seconds = 20}) =>
    _until(tester, '«$text»', () => _screen(tester).contains(text), seconds: seconds);

Future<void> _press(WidgetTester tester, String button) async {
  final clock = Stopwatch()..start();
  Offset? before;
  while (true) {
    await _until(tester, '«$button»', () => _text(button).evaluate().isNotEmpty);
    await tester.ensureVisible(_text(button).last);
    await tester.pump(const Duration(milliseconds: 120));
    final place = _text(button).hitTestable();
    final here = place.evaluate().isEmpty ? null : tester.getCenter(place.last);
    if (here != null && here == before) break;
    before = here;
    if (clock.elapsed > const Duration(seconds: 20)) {
      fail('«$button» could not be pressed. On the screen:\n${_screen(tester)}');
    }
  }
  await tester.tapAt(before!);
  await tester.pump(const Duration(milliseconds: 700));
}

Future<void> _type(WidgetTester tester, String digits) async {
  for (final digit in digits.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 60));
  }
}

/// iOS lets only a person allow the messages of an app, and here nobody holds the phone. Everything else that it
/// says about itself stays as it is.
void _allowMessages(TestDefaultBinaryMessenger messenger) {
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

void captainRideOn(void Function() main) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  if (Platform.isIOS) _allowMessages(binding.defaultBinaryMessenger);
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
    await _ask('allow-everything');
  }

  setUpAll(() => _ask('open-city'));
  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  /// Opens the app as after a restart.
  Future<void> open(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    main();
    await tester.pump(const Duration(milliseconds: 500));
  }

  bool has(String text) => _text(text).evaluate().isNotEmpty;

  /// A captain at work at the market, and a customer who is about to order.
  Future<void> work(WidgetTester tester) async {
    await _ask('stand-at', {'where': 'market'});
    await open(tester);
    await _until(
      tester,
      'the first page',
      () => ['اكتب رقمك أولًا', 'هاتفي جاهز', 'حسابي'].any(has),
      seconds: 30,
    );
    if (!has('اكتب رقمك أولًا')) {
      if (has('هاتفي جاهز')) await _press(tester, 'هاتفي جاهز');
      if (has('أوقف العمل')) await _press(tester, 'أوقف العمل');
      await _press(tester, 'حسابي');
      await _press(tester, 'تسجيل الخروج');
      await _until(tester, 'the question', () => _text('تسجيل الخروج').evaluate().length == 2);
      await _press(tester, 'تسجيل الخروج');
      await _until(tester, 'the number', () => has('اكتب رقمك أولًا'));
    }
    await _ask('customer-orders');
    final number = (await _ask('new-captain'))['number'] as String;
    await tester.enterText(find.byType(EditableText).first, number.replaceFirst('+963', '0'));
    await tester.pump(const Duration(milliseconds: 500));
    await _press(tester, 'أرسل الرمز');
    await _shows(tester, 'اكتب الرمز');
    await tester.pump(const Duration(milliseconds: 800));
    await _type(tester, (await _ask('code', {'number': number}))['code'] as String);
    await tester.pump(const Duration(seconds: 3));
    // The phone is made ready once, whoever signs in on it afterwards.
    await _until(tester, 'the work', () => ['هاتفي جاهز', 'ابدأ العمل'].any(has));
    if (has('هاتفي جاهز')) await _press(tester, 'هاتفي جاهز');
    await _press(tester, 'ابدأ العمل');
    await _shows(tester, 'تنتظر الطلب التالي');
    await _ask('stand-at', {'where': 'market'});
  }

  Future<void> accept(WidgetTester tester) async {
    await _ask('customer-pulls');
    await _shows(tester, 'طلب جديد', seconds: 6);
    await tester.pump(const Duration(seconds: 1));
    await _ask('screenshot', {'name': 'captain-offer'});
    await _press(tester, 'أقبل الرحلة');
    await _shows(tester, 'ينتظرك عند');
    await _ask('stand-at', {'where': 'pickup'});
    await _until(tester, '«وصلت»', () => has('وصلت'));
    await _ask('screenshot', {'name': 'captain-go'});
  }

  testWidgets('AC-1 to AC-4 from the start of work to the cash, on the real map', (tester) async {
    await work(tester);
    await _ask('screenshot', {'name': 'captain-idle'});
    await accept(tester);
    await _press(tester, 'وصلت');
    await _shows(tester, 'اطلب الرمز من ليلى');
    final code = (await _ask('customer-says-code'))['code'] as String;
    await _type(tester, '${(int.parse(code[0]) + 1) % 10}${code.substring(1)}');
    await _shows(tester, 'ليس هذا الرمز');
    await tester.pump(const Duration(seconds: 1));
    await _type(tester, code);
    await _shows(tester, 'توقفنا قبل الوجهة');
    await tester.pump(const Duration(seconds: 2));
    await _ask('screenshot', {'name': 'captain-riding'});
    await _ask('stand-at', {'where': 'destination'});
    await _press(tester, 'وصلنا');
    await _shows(tester, 'استلم من ليلى');
    final button = RegExp(r'^استلمت [\d,]+ ل\.س$', multiLine: true).firstMatch(_screen(tester))!.group(0)!;
    await _press(tester, button);
    await _shows(tester, 'اكتملت الرحلة');
    await tester.pump(const Duration(seconds: 3));
    await _ask('screenshot', {'name': 'captain-end'});
    final seen = await _ask('customer-sees');
    expect(seen['state'], 'completed');
    expect((seen['receipt'] as Map)['received'], (seen['receipt'] as Map)['price']);
    await _press(tester, 'أكمل العمل');
    await _shows(tester, 'تنتظر الطلب التالي');
  });

  testWidgets('AC-5 AC-6 a ride without internet: a wrong code, a restart, and all of it arrives', (
    tester,
  ) async {
    await work(tester);
    await accept(tester);
    final code = (await _ask('customer-says-code'))['code'] as String;
    await _ask('cut');
    await _press(tester, 'وصلت');
    await _shows(tester, 'اكتب الرمز وانطلق', seconds: 25);
    await _type(tester, code);
    await _shows(tester, 'توقفنا قبل الوجهة', seconds: 25);
    await open(tester);
    await _shows(tester, 'توقفنا قبل الوجهة', seconds: 30);
    await _ask('stand-at', {'where': 'destination'});
    await _press(tester, 'وصلنا');
    await _shows(tester, 'استلم من ليلى');
    final button = RegExp(r'^استلمت [\d,]+ ل\.س$', multiLine: true).firstMatch(_screen(tester))!.group(0)!;
    await _press(tester, button);
    await _shows(tester, 'اكتملت الرحلة', seconds: 25);
    expect((await _ask('customer-sees'))['state'], 'accepted');
    // Longer than the server takes for a moment without a line.
    await tester.pump(const Duration(seconds: 15));
    await _ask('reset');
    final clock = Stopwatch()..start();
    Map<String, dynamic> seen;
    do {
      await tester.pump(const Duration(seconds: 1));
      seen = await _ask('customer-sees');
    } while (seen['state'] != 'completed' && clock.elapsed < const Duration(seconds: 40));
    expect(seen['state'], 'completed');
    expect(seen['steps'], ['searching', 'accepted', 'arrived', 'in_progress', 'completed']);
  });

  testWidgets('AC-7 the customer cancels on the way', (tester) async {
    await work(tester);
    await accept(tester);
    await _press(tester, 'لا أستطيع الوصول');
    await _ask('customer-cancels');
    await _shows(tester, 'ألغى ليلى الرحلة', seconds: 4);
    await _press(tester, 'أكمل العمل');
    await _shows(tester, 'تنتظر الطلب التالي');
  });
}
