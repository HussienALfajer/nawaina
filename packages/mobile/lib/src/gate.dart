import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'app.dart';
import 'captain/kept.dart';
import 'captain/shell.dart';
import 'customer/kept.dart';
import 'customer/shell.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_choice.dart';
import 'personal_shelf.dart';
import 'press_motion.dart';
import 'sign_in/sign_in.dart';
import 'signed_in.dart';

/// Shows the sign-in or what is behind it, and the way between them.
class Gate extends StatefulWidget {
  const Gate({
    required this.app,
    required this.client,
    required this.person,
    required this.kept,
    required this.look,
    super.key,
  });

  final MobileApp app;
  final http.Client client;

  /// Who was signed in when the app was closed.
  final SignedIn? person;
  final Kept kept;
  final LookChoice? look;

  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> with TickerProviderStateMixin, WidgetsBindingObserver {
  late final _api = Api(widget.client, widget.app);
  late final _entrance = AnimationController(vsync: this, duration: LookMotion.entrance);
  late final _end = AnimationController(vsync: this, duration: LookMotion.endReveals, value: 1);

  late SignedIn? _person = widget.person;

  /// Who is just leaving. Their page falls away.
  SignedIn? _leaving;
  String? _said;

  /// The city is still over the page of the person.
  bool _isEntering = false;

  /// Counts the sign-ins, so that each begins with an empty page.
  int _round = 0;

  /// The pages of the person, which stay the same ones while they fall away.
  GlobalKey _pages = GlobalKey();
  GlobalKey _leavingPages = GlobalKey();
  Kept? _leavingKept;
  late Kept _kept = widget.kept;

  /// The phone is still forgetting the person before.
  Future<void> _forgotten = Future.value();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _entrance.addStatusListener((status) {
      if (status.isCompleted) setState(() => _isEntering = false);
    });
    _end.addStatusListener((status) {
      if (status.isCompleted) setState(() => _leaving = null);
    });
    if (_person != null) unawaited(_ask());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _entrance.dispose();
    _end.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(_ask());
  }

  /// Whether this phone is still the one of the person. Only our own server can say no: without internet, or
  /// behind the sign-in page of a café, they stay.
  Future<void> _ask() async {
    final asked = _person;
    if (asked == null) return;
    final answer = await _api.me(asked.token);
    if (!mounted || _person?.token != asked.token) return;
    switch (answer) {
      case Got(:final value):
        final now = SignedIn(
          token: asked.token,
          firstName: value.firstName,
          lastName: value.lastName,
          number: value.number,
        );
        if (now.name == asked.name && now.number == asked.number) return;
        _change(now);
      case Refused(:final problem) when problem.code == 'signed_out':
        final texts = Texts.of(context);
        _leave(problem.reason == 'other_phone' ? texts.signedOutByOtherPhone : texts.signedOut);
      case Failed():
        break;
    }
  }

  void _change(SignedIn now) {
    if (_person?.token != now.token) return;
    setState(() => _person = now);
    unawaited(KeptSignIn.keep(now));
  }

  void _enter(SignedIn person) {
    unawaited(_forgotten.then((_) => KeptSignIn.keep(person)));
    _said = null;
    if (MediaQuery.disableAnimationsOf(context)) {
      _entrance.value = 1;
    } else {
      _isEntering = true;
      _entrance.forward(from: 0);
    }
    setState(() => _person = person);
  }

  void _signOut() {
    final person = _person;
    if (person == null) return;
    // The phone forgets at once. The server hears of it when it can be reached, and otherwise the next
    // sign-in ends this one.
    unawaited(_api.leave(person.token));
    _leave(null);
  }

  void _leave(String? said) {
    // What is still being written must not arrive after the storage was emptied.
    _forgotten = _kept.end().then((_) => KeptSignIn.forget());
    _leavingKept = _kept;
    _kept = _kept.fresh();
    _leavingPages = _pages;
    _pages = GlobalKey();
    // A sheet of the person must not stay above the sign-in.
    Navigator.of(context).popUntil((route) => route.isFirst);
    _entrance.value = 0;
    setState(() {
      _leaving = _person;
      _person = null;
      _said = said;
      _isEntering = false;
      _round++;
    });
    if (MediaQuery.disableAnimationsOf(context)) {
      _end.value = 1;
      _leaving = null;
    } else {
      _end.forward(from: 0);
    }
  }

  Widget _home(SignedIn person, {required bool isLeaving}) {
    final after = _isEntering && !isLeaving ? LookMotion.entranceContents : Duration.zero;
    final kept = isLeaving ? _leavingKept! : _kept;
    if (kept is KeptCaptain) {
      return CaptainShell(
        key: isLeaving ? _leavingPages : _pages,
        api: _api,
        client: widget.client,
        person: person,
        kept: kept,
        look: widget.look,
        after: after,
        isLeaving: isLeaving,
        onSignedOut: () => unawaited(_ask()),
        onSignOut: _signOut,
      );
    }
    return CustomerShell(
      key: isLeaving ? _leavingPages : _pages,
      api: _api,
      client: widget.client,
      person: person,
      kept: kept as KeptCustomer,
      look: widget.look,
      after: after,
      isLeaving: isLeaving,
      onPerson: _change,
      onSignedOut: () => unawaited(_ask()),
      onSignOut: _signOut,
    );
  }

  @override
  Widget build(BuildContext context) {
    final person = _person;
    final leaving = _leaving;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (person != null) _home(person, isLeaving: false),
        if (person == null || _isEntering)
          AnimatedBuilder(
            key: ValueKey('sign-in $_round'),
            animation: _end,
            builder: (context, page) =>
                Transform.scale(scale: .94 + .06 * comes.transform(_end.value), child: page),
            child: SignIn(api: _api, said: _said, entrance: _entrance, onEntered: _enter),
          ),
        if (leaving != null)
          AnimatedBuilder(
            animation: _end,
            builder: (context, page) {
              final part =
                  (_end.value * LookMotion.endReveals.inMilliseconds / LookMotion.endFalls.inMilliseconds)
                      .clamp(0.0, 1.0);
              return FractionalTranslation(
                translation: Offset(0, 1.05 * leaves.transform(part)),
                child: page,
              );
            },
            child: IgnorePointer(child: ExcludeSemantics(child: _home(leaving, isLeaving: true))),
          ),
      ],
    );
  }
}
