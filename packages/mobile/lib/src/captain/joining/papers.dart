import '../../generated/look.dart';
import '../../l10n/texts.dart';

/// How the frame of the camera stands around a paper, and what is asked about the picture.
enum PaperShape { face, card, paper, car }

/// The papers of an applicant, in the order in which the app asks for them. The names are those of the contract.
enum PaperKind {
  portrait(PaperShape.face, isOfCar: false),
  identityCard(PaperShape.card, isOfCar: false),
  drivingLicence(PaperShape.card, isOfCar: false),
  criminalRecord(PaperShape.paper, isOfCar: false),
  carPapers(PaperShape.card, isOfCar: true),
  insurance(PaperShape.paper, isOfCar: true),
  carPhotos(PaperShape.car, isOfCar: true),
  transportPermit(PaperShape.paper, isOfCar: true),
  ownerConsent(PaperShape.paper, isOfCar: true),
  ownerIdentityCard(PaperShape.card, isOfCar: true);

  const PaperKind(this.shape, {required this.isOfCar});

  final PaperShape shape;

  /// It belongs to one plate, type and owner, and is worth nothing for another car.
  final bool isOfCar;

  String title(Texts texts) => switch (this) {
    portrait => texts.portrait,
    identityCard => texts.identityCard,
    drivingLicence => texts.drivingLicence,
    criminalRecord => texts.criminalRecord,
    carPapers => texts.carPapers,
    insurance => texts.insurance,
    carPhotos => texts.carPhotos,
    transportPermit => texts.transportPermit,
    ownerConsent => texts.ownerConsent,
    ownerIdentityCard => texts.ownerIdentityCard,
  };

  /// [recordMonths] is how old a criminal record may be.
  String hint(Texts texts, {required int recordMonths}) => switch (this) {
    portrait => texts.portraitHint,
    criminalRecord => texts.criminalRecordHint(recordMonths),
    insurance => texts.insuranceHint,
    carPhotos => texts.carPhotosHint,
    transportPermit => texts.transportPermitHint,
    ownerConsent => texts.ownerConsentHint,
    _ => texts.bothSides,
  };

  /// What each picture shows, the first one first.
  List<String> parts(Texts texts) => switch (this) {
    portrait => [texts.portraitPart],
    identityCard || ownerIdentityCard => [texts.identityFront, texts.identityBack],
    drivingLicence => [texts.licenceFront, texts.licenceBack],
    carPapers => [texts.carPapersFront, texts.carPapersBack],
    carPhotos => [texts.carFromFront, texts.carFromBack, texts.carFromSide, texts.carInside],
    _ => [texts.wholePaper],
  };

  LookShape get icon => switch (shape) {
    PaperShape.face => LookIcons.account,
    PaperShape.car => LookIcons.taxi,
    _ => LookIcons.document,
  };
}
