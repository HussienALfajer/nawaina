import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CaseRide, LostItem, RideSummary;

import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/turning.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'case_keeper.dart';
import 'pieces.dart';

/// The customer says what stayed in the car, and the captain is asked at once (RIDE-39).
class LostItemPage extends StatefulWidget {
  const LostItemPage({
    required this.who,
    required this.ride,
    required this.onSent,
    required this.onBack,
    super.key,
  });
  final WhoHasCases who;
  final RideSummary ride;
  final VoidCallback onSent;
  final VoidCallback onBack;

  @override
  State<LostItemPage> createState() => _LostItemPageState();
}

class _LostItemPageState extends State<LostItemPage> {
  CaseKeeper get _cases => widget.who.cases;
  String get _what => CaseKeeper.lostIn(widget.ride.id);
  late final _words = TextEditingController(text: _cases.draftOf(_what))..addListener(_onWords);

  @override
  void initState() {
    super.initState();
    _cases.forgetTrouble(_what);
  }

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  void _onWords() {
    _cases.write(_what, _words.text);
    if (mounted) setState(() {});
  }

  Future<void> _send() async {
    FocusManager.instance.primaryFocus?.unfocus();
    if (await _cases.askForLost(widget.ride.id, _words.text) && mounted) widget.onSent();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = widget.who;
    final missing = _words.text.trim().characters.length < 3 ? texts.writeWhatForgot : null;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.forgotTitle, onBack: widget.onBack),
        foot: [
          Button(
            text: texts.askTheCaptain,
            busy: _cases.isSending(_what),
            missing: missing,
            offline: missing == null && who.isOffline,
            onPress: () => unawaited(_send()),
          ),
        ],
        children: [
          one(
            Named(
              texts.whatForgot,
              child: LongField(
                label: texts.whatForgot,
                controller: _words,
                example: texts.forgotExample,
                longest: 200,
                least: 3,
                isLocked: _cases.isSending(_what),
              ),
            ),
          ),
          if (widget.ride.captain case final name?) one(Say(texts.questionReaches(name))),
          if (SendTrouble.isShown(who, _what)) SendTrouble(who, _what),
        ],
      ),
    );
  }
}

/// A mark and a short sentence at the head of a card.
class TitledLine extends StatelessWidget {
  const TitledLine({required this.icon, required this.colour, required this.title, super.key});
  final LookShape icon;
  final Color colour;
  final String title;

  @override
  Widget build(BuildContext context) => Row(
    spacing: LookSpace.tight,
    children: [
      LookIcon(icon, colour: colour),
      Expanded(
        child: Text(title, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
      ),
    ],
  );
}

/// Where it stands, for whoever forgot it.
class LostItemCard extends StatelessWidget {
  const LostItemCard(this.one, {super.key});
  final LostItem one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final name = one.name;
    final (icon, title, text) = switch (one.state.toJson()) {
      'found' => (LookIcons.success, texts.lostFound(name), texts.lostFoundWhat),
      'not_found' => (LookIcons.information, texts.lostNotFound(name), texts.lostNotFoundWhat),
      'returned' => (LookIcons.success, texts.lostReturned, texts.lostReturnedWhat),
      'late' => (LookIcons.time, texts.lostLate(name), texts.lostLateWhat),
      _ => (LookIcons.time, texts.lostAsked(name), texts.lostAskedWhat(syrianTime(one.callAt))),
    };
    final isGood = icon == LookIcons.success;
    return LineComes(
      child: Container(
        key: ValueKey(one.state),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: isGood ? colours.goodGround : colours.card,
          borderRadius: const BorderRadius.all(LookCorner.card),
        ),
        child: MergeSemantics(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 6,
            children: [
              TitledLine(icon: icon, colour: isGood ? colours.good : colours.ink, title: title),
              Text(text, style: LookType.text.copyWith(color: colours.ink)),
              Text(texts.quoted(one.words), style: LookType.label.copyWith(color: colours.soft)),
            ],
          ),
        ),
      ),
    );
  }
}

/// The captain is asked. One word is enough, and nothing opens for it.
class LostItemQuestion extends StatelessWidget {
  const LostItemQuestion(this.who, this.one, {super.key});
  final WhoHasCases who;
  final LostItem one;

  /// When and where it was: he had other customers since.
  static String rideWords(Texts texts, CaseRide ride, DateTime now) =>
      texts.forgotRide(switch (ride.endedAt) {
        final at? => texts.dayAndTime(syrianDay(texts, at, now), syrianTime(at)),
        _ => ride.number,
      }, ride.to.name ?? texts.placeOnMap);

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final name = one.name;
    final what = 'found ${one.id}';
    final state = one.state.toJson();
    final isOpen = state == 'asked' || state == 'late';
    final sends = who.cases.isSending(what);
    return PaperCard(
      padding: const EdgeInsets.all(18),
      child: Growing(
        alignment: Alignment.topCenter,
        child: isOpen
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.close,
                children: [
                  MergeSemantics(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: LookSpace.hair,
                      children: [
                        TitledLine(
                          icon: LookIcons.search,
                          colour: colours.ink,
                          title: texts.forgotInYourCar(name),
                        ),
                        Text(texts.quoted(one.words), style: LookType.cardTitle.copyWith(color: colours.ink)),
                        Text(
                          rideWords(texts, one.ride, who.now),
                          style: LookType.label.copyWith(color: colours.soft),
                        ),
                      ],
                    ),
                  ),
                  // Without internet the buttons say it.
                  if (!who.isOffline && SendTrouble.isShown(who, what)) SendTrouble(who, what),
                  Button(
                    text: texts.foundIt,
                    busy: sends && (who.cases.answersFound ?? false),
                    offline: who.isOffline,
                    onPress: () => unawaited(who.cases.answerLost(one.id, found: true)),
                  ),
                  Button(
                    text: texts.notFoundIt,
                    kind: ButtonKind.secondary,
                    busy: sends && !(who.cases.answersFound ?? true),
                    offline: who.isOffline,
                    onPress: () => unawaited(who.cases.answerLost(one.id, found: false)),
                  ),
                ],
              )
            : LineComes(
                child: MergeSemantics(
                  key: ValueKey(state),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: LookSpace.hair,
                    children: [
                      TitledLine(
                        icon: state == 'not_found' ? LookIcons.information : LookIcons.success,
                        colour: state == 'not_found' ? colours.ink : colours.good,
                        title: switch (state) {
                          'found' => texts.keepItSafe,
                          'returned' => texts.youReturnedIt(name),
                          _ => texts.weToldThem(name),
                        },
                      ),
                      Text(texts.quoted(one.words), style: LookType.label.copyWith(color: colours.soft)),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
