import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../../button.dart';
import '../../customer/phone.dart';
import '../../customer/pieces.dart';
import '../../customer/ride.dart' show CarType;
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../notice.dart';
import '../../rows.dart';
import '../../sheet.dart';
import '../../signed_in.dart';
import '../../theme.dart';
import '../kept.dart';
import '../pieces.dart' show UnderStrip;
import 'about_pages.dart';
import 'joining_api.dart';
import 'joining_session.dart';
import 'paper_now.dart';
import 'papers.dart';
import 'papers_page.dart';
import 'shoot_page.dart';
import 'status_page.dart';

/// All that somebody sees who wants to become a captain, from their name to the welcome.
class JoiningShell extends StatefulWidget {
  const JoiningShell({
    required this.api,
    required this.person,
    required this.kept,
    required this.isLeaving,
    required this.onSignedOut,
    required this.onSignOut,
    required this.onOver,
    required this.onBegin,
    super.key,
  });

  final Api api;
  final SignedIn person;
  final KeptCaptain kept;

  /// The person has left, and the page only falls away.
  final bool isLeaving;

  /// The server does not know this phone any more.
  final VoidCallback onSignedOut;
  final VoidCallback onSignOut;

  /// The application was withdrawn.
  final VoidCallback onOver;

  /// The account of a captain is there: under this name.
  final void Function(String firstName, String lastName) onBegin;

  @override
  State<JoiningShell> createState() => _JoiningShellState();
}

/// What becomes of a picture that is there.
enum _Wish { again, brings }

enum _Step { name, car, papers, consent }

class _JoiningShellState extends State<JoiningShell> with WidgetsBindingObserver {
  late final _session = JoiningSession(
    JoiningApi(widget.api, widget.person.token, onSignedOut: () => widget.onSignedOut()),
    widget.kept,
    onOver: () => widget.onOver(),
  );
  final _form = JoiningForm();

  /// As it was shown last. It stays while the page falls away.
  Joining? _joining;

  /// Where the person is inside the application. Null: where its state leads.
  _Step? _step;

  /// The paper whose camera is open, and the sides that are missing.
  ({PaperKind kind, List<int> parts})? _shoot;

  /// Every opened camera is a page of its own.
  int _shoots = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _joining = _session.joining;
    if (_joining case final joining?) _form.fill(joining);
    _session
      ..addListener(_onSession)
      ..start();
  }

  @override
  void didUpdateWidget(JoiningShell old) {
    super.didUpdateWidget(old);
    if (widget.isLeaving && !old.isLeaving) {
      _session
        ..removeListener(_onSession)
        ..leave();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _session.dispose();
    _form.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (widget.isLeaving) return;
    if (state == AppLifecycleState.paused) _session.rest();
    if (state == AppLifecycleState.resumed) _session.wake();
  }

  void _onSession() {
    if (!mounted) return;
    final (before, now) = (_joining, _session.joining);
    setState(() {
      if (now == null) return;
      _joining = now;
      if (before == null) _form.fill(now);
      if (before != null && before.state != now.state) {
        // Sent, rejected, begun again or activated: every page of the state before is over.
        _step = null;
        _shoot = null;
      }
      if (_shoot case (:final kind, parts: _)?
          when _session.papers.every((one) => one.kind != kind || one.look == PaperLook.accepted)) {
        // The office took it, or it is not asked for any more.
        _shoot = null;
      }
    });
    if (before != null && now != null && before.state != now.state) _closeSheets();
  }

  void _closeSheets() => Navigator.of(context).popUntil((route) => route.isFirst);

  // --- which page stands there

  String get _pageId {
    final joining = _joining;
    if (joining == null) return 'wait';
    if (joining.state == JoiningState.activated) return 'hello';
    if (_shoot case (:final kind, parts: _)?) return 'shoot:${kind.name}:$_shoots';
    final step = _step;
    if (joining.state == JoiningState.draft) {
      return (step ?? (joining.car == null ? _Step.name : _Step.papers)).name;
    }
    if (joining.state == JoiningState.sent) {
      return step == _Step.papers || step == _Step.consent ? step!.name : 'status';
    }
    return 'status:rejected';
  }

  static const _order = ['name', 'car', 'papers', 'consent', 'status'];

  Turn _turn(String from, String to) {
    final (a, b) = (from.split(':').first, to.split(':').first);
    if (b == 'hello') return Turn.circle;
    if (a == 'hello') return Turn.drop;
    if (b == 'shoot') return Turn.rise;
    if (a == 'shoot') return Turn.drop;
    if (a == 'wait' || b == 'wait' || a == b) return Turn.fade;
    return _order.indexOf(b) > _order.indexOf(a) ? Turn.push : Turn.pop;
  }

  void _go(_Step? step) {
    FocusManager.instance.primaryFocus?.unfocus();
    _session.forgetFailure();
    setState(() => _step = step);
  }

  void _back() {
    FocusManager.instance.primaryFocus?.unfocus();
    if (_shoot != null) return setState(() => _shoot = null);
    final isDraft = _joining?.state == JoiningState.draft;
    switch (_pageId) {
      case 'consent':
        _go(_Step.papers);
      case 'papers':
        if (isDraft) _form.fill(_joining!);
        _go(isDraft ? _Step.car : null);
      case 'car':
        if (_session.pressed == null) _go(_Step.name);
      default:
        unawaited(_askToLeave());
    }
  }

  // --- the papers

  void _photograph(PaperKind kind) {
    final paper = _session.papers.firstWhere((one) => one.kind == kind);
    // Also whoever has agreed may still bring it, as long as there is no picture.
    final isOpen = paper.look == PaperLook.missing || paper.look == PaperLook.toBring;
    if (kind == PaperKind.criminalRecord && (!_session.hasRecordConsent || isOpen)) return _go(_Step.consent);
    _openCamera(kind);
  }

  void _openCamera(PaperKind kind, {bool isAgain = false}) {
    final paper = _session.papers.firstWhere((one) => one.kind == kind);
    final all = [for (var part = 1; part <= kind.parts(Texts.of(context)).length; part += 1) part];
    setState(() {
      if (_step == _Step.consent) _step = _Step.papers;
      _shoots += 1;
      _shoot = (kind: kind, parts: isAgain || paper.lacks.isEmpty ? all : paper.lacks);
    });
  }

  void _next(PaperNow paper) =>
      paper.look == PaperLook.failed ? _session.sendAgain() : _photograph(paper.kind);

  Future<void> _onPaper(PaperNow paper) async {
    if (!paper.isReady || paper.look == PaperLook.toBring) return _next(paper);
    final texts = Texts.of(context);
    final wish = await showSheet<_Wish>(
      context,
      title: paper.kind.title(texts),
      children: (context) => [
        Say(paper.look == PaperLook.waits ? texts.paperIsKept : texts.paperIsHere),
        Button(
          text: texts.photographAgain,
          kind: ButtonKind.secondary,
          onPress: () => Navigator.of(context).pop(_Wish.again),
        ),
        // A consent can be taken back, and the picture goes with it (LAW-7).
        if (paper.kind == PaperKind.criminalRecord)
          Button(
            text: texts.bringItInstead,
            kind: ButtonKind.secondary,
            onPress: () => Navigator.of(context).pop(_Wish.brings),
          ),
        Button(text: texts.pictureIsGood, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
      ],
    );
    if (!mounted || widget.isLeaving || wish == null) return;
    // Meanwhile it may have been sent.
    final now = _session.papers.where((one) => one.kind == paper.kind).firstOrNull;
    if (now == null || now.look == PaperLook.accepted || _joining?.state != JoiningState.draft) return;
    if (wish == _Wish.brings) return _session.answerConsent(isGiven: false);
    _openCamera(paper.kind, isAgain: true);
  }

  Future<void> _sayCar() async {
    final about = _form.toBody();
    final now = _joining!;
    final car = now.car;
    final isSame =
        car != null &&
        now.firstName == about.firstName &&
        now.lastName == about.lastName &&
        car.type.toJson() == about.car!.type.toJson() &&
        car.model == about.car!.model &&
        car.colour == about.car!.colour &&
        car.plate == about.car!.plate &&
        car.isOwn == about.car!.isOwn;
    if ((isSame || await _session.say(about)) && mounted) _go(_Step.papers);
  }

  Future<void> _send() async {
    // Papers of an application that is with the office go out by themselves.
    if (_session.isSent) return _go(null);
    await _session.send();
  }

  // --- the sheets

  Future<void> _askToLeave() async {
    final texts = Texts.of(context);
    final leaves = await showSheet<bool>(
      context,
      title: texts.signOutQuestion,
      children: (context) => [
        ListenableBuilder(
          listenable: _session,
          builder: (context, _) => _session.kept.waiting.isEmpty
              ? Say(texts.signOutWhatApplicant)
              : Notice(kind: NoticeKind.warning, text: texts.signOutDropsPictures),
        ),
        Button(text: texts.signOut, kind: ButtonKind.danger, onPress: () => Navigator.of(context).pop(true)),
        Button(text: texts.stayHere, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop(false)),
      ],
    );
    if ((leaves ?? false) && mounted && !widget.isLeaving) widget.onSignOut();
  }

  /// Asked once. The sheet stays until the server has erased everything.
  void _askToDelete() {
    _session.forgetFailure();
    final texts = Texts.of(context);
    unawaited(
      showSheet<void>(
        context,
        title: texts.deleteQuestion,
        children: (context) => [
          Say(texts.deleteQuestionWhat),
          ListenableBuilder(
            listenable: _session,
            builder: (context, _) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.close,
              children: [
                if (_session.failure case final failed? when !_session.isOffline)
                  Notice(kind: NoticeKind.error, text: failureText(texts, failed)),
                Button(
                  text: texts.deleteForGood,
                  kind: ButtonKind.danger,
                  offline: _session.isOffline,
                  busy: _session.pressed == 'withdraw',
                  onPress: () => unawaited(_session.withdraw()),
                ),
              ],
            ),
          ),
          Button(text: texts.keepIt, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
        ],
      ),
    );
  }

  void _askToMove() {
    final texts = Texts.of(context);
    final phone = _session.shelf.home?.supportPhone;
    unawaited(
      showSheet<void>(
        context,
        title: texts.whenDoesItFit,
        children: (context) => [
          Say(texts.whenDoesItFitWhat),
          if (phone != null)
            Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
          Button(text: texts.keepMeeting, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
        ],
      ),
    );
  }

  Widget _page(String id) {
    final session = _session;
    return switch (id.split(':').first) {
      'wait' => _WaitPage(session: session, onBack: _back),
      'name' => NamePage(form: _form, onBack: _back, onNext: () => _go(_Step.car)),
      'car' => ApplicantCarPage(
        form: _form,
        isSending: session.pressed == 'say',
        isOffline: session.isOffline,
        failure: session.failure,
        onBack: _back,
        onNext: () => unawaited(_sayCar()),
      ),
      'papers' => PapersPage(
        session: session,
        onBack: _back,
        onPaper: (paper) => unawaited(_onPaper(paper)),
        onNext: _next,
        onSend: () => unawaited(_send()),
        onDelete: _askToDelete,
      ),
      'consent' => ConsentPage(
        hasAgreed: session.hasRecordConsent,
        onBack: _back,
        onAgree: () {
          unawaited(session.answerConsent(isGiven: true));
          _openCamera(PaperKind.criminalRecord);
        },
        onBring: () {
          unawaited(session.answerConsent(isGiven: false));
          _go(_Step.papers);
        },
      ),
      'shoot' => _camera(_shoot!),
      'hello' => HelloPage(
        firstName: _joining!.firstName ?? '',
        type: CarType.of(_joining!.car?.type.toJson() ?? CarType.taxi.name),
        onBegin: () => widget.onBegin(_joining!.firstName ?? '', _joining!.lastName ?? ''),
      ),
      _ =>
        id == 'status'
            ? StatusPage(
                session: session,
                onBack: _back,
                onPaper: _next,
                onPapers: () => _go(_Step.papers),
                onMove: _askToMove,
                onWithdraw: _askToDelete,
              )
            : RejectedPage(
                session: session,
                onBack: _back,
                onAgain: () => unawaited(session.again()),
                onDelete: _askToDelete,
              ),
    };
  }

  Widget _camera(({PaperKind kind, List<int> parts}) of) => ShootPage(
    kind: of.kind,
    parts: of.parts,
    onPicture: (part, picture) => _session.keepPicture(of.kind, part, picture),
    onDone: _back,
    onClose: _back,
  );

  /// While the page falls away nothing on it changes any more.
  late Widget _last;
  String _lastId = '';

  @override
  Widget build(BuildContext context) {
    if (!widget.isLeaving) {
      _lastId = _pageId;
      _last = _page(_lastId);
    }
    final canLeave = _lastId == 'hello' || widget.isLeaving;
    return PopScope(
      canPop: canLeave || _lastId.startsWith('status') || _lastId == 'wait' || _isFirstPage,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        backgroundColor: coloursOf(context).ground,
        body: UnderStrip(
          strip: _session.isOffline && _joining != null ? Texts.of(context).picturesWaitHere : null,
          child: Turning(at: _lastId, turn: _turn, child: _last),
        ),
      ),
    );
  }

  /// The key of the phone leaves the app here, as everywhere on a first page. It never signs anybody out.
  bool get _isFirstPage => _lastId == 'name';
}

/// The application was never read on this phone.
class _WaitPage extends StatelessWidget {
  const _WaitPage({required this.session, required this.onBack});
  final JoiningSession session;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final trouble = session.trouble;
    return PaperPage(
      top: PageTop(title: texts.yourApplication, onBack: onBack),
      children: [
        if (trouble == null)
          const LoadingRows(count: 5, hasEnd: false)
        else
          PaperCard(
            child: Nothing(
              picture: Nothing.icon(context, session.isOffline ? LookIcons.offline : LookIcons.warning),
              title: texts.pageDidNotOpen,
              text: session.isOffline ? texts.pageNeedsInternet : texts.pageDidNotOpenWhat,
              button: Button(text: texts.retry, isCompact: true, onPress: () => unawaited(session.look())),
            ),
          ),
      ],
    );
  }
}
