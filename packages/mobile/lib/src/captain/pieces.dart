import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../customer/city_map.dart';
import '../customer/map_scene.dart';
import '../customer/pieces.dart';
import '../customer/places.dart';
import '../customer/rolling.dart';
import '../generated/look.dart';
import '../customer/ride.dart' show RideStage;
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../pressable.dart';
import '../safety/help.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'guide.dart';
import 'leading.dart';
import 'money/words.dart';
import 'session.dart';
import 'turn_bar.dart';
import 'way.dart';
import 'way_voice.dart';
import 'work.dart';

/// Built anew every second, for what counts up or down.
class EverySecond extends StatefulWidget {
  const EverySecond({required this.builder, super.key});
  final WidgetBuilder builder;

  @override
  State<EverySecond> createState() => _EverySecondState();
}

class _EverySecondState extends State<EverySecond> {
  late final Timer _timer = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));

  @override
  void initState() {
    super.initState();
    _timer;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context);
}

/// «4:07».
String clockOf(Duration time) {
  final seconds = max(0, time.inSeconds);
  return '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}';
}

/// How the last order ended for this captain.
String? wordOf(Texts texts, LastWord? said) => switch (said) {
  LastWord.taken => texts.offerTaken,
  LastWord.expired => texts.offerExpired,
  LastWord.cancelled => texts.offerCancelled,
  null => null,
};

/// The time that an offer has left, by the clock of the server. It empties and turns red near its end.
class Ring extends StatefulWidget {
  const Ring({required this.session, required this.offer, required this.stands, super.key});
  final CaptainSession session;
  final Offer offer;

  /// The captain has accepted, and nothing runs out any more.
  final bool stands;

  @override
  State<Ring> createState() => _RingState();
}

class _RingState extends State<Ring> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker((_) => _count());
  late Duration _left = _now;

  Duration get _now => widget.offer.endsAt.difference(widget.session.now);

  void _count() {
    if (widget.stands) return;
    final now = _now;
    // With "reduce motion" the ring goes in steps of a second.
    if (MediaQuery.disableAnimationsOf(context) && now.inSeconds == _left.inSeconds) return;
    setState(() => _left = now);
  }

  @override
  void initState() {
    super.initState();
    _ticker.start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final whole = widget.offer.endsAt.difference(widget.offer.sentAt);
    final seconds = max(0, (_left.inMilliseconds / 1000).ceil());
    final colour = seconds < 6 ? colours.bad : colours.ink;
    final size = isLowScreen(context) ? 54.0 : 64.0;
    return Semantics(
      label: Texts.of(context).secondsLeft(seconds),
      excludeSemantics: true,
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.3,
        child: CustomPaint(
          size: Size.square(size),
          painter: _RingPainter(
            (_left.inMilliseconds / max(1, whole.inMilliseconds)).clamp(0, 1),
            colour,
            colours.bone,
          ),
          child: SizedBox.square(
            dimension: size,
            child: Center(
              child: Text('$seconds', style: LookType.cardTitle.copyWith(color: colour)),
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.left, this.colour, this.empty);
  final double left;
  final Color colour;
  final Color empty;

  @override
  void paint(Canvas canvas, Size size) {
    final brush = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    final box = (Offset.zero & size).deflate(4);
    canvas
      ..drawOval(box, brush..color = empty)
      ..drawArc(box, -pi / 2, 2 * pi * left, false, brush..color = colour);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.left != left || old.colour != colour;
}

/// The customer: the first letter, the name, and what matters about them now.
class Who extends StatelessWidget {
  const Who({required this.name, required this.more, this.title, this.end, super.key});
  final String name;
  final Widget more;

  /// The name with something beside it.
  final Widget? title;

  /// What can be done about them.
  final Widget? end;

  @override
  Widget build(BuildContext context) => end == null
      ? _words(context)
      : Row(
          spacing: LookSpace.tight,
          children: [
            Expanded(child: _words(context)),
            end!,
          ],
        );

  Widget _words(BuildContext context) => MergeSemantics(
    child: Row(
      spacing: LookSpace.close,
      children: [
        if (!hasLargeText(context)) Face(name: name, size: 46),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              title ?? Text(name, style: LookType.captain.copyWith(color: coloursOf(context).ink)),
              DefaultTextStyle.merge(
                style: Driving.style(context, LookType.text).copyWith(color: coloursOf(context).soft),
                child: more,
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

/// What the customer wrote for the captain.
class NoteOfCustomer extends StatelessWidget {
  const NoteOfCustomer(this.note, {super.key});
  final String note;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
    decoration: BoxDecoration(
      color: coloursOf(context).chosenRow,
      borderRadius: const BorderRadius.all(LookCorner.digit),
    ),
    child: Text(
      Texts.of(context).noteOfCustomer(note),
      style: Driving.style(context, LookType.label).copyWith(color: coloursOf(context).ink),
    ),
  );
}

/// What was taken today and with how many rides.
class Today extends StatelessWidget {
  const Today({
    required this.received,
    required this.count,
    this.stays,
    this.onPress,
    this.isPlain = false,
    super.key,
  });
  final int received;
  final int count;
  final VoidCallback? onPress;

  /// On paper that is there already.
  final bool isPlain;

  /// The same without the commission. It takes the place of what was received, and is null as long as nobody knows it.
  final int? stays;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final number = LookType.cardTitle.copyWith(color: colours.ink);
    final (sum, rides) = stays == null
        ? (texts.receivedToday, texts.ridesToday)
        : (texts.stayedToday, texts.ridesOfToday);
    final shown = stays ?? received;
    Widget part(String name, Widget value) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: LookType.small.copyWith(color: colours.soft)),
          FittedBox(fit: BoxFit.scaleDown, child: value),
        ],
      ),
    );
    final row = IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          part(
            sum,
            Rolling(
              shown,
              style: number,
              end: currency,
              endStyle: LookType.small.copyWith(color: colours.soft),
            ),
          ),
          Container(
            width: 1.5,
            margin: const EdgeInsets.symmetric(horizontal: LookSpace.close),
            color: colours.line,
          ),
          // Whole rides, written by what writes amounts.
          part(rides, Rolling(count * 100, style: number)),
          if (onPress != null) const Center(child: Onward()),
        ],
      ),
    );
    if (isPlain) return row;
    final card = PaperCard(child: row);
    return onPress == null
        ? card
        : Pressable(
            label: ['$sum ${signed(shown)}', '$rides $count'].join(texts.comma),
            onPress: onPress,
            isWide: true,
            corners: const BorderRadius.all(LookCorner.card),
            child: card,
          );
  }
}

/// The picture, the title and the sentence in the middle of a page.
class InTheMiddle extends StatelessWidget {
  const InTheMiddle({required this.picture, required this.title, this.text, super.key});
  final Widget picture;
  final String title;
  final String? text;

  @override
  Widget build(BuildContext context) => Column(
    spacing: 14,
    children: [
      ExcludeSemantics(child: picture),
      Semantics(
        liveRegion: true,
        child: MergeSemantics(
          child: Column(
            spacing: LookSpace.tight,
            children: [
              Text(
                title,
                textAlign: TextAlign.center,
                style: LookType.pageTitle.copyWith(color: coloursOf(context).ink),
              ),
              if (text case final text?)
                Text(
                  text,
                  textAlign: TextAlign.center,
                  style: LookType.strong.copyWith(
                    color: coloursOf(context).soft,
                    fontWeight: LookType.text.fontWeight,
                  ),
                ),
            ],
          ),
        ),
      ),
    ],
  );
}

/// A round mark that springs up.
class RoundMark extends StatelessWidget {
  const RoundMark(this.icon, {required this.ground, required this.colour, this.size = 92, super.key});
  final LookShape icon;
  final Color ground;
  final Color colour;
  final double size;

  @override
  Widget build(BuildContext context) => Pops(
    child: Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(shape: BoxShape.circle, color: ground),
      child: LookIcon(icon, colour: colour, size: size / 2),
    ),
  );
}

/// The way on the map: the street in front of the car, or all of it.
class DriveMap extends StatefulWidget {
  const DriveMap({
    required this.session,
    required this.ride,
    required this.line,
    required this.onHelp,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;
  final List<Spot> line;
  final VoidCallback onHelp;

  /// So much of the page belongs to the map: the bar with the next turn, the buttons and some street between them stay
  /// free of the paper, also with the largest text.
  static double leastOf(BuildContext context) =>
      MediaQuery.paddingOf(context).top + (hasLargeText(context) ? 316 : 250);

  @override
  State<DriveMap> createState() => _DriveMapState();
}

class _DriveMapState extends State<DriveMap> {
  bool _showsAll = false;

  /// So much of the way in front of the car is seen before the street is known.
  static const _ahead = 350.0;

  /// The nearer the junction, the closer the street (Nav.tsx of the drawing).
  static double _wideFor(double metres) => switch (metres) {
    < 90 => 120,
    < 230 => 148,
    _ => 184,
  };

  /// Around a second turn that follows at once the arrow goes on. Otherwise it would lead past it.
  static double _endOfArrow(Way way, WayTurn turn) {
    final next = way.turns.elementAtOrNull(way.turns.indexOf(turn) + 1);
    return next != null && next.at - turn.until < 45 ? next.until + 20 : turn.until + 32;
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final DriveMap(:session, :ride) = widget;
    final leading = session.leading;
    final told = leading.told;
    final guide = leading.guide;
    final line = leading.line ?? widget.line;
    final now = clock.now();
    final isOn =
        guide != null &&
        guide.along != null &&
        guide.courseAt(now) != Course.off &&
        guide.away <= Guide.offAfter;
    final along = guide?.alongAt(now) ?? 0;
    // On the way the car stands on its street, also when the phone finds itself in the houses beside it.
    final here = isOn ? guide.way.spotAt(along) : guide?.spot ?? session.here;
    final isRiding = ride.wasDriven;
    final goal = isRiding ? ride.to.spot : ride.from.spot;
    final ahead = here == null ? null : aheadOn(line, here, _ahead);
    final followsCar = !_showsAll && here != null;
    StreetView? street;
    if (followsCar && guide != null && guide.along != null) {
      final next = guide.alongAt(now.add(LookMotion.street));
      street = StreetView(
        next: isOn ? guide.way.spotAt(next) : here,
        heading: isOn ? guide.way.bearingAt(next + 9) : guide.heading ?? guide.way.bearingAt(along),
        // A short map shows less of the street ahead. From further above it is enough again.
        ahead: switch (told) {
          // The junction and the street behind it stay below the bar.
          NextTurn(:final metres) when metres < 150 => metres + 30,
          _ => 0,
        },
        covered:
            MediaQuery.paddingOf(context).top +
            (isLowScreen(context) ? 86 : 104) * (hasLargeText(context) ? 1.35 : 1) +
            (told is NextTurn && (told.isNew || told.next != null) ? 40 : 0),
        metresWide: max(
          // The place itself is seen too, when it lies beside the street.
          told is ToTheEnd && told.metres < 120 ? min(told.beside.abs(), 150) * 2.6 : 0,
          (isLowScreen(context) ? 1.35 : 1) *
              _wideFor(switch (told) {
                NextTurn(:final metres) || ToTheEnd(:final metres) => metres,
                _ => double.infinity,
              }),
        ),
      );
    }
    return Stack(
      fit: StackFit.expand,
      children: [
        CityMap(
          MapScene(
            view: followsCar ? [here, ahead ?? goal] : [?here, goal, ...line],
            room: EdgeInsets.fromLTRB(56, told == null ? 52 : 150, 56, 56),
            start: isRiding ? null : goal,
            end: isRiding ? goal : null,
            route: line,
            car: here == null ? null : (type: ride.type, spot: here),
            isStale: session.isPlaceOld,
            carHeading: isOn ? guide.way.bearingAt(along) : guide?.heading,
            names: session.places.namesNear(here ?? goal).take(street == null ? 16 : 4).toList(),
            street: street,
            // On the street only what is seen of it.
            driven: guide?.along != null
                ? guide!.way.part(street == null ? 0 : max(0, along - 200), along)
                : const [],
            arrow: switch (told) {
              NextTurn(:final turn) when street != null => guide!.way.part(
                turn.at - 20,
                _endOfArrow(guide.way, turn),
              ),
              _ => const [],
            },
          ),
          creditAbove: 29,
        ),
        if (told != null)
          Positioned(
            top: 12 + MediaQuery.paddingOf(context).top,
            right: 12,
            // The other corner belongs to the button of emergencies.
            left: hasLargeText(context) ? 12 : 76,
            child: TurnBar(told: told, ride: ride),
          ),
        // With large text the bar needs the whole width, and the button stands on the other side of the lower edge.
        PositionedDirectional(
          top: hasLargeText(context) ? null : 14 + MediaQuery.paddingOf(context).top,
          bottom: hasLargeText(context) ? 52 : null,
          end: 16,
          child: HelpButton(session, onPress: widget.onHelp),
        ),
        PositionedDirectional(
          start: 12,
          bottom: 40,
          child: Flex(
            // With large text the bar needs the height.
            direction: hasLargeText(context) ? Axis.horizontal : Axis.vertical,
            mainAxisSize: MainAxisSize.min,
            spacing: 10,
            children: [
              if (chosenVoice != null)
                _OnTheMap(
                  icon: session.kept.voice == VoiceChoice.none ? LookIcons.voiceOff : LookIcons.voice,
                  label: session.kept.voice == VoiceChoice.none ? texts.voiceTurnOn : texts.voiceTurnOff,
                  onPress: session.muteVoice,
                ),
              _OnTheMap(
                icon: _showsAll ? LookIcons.myCarHere : LookIcons.wholeWay,
                label: _showsAll ? texts.followMyCar : texts.showWholeWay,
                onPress: () => setState(() => _showsAll = !_showsAll),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A round button on the map.
class _OnTheMap extends StatelessWidget {
  const _OnTheMap({required this.icon, required this.label, required this.onPress});
  final LookShape icon;
  final String label;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) => IconPress(
    label: label,
    onPress: onPress,
    child: Container(
      width: 50,
      height: 50,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: coloursOf(context).card,
        // White streets run below it by day, and by night the map is as dark as the button.
        border: Theme.brightnessOf(context) == Brightness.dark
            ? Border.all(color: coloursOf(context).edge)
            : null,
        boxShadow: [
          BoxShadow(
            color: LookColours.day.onBrand.withValues(alpha: .27),
            blurRadius: 18,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: LookIcon(icon, colour: coloursOf(context).ink),
    ),
  );
}

/// How long it still takes, how far it is, and when that is. On the way it changes at once.
class StillToGo extends StatelessWidget {
  const StillToGo({required this.session, required this.ride, super.key});
  final CaptainSession session;
  final CaptainRide ride;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final (:metres, :minutes) = session.wayTo(ride);
    final far = Text(
      farText(texts, metres),
      style: LookType.cardTitle.copyWith(color: minutes == null ? colours.ink : colours.soft, height: 1.25),
    );
    return MergeSemantics(
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: LookSpace.close,
        children: [
          if (minutes != null)
            Text(
              texts.minutes(minutes),
              style: (isLowScreen(context) ? LookType.wayMinutesLow : LookType.wayMinutes).copyWith(
                color: colours.ink,
              ),
            ),
          Column(
            crossAxisAlignment: hasLargeText(context) ? CrossAxisAlignment.start : CrossAxisAlignment.end,
            children: [
              far,
              if (minutes != null)
                Text(
                  texts.arriveAt(syrianTime(session.now.add(Duration(minutes: minutes)))),
                  style: LookType.driving.copyWith(color: colours.soft, height: 1.25),
                ),
              if (ride.stage == RideStage.accepted)
                if (ride.promisedAt case final promised?)
                  Text(
                    texts.promisedFor(syrianTime(promised)),
                    style: LookType.driving.copyWith(color: colours.soft, height: 1.25),
                  ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The names of the two ends with what is known about each, as large as an order needs it.
class EndOfOffer extends StatelessWidget {
  const EndOfOffer({required this.place, required this.how, super.key});
  final Place place;
  final String how;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 7),
    child: MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            placeText(Texts.of(context), place),
            style: LookType.strong.copyWith(color: coloursOf(context).ink),
          ),
          Text(how, style: LookType.driving.copyWith(color: coloursOf(context).ink, height: 1.35)),
        ],
      ),
    ),
  );
}

/// The lost connection, over the page and never on it.
class UnderStrip extends StatelessWidget {
  const UnderStrip({required this.strip, required this.child, super.key});
  final String? strip;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final strip = this.strip;
    final phone = MediaQuery.of(context);
    return Column(
      children: [
        Growing(
          alignment: Alignment.bottomCenter,
          child: strip == null
              ? const SizedBox(width: double.infinity)
              : Container(
                  color: colours.offline,
                  padding: EdgeInsets.fromLTRB(18, 9 + phone.padding.top, 18, 9),
                  child: Row(
                    spacing: 10,
                    children: [
                      LookIcon(LookIcons.offline, colour: colours.onOffline),
                      Expanded(
                        child: Semantics(
                          liveRegion: true,
                          child: Text(
                            '${Texts.of(context).offline}. $strip',
                            style: LookType.driving.copyWith(color: colours.onOffline, height: 1.35),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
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
