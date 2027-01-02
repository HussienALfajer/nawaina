import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../calls/call_keeper.dart' show withoutCall;
import '../cases/kept_cases.dart';
import '../personal_shelf.dart';
import '../safety/kept_alarm.dart';
import '../writing/kept_writing.dart';
import 'ride.dart';

/// An order that has left, or was to leave, without an answer. Its key makes sure that there is one ride
/// however often it is sent (INV-11).
class SentOrder {
  const SentOrder(this.json);

  final Map<String, dynamic> json;

  String get key => json['key'] as String;
  String get quoteId => json['quoteId'] as String;
  String? get note => json['note'] as String?;
  int get price => json['price'] as int;

  /// What the customer agreed to pay in the car.
  int get cash => json['cash'] as int? ?? price;
  CarType get type => CarType.of(json['type']);
  Map<String, dynamic> get from => json['from'] as Map<String, dynamic>;
  Map<String, dynamic> get to => json['to'] as Map<String, dynamic>;

  /// Until then it goes again by itself. Afterwards the customer says what they want.
  DateTime get until => DateTime.parse(json['until'] as String);

  /// The customer gave it up. The only wish that waits for a connection.
  String? get giveUpKey => json['giveUpKey'] as String?;

  SentOrder but(Map<String, dynamic> changed) => SentOrder({...json, ...changed});
}

/// What the phone still knows without internet. What belongs to the person is encrypted and goes when they
/// sign out; the places of the city and the announcements are public.
class KeptCustomer implements Kept {
  KeptCustomer._(this._open);

  /// Nobody was here before.
  KeptCustomer.empty() : _open = null;

  final SharedPreferences? _open;
  final _shelf = PersonalShelf();

  late final alarm = KeptAlarm(_shelf);

  /// What was written here and has not arrived.
  late final writing = KeptWriting(_shelf);

  late final cases = KeptCases(_shelf);

  AboutMe? about;
  List<RideSummary> rides = const [];

  /// The ride that is on, or whose end nobody has seen, and by how much the server's clock is ahead.
  CustomerRide? ride;
  Duration ahead = Duration.zero;

  /// Who withdrew from it.
  String? withdrew;
  SentOrder? order;
  Uint8List? photo;
  String? photoVersion;

  /// As the team wrote it. Without internet it still says why nothing can be ordered.
  CustomerSuspension? suspension;

  @override
  bool get isSuspended => suspension != null;

  Home? home;
  List<Landmark> landmarks = const [];
  List<Landmark> aleppo = const [];
  String? landmarksMark;

  /// For the next person on this phone: nothing of the one before, and the city as it is known.
  @override
  KeptCustomer fresh() => KeptCustomer._(_open)
    ..home = home
    ..landmarks = landmarks
    ..aleppo = aleppo
    ..landmarksMark = landmarksMark;

  static const _about = 'nawaina-about';
  static const _rides = 'nawaina-rides';
  static const _ride = 'nawaina-ride';
  static const _order = 'nawaina-order';
  static const _photo = 'nawaina-photo';
  static const _suspension = 'nawaina-suspension';
  static const _home = 'nawaina-home';
  static const _landmarks = 'nawaina-landmarks';

  static Future<KeptCustomer> load() async {
    final SharedPreferences open;
    try {
      open = await SharedPreferences.getInstance();
    } on Object catch (error) {
      debugPrint('What was kept could not be opened: ${error.runtimeType}');
      return KeptCustomer.empty();
    }
    final kept = KeptCustomer._(open);
    final mine = await PersonalShelf.readAll();
    const read = PersonalShelf.read;
    read(_about, mine[_about], (json) => kept.about = AboutMe.fromJson(json as Map<String, dynamic>));
    read(
      _rides,
      mine[_rides],
      (json) =>
          kept.rides = [for (final ride in json as List) RideSummary.fromJson(ride as Map<String, dynamic>)],
    );
    read(_ride, mine[_ride], (json) {
      kept
        ..ride = CustomerRide((json as Map)['ride'] as Map<String, dynamic>)
        ..ahead = Duration(milliseconds: json['ahead'] as int)
        ..withdrew = json['withdrew'] as String?;
    });
    read(_order, mine[_order], (json) => kept.order = SentOrder(json as Map<String, dynamic>));
    read(_photo, mine[_photo], (json) {
      kept
        ..photoVersion = (json as Map)['version'] as String
        ..photo = base64Decode(json['picture'] as String);
    });
    read(
      _suspension,
      mine[_suspension],
      (json) => kept.suspension = CustomerSuspension.fromJson(json as Map<String, dynamic>),
    );
    read(KeptAlarm.name, mine[KeptAlarm.name], kept.alarm.read);
    read(KeptWriting.name, mine[KeptWriting.name], kept.writing.take);
    read(KeptCases.name, mine[KeptCases.name], kept.cases.take);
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

  Future<void> keepAbout(AboutMe value) => _shelf.write(_about, (about = value).toJson());
  Future<void> keepRides(List<RideSummary> value) =>
      _shelf.write(_rides, [for (final ride in rides = value.take(50).toList()) ride.toJson()]);
  Future<void> keepRide() => _shelf.write(
    _ride,
    ride == null
        ? null
        : {'ride': withoutCall(ride!.json), 'ahead': ahead.inMilliseconds, 'withdrew': withdrew},
  );
  Future<void> keepOrder(SentOrder? value) => _shelf.write(_order, (order = value)?.json);
  Future<void> keepSuspension(CustomerSuspension? value) =>
      _shelf.write(_suspension, (suspension = value)?.toJson());
  Future<void> keepPhoto(String? version, Uint8List? picture) {
    photo = picture;
    photoVersion = version;
    return _shelf.write(
      _photo,
      version == null || picture == null ? null : {'version': version, 'picture': base64Encode(picture)},
    );
  }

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

  @override
  Future<void> end() => _shelf.end();
}
