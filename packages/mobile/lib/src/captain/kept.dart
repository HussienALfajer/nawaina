import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Home, Landmark, RideSummary;
import 'package:shared_preferences/shared_preferences.dart';

import '../customer/map_scene.dart';
import '../personal_shelf.dart';
import 'work.dart';

/// What the phone of a captain still knows without internet, and after the system has closed the app: the ride with
/// its way, and every step that has not arrived yet.
class KeptCaptain implements Kept {
  KeptCaptain._(this._open);

  /// Nobody was here before.
  KeptCaptain.empty() : _open = null;

  final SharedPreferences? _open;
  final _shelf = PersonalShelf();

  /// The ride as the server said it last, without what has not arrived yet.
  CaptainRide? ride;

  /// By how much the server's clock is ahead.
  Duration ahead = Duration.zero;
  bool atWork = false;

  /// The key of «start» or «stop» work that the server has not heard yet.
  String? workKey;

  /// The ride whose end the captain has read.
  String? closedRide;

  /// The destination is reached: the captain stands at the destination and takes the cash.
  ({String rideId, Spot? spot, double accuracy})? reached;

  List<Step> steps = const [];
  List<RideSummary> rides = const [];
  Map<String, dynamic>? about;

  Home? home;
  List<Landmark> landmarks = const [];
  String? landmarksMark;

  /// The page about the phone was read.
  bool isPrepared = false;

  /// An order rings. Otherwise the phone only shakes.
  bool isLoud = true;

  @override
  KeptCaptain fresh() => KeptCaptain._(_open)
    ..home = home
    ..landmarks = landmarks
    ..landmarksMark = landmarksMark
    ..isPrepared = isPrepared
    ..isLoud = isLoud;

  static const _work = 'nawaina-work';
  static const _steps = 'nawaina-steps';
  static const _rides = 'nawaina-rides';
  static const _about = 'nawaina-about';
  static const _home = 'nawaina-home';
  static const _landmarks = 'nawaina-landmarks';
  static const _prepared = 'nawaina-prepared';
  static const _quiet = 'nawaina-quiet';

  static Future<KeptCaptain> load() async {
    final SharedPreferences open;
    try {
      open = await SharedPreferences.getInstance();
    } on Object catch (error) {
      debugPrint('What was kept could not be opened: ${error.runtimeType}');
      return KeptCaptain.empty();
    }
    final kept = KeptCaptain._(open)
      ..isPrepared = open.getBool(_prepared) ?? false
      ..isLoud = !(open.getBool(_quiet) ?? false);
    final mine = await PersonalShelf.readAll();
    const read = PersonalShelf.read;
    read(_work, mine[_work], (json) {
      final work = json as Map<String, dynamic>;
      final reached = work['reached'] as Map<String, dynamic>?;
      kept
        ..atWork = work['atWork'] as bool
        ..workKey = work['workKey'] as String?
        ..ahead = Duration(milliseconds: work['ahead'] as int)
        ..closedRide = work['closed'] as String?
        ..ride = work['ride'] == null ? null : CaptainRide(work['ride'] as Map<String, dynamic>)
        ..reached = reached == null
            ? null
            : (
                rideId: reached['rideId'] as String,
                spot: reached['longitude'] == null
                    ? null
                    : (longitude: reached['longitude'] as double, latitude: reached['latitude'] as double),
                accuracy: (reached['accuracy'] as num).toDouble(),
              );
    });
    read(
      _steps,
      mine[_steps],
      (json) => kept.steps = [for (final step in json as List) Step(step as Map<String, dynamic>)],
    );
    read(
      _rides,
      mine[_rides],
      (json) =>
          kept.rides = [for (final ride in json as List) RideSummary.fromJson(ride as Map<String, dynamic>)],
    );
    read(_about, mine[_about], (json) => kept.about = json as Map<String, dynamic>);
    read(_home, open.getString(_home), (json) => kept.home = Home.fromJson(json as Map<String, dynamic>));
    read(_landmarks, open.getString(_landmarks), (json) {
      kept
        ..landmarks = [
          for (final place in (json as Map)['places'] as List)
            Landmark.fromJson(place as Map<String, dynamic>),
        ]
        ..landmarksMark = json['mark'] as String?;
    });
    return kept;
  }

  Future<void> keepWork() => _shelf.write(_work, {
    'atWork': atWork,
    'workKey': workKey,
    'ahead': ahead.inMilliseconds,
    'closed': closedRide,
    'ride': ride?.json,
    'reached': reached == null
        ? null
        : {
            'rideId': reached!.rideId,
            'longitude': reached!.spot?.longitude,
            'latitude': reached!.spot?.latitude,
            'accuracy': reached!.accuracy,
          },
  });
  Future<void> keepSteps(List<Step> value) =>
      _shelf.write(_steps, (steps = value).isEmpty ? null : [for (final step in value) step.json]);
  Future<void> keepRides(List<RideSummary> value) =>
      _shelf.write(_rides, [for (final ride in rides = value) ride.toJson()]);
  Future<void> keepAbout(Map<String, dynamic> value) => _shelf.write(_about, about = value);

  Future<void> keepHome(Home value) async => _open?.setString(_home, jsonEncode((home = value).toJson()));
  Future<void> keepLandmarks(List<Landmark> value, String? mark) async {
    landmarks = value;
    landmarksMark = mark;
    await _open?.setString(
      _landmarks,
      jsonEncode({
        'mark': mark,
        'places': [for (final place in value) place.toJson()],
      }),
    );
  }

  Future<void> keepPrepared() async => _open?.setBool(_prepared, isPrepared = true);
  Future<void> keepLoud({required bool isLoud}) async => _open?.setBool(_quiet, !(this.isLoud = isLoud));

  @override
  Future<void> end() => _shelf.end();
}
