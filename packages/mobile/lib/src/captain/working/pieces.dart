import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../arrive.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../notice.dart';
import '../../theme.dart';
import '../joining/paper_now.dart';
import '../joining/papers.dart';
import 'office.dart';

/// When a paper ends, or how long ago it did, in one or two words.
String whenOf(Texts texts, int daysLeft) =>
    daysLeft < 0 ? texts.endedBefore(-daysLeft) : texts.endsIn(daysLeft);

final _hasEnd = RegExp(r'[.!?\u061f]$');

/// A reason of the office as the last sentence of ours. Whoever wrote it may have ended it or not.
String asSentence(String words) {
  final text = words.trim();
  return text.isEmpty || _hasEnd.hasMatch(text) ? text : '$text.';
}

/// What the office wrote, or what the captain wrote to it.
class Quote extends StatelessWidget {
  const Quote({required this.from, required this.words, this.isMine = false, this.more, super.key});
  final String from;
  final String words;
  final bool isMine;
  final Widget? more;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return MergeSemantics(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: LookSpace.near, horizontal: 18),
        decoration: BoxDecoration(
          color: isMine ? colours.bone : colours.card,
          borderRadius: const BorderRadius.all(LookCorner.choice),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.hair,
          children: [
            Text(from, style: LookType.small.copyWith(color: colours.soft)),
            Text(words, style: (isMine ? LookType.text : LookType.strong).copyWith(color: colours.ink)),
            ?more,
          ],
        ),
      ),
    );
  }
}

/// What the page of the work says about the papers that end: one notice for each, with the way to the camera.
class PaperNotices extends StatefulWidget {
  const PaperNotices({required this.office, required this.onPhotograph, super.key});
  final Office office;
  final ValueChanged<PaperKind> onPhotograph;

  @override
  State<PaperNotices> createState() => _PaperNoticesState();
}

class _PaperNoticesState extends State<PaperNotices> {
  @override
  void initState() {
    super.initState();
    _tell();
  }

  @override
  void didUpdateWidget(PaperNotices old) {
    super.didUpdateWidget(old);
    _tell();
  }

  /// The office reads how often a captain was reminded.
  void _tell() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!mounted) return;
    for (final paper in widget.office.papers) {
      if (paper.isWarned && paper.newer.isUntouched) widget.office.showed(paper);
    }
  });

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final papers = [
      for (final paper in widget.office.papers)
        if (paper.isSaid) paper,
    ]..sort((a, b) => (a.daysLeft ?? 0).compareTo(b.daysLeft ?? 0));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        for (final paper in papers)
          LineComes(key: ValueKey((paper.kind, paper.newer.look)), child: _notice(texts, paper)),
      ],
    );
  }

  Widget _notice(Texts texts, OwnPaperNow paper) {
    final name = paper.kind.title(texts);
    final days = paper.daysLeft ?? 0;
    final (kind, text, action) = switch (paper.newer.look) {
      PaperLook.arrived => (NoticeKind.information, texts.newerArrived(name), null),
      PaperLook.sending => (NoticeKind.information, texts.newerSending(name), null),
      PaperLook.waits => (NoticeKind.information, texts.newerWaits(name), null),
      PaperLook.failed => (NoticeKind.warning, texts.newerFailed(name), texts.sendItAgain),
      PaperLook.sentBack => (
        NoticeKind.warning,
        texts.newerSentBack(name, asSentence(paper.newer.reason ?? '')),
        texts.photographNewer,
      ),
      _ when days < 0 => (
        NoticeKind.error,
        texts.paperEnded(name, whenOf(texts, days)),
        texts.photographNewer,
      ),
      _ => (NoticeKind.warning, texts.paperWarns(name, whenOf(texts, days)), texts.photographNewer),
    };
    return Notice(
      kind: kind,
      text: text,
      action: action == null
          ? null
          : (
              text: action,
              onPress: () => paper.newer.look == PaperLook.failed
                  ? widget.office.sendAgain()
                  : widget.onPhotograph(paper.kind),
            ),
    );
  }
}

/// Why the last press did nothing, for the pages that need an answer at once.
class OfficeSays extends StatelessWidget {
  const OfficeSays(this.office, {super.key});
  final Office office;

  static bool isShown(Office office) => office.hasChanged || office.failure != null && !office.isOffline;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return LineComes(
      child: office.hasChanged
          ? Notice(kind: NoticeKind.information, text: texts.officeChanged)
          : Notice(kind: NoticeKind.error, text: failureText(texts, office.failure!)),
    );
  }
}
