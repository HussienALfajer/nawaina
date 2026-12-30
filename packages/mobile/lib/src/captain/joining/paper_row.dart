import 'package:material_ui/material_ui.dart';

import '../../customer/pieces.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../noon.dart';
import '../../pressable.dart';
import '../../theme.dart';
import 'paper_now.dart';
import 'paper_picture.dart';

/// What the row says below the name of the paper.
///
/// [recordMonths] is how old a criminal record may be, where one is asked for.
String saysOf(Texts texts, PaperNow paper, {int recordMonths = 0}) => switch (paper.look) {
  PaperLook.missing => paper.kind.hint(texts, recordMonths: recordMonths),
  PaperLook.begun => texts.paperLacks(paper.kind.parts(texts)[paper.lacks.first - 1]),
  PaperLook.sending => texts.paperSending,
  PaperLook.waits => texts.paperWaits,
  PaperLook.failed => texts.paperFailed,
  PaperLook.arrived => texts.paperArrived,
  PaperLook.accepted => texts.paperAccepted,
  PaperLook.sentBack => paper.reason ?? texts.needAnotherPicture,
  PaperLook.toBring => texts.paperToBring,
};

/// A paper to photograph, and how far it is.
class PaperRow extends StatelessWidget {
  const PaperRow(this.paper, {required this.says, required this.onPress, super.key});
  final PaperNow paper;
  final String says;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final title = paper.kind.title(texts);
    final isHere = switch (paper.look) {
      PaperLook.missing || PaperLook.begun || PaperLook.toBring || PaperLook.sentBack => false,
      _ => true,
    };
    Widget mark(LookShape icon, Color colour) => Pops(child: LookIcon(icon, colour: colour, line: 2.5));
    return Pressable(
      label: '$title${texts.comma}$says',
      // Its own picture is on the way, and nobody can say yet whether it is there. An accepted one stands.
      onPress: paper.look == PaperLook.sending || paper.look == PaperLook.accepted ? null : onPress,
      isWide: true,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.row),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 9),
        child: Row(
          spacing: LookSpace.close,
          children: [
            if (isHere)
              Pops(child: PaperPicture(paper.kind.shape))
            else
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                margin: const EdgeInsets.symmetric(horizontal: 1),
                decoration: BoxDecoration(
                  color: colours.ground,
                  borderRadius: const BorderRadius.all(LookCorner.tile),
                ),
                child: LookIcon(paper.kind.icon, colour: colours.ink),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(
                    says,
                    style: LookType.small.copyWith(
                      color: paper.look == PaperLook.failed || paper.look == PaperLook.sentBack
                          ? colours.bad
                          : colours.soft,
                    ),
                  ),
                ],
              ),
            ),
            KeyedSubtree(
              key: ValueKey(paper.look),
              child: switch (paper.look) {
                PaperLook.sending => const SizedBox.square(
                  dimension: 34,
                  child: Center(child: FillingNoon()),
                ),
                PaperLook.waits => mark(LookIcons.offline, colours.warn),
                PaperLook.failed => mark(LookIcons.warning, colours.bad),
                PaperLook.arrived || PaperLook.accepted => mark(LookIcons.check, colours.good),
                PaperLook.toBring => mark(LookIcons.time, colours.warn),
                _ => const Onward(),
              },
            ),
          ],
        ),
      ),
    );
  }
}
