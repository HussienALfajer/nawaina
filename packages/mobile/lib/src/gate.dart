import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Joining;

import 'api.dart';
import 'app.dart';
import 'captain/joining/joining_shell.dart';
import 'captain/kept.dart';
import 'captain/shell.dart';
import 'customer/kept.dart';
import 'customer/shell.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'leaving/gone_page.dart';
import 'look_choice.dart';
import 'personal_shelf.dart';
import 'press_motion.dart';
import 'sign_in/sign_in.dart';
import 'signed_in.dart';
import 'theme.dart';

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

  /// Whoever has an application comes to the next page, and not into the city: that is for captains.
  late final _push = AnimationController(
    vsync: this,
    duration: LookMotion.pageWaits + LookMotion.pageComes,
    value: 1,
  );

  late SignedIn? _person = widget.person;

  /// Who is just leaving. Their page falls away.
  SignedIn? _leaving;
  String? _said;

  /// The account was deleted, and nobody has read so yet. Afterwards its page falls away.
  ({bool wasSuspended})? _gone;
  ({bool wasSuspended})? _goneFalls;

  /// It stays the same page while it falls away, and does not arrive again.
  final _gonePageKey = GlobalKey();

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
      if (status.isCompleted) setState(() => _leaving = _goneFalls = null);
    });
    _push.addStatusListener((status) {
      if (status.isCompleted) setState(() {});
    });
    if (_person != null) unawaited(_ask());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _entrance.dispose();
    _end.dispose();
    _push.dispose();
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
          // The page of the application says itself that it is over, with a greeting. As it is now: the work may have
          // begun since the question.
          isApplicant: _person!.isApplicant,
        );
        if (now.name == asked.name && now.number == asked.number) return;
        _change(now);
      case Refused(:final problem) when problem.reason == 'account_deleted':
        _goAway(wasSuspended: _kept.isSuspended);
      case Refused(:final problem) when problem.code == 'signed_out':
        final texts = Texts.of(context);
        _leave(switch (problem.reason) {
          'other_phone' => texts.signedOutByOtherPhone,
          'application_over' => texts.applicationOver,
          _ => texts.signedOut,
        });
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

  void _enterJoining(SignedIn person, Joining joining) {
    if (_kept case final KeptCaptain kept) {
      kept.joining.joining = joining;
      unawaited(_forgotten.then((_) => KeptSignIn.keep(person)).then((_) => kept.joining.keep()));
    }
    _said = null;
    if (!MediaQuery.disableAnimationsOf(context)) _push.forward(from: 0);
    setState(() => _person = person);
  }

  /// The work begins: the same phone and the same sign-in, and from now on a captain. The greeting falls away and the first
  /// page of the work lies under it.
  void _begin(String firstName, String lastName) {
    final applicant = _person;
    if (applicant == null) return;
    final kept = _kept as KeptCaptain;
    final captain = SignedIn(
      token: applicant.token,
      firstName: firstName,
      lastName: lastName,
      number: applicant.number,
    );
    unawaited(KeptSignIn.keep(captain).then((_) => kept.joining.clear()));
    _leavingKept = kept;
    _leavingPages = _pages;
    _pages = GlobalKey();
    setState(() {
      _leaving = applicant;
      _person = captain;
    });
    _fall();
    unawaited(_ask());
  }

  void _signOut() {
    final person = _person;
    if (person == null) return;
    // The phone forgets at once. The server hears of it when it can be reached, and otherwise the next
    // sign-in ends this one.
    unawaited(_api.leave(person.token));
    _leave(null);
  }

  void _goAway({required bool wasSuspended}) {
    if (_person == null) return;
    _gone = (wasSuspended: wasSuspended);
    _leave(null);
  }

  void _readGone() {
    setState(() {
      _goneFalls = _gone;
      _gone = null;
    });
    _fall();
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
    _push.value = 1;
    setState(() {
      _leaving = _person;
      _person = null;
      _said = said;
      _isEntering = false;
      _round++;
    });
    _fall();
  }

  /// What was there falls away, and what lies under it steps forward.
  void _fall() {
    if (MediaQuery.disableAnimationsOf(context)) {
      _end.value = 1;
      _leaving = _goneFalls = null;
    } else {
      _end.forward(from: 0);
    }
  }

  Widget _home(SignedIn person, {required bool isLeaving}) {
    final after = _isEntering && !isLeaving ? LookMotion.entranceContents : Duration.zero;
    final kept = isLeaving ? _leavingKept! : _kept;
    if (kept is KeptCaptain && person.isApplicant) {
      return JoiningShell(
        key: isLeaving ? _leavingPages : _pages,
        api: _api,
        person: person,
        kept: kept,
        isLeaving: isLeaving,
        onSignedOut: () => unawaited(_ask()),
        onSignOut: _signOut,
        onOver: () => _leave(null),
        onBegin: _begin,
      );
    }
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
        onGone: _goAway,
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
      onGone: _goAway,
    );
  }

  Widget _gonePage(({bool wasSuspended}) how) => GonePage(
    key: _gonePageKey,
    isCustomer: widget.app == MobileApp.customer,
    wasSuspended: how.wasSuspended,
    onDone: _readGone,
  );

  /// Always the same widgets around a page, whether it moves or not: otherwise it would be built anew.
  Widget _stepsForward({required Key key, required bool isComing, required Widget child}) => AnimatedBuilder(
    key: key,
    animation: Listenable.merge([_end, _push]),
    builder: (context, page) {
      final whole = _push.duration!.inMilliseconds;
      double part(int from, int length, Curve curve) =>
          curve.transform(((_push.value * whole - from) / length).clamp(0.0, 1.0));
      // Forward comes from the left, and the old page leaves to the right.
      final come = part(LookMotion.pageWaits.inMilliseconds, LookMotion.pageComes.inMilliseconds, comes);
      final out = _push.isAnimating ? part(0, LookMotion.pageLeaves.inMilliseconds, leaves) : 0.0;
      return IgnorePointer(
        ignoring: !isComing && _push.isAnimating,
        child: FractionalTranslation(
          translation: Offset(isComing ? -.3 * (1 - come) : .22 * out, 0),
          child: Opacity(
            opacity: isComing ? come : 1 - out,
            child: Transform.scale(scale: .94 + .06 * comes.transform(_end.value), child: page),
          ),
        ),
      );
    },
    child: child,
  );

  @override
  Widget build(BuildContext context) {
    final person = _person;
    final leaving = _leaving;
    return Stack(
      fit: StackFit.expand,
      children: [
        // Two pages that pass each other are both a little transparent.
        if (_push.isAnimating) ColoredBox(key: const ValueKey('ground'), color: coloursOf(context).ground),
        if (person != null)
          _stepsForward(
            key: const ValueKey('person'),
            isComing: true,
            child: _home(person, isLeaving: false),
          ),
        if (_gone case final gone? when person == null)
          _stepsForward(key: const ValueKey('gone'), isComing: true, child: _gonePage(gone))
        else if (person == null || _isEntering || _push.isAnimating)
          _stepsForward(
            key: ValueKey('sign-in $_round'),
            isComing: false,
            child: SignIn(
              api: _api,
              said: _said,
              entrance: _entrance,
              onEntered: _enter,
              onJoining: _enterJoining,
            ),
          ),
        if (leaving != null || _goneFalls != null)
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
                child: leaving == null ? _gonePage(_goneFalls!) : _home(leaving, isLeaving: true),
              ),
            ),
          ),
      ],
    );
  }
}
