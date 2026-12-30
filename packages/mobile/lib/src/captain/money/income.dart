import 'dart:async';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../session.dart';
import 'kept_money.dart';

enum Period { day, week, month }

/// What the captain earned in a day, a week or a month, as the server adds it up (CAP-13).
class Income {
  Income(this._session);

  final CaptainSession _session;
  KeptMoney get _kept => _session.kept.money;

  Period period = Period.day;

  /// A day of it. Null for the present one.
  String? _at;
  bool _isOpen = false;
  bool _isOver = false;

  /// What was asked for since the app was opened. Only the present day, week and month stay on the phone.
  final _seen = <(Period, String), Earnings>{};
  final _asking = <(Period, String?)>{};
  Failed<Object?>? _trouble;

  void end() => _isOver = true;

  Earnings? get shown => _at == null ? _kept.earnings[period.name] : _seen[(period, _at!)];
  bool get isAsking => _asking.contains((period, _at));
  Failed<Object?>? get trouble => _trouble;

  void open() {
    _isOpen = true;
    period = Period.day;
    _at = null;
    unawaited(ask());
  }

  void close() => _isOpen = false;

  /// The internet is back.
  void askAnew() {
    if (_isOpen) unawaited(ask());
  }

  void choose(Period period) {
    if (this.period == period && _at == null) return;
    this.period = period;
    _at = null;
    unawaited(ask());
  }

  /// To an earlier or a later one.
  void goTo(String day) {
    _at = _kept.earnings[period.name]?.from == day ? null : day;
    unawaited(ask());
  }

  Future<void> ask() async {
    final asked = (period, _at);
    _trouble = null;
    if (!_asking.add(asked)) return _session.tell();
    _session.tell();
    final answer = await _session.settled(await _session.api.earnings(asked.$1.name, at: asked.$2));
    _asking.remove(asked);
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        if (asked.$2 case final day?) {
          _seen[(asked.$1, day)] = value;
        } else {
          _kept.earnings[asked.$1.name] = value;
          unawaited(_kept.keep());
        }
      // Whoever chose another one meanwhile reads nothing of it.
      case final Failed<Earnings> failed when asked == (period, _at):
        _trouble = failed;
      case Failed<Earnings>():
    }
    _session.tell();
  }
}
