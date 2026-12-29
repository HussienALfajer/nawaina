import 'dart:async';

import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Home;

import '../../button.dart';
import '../../customer/phone.dart';
import '../../customer/pieces.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../pressable.dart';
import '../../sheet.dart';
import '../../theme.dart';

/// How far the three pages of an application are.
class ThreeSteps extends StatelessWidget {
  const ThreeSteps(this.done, {super.key});
  final int done;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Row(
      spacing: LookSpace.tight,
      children: [
        for (var step = 0; step < 3; step += 1)
          Expanded(
            child: AnimatedContainer(
              duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
              height: 6,
              decoration: BoxDecoration(
                color: step < done ? coloursOf(context).ink : coloursOf(context).bone,
                borderRadius: const BorderRadius.all(LookCorner.full),
              ),
            ),
          ),
      ],
    ),
  );
}

/// What cannot be taken back: small, red and in the middle.
class RedAction extends StatelessWidget {
  const RedAction(this.text, {required this.onPress, super.key});
  final String text;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) => Center(
    child: UnderlinedAction(text, colour: coloursOf(context).bad, onPress: onPress),
  );
}

/// An icon in its tile beside words, where nothing is pressed.
class TileAndWords extends StatelessWidget {
  const TileAndWords({required this.icon, required this.title, this.text, this.isStrong = true, super.key});
  final LookShape icon;
  final String title;
  final String? text;
  final bool isStrong;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return MergeSemantics(
      child: Row(
        spacing: LookSpace.close,
        children: [
          Container(
            width: 42,
            height: 42,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: colours.ground,
              borderRadius: const BorderRadius.all(LookCorner.tile),
            ),
            child: LookIcon(icon, colour: colours.ink),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: (isStrong ? LookType.strong : LookType.text).copyWith(color: colours.ink)),
                if (text case final text?) Text(text, style: LookType.small.copyWith(color: colours.soft)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Where the office photographs the papers for whoever does not want to do it alone.
Future<void> showOffice(BuildContext context, ValueListenable<Home?> home) {
  final texts = Texts.of(context);
  return showSheet<void>(
    context,
    title: texts.officeHelps,
    children: (context) => [
      Say(texts.officeHelpsWhat),
      ValueListenableBuilder(
        valueListenable: home,
        builder: (context, home, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            if (home?.office case final office?)
              TileAndWords(
                icon: LookIcons.place,
                title: texts.officeOfNawaina,
                text: [office.address, ?office.hours].join(texts.comma),
              ),
            if (home?.supportPhone case final phone?)
              Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)))
            else
              Button(
                text: texts.understood,
                kind: ButtonKind.secondary,
                onPress: () => Navigator.of(context).pop(),
              ),
          ],
        ),
      ),
    ],
  );
}
