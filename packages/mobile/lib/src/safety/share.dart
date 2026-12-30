import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/map_scene.dart' show Spot;
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart';
import '../customer/session.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../theme.dart';
import 'help.dart';

/// On the map of a ride: the family can follow it, or follows it already.
class SharePill extends StatelessWidget {
  const SharePill({required this.isShared, required this.onPress, super.key});
  final bool isShared;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final text = isShared ? texts.familySees : texts.shareRide;
    final words = isShared ? colours.onBrand : colours.ink;
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: text,
      onPress: onPress,
      corners: corners,
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.press,
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
        decoration: BoxDecoration(color: isShared ? colours.brand : colours.card, borderRadius: corners),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: LookSpace.tight,
          children: [
            LookIcon(isShared ? LookIcons.show : LookIcons.share, colour: words),
            // On one line: with large text the map below it is low, and would cut a second one off.
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(text, maxLines: 1, style: LookType.label.copyWith(color: words)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _car(Texts texts, CustomerRide ride) => switch (ride.type) {
  CarType.taxi => '${ride.captain!.model}${texts.comma}${texts.taxi}',
  CarType.private => texts.carAndColour(ride.captain!.model, ride.captain!.colour),
};

/// What the family gets, without a phone number, a start code, a price or a full name.
String messageOf(Texts texts, CustomerRide ride, String? url) {
  final captain = ride.captain!;
  final isRiding = ride.stage == RideStage.inProgress;
  final to = placeText(texts, ride.to);
  final minutes = captain.minutes;
  final words = isRiding ? texts.shareRiding : texts.shareComing;
  return [
    isRiding ? texts.shareGoing : texts.shareGoes,
    words(captain.firstName, _car(texts, ride), captain.plate),
    isRiding && minutes != null ? texts.shareGoalIn(to, texts.minutes(max(1, minutes))) : texts.shareGoal(to),
    texts.followTheCar,
    ?url,
  ].join('\n');
}

/// Shares the ride, or says what the family sees and how to stop that. It goes on hearing about the ride.
Future<void> showShare(BuildContext context, CustomerSession session) {
  final texts = Texts.of(context);
  return showSheet<void>(
    context,
    title: '',
    follows: (by: session, title: () => session.ride?.shareUrl == null ? texts.shareRide : texts.familySees),
    children: (context) => [_Share(session)],
  );
}

class _Share extends StatefulWidget {
  const _Share(this.session);
  final CustomerSession session;

  @override
  State<_Share> createState() => _ShareState();
}

class _ShareState extends State<_Share> {
  bool _isBusy = false;
  Failed<Object?>? _failure;

  Future<Answer<T>?> _do<T>(Future<Answer<T>> Function() what) async {
    if (_isBusy) return null;
    setState(() {
      _isBusy = true;
      _failure = null;
    });
    final answer = await what();
    if (!mounted) return null;
    setState(() {
      _isBusy = false;
      _failure = answer is Failed<T> ? answer : null;
    });
    return answer;
  }

  Future<void> _send() async {
    final texts = Texts.of(context);
    final answer = await _do(widget.session.share);
    final ride = widget.session.ride;
    if (answer case Got(:final value) when mounted && ride?.captain != null) {
      Navigator.of(context).pop();
      await shareText(messageOf(texts, ride!, value));
    }
  }

  Future<void> _stop() async {
    final answer = await _do(widget.session.stopSharing);
    if (answer is Got && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final CustomerSession(:ride, :isOffline) = widget.session;
    if (ride?.captain == null) return Say(texts.lookingForCaptain);
    final url = ride!.shareUrl;
    final failure = _failure;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        if (url == null) ...[
          PaperCard(
            child: Text(
              messageOf(texts, ride, null),
              style: LookType.text.copyWith(color: coloursOf(context).ink),
            ),
          ),
          Say(texts.shareNote),
        ] else
          Say(texts.sharedWhat),
        if (isOffline)
          LineComes(
            key: const ValueKey('offline'),
            child: Notice(
              kind: NoticeKind.offline,
              text: url == null ? texts.shareOffline : texts.stopShareOffline,
            ),
          )
        else if (failure != null)
          LineComes(
            key: const ValueKey('failure'),
            child: Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
          ),
        if (url == null)
          Button(text: texts.sendIt, busy: _isBusy, offline: isOffline, onPress: () => unawaited(_send()))
        else ...[
          Button(
            text: texts.sendToAnother,
            // The link is on the phone already.
            onPress: () => unawaited(shareText(messageOf(texts, ride, url))),
          ),
          Button(
            text: texts.stopSharing,
            kind: ButtonKind.danger,
            busy: _isBusy,
            offline: isOffline,
            onPress: () => unawaited(_stop()),
          ),
        ],
      ],
    );
  }
}

/// Sends the family a call for help: where, in which car, and the link when there is one. It waits only a moment for the link,
/// because without internet the message still goes as an SMS.
class SendPlaceToFamily extends StatefulWidget {
  const SendPlaceToFamily(this.session, {super.key});
  final CustomerSession session;

  @override
  State<SendPlaceToFamily> createState() => _SendPlaceToFamilyState();
}

class _SendPlaceToFamilyState extends State<SendPlaceToFamily> {
  bool _isBusy = false;

  static const _patience = Duration(seconds: 4);

  /// The family may not have the app, and any browser opens this.
  static String _pointOnMap(Spot spot) {
    final (latitude, longitude) = (spot.latitude.toStringAsFixed(5), spot.longitude.toStringAsFixed(5));
    return 'https://www.openstreetmap.org/?mlat=$latitude&mlon=$longitude#map=17/$latitude/$longitude';
  }

  Future<void> _send() async {
    if (_isBusy) return;
    final session = widget.session;
    final texts = Texts.of(context);
    // The car of an open alarm may have left the ride meanwhile.
    final danger = session.rideInDanger;
    if (danger == null) return;
    var url = session.ride?.shareUrl;
    if (url == null && session.ride?.id == danger.id && !session.isOffline) {
      setState(() => _isBusy = true);
      if (await session.share(within: _patience) case Got(:final value)) url = value;
      if (mounted) setState(() => _isBusy = false);
    }
    await shareText(
      [
        texts.needHelp,
        switch ((nearestPlace(session), session.spot)) {
          (final place?, _) => texts.iAmNearPlace(place),
          (_, final spot?) => texts.iAmAtPoint(_pointOnMap(spot)),
          _ => texts.iAmOnWay(danger.from.name ?? texts.placeOnMap, placeText(texts, danger.to)),
        },
        texts.inThisCar(texts.carAndColour(danger.model, danger.colour), danger.plate),
        if (url != null) ...[texts.followHere, url],
      ].join('\n'),
    );
  }

  @override
  Widget build(BuildContext context) => Button(
    text: Texts.of(context).sendPlaceToFamily,
    kind: ButtonKind.secondary,
    busy: _isBusy,
    onPress: () => unawaited(_send()),
  );
}
