// S-015: the voice of the way. Which sentence is said when, and that nothing speaks without a chosen voice. That it
// lowers other sound and is silent in a call is the work of the phone: see the slice.
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';

import 'captain_world.dart';
import 'navigation_world.dart';

void main() {
  setUpAll(loadFont);

  /// Whoever gives the app a voice names its folder and the parts of the sentences that were recorded.
  final voice = WayVoice(
    folder: 'voices/test',
    parts: {
      ...{
        'in-200',
        'in-100',
        'now',
        'right',
        'left',
        'slight-right',
        'slight-left',
        'fork-right',
        'fork-left',
      },
      ...{'u-turn', for (var exit = 1; exit <= 6; exit += 1) 'roundabout-$exit'},
      ...{'then-right', 'then-left', 'then-slight-right', 'then-slight-left', 'then-fork-right'},
      ...{'then-fork-left', 'near-mosque', 'to-customer', 'to-destination', 'new-way', 'try'},
      ...{'at-customer', 'at-destination', 'go-on', 'back-to-way'},
    },
  );
  tearDown(() => chosenVoice = null);

  /// The recorded drive, and what was said after how many metres.
  Future<List<({double metres, List<String> parts})>> hear(
    WidgetTester tester, {
    String? choice,
    double from = 0,
  }) async {
    chosenVoice = voice;
    final phone = CaptainPhone(tester);
    final heard = HeardVoice(tester, phone);
    final app = await atTheStart(tester);
    heard.listen();
    if (choice != null) {
      await close(tester);
      // Chosen before the ride, on the page of the account.
      final before = app.world.ride;
      app.world.ride = null;
      await open(tester, world: app.world, phone: app.phone, again: true);
      await wait(tester, 4000);
      heard.listen();
      await press(tester, 'أوقف العمل');
      await press(tester, 'حسابي');
      await press(tester, 'صوت الطريق');
      await press(tester, choice);
      app.world
        ..ride = before
        ..atWork = true;
      await close(tester);
      await open(tester, world: app.world, phone: app.phone, again: true);
      heard.listen();
    }
    heard.said.clear();
    final said = <({double metres, List<String> parts})>[];
    for (final (:at, :accuracy, :metres) in drive.skip(secondAt(from))) {
      await second(tester, app, at, accuracy: accuracy);
      said.addAll([for (final parts in heard.said) (metres: metres, parts: parts)]);
      heard.said.clear();
    }
    return said;
  }

  List<String> atTurns(List<({double metres, List<String> parts})> said) => [
    for (final (metres: _, :parts) in said)
      if (parts.first == 'now')
        for (final part in parts.skip(1))
          if (!part.startsWith('near-')) part.replaceFirst('then-', ''),
  ];

  testWidgets('AC-8 each turn is said before it and at it, once', (tester) async {
    final said = await hear(tester);
    // The first turn stands where the car starts.
    final expected = [for (final turn in way.told.skip(1)) turn.part];
    final told = atTurns(said);
    expect(told.length - expected.length, inInclusiveRange(0, 1), reason: '$said');
    expect(told.sublist(told.length - expected.length), expected, reason: '$said');
    for (final (:metres, :parts) in said) {
      if (parts.first == 'now') {
        final turn = way.told[indexAt(metres)];
        expect(turn.at - metres, inInclusiveRange(-1, 80), reason: '$parts after $metres m');
      }
      if (parts.first == 'in-200' || parts.first == 'in-100') {
        final turn = way.told[indexAt(metres)];
        expect(parts[1], turn.part);
        final far = parts.first == 'in-200' ? 200 : 100;
        expect(turn.at - metres, inInclusiveRange(far - 30, far + 30), reason: '$parts after $metres m');
      }
    }
    // Wherever there is time for it, a turn is said before it too.
    final before = [
      for (final (metres: _, :parts) in said)
        if (parts.first.startsWith('in-')) parts[1],
    ];
    for (final (index, turn) in way.told.indexed.skip(1)) {
      if (turn.at - way.told[index - 1].until > 300) expect(before, contains(turn.part));
    }
  }, timeout: const Timeout(Duration(minutes: 4)));

  testWidgets('AC-8 «عند المنعطف فقط» says nothing before it', (tester) async {
    final said = await hear(tester, choice: 'عند المنعطف فقط', from: 3100);
    expect(said.where((one) => one.parts.first.startsWith('in-')), isEmpty, reason: '$said');
    expect(atTurns(said), isNotEmpty);
  }, timeout: const Timeout(Duration(minutes: 4)));

  testWidgets('AC-8 «بلا صوت» says nothing at all', (tester) async {
    expect(await hear(tester, choice: 'بلا صوت', from: 3100), isEmpty);
  });

  testWidgets('AC-8 without a chosen voice there is no setting, and nothing speaks', (tester) async {
    final handle = tester.ensureSemantics();
    final phone = CaptainPhone(tester);
    final app = await atTheStart(tester);
    final heard = HeardVoice(tester, phone)..listen();
    for (final (:at, :accuracy, metres: _) in drive.take(60)) {
      await second(tester, app, at, accuracy: accuracy);
    }
    expect(heard.said, isEmpty);
    expect(button('أسكت صوت الطريق'), findsNothing);
    await close(tester);
    app.world.ride = null;
    app.world.atWork = false;
    await open(tester, world: app.world, phone: app.phone);
    await press(tester, 'حسابي');
    expect(screen(tester), isNot(contains('صوت الطريق')));
    handle.dispose();
  });

  testWidgets('AC-8 with internet nobody is called back to the way that a new one replaces', (tester) async {
    chosenVoice = voice;
    final phone = CaptainPhone(tester);
    final app = await atTheStart(tester);
    final heard = HeardVoice(tester, phone)..listen();
    await second(tester, app, way.placeAt(asideMetres - 20));
    await second(tester, app, way.placeAt(asideMetres));
    for (var passed = 0; passed < 9; passed += 1) {
      await second(tester, app, asideAt);
    }
    // And once more, beside the new one.
    await driveOn(tester, app, newWay, 0, 100);
    for (var passed = 0; passed < 9; passed += 1) {
      await second(tester, app, newWay.placeAt(110.0 + passed * 10, beside: 90));
    }
    expect(heard.said.where((parts) => parts.contains('new-way')), hasLength(greaterThan(1)));
    expect(heard.said.where((parts) => parts.contains('back-to-way')), isEmpty);
  });

  testWidgets('AC-9 the three choices are there, and the last one stays after a restart', (tester) async {
    chosenVoice = voice;
    final app = await open(tester);
    await press(tester, 'حسابي');
    await press(tester, 'صوت الطريق');
    for (final words in [
      'كل التعليمات',
      'قبل المنعطف بمسافة، ثم عنده',
      'عند المنعطف فقط',
      'لمن يعرف المدينة',
      'بلا صوت',
      'تبقى الإشارات على الشاشة',
      'جرّب الصوت',
    ]) {
      expect(screen(tester), contains(words));
    }
    await press(tester, 'بلا صوت');
    await close(tester);
    await open(tester, world: app.world, phone: app.phone, again: true);
    await press(tester, 'حسابي');
    expect(screen(tester), contains('بلا صوت'));
  });
}
