import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show AboutCaptain, Home, Landmark, RideSummary;
import 'package:shared_preferences/shared_preferences.dart';

import '../calls/call_keeper.dart' show withoutCall;
import '../cases/kept_cases.dart';
import '../customer/map_scene.dart';
import '../personal_shelf.dart';
import '../safety/kept_alarm.dart';
import '../writing/kept_writing.dart';
import 'joining/kept_joining.dart';
import 'money/kept_money.dart';
import 'way_voice.dart' show VoiceChoice;
import 'work.dart';
import 'working/kept_working.dart';

/// What the phone of a captain still knows without internet, and after the system has closed the app: the ride with
/// its way, and every step that has not arrived yet.
class KeptCaptain implements Kept {
  KeptCaptain._(this._open);

  /// Nobody was here before.
  KeptCaptain.empty() : _open = null;

  final SharedPreferences? _open;
  final _shelf = PersonalShelf();

  late final alarm = KeptAlarm(_shelf);

  /// What was written here and has not arrived.
  late final writing = KeptWriting(_shelf);

  late final cases = KeptCases(_shelf);

  /// Of somebody who is no captain yet: their application, and the pictures that have not arrived.
  late final joining = KeptJoining(_shelf);

  /// The papers that a captain sends while working, as long as they have not arrived.
  late final working = KeptWorking(_shelf);

  /// The balance, its lines and the shops.
  late final money = KeptMoney(_shelf);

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

  /// The way that is followed: for which leg of which ride, how far along it the car was, and all of it when it is
  /// another one than the way of the ride.
  Map<String, dynamic>? way;

  List<Step> steps = const [];
  List<RideSummary> rides = const [];
  AboutCaptain? about;

  /// Whether the account is open, and what the office waits for.
  Account account = Account.none;

  Home? home;
  List<Landmark> landmarks = const [];
  List<Landmark> aleppo = const [];
  String? landmarksMark;

  /// The page about the phone was read.
  bool isPrepared = false;

  /// An order rings. Otherwise the phone only shakes.
  bool isLoud = true;

  /// How much the voice of the way says.
  VoiceChoice voice = VoiceChoice.all;

  @override
  bool get isSuspended => account.suspension != null;

  @override
  KeptCaptain fresh() => KeptCaptain._(_open)
    ..home = home
    ..landmarks = landmarks
    ..aleppo = aleppo
    ..landmarksMark = landmarksMark
    ..isPrepared = isPrepared
    ..isLoud = isLoud
    ..voice = voice;

  static const _work = 'nawaina-work';
  static const _steps = 'nawaina-steps';
  static const _rides = 'nawaina-rides';
  static const _about = 'nawaina-about';
  static const _account = 'nawaina-account';
  static const _home = 'nawaina-home';
  static const _landmarks = 'nawaina-landmarks';
  static const _prepared = 'nawaina-prepared';
  static const _quiet = 'nawaina-quiet';
  static const _way = 'nawaina-way';
  static const _voice = 'nawaina-voice';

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
      ..isLoud = !(open.getBool(_quiet) ?? false)
      ..voice = VoiceChoice.values.asNameMap()[open.getString(_voice)] ?? VoiceChoice.all;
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
    read(_way, mine[_way], (json) => kept.way = json as Map<String, dynamic>?);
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
    read(KeptJoining.name, mine[KeptJoining.name], kept.joining.read);
    read(KeptWorking.name, mine[KeptWorking.name], kept.working.read);
    read(KeptMoney.name, mine[KeptMoney.name], kept.money.read);
    read(KeptAlarm.name, mine[KeptAlarm.name], kept.alarm.read);
    read(KeptWriting.name, mine[KeptWriting.name], kept.writing.take);
    read(KeptCases.name, mine[KeptCases.name], kept.cases.take);
    read(_about, mine[_about], (json) => kept.about = AboutCaptain.fromJson(json as Map<String, dynamic>));
    read(_account, mine[_account], (json) => kept.account = Account(json as Map<String, dynamic>));
    read(_home, open.getString(_home), (json) => kept.home = Home.fromJson(json as Map<String, dynamic>));
    read(_landmarks, open.getString(_landmarks), (json) {
      kept
        ..landmarks = [
          for (final place in (json as Map)['places'] as List)
            Landmark.fromJson(place as Map<String, dynamic>),
        ]
        ..aleppo = [
          for (final place in json['aleppo'] as List? ?? const [])
            Landmark.fromJson(place as Map<String, dynamic>),
        ]
        // An older app kept the list without these, and with the mark of the whole answer.
        ..landmarksMark = json['aleppo'] == null ? null : json['mark'] as String?;
    });
    return kept;
  }

  Future<void> keepWork() => _shelf.write(_work, {
    'atWork': atWork,
    'workKey': workKey,
    'ahead': ahead.inMilliseconds,
    'closed': closedRide,
    'ride': ride == null ? null : withoutCall(ride!.json),
    'reached': reached == null
        ? null
        : {
            'rideId': reached!.rideId,
            'longitude': reached!.spot?.longitude,
            'latitude': reached!.spot?.latitude,
            'accuracy': reached!.accuracy,
          },
  });
  Future<void> keepWay(Map<String, dynamic>? value) => _shelf.write(_way, way = value);
  Future<void> keepSteps(List<Step> value) =>
      _shelf.write(_steps, (steps = value).isEmpty ? null : [for (final step in value) step.json]);
  Future<void> keepRides(List<RideSummary> value) =>
      _shelf.write(_rides, [for (final ride in rides = value) ride.toJson()]);
  Future<void> keepAbout(AboutCaptain value) => _shelf.write(_about, (about = value).toJson());
  Future<void> keepAccount(Account value) => _shelf.write(_account, (account = value).json);

  Future<void> keepHome(Home value) async => _open?.setString(_home, jsonEncode((home = value).toJson()));
  Future<void> keepLandmarks(List<Landmark> value, List<Landmark> inAleppo, String? mark) async {
    landmarks = value;
    aleppo = inAleppo;
    landmarksMark = mark;
    await _open?.setString(
      _landmarks,
      jsonEncode({
        'mark': mark,
        'places': [for (final place in value) place.toJson()],
        'aleppo': [for (final place in inAleppo) place.toJson()],
      }),
    );
  }

  Future<void> keepPrepared() async => _open?.setBool(_prepared, isPrepared = true);
  Future<void> keepLoud({required bool isLoud}) async => _open?.setBool(_quiet, !(this.isLoud = isLoud));
  Future<void> keepVoice(VoiceChoice value) async => _open?.setString(_voice, (voice = value).name);

  @override
  Future<void> end() {
    joining.end();
    working.end();
    return _shelf.end();
  }
}
