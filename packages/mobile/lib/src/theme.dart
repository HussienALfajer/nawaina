import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';

/// The colours for the setting of the phone.
LookColours coloursOf(BuildContext context) => _colours(Theme.of(context).brightness);

LookColours _colours(Brightness brightness) => switch (brightness) {
  Brightness.light => LookColours.day,
  Brightness.dark => LookColours.night,
};

/// What the parts of Material show that Nawaina does not draw itself, such as the menu for copying.
ThemeData themeOf(Brightness brightness) {
  final colours = _colours(brightness);
  return ThemeData(
    colorScheme: ColorScheme(
      brightness: brightness,
      // Not the yellow: Material writes in this colour, and nobody can read yellow on white.
      primary: colours.link,
      onPrimary: colours.card,
      secondary: colours.brand,
      onSecondary: colours.onBrand,
      error: colours.bad,
      onError: colours.card,
      surface: colours.sheet,
      onSurface: colours.ink,
    ),
    scaffoldBackgroundColor: colours.ground,
    fontFamily: LookType.text.fontFamily,
  );
}

/// The clock and the battery above the app can be read, and so can the keys below it.
SystemUiOverlayStyle systemBarsOf(BuildContext context) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  final style = dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark;
  return style.copyWith(
    statusBarColor: Colors.transparent,
    systemNavigationBarColor: coloursOf(context).ground,
    systemNavigationBarIconBrightness: dark ? Brightness.light : Brightness.dark,
  );
}
