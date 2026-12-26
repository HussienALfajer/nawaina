// S-009 on a phone. What both apps have in common is in packages/mobile/acceptance.
import 'package:nawaina_captain/main.dart' as app;

import '../../../../packages/mobile/acceptance/sign_in.dart';

void main() => signInOn(app.main, app: 'captain');
