import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:image/image.dart' as pictures;
import 'package:image_picker/image_picker.dart';

enum PhotoFrom { camera, gallery, none }

/// The phone does not let the app use its camera.
class PhotoRefused implements Exception {
  const PhotoRefused();
}

/// As large as a face is ever shown on a phone.
const _side = 480;

/// What the server takes at most.
const _most = 64 * 1024;

/// A photo from the camera or the gallery as a small square, or null when the person chose none.
Future<Uint8List?> takePhoto(PhotoFrom from) async {
  final XFile? file;
  try {
    file = await ImagePicker().pickImage(
      source: from == PhotoFrom.camera ? ImageSource.camera : ImageSource.gallery,
      preferredCameraDevice: CameraDevice.front,
      maxWidth: 1600,
      maxHeight: 1600,
      // Where it was taken is nobody's business.
      requestFullMetadata: false,
    );
  } on PlatformException catch (error) {
    if (error.code.contains('access_denied') || error.code == 'camera_access_restricted') {
      throw const PhotoRefused();
    }
    rethrow;
  }
  return file == null ? null : smallSquare(await file.readAsBytes());
}

/// The middle of the picture. It is drawn anew, so nothing else that was in the file leaves the phone.
Future<Uint8List> smallSquare(Uint8List bytes) async {
  final codec = await ui.instantiateImageCodec(bytes);
  final whole = (await codec.getNextFrame()).image;
  codec.dispose();
  final side = whole.width < whole.height ? whole.width : whole.height;
  final recorder = ui.PictureRecorder();
  ui.Canvas(recorder).drawImageRect(
    whole,
    ui.Rect.fromLTWH((whole.width - side) / 2, (whole.height - side) / 2, side * 1.0, side * 1.0),
    ui.Rect.fromLTWH(0, 0, _side * 1.0, _side * 1.0),
    ui.Paint()..filterQuality = ui.FilterQuality.medium,
  );
  final small = await recorder.endRecording().toImage(_side, _side);
  whole.dispose();
  final raw = (await small.toByteData(format: ui.ImageByteFormat.rawRgba))!.buffer.asUint8List();
  small.dispose();
  return compute(_written, raw);
}

Uint8List _written(Uint8List raw) {
  final picture = pictures.Image.fromBytes(width: _side, height: _side, bytes: raw.buffer, numChannels: 4);
  for (final quality in [82, 70, 55, 40, 25]) {
    final written = pictures.encodeJpg(picture, quality: quality);
    if (written.length <= _most) return written;
  }
  return pictures.encodeJpg(pictures.copyResize(picture, width: 240, height: 240), quality: 40);
}
