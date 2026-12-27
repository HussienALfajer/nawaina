import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show AboutMe, SignInCode;

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../number.dart';
import '../sign_in/code_page.dart';
import '../sign_in/countries_sheet.dart';
import '../sign_in/phone_field.dart';
import '../theme.dart';
import 'pieces.dart';
import 'session.dart';
import 'turning.dart';

/// Another phone number for the same person. It holds only with the code that was sent to it (AC-10).
class NewNumberPage extends StatefulWidget {
  const NewNumberPage({required this.session, required this.onDone, required this.onBack, super.key});

  final CustomerSession session;
  final ValueChanged<String> onDone;
  final VoidCallback onBack;

  @override
  State<NewNumberPage> createState() => _NewNumberPageState();
}

class _NewNumberPageState extends State<NewNumberPage> with WidgetsBindingObserver {
  static const _newCodeAfter = Duration(seconds: 20);

  final _number = TextEditingController();
  final _focus = FocusNode();
  final _message = Intention(lasts: const Duration(minutes: 1));
  final _change = Intention();
  Country _country = Country.of('SY');

  ReadNumber? _sentTo;
  bool _isCode = false;
  Timer? _countdown;
  int _secondsLeft = 0;
  bool _isSending = false;
  bool _isChecking = false;
  bool _isRight = false;
  bool _isDead = false;
  int _wrongTimes = 0;
  String _code = '';
  Failed<Object?>? _failure;
  bool _canPaste = false;
  bool _nothingPasted = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _number.addListener(() {
      if (!_isCode) setState(() => _failure = null);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _countdown?.cancel();
    _number.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _isCode) unawaited(_lookForCopy());
  }

  static bool _isAnswered(Failed<Object?> failed) => !isPassing(failed);

  Future<void> _send(ReadNumber read) async {
    if (_isSending) return;
    if (_sentTo?.number == read.number && _secondsLeft > 0 && !_isDead && !_isCode) {
      // That message is still on its way.
      setState(() => _isCode = true);
      return;
    }
    _focus.unfocus();
    setState(() {
      _isSending = true;
      _failure = null;
    });
    final number = read.number!;
    final answer = await widget.session.api.sendCode(number, key: _message.keyFor(number));
    if (!mounted) return;
    setState(() {
      _isSending = false;
      switch (answer) {
        case Got():
          _message.end();
          _sentTo = read;
          _code = '';
          _isDead = false;
          _isCode = true;
          _nothingPasted = false;
          _count();
        case final Failed<SignInCode> failed:
          if (_isAnswered(failed)) _message.end();
          _failure = failed;
          if (_isCode) _wrongTimes++;
      }
    });
    if (answer is Got) unawaited(_lookForCopy());
  }

  void _count() {
    _countdown?.cancel();
    _secondsLeft = _newCodeAfter.inSeconds;
    final began = clock.now();
    _countdown = Timer.periodic(const Duration(seconds: 1), (timer) {
      final passed = max(timer.tick, clock.now().difference(began).inSeconds);
      setState(() => _secondsLeft = max(0, _newCodeAfter.inSeconds - passed));
      if (_secondsLeft == 0) timer.cancel();
    });
  }

  Future<void> _lookForCopy() async {
    var hasCopy = false;
    try {
      hasCopy = await Clipboard.hasStrings();
    } on Object {
      // Without a clipboard there is nothing to paste.
    }
    if (mounted) setState(() => _canPaste = hasCopy);
  }

  Future<void> _paste() async {
    final copied = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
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
    final answer = await widget.session.api.changeNumber(number, code, key: _change.keyFor('$number $code'));
    if (!mounted) return;
    switch (answer) {
      case Got(:final value):
        _change.end();
        _countdown?.cancel();
        setState(() {
          _isChecking = false;
          _isRight = true;
          _failure = null;
        });
        widget.session.takeAbout(value);
        if (!MediaQuery.disableAnimationsOf(context)) {
          await Future<void>.delayed(LookMotion.rightApart * codeLength + LookMotion.rightFill);
          if (!mounted) return;
        }
        widget.onDone(value.number);
      case final Failed<AboutMe> failed:
        if (_isAnswered(failed)) _change.end();
        final why = failed is Refused<AboutMe> ? failed.problem.code : null;
        setState(() {
          _isChecking = false;
          _failure = failed;
          if (_isAnswered(failed)) _code = '';
          _wrongTimes++;
          _isDead = why == 'too_many_tries' || why == 'code_expired';
          // The code was right, and still the number cannot be had: that belongs beside the number.
          if (why == 'number_taken') {
            _isCode = false;
            _sentTo = null;
          }
        });
    }
  }

  void _back() {
    if (_isChecking || _isRight) return;
    if (!_isCode) {
      widget.onBack();
      return;
    }
    setState(() {
      _isCode = false;
      _code = '';
      _failure = null;
      _nothingPasted = false;
    });
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: false,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) _back();
    },
    child: Turning(
      at: _isCode ? 'code' : 'number',
      turn: (_, to) => to == 'code' ? Turn.push : Turn.pop,
      child: Column(
        children: [
          PageTop(onBack: _back),
          Expanded(
            child: LayoutBuilder(
              builder: (context, space) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: space.maxHeight),
                  child: IntrinsicHeight(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(
                        pageEdge,
                        LookSpace.tight,
                        pageEdge,
                        18 + MediaQuery.paddingOf(context).bottom,
                      ),
                      child: _isCode ? _codePage(context) : _numberPage(context),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _codePage(BuildContext context) => CodePage(
    shown: _sentTo!.shown!,
    code: _code,
    isChecking: _isChecking,
    isRight: _isRight,
    isDead: _isDead,
    wrongTimes: _wrongTimes,
    failure: _failure,
    secondsLeft: _secondsLeft,
    isSending: _isSending,
    canPaste: _canPaste,
    nothingPasted: _nothingPasted,
    isLow: isLowScreen(context),
    onDigit: (digit) {
      if (_isChecking || _isRight) return;
      setState(() {
        _code = _code.length == codeLength ? digit : _code + digit;
        _nothingPasted = false;
      });
      if (_code.length == codeLength) unawaited(_check());
    },
    onErase: () {
      if (_code.isNotEmpty) setState(() => _code = _code.substring(0, _code.length - 1));
    },
    onPaste: () => unawaited(_paste()),
    onNewCode: () => unawaited(_send(_sentTo!)),
    onRetry: () => unawaited(_check()),
  );

  Widget _numberPage(BuildContext context) {
    final texts = Texts.of(context);
    final read = readNumber(_number.text, _country.id);
    final now = read.country ?? _country;
    final isSame = read.number != null && read.number == widget.session.kept.about?.number;
    final said = switch (_failure) {
      null when isSame => texts.sameNumber,
      null => switch (read.state) {
        NumberState.long => texts.tooLong(now.name, -read.missing),
        NumberState.ask || NumberState.impossible => texts.unknownRange(now.name, ltr(read.begins)),
        _ => null,
      },
      Refused(:final problem) when problem.code == 'number_taken' => texts.numberTaken,
      Refused(:final problem) when problem.code == 'too_many_messages' =>
        problem.reason == 'number' ? texts.tooManyMessages : texts.noMessagesNow,
      final failed => failureText(texts, failed),
    };
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.close,
        children: [
          one(PageTitle(texts.newNumber)),
          one(Say(texts.newNumberWhat)),
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ExcludeSemantics(
                  child: Text(
                    texts.phoneNumber,
                    style: LookType.label.copyWith(color: coloursOf(context).ink),
                  ),
                ),
                const SizedBox(height: LookSpace.hair),
                PhoneField(
                  controller: _number,
                  focus: _focus,
                  country: now,
                  read: read,
                  isWrong: false,
                  room: MediaQuery.sizeOf(context).width - 2 * pageEdge,
                  onCountry: () => unawaited(_chooseCountry(now)),
                ),
              ],
            ),
          ),
          if (said != null)
            LineComes(
              key: ValueKey(said),
              child: Notice(kind: _failure == null ? NoticeKind.warning : NoticeKind.error, text: said),
            ),
          const Spacer(),
          one(
            Button(
              text: read.state == NumberState.ask ? texts.sendCodeAnyway : texts.sendCode,
              busy: _isSending,
              missing: isSame
                  ? texts.sameNumber
                  : read.canBeSent
                  ? null
                  : _number.text.trim().isEmpty
                  ? texts.numberFirst
                  : read.state == NumberState.short
                  ? texts.numberIncomplete
                  : texts.numberWrong,
              onPress: () => unawaited(_send(read)),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _chooseCountry(Country now) async {
    _focus.unfocus();
    final chosen = await showCountries(context, now);
    if (chosen == null || !mounted) return;
    if (now != _country && chosen != now) _number.clear();
    setState(() => _country = chosen);
  }
}
