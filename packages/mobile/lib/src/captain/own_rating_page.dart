import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show OwnRating;

import '../api.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../rows.dart';
import '../theme.dart';
import 'session.dart';

/// What all customers together say of this captain: never who, and never for which ride (AC-11 of S-024).
class OwnRatingPage extends StatefulWidget {
  const OwnRatingPage({required this.session, required this.onBack, super.key});
  final CaptainSession session;
  final VoidCallback onBack;

  @override
  State<OwnRatingPage> createState() => _OwnRatingPageState();
}

class _OwnRatingPageState extends State<OwnRatingPage> {
  Failed<OwnRating>? _failure;

  @override
  void initState() {
    super.initState();
    unawaited(_ask());
  }

  Future<void> _ask() async {
    final answer = await widget.session.askOwnRating();
    if (mounted) setState(() => _failure = answer is Failed<OwnRating> ? answer : null);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final its = widget.session.ownRating;
    return PaperPage(
      top: PageTop(title: texts.myRating, onBack: widget.onBack),
      isMiddle: its != null && its.average == null,
      children: [
        if (_failure case final failure?)
          Notice(
            kind: failure is NotReachable ? NoticeKind.offline : NoticeKind.error,
            text: failure is NotReachable ? texts.notHereYet : failureText(texts, failure),
            action: (text: texts.retry, onPress: () => unawaited(_ask())),
          )
        else if (its == null)
          const LoadingRows(count: 4, hasEnd: true),
        if (its != null)
          if (its.average case final average?)
            ..._known(context, texts, its, average)
          else
            _new(context, texts, its),
      ],
    );
  }

  List<Widget> _known(BuildContext context, Texts texts, OwnRating its, num average) {
    final ink = LookColours.day.onBrand;
    return [
      MergeSemantics(
        child: Container(
          padding: const EdgeInsets.all(LookSpace.edge),
          decoration: BoxDecoration(
            color: LookColours.day.brand,
            borderRadius: const BorderRadius.all(LookCorner.card),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                texts.averageOfLast(min(its.count, its.covers)),
                style: LookType.text.copyWith(color: ink),
              ),
              Text.rich(
                TextSpan(
                  text: average.toStringAsFixed(1),
                  children: [
                    TextSpan(
                      text: ' ${texts.outOfFive}',
                      style: LookType.cardTitle.copyWith(color: ink),
                    ),
                  ],
                ),
                style: LookType.price.copyWith(color: ink),
              ),
            ],
          ),
        ),
      ),
      if (its.tags.isNotEmpty)
        Group(
          title: texts.whatCustomersSaid,
          children: [
            for (final one in its.tags)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
                child: NameAndValue(texts.tagOfCaptain(one.tag.toJson()), '${one.count}'),
              ),
          ],
        ),
      Say(texts.howAverageChanges(its.perChange)),
    ];
  }

  Widget _new(BuildContext context, Texts texts, OwnRating its) {
    final left = its.shownFrom - its.count;
    return Nothing(
      picture: LookIcon(LookIcons.star, colour: coloursOf(context).ink, size: LookSize.noonWaiting),
      title: its.count == 0 || left <= 0 ? texts.noRatingsYet : texts.ratingsSoFar(its.count, left),
      text: texts.averageWaits(its.shownFrom),
    );
  }
}
