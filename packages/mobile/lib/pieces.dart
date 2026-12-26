/// The page with every piece of the screens in every state (S-007): `pnpm phone pieces`. No app
/// contains it, because neither `main.dart` leads here. The web has the same page in
/// packages/web/pieces.
library;

import 'package:flutter/widgets.dart';

import 'src/look_choice.dart';
import 'src/pieces/page.dart';

export 'src/pieces/page.dart' show PiecesApp;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(PiecesApp(choice: await LookChoice.load()));
}
