import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:uuid/uuid.dart';

import 'app.dart';
import 'connection.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'main_button.dart';
import 'notice.dart';
import 'syrian_time.dart';
import 'theme.dart';

/// Scaffolding: the first slice of M1.1 removes this screen (docs/backlog.md).
class ConnectionCheckScreen extends StatefulWidget {
  const ConnectionCheckScreen({required this.app, required this.client, super.key});

  final MobileApp app;
  final http.Client client;

  @override
  State<ConnectionCheckScreen> createState() => _ConnectionCheckScreenState();
}

class _ConnectionCheckScreenState extends State<ConnectionCheckScreen> {
  bool _sending = false;
  bool _slow = false;
  Outcome? _outcome;

  /// What the button offers. It keeps its name while a retry is under way.
  bool _isRetry = false;

  /// INV-11: one key for one intention. A retry after a failure reuses it, because the lost request
  /// may have arrived; a success ends the intention.
  String? _key;

  Future<void> _send() async {
    // Two presses can come before the first one is drawn.
    if (_sending) return;
    final key = _key ??= const Uuid().v4();
    setState(() {
      _sending = true;
      _slow = false;
    });
    final slow = Timer(slowAfter, () {
      if (mounted) setState(() => _slow = true);
    });
    final outcome = await checkConnection(widget.client, widget.app, key);
    slow.cancel();
    if (!mounted) return;
    setState(() {
      _sending = false;
      _outcome = outcome;
      _isRetry = outcome is! Saved;
      if (outcome is Saved) _key = null;
    });
  }

  String _status(Texts texts) {
    if (_sending) return _slow ? texts.slow : texts.waiting;
    return switch (_outcome) {
      null => texts.nothingYet,
      Saved(:final number, :final receivedAt) => texts.saved(
        _inItsOwnOrder('$number'),
        _inItsOwnOrder(syrianTime(receivedAt)),
      ),
      NotReachable() => texts.notReachable,
      DatabaseDown() => texts.databaseDown,
      // On a line of its own, so that the end of the sentence does not cut it in two.
      Unexpected(:final code) => texts.unexpected('\n${_inItsOwnOrder(code)}'),
    };
  }

  /// Keeps a number or a code from left to right inside the Arabic sentence.
  static String _inItsOwnOrder(String value) => '\u2066$value\u2069';

  NoticeKind get _kind => _sending
      ? NoticeKind.information
      : switch (_outcome) {
          null => NoticeKind.information,
          Saved() => NoticeKind.success,
          _ => NoticeKind.error,
        };

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final name = switch (widget.app) {
      MobileApp.customer => texts.customer,
      MobileApp.captain => texts.captain,
    };
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(LookSpace.edge),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(name, style: LookType.small.copyWith(color: colours.soft)),
              Semantics(
                header: true,
                child: Text(texts.title, style: LookType.screenTitle.copyWith(color: colours.ink)),
              ),
              const SizedBox(height: LookSpace.near),
              // Room for three lines, so that the button stays in place while the text changes.
              Container(
                constraints: BoxConstraints(minHeight: 3 * Notice.lineOf(context) + 2 * LookSpace.near),
                alignment: AlignmentDirectional.topStart,
                child: Notice(kind: _kind, text: _status(texts)),
              ),
              const SizedBox(height: LookSpace.near),
              // `_send` sends once, however often it is pressed.
              MainButton(text: _isRetry ? texts.retry : texts.tryIt, busy: _sending, onPress: _send),
            ],
          ),
        ),
      ),
    );
  }
}
