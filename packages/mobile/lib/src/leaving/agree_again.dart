import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/session.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../sheet.dart';
import '../sign_in/about_page.dart' show showWhatWeKeep;

/// We say more than before about what we keep. Whoever agreed to the older text is asked once more (AC-16 of S-027).
Future<void> askToAgreeAgain(BuildContext context, CustomerSession session) =>
    showSheet<void>(context, title: Texts.of(context).agreeAgain, children: (_) => [_Agreeing(session)]);

class _Agreeing extends StatefulWidget {
  const _Agreeing(this.session);
  final CustomerSession session;

  @override
  State<_Agreeing> createState() => _AgreeingState();
}

class _AgreeingState extends State<_Agreeing> {
  final _intention = Intention();
  bool _isSending = false;
  Failed<Object?>? _failure;

  Future<void> _agree() async {
    if (_isSending) return;
    setState(() {
      _isSending = true;
      _failure = null;
    });
    final answer = await widget.session.agreeAgain(key: _intention.keyFor('agree'));
    if (!mounted) return;
    if (answer is Got) return Navigator.of(context).pop();
    setState(() {
      _isSending = false;
      _failure = answer as Failed<void>;
    });
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 12,
      children: [
        Say(texts.agreeAgainWhat),
        Button(text: texts.whatWeKeep, kind: ButtonKind.secondary, onPress: () => showWhatWeKeep(context)),
        Say(texts.consent),
        if (_failure case final failed?)
          Notice(
            kind: failed is NotReachable ? NoticeKind.offline : NoticeKind.error,
            text: failureText(texts, failed),
          ),
        Button(text: texts.iAgree, busy: _isSending, onPress: () => unawaited(_agree())),
        Button(text: texts.askMeLater, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
      ],
    );
  }
}
