import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../button.dart';
import '../calls/call_button.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'bubble.dart';
import 'talk.dart';
import 'write_field.dart';
import 'writing.dart';

/// What customer and captain of a ride write to each other, until it ends (RIDE-35, RIDE-36).
class RideTalkPage extends StatelessWidget {
  const RideTalkPage({
    required this.who,
    required this.name,
    required this.state,
    required this.onTeam,
    required this.onBack,
    required this.onCall,
    super.key,
  });
  final WhoWrites who;

  /// The first name of the other one.
  final String name;

  /// How far they are from each other. Null when the ride is over.
  final String? state;

  /// Leads to the conversation with the team.
  final VoidCallback onTeam;
  final VoidCallback onBack;
  final VoidCallback onCall;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final talk = who.writing.ride;
    final days = texts.afterDays(talk.keptDays);
    return _TalkPage(
      who: who,
      talk: talk,
      title: name,
      text: talk.isOpen ? state : texts.rideOver,
      name: name,
      note: who.isCustomer ? texts.numberHiddenFromCaptain(days) : texts.numberHiddenFromCustomer(days),
      quick: who.isCustomer
          ? [texts.quickComing, texts.quickWait, texts.quickWhereAreYou]
          : [texts.quickHere, texts.quickTwoMinutes, texts.quickWhereDoYouStand],
      last: talk.isOpen
          ? null
          : talk.closedAt == null
          ? texts.chatClosed
          : texts.chatClosedAt(Bubble.ltr(syrianTime(talk.closedAt!))),
      closed: talk.isOpen
          ? null
          : [Button(text: texts.writeToTeam, kind: ButtonKind.secondary, onPress: onTeam)],
      closedNote: who.isCustomer ? texts.teamTellsCaptain : texts.teamTellsCustomer,
      start: talk.isOpen ? CallButton(isSmall: true, onPress: onCall) : null,
      onBack: onBack,
    );
  }
}

/// The one lasting conversation with the team of Nawaina (F046).
class TeamTalkPage extends StatefulWidget {
  const TeamTalkPage({required this.who, required this.onBack, super.key});
  final WhoWrites who;
  final VoidCallback onBack;

  @override
  State<TeamTalkPage> createState() => _TeamTalkPageState();
}

class _TeamTalkPageState extends State<TeamTalkPage> {
  late final _team = widget.who.writing.team;

  @override
  void initState() {
    super.initState();
    _team.look(isOpen: true);
  }

  @override
  void dispose() {
    _team.look(isOpen: false);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return _TalkPage(
      who: widget.who,
      talk: _team,
      title: texts.teamOfNawaina,
      name: texts.teamOfNawaina,
      note: texts.teamNote(texts.afterDays(_team.keptDays)),
      hasDays: true,
      quick: widget.who.isCustomer
          ? [texts.quickComplaint, texts.quickPrice, texts.quickApp]
          : [texts.quickNoOrders, texts.quickMap, texts.quickOtherCar],
      last: _team.isWaiting ? texts.teamHasIt : null,
      onBack: widget.onBack,
    );
  }
}

class _TalkPage extends StatefulWidget {
  const _TalkPage({
    required this.who,
    required this.talk,
    required this.title,
    required this.name,
    required this.note,
    required this.quick,
    required this.last,
    required this.onBack,
    this.text,
    this.closed,
    this.closedNote,
    this.start,
    this.hasDays = false,
  });
  final WhoWrites who;
  final Talk talk;
  final String title;
  final String? text;
  final String name;

  /// What has to be known before the first word.
  final String note;
  final List<String> quick;

  /// How the conversation stands, below its last message.
  final String? last;

  /// In place of the field, where nothing can be written any more.
  final List<Widget>? closed;

  /// Why somebody would press what stands there.
  final String? closedNote;
  final Widget? start;
  final bool hasDays;
  final VoidCallback onBack;

  @override
  State<_TalkPage> createState() => _TalkPageState();
}

class _TalkPageState extends State<_TalkPage> {
  final _scroll = ScrollController();

  /// Those that stood there when the page opened, and those that have landed since.
  Set<String>? _stood;
  final _landing = <String, Timer>{};

  /// It came while somebody looks. Once it stands, it does not land again when the page scrolls back to it.
  bool _comes(Said one) {
    if (_stood == null || _stood!.contains(one.key)) return false;
    _landing[one.key] ??= Timer(LookMotion.bubble, () => _stood!.add(one.key));
    return true;
  }

  @override
  void dispose() {
    for (final one in _landing.values) {
      one.cancel();
    }
    _scroll.dispose();
    super.dispose();
  }

  /// Somebody has it in front of them, so it is read.
  void _read() {
    if (!mounted) return;
    final state = WidgetsBinding.instance.lifecycleState;
    if (state == null || state == AppLifecycleState.resumed) widget.talk.read();
  }

  void _toEnd() {
    if (!_scroll.hasClients || _scroll.offset == 0) return;
    if (MediaQuery.disableAnimationsOf(context)) return _scroll.jumpTo(0);
    _scroll.animateTo(0, duration: LookMotion.lineComes, curve: Curves.ease);
  }

  /// The frame around the page keeps the height of the keyboard for itself, so the room that is left tells of it: also
  /// while the keyboard is on its way.
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, room) =>
        _page(context, isTyping: room.maxHeight < MediaQuery.sizeOf(context).height - 1),
  );

  Widget _page(BuildContext context, {required bool isTyping}) {
    final texts = Texts.of(context);
    final _TalkPage(:who, :talk) = widget;
    final said = talk.messages;
    if (talk.isKnown) _stood ??= {for (final one in said) one.key};
    WidgetsBinding.instance.addPostFrameCallback((_) => _read());
    final isOffline = who.isOffline;
    // The keyboard takes half of a small phone. Then what is written and what was said matter most, and that a message
    // waits is said below it.
    final isLarge = hasLargeText(context);
    final isCrowded = isLowScreen(context) && (isOffline || isTyping);
    final now = who.now;
    // From the last one upwards, so that the end stays in sight whatever comes.
    final closedNote = widget.closed == null ? null : widget.closedNote;
    final lines = <Widget>[
      // Large letters need the room for what was said, and whether the last of it arrived.
      if (closedNote != null && isLarge) Say(closedNote, isCentred: true),
      if (widget.last case final last?) _Line(last, key: ValueKey(last)),
      for (var at = said.length - 1; at >= 0; at -= 1) ...[
        Bubble(
          said[at],
          key: ValueKey(said[at].key),
          name: widget.name,
          isOffline: isOffline,
          comes: _comes(said[at]),
          onAgain: () => talk.sendAgain(said[at].unsent!),
        ),
        if (widget.hasDays && (at == 0 || nameOfSyrianDay(said[at - 1].at) != nameOfSyrianDay(said[at].at)))
          _Line(syrianDay(texts, said[at].at, now), isPlain: true),
      ],
      if (!talk.isKnown && !isOffline)
        const Padding(
          padding: EdgeInsets.all(LookSpace.edge),
          child: Center(child: NoonInCircle()),
        ),
      _Line(widget.note, isPlain: true),
    ];
    final page = Column(
      children: [
        PageTop(
          title: widget.title,
          text: isLarge && (isTyping || widget.closed != null) ? null : widget.text,
          start: widget.start,
          onBack: widget.onBack,
        ),
        Expanded(
          child: Align(
            alignment: Alignment.topCenter,
            child: ListView.separated(
              controller: _scroll,
              reverse: true,
              shrinkWrap: true,
              padding: const EdgeInsets.symmetric(horizontal: pageEdge, vertical: LookSpace.close),
              itemCount: lines.length,
              separatorBuilder: (_, _) => const SizedBox(height: LookSpace.close),
              itemBuilder: (_, at) => lines[at],
            ),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(
            pageEdge,
            LookSpace.tight,
            pageEdge,
            14 + MediaQuery.paddingOf(context).bottom,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.close,
            children: [
              if (isOffline && !(isTyping && isLarge))
                Notice(
                  kind: NoticeKind.offline,
                  text: [
                    if (widget.closed == null && (talk.isKnown || !isLarge)) texts.sendsAlone,
                    if (!talk.isKnown) texts.messagesComeLater,
                  ].join(' '),
                ),
              // It can close while somebody types, and for a moment both the keyboard and this want the room.
              if (closedNote != null && !isTyping && !isLarge) Say(closedNote, isCentred: true),
              ...?widget.closed,
              if (widget.closed == null)
                WriteField(talk, quick: isCrowded ? const [] : widget.quick, onSent: _toEnd),
            ],
          ),
        ),
      ],
    );
    return who.isCustomer ? page : Driving(child: page);
  }
}

class _Line extends StatelessWidget {
  const _Line(this.text, {this.isPlain = false, super.key});
  final String text;
  final bool isPlain;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final words = Text(
      text,
      textAlign: TextAlign.center,
      style: Driving.style(context, LookType.small).copyWith(color: colours.soft),
    );
    return isPlain
        ? words
        : Center(
            child: Semantics(
              liveRegion: true,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.tight),
                decoration: BoxDecoration(
                  color: colours.bone,
                  borderRadius: const BorderRadius.all(LookCorner.tile),
                ),
                child: words,
              ),
            ),
          );
  }
}
