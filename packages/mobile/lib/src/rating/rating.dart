import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show GivenRating;

import '../api.dart';

/// The words beside the stars, by their names in the contract. Those of a good ride are others than those of a bad one.
abstract final class RatingWords {
  static const _good = ['clean_car', 'calm_driving', 'polite', 'on_time'];
  static const _bad = ['late', 'fast_driving', 'dirty_car', 'asked_for_more', 'unkind'];
  static const _goodCustomer = ['polite', 'was_ready', 'clear_address'];
  static const _badCustomer = ['kept_waiting', 'did_not_pay_all', 'unkind', 'wrong_address'];

  static List<String> of(int stars, {required bool isOfCaptain}) => switch ((stars >= 4, isOfCaptain)) {
    (true, true) => _good,
    (false, true) => _bad,
    (true, false) => _goodCustomer,
    (false, false) => _badCustomer,
  };
}

typedef SendRating = Future<Answer<GivenRating>> Function(
  int stars,
  Set<String> words, {
  required String key,
});

/// What somebody is about to say of a ride. It stays while the page is open, also without internet.
class RatingDraft extends ChangeNotifier {
  RatingDraft(this._send);
  final SendRating _send;

  int stars = 0;
  final words = <String>{};
  bool isSending = false;
  Failed<Object?>? failure;
  bool _isOver = false;
  final _intention = Intention();

  void choose(int count) {
    if (isSending) return;
    if ((count >= 4) != (stars >= 4)) words.clear();
    stars = count;
    failure = null;
    notifyListeners();
  }

  void turn(String word) {
    if (isSending) return;
    if (!words.remove(word)) words.add(word);
    notifyListeners();
  }

  Future<void> send() async {
    if (isSending || stars == 0) return;
    isSending = true;
    failure = null;
    notifyListeners();
    final answer = await _send(stars, words, key: _intention.keyFor('$stars ${words.join(' ')}'));
    if (_isOver) return;
    isSending = false;
    failure = answer is Failed<GivenRating> ? answer : null;
    if (answer case Got() || Refused()) _intention.end();
    notifyListeners();
  }

  @override
  void dispose() {
    _isOver = true;
    super.dispose();
  }
}
