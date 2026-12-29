// What a photograph of a paper becomes before it is kept and sent.
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as pictures;
import 'package:nawaina_mobile/src/captain/joining/small_picture.dart';

/// Noise, which no JPEG makes small. The upper left corner of the points is red.
pictures.Image _noise(int width, int height) {
  final random = Random(7);
  final picture = pictures.Image(width: width, height: height);
  for (final point in picture) {
    final isCorner = point.x < width / 4 && point.y < height / 4;
    point.setRgb(
      isCorner ? 255 : random.nextInt(256),
      isCorner ? 0 : random.nextInt(256),
      isCorner ? 0 : 200,
    );
  }
  return picture;
}

void main() {
  Future<pictures.Image> small(WidgetTester tester, Uint8List bytes, {bool isPortrait = false}) async {
    final made = (await tester.runAsync(() => smallPicture(bytes, isPortrait: isPortrait)))!;
    expect(made.length, lessThan((isPortrait ? 200 : 600) * 1024));
    return pictures.decodeJpg(made)!;
  }

  testWidgets('a phone that was held upright: the paper stands upright, in its own proportions', (
    tester,
  ) async {
    final lying = _noise(1200, 800);
    // Cameras write the picture lying, and beside it that it has to be turned by a quarter.
    lying.exif.imageIfd.orientation = 6;
    lying.exif.imageIfd.make = 'a phone';
    final made = await small(tester, pictures.encodeJpg(lying));
    expect(made.width / made.height, closeTo(2 / 3, .01));
    // Turned to the right, the upper left corner is the upper right one.
    final corner = made.getPixel(made.width - 40, 40);
    expect(corner.r, greaterThan(200));
    expect(corner.g, lessThan(60));
  });

  testWidgets('INV-12 what a camera writes about itself and the place does not leave the phone', (
    tester,
  ) async {
    final picture = _noise(400, 300);
    picture.exif.imageIfd.make = 'a phone';
    picture.exif.gpsIfd.data[1] = pictures.IfdValueAscii('N');
    final made = await small(tester, pictures.encodeJpg(picture));
    expect(made.exif.imageIfd.make, isNull);
    expect(made.exif.gpsIfd.isEmpty, isTrue);
  });

  testWidgets('INV-10 the largest picture of a good camera fits what the server takes', (tester) async {
    final large = pictures.encodeJpg(_noise(4000, 3000), quality: 90);
    expect((await small(tester, large)).width, inInclusiveRange(700, 1600));
    expect((await small(tester, large, isPortrait: true)).width, greaterThan(400));
  });

  testWidgets('a file that is no picture is refused', (tester) async {
    await tester.runAsync(
      () => expectLater(smallPicture(Uint8List.fromList([1, 2, 3]), isPortrait: false), throwsA(anything)),
    );
  });
}
