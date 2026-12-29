import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../choices.dart';
import '../../customer/cars.dart';
import '../../customer/pieces.dart';
import '../../customer/ride.dart' show CarType;
import '../../customer/turning.dart';
import '../../field.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../notice.dart';
import '../../pressable.dart';
import '../../sign_in/about_page.dart' show keepWithin, writtenWords;
import '../../sign_in/countries_sheet.dart' show Tick;
import '../../theme.dart';
import 'pieces.dart';

/// What the applicant wrote about themselves and the car. It survives going back and every failure.
class JoiningForm {
  JoiningForm() {
    keepWithin(model, 40);
    keepWithin(plate, 20);
  }

  final firstName = TextEditingController();
  final lastName = TextEditingController();
  final model = TextEditingController();
  final plate = TextEditingController();
  final type = ValueNotifier<CarType?>(null);
  final colour = ValueNotifier<String?>(null);
  final isOwn = ValueNotifier<bool?>(null);
  late final all = Listenable.merge([firstName, lastName, model, plate, type, colour, isOwn]);

  /// As the server has it.
  void fill(Joining joining) {
    firstName.text = joining.firstName ?? '';
    lastName.text = joining.lastName ?? '';
    final car = joining.car;
    model.text = car?.model ?? '';
    plate.text = car?.plate ?? '';
    type.value = car == null ? null : CarType.of(car.type.toJson());
    colour.value = car?.colour;
    isOwn.value = car?.isOwn;
  }

  void choose(Texts texts, CarType chosen) {
    type.value = chosen;
    // A taxi is yellow. Of a private car it is asked.
    if (chosen == CarType.taxi) {
      colour.value = texts.carYellow;
    } else if (colour.value == texts.carYellow) {
      colour.value = null;
    }
  }

  bool get hasNames =>
      writtenWords(firstName.text, 40).isNotEmpty && writtenWords(lastName.text, 40).isNotEmpty;

  /// What the button asks for next.
  String? lacks(Texts texts) => type.value == null
      ? texts.chooseCarFirst
      : writtenWords(model.text, 40).isEmpty
      ? texts.modelFirst
      : colour.value == null
      ? texts.colourFirst
      : writtenWords(plate.text, 20).length < 4
      ? texts.plateFirst
      : isOwn.value == null
      ? texts.isCarYours
      : null;

  JoiningAbout toBody() => JoiningAbout(
    firstName: writtenWords(firstName.text, 40),
    lastName: writtenWords(lastName.text, 40),
    car: JoiningAboutCar(
      type: JoiningCarType.fromJson(type.value!.name),
      model: writtenWords(model.text, 40),
      colour: colour.value!,
      plate: writtenWords(plate.text, 20),
      isOwn: isOwn.value!,
    ),
  );

  void dispose() {
    for (final one in [firstName, lastName, model, plate, type, colour, isOwn]) {
      one.dispose();
    }
  }
}

/// The name of the applicant. It stays on this phone until the car is known too.
class NamePage extends StatelessWidget {
  const NamePage({required this.form, required this.onBack, required this.onNext, super.key});
  final JoiningForm form;
  final VoidCallback onBack;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: form.all,
    builder: (context, _) {
      final texts = Texts.of(context);
      return Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          top: PageTop(title: texts.aboutApplicant, onBack: onBack),
          foot: [
            Button(text: texts.next, missing: form.hasNames ? null : texts.bothNamesFirst, onPress: onNext),
          ],
          children: [
            const ThreeSteps(1),
            one(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [PageTitle(texts.whatIsYourName), Say(texts.asOnTheIdentity)],
              ),
            ),
            one(
              Field(
                label: texts.firstName,
                controller: form.firstName,
                example: texts.firstNameExample,
                isName: true,
                isLast: false,
              ),
            ),
            one(
              Field(
                label: texts.lastName,
                controller: form.lastName,
                example: texts.lastNameExample,
                isName: true,
              ),
            ),
          ],
        ),
      );
    },
  );
}

/// The car. Which papers are asked for follows from it.
class ApplicantCarPage extends StatelessWidget {
  const ApplicantCarPage({
    required this.form,
    required this.isSending,
    required this.isOffline,
    required this.failure,
    required this.onBack,
    required this.onNext,
    super.key,
  });
  final JoiningForm form;
  final bool isSending;
  final bool isOffline;
  final Failed<Object?>? failure;
  final VoidCallback onBack;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: form.all,
    builder: (context, _) {
      final texts = Texts.of(context);
      Widget asked(String question, Widget answer) => Semantics(
        label: question,
        container: true,
        explicitChildNodes: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.tight,
          children: [
            ExcludeSemantics(
              child: Text(question, style: LookType.label.copyWith(color: coloursOf(context).ink)),
            ),
            answer,
          ],
        ),
      );
      final types = [
        _CarTypeChoice(form, CarType.taxi, texts.yellowTaxi),
        _CarTypeChoice(form, CarType.private, texts.privateCar),
      ];
      return Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          top: PageTop(title: texts.yourCar, onBack: onBack),
          foot: [
            Button(
              text: texts.next,
              busy: isSending,
              missing: form.lacks(texts),
              offline: form.lacks(texts) == null && isOffline,
              onPress: onNext,
            ),
          ],
          children: [
            const ThreeSteps(2),
            one(PageTitle(texts.whichCarDoYouDrive)),
            one(
              Row(
                spacing: LookSpace.close,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [for (final type in types) Expanded(child: type)],
              ),
            ),
            one(
              Field(
                label: texts.carModelAndYear,
                controller: form.model,
                example: texts.carModelExample,
                isLast: false,
              ),
            ),
            if (form.type.value == CarType.private)
              LineComes(
                child: asked(
                  texts.carColour,
                  Wrap(
                    spacing: LookSpace.tight,
                    runSpacing: LookSpace.tight,
                    children: [
                      for (final colour in texts.carColours.split('|'))
                        Pill(
                          text: colour,
                          isChosen: form.colour.value == colour,
                          onPress: () => form.colour.value = colour,
                        ),
                    ],
                  ),
                ),
              ),
            one(Field(label: texts.plateNumber, controller: form.plate, example: texts.plateExample)),
            one(
              asked(
                texts.isCarYours,
                Choices(
                  chosen: form.isOwn.value,
                  onChoose: (isOwn) {
                    FocusManager.instance.primaryFocus?.unfocus();
                    form.isOwn.value = isOwn;
                  },
                  choices: [
                    Choice(value: true, title: texts.carIsMine),
                    Choice(value: false, title: texts.carIsOthers, text: texts.carIsOthersWhat),
                  ],
                ),
              ),
            ),
            if (failure case final failed? when !isOffline)
              LineComes(
                child: Notice(kind: NoticeKind.error, text: failureText(texts, failed)),
              ),
          ],
        ),
      );
    },
  );
}

class _CarTypeChoice extends StatelessWidget {
  const _CarTypeChoice(this.form, this.type, this.word);
  final JoiningForm form;
  final CarType type;
  final String word;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final isChosen = form.type.value == type;
    const corners = BorderRadius.all(LookCorner.choice);
    return Pressable(
      label: word,
      isChecked: isChosen,
      corners: corners,
      onPress: () {
        FocusManager.instance.primaryFocus?.unfocus();
        form.choose(Texts.of(context), type);
      },
      child: Stack(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(8, 18, 8, 12),
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: colours.card, borderRadius: corners),
            foregroundDecoration: BoxDecoration(
              borderRadius: corners,
              border: Border.all(color: isChosen ? colours.ink : Colors.transparent, width: 2.5),
            ),
            child: Column(
              spacing: LookSpace.tight,
              children: [
                // One car is a little taller than the other, and their names stand on one line.
                SizedBox(
                  height: 58,
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: CarSide(type, width: 112, isChosen: isChosen),
                  ),
                ),
                Text(
                  word,
                  textAlign: TextAlign.center,
                  style: LookType.strong.copyWith(color: colours.ink),
                ),
              ],
            ),
          ),
          PositionedDirectional(top: 8, end: 8, child: Tick(isShown: isChosen)),
        ],
      ),
    );
  }
}
