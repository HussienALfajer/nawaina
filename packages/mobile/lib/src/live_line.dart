import 'dart:async';

import 'package:flutter/foundation.dart';

/// Keeps one connection open over which the server tells every change, and opens another when it ends.
class LiveLine<State> {
  LiveLine({required this.open, required this.onState, required this.onLost});

  /// The states, until the future completes.
  final Future<Stream<State>> Function(Future<void> closed) open;
  final ValueChanged<State> onState;

  /// It ended for the first time since something was heard. Then somebody asks meanwhile.
  final VoidCallback onLost;

  Completer<void>? _line;
  int _failed = 0;

  /// Something was heard, and it has not ended since.
  bool get isOpen => _isOpen;
  bool _isOpen = false;

  void hangUp() {
    if (_line case final line? when !line.isCompleted) line.complete();
    _line = null;
    _isOpen = false;
  }

  /// Does nothing while there is one, or while it waits to try again.
  Future<void> keep() async {
    if (_line != null) return;
    final line = _line = Completer<void>();
    try {
      final states = await open(line.future);
      if (_line != line) return;
      final ended = Completer<void>();
      final hears = states.listen(
        (state) {
          if (_line != line) return;
          _isOpen = true;
          _failed = 0;
          onState(state);
        },
        onError: (Object error) {
          if (!ended.isCompleted) ended.completeError(error);
        },
        onDone: () {
          if (!ended.isCompleted) ended.complete();
        },
      );
      try {
        await ended.future;
      } finally {
        unawaited(hears.cancel());
      }
    } on Object catch (error) {
      debugPrint('The open connection ended: ${error.runtimeType}');
    }
    if (_line != line) return;
    _isOpen = false;
    _failed += 1;
    if (_failed == 1) onLost();
    final again = Timer(Duration(seconds: _failed > 4 ? 15 : 2 * _failed - 1), () {
      if (_line != line) return;
      _line = null;
      unawaited(keep());
    });
    unawaited(line.future.then((_) => again.cancel()));
  }
}
