import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'app.dart';
import 'generated/look.dart';
import 'home.dart';
import 'l10n/texts.dart';
import 'press_motion.dart';
import 'sign_in/sign_in.dart';
import 'signed_in.dart';

/// Shows the sign-in or what is behind it, and the way between them.
class Gate extends StatefulWidget {
  const Gate({required this.app, required this.client, required this.person, super.key});

  final MobileApp app;
  final http.Client client;

  /// Who was signed in when the app was closed.
  final SignedIn? person;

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
        setState(() => _person = now);
        await KeptSignIn.keep(now);
      case Refused(:final problem) when problem.code == 'signed_out':
        final texts = Texts.of(context);
        _leave(problem.reason == 'other_phone' ? texts.signedOutByOtherPhone : texts.signedOut);
      case Failed():
        break;
    }
  }

  void _enter(SignedIn person) {
    unawaited(KeptSignIn.keep(person));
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
    unawaited(KeptSignIn.forget());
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

  @override
  Widget build(BuildContext context) {
    final person = _person;
    final leaving = _leaving;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (person != null)
          Home(
            key: ValueKey('home $_round'),
            app: widget.app,
            person: person,
            after: _isEntering ? LookMotion.entranceContents : Duration.zero,
            onSignOut: _signOut,
          ),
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
            child: IgnorePointer(
              child: ExcludeSemantics(
                child: Home(app: widget.app, person: leaving, after: Duration.zero, onSignOut: () {}),
              ),
            ),
          ),
      ],
    );
  }
}
