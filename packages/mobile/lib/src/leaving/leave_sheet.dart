import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Deletion, DeletionBlocked2, HomeOffice;
import 'package:uuid/uuid.dart';

import '../amount.dart';
import '../api.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart' show Loading;
import '../notice.dart';
import '../person_api.dart';
import '../sheet.dart';
import '../syrian_time.dart';
import '../theme.dart';

/// What an account is asked and told before it is deleted (F018).
class _Leaving extends ChangeNotifier {
  _Leaving(this._api);
  final PersonApi _api;
  final _key = const Uuid().v4();
  bool _isOver = false;

  Deletion? shown;
  Failed<Object?>? failure;
  bool isDeleting = false;

  /// Nobody answered the deletion itself, so it may have happened.
  bool isUnsure = false;

  Future<void> ask() async {
    failure = null;
    _tell();
    switch (await _api.deletion()) {
      case Got(:final value):
        shown = value;
      case final Failed<Deletion> failed:
        shown = null;
        failure = failed;
    }
    _tell();
  }

  /// True when the account is gone.
  Future<bool> delete() async {
    if (isDeleting) return false;
    isDeleting = true;
    failure = null;
    isUnsure = false;
    _tell();
    final answer = await _api.deleteMe(key: _key);
    isDeleting = false;
    switch (answer) {
      case Got():
        return true;
      case Refused(:final problem) when problem.code == 'deletion_blocked':
        // Something began since the question, and the sheet has to say what.
        await ask();
      case final Failed<void> failed:
        failure = failed;
        isUnsure = failed is NotReachable;
    }
    _tell();
    return false;
  }

  void _tell() {
    if (!_isOver) notifyListeners();
  }

  @override
  void dispose() {
    _isOver = true;
    super.dispose();
  }
}

/// How the sheet was left: the account is gone, or something has to end first and this person opens it.
sealed class LeftBy {
  const LeftBy();
}

class Gone extends LeftBy {
  const Gone({required this.wasSuspended});
  final bool wasSuspended;
}

class Opens extends LeftBy {
  const Opens(this.what);
  final DeletionBlocked2 what;
}

/// Asks the server first what stands in the way, says it, and deletes.
Future<LeftBy?> askToLeave(
  BuildContext context,
  PersonApi api, {
  required bool isCustomer,
  required DateTime Function() now,
  HomeOffice? office,

  /// Steps of a ride that still wait on this phone would be lost.
  ValueListenable<bool>? hasUnsent,

  /// Whether the ride of a complaint can be opened here.
  bool Function(String rideId)? knowsRide,
}) async {
  final texts = Texts.of(context);
  final leaving = _Leaving(api);
  unawaited(leaving.ask());
  final by = Listenable.merge([leaving, hasUnsent]);
  try {
    return await showSheet<LeftBy>(
      context,
      title: '',
      follows: (
        by: by,
        title: () => switch (leaving.shown) {
          null => texts.deleteAccount,
          _ when leaving.isUnsure => texts.deletionUnsureTitle,
          Deletion(blocked: null) => texts.deleteAccountQuestion,
          final its when its.blocked!.reason.toJson() == 'balance' => texts.weReturnFirst(amount(its.refund)),
          _ => texts.cannotDeleteNow,
        },
      ),
      children: (context) {
        void close([LeftBy? how]) => Navigator.of(context).pop(how);
        final its = leaving.shown;
        if (its == null) return _asking(texts, leaving);
        if (its.blocked case final blocked?) {
          return blocked.reason.toJson() == 'balance'
              ? _balance(context, its, office, close)
              : _blocked(context, blocked, close, now(), isCustomer: isCustomer, knowsRide: knowsRide);
        }
        return _question(
          context,
          leaving,
          its,
          isCustomer: isCustomer,
          waits: hasUnsent?.value ?? false,
          onDelete: () async {
            if (await leaving.delete() && context.mounted) close(Gone(wasSuspended: its.isSuspended));
          },
          onStay: close,
        );
      },
    );
  } finally {
    leaving.dispose();
  }
}

Widget _strong(BuildContext context, String text) =>
    Text(text, style: LookType.text.copyWith(color: coloursOf(context).ink));

List<Widget> _asking(Texts texts, _Leaving leaving) => switch (leaving.failure) {
  null => [
    Padding(
      padding: const EdgeInsets.symmetric(vertical: LookSpace.edge),
      child: Center(child: Loading(texts.loading)),
    ),
  ],
  final failed => [
    Notice(
      kind: failed is NotReachable ? NoticeKind.offline : NoticeKind.error,
      text: failureText(texts, failed),
    ),
    Button(text: texts.retry, onPress: () => unawaited(leaving.ask())),
  ],
};

List<Widget> _balance(BuildContext context, Deletion its, HomeOffice? office, VoidCallback close) {
  final texts = Texts.of(context);
  return [
    _strong(context, texts.fetchItFirst),
    PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          NameAndValue(texts.balanceOnly, amount(its.refund + its.rest + its.gifts)),
          NameAndValue(texts.comesBackInCash, amount(its.refund)),
          if (its.rest > 0) NameAndValue(texts.tooSmallForCash, amount(its.rest)),
          if (its.gifts > 0) NameAndValue(texts.giftsNoCash, amount(its.gifts)),
          if (office != null) NameAndValue(texts.officeOfNawaina, office.address),
          if (office?.hours case final hours?) NameAndValue(texts.officeHours, hours),
        ],
      ),
    ),
    Button(text: texts.iWillComeBy, onPress: close),
  ];
}

List<Widget> _blocked(
  BuildContext context,
  DeletionBlocked2 what,
  void Function([LeftBy?]) close,
  DateTime now, {
  required bool isCustomer,
  bool Function(String rideId)? knowsRide,
}) {
  final texts = Texts.of(context);
  final from = what.from;
  final until = from == null ? null : _until(texts, from, now);
  final (text, opens) = switch (what.reason.toJson()) {
    'ride' => (isCustomer ? texts.rideStillOn : texts.rideStillOnCaptain, texts.openTheRide),
    'alarm' => (texts.alarmStillOpen, texts.openIt),
    'handover' => (texts.amountWaits, texts.openTheAmount),
    'complaint' => _ofComplaint(texts, what, now, until, knowsRide),
    'correction' => (texts.amountUnderReview, null),
    'recent_ride' when from != null => (
      switch (what.rideAt) {
        // For so many days a customer can still write about a ride (RIDE-37).
        final ended? => texts.lastRideRecent(
          syrianDay(texts, ended, now),
          (from.difference(ended).inMinutes / Duration.minutesPerDay).round(),
          until!,
        ),
        // The same for everybody: whether the other side has asked for help is not to be read from it.
        null => texts.somethingToFinishUntil(until!),
      },
      null,
    ),
    _ => (texts.somethingToFinish, null),
  };
  return [
    _strong(context, text),
    Button(text: opens ?? texts.understood, onPress: () => close(opens == null ? null : Opens(what))),
  ];
}

/// Tomorrow at an hour, or a whole date: a weekday alone may be this week's or the next one's.
String _until(Texts texts, DateTime moment, DateTime now) =>
    syrianDay(texts, moment, now) == texts.today ||
        syrianDay(texts, moment.subtract(_aDay), now) == texts.today
    ? syrianDeadline(texts, moment, now)
    : texts.dateAndTime(syrianDate(texts, moment), syrianTime(moment));
const _aDay = Duration(days: 1);

(String, String?) _ofComplaint(
  Texts texts,
  DeletionBlocked2 what,
  DateTime now,
  String? until,
  bool Function(String rideId)? knowsRide,
) {
  final answerBy = what.answerBy;
  final isMine = what.isMine ?? false;
  final when = answerBy == null || !answerBy.isAfter(now) ? null : syrianDeadline(texts, answerBy, now);
  final words = [
    isMine ? texts.ownComplaintOpen(ltr(what.case2 ?? '')) : texts.complaintOnRide(ltr(what.ride ?? '')),
    // Before «we answer soon»: nothing goes on until this person has answered.
    if (what.canAnswer ?? false)
      when == null ? texts.weDecideAfterYou : texts.weDecideBefore(when)
    else
      when == null
          ? texts.weAnswerSoon
          : (isMine ? texts.weAnswerYouBefore(when) : texts.weAnswerBefore(when)),
    if (until != null) texts.thenAfter(until),
  ].join(' ');
  final opens = isMine
      ? texts.openTheComplaint
      : (what.canAnswer ?? false)
      ? texts.answerTheComplaint
      : what.rideId != null && (knowsRide?.call(what.rideId!) ?? false)
      ? texts.openTheRide
      : null;
  return (words, opens);
}

List<Widget> _question(
  BuildContext context,
  _Leaving leaving,
  Deletion its, {
  required bool isCustomer,
  required bool waits,
  required Future<void> Function() onDelete,
  required VoidCallback onStay,
}) {
  final texts = Texts.of(context);
  final failed = leaving.failure;
  return [
    _strong(context, isCustomer ? texts.deleteWhat : texts.deleteWhatCaptain),
    Say(isCustomer ? texts.onlyThisApp : texts.onlyThisAppCaptain),
    if (its.discount > 0) Notice(kind: NoticeKind.warning, text: texts.discountIsLost(amount(its.discount))),
    if (its.gifts > 0) Notice(kind: NoticeKind.warning, text: texts.giftsAreLost(amount(its.gifts))),
    if (its.rest > 0) Notice(kind: NoticeKind.warning, text: texts.restIsLost(amount(its.rest))),
    if (its.penalties case final lost? when lost > 0)
      Notice(kind: NoticeKind.warning, text: texts.penaltiesAreLost(amount(lost))),
    if (its.debt > 0) Notice(kind: NoticeKind.warning, text: texts.debtStays(amount(its.debt))),
    if (its.isSuspended)
      Notice(
        kind: NoticeKind.information,
        text: isCustomer ? texts.suspensionStays : texts.suspensionStaysCaptain,
      ),
    if (waits) Notice(kind: NoticeKind.offline, text: texts.signOutWaits),
    if (failed != null)
      Notice(
        kind: leaving.isUnsure ? NoticeKind.offline : NoticeKind.error,
        text: leaving.isUnsure ? texts.deletionUnsure : failureText(texts, failed),
      ),
    Button(
      text: texts.deleteAccount,
      kind: ButtonKind.danger,
      busy: leaving.isDeleting,
      missing: waits ? texts.waitsForInternet : null,
      onPress: () => unawaited(onDelete()),
    ),
    // Nobody can promise any more that the account stays.
    Button(text: leaving.isUnsure ? texts.close : texts.keepAccount, kind: ButtonKind.quiet, onPress: onStay),
  ];
}
