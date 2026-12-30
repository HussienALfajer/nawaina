import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../field.dart';
import '../../l10n/texts.dart';
import '../../notice.dart';
import '../../sign_in/about_page.dart' show writtenWords;
import 'car_form.dart';
import 'pieces.dart';

/// What the applicant wrote about themselves and the car. It survives going back and every failure.
class JoiningForm {
  final firstName = TextEditingController();
  final lastName = TextEditingController();
  final car = CarForm();
  late final all = Listenable.merge([firstName, lastName, car.all]);

  /// As the server has it.
  void fill(Joining joining) {
    firstName.text = joining.firstName ?? '';
    lastName.text = joining.lastName ?? '';
    final one = joining.car;
    car.fill(one == null ? null : ApplicantCar.fromJson(one.toJson()));
  }

  bool get hasNames =>
      writtenWords(firstName.text, 40).isNotEmpty && writtenWords(lastName.text, 40).isNotEmpty;

  JoiningAbout toBody() => JoiningAbout(
    firstName: writtenWords(firstName.text, 40),
    lastName: writtenWords(lastName.text, 40),
    car: JoiningAboutCar.fromJson(car.toCar().toJson()),
  );

  void dispose() {
    firstName.dispose();
    lastName.dispose();
    car.dispose();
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
      return Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          top: PageTop(title: texts.yourCar, onBack: onBack),
          foot: [
            Button(
              text: texts.next,
              busy: isSending,
              missing: form.car.lacks(texts),
              offline: form.car.lacks(texts) == null && isOffline,
              onPress: onNext,
            ),
          ],
          children: [
            const ThreeSteps(2),
            one(PageTitle(texts.whichCarDoYouDrive)),
            for (final question in carQuestions(context, form.car))
              question is LineComes ? question : one(question),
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
