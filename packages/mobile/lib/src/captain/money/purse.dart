import 'dart:async';
import 'dart:convert';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../session.dart';
import 'kept_money.dart';

enum HandoverState { waiting, confirmed, declined, cancelled, expired }

/// Cash of ours into the hand of the captain, and not a top-up.
extension Payout on CaptainMoneyHandover {
  bool get isPayout => kind?.toJson() == 'payout';

  /// What it does to the balance.
  int get change => isPayout ? -amount : amount;
}

/// The balance of the captain, the shops that take cash for it, and the question of such a shop (CAP-15).
class Purse {
  Purse(this._session);

  final CaptainSession _session;
  KeptMoney get kept => _session.kept.money;
  CaptainMoney? get money => kept.money;
  BalanceStanding? get standing => money?.standing;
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
    // Whatever it says of the hand-over that he answered is the truth, and of a newer one it is silent.
    if (_sent case (:final one, isPaid: _, key: _)? when answering == null) {
      if (news.handover?.id == one.id && _said(news.handover!) != HandoverState.waiting) _sent = null;
      if (_isNewer(news.handover, one)) unawaited(_learn());
    }
    final isNews = jsonEncode(before?.toJson()) != jsonEncode(news.toJson());
    final last = kept.at;
    // Every few seconds the same: its time is written down once in a minute.
    if (isNews || last == null || at.difference(last).abs() > const Duration(minutes: 1)) {
      kept.at = at;
      unawaited(kept.keep());
    }
    _follow();
    // A commission that is free now, or an end of that, changes the whole page.
    final isOther =
        before?.balance != news.balance ||
        jsonEncode(before?.standing?.toJson()) != jsonEncode(news.standing?.toJson());
    if (isNews && isOther && _isReading) unawaited(askBalance());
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
    if (said != HandoverState.waiting || one.endsAt.isAfter(now)) return said;
    // His answer may have been in time, so nobody says that nothing was entered before the server did.
    return _sent?.one.id == one.id ? said : HandoverState.expired;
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

  /// The hand-over that the last answer was for, and what stands below.
  String? _answered;
  bool? _answering;
  Failed<Object?>? _trouble;

  /// True for yes, false for no, null while nobody waits.
  bool? get answering => _answering;
  bool? answeringTo(CaptainMoneyHandover one) => _answered == one.id ? _answering : null;

  /// Why the answer did not arrive.
  Failed<Object?>? troubleWith(CaptainMoneyHandover one) => _answered == one.id ? _trouble : null;
  final _intention = Intention();

  /// An answer that left, and of which nobody knows yet whether it arrived.
  ({CaptainMoneyHandover one, bool isPaid, String key})? _sent;

  /// What the server answered about one of which the state of the work is silent, because a newer one came.
  final _became = <String, String>{};

  /// To the question that stands on the screen, never to another that came in its place meanwhile.
  Future<void> answer(CaptainMoneyHandover one, {required bool isPaid}) async {
    if (stateOf(one) != HandoverState.waiting || answering != null) return;
    _answered = one.id;
    _answering = isPaid;
    _trouble = null;
    _session.tell();
    final key = _intention.keyFor('${one.id} $isPaid');
    _sent = (one: one, isPaid: isPaid, key: key);
    final answer = _session.heard(await _session.api.answerHandover(one.id, isPaid: isPaid, key: key));
    if (_isOver) return;
    _answering = null;
    if (_outcome(answer, isPaid: isPaid) case final state?) {
      _intention.end();
      _sent = null;
      _became[one.id] = state;
    }
    switch (answer) {
      case Got(:final value):
        take(value, now);
      case Refused(:final problem)
          when problem.code == 'handover_over' || problem.code == 'more_than_refundable':
        _endedAs(one, _became[one.id]!);
        unawaited(_session.askWork());
      case final Failed<CaptainMoney> failed:
        _trouble = failed;
        // It may have arrived all the same. The state of the work says it.
        unawaited(_session.askWork());
    }
    _session.tell();
  }

  static const _outdated = 'outdated';

  static String? _outcome(Answer<CaptainMoney> answer, {required bool isPaid}) => switch (answer) {
    Got() => isPaid ? 'confirmed' : 'declined',
    Refused(:final problem) when problem.code == 'handover_over' => problem.reason ?? 'cancelled',
    Refused(:final problem) when problem.code == 'more_than_refundable' => _outdated,
    _ => null,
  };

  bool _isLearning = false;

  /// The same answer once more, with the same key: the server says what became of it. It can post nothing new,
  /// because a newer one is only written when this one has ended.
  Future<void> _learn() async {
    final sent = _sent;
    if (_isLearning || sent == null) return;
    _isLearning = true;
    final (:one, :isPaid, :key) = sent;
    final answer = _session.heard(await _session.api.answerHandover(one.id, isPaid: isPaid, key: key));
    _isLearning = false;
    if (_isOver) return;
    if (_outcome(answer, isPaid: isPaid) case final state?) {
      if (_sent?.one.id == one.id) _sent = null;
      _became[one.id] = state;
    }
    _session.tell();
  }

  static bool _isNewer(CaptainMoneyHandover? last, CaptainMoneyHandover one) =>
      last != null && last.id != one.id && last.createdAt.isAfter(one.createdAt);

  /// How the question on the screen stands now. Only one waits at a time: when a newer one is there, this one has
  /// ended, and whoever reads it learns how before the other rises.
  CaptainMoneyHandover followed(CaptainMoneyHandover one) {
    final last = money?.handover;
    if (last?.id == one.id) return last!;
    if (_said(one) != HandoverState.waiting) return one;
    if (_became[one.id] case final state?) return _with(one, state);
    // Without an answer of his it was taken back. With one, the server is being asked.
    final isTakenBack = _isNewer(last, one) && _sent?.one.id != one.id;
    return isTakenBack && stateOf(one) == HandoverState.waiting ? _with(one, 'cancelled') : one;
  }

  CaptainMoneyHandover _with(CaptainMoneyHandover one, String state) => CaptainMoneyHandover.fromJson({
    ...one.toJson(),
    // Said yes to, and the balance had changed while it waited.
    'state': state == _outdated ? 'cancelled' : state,
    if (state == _outdated) 'isOutdated': true,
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
                lines: _marked([...value.lines, ...read!.lines.skip(overlap + 1)]),
                next: read.next,
                standing: value.standing,
                terms: value.terms,
                announced: value.announced,
                caps: value.caps,
                free: value.free,
                refund: value.refund,
              );
        kept.statement = value;
        unawaited(kept.keep());
      case final Failed<Balance> failed:
        balanceTrouble = failed;
    }
    _session.tell();
    if (_isBehind) unawaited(askBalance());
  }

  static String? _aboutOf(BalanceLine line) => line.handoverId ?? line.ride?.id;

  /// A line that was read earlier does not know yet that a newer one takes it back.
  static List<BalanceLine> _marked(List<BalanceLine> lines) {
    final gone = {
      for (final line in lines)
        if (line.takesBack != null) ?_aboutOf(line),
    };
    return [
      for (final line in lines)
        line.takesBack == null && !(line.isTakenBack ?? false) && gone.contains(_aboutOf(line))
            ? BalanceLine.fromJson({...line.toJson(), 'isTakenBack': true})
            : line,
    ];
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
          lines: _marked([...now.lines, ...value.lines]),
          next: value.next,
          standing: now.standing,
          terms: now.terms,
          announced: now.announced,
          caps: now.caps,
          free: now.free,
          refund: now.refund,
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
