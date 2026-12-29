import 'dart:async';

import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Home;

import '../api.dart';
import '../app.dart';
import '../arrive.dart';
import '../button.dart';
import '../captain/joining/pieces.dart' show TileAndWords;
import '../customer/phone.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../number.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../theme.dart';
import 'countries_sheet.dart';
import 'phone_field.dart';

/// Asks for the number, shows it complete before anything is sent, and explains what is wrong with it.
class NumberPage extends StatelessWidget {
  const NumberPage({
    required this.app,
    required this.controller,
    required this.focus,
    required this.country,
    required this.onCountry,
    required this.isSending,
    required this.failure,
    required this.said,
    required this.isLow,
    required this.onSend,
    required this.home,
    required this.onJoin,
    super.key,
  });

  /// Whom to call about becoming a captain. Null until the server has said it.
  final ValueListenable<Home?> home;

  /// Somebody reads how to become a captain.
  final VoidCallback onJoin;

  final MobileApp app;
  final TextEditingController controller;
  final FocusNode focus;
  final Country country;
  final ValueChanged<Country> onCountry;
  final bool isSending;

  /// Why the last code was not sent.
  final Failed<Object?>? failure;

  /// Why the person is here again.
  final String? said;

  /// On a short phone everything stands closer together, so that the button is there at once.
  final bool isLow;
  final ValueChanged<ReadNumber> onSend;

  Future<void> _chooseCountry(BuildContext context, Country now) async {
    focus.unfocus();
    final chosen = await showCountries(context, now);
    if (chosen == null) return;
    // A number that names another country does not fit any more.
    if (now != country && chosen != now) controller.clear();
    onCountry(chosen);
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: controller,
    builder: (context, value, _) {
      final texts = Texts.of(context);
      final colours = coloursOf(context);
      final read = readNumber(value.text, country.id);
      final now = read.country ?? country;
      final isEmpty = value.text.trim().isEmpty;
      final failed = failure;
      final isNoCaptain = failed is Refused && failed.problem.code == 'not_a_captain';

      // Large letters reach further below and above their line.
      final isLarge = MediaQuery.textScalerOf(context).scale(1) > 1.3;
      final gap = SizedBox(height: isLarge ? LookSpace.near : (isLow ? LookSpace.tight : LookSpace.close));
      return Arriving(
        after: const Duration(milliseconds: 120),
        builder: (context, one) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            one(
              PageHead(
                title: app == MobileApp.captain ? texts.welcomeCaptain : texts.welcome,
                text: texts.writeNumber,
              ),
            ),
            gap,
            one(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // The field itself says it.
                  ExcludeSemantics(
                    child: Text(texts.phoneNumber, style: LookType.label.copyWith(color: colours.ink)),
                  ),
                  const SizedBox(height: LookSpace.hair),
                  PhoneField(
                    controller: controller,
                    focus: focus,
                    country: now,
                    read: read,
                    isWrong: isNoCaptain,
                    room: MediaQuery.sizeOf(context).width - 2 * PageHead.edge,
                    onCountry: () => _chooseCountry(context, now),
                  ),
                ],
              ),
            ),
            gap,
            one(
              ConstrainedBox(
                constraints: BoxConstraints(minHeight: isLow ? 44 : 56),
                child: Align(
                  alignment: AlignmentDirectional.topStart,
                  child: _result(texts, colours, read, now, isEmpty: isEmpty),
                ),
              ),
            ),
            if (app == MobileApp.captain) ...[
              if (!isEmpty) SizedBox(height: isLarge ? LookSpace.near : LookSpace.hair),
              one(
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: UnderlinedAction(
                    texts.becomeCaptain,
                    colour: colours.link,
                    onPress: () => _showJoin(context),
                  ),
                ),
              ),
            ],
            gap,
            const Spacer(),
            one(
              Button(
                text: read.state == NumberState.ask ? texts.sendCodeAnyway : texts.sendCode,
                busy: isSending,
                missing: read.canBeSent
                    ? null
                    : isEmpty
                    ? texts.numberFirst
                    : read.state == NumberState.short
                    ? texts.numberIncomplete
                    : texts.numberWrong,
                onPress: () => onSend(read),
              ),
            ),
          ],
        ),
      );
    },
  );

  Widget _result(Texts texts, LookColours colours, ReadNumber read, Country now, {required bool isEmpty}) {
    Widget notice(NoticeKind kind, String text) => LineComes(
      key: ValueKey(text),
      child: Notice(kind: kind, text: text),
    );
    Widget line(String text) => LineComes(
      key: ValueKey(text.length > 30 && !isEmpty ? 'missing' : text),
      child: Text(text, style: LookType.text.copyWith(color: colours.soft)),
    );

    if (failure case final failed?) {
      final why = notice(NoticeKind.error, switch (failed) {
        Refused(:final problem) when problem.code == 'not_a_captain' => texts.notCaptain,
        Refused(:final problem) when problem.code == 'too_many_messages' =>
          problem.reason == 'number' ? texts.tooManyMessages : texts.noMessagesNow,
        _ => failureText(texts, failed),
      });
      if (failed is! Refused || failed.problem.code != 'not_a_captain') return why;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [why, line(texts.joiningClosed)],
      );
    }
    if (isEmpty) {
      return said == null
          ? line(texts.countryNow(now.name, ltr('+${now.code}')))
          : notice(NoticeKind.information, said!);
    }
    return switch (read.state) {
      NumberState.good => LineComes(
        key: ValueKey(read.number),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: LookSpace.tight,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: LookIcon(LookIcons.messages, colour: colours.soft, size: 22),
            ),
            Expanded(
              child: Semantics(
                liveRegion: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _WithNumber(texts.sendTo(''), ltr(read.shown!)),
                    Text(texts.isItYours(now.name), style: LookType.small.copyWith(color: colours.soft)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
      NumberState.long => notice(NoticeKind.warning, texts.tooLong(now.name, -read.missing)),
      // It may be right all the same, so it is shown complete before it is sent (D-050).
      NumberState.ask => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          notice(NoticeKind.warning, texts.unknownRange(now.name, ltr(read.begins))),
          _WithNumber(texts.sendTo(''), ltr(read.shown!)),
        ],
      ),
      NumberState.impossible => notice(NoticeKind.warning, texts.unknownRange(now.name, ltr(read.begins))),
      NumberState.short when now.id == 'SY' && read.missing > 0 => line(texts.digitsMissing(read.missing)),
      NumberState.short => line(now.trunk == '0' ? texts.completeNumberZero : texts.completeNumber),
    };
  }

  void _showJoin(BuildContext context) {
    final texts = Texts.of(context);
    onJoin();
    showSheet<void>(
      context,
      title: texts.joinTitle,
      children: (context) {
        final soft = LookType.text.copyWith(color: coloursOf(context).soft);
        return [
          Text(texts.joinPapers, style: soft),
          for (final (icon, paper) in [
            (LookIcons.account, texts.joinIdentity),
            (LookIcons.document, texts.joinRecord),
            (LookIcons.taxi, texts.joinCar),
            (LookIcons.captain, texts.joinOwner),
          ])
            TileAndWords(icon: icon, title: paper, isStrong: false),
          Text(texts.joinThen, style: soft),
          Button(
            text: texts.writeMyNumber,
            onPress: () {
              Navigator.of(context).pop();
              focus.requestFocus();
            },
          ),
          // Last, so that nothing moves when it comes.
          ValueListenableBuilder(
            valueListenable: home,
            builder: (context, home, _) => home?.supportPhone == null
                ? const SizedBox()
                : LineComes(
                    child: Button(
                      text: texts.ratherCall,
                      kind: ButtonKind.call,
                      onPress: () => unawaited(dial(home!.supportPhone!)),
                    ),
                  ),
          ),
        ];
      },
    );
  }
}

/// The sentence that ends with the number. Where the two do not fit beside each other, the number has a
/// line of its own and is as large as that line allows: cut in two it is hard to check.
class _WithNumber extends StatelessWidget {
  const _WithNumber(this.start, this.number);
  final String start;
  final String number;

  /// What the icon beside it takes.
  static const _icon = 22 + LookSpace.tight;

  @override
  Widget build(BuildContext context) {
    final style = LookType.text.copyWith(color: coloursOf(context).ink);
    final strong = style.copyWith(fontWeight: LookType.strong.fontWeight);
    final first = start.replaceAll('\u2066\u2069', '');
    double wide(String text, TextStyle style) {
      final painter = TextPainter(
        text: TextSpan(text: text, style: style),
        textDirection: TextDirection.rtl,
        textScaler: MediaQuery.textScalerOf(context),
      )..layout();
      final width = painter.width;
      painter.dispose();
      return width;
    }

    final room = MediaQuery.sizeOf(context).width - 2 * PageHead.edge - _icon - 1;
    final number = wide(this.number, strong);
    final isApart = wide(first, style) + number > room;
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(text: isApart ? '${first.trimRight()}\n' : first),
          TextSpan(
            text: this.number,
            style: number > room ? strong.copyWith(fontSize: strong.fontSize! * .97 * room / number) : strong,
          ),
        ],
      ),
      style: style,
    );
  }
}

/// The title of a page on the paper and the line below it.
class PageHead extends StatelessWidget {
  const PageHead({required this.title, required this.text, super.key});

  /// From the edge of the screen to what is on the paper.
  static const edge = 20.0;

  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(title, style: LookType.pageTitle.copyWith(color: colours.ink)),
        ),
        Text(text, style: LookType.text.copyWith(color: colours.soft)),
      ],
    );
  }
}
