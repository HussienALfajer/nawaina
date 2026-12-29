import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as pictures;

/// The longest side of a paper: its smallest print can still be read, and a slow network can still carry it.
const _longest = 1600;

/// What the server takes at most, with a little room.
const _most = 590 * 1024;
const _mostOfPortrait = 195 * 1024;

/// The picture as it will be sent. It is drawn anew, so the place and the time that a camera writes into its file
/// never leave the phone. Throws when it is no picture.
Future<Uint8List> smallPicture(Uint8List bytes, {required bool isPortrait}) async {
  final codec = await ui.instantiateImageCodecWithSize(
    await ui.ImmutableBuffer.fromUint8List(bytes),
    // Read small at once: a cheap phone has no room for the whole of it.
    getTargetSize: (width, height) {
      final scale = min(1, _longest / max(width, height));
      return ui.TargetImageSize(
        width: max(1, (width * scale).round()),
        height: max(1, (height * scale).round()),
      );
    },
  );
  final image = (await codec.getNextFrame()).image;
  codec.dispose();
  final (width, height) = (image.width, image.height);
  final raw = (await image.toByteData(format: ui.ImageByteFormat.rawRgba))!.buffer.asUint8List();
  image.dispose();
  return compute(_written, (
    raw: raw,
    width: width,
    height: height,
    most: isPortrait ? _mostOfPortrait : _most,
  ));
}

Uint8List _written(({Uint8List raw, int width, int height, int most}) of) {
  var picture = pictures.Image.fromBytes(
    width: of.width,
    height: of.height,
    bytes: of.raw.buffer,
    numChannels: 4,
  );
  while (true) {
    for (final quality in [85, 75, 65, 55]) {
      final written = pictures.encodeJpg(picture, quality: quality);
      if (written.length <= of.most) return written;
    }
    // Fewer points that are clear say more than many that are not.
    picture = pictures.copyResize(picture, width: (picture.width * .75).round());
  }
}
