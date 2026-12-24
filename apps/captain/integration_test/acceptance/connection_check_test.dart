// S-003: the whole flow on a phone. What both apps have in common is in packages/mobile/acceptance.
import 'package:nawaina_captain/main.dart' as app;

import '../../../../packages/mobile/acceptance/connection_check.dart';

void main() => connectionCheckIn(app.main, app: 'captain', name: 'نوينا كابتن');
