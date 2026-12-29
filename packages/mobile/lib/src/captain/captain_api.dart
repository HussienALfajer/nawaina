import 'package:nawaina_api_client/nawaina_api_client.dart' hide CaptainRide, Offer;
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../customer/map_scene.dart' show Spot;
import '../person_api.dart';
import 'work.dart';

/// What the captain app asks our server, always as the one who is signed in. No answer holds the start code or a
/// phone number.
class CaptainApi extends PersonApi {
  CaptainApi(super.api, super.token, {required super.onSignedOut});

  /// The car, and how near it has to be before the captain can say that it is there.
  Future<Answer<Map<String, dynamic>>> about() => ask(
    (givenUp) => api.server.captainRide.getAboutCaptain(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetAboutCaptain200(:final value) => Got(value.toJson()),
      GetAboutCaptainDefault(:final value) => Refused(value),
    },
  );

  /// Everything that the app shows, as `Work` of the contract.
  Future<Answer<Map<String, dynamic>>> work() => ask(
    (givenUp) => api.server.captainRide.getWork(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetWork200(:final value) => Got(value.toJson()),
      GetWorkDefault(:final value) => Refused(value),
    },
  );
  Future<Stream<Map<String, dynamic>>> live(Future<void> closed) => states(closed);

  Future<Answer<Map<String, dynamic>>> setWork({required bool atWork, required String key}) => ask(
    (givenUp) => api.server.captainRide.setWork(
      idempotencyKey: key,
      body: SetWork(atWork: atWork),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      SetWork200(:final value) => Got(value.toJson()),
      SetWorkDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<void>> position(Map<String, dynamic> body) => ask(
    (givenUp) => api.server.captainRide.sendPosition(
      idempotencyKey: const Uuid().v4(),
      body: NewPosition.fromJson(body),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      SendPosition204() => const Got(null),
      SendPositionDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<CaptainRide>> accept(String offerId, {required String key}) => ask(
    (givenUp) => api.server.captainRide.acceptOffer(
      id: offerId,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      AcceptOffer200(:final value) => Got(CaptainRide(value.toJson())),
      AcceptOfferDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Map<String, dynamic>>> refuse(String offerId, {required String key}) => ask(
    (givenUp) => api.server.captainRide.refuseOffer(
      id: offerId,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      RefuseOffer200(:final value) => Got(value.toJson()),
      RefuseOfferDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Map<String, dynamic>>> withdraw(String rideId, {required String key}) => ask(
    (givenUp) => api.server.captainRide.withdrawFromRide(
      id: rideId,
      idempotencyKey: key,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      WithdrawFromRide200(:final value) => Got(value.toJson()),
      WithdrawFromRideDefault(:final value) => Refused(value),
    },
  );

  /// The best way from here, as `CaptainWay` of the contract. A question that changes nothing.
  Future<Answer<Map<String, dynamic>>> wayFrom(String rideId, Spot here, int? heading) => ask(
    (givenUp) => api.server.captainRide.getWayFromHere(
      idempotencyKey: const Uuid().v4(),
      body: FromHere(
        rideId: rideId,
        place: CityPlace(longitude: here.longitude, latitude: here.latitude),
        heading: heading,
      ),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      GetWayFromHere200(:final value) => Got(value.toJson()),
      GetWayFromHereDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<List<RideSummary>>> rides() => ask(
    (givenUp) => api.server.captainRide.getCaptainRides(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetCaptainRides200(:final value) => Got(value.rides),
      GetCaptainRidesDefault(:final value) => Refused(value),
    },
  );

  /// The same step again has the same key and the same time. Only `sentAt` is new.
  Future<Answer<CaptainRide>> send(Step step, DateTime now) {
    final Step(:key, rideId: id) = step;
    final body = {...step.body, 'sentAt': now.toUtc().toIso8601String()};
    final captain = api.server.captainRide;
    switch (step.what) {
      case 'arrive':
        return ask(
          (givenUp) => captain.arrive(
            id: id,
            idempotencyKey: key,
            body: CaptainStep.fromJson(body),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            Arrive200(:final value) => Got(CaptainRide(value.toJson())),
            ArriveDefault(:final value) => Refused(value),
          },
        );
      case 'start':
        return ask(
          (givenUp) => captain.startRide(
            id: id,
            idempotencyKey: key,
            body: StartStep.fromJson(body),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            StartRide200(:final value) => Got(CaptainRide(value.toJson())),
            StartRideDefault(:final value) => Refused(value),
          },
        );
      case 'no-show':
        return ask(
          (givenUp) => captain.reportNoShow(
            id: id,
            idempotencyKey: key,
            body: CaptainStep.fromJson(body),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            ReportNoShow200(:final value) => Got(CaptainRide(value.toJson())),
            ReportNoShowDefault(:final value) => Refused(value),
          },
        );
      case 'stop':
        return ask(
          (givenUp) => captain.stopRide(
            id: id,
            idempotencyKey: key,
            body: StopStep.fromJson(body),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            StopRide200(:final value) => Got(CaptainRide(value.toJson())),
            StopRideDefault(:final value) => Refused(value),
          },
        );
      default:
        return ask(
          (givenUp) => captain.finishRide(
            id: id,
            idempotencyKey: key,
            body: FinishStep.fromJson(body),
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            FinishRide200(:final value) => Got(CaptainRide(value.toJson())),
            FinishRideDefault(:final value) => Refused(value),
          },
        );
    }
  }
}
