// S-006 on a phone. What both apps have in common is in packages/mobile/acceptance.
import 'package:nawaina_customer/main.dart' as app;

import '../../../../packages/mobile/acceptance/look.dart';

void main() => lookIn(app.main, app: 'customer');
