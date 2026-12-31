// S-024: how a message lands and how stars turn, one frame after the other. See films_customer_test.dart.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show atWork, onTheWay;
import 'customer_world.dart';
import 'films_customer_test.dart' show sees;
import 'pictures.dart';
import 'writing_test.dart' show back, onRide, sendButton, writes;
import 'writing_world.dart';

void main() {
  setUpAll(loadFont);

  testWidgets('film: writing on a ride', (tester) async {
    final world = await onRide(tester);
    world.says('أنا عند باب المسجد');
    await film(tester, 'writing: a message comes', (_) async {}, begins: () => sees('أنا عند باب المسجد'));
    await film(tester, 'writing: the conversation opens', (frame) => finger(tester, frame, shows('رد')));
    await wait(tester, 600);
    await tester.enterText(find.byType(EditableText).last, 'أنا قادم إليك');
    await wait(tester, 400);
    await film(tester, 'writing: mine lands', (frame) => finger(tester, frame, sendButton));
    world.says('السيارة صفراء');
    await film(tester, 'writing: the answer lands', (_) async {}, begins: () => sees('السيارة صفراء'));
    await film(
      tester,
      'writing: the conversation closes',
      (frame) => finger(tester, frame, find.bySemanticsLabel('رجوع').last),
    );
  });

  testWidgets('film: writing to a captain', (tester) async {
    final world = CaptainWriting();
    await onTheWay(tester, world: world);
    world.says('أنا عند الباب الثاني');
    await film(
      tester,
      'writing: a message on the drive',
      (_) async {},
      begins: () => sees('أنا عند الباب الثاني'),
    );
    await film(tester, 'writing: the captain answers', (frame) => finger(tester, frame, shows('رد')));
  });

  testWidgets('film: writing to the team', (tester) async {
    final world = CaptainWriting();
    await atWork(tester, world: world);
    await press(tester, 'المساعدة');
    await film(
      tester,
      'writing: the page of the team',
      (frame) => finger(tester, frame, shows('اكتب لفريق نوينا')),
    );
    await writes(tester, 'لا تصلني طلبات');
    await back(tester);
    await press(tester, 'العمل');
    final semantics = tester.ensureSemantics();
    await wait(tester, 6000);
    world.answers('جرّب الآن');
    // It is asked for every ten seconds.
    await wait(tester, 4000);
    await film(
      tester,
      'writing: the dot on the bar',
      (_) async {},
      begins: () => says(tester, 'وصلك جواب من فريق نوينا'),
      every: 2,
    );
    semantics.dispose();
  });

  testWidgets('film: writing, and stars', (tester) async {
    final world = await onRide(tester, isRiding: true);
    world.finish();
    await film(
      tester,
      'rating: the question comes',
      (_) async {},
      begins: () => sees('نوينا…') || sees('نوينا… ووصلنا'),
      lasts: const Duration(milliseconds: 3400),
      every: 4,
    );
    Finder star(int number) => find.bySemanticsLabel(RegExp('^$number من 5')).last;
    await film(
      tester,
      'rating: five stars',
      (frame) => finger(tester, frame, star(5)),
      lasts: const Duration(milliseconds: 1100),
      every: 2,
    );
    await film(tester, 'rating: only two', (frame) => finger(tester, frame, star(2)), every: 2);
    await reveal(tester, shows('تأخر'));
    await film(tester, 'rating: a word', (frame) => finger(tester, frame, shows('تأخر')));
    await film(tester, 'rating: sent', (frame) => finger(tester, frame, shows('أرسل التقييم')), every: 2);
  });
}
