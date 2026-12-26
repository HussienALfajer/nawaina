import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'connection_check.dart';
import 'encrypted_only.dart';
import 'l10n/texts.dart';
import 'look_choice.dart';
import 'theme.dart';

enum MobileApp { customer, captain }

Future<void> runNawaina(MobileApp app) async {
  WidgetsFlutterBinding.ensureInitialized();
  if (kReleaseMode) HttpOverrides.global = EncryptedOnly();
  LicenseRegistry.addLicense(_licences);
  // Before the first picture, so that whoever chose dark never sees a white one.
  final choice = await LookChoice.load();
  runApp(NawainaApp(app: app, client: http.Client(), choice: choice));
}

/// The font and the icons ask that these go where their files go. The list of licences that Flutter
/// builds holds only those of the packages.
Stream<LicenseEntry> _licences() async* {
  for (final name in ['Alexandria', 'Solar']) {
    yield LicenseEntryWithLineBreaks([
      name,
    ], await rootBundle.loadString('packages/nawaina_mobile/licences/$name.txt'));
  }
}

class NawainaApp extends StatelessWidget {
  const NawainaApp({required this.app, required this.client, this.choice, super.key});

  final MobileApp app;
  final http.Client client;

  /// Light, dark, or as the phone is set. Without it the phone decides.
  final LookChoice? choice;

  @override
  Widget build(BuildContext context) => NawainaLook(
    choice: choice,
    onGenerateTitle: (context) => switch (app) {
      MobileApp.customer => Texts.of(context).customer,
      MobileApp.captain => Texts.of(context).captain,
    },
    home: ConnectionCheckScreen(app: app, client: client),
  );
}

/// What each app of Nawaina wears: its language and its look, by day and by night.
class NawainaLook extends StatelessWidget {
  const NawainaLook({required this.onGenerateTitle, required this.home, this.choice, super.key});

  final LookChoice? choice;
  final GenerateAppTitle onGenerateTitle;
  final Widget home;

  @override
  Widget build(BuildContext context) => switch (choice) {
    null => _app(ThemeMode.system),
    final choice => ValueListenableBuilder(
      valueListenable: choice,
      builder: (context, look, _) => _app(look),
    ),
  };

  Widget _app(ThemeMode look) => MaterialApp(
    debugShowCheckedModeBanner: false,
    onGenerateTitle: onGenerateTitle,
    localizationsDelegates: Texts.localizationsDelegates,
    // Arabic is the only language, so a phone set to another one shows it too, right to left.
    supportedLocales: Texts.supportedLocales,
    themeMode: look,
    theme: themeOf(Brightness.light),
    darkTheme: themeOf(Brightness.dark),
    themeAnimationStyle: AnimationStyle.noAnimation,
    builder: (context, screen) => AnnotatedRegion(value: systemBarsOf(context), child: screen!),
    home: home,
  );
}
