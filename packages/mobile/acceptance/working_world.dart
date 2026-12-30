// S-018: a captain who works, with a camera and a folder that is really on this computer.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:nawaina_mobile/src/captain/joining/paper_phone.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'captain_world.dart';
import 'joining_world.dart' show PapersPhone, settle, until;

export 'captain_world.dart';
export 'joining_world.dart' show PapersPhone, sayClear, settle, takeParts, until;

class Working {
  Working(this.tester, this.world, this.phone, this.camera, this.folder);
  final WidgetTester tester;
  final CaptainWorld world;
  final CaptainPhone phone;
  final PapersPhone camera;
  final Directory folder;

  /// Every file with a picture in it, wherever the app put it.
  Future<int> picturesOnThePhone() async => (await tester.runAsync(() async {
    var count = 0;
    await for (final file in folder.list(recursive: true)) {
      if (file is! File) continue;
      final head = (await file.readAsBytes()).take(3).toList();
      if (head.length == 3 && head[0] == 0xFF && head[1] == 0xD8) count += 1;
    }
    return count;
  }))!;

  /// The way back at the top of a page.
  Future<void> back() async {
    await tester.tap(find.bySemanticsLabel('رجوع').last);
    await settle(tester, 1100);
  }
}

/// Papers that are good for long, and nothing on its way.
CaptainWorld withPapers() => CaptainWorld()
  ..has('drivingLicence', 400)
  ..has('insurance', 200)
  ..has('identityCard', 900);

/// Opens the app of Ahmad on a phone of 360 × 640, who has seen the page about his phone. With [again] everything
/// that the phone kept is still there.
Future<Working> openWorking(
  WidgetTester tester, {
  CaptainWorld? world,
  Working? again,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  tester.view
    ..physicalSize = const Size(360, 640)
    ..devicePixelRatio = 1;
  tester.platformDispatcher
    ..platformBrightnessTestValue = setting
    ..textScaleFactorTestValue = textSize
    ..accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: still);
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final app =
      again ??
      Working(
        tester,
        world ?? withPapers(),
        CaptainPhone(tester),
        PapersPhone(),
        Directory.systemTemp.createTempSync('nawaina-working-'),
      );
  if (again == null) {
    FlutterSecureStorage.setMockInitialValues({
      'nawaina-signed-in': jsonEncode({'token': 'a-token', ...app.world.me}),
    });
    SharedPreferences.setMockInitialValues({'installed': true, 'nawaina-prepared': true});
    addTearDown(() => app.folder.deleteSync(recursive: true));
  }
  app.phone.listen();
  paperPhone = app.camera;
  mapEngine = TestMap().build;
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
    const MethodChannel('plugins.flutter.io/path_provider'),
    (_) async => app.folder.path,
  );
  final whole = await tester.runAsync(() => nawaina(MobileApp.captain, app.world.client));
  await tester.pumpWidget(whole!);
  addTearDown(() => tester.pumpWidget(const SizedBox()));
  await settle(tester, 1500);
  return app;
}

/// Until these words stand somewhere on the screen.
Future<void> seen(WidgetTester tester, String words) =>
    until(tester, words, () => screen(tester).contains(words));

/// What stands in the field with several lines.
Future<void> write(WidgetTester tester, String words) async {
  await tester.enterText(find.byType(EditableText).last, words);
  await settle(tester, 200);
}
