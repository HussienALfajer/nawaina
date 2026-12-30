import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../button.dart';
import '../customer/map_scene.dart' show Spot;
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/places.dart';
import '../customer/ride_page.dart' show Plate;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'alarm.dart';

/// Whoever holds this phone, a customer or a captain: what the button of emergencies needs to know of them.
abstract interface class WhoMayNeedHelp implements Listenable {
  AlarmKeeper get alarm;

  /// Without it there is no button (AC-12 of S-023).
  String? get policePhone;
  String? get teamPhone;
  bool get isOffline;
  bool get isCustomer;

  /// Where the phone is. Null when it knows only where it was: a wrong place is worse for the police than none.
  Spot? get spot;

  /// How long that holds. In a minute a car is somewhere else.
  static const placeHolds = Duration(minutes: 1);

  /// Looks for the phone, because somebody may have to say where they are.
  void findPlace();
  PlaceList get places;

  /// During an alarm the one of its press. Null where nobody sits in a car with somebody else, or is on the way to that.
  RideInDanger? get rideInDanger;

  /// Sends the place to the family. Only a customer has that.
  Widget? get family;

  /// Leads to where the phone may be allowed to say its place.
  void allowPlace();
}

/// The button itself, round and without a word, in the same corner of every page that has it.
class HelpButton extends StatelessWidget {
  const HelpButton(this.who, {required this.onPress, super.key});
  final WhoMayNeedHelp who;
  final VoidCallback onPress;

  /// The room that a title beside it leaves free.
  static const room = 58.0;
  static const size = 50.0;

  @override
  Widget build(BuildContext context) {
    if (who.policePhone == null) return const SizedBox.shrink();
    final colours = coloursOf(context);
    return Pressable(
      label: Texts.of(context).emergency,
      onPress: onPress,
      corners: const BorderRadius.all(LookCorner.full),
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: colours.card,
          border: Theme.brightnessOf(context) == Brightness.dark ? Border.all(color: colours.edge) : null,
          boxShadow: [
            BoxShadow(
              color: LookColours.day.onBrand.withValues(alpha: .27),
              blurRadius: 18,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: LookIcon(LookIcons.emergency, colour: colours.bad, size: 28),
      ),
    );
  }
}

/// Opens the phone with the number of the police, and tells the team where this phone is. The call waits for nothing.
void callPolice(WhoMayNeedHelp who) {
  who.alarm.press(who.rideInDanger);
  unawaited(HapticFeedback.heavyImpact());
  if (who.policePhone case final number?) unawaited(dial(number));
}

/// Asks whether somebody is in danger. True when the police were called.
Future<bool> askForHelp(BuildContext context, WhoMayNeedHelp who) async {
  final texts = Texts.of(context);
  who.findPlace();
  final hasCalled = await showSheet<bool>(
    context,
    title: texts.inDanger,
    follows: (by: who, title: () => texts.inDanger),
    children: (context) => [
      Button(
        text: texts.callPolice,
        kind: ButtonKind.danger,
        calls: true,
        onPress: () {
          callPolice(who);
          Navigator.of(context).pop(true);
        },
      ),
      Say(who.isOffline ? texts.weSendPlaceLater : texts.weSendPlace),
      TellPolice(who),
      if (who.rideInDanger != null) ?who.family,
    ],
  );
  return hasCalled ?? false;
}

/// What to say on the phone: a place that people know, and the car (AC-13 of S-023).
class TellPolice extends StatelessWidget {
  const TellPolice(this.who, {super.key});
  final WhoMayNeedHelp who;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final ride = who.rideInDanger;
    final isOffline = who.isOffline || who.alarm.isOpen && who.alarm.isOffline;
    final near = isOffline ? null : nearestPlace(who);
    if (near == null && ride == null) return const SizedBox.shrink();
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          Semantics(
            header: true,
            child: Text(texts.tellPolice, style: LookType.strong.copyWith(color: colours.ink)),
          ),
          if (near != null)
            NameAndValue(texts.iAmNear, near)
          else
            NameAndValue(
              texts.myWay,
              texts.fromPlaceTo(ride!.from.name ?? texts.placeOnMap, placeText(texts, ride.to)),
            ),
          if (ride != null) ...[
            NameAndValue(texts.papersOfCar, texts.carAndColour(ride.model, ride.colour)),
            MergeSemantics(
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: LookSpace.close,
                children: [
                  Text(texts.itsPlate, style: LookType.text.copyWith(color: colours.soft)),
                  Plate(ride.plate),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The nearest place with a name, as long as naming it helps.
String? nearestPlace(WhoMayNeedHelp who) => switch (who.spot) {
  null => null,
  final spot => who.places.nearest(spot, within: 500)?.name,
};

/// Lies over every page as long as somebody is asked for help, and leads back to its page.
class HelpStrip extends StatelessWidget {
  const HelpStrip(this.alarm, {required this.onOpen, super.key});
  final AlarmKeeper alarm;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final words = LookType.label.copyWith(color: colours.onDark);
    final text = switch (alarm.follower) {
      final name? => texts.withYouNow(name),
      _ => texts.askedForHelp,
    };
    return Pressable(
      label: [text, texts.openIt].join(texts.comma),
      onPress: onOpen,
      isWide: true,
      child: Container(
        color: colours.danger,
        constraints: BoxConstraints(minHeight: LookSize.touch + MediaQuery.paddingOf(context).top),
        padding: EdgeInsets.fromLTRB(18, 6 + MediaQuery.paddingOf(context).top, 18, 6),
        child: Row(
          spacing: 10,
          children: [
            LookIcon(LookIcons.emergency, colour: colours.onDark),
            Expanded(child: Text(text, style: words)),
            Text(
              texts.openIt,
              style: words.copyWith(decoration: TextDecoration.underline, decorationColor: colours.onDark),
            ),
          ],
        ),
      ),
    );
  }
}

/// Puts the red line above a page, and gives the page the rest.
class UnderHelp extends StatelessWidget {
  const UnderHelp({required this.strip, required this.child, super.key});
  final Widget? strip;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final phone = MediaQuery.of(context);
    return Column(
      children: [
        Growing(
          alignment: Alignment.bottomCenter,
          child: strip ?? const SizedBox(width: double.infinity),
        ),
        Expanded(
          child: MediaQuery(
            data: strip == null ? phone : phone.copyWith(padding: phone.padding.copyWith(top: 0)),
            child: child,
          ),
        ),
      ],
    );
  }
}

/// The page of an alarm: how far it is, what to tell the police, and how to say that all is well.
class AlarmPage extends StatelessWidget {
  const AlarmPage({required this.who, required this.onBack, super.key});
  final WhoMayNeedHelp who;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final alarm = who.alarm;
    final state = alarm.state;
    final hasRide = who.rideInDanger != null;
    if (state == HelpState.closed) return _closed(context, hasRide: hasRide);
    final pressedAt = alarm.pressedAt;
    final knows = [
      if (pressedAt != null) texts.pressedAt(syrianTime(pressedAt)),
      if (hasRide) who.isCustomer ? texts.captainNotTold : texts.customerNotTold,
    ].join(' ');
    return PaperPage(
      top: PageTop(title: texts.callForHelp, onBack: onBack),
      gap: isLowScreen(context) ? LookSpace.tight : LookSpace.close,
      foot: [
        Button(text: texts.callPolice, kind: ButtonKind.danger, calls: true, onPress: () => callPolice(who)),
      ],
      children: [
        LineComes(key: ValueKey(state), child: _HowFar(alarm)),
        if (alarm.isFine && state != HelpState.fine)
          LineComes(
            key: ValueKey('fine ${alarm.isFineHeard}'),
            child: Notice(
              kind: alarm.isFineHeard ? NoticeKind.success : NoticeKind.information,
              text: alarm.isFineHeard ? texts.fineHeard : texts.fineLater,
            ),
          ),
        // It goes on ringing, and that stays true for somebody who is fine.
        if (state == HelpState.fine && alarm.news != HelpState.ringing)
          LineComes(
            key: ValueKey(alarm.news),
            child: Notice(
              kind: NoticeKind.information,
              text: alarm.lacksPlace && alarm.news != HelpState.placeless
                  ? texts.andPlaceless(_titleOf(alarm, alarm.news, texts))
                  : _titleOf(alarm, alarm.news, texts),
            ),
          ),
        if (alarm.isRefused)
          Button(text: texts.allowPlace, kind: ButtonKind.secondary, onPress: who.allowPlace),
        TellPolice(who),
        if (hasRide) ?who.family,
        if (who.teamPhone case final phone?)
          Button(text: texts.callTeam, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
        if (!alarm.isFine) Button(text: texts.fineNow, kind: ButtonKind.quiet, onPress: alarm.sayFine),
        Text(
          knows,
          textAlign: TextAlign.center,
          style: LookType.small.copyWith(color: coloursOf(context).soft),
        ),
      ],
    );
  }

  Widget _closed(BuildContext context, {required bool hasRide}) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    return PaperPage(
      isMiddle: true,
      foot: [Button(text: hasRide ? texts.backToTheRide : texts.goBack, onPress: onBack)],
      children: [
        Center(
          child: Pops(
            child: Container(
              width: 92,
              height: 92,
              alignment: Alignment.center,
              decoration: BoxDecoration(shape: BoxShape.circle, color: colours.goodGround),
              child: LookIcon(LookIcons.check, colour: colours.good, size: 46),
            ),
          ),
        ),
        Semantics(
          liveRegion: true,
          child: Text(
            texts.helpClosed,
            textAlign: TextAlign.center,
            style: LookType.pageTitle.copyWith(color: colours.ink),
          ),
        ),
        Say(texts.helpClosedWhat, isCentred: true),
      ],
    );
  }
}

/// How far a call for help is, in a few words.
String _titleOf(AlarmKeeper alarm, HelpState state, Texts texts) => switch (state) {
  HelpState.sending => texts.helpSending,
  HelpState.ringing => texts.helpRinging,
  HelpState.unanswered => alarm.lacksPlace ? texts.helpUnansweredPlaceless : texts.helpUnanswered,
  HelpState.fine => texts.fineArrived,
  HelpState.unsent => texts.helpUnsent,
  HelpState.cut => texts.helpCut,
  HelpState.followed => texts.withYouNow(alarm.follower ?? ''),
  HelpState.abandoned => texts.helpAbandoned(alarm.lostFollower ?? ''),
  HelpState.placeless || HelpState.closed => texts.helpPlaceless,
};

/// The large card: whether the place arrived, and whether somebody has answered.
class _HowFar extends StatelessWidget {
  const _HowFar(this.alarm);
  final AlarmKeeper alarm;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final state = alarm.state;
    final title = _titleOf(alarm, state, texts);
    final text = switch (state) {
      HelpState.sending => texts.stayOnLine,
      HelpState.ringing => texts.helpRingingWhat,
      HelpState.fine => texts.fineArrivedWhat,
      HelpState.unsent || HelpState.cut => texts.helpUnsentWhat,
      HelpState.followed => alarm.lacksPlace ? texts.followedPlaceless : texts.followedWhat,
      HelpState.unanswered when !alarm.lacksPlace => texts.helpUnansweredWhat,
      HelpState.abandoned when !alarm.lacksPlace => texts.helpAbandonedWhat,
      _ => _placeless(texts),
    };
    final isCalm = state == HelpState.followed || state == HelpState.fine;
    final isOffline = state == HelpState.unsent || state == HelpState.cut;
    final (ground, words, circle, sign) = isCalm
        ? (colours.goodGround, colours.ink, LookColours.day.onBrand, LookColours.day.brand)
        : isOffline
        ? (colours.offline, colours.onOffline, colours.onOffline, colours.offline)
        : (colours.danger, colours.onDark, colours.onDark, colours.danger);
    final isLow = isLowScreen(context);
    return Container(
      padding: isLow
          ? const EdgeInsets.symmetric(horizontal: 14, vertical: 10)
          : const EdgeInsets.fromLTRB(18, 26, 18, 20),
      decoration: BoxDecoration(color: ground, borderRadius: const BorderRadius.all(LookCorner.card)),
      child: Semantics(
        liveRegion: true,
        child: MergeSemantics(
          child: Column(
            spacing: LookSpace.tight,
            children: [
              ExcludeSemantics(
                child: _Sign(
                  isCalm
                      ? LookIcons.check
                      : isOffline
                      ? LookIcons.offline
                      : LookIcons.emergency,
                  ground: circle,
                  colour: sign,
                  size: isLow ? 44 : 64,
                  // Somebody is called: at the server, or everywhere at the team.
                  rings: const {
                    HelpState.sending,
                    HelpState.ringing,
                    HelpState.unanswered,
                    HelpState.abandoned,
                  }.contains(state),
                ),
              ),
              Text(
                title,
                textAlign: TextAlign.center,
                style: (isLow ? LookType.captain : LookType.cardTitle).copyWith(color: words),
              ),
              Text(
                text,
                textAlign: TextAlign.center,
                style: LookType.text.copyWith(color: words),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _placeless(Texts texts) => alarm.isRefused ? texts.helpPlacelessRefused : texts.helpPlacelessWhat;
}

class _Sign extends StatefulWidget {
  const _Sign(
    this.icon, {
    required this.ground,
    required this.colour,
    required this.size,
    required this.rings,
  });
  final LookShape icon;
  final Color ground;
  final Color colour;
  final double size;
  final bool rings;

  @override
  State<_Sign> createState() => _SignState();
}

class _SignState extends State<_Sign> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.alarmRings);

  void _follow() {
    if (!widget.rings || MediaQuery.disableAnimationsOf(context)) {
      _time.stop();
    } else if (!_time.isAnimating) {
      _time.repeat();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _follow();
  }

  @override
  void didUpdateWidget(_Sign old) {
    super.didUpdateWidget(old);
    _follow();
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
    painter: widget.rings && !MediaQuery.disableAnimationsOf(context) ? _Rings(_time, widget.ground) : null,
    child: Pops(
      child: Container(
        width: widget.size,
        height: widget.size,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: widget.ground),
        child: LookIcon(widget.icon, colour: widget.colour, size: widget.size * .54),
      ),
    ),
  );
}

/// Two circles that leave the sign, one half a time after the other.
class _Rings extends CustomPainter {
  _Rings(this.time, this.colour) : super(repaint: time);
  final Animation<double> time;
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    for (final after in const [0.0, .5]) {
      final at = Curves.easeOut.transform((time.value + after) % 1);
      canvas.drawCircle(
        size.center(Offset.zero),
        size.width / 2 * (1 + .7 * at),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..color = colour.withValues(alpha: .7 * (1 - at)),
      );
    }
  }

  @override
  bool shouldRepaint(_Rings old) => old.colour != colour;
}
