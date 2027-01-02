import 'dart:math';
import 'dart:typed_data';

import 'package:flutter/rendering.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Problem;

import '../amount.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../while_seen.dart';
import 'cars.dart';
import 'map_scene.dart' show Spot;
import 'places.dart';
import 'ride.dart';

/// From the contents of a page to the edge of the screen.
const pageEdge = 20.0;

/// The paper of a page lies over the lower edge of its map.
const _overlap = 26.0;

/// The floating bar with what is around it, and the banner of a ride above that.
const _underBar = 124.0;
const _underBanner = 190.0;

/// Also at 1.3, the largest that many phones offer.
bool hasLargeText(BuildContext context) => MediaQuery.textScalerOf(context).scale(1) >= 1.25;

/// On a short phone everything stands closer together.
bool isLowScreen(BuildContext context) => MediaQuery.sizeOf(context).height <= 700;

TextStyle _soft(BuildContext context, TextStyle style) =>
    Driving.style(context, style).copyWith(color: coloursOf(context).soft);

/// What helps to understand, below or between the important things.
class Say extends StatelessWidget {
  const Say(this.text, {this.isCentred = false, super.key});
  final String text;
  final bool isCentred;

  @override
  Widget build(BuildContext context) =>
      Text(text, textAlign: isCentred ? TextAlign.center : null, style: _soft(context, LookType.text));
}

/// The question or the name of a page.
class PageTitle extends StatelessWidget {
  const PageTitle(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(text, style: LookType.pageTitle.copyWith(color: coloursOf(context).ink)),
  );
}

/// The round way back, on the left as on the pages of the sign-in.
class BackPress extends StatelessWidget {
  const BackPress(this.onBack, {super.key});
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: Texts.of(context).back,
      onPress: onBack,
      corners: corners,
      child: Container(
        width: LookSize.touch,
        height: LookSize.touch,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: colours.card, borderRadius: corners),
        child: LookIcon(LookIcons.forward, colour: colours.ink, line: 2),
      ),
    );
  }
}

/// Always at the top, and never scrolled away.
class PageTop extends StatelessWidget {
  const PageTop({required this.onBack, this.title, this.text, this.start, super.key});

  final String? title;

  /// Below the title, softer: how things stand with whoever the page is about.
  final String? text;

  /// Across from the way back: what else can be done with whoever the page is about.
  final Widget? start;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(16, 14 + MediaQuery.paddingOf(context).top, 16, 6),
    child: Row(
      spacing: LookSpace.tight,
      children: [
        SizedBox(width: LookSize.touch, child: start),
        Expanded(
          child: title == null
              ? const SizedBox()
              : Semantics(
                  header: true,
                  child: Column(
                    children: [
                      Text(
                        title!,
                        textAlign: TextAlign.center,
                        style: LookType.strong.copyWith(color: coloursOf(context).ink),
                      ),
                      if (text case final text?)
                        Text(text, textAlign: TextAlign.center, style: _soft(context, LookType.small)),
                    ],
                  ),
                ),
        ),
        BackPress(onBack),
      ],
    ),
  );
}

/// What scrolls does not run through the time and the battery.
class ClearOfStatusBar extends StatefulWidget {
  const ClearOfStatusBar({required this.child, this.from = 0, this.colour, super.key});
  final Widget child;

  /// Of the page, where it is not paper.
  final Color? colour;

  /// How far the page scrolls before its words reach the bar.
  final double from;

  @override
  State<ClearOfStatusBar> createState() => _ClearOfStatusBarState();
}

class _ClearOfStatusBarState extends State<ClearOfStatusBar> {
  bool _isUnder = false;

  @override
  Widget build(BuildContext context) => NotificationListener<ScrollUpdateNotification>(
    onNotification: (moved) {
      final isUnder = moved.metrics.axis == Axis.vertical && moved.metrics.pixels > widget.from;
      if (moved.metrics.axis == Axis.vertical && isUnder != _isUnder) setState(() => _isUnder = isUnder);
      return false;
    },
    child: Stack(
      children: [
        widget.child,
        if (_isUnder)
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: MediaQuery.paddingOf(context).top,
            child: ColoredBox(color: widget.colour ?? coloursOf(context).ground),
          ),
      ],
    ),
  );
}

/// A page of paper: what stands on it scrolls, and what is to be done stays below.
class PaperPage extends StatelessWidget {
  const PaperPage({
    required this.children,
    this.top,
    this.foot = const [],
    this.isMiddle = false,
    this.isTab = false,
    this.hasBanner = false,
    this.gap,
    this.colour,
    super.key,
  });

  final Widget? top;
  final List<Widget> children;

  /// The buttons.
  final List<Widget> foot;

  /// Its contents stand in the middle of the height.
  final bool isMiddle;

  /// The floating bar lies over its lower edge.
  final bool isTab;
  final bool hasBanner;
  final double? gap;

  /// Where it is not paper that shows through.
  final Color? colour;

  @override
  Widget build(BuildContext context) {
    final phone = MediaQuery.paddingOf(context);
    return Column(
      children: [
        ?top,
        Expanded(
          child: LayoutBuilder(
            builder: (context, space) => ClearOfStatusBar(
              from: top == null ? 8 : double.infinity,
              colour: colour,
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  pageEdge,
                  top == null ? 22 + phone.top : LookSpace.tight,
                  pageEdge,
                  isTab ? (hasBanner ? _underBanner : _underBar) + phone.bottom : LookSpace.near,
                ),
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: isMiddle ? max(0, space.maxHeight - 40) : 0),
                  child: Column(
                    mainAxisAlignment: isMiddle ? MainAxisAlignment.center : MainAxisAlignment.start,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: gap ?? 14,
                    children: children,
                  ),
                ),
              ),
            ),
          ),
        ),
        if (foot.isNotEmpty) Foot(children: foot),
      ],
    );
  }
}

/// The buttons at the lower edge, always within reach of the thumb.
class Foot extends StatelessWidget {
  const Foot({required this.children, super.key});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(pageEdge, 10, pageEdge, 14 + MediaQuery.paddingOf(context).bottom),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 10, children: children),
  );
}

/// A map with paper over its lower edge. The map takes what the paper leaves, or a [share] of the page; on a
/// screen that is too short for both, the page scrolls.
class MapPage extends StatelessWidget {
  const MapPage({
    required this.map,
    required this.children,
    this.onMap = const [],
    this.foot = const [],
    this.share,
    this.least = 120,
    this.onBack,
    this.isTab = false,
    this.hasBanner = false,
    super.key,
  });

  final Widget map;

  /// What lies on the map, each with its own place.
  final List<Widget> onMap;
  final List<Widget> children;
  final List<Widget> foot;
  final double? share;
  final double least;

  /// The way back stays at the top, also when the page scrolls.
  final VoidCallback? onBack;
  final bool isTab;
  final bool hasBanner;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    final page = Column(
      children: [
        Expanded(
          child: LayoutBuilder(
            builder: (context, space) {
              final height = space.maxHeight;
              final mapLeast = max(least, height * (share ?? 0));
              return ClearOfStatusBar(
                from: mapLeast - _overlap - MediaQuery.paddingOf(context).top,
                child: SingleChildScrollView(
                  physics: const ClampingScrollPhysics(),
                  child: _MapAndPaper(
                    height: height,
                    least: mapLeast,
                    children: [
                      Stack(fit: StackFit.expand, children: [map, ...onMap]),
                      Container(
                        constraints: BoxConstraints(
                          minHeight: share == null ? 0 : max(0, height - mapLeast + _overlap),
                        ),
                        padding: EdgeInsets.fromLTRB(
                          pageEdge,
                          20,
                          pageEdge,
                          isTab
                              ? (hasBanner ? _underBanner : _underBar) + bottom
                              : foot.isEmpty
                              ? 22 + bottom
                              : 2,
                        ),
                        decoration: BoxDecoration(
                          color: coloursOf(context).ground,
                          borderRadius: const BorderRadius.vertical(top: LookCorner.card),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          spacing: isLowScreen(context) ? LookSpace.tight : 14,
                          children: children,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        if (foot.isNotEmpty) Foot(children: foot),
      ],
    );
    final back = onBack;
    return back == null
        ? page
        : Stack(
            children: [
              page,
              PositionedDirectional(
                top: 14 + MediaQuery.paddingOf(context).top,
                end: 16,
                child: BackPress(back),
              ),
            ],
          );
  }
}

class _MapAndPaper extends MultiChildRenderObjectWidget {
  const _MapAndPaper({required this.height, required this.least, required super.children});

  final double height;
  final double least;

  @override
  _RenderMapAndPaper createRenderObject(BuildContext context) => _RenderMapAndPaper(height, least);

  @override
  void updateRenderObject(BuildContext context, _RenderMapAndPaper box) => box
    ..height = height
    ..least = least
    ..markNeedsLayout();
}

class _Place extends ContainerBoxParentData<RenderBox> {}

class _RenderMapAndPaper extends RenderBox
    with ContainerRenderObjectMixin<RenderBox, _Place>, RenderBoxContainerDefaultsMixin<RenderBox, _Place> {
  _RenderMapAndPaper(this.height, this.least);

  double height;
  double least;

  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _Place) child.parentData = _Place();
  }

  @override
  void performLayout() {
    final (map, paper) = (firstChild!, lastChild!);
    final width = constraints.maxWidth;
    paper.layout(BoxConstraints(minWidth: width, maxWidth: width), parentUsesSize: true);
    final high = max(least, height - paper.size.height + _overlap);
    map.layout(BoxConstraints.tightFor(width: width, height: high));
    (paper.parentData! as _Place).offset = Offset(0, high - _overlap);
    size = constraints.constrain(Size(width, high - _overlap + paper.size.height));
  }

  @override
  void paint(PaintingContext context, Offset offset) => defaultPaint(context, offset);

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      defaultHitTestChildren(result, position: position);
}

/// A row with an icon that leads on or changes something.
class LineRow extends StatelessWidget {
  const LineRow({
    required this.icon,
    required this.title,
    required this.onPress,
    this.text,
    this.end,
    this.isYellow = false,
    this.isGood = false,
    this.isBad = false,
    this.isWarning = false,
    this.isAlone = false,
    this.isOn,
    super.key,
  });

  /// For a row that switches something.
  final bool? isOn;
  final LookShape icon;
  final String title;
  final String? text;
  final Widget? end;

  /// Null where nothing can be done now.
  final VoidCallback? onPress;
  final bool isYellow;

  /// What it asks for is there.
  final bool isGood;

  /// What stands below the title asks for something.
  final bool isBad;

  /// Something runs out.
  final bool isWarning;

  /// Not in a group: it brings its own card.
  final bool isAlone;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final corners = isAlone ? const BorderRadius.all(LookCorner.choice) : BorderRadius.zero;
    return Pressable(
      label: [title, text].nonNulls.join(Texts.of(context).comma),
      onPress: onPress,
      isTicked: isOn,
      isWide: true,
      corners: corners,
      child: Container(
        constraints: const BoxConstraints(minHeight: 62),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 9),
        decoration: isAlone ? BoxDecoration(color: colours.card, borderRadius: corners) : null,
        child: Row(
          spacing: LookSpace.close,
          children: [
            Container(
              width: 42,
              height: 42,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: isYellow
                    ? colours.brand
                    : isGood
                    ? colours.goodGround
                    : isWarning
                    ? colours.warnGround
                    : colours.ground,
                borderRadius: const BorderRadius.all(LookCorner.tile),
              ),
              child: LookIcon(
                icon,
                colour: isYellow
                    ? colours.onBrand
                    : isGood
                    ? colours.good
                    : isWarning
                    ? colours.warn
                    : colours.ink,
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  if (text case final text?)
                    Text(
                      text,
                      style: isBad
                          ? LookType.small.copyWith(color: colours.bad)
                          : _soft(context, LookType.small),
                    ),
                ],
              ),
            ),
            end ?? const Onward(),
          ],
        ),
      ),
    );
  }
}

/// A question that waits for whoever holds the phone. It is yellow, because it comes before everything else.
class YellowTile extends StatelessWidget {
  const YellowTile({
    required this.icon,
    required this.title,
    required this.text,
    required this.onPress,
    super.key,
  });
  final LookShape icon;
  final String title;
  final String text;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final ink = LookColours.day.onBrand;
    const corners = BorderRadius.all(LookCorner.card);
    return Pressable(
      label: [title, text].join(Texts.of(context).comma),
      onPress: onPress,
      isWide: true,
      corners: corners,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.row),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
        decoration: BoxDecoration(color: LookColours.day.brandPale, borderRadius: corners),
        child: Row(
          spacing: LookSpace.close,
          children: [
            // Large letters need its room.
            if (!hasLargeText(context))
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: ink, borderRadius: const BorderRadius.all(LookCorner.tile)),
                child: LookIcon(icon, colour: LookColours.day.brand),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: ink)),
                  Text(text, style: LookType.small.copyWith(color: ink)),
                ],
              ),
            ),
            LookIcon(LookIcons.onward, colour: ink, size: 20, line: 2.5),
          ],
        ),
      ),
    );
  }
}

/// Something lies behind it.
class Onward extends StatelessWidget {
  const Onward({super.key});

  @override
  Widget build(BuildContext context) =>
      LookIcon(LookIcons.onward, colour: coloursOf(context).soft, size: 20, line: 2.5);
}

class PaperCard extends StatelessWidget {
  const PaperCard({
    required this.child,
    this.padding = const EdgeInsets.symmetric(vertical: LookSpace.close, horizontal: LookSpace.near),
    super.key,
  });
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: coloursOf(context).card,
      borderRadius: const BorderRadius.all(LookCorner.card),
    ),
    child: child,
  );
}

/// Rows that belong together, with the word for them.
class Group extends StatelessWidget {
  const Group({required this.children, this.title, super.key});
  final String? title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: LookSpace.tight,
    children: [
      if (title case final title?) SmallTitle(title),
      PaperCard(
        padding: EdgeInsets.zero,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final (at, row) in children.indexed)
              DecoratedBox(
                position: DecorationPosition.foreground,
                decoration: BoxDecoration(
                  border: at == 0 ? null : Border(top: BorderSide(color: coloursOf(context).line)),
                ),
                child: row,
              ),
          ],
        ),
      ),
    ],
  );
}

class SmallTitle extends StatelessWidget {
  const SmallTitle(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) =>
      Semantics(header: true, child: Text(text, style: _soft(context, LookType.label)));
}

/// The price beside its name. What does not fit beside each other stands below each other.
class NameAndValue extends StatelessWidget {
  const NameAndValue(this.name, this.value, {this.isLtr = false, this.isLarge = false, super.key});
  final String name;
  final String value;
  final bool isLtr;

  /// What the others add up to.
  final bool isLarge;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Wrap(
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: LookSpace.close,
      children: [
        Text(name, style: _soft(context, LookType.text)),
        // An amount wider than the line gets smaller, because a break would fall inside its currency.
        if (value.endsWith(currency))
          FittedBox(fit: BoxFit.scaleDown, child: _value(context))
        else
          _value(context),
      ],
    ),
  );

  Widget _value(BuildContext context) => Text(
    isLtr ? '\u2066$value\u2069' : value,
    style: (isLarge ? LookType.cardTitle : LookType.strong).copyWith(color: coloursOf(context).ink),
  );
}

/// From and to, joined by the road between them.
class JourneyCard extends StatelessWidget {
  const JourneyCard({
    required this.from,
    required this.to,
    this.onFrom,
    this.onTo,
    this.isPlain = false,
    this.moves = true,
    super.key,
  });

  final String from;
  final String to;
  final VoidCallback? onFrom;
  final VoidCallback? onTo;

  /// On a ticket, which is a card already.
  final bool isPlain;

  /// Nothing moves beside a trip that is over.
  final bool moves;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return JourneyFrame(
      isPlain: isPlain,
      moves: moves,
      from: _End(texts.from, from, onFrom),
      to: _End(texts.to, to, onTo),
    );
  }
}

/// The two rows of a journey with the road beside them.
class JourneyFrame extends StatelessWidget {
  const JourneyFrame({
    required this.from,
    required this.to,
    this.isPlain = false,
    this.moves = true,
    this.hasEdge = false,
    super.key,
  });

  final Widget from;
  final Widget to;
  final bool isPlain;
  final bool moves;

  /// Somebody writes in it.
  final bool hasEdge;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      padding: isPlain
          ? EdgeInsets.zero
          : const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 6),
      decoration: isPlain
          ? null
          : BoxDecoration(color: colours.card, borderRadius: const BorderRadius.all(LookCorner.journey)),
      foregroundDecoration: hasEdge
          ? BoxDecoration(
              borderRadius: const BorderRadius.all(LookCorner.journey),
              border: Border.all(color: colours.ink, width: 2.5),
            )
          : null,
      child: Stack(
        children: [
          PositionedDirectional(
            start: 0,
            top: isPlain ? 16 : 18,
            bottom: isPlain ? 16 : 18,
            width: 14,
            child: ExcludeSemantics(
              child: WhileSeen(
                child: _RoadBeside(moves: moves, colours: colours),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsetsDirectional.only(start: 26),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                from,
                Container(height: 1, color: colours.line),
                to,
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _End extends StatelessWidget {
  const _End(this.name, this.place, this.onPress);
  final String name;
  final String place;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final label = Text(name, style: _soft(context, LookType.small));
    final where = Text(
      place,
      style: LookType.label.copyWith(color: colours.ink, fontWeight: FontWeight.w700, height: 1.35),
    );
    final row = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 50),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          spacing: 6,
          children: [
            // Beside large words there is no room for the label.
            if (!hasLargeText(context)) SizedBox(width: 34, child: label),
            Expanded(
              child: hasLargeText(context)
                  ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [label, where])
                  : where,
            ),
            if (onPress != null)
              Text(
                texts.change,
                style: LookType.small.copyWith(
                  color: colours.link,
                  decoration: TextDecoration.underline,
                  decorationColor: colours.link,
                ),
              ),
          ],
        ),
      ),
    );
    return onPress == null
        ? MergeSemantics(child: row)
        : Pressable(label: texts.changeThis(name, place), onPress: onPress, isWide: true, child: row);
  }
}

class _RoadBeside extends StatefulWidget {
  const _RoadBeside({required this.moves, required this.colours});
  final bool moves;
  final LookColours colours;

  @override
  State<_RoadBeside> createState() => _RoadBesideState();
}

class _RoadBesideState extends State<_RoadBeside> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _move();
  }

  @override
  void didUpdateWidget(_RoadBeside old) {
    super.didUpdateWidget(old);
    _move();
  }

  void _move() {
    if (!widget.moves || MediaQuery.disableAnimationsOf(context)) {
      _time.stop();
    } else if (!_time.isAnimating) {
      _time.repeat();
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(painter: _RoadPainter(_time, widget.colours));
}

class _RoadPainter extends CustomPainter {
  _RoadPainter(this.time, this.colours) : super(repaint: time);
  final Animation<double> time;
  final LookColours colours;

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.width / 2;
    canvas.drawCircle(
      Offset(middle, 7),
      5,
      Paint()
        ..color = colours.ink
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4,
    );
    final end = Rect.fromCenter(center: Offset(middle, size.height - 7), width: 12, height: 12);
    final corners = RRect.fromRectAndRadius(end, LookCorner.goal);
    canvas
      ..drawRRect(corners, Paint()..color = LookColours.day.brand)
      ..drawRRect(
        corners,
        Paint()
          ..color = colours.ink
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5,
      )
      ..save()
      ..clipRect(Rect.fromLTRB(0, 19, size.width, size.height - 19));
    for (var y = 19 + (time.value - 1) * 10; y < size.height; y += 10) {
      canvas.drawRect(Rect.fromLTWH(middle - 1.5, y, 3, 5), Paint()..color = colours.edge);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_RoadPainter old) => old.colours != colours;
}

/// The picture of a person, or the first letter of their name.
class Face extends StatelessWidget {
  const Face({required this.name, this.photo, this.size = 52, super.key});
  final String name;
  final Uint8List? photo;
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: MediaQuery.withNoTextScaling(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(shape: BoxShape.circle, color: LookColours.day.brand),
        child: photo == null
            ? Text(
                name.characters.firstOrNull ?? '',
                style: LookType.strong.copyWith(
                  color: LookColours.day.onBrand,
                  fontSize: size * .44,
                  height: 1.3,
                ),
              )
            : Image.memory(
                photo!,
                width: size,
                height: size,
                fit: BoxFit.cover,
                gaplessPlayback: true,
                errorBuilder: (_, _, _) => PassengerMark(colour: LookColours.day.onBrand, width: size * .6),
              ),
      ),
    ),
  );
}

/// A small choice or a shortcut, as wide as its words.
class Pill extends StatelessWidget {
  const Pill({
    required this.text,
    required this.onPress,
    this.icon,
    this.isChosen,
    this.isTight = false,
    super.key,
  });
  final String text;
  final LookShape? icon;
  final bool? isChosen;

  /// Three of them stand side by side on a small phone.
  final bool isTight;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final isOn = isChosen ?? false;
    final words = isOn ? colours.card : colours.ink;
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: text,
      isSelected: isChosen,
      onPress: onPress,
      corners: corners,
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.press,
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: EdgeInsets.symmetric(horizontal: isTight ? 7 : LookSpace.close, vertical: 4),
        decoration: BoxDecoration(color: isOn ? colours.ink : colours.card, borderRadius: corners),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          spacing: isTight ? 5 : 7,
          children: [
            if (icon case final icon?) LookIcon(icon, colour: words, size: 21),
            Flexible(
              child: Text(
                text,
                textAlign: TextAlign.center,
                style: LookType.label.copyWith(color: words),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Which car, how it is paid, and the price.
class CarSummary extends StatelessWidget {
  const CarSummary({required this.type, required this.text, this.title, this.price, super.key});
  final CarType type;
  final String? title;
  final String text;
  final int? price;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final cost = price == null
        ? null
        : Text.rich(
            TextSpan(
              text: digits(price!),
              children: [TextSpan(text: '\u00a0$currency', style: _soft(context, LookType.small))],
            ),
            style: LookType.cardTitle.copyWith(color: colours.ink),
          );
    return MergeSemantics(
      child: PaperCard(
        child: Row(
          spacing: 14,
          children: [
            CarSide(type, width: 84),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title ?? carWord(Texts.of(context), type),
                    style: LookType.strong.copyWith(color: colours.ink),
                  ),
                  Text(text, style: _soft(context, LookType.small)),
                  if (hasLargeText(context)) ?cost,
                ],
              ),
            ),
            if (!hasLargeText(context)) ?cost,
          ],
        ),
      ),
    );
  }
}

/// A line that begins to move when it appears, larger than it ends.
class Pops extends StatelessWidget {
  const Pops({required this.child, super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: .4, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pops,
    curve: spring,
    builder: (context, size, child) => Transform.scale(scale: size, child: child),
    child: child,
  );
}

/// What a row turns on and off. The row itself is pressed.
class OnOff extends StatelessWidget {
  const OnOff({required this.isOn, super.key});
  final bool isOn;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final duration = MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pressEnds;
    return AnimatedContainer(
      duration: duration,
      width: 58,
      height: 34,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: isOn ? colours.brand : colours.ground,
        borderRadius: const BorderRadius.all(LookCorner.full),
        border: Border.all(color: isOn ? colours.brand : colours.edge, width: 2),
      ),
      child: AnimatedAlign(
        duration: duration,
        curve: spring,
        alignment: isOn ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
        child: Container(
          width: 22,
          height: 22,
          decoration: BoxDecoration(color: isOn ? colours.onBrand : colours.edge, shape: BoxShape.circle),
        ),
      ),
    );
  }
}

/// A question whose answer opens below it.
class Question extends StatelessWidget {
  const Question({
    required this.question,
    required this.answer,
    required this.isOpen,
    required this.onPress,
    super.key,
  });

  final String question;
  final String answer;
  final bool isOpen;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final duration = MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Pressable(
          label: [question, if (isOpen) texts.shut else texts.open].join(texts.comma),
          onPress: onPress,
          isWide: true,
          child: Container(
            constraints: const BoxConstraints(minHeight: 58),
            padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.tight),
            child: Row(
              spacing: LookSpace.close,
              children: [
                Expanded(
                  child: Text(question, style: LookType.strong.copyWith(color: colours.ink)),
                ),
                AnimatedRotation(
                  turns: isOpen ? -.25 : 0,
                  duration: duration,
                  curve: spring,
                  child: const Onward(),
                ),
              ],
            ),
          ),
        ),
        ClipRect(
          child: Growing(
            alignment: Alignment.topCenter,
            child: isOpen
                ? Padding(
                    padding: const EdgeInsets.fromLTRB(LookSpace.near, 0, LookSpace.near, 14),
                    child: Semantics(liveRegion: true, child: Say(answer)),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ),
      ],
    );
  }
}

/// Takes the size of its child by and by, and at once for whoever wants no motion: an [AnimatedSize] without a
/// duration changes itself while it is being laid out, which Flutter forbids.
class Growing extends StatelessWidget {
  const Growing({required this.alignment, required this.child, super.key});

  final Alignment alignment;
  final Widget child;

  @override
  Widget build(BuildContext context) => MediaQuery.disableAnimationsOf(context)
      ? child
      : AnimatedSize(duration: LookMotion.lineComes, curve: comes, alignment: alignment, child: child);
}

// --- words that several pages say

String carWord(Texts texts, CarType type) => switch (type) {
  CarType.taxi => texts.taxi,
  CarType.private => texts.privateCar,
};

/// Never exact to a metre: people do not measure their ways.
String farText(Texts texts, num metres) => metres >= 1000
    ? texts.kilometres((metres / 1000).toStringAsFixed(1))
    : texts.metres('${max(50, (metres / 50).round() * 50)}');

/// As short as it can be said, for a way that nobody measures: 46, 3 or 3.4 km.
String shortFar(Texts texts, num metres) {
  if (metres < 1000) return farText(texts, metres);
  final far = (metres / 1000).toStringAsFixed(metres < 10000 ? 1 : 0);
  return texts.kilometres(far.endsWith('.0') ? far.substring(0, far.length - 2) : far);
}

/// Where the captain comes. A point without a name is "your place now" only for somebody who stands there.
String startText(Texts texts, Place from, {required Spot? here}) =>
    from.name ?? (here != null && metresBetween(here, from.spot) > 300 ? texts.placeOnMap : texts.yourPlace);

String placeText(Texts texts, Place place) => place.name ?? texts.placeOnMap;

/// How long whoever asked too often for a captain in Aleppo waits: a minute, or until later today.
String askedTooOften(Texts texts, Problem problem, DateTime now) => switch (problem.waitsUntil) {
  final until? when until.difference(now) > const Duration(minutes: 2) => texts.askedTooOftenToday(
    syrianDeadline(texts, until, now),
  ),
  _ => texts.askedTooOften,
};

/// Where the car really stops. The phone may have an old list, and our record decides (RIDE-44): as soon as there is a
/// price, the page says the name and the point that it is for.
Place pricedPlace(Place chosen, Place? priced) => priced?.name == null
    ? chosen
    : Place(
        priced!.spot,
        priced.name,
        type: chosen.type,
        landmarkId: chosen.landmarkId,
        doorId: chosen.doorId,
      );

/// The door that was chosen is hidden by now, and another one stands in its place.
bool isOtherDoor(Place chosen, Place? priced) =>
    chosen.doorId != null &&
    priced != null &&
    priced.name != chosen.name &&
    metresBetween(chosen.spot, priced.spot) > 1;
