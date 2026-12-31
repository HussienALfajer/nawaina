import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import 'ride_talk.dart';

/// Something that was written on this ride never arrived, and its conversation is not in front any more. Nothing, when
/// all of it did.
class LostNotice extends StatelessWidget {
  const LostNotice(this.talk, {this.waitsFor, super.key});
  final RideTalk talk;

  /// The other one, on a page after which nobody comes back to what still waits.
  final String? waitsFor;

  /// Whether it has something to say. Without it, a list of a page would keep a gap for it.
  static bool isDue(RideTalk talk, {bool alsoWaiting = false}) =>
      talk.lost != null || alsoWaiting && talk.waiting != null;

  static String _short(String text) {
    final words = text.replaceAll('\n', ' ').characters;
    // Enough to know which one it was.
    return words.length > 60 ? '${words.take(60)}…' : '$words';
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final said = switch ((talk.lost, talk.waiting, waitsFor)) {
      ((:final count, :final text, :final name), _, _) => texts.messageLost(count, name, _short(text)),
      (_, final waiting?, final name?) => texts.messageNotYet(name, _short(waiting)),
      _ => null,
    };
    if (said == null) return const SizedBox.shrink();
    return LineComes(
      key: ValueKey(said),
      child: Notice(kind: NoticeKind.warning, text: said),
    );
  }
}
