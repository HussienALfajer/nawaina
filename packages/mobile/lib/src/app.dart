import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'captain/joining/kept_pictures.dart';
import 'captain/kept.dart';
import 'customer/kept.dart';
import 'encrypted_only.dart';
import 'gate.dart';
import 'l10n/texts.dart';
import 'licences.dart';
import 'look_choice.dart';
import 'personal_shelf.dart';
import 'signed_in.dart';
import 'theme.dart';

enum MobileApp { customer, captain }

Future<void> runNawaina(MobileApp app) async {
  WidgetsFlutterBinding.ensureInitialized();
  if (kReleaseMode) HttpOverrides.global = EncryptedOnly();
  LicenseRegistry.addLicense(_licences);
  runApp(await nawaina(app, http.Client()));
}

/// The app with what this phone keeps. Read before the first picture, so that whoever chose dark never sees a
/// white one, and whoever is signed in never sees the sign-in.
Future<Widget> nawaina(MobileApp app, http.Client client) async {
  final (choice, person, kept) = await (
    LookChoice.load(),
    KeptSignIn.load(),
    switch (app) {
      MobileApp.customer => KeptCustomer.load(),
      MobileApp.captain => KeptCaptain.load(),
    },
  ).wait;
  // Nothing of somebody whose sign-in is gone.
  if (person == null && app == MobileApp.captain) unawaited(KeptPictures.wipeAll());
  return NawainaApp(
    app: app,
    client: client,
    choice: choice,
    person: person,
    kept: person == null ? kept.fresh() : kept,
  );
}

Stream<LicenseEntry> _licences() async* {
  for (final name in ownLicences) {
    yield LicenseEntryWithLineBreaks([
      name,
    ], await rootBundle.loadString('packages/nawaina_mobile/licences/$name.txt'));
  }
}

class NawainaApp extends StatelessWidget {
  const NawainaApp({required this.app, required this.client, this.choice, this.person, this.kept, super.key});

  final MobileApp app;
  final http.Client client;

  /// Who is signed in on this phone.
  final SignedIn? person;

  /// What this phone knows of the person without internet.
  final Kept? kept;

  /// Light, dark, or as the phone is set. Without it the phone decides.
  final LookChoice? choice;

  @override
  Widget build(BuildContext context) => NawainaLook(
    choice: choice,
    onGenerateTitle: (context) => switch (app) {
      MobileApp.customer => Texts.of(context).customer,
      MobileApp.captain => Texts.of(context).captain,
    },
    home: Gate(
      app: app,
      client: client,
      person: person,
      kept:
          kept ??
          switch (app) {
            MobileApp.customer => KeptCustomer.empty(),
            MobileApp.captain => KeptCaptain.empty(),
          },
      look: choice,
    ),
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
    builder: (context, screen) => AnnotatedRegion(
      value: systemBarsOf(context),
      // The most that Android offers. An iPhone goes to three times, where a word alone fills a line.
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 2,
        child: Builder(
          builder: (context) {
            // «Reduce motion» of an iPhone is a setting of its own there. Here both mean the same.
            final phone = MediaQuery.of(context);
            return MediaQuery(
              data: phone.copyWith(disableAnimations: phone.disableAnimations || phone.reduceMotion),
              child: screen!,
            );
          },
        ),
      ),
    ),
    home: home,
  );
}
