import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'connection_check.dart';
import 'encrypted_only.dart';
import 'l10n/texts.dart';

enum MobileApp { customer, captain }

void runNawaina(MobileApp app) {
  if (kReleaseMode) HttpOverrides.global = EncryptedOnly();
  runApp(NawainaApp(app: app, client: http.Client()));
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
    home: ConnectionCheckScreen(app: app, client: client),
  );
}
