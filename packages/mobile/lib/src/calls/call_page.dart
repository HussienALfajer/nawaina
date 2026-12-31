import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../button.dart';
import '../captain/pieces.dart' show EverySecond, clockOf;
import '../customer/phone.dart';
import '../customer/pieces.dart' show Face, hasLargeText, isLowScreen;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../pressable.dart';
import '../theme.dart';
import 'call_keeper.dart';
import 'call_phone.dart';
import 'call_ways.dart';

/// Grows over every page as long as there is a call, or its end has not been read.
class CallCover extends StatefulWidget {
  const CallCover(this.who, {required this.onWrite, this.isHeld = false, super.key});
  final WhoCalls who;

  /// Something lies in front that nobody may cover: the page of an alarm.
  final bool isHeld;

  /// Opens the conversation of the ride.
  final VoidCallback onWrite;

  @override
  State<CallCover> createState() => _CallCoverState();
}

class _CallCoverState extends State<CallCover> with SingleTickerProviderStateMixin {
  late final _time =
      AnimationController(vsync: this, duration: LookMotion.callComes, reverseDuration: LookMotion.pageFades)
        ..addStatusListener((status) {
          if (status.isDismissed && mounted) setState(() => _last = null);
        });

  CallStage? get _stage => widget.isHeld ? null : widget.who.calls.stage;

  /// The page as it was last, while it leaves.
  Widget? _last;
  CallStage? _before;

  @override
  void didUpdateWidget(CallCover old) {
    super.didUpdateWidget(old);
    _follow();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _follow();
  }

  /// Also from a sheet: a page that still stands there would hide the conversation.
  void _write() {
    final calls = widget.who.calls;
    if (calls.stage == CallStage.coming) calls.refuse();
    calls.closePage();
    widget.onWrite();
  }

  void _follow() {
    final stage = _stage;
    if ((stage == null) == (_before == null)) {
      _before = stage;
      return;
    }
    _before = stage;
    if (MediaQuery.disableAnimationsOf(context)) {
      _time.value = stage == null ? 0 : 1;
      if (stage == null) _last = null;
    } else if (stage == null) {
      unawaited(_time.reverse());
    } else {
      unawaited(_time.forward());
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final WhoCalls(:calls) = widget.who;
    if (_stage case final stage?) {
      _last = _CallPage(
        who: widget.who,
        stage: stage,
        sound: calls.sound,
        way: calls.way,
        isMuted: calls.isMuted,
        isAnswering: calls.isAnswering,
        since: calls.talksSince,
        onWrite: _write,
        // The sheets look like those of the other pages.
        ask: (what) => unawaited(showHindrance(context, widget.who, what, onWrite: _write)),
      );
    }
    final page = _last;
    if (page == null) return const SizedBox.shrink();
    final isLeaving = _stage == null;
    return IgnorePointer(
      ignoring: isLeaving,
      child: ExcludeSemantics(
        excluding: isLeaving,
        child: BlockSemantics(
          blocking: !isLeaving,
          child: AnimatedBuilder(
            animation: _time,
            // Back into the circle: faded, the words of two pages would stand on each other.
            builder: (context, page) => ClipPath(
              clipper: _Grows(_time.value, isLeaving: _time.status == AnimationStatus.reverse),
              child: page,
            ),
            child: page,
          ),
        ),
      ),
    );
  }
}

/// A circle from where the button of the call mostly stands.
class _Grows extends CustomClipper<Path> {
  /// The way back is the same movement again, not the film of it: it moves with the finger, not at its end.
  _Grows(double passed, {bool isLeaving = false})
    : part = isLeaving ? 1 - _curve.transform(1 - passed) : _curve.transform(passed);
  static const _curve = Cubic(.45, .05, .2, 1);
  final double part;

  @override
  Path getClip(Size size) {
    if (part == 1) return Path()..addRect(Offset.zero & size);
    final centre = Offset(size.width * .75, size.height * .65);
    return Path()..addOval(Rect.fromCircle(center: centre, radius: size.longestSide * 1.1 * part));
  }

  @override
  bool shouldReclip(_Grows old) => old.part != part;
}

class _CallPage extends StatelessWidget {
  const _CallPage({
    required this.who,
    required this.stage,
    required this.sound,
    required this.way,
    required this.isMuted,
    required this.isAnswering,
    required this.since,
    required this.onWrite,
    required this.ask,
  });
  final WhoCalls who;
  final CallStage stage;
  final CallSound sound;
  final CallWay way;
  final bool isMuted;
  final bool isAnswering;
  final DateTime? since;
  final VoidCallback onWrite;
  final ValueChanged<CallHindrance> ask;

  static const _day = LookColours.day;

  Future<void> _answer() async {
    if (await who.calls.answer() case final what?) ask(what);
  }

  Future<void> _again() async {
    if (await who.calls.begin() case final what?) ask(what);
  }

  @override
  Widget build(BuildContext context) {
    // Dark by day too: it is read beside the ear and at night in a car.
    final page = Theme(
      data: themeOf(Brightness.dark),
      child: Builder(
        builder: (context) => AnnotatedRegion(
          value: systemBarsOf(context).copyWith(systemNavigationBarColor: _day.onBrand),
          child: Material(color: _day.onBrand, child: _lay(context)),
        ),
      ),
    );
    return Semantics(
      scopesRoute: true,
      namesRoute: true,
      explicitChildNodes: true,
      label: Texts.of(context).callWith(who.calls.name),
      child: who.isCustomer ? page : Driving(child: page),
    );
  }

  Widget _lay(BuildContext context) {
    final texts = Texts.of(context);
    final isLarge = hasLargeText(context);
    final isHuge = MediaQuery.textScalerOf(context).scale(1) >= 1.6;
    final isLow = isLowScreen(context) || isLarge;
    final edges = MediaQuery.paddingOf(context);
    final foot = stage.isFailed
        ? _failed(context, texts)
        : stage == CallStage.coming
        ? _coming(texts)
        : stage == CallStage.over
        // They keep their place for the moment, so that nothing moves.
        ? ExcludeSemantics(
            child: IgnorePointer(child: Opacity(opacity: .4, child: _talking(texts))),
          )
        : _talking(texts);
    // Large letters need the room for the words. Then what can be done after a call stands below them.
    final scrolls = isLarge && stage.isFailed;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        LookSpace.edge,
        (isLow ? LookSpace.edge : 64) + edges.top,
        LookSpace.edge,
        30 + edges.bottom,
      ),
      child: Column(
        spacing: LookSpace.near,
        children: [
          Expanded(
            child: LayoutBuilder(
              builder: (context, room) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: room.maxHeight, minWidth: room.maxWidth),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    spacing: LookSpace.near,
                    children: [
                      // With large letters the room belongs to how the call stands.
                      if (!isHuge || stage != CallStage.talking)
                        Text(_kind(texts), textAlign: TextAlign.center, style: _soft(context)),
                      if (!isLarge || !isHuge && !stage.isFailed)
                        _face(isSmall: isLowScreen(context) && (isLarge || stage.isFailed)),
                      _words(context, texts),
                      if (scrolls) _others(context, texts),
                    ],
                  ),
                ),
              ),
            ),
          ),
          // What helps first is there without looking for it.
          if (scrolls) ?_first(texts) else foot,
        ],
      ),
    );
  }

  TextStyle _soft(BuildContext context) =>
      Driving.style(context, LookType.text).copyWith(color: _day.onDarkSoft);

  String _kind(Texts texts) => switch (stage) {
    CallStage.calling || CallStage.talking || CallStage.over => texts.callOverNawaina,
    CallStage.coming => who.isCustomer ? texts.captainCalls : texts.customerCalls,
    CallStage.cut => texts.callEnded,
    CallStage.noAnswer || CallStage.notReached => texts.callFailed,
  };

  bool get _isGone => stage == CallStage.talking && sound == CallSound.gone;

  Widget _face({required bool isSmall}) {
    final face = Face(name: who.calls.name, size: isSmall ? 72 : LookSize.callFace);
    return _Rings(
      isOn: stage == CallStage.calling || stage == CallStage.coming,
      child: stage.isFailed || stage == CallStage.over || _isGone
          ? Opacity(
              opacity: .55,
              child: ColorFiltered(
                colorFilter: const ColorFilter.matrix([
                  ...[.2126, .7152, .0722, 0, 0],
                  ...[.2126, .7152, .0722, 0, 0],
                  ...[.2126, .7152, .0722, 0, 0],
                  ...[0, 0, 0, 1, 0],
                ]),
                child: face,
              ),
            )
          : face,
    );
  }

  Widget _words(BuildContext context, Texts texts) {
    final name = who.calls.name;
    final (line, isBad, isOfNet) = howItStands(texts, who, stage, sound);
    final more = whatItMeans(texts, who, stage);
    return ConstrainedBox(
      // The same height while it rings and while they talk, so that the name does not jump with the answer.
      constraints: BoxConstraints(minHeight: stage.isFailed || hasLargeText(context) ? 0 : 150),
      child: Column(
        spacing: LookSpace.tight,
        children: [
          Text(
            name,
            textAlign: TextAlign.center,
            style: LookType.screenTitle.copyWith(color: _day.onDark),
          ),
          if (who.calls.lasted case final lasted? when stage == CallStage.over)
            Text(clockOf(lasted), style: Driving.style(context, LookType.text).copyWith(color: _day.onDark)),
          if (stage == CallStage.talking)
            EverySecond(
              builder: (context) => Text(
                clockOf(since == null ? Duration.zero : who.now.difference(since!)),
                style: Driving.style(context, LookType.text).copyWith(color: _day.onDark),
              ),
            ),
          Semantics(
            liveRegion: true,
            child: line == null
                ? const SizedBox.shrink()
                : LineComes(
                    key: ValueKey(line),
                    child: _Status(line, isBad: isBad, hasIcon: isOfNet),
                  ),
          ),
          if (more != null) Text(more, textAlign: TextAlign.center, style: _soft(context)),
        ],
      ),
    );
  }

  Widget _row(List<Widget> buttons) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [for (final button in buttons) Expanded(child: button)],
  );

  Widget _talking(Texts texts) => _row([
    _Round(
      icon: isMuted ? LookIcons.microphoneOff : LookIcons.microphone,
      word: texts.muteVoice,
      isOn: isMuted,
      onPress: who.calls.mute,
    ),
    _Round(
      icon: LookIcons.call,
      word: texts.endCall,
      ground: _day.danger,
      isLaidDown: true,
      onPress: who.calls.hangUp,
    ),
    _Round(
      icon: LookIcons.voice,
      word: texts.loudspeaker,
      isOn: way == CallWay.loudspeaker,
      onPress: who.calls.switchLoudspeaker,
    ),
  ]);

  Widget _coming(Texts texts) => _row([
    _Round(
      icon: LookIcons.call,
      word: texts.refuseCall,
      ground: _day.danger,
      isLaidDown: true,
      onPress: who.calls.refuse,
    ),
    _Round(icon: LookIcons.messages, word: texts.messageInstead, onPress: onWrite),
    _Round(
      icon: LookIcons.call,
      word: texts.takeCall,
      ground: _day.call,
      shakes: !isAnswering,
      onPress: () => unawaited(_answer()),
    ),
  ]);

  Widget _failed(BuildContext context, Texts texts) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: LookSpace.close,
    children: [?_first(texts), _others(context, texts)],
  );

  /// Whoever was not reached would not be reached a moment later either.
  bool get _canAgain => stage != CallStage.notReached;

  Widget? _first(Texts texts) {
    if (_canAgain) return Button(text: texts.callAgain, calls: true, onPress: () => unawaited(_again()));
    final phone = who.teamPhone;
    return phone == null ? null : _team(texts, phone);
  }

  Widget _team(Texts texts, String phone) =>
      Button(text: texts.callTeam, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)));

  Widget _others(BuildContext context, Texts texts) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: LookSpace.close,
    children: [
      if (who.teamPhone case final phone?) ...[
        if (_canAgain) _team(texts, phone),
        Text(texts.teamPassesOn(who.calls.name), textAlign: TextAlign.center, style: _soft(context)),
      ],
      Wrap(
        alignment: WrapAlignment.spaceEvenly,
        spacing: LookSpace.edge,
        children: [
          UnderlinedAction(texts.writeInstead, colour: _day.onDark, onPress: onWrite),
          UnderlinedAction(texts.closeCall, colour: _day.onDark, onPress: who.calls.closePage),
        ],
      ),
    ],
  );
}

/// How the call stands. What is wrong has a ground of its own, and not only another colour.
class _Status extends StatelessWidget {
  const _Status(this.text, {required this.isBad, required this.hasIcon});
  final String text;
  final bool isBad;
  final bool hasIcon;

  @override
  Widget build(BuildContext context) {
    final colour = isBad ? LookColours.night.warn : LookColours.day.onDark;
    final words = Text(
      text,
      textAlign: TextAlign.center,
      style: Driving.style(context, LookType.strong).copyWith(color: colour),
    );
    if (!isBad) return words;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.tight),
      decoration: BoxDecoration(
        color: LookColours.day.turnAfter,
        borderRadius: const BorderRadius.all(LookCorner.field),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: LookSpace.tight,
        children: [
          if (hasIcon) LookIcon(LookIcons.offline, colour: colour),
          Flexible(child: words),
        ],
      ),
    );
  }
}

/// One of the round buttons, with its word below it.
class _Round extends StatefulWidget {
  const _Round({
    required this.icon,
    required this.word,
    required this.onPress,
    this.ground,
    this.isOn,
    this.isLaidDown = false,
    this.shakes = false,
  });
  final LookShape icon;
  final String word;
  final VoidCallback onPress;
  final Color? ground;

  /// For one that stays pressed in.
  final bool? isOn;

  /// The receiver lies as on a telephone that is hung up.
  final bool isLaidDown;
  final bool shakes;

  @override
  State<_Round> createState() => _RoundState();
}

class _RoundState extends State<_Round> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.callShakes);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _follow();
  }

  @override
  void didUpdateWidget(_Round old) {
    super.didUpdateWidget(old);
    _follow();
  }

  void _follow() {
    if (!widget.shakes || MediaQuery.disableAnimationsOf(context)) {
      _time
        ..stop()
        ..value = 0;
    } else if (!_time.isAnimating) {
      unawaited(_time.repeat());
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  /// Still for half of the time, and then four times to and fro.
  double get _turned {
    final part = (_time.value - .5) / .5;
    return part <= 0 ? 0 : -sin(part * 4 * pi) * 12 * pi / 180;
  }

  @override
  Widget build(BuildContext context) {
    final isOn = widget.isOn ?? false;
    const day = LookColours.day;
    final sign = LookIcon(widget.icon, colour: isOn ? day.onBrand : day.onDark, size: LookSize.iconInCall);
    return Pressable(
      label: widget.word,
      isOn: widget.isOn,
      onPress: widget.onPress,
      corners: const BorderRadius.all(LookCorner.field),
      child: Column(
        spacing: LookSpace.tight,
        children: [
          AnimatedBuilder(
            animation: _time,
            builder: (context, circle) => Transform.rotate(angle: _turned, child: circle),
            child: Container(
              width: LookSize.callButton,
              height: LookSize.callButton,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: isOn ? day.onDark : widget.ground ?? day.turnAfter,
              ),
              child: widget.isLaidDown ? Transform.rotate(angle: 135 * pi / 180, child: sign) : sign,
            ),
          ),
          Text(
            widget.word,
            textAlign: TextAlign.center,
            // A third of a small phone: larger, a word would break in the middle.
            textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.6),
            style: Driving.style(context, LookType.label).copyWith(color: day.onDark),
          ),
        ],
      ),
    );
  }
}

/// Three circles leave the face of the other one, as long as it rings.
class _Rings extends StatefulWidget {
  const _Rings({required this.isOn, required this.child});
  final bool isOn;
  final Widget child;

  @override
  State<_Rings> createState() => _RingsState();
}

class _RingsState extends State<_Rings> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.pulse);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _follow();
  }

  @override
  void didUpdateWidget(_Rings old) {
    super.didUpdateWidget(old);
    _follow();
  }

  bool get _moves => widget.isOn && !MediaQuery.disableAnimationsOf(context);
  void _follow() {
    if (!_moves) {
      _time.stop();
    } else if (!_time.isAnimating) {
      unawaited(_time.repeat());
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      CustomPaint(painter: _moves ? _Waves(_time) : null, child: widget.child);
}

class _Waves extends CustomPainter {
  _Waves(this.time) : super(repaint: time);
  final Animation<double> time;

  @override
  void paint(Canvas canvas, Size size) {
    for (var wave = 0; wave < 3; wave += 1) {
      final at = (time.value + wave / 3) % 1;
      canvas.drawCircle(
        size.center(Offset.zero),
        size.width / 2 * (1 + 1.3 * at),
        Paint()..color = LookColours.day.brand.withValues(alpha: .4 * (1 - at)),
      );
    }
  }

  @override
  bool shouldRepaint(_Waves old) => false;
}
