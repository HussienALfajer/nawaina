// INV-12: camera and gallery write the paper into a file of their own, and nobody else deletes it.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker/image_picker.dart';
import 'package:nawaina_mobile/src/captain/joining/paper_phone.dart';

void main() {
  late Directory folder;
  setUp(() => folder = Directory.systemTemp.createTempSync('nawaina-originals-'));
  tearDown(() => folder.deleteSync(recursive: true));

  test('a picture is read once, and its file is gone', () async {
    final file = File('${folder.path}/CAP1.jpg')..writeAsBytesSync([1, 2, 3]);
    expect(await readOnce(XFile(file.path)), [1, 2, 3]);
    expect(file.existsSync(), isFalse);
  });

  test('what was left behind is found wherever the packages put it, and nothing else', () async {
    final left = [
      'CAP123.jpg',
      'camera/pictures/one.jpg',
      '0f8fad5b-d9cb-469f-a165-70867728950e/scan.HEIC',
      // The gallery keeps the name that the picture had.
      '0f8fad5b-d9cb-469f-a165-70867728950f/scan',
    ];
    for (final path in [...left, 'other/tiles.db', 'notes.txt']) {
      File('${folder.path}/$path')
        ..createSync(recursive: true)
        ..writeAsBytesSync([1]);
    }
    final found = [for (final file in await picturesIn(folder)) file.path.substring(folder.path.length + 1)];
    expect(found..sort(), left..sort());
  });
}
