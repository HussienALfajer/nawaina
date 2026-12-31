import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../theme.dart';
import 'birth_date.dart';
import 'countries_sheet.dart' show Tick;
import 'number_page.dart' show PageHead;

/// What somebody told about themselves. It survives going back and every failure.
class AboutYou {
  final firstName = TextEditingController();
  final lastName = TextEditingController();
  final gender = ValueNotifier<NewCustomerGender?>(null);
  final birthDate = ValueNotifier<DateTime?>(null);
  final hasConsented = ValueNotifier(false);
  late final all = Listenable.merge([firstName, lastName, gender, birthDate, hasConsented]);

  NewCustomer toBody() {
    final born = birthDate.value;
    return NewCustomer(
      firstName: writtenName(firstName.text),
      lastName: writtenName(lastName.text),
      gender: gender.value!,
      birthDate: writtenDate(born),
      consentVersion: consentVersion,
    );
  }

  void clear() {
    firstName.clear();
    lastName.clear();
    gender.value = null;
    birthDate.value = null;
    hasConsented.value = false;
  }

  void dispose() {
    firstName.dispose();
    lastName.dispose();
    gender.dispose();
    birthDate.dispose();
    hasConsented.dispose();
  }
}

/// As the server takes it.
String? writtenDate(DateTime? date) =>
    date == null ? null : '${date.year}-${'${date.month}'.padLeft(2, '0')}-${'${date.day}'.padLeft(2, '0')}';

/// Without the signs of direction that some keyboards add and nobody sees. The server refuses them.
String writtenName(String name) =>
    name.replaceAll(RegExp('[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]'), '').trim();

/// Any other words, as the server takes them: also without line breaks, and no longer than [most] as it
/// counts them. An emoji is never cut in two.
String writtenWords(String words, int most) =>
    startWithin(writtenName(words.replaceAll(RegExp(r'[\x00-\x1f\x7f-\x9f]+'), ' ')), most).trim();

/// As many whole letters from the start as fit.
String startWithin(String words, int most) {
  final start = StringBuffer();
  for (final letter in words.characters) {
    if (start.length + letter.length > most) break;
    start.write(letter);
  }
  return '$start';
}

/// Nobody writes more into the field than the server takes.
void keepWithin(TextEditingController field, int most) => field.addListener(() {
  if (field.text.length <= most) return;
  final text = startWithin(field.text, most);
  field.value = TextEditingValue(
    text: text,
    selection: TextSelection.collapsed(offset: text.length),
  );
});

/// Of the text `consent` and of the sheet `whatWeKeep`. Whoever changes one of them raises it,
/// here and in the server. Whoever agreed to an older one is asked again.
const consentVersion = '2026-12-31';

class AboutPage extends StatelessWidget {
  const AboutPage({
    required this.about,
    required this.isSending,
    required this.failure,
    required this.isLow,
    required this.onSend,
    super.key,
  });

  final AboutYou about;
  final bool isSending;
  final Failed<Object?>? failure;
  final bool isLow;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: about.all,
    builder: (context, _) {
      final texts = Texts.of(context);
      final colours = coloursOf(context);
      final gap = SizedBox(height: isLow ? LookSpace.tight : LookSpace.near);
      final failed = failure;
      // Two names beside each other are too narrow for large text.
      final isLarge = MediaQuery.textScalerOf(context).scale(1) > 1.3;
      final names = [
        Field(
          label: texts.firstName,
          controller: about.firstName,
          example: texts.firstNameExample,
          isName: true,
          isLast: false,
        ),
        Field(
          label: texts.lastName,
          controller: about.lastName,
          example: texts.lastNameExample,
          isName: true,
        ),
      ];
      final genders = [
        GenderChoice(about.gender, NewCustomerGender.man, texts.man, LookIcons.man, isLow: isLow),
        GenderChoice(about.gender, NewCustomerGender.woman, texts.woman, LookIcons.woman, isLow: isLow),
      ];
      return Arriving(
        after: const Duration(milliseconds: 110),
        builder: (context, one) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            one(PageHead(title: texts.aboutYou, text: texts.whoSeesName)),
            gap,
            one(
              isLarge
                  ? Column(spacing: LookSpace.close, children: names)
                  : Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: LookSpace.close,
                      children: [for (final name in names) Expanded(child: name)],
                    ),
            ),
            gap,
            one(
              Semantics(
                label: texts.gender,
                container: true,
                explicitChildNodes: true,
                child: Row(
                  spacing: LookSpace.close,
                  children: [for (final gender in genders) Expanded(child: gender)],
                ),
              ),
            ),
            gap,
            one(_birthDate(context, texts, colours)),
            gap,
            one(_consent(context, texts, colours)),
            one(
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: UnderlinedAction(
                  texts.whatWeKeep,
                  colour: colours.link,
                  onPress: () => showWhatWeKeep(context),
                ),
              ),
            ),
            if (failed != null) ...[
              gap,
              LineComes(
                child: Notice(kind: NoticeKind.error, text: failureText(texts, failed)),
              ),
            ],
            gap,
            const Spacer(),
            one(
              Button(
                text: texts.begin,
                busy: isSending,
                missing: writtenName(about.firstName.text).isEmpty
                    ? texts.firstNameFirst
                    : writtenName(about.lastName.text).isEmpty
                    ? texts.lastNameFirst
                    : about.gender.value == null
                    ? texts.genderFirst
                    : about.hasConsented.value
                    ? null
                    : texts.consentFirst,
                onPress: onSend,
              ),
            ),
          ],
        ),
      );
    },
  );

  Widget _birthDate(BuildContext context, Texts texts, LookColours colours) {
    final born = about.birthDate.value;
    final (title, text) = born == null
        ? (texts.birthDate, texts.birthDateFor)
        : (birthDateText(texts, born), texts.yourBirthDate);
    const corners = BorderRadius.all(LookCorner.choice);
    return Pressable(
      label: '$title${texts.comma}$text',
      corners: corners,
      isWide: true,
      onPress: () async {
        FocusManager.instance.primaryFocus?.unfocus();
        final answer = await showBirthDate(context, born);
        if (answer != null) about.birthDate.value = answer.date;
      },
      child: Container(
        constraints: BoxConstraints(minHeight: isLow ? 54 : 62),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 9),
        decoration: BoxDecoration(color: colours.card, borderRadius: corners),
        child: Row(
          spacing: LookSpace.close,
          children: [
            Container(
              width: 42,
              height: 42,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: colours.ground,
                borderRadius: const BorderRadius.all(LookCorner.tile),
              ),
              child: LookIcon(LookIcons.calendar, colour: colours.ink),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(text, style: LookType.small.copyWith(color: colours.soft)),
                ],
              ),
            ),
            LookIcon(LookIcons.onward, colour: colours.soft, size: 20, line: 2.5),
          ],
        ),
      ),
    );
  }

  Widget _consent(BuildContext context, Texts texts, LookColours colours) {
    final isTicked = about.hasConsented.value;
    final isNight = Theme.of(context).brightness == Brightness.dark;
    final isStill = MediaQuery.disableAnimationsOf(context);
    final (ground, tick) = isNight ? (colours.brand, colours.onBrand) : (colours.onBrand, colours.brand);
    return Pressable(
      label: texts.consent,
      isTicked: isTicked,
      isWide: true,
      corners: const BorderRadius.all(LookCorner.tile),
      onPress: () => about.hasConsented.value = !isTicked,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        child: Row(
          spacing: LookSpace.close,
          children: [
            AnimatedContainer(
              duration: isStill ? Duration.zero : const Duration(milliseconds: 220),
              width: 32,
              height: 32,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: isTicked ? ground : colours.card,
                borderRadius: const BorderRadius.all(LookCorner.tile),
                border: Border.all(color: isTicked ? ground : colours.edge, width: 2.5),
              ),
              child: AnimatedScale(
                scale: isTicked ? 1 : 0,
                duration: isStill ? Duration.zero : LookMotion.digitComes,
                curve: spring,
                child: LookIcon(LookIcons.check, colour: tick, size: 22, line: 3),
              ),
            ),
            Expanded(
              child: Text(texts.consent, style: LookType.text.copyWith(color: colours.ink)),
            ),
          ],
        ),
      ),
    );
  }
}

/// The only sheet that says what the server keeps about a person.
void showWhatWeKeep(BuildContext context) {
  final texts = Texts.of(context);
  showSheet<void>(
    context,
    title: texts.whatWeKeep,
    children: (context) {
      final colours = coloursOf(context);
      return [
        for (final (what, why) in [
          (texts.keepNumber, texts.keepNumberFor),
          (texts.keepName, texts.keepNameFor),
          (texts.lastName, texts.keepLastNameFor),
          (texts.keepGender, texts.keepGenderFor),
          (texts.keepBirthDate, texts.keepBirthDateFor),
          (texts.keepRides, texts.keepRidesFor),
          (texts.keepChat, texts.keepChatFor),
          (texts.keepComplaint, texts.keepComplaintFor),
          (texts.keepCalls, texts.keepCallsFor),
          (texts.yourPhoto, texts.keepPhotoFor),
          (texts.keepPlaces, texts.keepPlacesFor),
          (texts.keepPhone, texts.keepPhoneFor),
          (texts.keepAfter, texts.keepAfterFor),
        ])
          MergeSemantics(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: LookSpace.close,
              children: [
                Expanded(
                  flex: 2,
                  child: Text(what, style: LookType.text.copyWith(color: colours.soft)),
                ),
                Expanded(
                  flex: 3,
                  child: Text(
                    why,
                    textAlign: TextAlign.end,
                    style: LookType.strong.copyWith(color: colours.ink),
                  ),
                ),
              ],
            ),
          ),
        Text(texts.weDoNotSell, style: LookType.text.copyWith(color: colours.soft)),
        Button(
          text: texts.understood,
          kind: ButtonKind.secondary,
          onPress: () => Navigator.of(context).pop(),
        ),
      ];
    },
  );
}

class GenderChoice extends StatelessWidget {
  const GenderChoice(this.chosen, this.gender, this.word, this.icon, {required this.isLow, super.key});

  final ValueNotifier<NewCustomerGender?> chosen;
  final NewCustomerGender gender;
  final String word;
  final LookShape icon;
  final bool isLow;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final isChosen = chosen.value == gender;
    const corners = BorderRadius.all(LookCorner.choice);
    return Pressable(
      label: word,
      isChecked: isChosen,
      corners: corners,
      onPress: () {
        FocusManager.instance.primaryFocus?.unfocus();
        chosen.value = gender;
      },
      child: Stack(
        children: [
          Container(
            width: double.infinity,
            padding: isLow ? const EdgeInsets.fromLTRB(8, 9, 8, 7) : const EdgeInsets.fromLTRB(8, 16, 8, 12),
            decoration: BoxDecoration(color: colours.card, borderRadius: corners),
            foregroundDecoration: BoxDecoration(
              borderRadius: corners,
              border: Border.all(color: isChosen ? colours.ink : Colors.transparent, width: 2.5),
            ),
            child: Column(
              spacing: LookSpace.hair,
              children: [
                LookIcon(icon, colour: colours.ink, size: 38),
                Text(word, style: LookType.strong.copyWith(color: colours.ink)),
              ],
            ),
          ),
          PositionedDirectional(top: 8, end: 8, child: Tick(isShown: isChosen)),
        ],
      ),
    );
  }
}
