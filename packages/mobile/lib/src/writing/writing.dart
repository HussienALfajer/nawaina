import 'dart:async';

import 'package:flutter/foundation.dart';

import '../api.dart';
import '../person_api.dart';
import 'kept_writing.dart';
import 'ride_talk.dart';
import 'team_talk.dart';

/// Both conversations of this phone. Each app has one, and it goes on when their pages rest.
class Writing {
  Writing(
    PersonApi api,
    KeptWriting kept, {
    required void Function() onChanged,
    required Answer<T> Function<T>(Answer<T> answer) heard,
  }) : ride = RideTalk(api, kept, onChanged: onChanged, heard: heard),
       team = TeamTalk(api, kept, onChanged: onChanged, heard: heard);

  /// With the other one on the ride.
  final RideTalk ride;

  /// With the team of Nawaina.
  final TeamTalk team;

  /// There is internet again.
  void goOn() {
    unawaited(ride.goOn());
    unawaited(team.goOn());
  }

  void end() {
    ride.end();
    team.end();
  }
}

/// Whoever holds this phone, a customer or a captain: what the pages of a conversation need to know of them.
abstract interface class WhoWrites implements Listenable {
  Writing get writing;
  bool get isOffline;
  bool get isCustomer;

  /// By the clock of the server.
  DateTime get now;
}
