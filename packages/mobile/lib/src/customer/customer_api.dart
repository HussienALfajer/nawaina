import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import '../api.dart';
import 'map_scene.dart';
import 'places.dart';
import 'ride.dart';

/// What the customer app asks our server, always as the one who is signed in.
class CustomerApi {
  CustomerApi(this._api, this._token, {required this.onSignedOut});

  final Api _api;
  final String _token;

  /// The server does not know this phone any more.
  final void Function() onSignedOut;

  late final _options = Api.asPerson(_token);

  Future<Answer<Value>> _ask<Result, Value>(
    Future<Result> Function(Future<void> givenUp) send,
    Answer<Value> Function(Result) read,
  ) async {
    final answer = await _api.ask(send, read);
    if (answer case Refused(:final problem) when problem.code == 'signed_out') onSignedOut();
    return answer;
  }

  static String _key() => const Uuid().v4();

  Future<Answer<Home>> home() => _ask(
    (givenUp) => _api.server.home.getHome(abortTrigger: givenUp),
    (result) => switch (result) {
      GetHome200(:final value) => Got(value),
      GetHomeDefault(:final value) => Refused(value),
    },
  );

  /// The list, or null when it is still the one with this [mark].
  Future<Answer<({List<Landmark> places, String? mark})?>> landmarks(String? mark) => _ask(
    (givenUp) async {
      // Not with the generated client, which knows no answer without a list.
      final request = http.AbortableRequest('GET', Uri.parse('$apiUrl/v1/landmarks'), abortTrigger: givenUp);
      if (mark != null) request.headers['If-None-Match'] = mark;
      final answer = await http.Response.fromStream(await _api.client.send(request));
      return (answer.statusCode, answer.headers['etag'], answer.bodyBytes);
    },
    (result) {
      final (status, newMark, bytes) = result;
      if (status == 304) return const Got(null);
      final json = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
      return status == 200
          ? Got((places: Landmarks.fromJson(json).landmarks, mark: newMark))
          : Refused(Problem.fromJson(json));
    },
  );

  Future<Answer<AboutMe>> about() => _ask(
    (givenUp) => _api.server.about.getAboutMe(abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetAboutMe200(:final value) => Got(value),
      GetAboutMeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> changeMe(ChangedCustomer body, {required String key}) => _ask(
    (givenUp) =>
        _api.server.about.changeMe(idempotencyKey: key, body: body, abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      ChangeMe200(:final value) => Got(value),
      ChangeMeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<int>>> myPhoto() => _ask(
    (givenUp) => _api.server.about.getMyPhoto(abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetMyPhoto200(:final value) => Got(value),
      GetMyPhotoDefault(:final value) => Refused(value),
    },
  );

  /// Null takes the photo away.
  Future<Answer<AboutMe>> changePhoto(List<int>? picture, {required String key}) => picture == null
      ? _ask(
          (givenUp) =>
              _api.server.about.deleteMyPhoto(idempotencyKey: key, abortTrigger: givenUp, options: _options),
          (result) => switch (result) {
            DeleteMyPhoto200(:final value) => Got(value),
            DeleteMyPhotoDefault(:final value) => Refused(value),
          },
        )
      : _ask(
          (givenUp) => _api.server.about.changeMyPhoto(
            idempotencyKey: key,
            body: NewPhoto(picture: base64Encode(picture)),
            abortTrigger: givenUp,
            options: _options,
          ),
          (result) => switch (result) {
            ChangeMyPhoto200(:final value) => Got(value),
            ChangeMyPhotoDefault(:final value) => Refused(value),
          },
        );

  Future<Answer<SignInCode>> sendCode(String number, {required String key}) =>
      _api.sendCode(number, key: key);

  Future<Answer<AboutMe>> changeNumber(String number, String code, {required String key}) => _ask(
    (givenUp) => _api.server.about.changeMyNumber(
      idempotencyKey: key,
      body: NewNumber(number: number, code: code),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      ChangeMyNumber200(:final value) => Got(value),
      ChangeMyNumberDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> savePlace(NewSavedPlace place, {required String key}) => _ask(
    (givenUp) => _api.server.about.savePlace(
      idempotencyKey: key,
      body: place,
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      SavePlace200(:final value) => Got(value),
      SavePlaceDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> deletePlace(String id, {required String key}) => _ask(
    (givenUp) =>
        _api.server.about.deletePlace(id: id, idempotencyKey: key, abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      DeletePlace200(:final value) => Got(value),
      DeletePlaceDefault(:final value) => Refused(value),
    },
  );

  /// The name of the street there, where the map has one.
  Future<Answer<String?>> street(Spot spot) => _ask(
    (givenUp) => _api.server.customerRide.findStreet(
      body: CityPlace(longitude: spot.longitude, latitude: spot.latitude),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      FindStreet200(:final value) => Got(value.name),
      FindStreetDefault(:final value) => Refused(value),
    },
  );

  /// Asked again it is another price of the same moment, so the key does not matter.
  Future<Answer<HeldPrice>> quote(Place from, Place to, CarType type) => _ask(
    (givenUp) => _api.server.customerRide.createQuote(
      idempotencyKey: _key(),
      body: NewQuote(
        from: from.toBody(),
        to: to.toBody(),
        vehicleType: NewQuoteVehicleType.fromJson(type.name),
      ),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      CreateQuote201(:final value) => Got(HeldPrice.of(value)),
      CreateQuoteDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> order(String quoteId, String? note, {required String key}) => _ask(
    (givenUp) => _api.server.customerRide.createRide(
      idempotencyKey: key,
      body: NewRide(quoteId: quoteId, note: note),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      CreateRide201(:final value) => Got(CustomerRide(value.toJson())),
      CreateRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide?>> giveUp(String orderKey, {required String key}) => _ask(
    (givenUp) => _api.server.customerRide.giveUpOrder(
      idempotencyKey: key,
      body: GivenUpOrder(orderKey: orderKey),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      GiveUpOrder200(:final value) => Got(value.ride == null ? null : CustomerRide(value.ride!.toJson())),
      GiveUpOrderDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Present>> current() => _ask(
    (givenUp) => _api.server.customerRide.getCurrentRide(abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetCurrentRide200(:final value) => Got(Present.of(value)),
      GetCurrentRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<RideSummary>>> rides({String? before}) => _ask(
    (givenUp) => _api.server.customerRide.getRides(before: before, abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetRides200(:final value) => Got(value.rides),
      GetRidesDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> ride(String id) => _ask(
    (givenUp) => _api.server.customerRide.getRide(id: id, abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetRide200(:final value) => Got(CustomerRide(value.toJson())),
      GetRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<int>>> captainPhoto(String id) => _ask(
    (givenUp) => _api.server.customerRide.getCaptainPhoto(id: id, abortTrigger: givenUp, options: _options),
    (result) => switch (result) {
      GetCaptainPhoto200(:final value) => Got(value),
      GetCaptainPhotoDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> cancel(String id, {required String key}) => _ask(
    (givenUp) => _api.server.customerRide.cancelRide(
      id: id,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      CancelRide200(:final value) => Got(CustomerRide(value.toJson())),
      CancelRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<HeldPrice>> proposeDestination(String id, Place to) => _ask(
    (givenUp) => _api.server.customerRide.proposeDestination(
      id: id,
      idempotencyKey: _key(),
      body: NewDestination(to: to.toBody()),
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      ProposeDestination201(:final value) => Got(HeldPrice.of(value)),
      ProposeDestinationDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> answer(String id, RideAnswer body, {required String key}) => _ask(
    (givenUp) => _api.server.customerRide.answerRide(
      id: id,
      idempotencyKey: key,
      body: body,
      abortTrigger: givenUp,
      options: _options,
    ),
    (result) => switch (result) {
      AnswerRide200(:final value) => Got(CustomerRide(value.toJson())),
      AnswerRideDefault(:final value) => Refused(value),
    },
  );

  /// The open connection. It ends when the network does, and says nothing for longer than 15 s only then.
  /// Throws where it cannot be opened.
  Stream<Present> live(Future<void> closed) async* {
    final request = http.AbortableRequest('GET', Uri.parse('$apiUrl/v1/live'), abortTrigger: closed)
      ..headers['Authorization'] = 'Bearer $_token'
      ..headers['Accept'] = 'text/event-stream';
    final answer = await _api.client.send(request).timeout(giveUpAfter);
    if (answer.statusCode != 200) {
      await answer.stream.listen(null).cancel();
      throw http.ClientException('HTTP ${answer.statusCode}', request.url);
    }
    final lines = answer.stream
        .timeout(const Duration(seconds: 35))
        .transform(utf8.decoder)
        .transform(const LineSplitter());
    await for (final line in lines) {
      if (!line.startsWith('data: ')) continue;
      yield Present.of(CurrentRide.fromJson(jsonDecode(line.substring(6)) as Map<String, dynamic>));
    }
  }
}
