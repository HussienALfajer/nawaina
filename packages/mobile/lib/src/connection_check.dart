import 'dart:async';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:uuid/uuid.dart';

import 'app.dart';
import 'connection.dart';
import 'l10n/texts.dart';
import 'syrian_time.dart';

/// Scaffolding: the first slice of M1.1 removes this screen (docs/backlog.md). Readable and usable,
/// no more: colours, typeface and components come with M0.3.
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

  Color get _edge => _sending
      ? _grey
      : switch (_outcome) {
          null => _grey,
          Saved() => const Color(0xFF05856A),
          _ => const Color(0xFFC8322B),
        };

  static const _black = Color(0xFF1A1920);
  static const _grey = Color(0xFF5E5E66);

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final name = switch (widget.app) {
      MobileApp.customer => texts.customer,
      MobileApp.captain => texts.captain,
    };
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(name, style: const TextStyle(fontSize: 16, color: _grey)),
              Semantics(
                header: true,
                child: Text(
                  texts.title,
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: _black),
                ),
              ),
              const SizedBox(height: 16),
              // The code of an unexpected error can be copied.
              SelectionArea(
                child: Container(
                  // Room for three lines, so that the button stays in place while the text changes.
                  constraints: BoxConstraints(
                    minHeight: MediaQuery.textScalerOf(context).scale(16) * 4.5 + 26,
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  decoration: BoxDecoration(
                    border: BorderDirectional(
                      start: BorderSide(color: _edge, width: 6),
                      top: BorderSide(color: _edge),
                      end: BorderSide(color: _edge),
                      bottom: BorderSide(color: _edge),
                    ),
                  ),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      _status(texts),
                      style: const TextStyle(fontSize: 16, color: _black),
                      // Every line as high as the room above counts on, whichever font draws it.
                      strutStyle: const StrutStyle(fontSize: 16, height: 1.5, forceStrutHeight: true),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              FilledButton(
                // Not disabled while it sends: a screen reader would lose its place. `_send` sends once.
                onPressed: _send,
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(56),
                  backgroundColor: _sending ? const Color(0xFFE4E4E4) : _black,
                  foregroundColor: _sending ? _black : Colors.white,
                  shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(8))),
                  textStyle: const TextStyle(fontSize: 16),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (_sending)
                      const Padding(
                        padding: EdgeInsetsDirectional.only(end: 12),
                        child: SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(strokeWidth: 2, color: _black),
                        ),
                      ),
                    Flexible(child: Text(_isRetry ? texts.retry : texts.tryIt)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
