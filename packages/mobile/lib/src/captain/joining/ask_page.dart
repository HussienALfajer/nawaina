import 'package:flutter/widgets.dart';

import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../notice.dart';
import '../../sign_in/number_page.dart' show PageHead;
import '../../theme.dart';
import 'step_path.dart';

/// What a number without a captain comes to. Nothing is kept of the person before the press.
class AskPage extends StatelessWidget {
  const AskPage({
    required this.isSending,
    required this.failure,
    required this.isLow,
    required this.onStart,
    required this.onHelp,
    super.key,
  });

  final bool isSending;
  final Failed<Object?>? failure;
  final bool isLow;
  final VoidCallback onStart;
  final VoidCallback onHelp;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final gap = SizedBox(height: isLow ? LookSpace.close : LookSpace.near);
    return Arriving(
      after: const Duration(milliseconds: 110),
      builder: (context, one) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          one(PageHead(title: texts.joining, text: texts.joiningWhat)),
          gap,
          one(
            StepPath([
              (texts.stepPhotograph, texts.stepPhotographWhat),
              (texts.stepReview, texts.stepReviewWhat),
              (texts.stepMeet, texts.stepMeetWhat),
              (texts.stepBegin, null),
            ]),
          ),
          gap,
          const Spacer(),
          if (failure case final failed?) ...[
            LineComes(
              child: Notice(
                kind: failed is Refused && failed.problem.code == 'joining_closed'
                    ? NoticeKind.information
                    : NoticeKind.error,
                text: failed is Refused && failed.problem.code == 'joining_closed'
                    ? texts.joiningClosed
                    : failureText(texts, failed),
              ),
            ),
            gap,
          ],
          one(Text(texts.joiningAgrees, style: LookType.small.copyWith(color: coloursOf(context).soft))),
          const SizedBox(height: LookSpace.tight),
          one(Button(text: texts.startJoining, busy: isSending, onPress: onStart)),
          one(Button(text: texts.wantHelp, kind: ButtonKind.quiet, onPress: onHelp)),
        ],
      ),
    );
  }
}
