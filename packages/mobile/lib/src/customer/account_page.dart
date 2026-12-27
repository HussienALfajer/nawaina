import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show AboutMe, ChangedCustomer, ChangedCustomerGender, NewCustomerGender, SavedPlace;

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../licences.dart';
import '../look_choice.dart';
import '../look_icon.dart';
import '../noon.dart';
import '../notice.dart';
import '../number.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../sign_in/about_page.dart';
import '../sign_in/birth_date.dart';
import '../signed_in.dart';
import '../theme.dart';
import 'phone.dart';
import 'photo.dart';
import 'pieces.dart';
import 'places.dart';
import 'session.dart';
import 'turning.dart';

/// Who the customer is, their places, and the app itself.
class AccountPage extends StatelessWidget {
  const AccountPage({
    required this.session,
    required this.person,
    required this.look,
    required this.hasBanner,
    required this.onMe,
    required this.onPlaces,
    required this.onRides,
    required this.onAboutApp,
    required this.onSignOut,
    super.key,
  });

  final CustomerSession session;
  final SignedIn person;
  final LookChoice? look;
  final bool hasBanner;
  final VoidCallback onMe;
  final VoidCallback onPlaces;
  final VoidCallback onRides;
  final VoidCallback onAboutApp;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    final number = ltr(shownNumber(person.number));
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        hasBanner: hasBanner,
        children: [
          one(PageTitle(texts.myAccount)),
          one(
            Pressable(
              label: [person.name, number].join(texts.comma),
              onPress: onMe,
              isWide: true,
              corners: const BorderRadius.all(LookCorner.card),
              child: PaperCard(
                padding: const EdgeInsets.all(LookSpace.near),
                child: Row(
                  spacing: 14,
                  children: [
                    Face(name: person.firstName, photo: session.kept.photo, size: 72),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(person.name, style: LookType.cardTitle.copyWith(color: colours.ink)),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(number, style: LookType.text.copyWith(color: colours.soft)),
                          ),
                        ],
                      ),
                    ),
                    const Onward(),
                  ],
                ),
              ),
            ),
          ),
          one(
            Group(
              children: [
                LineRow(
                  icon: LookIcons.place,
                  title: texts.myPlaces,
                  text: texts.homeAndWork,
                  onPress: onPlaces,
                ),
                LineRow(icon: LookIcons.tickets, title: texts.myRidesReceipts, onPress: onRides),
              ],
            ),
          ),
          one(
            Group(
              title: texts.theApp,
              children: [
                LineRow(
                  icon: LookIcons.night,
                  title: texts.nightLook,
                  isOn: isNight,
                  end: _Switch(isOn: isNight),
                  onPress: () => unawaited(look?.choose(isNight ? ThemeMode.light : ThemeMode.dark)),
                ),
                LineRow(icon: LookIcons.information, title: texts.aboutApp, onPress: onAboutApp),
              ],
            ),
          ),
          one(
            Button(
              text: texts.signOut,
              // The red one is in the sheet that asks.
              kind: ButtonKind.secondary,
              onPress: () => unawaited(_leave(context)),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _leave(BuildContext context) async {
    final texts = Texts.of(context);
    final leaves = await showSheet<bool>(
      context,
      title: texts.signOutQuestion,
      children: (context) => [
        Say(texts.signOutWhat),
        Button(text: texts.signOut, kind: ButtonKind.danger, onPress: () => Navigator.of(context).pop(true)),
        Button(text: texts.stayHere, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop(false)),
      ],
    );
    if (leaves ?? false) onSignOut();
  }
}

class _Switch extends StatelessWidget {
  const _Switch({required this.isOn});
  final bool isOn;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final duration = MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pressEnds;
    return AnimatedContainer(
      duration: duration,
      width: 58,
      height: 34,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: isOn ? colours.brand : colours.ground,
        borderRadius: const BorderRadius.all(LookCorner.full),
        border: Border.all(color: isOn ? colours.brand : colours.edge, width: 2),
      ),
      child: AnimatedAlign(
        duration: duration,
        curve: spring,
        alignment: isOn ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
        child: Container(
          width: 22,
          height: 22,
          decoration: BoxDecoration(color: isOn ? colours.onBrand : colours.edge, shape: BoxShape.circle),
        ),
      ),
    );
  }
}

/// Everything about themselves that a customer may change.
class MePage extends StatefulWidget {
  const MePage({
    required this.session,
    required this.said,
    required this.onNumber,
    required this.onSaved,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;

  /// Such as «the number is changed».
  final String? said;
  final VoidCallback onNumber;
  final VoidCallback onSaved;
  final VoidCallback onBack;

  @override
  State<MePage> createState() => _MePageState();
}

class _MePageState extends State<MePage> {
  final _about = AboutYou();
  final _intention = Intention();
  final _photoIntention = Intention();
  bool _isFilled = false;
  bool _isSaving = false;
  bool _isSendingPhoto = false;
  String? _failure;

  @override
  void initState() {
    super.initState();
    _fill();
  }

  /// Once, so that nothing typed is overwritten by an answer that comes later.
  void _fill() {
    final me = widget.session.kept.about;
    if (_isFilled || me == null) return;
    _isFilled = true;
    _about.firstName.text = me.firstName;
    _about.lastName.text = me.lastName;
    _about.gender.value = NewCustomerGender.fromJson(me.gender.toJson());
    _about.birthDate.value = me.birthDate == null ? null : DateTime.parse(me.birthDate!);
  }

  @override
  void didUpdateWidget(MePage old) {
    super.didUpdateWidget(old);
    _fill();
  }

  @override
  void dispose() {
    _about.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_isSaving) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _isSaving = true;
      _failure = null;
    });
    final body = ChangedCustomer(
      firstName: writtenName(_about.firstName.text),
      lastName: writtenName(_about.lastName.text),
      gender: ChangedCustomerGender.fromJson(_about.gender.value!.toJson()),
      birthDate: writtenDate(_about.birthDate.value),
    );
    final answer = await widget.session.api.changeMe(body, key: _intention.keyFor('${body.toJson()}'));
    if (!mounted) return;
    setState(() {
      _isSaving = false;
      if (answer case final Failed<AboutMe> failed) _failure = failureText(Texts.of(context), failed);
    });
    if (answer case Got(:final value)) {
      _intention.end();
      widget.session.takeAbout(value);
      widget.onSaved();
    }
  }

  Future<void> _choosePhoto() async {
    final texts = Texts.of(context);
    final hasOne = widget.session.kept.about?.photo != null;
    final choice = await showSheet<PhotoFrom>(
      context,
      title: texts.yourPhoto,
      children: (context) => [
        Say(texts.photoWhy),
        Button(text: texts.takePhoto, onPress: () => Navigator.of(context).pop(PhotoFrom.camera)),
        Button(
          text: texts.fromPhotos,
          kind: ButtonKind.secondary,
          onPress: () => Navigator.of(context).pop(PhotoFrom.gallery),
        ),
        if (hasOne)
          Button(
            text: texts.deletePhoto,
            kind: ButtonKind.danger,
            onPress: () => Navigator.of(context).pop(PhotoFrom.none),
          ),
      ],
    );
    if (choice == null || !mounted) return;
    setState(() => _failure = null);
    Uint8List? picture;
    if (choice != PhotoFrom.none) {
      try {
        picture = await takePhoto(choice);
      } on PhotoRefused {
        if (mounted) setState(() => _failure = texts.cameraShut);
        return;
      } on Object catch (error) {
        debugPrint('The photo could not be read: ${error.runtimeType}');
        if (mounted) setState(() => _failure = texts.photoFailed);
        return;
      }
      if (picture == null) return;
    }
    if (!mounted) return;
    setState(() => _isSendingPhoto = true);
    final answer = await widget.session.api.changePhoto(
      picture,
      key: _photoIntention.keyFor('${picture == null ? null : Object.hashAll(picture)}'),
    );
    if (!mounted) return;
    setState(() {
      _isSendingPhoto = false;
      if (answer case final Failed<AboutMe> failed) _failure = failureText(texts, failed);
    });
    if (answer case Got(:final value)) {
      _photoIntention.end();
      widget.session.takeAbout(value);
    }
  }

  Future<void> _askNumber(String number) async {
    final texts = Texts.of(context);
    final goes = await showSheet<bool>(
      context,
      title: texts.changeNumberQuestion,
      children: (context) => [
        Say(texts.changeNumberWhat),
        Button(text: texts.writeNewNumber, onPress: () => Navigator.of(context).pop(true)),
      ],
    );
    if (goes ?? false) widget.onNumber();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final me = session.kept.about;
    if (me == null) {
      return PaperPage(
        top: PageTop(title: texts.myDetails, onBack: widget.onBack),
        children: [
          if (session.isOffline)
            Notice(
              kind: NoticeKind.offline,
              text: texts.notReachable,
              action: (text: texts.retry, onPress: () => unawaited(session.refresh())),
            )
          else
            Loading(texts.loading),
        ],
      );
    }
    final names = [
      Field(label: texts.firstName, controller: _about.firstName, isName: true, isLast: false),
      Field(label: texts.lastName, controller: _about.lastName, isName: true),
    ];
    return ListenableBuilder(
      listenable: _about.all,
      builder: (context, _) => Arriving(
        after: waitOf(context),
        builder: (context, one) => PaperPage(
          top: PageTop(title: texts.myDetails, onBack: widget.onBack),
          foot: [
            Button(
              text: texts.save,
              busy: _isSaving,
              missing: writtenName(_about.firstName.text).isEmpty
                  ? texts.firstNameFirst
                  : writtenName(_about.lastName.text).isEmpty
                  ? texts.lastNameFirst
                  : null,
              onPress: () => unawaited(_save()),
            ),
          ],
          children: [
            if (_failure case final failure?)
              LineComes(
                key: ValueKey(failure),
                child: Notice(kind: NoticeKind.error, text: failure),
              )
            else if (widget.said case final said?)
              LineComes(
                child: Notice(kind: NoticeKind.success, text: said),
              ),
            one(_photo(texts, session, me)),
            one(
              hasLargeText(context)
                  ? Column(spacing: LookSpace.close, children: names)
                  : Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: LookSpace.close,
                      children: [for (final name in names) Expanded(child: name)],
                    ),
            ),
            one(
              LineRow(
                icon: LookIcons.call,
                isAlone: true,
                title: ltr(shownNumber(me.number)),
                text: texts.numberOfSignIn,
                onPress: () => unawaited(_askNumber(me.number)),
              ),
            ),
            one(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  Semantics(
                    label: texts.gender,
                    container: true,
                    explicitChildNodes: true,
                    child: Row(
                      spacing: LookSpace.close,
                      children: [
                        for (final (gender, word, icon) in [
                          (NewCustomerGender.man, texts.man, LookIcons.man),
                          (NewCustomerGender.woman, texts.woman, LookIcons.woman),
                        ])
                          Expanded(
                            child: GenderChoice(
                              _about.gender,
                              gender,
                              word,
                              icon,
                              isLow: isLowScreen(context),
                            ),
                          ),
                      ],
                    ),
                  ),
                  Say(texts.forSeats),
                ],
              ),
            ),
            one(
              LineRow(
                icon: LookIcons.calendar,
                isAlone: true,
                title: _about.birthDate.value == null
                    ? texts.addBirthDate
                    : birthDateText(texts, _about.birthDate.value!),
                text: texts.forTravel,
                onPress: () async {
                  FocusManager.instance.primaryFocus?.unfocus();
                  final answer = await showBirthDate(context, _about.birthDate.value);
                  if (answer != null) _about.birthDate.value = answer.date;
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _photo(Texts texts, CustomerSession session, AboutMe me) => Center(
    child: Column(
      spacing: LookSpace.tight,
      children: [
        Face(name: me.firstName, photo: session.kept.photo, size: 96),
        if (_isSendingPhoto)
          const SizedBox(
            height: LookSize.touch,
            child: Center(child: NoonInCircle()),
          )
        else
          UnderlinedAction(
            me.photo == null ? texts.addPhoto : texts.changePhoto,
            colour: coloursOf(context).link,
            onPress: () => unawaited(_choosePhoto()),
          ),
      ],
    ),
  );
}

/// Home, work and what else the customer wants to reach with one press.
class PlacesPage extends StatefulWidget {
  const PlacesPage({
    required this.session,
    required this.onSet,
    required this.onGo,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;

  /// «home», «work» or «other», on the map.
  final ValueChanged<String> onSet;
  final ValueChanged<Place> onGo;
  final VoidCallback onBack;

  @override
  State<PlacesPage> createState() => _PlacesPageState();
}

class _PlacesPageState extends State<PlacesPage> {
  final _intention = Intention();
  bool _isDeleting = false;
  Failed<Object?>? _failure;

  Future<void> _delete(SavedPlace place) async {
    if (_isDeleting) return;
    setState(() {
      _isDeleting = true;
      _failure = null;
    });
    final answer = await widget.session.api.deletePlace(place.id, key: _intention.keyFor(place.id));
    if (!mounted) return;
    setState(() {
      _isDeleting = false;
      _failure = answer is Failed<AboutMe> ? answer : null;
    });
    if (answer case Got(:final value)) {
      _intention.end();
      widget.session.takeAbout(value);
    }
  }

  Future<void> _open(SavedPlace place, String title) async {
    final texts = Texts.of(context);
    final kind = place.kind.toJson();
    final wish = await showSheet<String>(
      context,
      title: title,
      children: (context) => [
        if (place.place.name case final name?) Say(name),
        Button(text: texts.goThere, onPress: () => Navigator.of(context).pop('go')),
        if (kind != 'other')
          Button(
            text: texts.changePlace,
            kind: ButtonKind.secondary,
            onPress: () => Navigator.of(context).pop('change'),
          ),
        Button(
          text: texts.deletePlace,
          kind: ButtonKind.danger,
          onPress: () => Navigator.of(context).pop('delete'),
        ),
      ],
    );
    switch (wish) {
      case 'go':
        widget.onGo(Place.fromJson(place.place.toJson()));
      case 'change':
        widget.onSet(kind);
      case 'delete':
        await _delete(place);
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final places = session.kept.about?.places ?? const <SavedPlace>[];
    SavedPlace? of(String kind) => places.where((place) => place.kind.toJson() == kind).firstOrNull;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.myPlaces, onBack: widget.onBack),
        children: [
          if (session.isOffline)
            one(Notice(kind: NoticeKind.offline, text: texts.placesOffline))
          else if (_failure case final failure?)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
            ),
          one(
            Group(
              children: [
                for (final (kind, title, icon) in [
                  ('home', texts.homePlace, LookIcons.home),
                  ('work', texts.workPlace, LookIcons.publicOffice),
                ])
                  LineRow(
                    icon: icon,
                    isYellow: of(kind) != null,
                    title: title,
                    text: switch (of(kind)) {
                      null => texts.notSetYet,
                      final place => place.place.name ?? texts.placeOnMap,
                    },
                    onPress: () => switch (of(kind)) {
                      null => widget.onSet(kind),
                      final place => unawaited(_open(place, title)),
                    },
                  ),
                for (final place in places)
                  if (place.kind.toJson() == 'other')
                    LineRow(
                      icon: LookIcons.place,
                      isYellow: true,
                      title: place.name ?? texts.placeOnMap,
                      text: place.place.name,
                      onPress: () => unawaited(_open(place, place.name ?? texts.placeOnMap)),
                    ),
              ],
            ),
          ),
          one(
            LineRow(
              icon: LookIcons.plus,
              isAlone: true,
              title: texts.addPlace,
              onPress: () => widget.onSet('other'),
            ),
          ),
          one(Say(texts.placesPrivate)),
        ],
      ),
    );
  }
}

/// What the app is made of, and what those who made the parts ask us to show.
class AboutAppPage extends StatefulWidget {
  const AboutAppPage({required this.onLicences, required this.onBack, super.key});

  /// Those with this title, or all of them.
  final void Function(String title, List<String>? names) onLicences;
  final VoidCallback onBack;

  @override
  State<AboutAppPage> createState() => _AboutAppPageState();
}

class _AboutAppPageState extends State<AboutAppPage> {
  String? _version;

  @override
  void initState() {
    super.initState();
    unawaited(
      appVersion().then((version) {
        if (mounted) setState(() => _version = version);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.aboutApp, onBack: widget.onBack),
        children: [
          one(
            Column(
              spacing: LookSpace.tight,
              children: [
                ExcludeSemantics(child: PassengerMark(colour: colours.ink, width: 72)),
                Text(texts.slogan, style: LookType.cardTitle.copyWith(color: colours.ink)),
                if (_version case final version?)
                  Text(texts.version(ltr(version)), style: LookType.small.copyWith(color: colours.soft)),
              ],
            ),
          ),
          one(
            Group(
              title: texts.legal,
              children: [
                LineRow(
                  icon: LookIcons.information,
                  title: texts.privacyAndData,
                  onPress: () => showWhatWeKeep(context),
                ),
              ],
            ),
          ),
          one(
            Group(
              title: texts.madeWith,
              children: [
                LineRow(
                  icon: LookIcons.place,
                  title: texts.map,
                  text: texts.osm,
                  onPress: () => widget.onLicences(texts.map, const ['OpenStreetMap']),
                ),
                LineRow(
                  icon: LookIcons.show,
                  title: texts.icons,
                  text: texts.solar(ltr('480 Design')),
                  onPress: () => widget.onLicences(texts.icons, const ['Solar']),
                ),
                LineRow(
                  icon: LookIcons.log,
                  title: texts.fontAndSoftware,
                  text: texts.alexandriaAndMore,
                  onPress: () => widget.onLicences(texts.licences, null),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Our own, read from the app itself, and those that Flutter collects from its packages.
Future<List<({String name, List<String> texts})>> readLicences(List<String>? names) async {
  final all = <String, List<String>>{};
  for (final name in ownLicences) {
    if (names != null && !names.contains(name)) continue;
    all[name] = [await rootBundle.loadString('packages/nawaina_mobile/licences/$name.txt')];
  }
  if (names == null) {
    await for (final licence in LicenseRegistry.licenses) {
      final text = licence.paragraphs.map((one) => one.text).join('\n\n');
      for (final name in licence.packages) {
        if (!ownLicences.contains(name)) (all[name] ??= []).add(text);
      }
    }
  }
  return [for (final MapEntry(key: name, value: texts) in all.entries) (name: name, texts: texts)];
}

/// Texts of others in their own language, from left to right.
class LicencesPage extends StatefulWidget {
  const LicencesPage({required this.title, required this.names, required this.onBack, super.key});

  final String title;
  final List<String>? names;
  final VoidCallback onBack;

  @override
  State<LicencesPage> createState() => _LicencesPageState();
}

class _LicencesPageState extends State<LicencesPage> {
  List<({String name, List<String> texts})>? _licences;
  final _open = <String>{};

  @override
  void initState() {
    super.initState();
    unawaited(
      readLicences(widget.names).then((licences) {
        if (mounted) setState(() => _licences = licences);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final licences = _licences;
    final isList = widget.names == null;
    return Column(
      children: [
        PageTop(title: widget.title, onBack: widget.onBack),
        Expanded(
          child: licences == null
              ? Center(child: Loading(texts.loading))
              : ListView.builder(
                  padding: EdgeInsets.fromLTRB(
                    pageEdge,
                    LookSpace.tight,
                    pageEdge,
                    22 + MediaQuery.paddingOf(context).bottom,
                  ),
                  itemCount: licences.length + (isList ? 1 : 0),
                  itemBuilder: (context, index) {
                    if (isList && index == 0) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: Say(texts.licencesWhat),
                      );
                    }
                    final (:name, texts: words) = licences[index - (isList ? 1 : 0)];
                    final isOpen = !isList || _open.contains(name);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: LookSpace.tight),
                      child: PaperCard(
                        padding: EdgeInsets.zero,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (isList)
                              Pressable(
                                label: name,
                                isWide: true,
                                onPress: () => setState(
                                  () => _open.contains(name) ? _open.remove(name) : _open.add(name),
                                ),
                                child: Container(
                                  constraints: const BoxConstraints(minHeight: LookSize.touch),
                                  alignment: Alignment.centerLeft,
                                  padding: const EdgeInsets.all(LookSpace.close),
                                  child: Text(
                                    name,
                                    textDirection: TextDirection.ltr,
                                    style: LookType.label.copyWith(color: colours.ink),
                                  ),
                                ),
                              ),
                            if (isOpen)
                              Padding(
                                padding: const EdgeInsets.all(LookSpace.near),
                                child: Text(
                                  words.join('\n\n'),
                                  textDirection: TextDirection.ltr,
                                  textAlign: TextAlign.left,
                                  style: LookType.small.copyWith(color: colours.ink),
                                ),
                              ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }
}
