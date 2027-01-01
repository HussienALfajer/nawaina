import 'dart:async';
import 'dart:convert';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../api.dart';
import '../person_api.dart';
import '../writing/writing.dart';
import '../penalties/penalty_keeper.dart';
import 'kept_cases.dart';

/// Whoever holds this phone, a customer or a captain: what the pages of a complaint need to know of them.
abstract interface class WhoHasCases implements WhoWrites {
  CaseKeeper get cases;

  /// Every ride that the phone knows, the last one first.
  List<RideSummary> get knownRides;

  /// One ride is another one now.
  void takeSummary(RideSummary news);

  /// By the server, for what changed behind the phone.
  Future<Object?> askRides();
}

/// Complaints, questions, a warning, forgotten things and the discount: what the server says of them, and what was
/// just done here and may not be in its next message yet.
class CaseKeeper {
  CaseKeeper(this._api, this.kept, this.who, {required this._onChanged, required this.heard});

  final PersonApi _api;
  final KeptCases kept;
  final WhoHasCases who;
  final void Function() _onChanged;
  final Answer<T> Function<T>(Answer<T> answer) heard;

  /// What is owed between customers and captains.
  late final penalties = PenaltyKeeper(_api, kept, this);

  bool _isOver = false;
  Timer? _keeps;

  /// What the server answered here, one by one. A message that was on its way at that moment does not know it.
  final _complaints = <String, Complaint>{};
  final _lost = <String, LostItem>{};
  final _read = <String>{};

  void end() {
    _isOver = true;
    if (_keeps?.isActive ?? false) unawaited(kept.keep());
    _keeps?.cancel();
  }

  // --- what there is

  /// Questions that wait for this person and can still be answered.
  List<Complaint> get asked => [
    for (final one in kept.now?.asked ?? const <Complaint>[])
      if (complaint(one.id) ?? one case final now
          when now.state.toJson() == 'open' && isAsked(now) && !now.asked!.isAnswered)
        now,
  ];

  /// Decided, and not read here yet.
  List<Complaint> get closed => [
    for (final one in kept.now?.closed ?? const <Complaint>[])
      if (!_read.contains(_newsOf(one))) one,
  ];

  /// A refund that is taken back is news again, also for whoever has read the decision.
  static String _newsOf(Complaint one) => one.takenBack == null ? one.id : '${one.id} taken back';

  CasesWarning? get warning => switch (kept.now?.warning) {
    final one? when !_read.contains(one.id) => one,
    _ => null,
  };

  List<LostItem> get lostItems => [
    for (final one in kept.now?.lostItems ?? const <LostItem>[]) _newer(one, _lost[one.id]),
  ];

  int get discount => kept.discount ?? 0;

  /// How often it is worth asking whether we or the captain answered. Nobody waits for anything: never.
  Duration? get asksAgain {
    final lost = [...lostItems, for (final ride in who.knownRides) ?lostOf(ride)];
    if (lost.any((one) => const {'asked', 'late'}.contains(one.state.toJson()))) {
      return const Duration(seconds: 20);
    }
    final waits =
        lost.any((one) => one.state.toJson() == 'found') ||
        who.knownRides.any((ride) => ofRide(ride)?.state.toJson() == 'open');
    return waits || penalties.objected.isNotEmpty ? const Duration(minutes: 1) : null;
  }

  /// The other side was asked, and there is still time.
  bool isAsked(Complaint one) => one.asked != null && !one.asked!.isOver && one.asked!.until.isAfter(who.now);

  /// The one with this name, as far as the phone knows it, also without internet.
  Complaint? complaint(String id) {
    Complaint? best = _complaints[id];
    for (final other in [
      ...?kept.now?.closed,
      ...?kept.now?.asked,
      for (final ride in who.knownRides) ?complaintOf(ride),
    ]) {
      if (other.id == id && (best == null || _progress(other) > _progress(best))) best = other;
    }
    return best;
  }

  /// What this person wrote about a ride.
  static Complaint? complaintOf(RideSummary ride) =>
      ride.complaint == null ? null : Complaint.fromJson(ride.complaint!.toJson());

  Complaint? ofRide(RideSummary ride) => switch (complaintOf(ride)) {
    final one? => complaint(one.id) ?? one,
    _ => null,
  };

  LostItem? lostOf(RideSummary ride) {
    LostItem? best = ride.lostItem == null ? null : LostItem.fromJson(ride.lostItem!.toJson());
    for (final other in [...?kept.now?.lostItems, ..._lost.values]) {
      if (other.ride.id == ride.id && (best == null || !other.askedAt.isBefore(best.askedAt))) {
        best = best == null || other.id != best.id ? other : _newer(best, other);
      }
    }
    return best;
  }

  /// Whether something can still be said about this ride (RIDE-38).
  bool canHelp(RideSummary ride) => ride.helpUntil?.isAfter(who.now) ?? false;

  /// A refund that was taken back comes after the decision that gave it.
  static int _progress(Complaint one) => one.takenBack != null
      ? 4
      : one.state.toJson() == 'closed'
      ? 3
      : one.asked == null
      ? 0
      : one.asked!.isAnswered
      ? 2
      : 1;

  static const _order = ['asked', 'late', 'found', 'not_found', 'returned'];
  static LostItem _newer(LostItem one, LostItem? other) =>
      other == null || _order.indexOf(other.state.toJson()) < _order.indexOf(one.state.toJson())
      ? one
      : other;

  // --- what the server says

  /// Whether something is another one now.
  bool take(Cases? news, {int? discount}) {
    if (news == null && discount == null) return false;
    final before = kept.now;
    // What the server names again after it was silent about it is another decision.
    _read.removeWhere(
      (id) => news?.warning?.id != id && !(news?.closed.any((one) => _newsOf(one) == id) ?? true),
    );
    final isNews = discount != kept.discount || jsonEncode(before?.toJson()) != jsonEncode(news?.toJson());
    if (!isNews) return false;
    kept
      ..now = news
      ..discount = discount;
    unawaited(kept.keep());
    // The list of rides carries the same, and pages of a past ride read it there.
    String stateOf(Cases? cases) => jsonEncode([
      for (final one in cases?.closed ?? const <Complaint>[]) one.id,
      for (final one in cases?.lostItems ?? const <LostItem>[]) [one.id, one.state.toJson()],
    ]);
    if (before != null && stateOf(before) != stateOf(news)) unawaited(who.askRides());
    return true;
  }

  /// How one stands now. The page asks when it opens.
  Future<Answer<Complaint>> ask(String id) async {
    final answer = heard(await _api.complaint(id));
    if (answer case Got(:final value)) _learn(value);
    return answer;
  }

  void _learn(Complaint news) {
    if (_isOver) return;
    _complaints[news.id] = news;
    if (news.isMine) _tellRide(news.ride.id, 'complaint', news.toJson());
    _onChanged();
  }

  void _tellRide(String rideId, String part, Map<String, Object?> json) {
    final ride = who.knownRides.where((one) => one.id == rideId).firstOrNull;
    if (ride != null) who.takeSummary(RideSummary.fromJson({...ride.toJson(), part: json}));
  }

  // --- what was typed

  String draftOf(String page) => kept.drafts[page] ?? '';

  void write(String page, String words) {
    if (draftOf(page) == words) return;
    if (words.isEmpty) {
      kept.drafts.remove(page);
    } else {
      kept.drafts[page] = words;
    }
    _keeps?.cancel();
    _keeps = Timer(const Duration(milliseconds: 500), () => unawaited(kept.keep()));
  }

  void forget(Iterable<String> pages) {
    kept.drafts.removeWhere((page, _) => pages.contains(page));
    unawaited(kept.keep());
  }

  // --- what this person does. Each thing goes once at a time, and a second try carries the same key.

  final _sending = <String>{};
  final _troubles = <String, Failed<Object?>>{};
  final _keys = <String, Intention>{};

  bool isSending(String what) => _sending.contains(what);
  Failed<Object?>? troubleWith(String what) => _troubles[what];
  void forgetTrouble(String what) => _troubles.remove(what);

  Future<Answer<T>?> send<T>(String what, String content, Future<Answer<T>> Function(String key) send) async {
    if (!_sending.add(what)) return null;
    _troubles.remove(what);
    _onChanged();
    final intention = _keys[what] ??= Intention();
    final answer = heard(await send(intention.keyFor(content)));
    _sending.remove(what);
    if (_isOver) return null;
    if (answer is! NotReachable<T>) intention.end();
    if (answer is Failed<T>) _troubles[what] = answer;
    return answer;
  }

  /// The complaint as it arrived, or null when it did not.
  Future<Complaint?> complain(String rideId, String kind, {int? paid, String words = ''}) async {
    final what = 'complain $rideId';
    final body = {'kind': kind, 'paid': ?paid, if (words.trim().isNotEmpty) 'words': words.trim()};
    final answer = await send(
      what,
      jsonEncode(body),
      (key) => _api.complain(rideId, NewComplaint.fromJson(body), key: key),
    );
    Complaint? made;
    if (answer case Got(:final value)) {
      made = value;
      _learn(value);
    } else if (answer case Refused(:final problem) when problem.code == 'complaint_exists') {
      // It was sent from another phone, or the first answer was lost.
      await who.askRides();
      final ride = who.knownRides.where((one) => one.id == rideId).firstOrNull;
      made = ride == null ? null : ofRide(ride);
      if (made != null) _troubles.remove(what);
    }
    if (made != null) forget([wordsAbout(rideId, kind), amountAbout(rideId)]);
    tellIfOn();
    return made;
  }

  static String wordsAbout(String rideId, String kind) => 'words $kind $rideId';
  static String amountAbout(String rideId) => 'paid $rideId';
  static String answerTo(String id) => 'answer $id';
  static String lostIn(String rideId) => 'lost $rideId';

  Future<bool> answer(String id, String words) async {
    final answer = await send(
      answerTo(id),
      words.trim(),
      (key) => _api.answerComplaint(id, words.trim(), key: key),
    );
    if (answer case Got(:final value)) {
      forget([answerTo(id)]);
      _learn(value);
    } else if (answer is Refused<Complaint>) {
      // Answered from another phone, or decided meanwhile: its page says which.
      await ask(id);
    }
    tellIfOn();
    return answer is Got<Complaint>;
  }

  /// The decision was read, so the first page says no more about it.
  Future<void> read(String id) async {
    final news = closed.where((one) => one.id == id).map(_newsOf).firstOrNull;
    if (news == null || !_sending.add('read $id')) return;
    // Another key for other news, or the server answers with what it said to the first.
    final answer = heard(await _api.readComplaint(id, key: (_keys['read $id'] ??= Intention()).keyFor(news)));
    _sending.remove('read $id');
    if (answer case Got(:final value) when !_isOver) {
      _read.addAll([news, _newsOf(value)]);
      _learn(value);
    }
  }

  Future<bool> readWarning(String id) async {
    final answer = await send('warning', id, (key) => _api.readWarning(id, key: key));
    if (answer is Got<void>) _read.add(id);
    tellIfOn();
    return answer is Got<void>;
  }

  Future<bool> askForLost(String rideId, String words) async {
    final answer = await send(
      lostIn(rideId),
      words.trim(),
      (key) => _api.askForLostItem(rideId, words.trim(), key: key),
    );
    if (answer case Got(:final value)) {
      forget([lostIn(rideId)]);
      _learnLost(value);
    } else if (answer is Refused<LostItem>) {
      await who.askRides();
    }
    tellIfOn();
    return answer is Got<LostItem>;
  }

  /// Which of the two buttons was pressed last, for its progress.
  bool? answersFound;

  Future<bool> answerLost(String id, {required bool found}) async {
    answersFound = found;
    final answer = await send(
      'found $id',
      '$found',
      (key) => _api.answerLostItem(id, found: found, key: key),
    );
    if (answer case Got(:final value)) _learnLost(value);
    tellIfOn();
    return answer is Got<LostItem>;
  }

  void _learnLost(LostItem news) {
    if (_isOver) return;
    _lost[news.id] = news;
    _tellRide(news.ride.id, 'lostItem', news.toJson());
  }

  void tellIfOn() {
    if (!_isOver) _onChanged();
  }
}
