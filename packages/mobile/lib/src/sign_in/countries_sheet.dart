import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../field.dart';
import '../generated/countries.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../number.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../theme.dart';

/// Asks for a country by its name or its code.
Future<Country?> showCountries(BuildContext context, Country chosen) => showSheet<Country>(
  context,
  title: Texts.of(context).chooseCountry,
  children: (context) => [_Countries(chosen)],
);

class _Countries extends StatefulWidget {
  const _Countries(this.chosen);
  final Country chosen;

  @override
  State<_Countries> createState() => _CountriesState();
}

class _CountriesState extends State<_Countries> {
  final _search = TextEditingController();
  late Country _chosen = widget.chosen;
  bool _isLeaving = false;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  /// As people type it: without hamza, with a round or an open end, in any digits.
  static String _plain(String text) => String.fromCharCodes([
    for (final rune in text.trim().toLowerCase().runes)
      if (rune >= 0x660 && rune <= 0x669)
        rune - 0x660 + 0x30
      else if (rune == 0x623 || rune == 0x625 || rune == 0x622)
        0x627
      else if (rune == 0x629)
        0x647
      else if (rune == 0x649)
        0x64a
      else if (rune < 0x64b || rune > 0x652)
        rune,
  ]);

  List<Country> _found() {
    final wanted = _plain(_search.text);
    if (const ['', '+', '0', '00'].contains(wanted)) {
      return [widget.chosen, ...countries.where((country) => country != widget.chosen)];
    }
    final code = wanted.replaceFirst(RegExp(r'^(00|\+)'), '');
    return [
      for (final country in countries)
        if (_plain(country.name).contains(wanted) || (code.isNotEmpty && country.code.contains(code)))
          country,
    ];
  }

  Future<void> _choose(Country country) async {
    if (_isLeaving) return;
    _isLeaving = true;
    setState(() => _chosen = country);
    // Long enough to see the tick.
    if (!MediaQuery.disableAnimationsOf(context)) {
      await Future<void>.delayed(const Duration(milliseconds: 260));
    }
    if (mounted) Navigator.of(context).pop(country);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final free = MediaQuery.sizeOf(context).height - MediaQuery.viewInsetsOf(context).bottom;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      spacing: LookSpace.close,
      children: [
        Field(label: texts.countryNameOrCode, controller: _search, icon: LookIcons.search),
        ValueListenableBuilder(
          valueListenable: _search,
          builder: (context, _, _) {
            final found = _found();
            return SizedBox(
              // It keeps its height while somebody searches, so that the field stays under the finger.
              height: max(
                200,
                min(440, free * (MediaQuery.textScalerOf(context).scale(1) > 1.3 ? .45 : .58)),
              ),
              child: found.isEmpty
                  ? Semantics(
                      liveRegion: true,
                      child: SingleChildScrollView(
                        child: Text(texts.noSuchCountry, style: LookType.text.copyWith(color: colours.soft)),
                      ),
                    )
                  : ShaderMask(
                      // The list goes on below: its last line fades.
                      blendMode: BlendMode.dstIn,
                      shaderCallback: (place) => LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        // Only how opaque they are counts here.
                        colors: [colours.ink, Colors.transparent],
                        stops: const [.86, 1],
                      ).createShader(place),
                      child: ListView.builder(
                        padding: const EdgeInsets.only(bottom: 2 * LookSpace.edge),
                        itemCount: found.length,
                        itemBuilder: (context, index) => _row(found[index], colours),
                      ),
                    ),
            );
          },
        ),
      ],
    );
  }

  Widget _row(Country country, LookColours colours) {
    final isChosen = country == _chosen;
    return Pressable(
      key: ValueKey(country.id),
      label: '${country.name}${Texts.of(context).comma}\u2066+${country.code}\u2069',
      isChecked: isChosen,
      isWide: true,
      corners: const BorderRadius.all(LookCorner.field),
      onPress: () => _choose(country),
      child: Container(
        constraints: const BoxConstraints(minHeight: 56),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.close, vertical: LookSpace.tight),
        decoration: BoxDecoration(
          color: isChosen ? colours.chosenRow : null,
          borderRadius: const BorderRadius.all(LookCorner.field),
          border: Border.all(color: isChosen ? colours.ink : Colors.transparent, width: 2.5),
        ),
        child: Row(
          spacing: LookSpace.tight,
          children: [
            Expanded(
              child: Text(
                country.name,
                style: (isChosen ? LookType.strong : LookType.text).copyWith(color: colours.ink),
              ),
            ),
            Text(
              '+${country.code}',
              textDirection: TextDirection.ltr,
              style: (isChosen ? LookType.strong : LookType.text).copyWith(color: colours.ink),
            ),
            Tick(isShown: isChosen),
          ],
        ),
      ),
    );
  }
}

/// The round tick of what is chosen, which lands with a small spring.
class Tick extends StatelessWidget {
  const Tick({required this.isShown, super.key});
  final bool isShown;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return AnimatedScale(
      scale: isShown ? 1 : 0,
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pressEnds,
      curve: spring,
      child: Container(
        width: LookSize.tick,
        height: LookSize.tick,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: colours.ink),
        child: LookIcon(LookIcons.check, colour: colours.card, size: 17, line: 2),
      ),
    );
  }
}
