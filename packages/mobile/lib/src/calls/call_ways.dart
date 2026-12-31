import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../button.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart' show Say;
import '../l10n/texts.dart';
import '../sheet.dart';
import 'call_keeper.dart';
import 'call_phone.dart';

/// Calls the other one. Where that is not possible, a sheet says why and offers the way that is left.
Future<void> callOther(BuildContext context, WhoCalls who, {required VoidCallback onWrite}) async {
  final what = await who.calls.begin();
  if (what != null && context.mounted) await showHindrance(context, who, what, onWrite: onWrite);
}

Future<void> showHindrance(
  BuildContext context,
  WhoCalls who,
  CallHindrance what, {
  required VoidCallback onWrite,
}) {
  final texts = Texts.of(context);
  final name = who.calls.name;
  final phone = who.teamPhone;
  return showSheet<void>(
    context,
    title: switch (what) {
      CallHindrance.toTeam => texts.callTeam,
      CallHindrance.offline => texts.noNetCall,
      CallHindrance.microphone => texts.allowMicrophone,
    },
    children: (sheet) {
      void write() {
        Navigator.of(sheet).pop();
        onWrite();
      }

      Widget toTeam() => Button(
        text: texts.callTeam,
        kind: ButtonKind.call,
        onPress: () {
          Navigator.of(sheet).pop();
          unawaited(dial(phone!));
        },
      );
      final message = Button(text: texts.writeInstead, kind: ButtonKind.secondary, onPress: write);
      final notNow = Button(
        text: texts.notNow,
        kind: ButtonKind.quiet,
        onPress: () => Navigator.of(sheet).pop(),
      );
      return switch (what) {
        CallHindrance.toTeam => [
          Say(texts.teamPassesOn(name)),
          if (phone == null) message else toTeam(),
          notNow,
        ],
        CallHindrance.offline => [
          Say(phone == null ? texts.noNetCallNoPhone : texts.noNetCallWhat(name)),
          if (phone != null) toTeam(),
          notNow,
        ],
        CallHindrance.microphone => [
          const _GoesOnReturn(),
          Say(texts.allowMicrophoneWhat),
          Say(texts.callsNotRecorded),
          Button(
            text: texts.openSettings,
            onPress: () {
              Navigator.of(sheet).pop();
              unawaited(who.calls.openSettings());
            },
          ),
          message,
        ],
      };
    },
  );
}

/// Whoever was in the settings of the phone finds the page again, and presses once more.
class _GoesOnReturn extends StatefulWidget {
  const _GoesOnReturn();

  @override
  State<_GoesOnReturn> createState() => _GoesOnReturnState();
}

class _GoesOnReturnState extends State<_GoesOnReturn> with WidgetsBindingObserver {
  /// The question of the phone only covers the app. The settings put it away.
  bool _wasAway = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) _wasAway = true;
    if (state == AppLifecycleState.resumed && _wasAway && (ModalRoute.of(context)?.isCurrent ?? false)) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

/// How a call stands, in a few words, and whether that is bad and comes from the network. On the page of the call and on
/// the line that stands above an open alarm.
(String?, bool, bool) howItStands(Texts texts, WhoCalls who, CallStage stage, CallSound sound) =>
    switch (stage) {
      CallStage.calling => (who.calls.ringsThere ? texts.callRingsThere : texts.callGoesOut, false, false),
      CallStage.coming => (who.calls.from == null ? null : texts.callMeetsAt(who.calls.from!), false, false),
      CallStage.talking => switch (sound) {
        CallSound.weak => (texts.callWeak, true, true),
        CallSound.gone => (texts.callConnectsAgain, true, true),
        CallSound.connecting when who.calls.waitsForVoice => (texts.callVoiceComes, false, false),
        CallSound.connecting || CallSound.clear => (null, false, false),
      },
      CallStage.over => (texts.callEnded, false, false),
      CallStage.noAnswer => (texts.callNoAnswer, true, false),
      CallStage.notReached => (texts.callNotReached(who.calls.name), true, false),
      CallStage.cut => (texts.callCut, true, false),
    };

/// What the person can do about it, or has to know.
String? whatItMeans(Texts texts, WhoCalls who, CallStage stage) => switch (stage) {
  CallStage.calling => who.isCustomer ? texts.callHidesFromCaptain : texts.callHidesFromCustomer,
  CallStage.noAnswer => texts.callNoAnswerWhat,
  CallStage.notReached => texts.callNotReachedWhat,
  CallStage.cut => texts.callCutWhat,
  CallStage.over when who.calls.wasOrdinaryCall => texts.callEndedByOrdinary,
  CallStage.coming || CallStage.talking || CallStage.over => null,
};
