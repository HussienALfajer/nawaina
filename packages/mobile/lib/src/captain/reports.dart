import 'dart:async';

import 'package:nawaina_api_client/nawaina_api_client.dart' show RideSummary;

import '../api.dart';
import '../cases/cash_due.dart';
import 'money/words.dart';
import 'session.dart';

/// What the captain told us of a customer who paid less, and what the team answered (F012).
class Report {
  const Report(this.json);
  final Map<String, dynamic> json;

  bool get isAccepted => json['state'] == 'accepted';
  bool get isRefused => json['state'] == 'refused';

  /// What the customer paid, as the captain says.
  int get amount => json['amount'] as int;

  /// The commission that came back with it.
  int get returned => json['returned'] as int;

  /// The answer of the team with a no.
  String? get words => json['words'] as String?;
}

/// What came back of a commission: with a report, or because the team looked at the ride itself.
int givenBack(Commission? its, Report? report) =>
    its != null && its.isReturned ? its.amount : report?.returned ?? 0;

/// What is left of the commission.
int cutOf(Commission its, Report? report) => givenBack(its, report) > 0 ? 0 : its.amount;

/// How a report stands for whoever reads it. When the commission came back all the same, a no is history.
bool hasStayed(Commission? its, Report report) => report.isRefused && givenBack(its, report) == 0;

/// What a ride brought in the sums: what was reported counts until somebody refuses it, and what went on to another
/// captain was never this one's.
int keptFrom(RideSummary ride, Report? report) =>
    report == null || report.isRefused ? (ride.received ?? 0) - billOfSummary(ride).moved : report.amount;

class Reports {
  Reports(this._session);
  final CaptainSession _session;

  /// What the server confirmed here. A state that was on its way at that moment does not know it yet.
  final _sent = <String, Report>{};

  /// Of a ride as the server describes it, on the receipt and in the list alike.
  Report? of(Map<String, dynamic> ride) => switch (ride['report']) {
    final Map<String, dynamic> json => Report(json),
    _ => _sent[ride['id']],
  };

  /// Once for each ride that was paid, and only for some time.
  bool canReport(Map<String, dynamic> ride) => switch (ride['reportUntil']) {
    final String until => of(ride) == null && DateTime.parse(until).isAfter(_session.now),
    _ => false,
  };

  final _intention = Intention();
  String? _of;
  bool _isSending = false;
  Failed<Object?>? _trouble;

  bool isSending(String rideId) => _isSending && _of == rideId;
  Failed<Object?>? troubleWith(String rideId) => _of == rideId ? _trouble : null;
  static bool isTooLate(Failed<Object?>? trouble) =>
      trouble is Refused && trouble.problem.code == 'report_too_late';

  void forgetTrouble() => _trouble = null;

  /// True when we know of it now, whoever told us.
  Future<bool> send(String rideId, int amount) async {
    if (_isSending) return false;
    _of = rideId;
    _isSending = true;
    _trouble = null;
    _session.tell();
    final key = _intention.keyFor('$rideId $amount');
    final answer = _session.heard(await _session.api.reportNonPayment(rideId, amount: amount, key: key));
    _isSending = false;
    switch (answer) {
      case Got(:final value):
        _intention.end();
        if (value.report?.toJson() case final json?) _sent[rideId] = Report(json);
        _session.takeSummary(value);
      case final Refused<RideSummary> refused:
        _intention.end();
        // It may have been told from another phone.
        await _session.askRides();
        final ride = _session.kept.rides.where((one) => one.id == rideId).firstOrNull;
        if (ride?.report == null) _trouble = refused;
      case final Failed<RideSummary> failed:
        // It may have arrived all the same. The state of the work says it, and the same key asks again.
        _trouble = failed;
        unawaited(_session.askWork());
    }
    _session.tell();
    return _trouble == null;
  }
}
