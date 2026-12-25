import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'connection_check.dart';
import 'encrypted_only.dart';
import 'l10n/texts.dart';
import 'theme.dart';

enum MobileApp { customer, captain }

void runNawaina(MobileApp app) {
  if (kReleaseMode) HttpOverrides.global = EncryptedOnly();
  LicenseRegistry.addLicense(_licences);
  runApp(NawainaApp(app: app, client: http.Client()));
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
  const NawainaApp({required this.app, required this.client, super.key});

  final MobileApp app;
  final http.Client client;

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    onGenerateTitle: (context) => switch (app) {
      MobileApp.customer => Texts.of(context).customer,
      MobileApp.captain => Texts.of(context).captain,
    },
    localizationsDelegates: Texts.localizationsDelegates,
    // Arabic is the only language, so a phone set to another one shows it too, right to left.
    supportedLocales: Texts.supportedLocales,
    // The setting of the phone decides.
    theme: themeOf(Brightness.light),
    darkTheme: themeOf(Brightness.dark),
    themeAnimationStyle: AnimationStyle.noAnimation,
    builder: (context, screen) => AnnotatedRegion(value: systemBarsOf(context), child: screen!),
    home: ConnectionCheckScreen(app: app, client: client),
  );
}
