import 'dart:convert';
import 'dart:typed_data';

import 'package:nawaina_api_client/nawaina_api_client.dart' hide CaptainRide, Offer;
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../customer/map_scene.dart' show Spot;
import '../person_api.dart';
import 'joining/joining_api.dart' show pictureTakes;
import 'joining/papers.dart';
import 'work.dart';

/// What the captain app asks our server, always as the one who is signed in. No answer holds the start code or a
/// phone number.
class CaptainApi extends PersonApi {
  CaptainApi(super.api, super.token, {required super.onSignedOut});

  /// The captain, the car, the papers that end and what the office has to look at.
  Future<Answer<AboutCaptain>> about() => ask(
    (givenUp) => api.server.working.getAboutCaptain(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetAboutCaptain200(:final value) => Got(value),
      GetAboutCaptainDefault(:final value) => Refused(value),
    },
  );

  /// What the customers said, all together (AC-11 of S-024).
  Future<Answer<OwnRating>> ownRating() => ask(
    (givenUp) => api.server.rating.getCaptainRating(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      GetCaptainRating200(:final value) => Got(value),
      GetCaptainRatingDefault(:final value) => Refused(value),
    },
  );

  /// One side of a newer paper, or a new portrait. The old one counts until this one is accepted.
  Future<Answer<AboutCaptain>> sendNewer(
    PaperKind kind,
    int part,
    Uint8List picture, {
    required String key,
  }) => ask(
    within: pictureTakes,
    (givenUp) => api.server.working.sendNewerPaper(
      idempotencyKey: key,
      kind: SendNewerPaperKind.fromJson(kind.name),
      part: part,
      body: CaptainPicture(picture: base64Encode(picture)),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      SendNewerPaper200(:final value) => Got(value),
      SendNewerPaperDefault(:final value) => Refused(value),
    },
  );

  /// Another car, or other words for it. The present one stays until the office has seen the new one.
  Future<Answer<AboutCaptain>> nameCar(ApplicantCar car, {required String key}) => ask(
    (givenUp) => api.server.working.nameOtherCar(
      idempotencyKey: key,
      body: OtherCar(car: car),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      NameOtherCar200(:final value) => Got(value),
      NameOtherCarDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutCaptain>> sendCarPaper(
    PaperKind kind,
    int part,
    Uint8List picture, {
    required String key,
  }) => ask(
    within: pictureTakes,
    (givenUp) => api.server.working.sendOtherCarPaper(
      idempotencyKey: key,
      kind: SendOtherCarPaperKind.fromJson(kind.name),
      part: part,
      body: CaptainPicture(picture: base64Encode(picture)),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      SendOtherCarPaper200(:final value) => Got(value),
      SendOtherCarPaperDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<AboutCaptain>> sendCar({required String key}) => ask(
    (givenUp) =>
        api.server.working.sendOtherCar(idempotencyKey: key, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      SendOtherCar200(:final value) => Got(value),
      SendOtherCarDefault(:final value) => Refused(value),
    },
  );

  /// The captain has seen that this paper ends.
  Future<Answer<void>> showed(PaperKind kind, {required String key}) => ask(
    (givenUp) => api.server.working.showedReminder(
      idempotencyKey: key,
      body: ShownReminder(kind: ShownReminderKind.fromJson(kind.name)),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ShowedReminder204() => const Got(null),
      ShowedReminderDefault(:final value) => Refused(value),
    },
  );

  Future<Answer<Map<String, dynamic>>> appeal(String words, Uint8List? picture, {required String key}) => ask(
    within: picture == null ? giveUpAfter : pictureTakes,
    (givenUp) => api.server.working.appeal(
      idempotencyKey: key,
      body: NewAppeal(words: words, picture: picture == null ? null : base64Encode(picture)),
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      Appeal200(:final value) => Got(value.toJson()),
      AppealDefault(:final value) => Refused(value),
    },
  );

  // --- money

  /// Whether the captain has paid what the shop wrote.
  Future<Answer<CaptainMoney>> answerHandover(String id, {required bool isPaid, required String key}) =>
      isPaid
      ? ask(
          (givenUp) => api.server.captainMoney.confirmHandover(
            id: id,
            idempotencyKey: key,
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            ConfirmHandover200(:final value) => Got(value),
            ConfirmHandoverDefault(:final value) => Refused(value),
          },
        )
      : ask(
          (givenUp) => api.server.captainMoney.declineHandover(
            id: id,
            idempotencyKey: key,
            abortTrigger: givenUp,
            options: options,
          ),
          (result) => switch (result) {
            DeclineHandover200(:final value) => Got(value),
            DeclineHandoverDefault(:final value) => Refused(value),
          },
        );

  /// The newest lines of the balance, or those [before] what was read.
  /// Any day [at] of a `day`, a `week` or a `month`, or the present one.
  Future<Answer<Earnings>> earnings(String period, {String? at}) => ask(
    (givenUp) => api.server.captainMoney.readEarnings(
      period: ReadEarningsPeriod.fromJson(period),
      at: at,
      abortTrigger: givenUp,
      options: options,
    ),
    (result) => switch (result) {
      ReadEarnings200(:final value) => Got(value),
      ReadEarningsDefault(:final value) => Refused(value),
    },
  );
  Future<Answer<Balance>> balance({String? before}) => ask(
    (givenUp) => api.server.captainMoney.readBalance(before: before, abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      ReadBalance200(:final value) => Got(value),
      ReadBalanceDefault(:final value) => Refused(value),
    },
  );
  Future<Answer<Shops>> shops() => ask(
    (givenUp) => api.server.captainMoney.readShops(abortTrigger: givenUp, options: options),
    (result) => switch (result) {
      ReadShops200(:final value) => Got(value),
      ReadShopsDefault(:final value) => Refused(value),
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

  Future<Answer<Map<String, dynamic>>> withdraw(String rideId, String reason, {required String key}) => ask(
    (givenUp) => api.server.captainRide.withdrawFromRide(
      id: rideId,
      idempotencyKey: key,
      body: Withdrawal(reason: WithdrawalReason.fromJson(reason)),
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

  Future<Answer<RideSummary>> reportNonPayment(String rideId, {required int amount, required String key}) =>
      ask(
        (givenUp) => api.server.captainRide.reportNonPayment(
          id: rideId,
          idempotencyKey: key,
          body: PaidLess(amount: amount),
          abortTrigger: givenUp,
          options: options,
        ),
        (result) => switch (result) {
          ReportNonPayment200(:final value) => Got(value),
          ReportNonPaymentDefault(:final value) => Refused(value),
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
