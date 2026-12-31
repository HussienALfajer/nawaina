import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../once.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'rating.dart';
import 'stars.dart';

/// How it was: five stars, the word for them, and what is ticked beside them. The button stands elsewhere.
class RateBox extends StatelessWidget {
  const RateBox({
    required this.draft,
    required this.question,
    required this.isOfCaptain,
    required this.isGiven,
    required this.thanks,
    this.isOnYellow = false,
    super.key,
  });
  final RatingDraft draft;
  final String question;

  /// A customer says it of a captain, or the other way round.
  final bool isOfCaptain;
  final bool isGiven;

  /// Who reads it, and what they never read.
  final String thanks;
  final bool isOnYellow;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: draft,
    builder: (context, _) {
      final texts = Texts.of(context);
      final stars = draft.stars;
      final ink = isOnYellow ? LookColours.day.onBrand : coloursOf(context).ink;
      final soft = LookType.text.copyWith(
        color: isOnYellow ? LookColours.day.onBrandSoft : coloursOf(context).soft,
      );
      final title = isGiven
          ? texts.thankYou
          // The words are about a ride. Of a customer the question goes on standing there, as drawn.
          : stars == 0 || !isOfCaptain
          ? question
          : texts.starWord('s$stars');
      final said = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          LineComes(
            key: ValueKey(title),
            child: Semantics(
              liveRegion: true,
              child: Text(
                title,
                textAlign: TextAlign.center,
                style: LookType.cardTitle.copyWith(color: ink),
              ),
            ),
          ),
          if (isGiven)
            Text(thanks, textAlign: TextAlign.center, style: soft)
          else ...[
            Stars(
              // What stands above them changes with the first one.
              key: const ValueKey('stars'),
              chosen: stars,
              isOnYellow: isOnYellow,
              onChoose: (chosen) {
                draft.choose(chosen);
                WidgetsBinding.instance.addPostFrameCallback((_) => _show(context));
              },
            ),
            if (stars > 0)
              Wrap(
                key: ValueKey(stars >= 4),
                alignment: WrapAlignment.center,
                spacing: LookSpace.tight,
                runSpacing: LookSpace.tight,
                children: [
                  for (final (at, word) in RatingWords.of(stars, isOfCaptain: isOfCaptain).indexed)
                    Once(
                      after: LookMotion.tagsApart * at,
                      duration: LookMotion.lineComes,
                      curve: comes,
                      builder: (passed, tag) => Opacity(
                        opacity: passed.clamp(0, 1),
                        child: Transform.translate(offset: Offset(0, 12 * (1 - passed)), child: tag),
                      ),
                      child: _Tag(
                        text: isOfCaptain ? texts.tagOfCaptain(word) : texts.tagOfCustomer(word),
                        isChosen: draft.words.contains(word),
                        isOnYellow: isOnYellow,
                        onPress: () => draft.turn(word),
                      ),
                    ),
                ],
              ),
            if (isOfCaptain && stars > 0 && stars < 3)
              LineComes(
                child: Text(texts.lowIsRead, textAlign: TextAlign.center, style: soft),
              ),
            if (draft.failure case final failure?)
              LineComes(
                key: ObjectKey(failure),
                child: Notice(kind: NoticeKind.error, text: _why(texts, failure)),
              ),
          ],
        ],
      );
      return _Lowers(isGiven: isGiven, child: said);
    },
  );

  /// The words belong to the stars, so they come up from below a small screen.
  static void _show(BuildContext context) {
    if (!context.mounted) return;
    unawaited(
      Scrollable.ensureVisible(
        context,
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
        curve: Curves.ease,
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
      ),
    );
  }

  /// Whether it can still be said, of a ride whose end the server knows.
  static bool isDue(DateTime? until, DateTime now) => until != null && until.isAfter(now);

  static String _why(Texts texts, Failed<Object?> failure) => switch (failure) {
    Refused(:final problem) when problem.reason == 'too_late' => texts.ratingTimeOver,
    _ => failureText(texts, failure),
  };
}

/// What is left after the thanks is much lower, and the page follows it instead of jumping.
class _Lowers extends StatefulWidget {
  const _Lowers({required this.isGiven, required this.child});
  final bool isGiven;
  final Widget child;

  @override
  State<_Lowers> createState() => _LowersState();
}

class _LowersState extends State<_Lowers> {
  /// How high it was before the thanks.
  double _from = 0;

  void _measure() {
    if (mounted && !widget.isGiven) _from = context.size?.height ?? 0;
  }

  @override
  Widget build(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((_) => _measure());
    final lowers = widget.isGiven && !MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder(
      key: ValueKey(widget.isGiven),
      tween: Tween<double>(begin: lowers ? _from : 0, end: 0),
      duration: LookMotion.lineComes,
      curve: Curves.ease,
      builder: (context, least, said) => ConstrainedBox(
        constraints: BoxConstraints(minHeight: least),
        child: said,
      ),
      child: widget.child,
    );
  }
}

/// Comes when the receipt has told what it has to tell.
class RateBoxComes extends StatelessWidget {
  const RateBoxComes({required this.after, required this.child, super.key});
  final Duration after;
  final Widget child;

  @override
  Widget build(BuildContext context) => Once(
    after: after,
    duration: LookMotion.rateBoxComes,
    curve: comes,
    builder: (passed, box) => Opacity(
      opacity: passed.clamp(0, 1),
      child: Transform.translate(offset: Offset(0, 16 * (1 - passed)), child: box),
    ),
    child: child,
  );
}

class _Tag extends StatelessWidget {
  const _Tag({required this.text, required this.isChosen, required this.isOnYellow, required this.onPress});
  final String text;
  final bool isChosen;
  final bool isOnYellow;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final colours = isOnYellow ? LookColours.day : coloursOf(context);
    final words = isChosen ? colours.card : colours.ink;
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: text,
      isTicked: isChosen,
      onPress: onPress,
      corners: corners,
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.press,
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 4),
        decoration: BoxDecoration(
          color: isChosen
              ? colours.ink
              : isOnYellow
              ? colours.card
              : colours.ground,
          borderRadius: corners,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 7,
          children: [
            if (isChosen) LookIcon(LookIcons.check, colour: words, size: 20, line: 2.5),
            Flexible(
              child: Text(text, style: LookType.label.copyWith(color: words)),
            ),
          ],
        ),
      ),
    );
  }
}

/// The same on the page of a ride of before, with its own button and the last day for it (RIDE-32).
class RateCard extends StatefulWidget {
  const RateCard({
    required this.question,
    required this.thanks,
    required this.isOfCaptain,
    required this.isGiven,
    required this.until,
    required this.now,
    required this.isOffline,
    required this.send,
    super.key,
  });
  final String question;
  final String thanks;
  final bool isOfCaptain;
  final bool isGiven;
  final DateTime? until;
  final DateTime now;
  final bool isOffline;
  final SendRating send;

  @override
  State<RateCard> createState() => _RateCardState();
}

class _RateCardState extends State<RateCard> {
  late final _draft = RatingDraft((stars, words, {required key}) => widget.send(stars, words, key: key));

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final until = widget.until;
    if (!widget.isGiven && (until == null || !until.isAfter(widget.now))) return const SizedBox.shrink();
    return PaperCard(
      child: ListenableBuilder(
        listenable: _draft,
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            RateBox(
              draft: _draft,
              question: widget.question,
              isOfCaptain: widget.isOfCaptain,
              isGiven: widget.isGiven,
              thanks: widget.thanks,
            ),
            if (!widget.isGiven && _draft.stars > 0)
              Button(
                text: texts.sendRating,
                busy: _draft.isSending,
                offline: widget.isOffline,
                onPress: _draft.send,
              ),
            if (!widget.isGiven) Say(texts.rateUntilDate(syrianDayAndMonth(texts, until!)), isCentred: true),
          ],
        ),
      ),
    );
  }
}
