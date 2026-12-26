import 'generated/countries.dart';

/// One country as the metadata of libphonenumber describes it, for mobile phones.
class Country {
  const Country(
    this.id,
    this.name, {
    required this.code,
    required this.general,
    required this.mobile,
    required this.lengths,
    required this.mobileLengths,
    required this.trunk,
    required this.prefix,
    required this.transform,
    required this.leading,
    required this.formats,
  });

  final String id;
  final String name;

  /// `963`, as written after the plus.
  final String code;

  /// Every number that can exist, and those of mobile phones.
  final String general;
  final String? mobile;
  final List<int> lengths;
  final List<int> mobileLengths;

  /// What people write before a number inside the country, such as `0`.
  final String? trunk;

  /// The pattern of everything that can stand there, and what replaces it where it is not simply dropped.
  final String? prefix;
  final String? transform;

  /// How its numbers begin where several countries share a code.
  final String? leading;

  /// A pattern, how it is shown after the country code, and how such a number begins.
  final List<(String, String, String?)> formats;

  static final _byId = {for (final country in countries) country.id: country};
  static Country of(String id) => _byId[id]!;

  /// Everybody with this code, the one whose rules the others follow first.
  static List<Country> withCode(String code) => _byCode[code] ??= [
    if (sharedCodes[code] case final shared?)
      for (final id in shared) of(id)
    else
      for (final country in countries)
        if (country.code == code) country,
  ];
  static final _byCode = <String, List<Country>>{};
}

/// [good] is a mobile number. [ask] can exist but is not known as one, such as a landline or a new range.
/// The others are certainly wrong or not complete.
enum NumberState { good, ask, short, long, impossible }

class ReadNumber {
  const ReadNumber._(this.state, {this.country, this.number, this.shown, this.missing = 0, this.begins = ''});

  final NumberState state;

  /// The one that the number itself names. Null while it names none.
  final Country? country;

  /// `+963944000123` and `+963 944 000 123`, for [NumberState.good] and [NumberState.ask].
  final String? number;
  final String? shown;

  /// How many digits a mobile number still needs. Below zero, how many are too much.
  final int missing;

  /// How it begins, as people write it inside the country: `021`.
  final String begins;

  bool get canBeSent => number != null;
}

/// Reads what somebody typed, in the country that they have chosen. The server does the same with the same
/// metadata (apps/server/src/phone/number.ts), and both are tested with the same examples.
ReadNumber readNumber(String typed, String country) {
  final digits = _digitsOf(typed);
  if (digits.startsWith('+')) return _international(digits.substring(1));
  final chosen = Country.of(country);
  final here = _national(digits, chosen);
  if (digits.isEmpty || here.state == NumberState.good || digits.startsWith('0')) return here;
  // Many write the country code without anything before it.
  final whole = _international(digits);
  if (whole.state == NumberState.good) return whole;
  final isWrong = here.state == NumberState.long || here.state == NumberState.impossible;
  return isWrong && digits.startsWith(chosen.code) ? whole : here;
}

/// A clean number as people read it: `+963 944 000 123`.
String shownNumber(String number) => readNumber(number, 'SY').shown ?? number;

String _digitsOf(String typed) {
  final digits = StringBuffer();
  for (final rune in typed.runes) {
    final digit = switch (rune) {
      >= 0x30 && <= 0x39 => rune - 0x30,
      >= 0x660 && <= 0x669 => rune - 0x660,
      >= 0x6f0 && <= 0x6f9 => rune - 0x6f0,
      _ => null,
    };
    if (digit != null) digits.write(digit);
    if ((rune == 0x2b || rune == 0xff0b) && digits.isEmpty) digits.write('+');
  }
  return digits.toString().replaceFirst(RegExp('^00'), '+');
}

ReadNumber _international(String digits) {
  for (final length in [1, 2, 3]) {
    if (digits.length < length) return ReadNumber._(NumberState.short, missing: 0);
    final sharing = Country.withCode(digits.substring(0, length));
    if (sharing.isEmpty) continue;
    final read = _national(digits.substring(length), sharing.first, isInternational: true);
    return ReadNumber._(
      read.state,
      country: read.country ?? sharing.first,
      number: read.number,
      shown: read.shown,
      missing: read.missing,
      begins: read.begins,
    );
  }
  return const ReadNumber._(NumberState.impossible);
}

ReadNumber _national(String digits, Country chosen, {bool isInternational = false}) {
  final sharing = Country.withCode(chosen.code);
  final national = _withoutPrefix(digits, isInternational ? sharing.first : chosen);
  final owner = _ownerOf(national, sharing);
  ReadNumber complete(NumberState state, Country country) => ReadNumber._(
    state,
    country: country,
    number: '+${country.code}$national',
    shown: '+${country.code} ${_grouped(national, country, sharing.first)}',
    begins: _beginning(national, country),
  );
  if (owner != null && _fits(owner.general, national) && _isMobile(owner, national)) {
    return complete(NumberState.good, owner);
  }
  // Two digits at least, as the server wants it, and no more than any number of the world has.
  if (national.length >= 2 &&
      national.length <= 17 &&
      sharing.any((country) => _fits(country.general, national))) {
    return complete(NumberState.ask, owner ?? chosen);
  }
  final longest = [for (final country in sharing) ...country.mobileLengths].reduce((a, b) => a > b ? a : b);
  return ReadNumber._(
    national.length < longest
        ? NumberState.short
        : (national.length > longest ? NumberState.long : NumberState.impossible),
    missing: national.length < longest
        ? chosen.mobileLengths.firstWhere((length) => length > national.length, orElse: () => longest) -
              national.length
        : longest - national.length,
    begins: _beginning(national, chosen),
  );
}

bool _isMobile(Country country, String national) => switch (country.mobile) {
  final mobile? => _fits(mobile, national),
  null => false,
};

/// Whose number it is among the countries that share a code.
Country? _ownerOf(String national, List<Country> sharing) {
  if (sharing.length == 1) return sharing.single;
  for (final country in sharing) {
    final found = switch (country.leading) {
      final leading? => _begins(leading, national),
      null => _fits(country.general, national) && _isMobile(country, national),
    };
    if (found) return country;
  }
  return null;
}

/// Drops the zero that is written only inside the country, or what stands there elsewhere. It stays when the
/// number can exist only with it.
String _withoutPrefix(String digits, Country country) {
  final prefix = country.prefix;
  final found = prefix == null ? null : _pattern('^(?:$prefix)').firstMatch(digits);
  if (found == null || found.end == 0) return digits;
  final transform = country.transform;
  final hasRest = found.groupCount > 0 && (found.group(found.groupCount) ?? '').isNotEmpty;
  final national = transform != null && hasRest
      ? _filled(transform, found) + digits.substring(found.end)
      : digits.substring(found.end);
  if (_fits(country.general, digits) && !_fits(country.general, national)) return digits;
  final lengths = country.lengths;
  final isPossible = lengths.contains(national.length) || national.length > lengths.last;
  // One that is not complete yet keeps nothing of it either: the person is still writing.
  return isPossible || !_fits(country.general, digits) ? national : digits;
}

String _grouped(String national, Country country, Country main) {
  final formats = country.formats.isEmpty ? main.formats : country.formats;
  for (final (pattern, shown, leading) in formats) {
    if (leading != null && !_begins(leading, national)) continue;
    final found = _pattern('^(?:$pattern)\$').firstMatch(national);
    if (found != null) return _filled(shown, found);
  }
  return national;
}

String _filled(String template, RegExpMatch found) =>
    template.replaceAllMapped(RegExp(r'\$(\d)'), (place) => found.group(int.parse(place[1]!)) ?? '');

String _beginning(String national, Country country) {
  final two = national.length > 2 ? national.substring(0, 2) : national;
  return country.trunk == '0' ? '0$two' : two;
}

bool _fits(String pattern, String national) => _pattern('^(?:$pattern)\$').hasMatch(national);
bool _begins(String pattern, String national) => _pattern('^(?:$pattern)').hasMatch(national);

final _patterns = <String, RegExp>{};
RegExp _pattern(String source) => _patterns[source] ??= RegExp(source);
