import 'package:material_ui/material_ui.dart';

import '../button.dart';
import '../captain/pieces.dart' show InTheMiddle, RoundMark;
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../theme.dart';

/// The last page of an account. Nothing of it is on this phone any more.
class GonePage extends StatelessWidget {
  const GonePage({required this.isCustomer, required this.wasSuspended, required this.onDone, super.key});
  final bool isCustomer;
  final bool wasSuspended;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    return Scaffold(
      backgroundColor: colours.ground,
      body: PaperPage(
        isMiddle: true,
        foot: [Button(text: texts.fine, onPress: onDone)],
        children: [
          InTheMiddle(
            picture: RoundMark(LookIcons.success, ground: colours.goodGround, colour: colours.good),
            title: texts.accountGone,
            text: !isCustomer
                ? texts.goneCaptain
                : wasSuspended
                ? texts.goneSuspended
                : texts.goneCustomer,
          ),
        ],
      ),
    );
  }
}
