import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../api.dart' show ltr;
import '../../arrive.dart';
import '../../button.dart';
import '../../customer/cars.dart';
import '../../customer/pieces.dart';
import '../../customer/ride.dart' show CarType;
import '../../customer/ride_page.dart' show Plate;
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../noon.dart';
import '../../notice.dart';
import '../../pressable.dart';
import '../../theme.dart';
import '../joining/car_form.dart';
import '../joining/paper_now.dart';
import '../joining/paper_row.dart';
import '../joining/papers.dart';
import '../session.dart';
import 'office.dart';
import 'pieces.dart';

/// The car as the customer looks for it, and where the next one stands.
class CarPage extends StatelessWidget {
  const CarPage({
    required this.session,
    required this.onBack,
    required this.onOtherCar,
    required this.onPapers,
    required this.onPhotograph,
    super.key,
  });
  final CaptainSession session;
  final VoidCallback onBack;
  final VoidCallback onOtherCar;

  /// The papers of the other car are not finished.
  final VoidCallback onPapers;
  final ValueChanged<PaperKind> onPhotograph;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final car = session.car;
    final type = car == null ? null : CarType.of(car.vehicleType.toJson());
    return PaperPage(
      top: PageTop(title: texts.myCar, onBack: onBack),
      children: [
        if (car == null && session.isOffline)
          Notice(kind: NoticeKind.offline, text: texts.carOffline)
        else if (car == null)
          Loading(texts.loadingCar)
        else ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(0, 18, 0, 6),
            child: Column(
              spacing: 14,
              children: [CarSide(type!, width: 250), Plate(car.plate, isLarge: true)],
            ),
          ),
          PaperCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.tight,
              children: [
                NameAndValue(texts.carModel, car.model),
                NameAndValue(texts.carColour, car.colour),
                NameAndValue(texts.worksAs, carWord(texts, type)),
              ],
            ),
          ),
          // Whoever went back while the car was being named reads here that it failed.
          if (OfficeSays.isShown(session.office)) OfficeSays(session.office),
          ..._next(texts),
        ],
      ],
    );
  }

  List<Widget> _next(Texts texts) {
    final office = session.office;
    final next = office.change?.car;
    return switch (office.changeState) {
      'sent' => [
        // One that was sent back keeps its card until the new picture has arrived.
        for (final paper in office.carPapers)
          if (paper.look != PaperLook.arrived && paper.look != PaperLook.accepted)
            LineComes(
              key: ValueKey((paper.kind, paper.look)),
              child: _SentBack(
                paper,
                onPress: () => paper.look == PaperLook.failed ? office.sendAgain() : onPhotograph(paper.kind),
              ),
            ),
        Notice(kind: NoticeKind.information, text: texts.reviewingNewCarWhat(next!.model, ltr(next.plate))),
      ],
      'accepted' => [
        Notice(kind: NoticeKind.success, text: texts.newCarAfterRide(next!.model, ltr(next.plate))),
      ],
      'draft' => [
        Notice(kind: NoticeKind.information, text: texts.carReviewed),
        Button(text: texts.goOnWithCarPapers, onPress: onPapers),
      ],
      final state => [
        if (state == 'rejected')
          Notice(kind: NoticeKind.error, text: texts.newCarRefused(asSentence(office.change?.reason ?? ''))),
        Notice(kind: NoticeKind.information, text: texts.carReviewed),
        Button(text: texts.changedMyCar, kind: ButtonKind.secondary, onPress: onOtherCar),
      ],
    };
  }
}

/// Why a paper of the other car came back, and the way to the camera.
class _SentBack extends StatelessWidget {
  const _SentBack(this.paper, {required this.onPress});
  final PaperNow paper;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final title = paper.kind.title(texts);
    final (kind, says, action) = switch (paper.look) {
      PaperLook.sending => (NoticeKind.information, texts.paperSending, null),
      PaperLook.waits => (NoticeKind.information, texts.paperWaits, null),
      PaperLook.failed => (NoticeKind.warning, texts.paperFailed, texts.sendItAgain),
      _ => (NoticeKind.warning, paper.reason ?? texts.needAnotherPicture, texts.photographAgain),
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        Notice(kind: kind, text: '$title. ${asSentence(says)}'),
        if (action != null) Button(text: action, onPress: onPress),
      ],
    );
  }
}

/// Another car. The captain goes on with the present one meanwhile.
class OtherCarPage extends StatelessWidget {
  const OtherCarPage({
    required this.form,
    required this.office,
    required this.onBack,
    required this.onNext,
    super.key,
  });
  final CarForm form;
  final Office office;
  final VoidCallback onBack;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: form.all,
    builder: (context, _) {
      final texts = Texts.of(context);
      final lacks = form.lacks(texts);
      return Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          top: PageTop(title: texts.newCar, onBack: onBack),
          foot: [
            Button(
              text: texts.next,
              busy: office.pressed == 'car',
              missing: lacks,
              offline: lacks == null && office.isOffline,
              onPress: onNext,
            ),
          ],
          children: [
            one(Say(texts.newCarWhat)),
            for (final question in carQuestions(context, form))
              question is LineComes ? question : one(question),
            if (OfficeSays.isShown(office)) OfficeSays(office),
          ],
        ),
      );
    },
  );
}

/// The papers of the other car, and one button that always leads to the next of them.
class OtherCarPapersPage extends StatelessWidget {
  const OtherCarPapersPage({
    required this.office,
    required this.onBack,
    required this.onPhotograph,
    required this.onCorrect,
    super.key,
  });
  final Office office;
  final VoidCallback onBack;
  final ValueChanged<PaperKind> onPhotograph;
  final VoidCallback onCorrect;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final papers = office.carPapers;
    final car = office.change!.car;
    final done = papers.where((one) => one.isReady).length;
    final next = office.nextOfCar;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.papersOfNewCar, onBack: onBack),
        foot: [
          if (OfficeSays.isShown(office)) OfficeSays(office),
          if (next != null)
            Button(
              text: next.look == PaperLook.failed
                  ? texts.sendItAgain
                  : (done == 0 ? texts.firstPaper : texts.nextPaper)(next.kind.title(texts)),
              onPress: () => next.look == PaperLook.failed ? office.sendAgain() : onPhotograph(next.kind),
            )
          else
            Button(
              text: texts.sendForReview,
              offline: office.isOffline,
              // The last picture is still on its way.
              busy: office.pressed != null || !office.isCarThere,
              // It then stands on the page of the car, and this one falls away.
              onPress: () => unawaited(office.sendCar()),
            ),
        ],
        children: [
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  liveRegion: true,
                  child: PageTitle(
                    next == null
                        ? texts.allPapersReady
                        : done > 0
                        ? texts.photographedOf(done, papers.length)
                        : texts.photographPapers(papers.length),
                  ),
                ),
                Say(texts.forTheCar(car.model, ltr(car.plate))),
              ],
            ),
          ),
          if (office.refused case final kind?)
            LineComes(
              child: Notice(kind: NoticeKind.warning, text: texts.pictureNotTaken(kind.title(texts))),
            ),
          one(
            Group(
              children: [
                for (final paper in papers)
                  PaperRow(
                    paper,
                    says: saysOf(texts, paper),
                    onPress: () =>
                        paper.look == PaperLook.failed ? office.sendAgain() : onPhotograph(paper.kind),
                  ),
              ],
            ),
          ),
          one(
            Center(
              child: UnderlinedAction(texts.correctCar, colour: coloursOf(context).ink, onPress: onCorrect),
            ),
          ),
        ],
      ),
    );
  }
}
