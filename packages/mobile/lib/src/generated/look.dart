// Written by `pnpm generate --only look` from packages/brand. Do not edit.
import 'package:flutter/animation.dart';
import 'package:flutter/painting.dart';

class LookColours {
  const LookColours({
    required this.brand,
    required this.onBrand,
    required this.onBrandSoft,
    required this.brandPale,
    required this.onDark,
    required this.ground,
    required this.card,
    required this.sheet,
    required this.ink,
    required this.soft,
    required this.line,
    required this.edge,
    required this.bone,
    required this.link,
    required this.good,
    required this.goodGround,
    required this.warn,
    required this.warnGround,
    required this.bad,
    required this.badGround,
    required this.infoGround,
    required this.offline,
    required this.onOffline,
    required this.danger,
    required this.call,
    required this.pulled,
    required this.noonRest,
    required this.disc,
    required this.discEdge,
    required this.paper,
    required this.onPaper,
    required this.veil,
    required this.seatTaken,
    required this.seatTakenBar,
    required this.seatHeld,
    required this.onSeatHeld,
    required this.seatHeldBar,
    required this.man,
    required this.woman,
    required this.placeTravel,
    required this.placeLandmark,
    required this.placeEducation,
    required this.placeHealth,
    required this.placeWorship,
    required this.placeMarket,
    required this.placeOther,
  });

  static const day = LookColours(
    brand: Color(0xFFFFCF19),
    onBrand: Color(0xFF1A1920),
    onBrandSoft: Color(0xFF4A4326),
    brandPale: Color(0xFFFFF1C0),
    onDark: Color(0xFFFFFFFF),
    ground: Color(0xFFF2F4F5),
    card: Color(0xFFFFFFFF),
    sheet: Color(0xFFFFFFFF),
    ink: Color(0xFF1A1920),
    soft: Color(0xFF5E5E66),
    line: Color(0xFFDFE1E5),
    edge: Color(0xFF7D7D87),
    bone: Color(0xFFE3E5E9),
    link: Color(0xFF1A63D8),
    good: Color(0xFF046B55),
    goodGround: Color(0xFFDDF3EC),
    warn: Color(0xFF8F3F00),
    warnGround: Color(0xFFFFE6CD),
    bad: Color(0xFFB3261F),
    badGround: Color(0xFFFBE4E2),
    infoGround: Color(0xFFE3ECFB),
    offline: Color(0xFF1A1920),
    onOffline: Color(0xFFFFFFFF),
    danger: Color(0xFFC8322B),
    call: Color(0xFF05856A),
    pulled: Color(0xFFE9B800),
    noonRest: Color(0xFF8E8D99),
    disc: Color(0xFF1A1920),
    discEdge: Color(0x00000000),
    paper: Color(0xFFFFFFFF),
    onPaper: Color(0xFF1A1920),
    veil: Color(0x6B14131A),
    seatTaken: Color(0xFF1A1920),
    seatTakenBar: Color(0xFF4B4A57),
    seatHeld: Color(0xFFC9CBD1),
    onSeatHeld: Color(0xFF3F3E49),
    seatHeldBar: Color(0xFFA5A7B0),
    man: Color(0xFF9CC8FF),
    woman: Color(0xFFFF9CC8),
    placeTravel: Color(0xFF1A63D8),
    placeLandmark: Color(0xFF7A55C7),
    placeEducation: Color(0xFFD4551F),
    placeHealth: Color(0xFFC8322B),
    placeWorship: Color(0xFF05856A),
    placeMarket: Color(0xFFA84A00),
    placeOther: Color(0xFF5E5E66),
  );

  static const night = LookColours(
    brand: Color(0xFFFFCF19),
    onBrand: Color(0xFF1A1920),
    onBrandSoft: Color(0xFF4A4326),
    brandPale: Color(0xFFFFF1C0),
    onDark: Color(0xFFFFFFFF),
    ground: Color(0xFF16151B),
    card: Color(0xFF24232C),
    sheet: Color(0xFF302F3B),
    ink: Color(0xFFF4F4F6),
    soft: Color(0xFFB4B4BE),
    line: Color(0xFF3A3946),
    edge: Color(0xFF8E8D99),
    bone: Color(0xFF373643),
    link: Color(0xFF8DB6FF),
    good: Color(0xFF5FD6B5),
    goodGround: Color(0xFF12352C),
    warn: Color(0xFFFFB875),
    warnGround: Color(0xFF4B2B10),
    bad: Color(0xFFFF9A93),
    badGround: Color(0xFF47201E),
    infoGround: Color(0xFF1B2C4A),
    offline: Color(0xFFF4F4F6),
    onOffline: Color(0xFF1A1920),
    danger: Color(0xFFC8322B),
    call: Color(0xFF05856A),
    pulled: Color(0xFFE9B800),
    noonRest: Color(0xFF8E8D99),
    disc: Color(0xFF0B0B0F),
    discEdge: Color(0xFF8E8D99),
    paper: Color(0xFFFFFFFF),
    onPaper: Color(0xFF1A1920),
    veil: Color(0xAD000000),
    seatTaken: Color(0xFF0B0B0F),
    seatTakenBar: Color(0xFF5A5966),
    seatHeld: Color(0xFF5A5966),
    onSeatHeld: Color(0xFFF0F0F4),
    seatHeldBar: Color(0xFF85848F),
    man: Color(0xFF9CC8FF),
    woman: Color(0xFFFF9CC8),
    placeTravel: Color(0xFF1A63D8),
    placeLandmark: Color(0xFF7A55C7),
    placeEducation: Color(0xFFD4551F),
    placeHealth: Color(0xFFC8322B),
    placeWorship: Color(0xFF05856A),
    placeMarket: Color(0xFFA84A00),
    placeOther: Color(0xFF5E5E66),
  );

  final Color brand;
  final Color onBrand;
  final Color onBrandSoft;
  final Color brandPale;
  final Color onDark;
  final Color ground;
  final Color card;
  final Color sheet;
  final Color ink;
  final Color soft;
  final Color line;
  final Color edge;
  final Color bone;
  final Color link;
  final Color good;
  final Color goodGround;
  final Color warn;
  final Color warnGround;
  final Color bad;
  final Color badGround;
  final Color infoGround;
  final Color offline;
  final Color onOffline;
  final Color danger;
  final Color call;
  final Color pulled;
  final Color noonRest;
  final Color disc;
  final Color discEdge;
  final Color paper;
  final Color onPaper;
  final Color veil;
  final Color seatTaken;
  final Color seatTakenBar;
  final Color seatHeld;
  final Color onSeatHeld;
  final Color seatHeldBar;
  final Color man;
  final Color woman;
  final Color placeTravel;
  final Color placeLandmark;
  final Color placeEducation;
  final Color placeHealth;
  final Color placeWorship;
  final Color placeMarket;
  final Color placeOther;

  /// What may be drawn on which area. The tests of the pieces refuse every other pair.
  List<(Color, Color, {bool isText})> get pairs => [
    (ink, ground, isText: true),
    (soft, ground, isText: true),
    (link, ground, isText: true),
    (bad, ground, isText: true),
    (ink, ground, isText: false),
    (soft, ground, isText: false),
    (edge, ground, isText: false),
    (link, ground, isText: false),
    (bad, ground, isText: false),
    (ink, card, isText: true),
    (soft, card, isText: true),
    (link, card, isText: true),
    (bad, card, isText: true),
    (ink, card, isText: false),
    (soft, card, isText: false),
    (edge, card, isText: false),
    (link, card, isText: false),
    (bad, card, isText: false),
    (ink, sheet, isText: true),
    (soft, sheet, isText: true),
    (link, sheet, isText: true),
    (bad, sheet, isText: true),
    (ink, sheet, isText: false),
    (soft, sheet, isText: false),
    (edge, sheet, isText: false),
    (link, sheet, isText: false),
    (bad, sheet, isText: false),
    (ink, bone, isText: true),
    (soft, bone, isText: true),
    (ink, bone, isText: false),
    (onBrand, brand, isText: true),
    (onBrandSoft, brand, isText: true),
    (onBrand, brand, isText: false),
    (onBrand, brandPale, isText: true),
    (onBrand, brandPale, isText: false),
    (onBrand, pulled, isText: true),
    (onBrand, pulled, isText: false),
    (onDark, onBrand, isText: true),
    (brand, onBrand, isText: true),
    (onDark, onBrand, isText: false),
    (brand, onBrand, isText: false),
    (noonRest, disc, isText: false),
    (brand, disc, isText: false),
    (ink, infoGround, isText: true),
    (link, infoGround, isText: false),
    (ink, goodGround, isText: true),
    (good, goodGround, isText: false),
    (ink, warnGround, isText: true),
    (warn, warnGround, isText: false),
    (ink, badGround, isText: true),
    (bad, badGround, isText: false),
    (onOffline, offline, isText: true),
    (onOffline, offline, isText: false),
    (onDark, danger, isText: true),
    (onDark, danger, isText: false),
    (onDark, call, isText: true),
    (onDark, call, isText: false),
    (onPaper, paper, isText: true),
    (onPaper, paper, isText: false),
    (onDark, seatTaken, isText: true),
    (brand, seatTaken, isText: false),
    (man, seatTaken, isText: false),
    (woman, seatTaken, isText: false),
    (onSeatHeld, seatHeld, isText: true),
    (onSeatHeld, seatHeld, isText: false),
    (onDark, placeTravel, isText: false),
    (onDark, placeLandmark, isText: false),
    (onDark, placeEducation, isText: false),
    (onDark, placeHealth, isText: false),
    (onDark, placeWorship, isText: false),
    (onDark, placeMarket, isText: false),
    (onDark, placeOther, isText: false),
  ];
}

abstract final class LookType {
  static const price = TextStyle(fontFamily: _family, package: _package, fontSize: 56, fontWeight: FontWeight.w700, height: 1.2, leadingDistribution: TextLeadingDistribution.even);
  static const screenTitle = TextStyle(fontFamily: _family, package: _package, fontSize: 32, fontWeight: FontWeight.w700, height: 1.4, leadingDistribution: TextLeadingDistribution.even);
  static const cardTitle = TextStyle(fontFamily: _family, package: _package, fontSize: 24, fontWeight: FontWeight.w700, height: 1.4, leadingDistribution: TextLeadingDistribution.even);
  static const strong = TextStyle(fontFamily: _family, package: _package, fontSize: 18, fontWeight: FontWeight.w700, height: 1.4, leadingDistribution: TextLeadingDistribution.even);
  static const text = TextStyle(fontFamily: _family, package: _package, fontSize: 17, fontWeight: FontWeight.w400, height: 1.5, leadingDistribution: TextLeadingDistribution.even);
  static const label = TextStyle(fontFamily: _family, package: _package, fontSize: 16, fontWeight: FontWeight.w500, height: 1.5, leadingDistribution: TextLeadingDistribution.even);
  static const small = TextStyle(fontFamily: _family, package: _package, fontSize: 16, fontWeight: FontWeight.w400, height: 1.5, leadingDistribution: TextLeadingDistribution.even);
  static const office = TextStyle(fontFamily: _family, package: _package, fontSize: 15, fontWeight: FontWeight.w400, height: 1.5, leadingDistribution: TextLeadingDistribution.even);

  static const _family = 'Alexandria';
  static const _package = 'nawaina_mobile';
}

abstract final class LookSpace {
  static const double hair = 4;
  static const double tight = 8;
  static const double close = 12;
  static const double near = 16;
  static const double edge = 24;
  static const double apart = 32;
  static const double far = 48;
}

abstract final class LookCorner {
  static const card = Radius.circular(26);
  static const sheet = Radius.circular(28);
  static const choice = Radius.circular(20);
  static const field = Radius.circular(18);
  static const tile = Radius.circular(12);
  static const full = Radius.circular(999);
}

abstract final class LookSize {
  static const double touch = 48;
  static const double button = 60;
  static const double circle = 42;
  static const double circleInset = 9;
  static const double noonInCircle = 27;
  static const double icon = 24;
  static const double focus = 3;
}

abstract final class LookMotion {
  static const press = Duration(milliseconds: 120);
  static const noonFill = Duration(milliseconds: 2600);
  static const noonWave = Duration(milliseconds: 1300);
  static const road = Duration(milliseconds: 700);
  static const pullBack = Duration(milliseconds: 280);
  static const sheet = Duration(milliseconds: 320);
  static const iconFill = Duration(milliseconds: 450);
}

/// How the noon fills, in the units of its drawing.
abstract final class LookNoon {
  static const size = Size(422, 311.98);
  static const double empty = 326;
  static const double full = -16;
  static const double half = 215;
  static const double arrives = 0.46;
  static const double leaves = 0.54;
  static const curve = Cubic(0.45, 0.05, 0.55, 0.95);
  static const double waveLength = 120;

  static final symbol = Path()
    ..moveTo(399.15, 108.29)
    ..cubicTo(423.96, 108.29, 426.05, 122.03, 417.33, 141.81)
    ..lineTo(368.66, 252.76)
    ..cubicTo(360.39, 271.57, 347.14, 289.71, 329.14, 299.97)
    ..cubicTo(312.6, 309.44, 295, 311.98, 276.15, 311.98)
    ..lineTo(65.08, 311.98)
    ..cubicTo(49.52, 311.98, 30.23, 303.8, 18.94, 292.77)
    ..cubicTo(5.65, 279.79, 0, 263.12, 0, 244.76)
    ..cubicTo(0, 227.2, 9.38, 207.87, 22.18, 195.77)
    ..cubicTo(39.74, 179.15, 66.33, 171.37, 90.11, 171.37)
    ..lineTo(292.91, 171.37)
    ..cubicTo(230.89, 182.13, 181.02, 189.02, 139.1, 201.38)
    ..cubicTo(121.23, 206.62, 85.66, 221.02, 85.66, 243.78)
    ..cubicTo(85.66, 261.21, 96.38, 266.19, 112.11, 266.19)
    ..cubicTo(134.65, 266.19, 196.04, 249.3, 220.14, 242.27)
    ..cubicTo(243.43, 235.43, 264.59, 229.34, 283.13, 212.76)
    ..cubicTo(298.24, 199.24, 305.8, 184.79, 315.89, 167.77)
    ..cubicTo(325.4, 151.63, 333.98, 135.23, 349.01, 123.76)
    ..cubicTo(363.5, 112.65, 381.06, 108.29, 399.15, 108.29)
    ..close()
    ..moveTo(308.38, 45.7)
    ..arcToPoint(const Offset(399.78, 45.7), radius: const Radius.elliptical(45.69, 45.69), rotation: 0, largeArc: true, clockwise: false)
    ..arcToPoint(const Offset(308.38, 45.7), radius: const Radius.elliptical(45.69, 45.69), rotation: 0, largeArc: true, clockwise: false)
    ..close()
    ..fillType = PathFillType.evenOdd;

  /// The yellow that rises in it.
  static final wave = Path()
    ..moveTo(-120, 0)
    ..quadraticBezierTo(-90, -14, -60, 0)
    ..quadraticBezierTo(-30, 14, 0, 0)
    ..quadraticBezierTo(30, -14, 60, 0)
    ..quadraticBezierTo(90, 14, 120, 0)
    ..quadraticBezierTo(150, -14, 180, 0)
    ..quadraticBezierTo(210, 14, 240, 0)
    ..quadraticBezierTo(270, -14, 300, 0)
    ..quadraticBezierTo(330, 14, 360, 0)
    ..quadraticBezierTo(390, -14, 420, 0)
    ..quadraticBezierTo(450, 14, 480, 0)
    ..lineTo(480, 342)
    ..lineTo(-120, 342)
    ..close();
}

/// Lines of 1.5 on a square of 24.
abstract final class LookIcons {
  static final forward = Path()
    ..moveTo(20, 12)
    ..lineTo(4, 12)
    ..moveTo(10, 18)
    ..lineTo(4, 12)
    ..lineTo(10, 6);

  static final information = Path()
    ..moveTo(2, 12)
    ..arcToPoint(const Offset(22, 12), radius: const Radius.elliptical(10, 10), rotation: 0, largeArc: true, clockwise: true)
    ..arcToPoint(const Offset(2, 12), radius: const Radius.elliptical(10, 10), rotation: 0, largeArc: true, clockwise: true)
    ..close()
    ..moveTo(12, 17)
    ..lineTo(12, 11)
    ..moveTo(12, 8)
    ..lineTo(12.0001, 8);

  static final success = Path()
    ..moveTo(2, 12)
    ..arcToPoint(const Offset(22, 12), radius: const Radius.elliptical(10, 10), rotation: 0, largeArc: true, clockwise: true)
    ..arcToPoint(const Offset(2, 12), radius: const Radius.elliptical(10, 10), rotation: 0, largeArc: true, clockwise: true)
    ..close()
    ..moveTo(8.5, 12.5)
    ..lineTo(10.5, 14.5)
    ..lineTo(15.5, 9.5);

  static final warning = Path()
    ..moveTo(11.6363, 21)
    ..lineTo(12.3637, 21)
    ..cubicTo(17.7864, 21, 20.4978, 21, 21.5937, 19.428)
    ..cubicTo(22.6897, 17.856, 21.4771, 15.7061, 19.0519, 11.4063)
    ..lineTo(18.6883, 10.7615)
    ..cubicTo(15.7699, 5.5872, 14.3107, 3, 12, 3)
    ..cubicTo(9.6892, 3, 8.2301, 5.5872, 5.3117, 10.7615)
    ..lineTo(4.9481, 11.4063)
    ..cubicTo(2.5229, 15.7061, 1.3103, 17.856, 2.4063, 19.428)
    ..cubicTo(3.5022, 21, 6.2136, 21, 11.6363, 21)
    ..close()
    ..moveTo(12, 8)
    ..lineTo(12, 13)
    ..moveTo(12, 16)
    ..lineTo(12.0001, 16);
}
