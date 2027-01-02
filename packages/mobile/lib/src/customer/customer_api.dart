import 'dart:convert';

import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../person_api.dart';
import 'map_scene.dart';
import 'places.dart';
import 'ride.dart';

/// What the customer app asks our server, always as the one who is signed in.
class CustomerApi extends PersonApi {
  CustomerApi(super.api, super.token, {required super.onSignedOut});

  static String _key() => const Uuid().v4();

  Future<Answer<AboutMe>> about() => ask(
    (givenUp) => api.server.about.getAboutMe(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetAboutMe200(:final value) => Got(value),
      GetAboutMeDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> changeMe(ChangedCustomer body, {required String key}) => ask(
    (givenUp) =>
        api.server.about.changeMe(idempotencyKey: key, body: body, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      ChangeMe200(:final value) => Got(value),
      ChangeMeDefault(:final value) => Refused(value),
    },
  );

  /// Which text about their data they agreed to, and which one stands now.
  Future<Answer<ConsentOfMe>> consent() => ask(
    (givenUp) => api.server.leaving.getMyConsent(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetMyConsent200(:final value) => Got(value),
      GetMyConsentDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<ConsentOfMe>> agreeAgain(String version, {required String key}) => ask(
    (givenUp) => api.server.leaving.agreeAgain(
      idempotencyKey: key,
      body: AgreeingAgain(version: version),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AgreeAgain200(:final value) => Got(value),
      AgreeAgainDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<int>>> myPhoto() => ask(
    (givenUp) => api.server.about.getMyPhoto(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetMyPhoto200(:final value) => Got(value),
      GetMyPhotoDefault(:final value) => Refused(value),
    },
  );

  /// Null takes the photo away.
  Future<Answer<AboutMe>> changePhoto(List<int>? picture, {required String key}) => picture == null
      ? ask(
          (givenUp) =>
              api.server.about.deleteMyPhoto(idempotencyKey: key, abortTrigger: givenUp, options: options),
          (result) => switch (result) {
            DeleteMyPhoto200(:final value) => Got(value),
            DeleteMyPhotoDefault(:final value) => Refused(value),
          },
        )
      : ask(
          (givenUp) => api.server.about.changeMyPhoto(
            idempotencyKey: key,
            body: NewPhoto(picture: base64Encode(picture)),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            ChangeMyPhoto200(:final value) => Got(value),
            ChangeMyPhotoDefault(:final value) => Refused(value),
          },
        );

  Future<Answer<SignInCode>> sendCode(String number, {required String key}) => api.sendCode(number, key: key);

  Future<Answer<AboutMe>> changeNumber(String number, String code, {required String key}) => ask(
    (givenUp) => api.server.about.changeMyNumber(
      idempotencyKey: key,
      body: NewNumber(number: number, code: code),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ChangeMyNumber200(:final value) => Got(value),
      ChangeMyNumberDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> savePlace(NewSavedPlace place, {required String key}) => ask(
    (givenUp) =>
        api.server.about.savePlace(idempotencyKey: key, body: place, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      SavePlace200(:final value) => Got(value),
      SavePlaceDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutMe>> deletePlace(String id, {required String key}) => ask(
    (givenUp) =>
        api.server.about.deletePlace(id: id, idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      DeletePlace200(:final value) => Got(value),
      DeletePlaceDefault(:final value) => Refused(value),
    },
  );

  /// The name of the street there, where the map has one.
  Future<Answer<String?>> street(Spot spot) => ask(
    (givenUp) => api.server.customerRide.findStreet(
      body: CityPlace(longitude: spot.longitude, latitude: spot.latitude),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      FindStreet200(:final value) => Got(value.name),
      FindStreetDefault(:final value) => Refused(value),
    },
  );

  /// Asked again it is another price of the same moment, so the key does not matter.
  Future<Answer<HeldPrice>> quote(Place from, Place to, CarType type) => ask(
    (givenUp) => api.server.customerRide.createQuote(
      idempotencyKey: _key(),
      body: NewQuote(
        from: from.toBody(),
        to: to.toBody(),
        vehicleType: NewQuoteVehicleType.fromJson(type.name),
      ),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      CreateQuote201(:final value) => Got(HeldPrice.of(value)),
      CreateQuoteDefault(:final value) => Refused(value),
    },
  );

  /// Each question counts, so a second one is meant as a second one.
  Future<Answer<bool>> isCaptainNear(String quoteId) => ask(
    (givenUp) => api.server.customerRide.isCaptainNear(
      id: quoteId,
      idempotencyKey: _key(),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      IsCaptainNear200(:final value) => Got(value.isNear),
      IsCaptainNearDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> order(String quoteId, String? note, {required String key}) => ask(
    (givenUp) => api.server.customerRide.createRide(
      idempotencyKey: key,
      body: NewRide(quoteId: quoteId, note: note),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      CreateRide201(:final value) => Got(CustomerRide(value.toJson())),
      CreateRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide?>> giveUp(String orderKey, {required String key}) => ask(
    (givenUp) => api.server.customerRide.giveUpOrder(
      idempotencyKey: key,
      body: GivenUpOrder(orderKey: orderKey),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      GiveUpOrder200(:final value) => Got(value.ride == null ? null : CustomerRide(value.ride!.toJson())),
      GiveUpOrderDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Present>> current() => ask(
    (givenUp) => api.server.customerRide.getCurrentRide(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetCurrentRide200(:final value) => Got(Present.of(value)),
      GetCurrentRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<RideSummary>>> rides({String? before}) => ask(
    (givenUp) => api.server.customerRide.getRides(before: before, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetRides200(:final value) => Got(value.rides),
      GetRidesDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> ride(String id) => ask(
    (givenUp) => api.server.customerRide.getRide(id: id, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetRide200(:final value) => Got(CustomerRide(value.toJson())),
      GetRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<int>>> captainPhoto(String id) => ask(
    (givenUp) => api.server.customerRide.getCaptainPhoto(id: id, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetCaptainPhoto200(:final value) => Got(value),
      GetCaptainPhotoDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> cancel(String id, {required int shown, required String key}) => ask(
    (givenUp) => api.server.customerRide.cancelRide(
      id: id,
      idempotencyKey: key,
      body: RideCancellation(shownPenalty: shown),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      CancelRide200(:final value) => Got(CustomerRide(value.toJson())),
      CancelRideDefault(:final value) => Refused(value),
    },
  );

  /// The link of this ride for the family. Asked for again it is the same one.
  Future<Answer<String>> share(String id, {Duration within = giveUpAfter}) => ask(
    (givenUp) =>
        api.server.sharing.shareRide(id: id, idempotencyKey: _key(), abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      ShareRide200(:final value) => Got(value.url),
      ShareRideDefault(:final value) => Refused(value),
    },
    within: within,
  );

  Future<Answer<void>> stopSharing(String id) => ask(
    (givenUp) => api.server.sharing.stopSharingRide(
      id: id,
      idempotencyKey: _key(),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      StopSharingRide204() => const Got(null),
      StopSharingRideDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<HeldPrice>> proposeDestination(String id, Place to) => ask(
    (givenUp) => api.server.customerRide.proposeDestination(
      id: id,
      idempotencyKey: _key(),
      body: NewDestination(to: to.toBody()),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ProposeDestination201(:final value) => Got(HeldPrice.of(value)),
      ProposeDestinationDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CustomerRide>> answer(String id, RideAnswer body, {required String key}) => ask(
    (givenUp) => api.server.customerRide.answerRide(
      id: id,
      idempotencyKey: key,
      body: body,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AnswerRide200(:final value) => Got(CustomerRide(value.toJson())),
      AnswerRideDefault(:final value) => Refused(value),
    },
  );

  /// The open connection.
  Future<Stream<Present>> live(Future<void> closed) async =>
      (await states(closed)).map((json) => Present.of(CurrentRide.fromJson(json)));
}
