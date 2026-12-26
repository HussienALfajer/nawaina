/// The page with every piece of the screens in every state (S-007): `pnpm phone pieces`. No app
/// contains it: what is in `test` cannot be reached from their code. The web has the same page in
/// packages/web/pieces.
library;

import 'package:flutter/widgets.dart';

import 'package:nawaina_mobile/src/look_choice.dart';

import 'page.dart';

export 'page.dart' show PiecesApp;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(PiecesApp(choice: await LookChoice.load()));
}
