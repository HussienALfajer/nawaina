import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../api.dart';
import '../app.dart';
import '../captain/joining/ask_page.dart';
import '../captain/joining/joining_api.dart' show joiningConsentVersion;
import '../captain/joining/pieces.dart' show showOffice;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../number.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../signed_in.dart';
import '../theme.dart';
import 'about_page.dart';
import 'city.dart';
import 'code_page.dart';
import 'number_page.dart';
import 'pages.dart';

/// After this another message can be asked for. The server decides how many a day.
const _newCodeAfter = Duration(seconds: 20);

enum _Page { number, code, ask, about }

/// Entry, number, code and, for whoever is new, the page about them: one paper below the city.
class SignIn extends StatefulWidget {
  const SignIn({
    required this.api,
    required this.onEntered,
    required this.onJoining,
    required this.entrance,
    this.said,
    super.key,
  });

  final Api api;

  /// Somebody is signed in. [entrance] runs from then on, and this page leaves with it.
  final ValueChanged<SignedIn> onEntered;

  /// Somebody who has an application and is no captain yet.
  final void Function(SignedIn person, Joining joining) onJoining;

  /// From 0 to 1 while the person enters. Stands at 0 before.
  final Animation<double> entrance;

  /// Why somebody who was signed in is here again.
  final String? said;

  @override
  State<SignIn> createState() => _SignInState();
}

class _SignInState extends State<SignIn> with WidgetsBindingObserver {
  final _number = TextEditingController();
  final _numberFocus = FocusNode();
  final _scroll = ScrollController();
  final _world = PassingWorld();
  final _about = AboutYou();
  // Later than this the person wants another message, and not the answer about the lost one.
  final _messageIntention = Intention(lasts: const Duration(minutes: 1));
  final _codeIntention = Intention();
  final _aboutIntention = Intention();

  /// The same pages go on while the city grows over them.
  final _pages = GlobalKey();

  _Page _page = _Page.number;
  Country _country = Country.of('SY');
  String _typedBefore = '';
  late String? _said = widget.said;

  /// Where the code went.
  ReadNumber? _sentTo;
  Timer? _countdown;
  int _secondsLeft = 0;

  bool _isSending = false;
  Failed<Object?>? _numberFailure;

  String _code = '';
  bool _isChecking = false;
  bool _isRight = false;
  bool _isDead = false;
  int _wrongTimes = 0;
  Failed<Object?>? _codeFailure;
  bool _canPaste = false;
  bool _nothingPasted = false;

  /// Lets a new customer send the page about them, once. It stays in the memory only.
  String? _formToken;
  bool _isSendingAbout = false;
  Failed<Object?>? _aboutFailure;

  final _joinIntention = Intention();
  bool _isStarting = false;
  Failed<Object?>? _startFailure;

  /// Where the office is and whom to call. Asked for once somebody wants to become a captain.
  final _home = ValueNotifier<Home?>(null);
  bool _isLookingHome = false;

  /// Goes into the greeting while the page leaves.
  String _firstName = '';

  bool get _isStill => MediaQuery.disableAnimationsOf(context);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _number.addListener(_onNumber);
    _numberFocus.addListener(_onFocus);
  }

  Future<void> _lookHome() async {
    if (_isLookingHome || _home.value != null) return;
    _isLookingHome = true;
    final answer = await widget.api.home();
    _isLookingHome = false;
    if (answer case Got(:final value) when mounted) _home.value = value;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _countdown?.cancel();
    _number.dispose();
    _numberFocus.dispose();
    _scroll.dispose();
    _about.dispose();
    _world.dispose();
    _home.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // The person may come back from the message with its code copied.
    if (state == AppLifecycleState.resumed && _page == _Page.code) unawaited(_lookForCopy());
  }

  void _onFocus() => setState(() {});

  void _onNumber() {
    if (_number.text == _typedBefore) return;
    _typedBefore = _number.text;
    _world.hurry(isComplete: readNumber(_number.text, _country.id).state == NumberState.good);
    if (_numberFailure != null || (_said != null && _number.text.isNotEmpty)) {
      setState(() {
        _numberFailure = null;
        _said = null;
      });
    }
  }

  // The number ------------------------------------------------------------------------------------------

  Future<void> _send(ReadNumber read) async {
    if (_isSending || !read.canBeSent) return;
    _numberFocus.unfocus();
    if (_sentTo?.number == read.number && _secondsLeft > 0 && !_isDead) {
      // That message is still on its way.
      _open(_Page.code);
      return;
    }
    setState(() {
      _isSending = true;
      _numberFailure = null;
    });
    final failure = await _askForCode(read);
    if (!mounted) return;
    setState(() {
      _isSending = false;
      _numberFailure = failure;
    });
    if (failure == null) _open(_Page.code);
  }

  /// Null when it was sent.
  Future<Failed<Object?>?> _askForCode(ReadNumber read) async {
    final number = read.number!;
    final answer = await widget.api.sendCode(number, key: _messageIntention.keyFor(number));
    if (!mounted) return null;
    switch (answer) {
      case Got():
        _messageIntention.end();
        setState(() {
          _sentTo = read;
          _code = '';
          _isDead = false;
          _codeFailure = null;
          _nothingPasted = false;
        });
        _count();
        return null;
      case final Failed<SignInCode> failed:
        if (_isAnswered(failed)) _messageIntention.end();
        return failed;
    }
  }

  /// A refusal is an answer. After a fault of the server nobody knows what it did, so the key stays.
  static bool _isAnswered(Failed<Object?> failed) => failed is Refused && failed.problem.status < 500;

  void _count() {
    _countdown?.cancel();
    _secondsLeft = _newCodeAfter.inSeconds;
    final began = DateTime.now();
    _countdown = Timer.periodic(const Duration(seconds: 1), (timer) {
      // Whoever reads the message in another app may stop the timer, but not the clock.
      final passed = max(timer.tick, DateTime.now().difference(began).inSeconds);
      setState(() => _secondsLeft = max(0, _newCodeAfter.inSeconds - passed));
      if (_secondsLeft == 0) timer.cancel();
    });
  }

  // The code --------------------------------------------------------------------------------------------

  void _onDigit(String digit) {
    if (_isChecking || _isRight) return;
    setState(() {
      // A whole one stands there only when nobody answered. Whoever types on begins again.
      _code = _code.length == codeLength ? digit : _code + digit;
      _nothingPasted = false;
    });
    if (_code.length == codeLength) unawaited(_check());
  }

  void _onErase() {
    if (_code.isNotEmpty) setState(() => _code = _code.substring(0, _code.length - 1));
  }

  Future<void> _lookForCopy() async {
    var hasCopy = false;
    try {
      // Only whether there is something: an iPhone asks the person before an app reads it.
      hasCopy = await Clipboard.hasStrings();
    } on Object {
      // Without a clipboard there is nothing to paste.
    }
    if (mounted) setState(() => _canPaste = hasCopy);
  }

  Future<void> _paste() async {
    final copied = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
    // While a new code is on its way, a copied one is the old one.
    if (!mounted || _isChecking || _isRight || _isDead || _isSending) return;
    final code = copiedCode(copied);
    setState(() {
      _nothingPasted = code == null;
      if (code != null) _code = code;
    });
    if (code != null) await _check();
  }

  Future<void> _check() async {
    final number = _sentTo!.number!;
    final code = _code;
    setState(() => _isChecking = true);
    final answer = await widget.api.enter(number, code, key: _codeIntention.keyFor('$number $code'));
    if (!mounted) return;
    switch (answer) {
      case Got(:final value):
        _codeIntention.end();
        // It worked once, so the same number needs a new message.
        _countdown?.cancel();
        setState(() {
          _secondsLeft = 0;
          _isChecking = false;
          _isRight = true;
          _codeFailure = null;
        });
        if (!_isStill) {
          await Future<void>.delayed(LookMotion.rightApart * codeLength + LookMotion.rightFill);
          if (!mounted) return;
        }
        final person = value.person;
        if (person != null) {
          _enter(value.token, person);
          return;
        }
        if (value.joining case final joining?) {
          _join(value.token, joining);
          return;
        }
        _formToken = value.token;
        _open(_isCaptain ? _Page.ask : _Page.about);
        if (_isCaptain) unawaited(_lookHome());
      case final Failed<PhoneSession> failed:
        if (_isAnswered(failed)) _codeIntention.end();
        final why = failed is Refused<PhoneSession> ? failed.problem.code : null;
        setState(() {
          _isChecking = false;
          _codeFailure = failed;
          // Without an answer nobody knows whether it is right, so it stays for another try.
          if (_isAnswered(failed)) _code = '';
          _wrongTimes++;
          _isDead = why == 'too_many_tries' || why == 'code_expired';
        });
    }
  }

  Future<void> _newCode() async {
    if (_isSending) return;
    setState(() => _isSending = true);
    final failure = await _askForCode(_sentTo!);
    if (!mounted) return;
    setState(() {
      _isSending = false;
      if (failure == null) return;
      _codeFailure = failure;
      _wrongTimes++;
    });
  }

  // Who somebody is -------------------------------------------------------------------------------------

  Future<void> _sendAbout() async {
    if (_isSendingAbout) return;
    FocusManager.instance.primaryFocus?.unfocus();
    final token = _formToken!;
    final body = _about.toBody();
    setState(() {
      _isSendingAbout = true;
      _aboutFailure = null;
    });
    final answer = await widget.api.signUp(
      token,
      body,
      key: _aboutIntention.keyFor('$token ${body.toJson()}'),
    );
    if (!mounted) return;
    setState(() => _isSendingAbout = false);
    switch (answer) {
      case Got(:final value) when value.person != null:
        _aboutIntention.end();
        _enter(value.token, value.person!);
      case Refused(:final problem) when problem.code == 'signed_out':
        // Too long on this page. What was typed stays for the next code.
        _aboutIntention.end();
        _said = Texts.of(context).signedOut;
        _open(_Page.number);
      case final Failed<PhoneSession> failed:
        if (_isAnswered(failed)) _aboutIntention.end();
        setState(() => _aboutFailure = failed);
      case Got():
        setState(() => _aboutFailure = const NotReachable<PhoneSession>());
    }
  }

  // To become a captain ---------------------------------------------------------------------------------

  Future<void> _start() async {
    if (_isStarting) return;
    final token = _formToken!;
    setState(() {
      _isStarting = true;
      _startFailure = null;
    });
    final answer = await widget.api.join(
      token,
      consentVersion: joiningConsentVersion,
      key: _joinIntention.keyFor(token),
    );
    if (!mounted) return;
    setState(() => _isStarting = false);
    switch (answer) {
      case Got(:final value) when value.joining != null:
        _joinIntention.end();
        _join(value.token, value.joining!);
      case Got(:final value) when value.person != null:
        // The office was faster, and there is a captain already.
        _joinIntention.end();
        _enter(value.token, value.person!);
      case Refused(:final problem) when problem.code == 'signed_out':
        _joinIntention.end();
        _said = Texts.of(context).signedOut;
        _open(_Page.number);
      case final Failed<PhoneSession> failed:
        if (_isAnswered(failed)) _joinIntention.end();
        setState(() => _startFailure = failed);
      case Got():
        setState(() => _startFailure = const NotReachable<PhoneSession>());
    }
  }

  void _join(String token, Joining joining) {
    _countdown?.cancel();
    widget.onJoining(
      SignedIn(
        token: token,
        firstName: joining.firstName ?? '',
        lastName: joining.lastName ?? '',
        number: _sentTo!.number!,
        isApplicant: true,
      ),
      joining,
    );
  }

  void _enter(String token, PhoneSessionPerson person) {
    _countdown?.cancel();
    setState(() => _firstName = person.firstName);
    _world.isEntering = true;
    widget.onEntered(
      SignedIn(token: token, firstName: person.firstName, lastName: person.lastName, number: person.number),
    );
  }

  // The pages -------------------------------------------------------------------------------------------

  void _open(_Page page) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      if (page == _Page.number) {
        _number.clear();
        _typedBefore = '';
      }
      if (page != _Page.about && page != _Page.ask) {
        _code = '';
        _isRight = false;
        _codeFailure = null;
        _nothingPasted = false;
        _formToken = null;
        _aboutFailure = null;
        _startFailure = null;
      }
      _page = page;
    });
    if (_scroll.hasClients) _scroll.jumpTo(0);
    if (page == _Page.code) unawaited(_lookForCopy());
  }

  /// Back to the number, which stands there as it was typed.
  void _back() {
    final isLeaving = _isRight && _page == _Page.code || widget.entrance.value > 0;
    if (_isChecking || _isSendingAbout || _isStarting || isLeaving) return;
    final typed = _number.text;
    _open(_Page.number);
    _typedBefore = typed;
    _number.text = typed;
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.entrance,
    builder: (context, _) {
      final passed = widget.entrance.value * LookMotion.entrance.inMilliseconds;
      return PopScope(
        canPop: _page == _Page.number,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _back();
        },
        child: AnnotatedRegion(
          value: systemBarsOf(context).copyWith(
            // Dark signs on the yellow day, light ones on the night of the captains.
            statusBarIconBrightness: _isCaptain ? Brightness.light : Brightness.dark,
            statusBarBrightness: _isCaptain ? Brightness.dark : Brightness.light,
          ),
          child: passed > 0 ? _leaving(context, passed) : _paged(context),
        ),
      );
    },
  );

  bool get _isCaptain => widget.api.app == MobileApp.captain;

  static bool _isLow(BuildContext context) => MediaQuery.sizeOf(context).height <= 700;

  /// The page of the code leaves room for a higher city, unless the bars of the phone or large text need it.
  bool _hasRoom(BuildContext context) =>
      _page == _Page.code &&
      MediaQuery.sizeOf(context).height - MediaQuery.viewPaddingOf(context).vertical >= 640 &&
      MediaQuery.textScalerOf(context).scale(1) <= 1.15;

  CityShape _shape(BuildContext context) {
    if (_page == _Page.number) return _numberFocus.hasFocus ? CityShape.writing : CityShape.large;
    if (!_isLow(context)) return CityShape.small;
    return _hasRoom(context) ? CityShape.lowWithSky : CityShape.low;
  }

  Widget _paged(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context).top;
    final colours = coloursOf(context);
    return Scaffold(
      backgroundColor: colours.ground,
      body: LayoutBuilder(
        builder: (context, space) => SingleChildScrollView(
          controller: _scroll,
          physics: const ClampingScrollPhysics(),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: space.maxHeight),
            child: IntrinsicHeight(
              child: TweenAnimationBuilder(
                tween: CityShapeTween(end: _shape(context)),
                duration: _isStill ? Duration.zero : LookMotion.cityShrinks,
                curve: comes,
                // The page is not laid out again by every frame of the city.
                child: _paper(context),
                builder: (context, shape, paper) => Stack(
                  fit: StackFit.passthrough,
                  children: [
                    Positioned(
                      top: 0,
                      left: 0,
                      right: 0,
                      child: City(app: widget.api.app, shape: shape, world: _world, inset: inset),
                    ),
                    Padding(
                      padding: EdgeInsets.only(top: inset + shape.height - _overlap),
                      child: paper,
                    ),
                    if (_page != _Page.number)
                      PositionedDirectional(top: inset + _backTop, end: 16, child: _backButton(context)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  static const _overlap = 28.0;
  static const _backTop = 12.0;

  Widget _backButton(BuildContext context) {
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: Texts.of(context).back,
      onPress: _back,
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

  Widget _paper(BuildContext context) {
    final isLow = _isLow(context);
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: coloursOf(context).ground,
        borderRadius: const BorderRadius.vertical(top: LookCorner.sheet),
      ),
      padding: EdgeInsets.fromLTRB(
        PageHead.edge,
        isLow ? 18 : 24,
        PageHead.edge,
        (isLow ? 16 : 22) + MediaQuery.viewPaddingOf(context).bottom,
      ),
      child: Pages(
        key: _pages,
        at: _page.index,
        child: switch (_page) {
          _Page.number => NumberPage(
            app: widget.api.app,
            controller: _number,
            focus: _numberFocus,
            country: _country,
            onCountry: (country) => setState(() {
              _country = country;
              // It was about the number as the country before reads it.
              _numberFailure = null;
            }),
            isSending: _isSending,
            failure: _numberFailure,
            said: _said,
            isLow: isLow,
            home: _home,
            onJoin: () => unawaited(_lookHome()),
            onSend: _send,
          ),
          _Page.code => CodePage(
            shown: _sentTo?.shown ?? '',
            code: _code,
            isChecking: _isChecking,
            isRight: _isRight,
            isDead: _isDead,
            wrongTimes: _wrongTimes,
            failure: _codeFailure,
            secondsLeft: _secondsLeft,
            isSending: _isSending,
            canPaste: _canPaste,
            nothingPasted: _nothingPasted,
            isLow: isLow,
            onDigit: _onDigit,
            onErase: _onErase,
            onPaste: _paste,
            onNewCode: _newCode,
            onRetry: _check,
          ),
          _Page.ask => AskPage(
            isSending: _isStarting,
            failure: _startFailure,
            isLow: isLow,
            onStart: _start,
            onHelp: () {
              unawaited(_lookHome());
              unawaited(showOffice(context, _home));
            },
          ),
          _Page.about => AboutPage(
            about: _about,
            isSending: _isSendingAbout,
            failure: _aboutFailure,
            isLow: isLow,
            onSend: _sendAbout,
          ),
        },
      ),
    );
  }

  /// The city grows over the page, greets by name, and leaves to the right (the `motion` skill).
  Widget _leaving(BuildContext context, double passed) {
    final size = MediaQuery.sizeOf(context);
    final inset = MediaQuery.viewPaddingOf(context).top;
    double part(Duration from, Duration time, [Curve curve = Curves.linear]) =>
        curve.transform(((passed - from.inMilliseconds) / time.inMilliseconds).clamp(0, 1));
    final from = _shape(context);
    final shape = CityShape.lerp(
      from,
      CityShape.whole(from, size.height - inset),
      part(Duration.zero, LookMotion.entranceGrows, const Cubic(.5, 0, .2, 1)),
    );
    final paper = part(Duration.zero, LookMotion.entrancePaper, leaves);
    final greets = part(LookMotion.entranceGreets, LookMotion.entranceGreets, spring);
    const goes = .76;
    final left = const Interval(goes, 1, curve: Cubic(.6, 0, .3, 1)).transform(widget.entrance.value);
    final texts = Texts.of(context);
    return IgnorePointer(
      child: ClipRect(
        clipper: _FromLeft(left),
        child: Material(
          child: Stack(
            fit: StackFit.expand,
            children: [
              City(
                app: widget.api.app,
                shape: shape,
                world: _world,
                inset: inset,
                ride: part(Duration.zero, const Duration(milliseconds: 1700)),
              ),
              if (paper < 1)
                Positioned(
                  top: inset + from.height - _overlap,
                  left: 0,
                  right: 0,
                  height: size.height - inset - from.height + _overlap,
                  child: FractionalTranslation(
                    translation: Offset(0, 1.2 * paper),
                    child: ExcludeSemantics(
                      // As high as it was, however large the text is.
                      child: OverflowBox(
                        alignment: Alignment.topCenter,
                        maxHeight: double.infinity,
                        child: IntrinsicHeight(child: _paper(context)),
                      ),
                    ),
                  ),
                ),
              Positioned(
                top: size.height * .26,
                left: PageHead.edge,
                right: PageHead.edge,
                child: Opacity(
                  opacity: greets.clamp(0, 1),
                  child: Transform.translate(
                    offset: Offset(0, 26 * (1 - greets)),
                    child: Transform.scale(
                      scale: .9 + .1 * greets,
                      child: Semantics(
                        liveRegion: true,
                        child: Text(
                          _isCaptain ? texts.helloCaptain(_firstName) : texts.hello(_firstName),
                          textAlign: TextAlign.center,
                          style: LookType.greeting.copyWith(
                            color: _isCaptain ? LookColours.day.brand : LookColours.day.onBrand,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FromLeft extends CustomClipper<Rect> {
  _FromLeft(this.part);
  final double part;

  @override
  Rect getClip(Size size) => Rect.fromLTRB(size.width * part, 0, size.width, size.height);

  @override
  bool shouldReclip(_FromLeft old) => old.part != part;
}
