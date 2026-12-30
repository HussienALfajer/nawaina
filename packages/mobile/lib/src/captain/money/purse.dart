import 'dart:async';
import 'dart:convert';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../session.dart';
import 'kept_money.dart';

enum HandoverState { waiting, confirmed, declined, cancelled, expired }

/// The balance of the captain, the shops that take cash for it, and the question of such a shop (CAP-15).
class Purse {
  Purse(this._session);

  final CaptainSession _session;
  KeptMoney get kept => _session.kept.money;
  CaptainMoney? get money => kept.money;
  DateTime get now => _session.now;
  bool get isOffline => _session.isOffline;

  bool _isOver = false;
  Timer? _ends;
  String? _endsFor;

  void end() {
    _isOver = true;
    _ends?.cancel();
  }

  // --- what the server says

  /// A shop may write an amount at any time, and nobody tells a phone that is off work.
  bool get listens => (money?.topUpsOpen ?? false) || waiting != null;

  /// Comes with every state of the work.
  void take(CaptainMoney? news, DateTime at) {
    if (news == null || _isOver) return;
    final before = money;
    final answered = before?.handover;
    // It was on its way when the answer of the captain arrived.
    if (answered != null &&
        answered.id == news.handover?.id &&
        _said(answered) != HandoverState.waiting &&
        _said(news.handover!) == HandoverState.waiting) {
      return;
    }
    kept.money = news;
    final isNews = jsonEncode(before?.toJson()) != jsonEncode(news.toJson());
    final last = kept.at;
    // Every few seconds the same: its time is written down once in a minute.
    if (isNews || last == null || at.difference(last).abs() > const Duration(minutes: 1)) {
      kept.at = at;
      unawaited(kept.keep());
    }
    _follow();
    if (isNews && before?.balance != news.balance && _isReading) unawaited(askBalance());
  }

  /// The phone sees by itself when the time is over, also without internet.
  void _follow() {
    final open = waiting;
    if (open?.id == _endsFor) return;
    _endsFor = open?.id;
    _ends?.cancel();
    if (open == null) return;
    _ends = Timer(open.endsAt.difference(now) + const Duration(milliseconds: 50), () {
      if (_isOver) return;
      _endsFor = null;
      _session.tell();
    });
  }

  static HandoverState _said(CaptainMoneyHandover one) =>
      HandoverState.values.asNameMap()[one.state.toJson()] ?? HandoverState.cancelled;

  HandoverState stateOf(CaptainMoneyHandover one) {
    final said = _said(one);
    return said == HandoverState.waiting && !one.endsAt.isAfter(now) ? HandoverState.expired : said;
  }

  /// What waits for an answer, whether it was put aside or not.
  CaptainMoneyHandover? get waiting => switch (money?.handover) {
    final one? when stateOf(one) == HandoverState.waiting => one,
    _ => null,
  };

  /// The question that is a yellow line now.
  CaptainMoneyHandover? get aside => switch (waiting) {
    final one? when one.id == kept.aside => one,
    _ => null,
  };

  /// What has to be asked or told now.
  CaptainMoneyHandover? get asked => switch (money?.handover) {
    final one? when one.id != (stateOf(one) == HandoverState.waiting ? kept.aside : kept.closed) => one,
    _ => null,
  };

  /// The captain closed the question, or something else needs the screen.
  void putAside(CaptainMoneyHandover one) {
    if (stateOf(one) == HandoverState.waiting) {
      if (kept.aside == one.id) return;
      kept.aside = one.id;
    } else {
      if (kept.closed == one.id) return;
      kept.closed = one.id;
    }
    unawaited(kept.keep());
    _session.tell();
  }

  /// From the yellow line.
  void askAgain() {
    kept.aside = null;
    unawaited(kept.keep());
    _session.tell();
  }

  // --- the answer

  /// True for yes, false for no, null while nobody waits.
  bool? answering;

  /// Why the answer did not arrive.
  Failed<Object?>? trouble;
  final _intention = Intention();

  /// To the question that stands on the screen, never to another that came in its place meanwhile.
  Future<void> answer(CaptainMoneyHandover one, {required bool isPaid}) async {
    if (stateOf(one) != HandoverState.waiting || answering != null) return;
    answering = isPaid;
    trouble = null;
    _session.tell();
    final key = _intention.keyFor('${one.id} $isPaid');
    final answer = _session.heard(await _session.api.answerHandover(one.id, isPaid: isPaid, key: key));
    if (_isOver) return;
    answering = null;
    switch (answer) {
      case Got(:final value):
        _intention.end();
        take(value, now);
      case Refused(:final problem) when problem.code == 'handover_over':
        _intention.end();
        _endedAs(one, problem.reason ?? 'cancelled');
        unawaited(_session.askWork());
      case final Failed<CaptainMoney> failed:
        trouble = failed;
        // It may have arrived all the same. The state of the work says it.
        unawaited(_session.askWork());
    }
    _session.tell();
  }

  /// How the question on the screen stands now. Only one waits at a time: when another one does, this one was taken
  /// back, and whoever reads it learns that before the other rises.
  CaptainMoneyHandover followed(CaptainMoneyHandover one) => switch (money?.handover) {
    final last? when last.id == one.id => last,
    final last? when stateOf(one) == HandoverState.waiting && last.createdAt.isAfter(one.createdAt) => _with(
      one,
      'cancelled',
    ),
    _ => one,
  };

  CaptainMoneyHandover _with(CaptainMoneyHandover one, String state) => CaptainMoneyHandover.fromJson({
    ...one.toJson(),
    'state': state,
    'endedAt': now.toUtc().toIso8601String(),
  });

  void _endedAs(CaptainMoneyHandover one, String state) {
    if (money?.handover?.id != one.id) return;
    final json = money!.toJson();
    take(CaptainMoney.fromJson({...json, 'handover': _with(one, state).toJson()}), now);
  }

  // --- every line

  bool _isReading = false;
  bool isAskingBalance = false;

  /// News came while an answer was on its way, which may be older than they are.
  bool _isBehind = false;
  bool isAskingOlder = false;
  Failed<Object?>? balanceTrouble;

  /// With the older lines that were asked for. Only the newest stay on the phone.
  Balance? _all;
  Balance? get statement => _all ?? kept.statement;

  void openBalance() {
    _isReading = true;
    _all = null;
    unawaited(askBalance());
  }

  void closeBalance() => _isReading = false;

  /// The internet is back.
  void askAnew() {
    if (_isReading) unawaited(askBalance());
    if (_showsShops) unawaited(askShops());
  }

  Future<void> askBalance() async {
    if (isAskingBalance) {
      _isBehind = true;
      return;
    }
    _isBehind = false;
    isAskingBalance = true;
    balanceTrouble = null;
    _session.tell();
    final answer = await _session.settled(await _session.api.balance());
    isAskingBalance = false;
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        final read = statement;
        final overlap = read == null
            ? -1
            : read.lines.indexWhere((one) => one.id == value.lines.lastOrNull?.id);
        // What was read before goes on behind it, unless so much came that nobody knows what lies between.
        _all = overlap < 0
            ? value
            : Balance(
                now: value.now,
                balance: value.balance,
                lines: [...value.lines, ...read!.lines.skip(overlap + 1)],
                next: read.next,
              );
        kept.statement = value;
        unawaited(kept.keep());
      case final Failed<Balance> failed:
        balanceTrouble = failed;
    }
    _session.tell();
    if (_isBehind && balanceTrouble == null) unawaited(askBalance());
  }

  Future<void> askOlder() async {
    final read = statement;
    if (isAskingOlder || read?.next == null) return;
    isAskingOlder = true;
    balanceTrouble = null;
    _session.tell();
    final answer = await _session.settled(await _session.api.balance(before: read!.next));
    isAskingOlder = false;
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        final now = statement!;
        _all = Balance(
          now: now.now,
          balance: now.balance,
          lines: [...now.lines, ...value.lines],
          next: value.next,
        );
      case final Failed<Balance> failed:
        balanceTrouble = failed;
    }
    _session.tell();
  }

  // --- where to pay

  List<Shop>? get shops => kept.shops?.agents;
  bool isAskingShops = false;
  Failed<Object?>? shopsTrouble;
  bool _showsShops = false;

  void openShops() {
    _showsShops = true;
    unawaited(askShops());
  }

  void closeShops() => _showsShops = false;

  Future<void> askShops() async {
    if (isAskingShops) return;
    isAskingShops = true;
    shopsTrouble = null;
    _session.tell();
    final answer = await _session.settled(await _session.api.shops());
    isAskingShops = false;
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        kept.shops = value;
        unawaited(kept.keep());
      case final Failed<Shops> failed:
        shopsTrouble = failed;
    }
    _session.tell();
  }
}
