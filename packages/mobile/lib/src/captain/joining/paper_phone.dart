import 'dart:async';
import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';

/// The person, or the phone itself, does not let the app use the camera.
class CameraLocked implements Exception {
  const CameraLocked();
}

/// This phone has no camera, or it does not open.
class CameraBroken implements Exception {
  const CameraBroken();
}

/// An open camera, without sound.
abstract interface class PaperCamera {
  /// Width by height of what [view] shows, as the phone is held.
  double get shape;
  Widget view();
  Future<Uint8List> take();
  Future<void> close();
}

/// What the pages of the papers need from the phone.
abstract interface class PaperPhone {
  /// Throws [CameraLocked] or [CameraBroken].
  Future<PaperCamera> open({required bool isFront});

  /// One picture that the person already has, or null when they chose none.
  Future<Uint8List?> choose();

  /// The page of this app in the settings of the phone.
  Future<void> openSettings();

  /// Deletes what camera and gallery have left behind, should the app have ended before it could.
  Future<void> forgetOriginals();
}

/// Camera and gallery hand over a file of their own, which nobody else ever deletes. It is the paper itself, with the
/// place where it was taken, so it is gone as soon as it was read (INV-12).
Future<Uint8List> readOnce(XFile file) async {
  try {
    return await file.readAsBytes();
  } finally {
    await _delete(File(file.path));
  }
}

final _picture = RegExp(r'\.(jpe?g|png|webp|hei[cf]|gif|bmp|dng|avif)$', caseSensitive: false);

/// On Android every chosen picture lies in a folder of its own, under the name and the ending that it had.
final _ofGallery = RegExp(r'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');

/// Every picture in a folder for what is passing, however deep it lies.
Future<List<File>> picturesIn(Directory folder) async => [
  await for (final file in folder.list(recursive: true, followLinks: false))
    if (file is File && (_picture.hasMatch(file.path) || _ofGallery.hasMatch(_nameOf(file.parent)))) file,
];

String _nameOf(Directory folder) =>
    folder.uri.pathSegments.lastWhere((one) => one.isNotEmpty, orElse: () => '');

/// What camera and gallery have left in the folder of this app.
Future<List<File>> originals() async =>
    picturesIn(Platform.isIOS ? Directory.systemTemp : await getTemporaryDirectory());

Future<void> _delete(File original) async {
  try {
    await original.delete();
  } on Object catch (error) {
    debugPrint('The original of a picture could not be deleted: ${error.runtimeType}');
  }
}

/// The tests put a phone of their own here.
PaperPhone paperPhone = const _RealPhone();

class _RealPhone implements PaperPhone {
  const _RealPhone();

  @override
  Future<PaperCamera> open({required bool isFront}) async {
    CameraController? opened;
    try {
      final all = await availableCameras();
      if (all.isEmpty) throw const CameraBroken();
      final wanted = isFront ? CameraLensDirection.front : CameraLensDirection.back;
      opened = CameraController(
        all.firstWhere((one) => one.lensDirection == wanted, orElse: () => all.first),
        ResolutionPreset.veryHigh,
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.jpeg,
      );
      await opened.initialize();
      // The paper is read upright, whichever way the phone thinks that it is held.
      await opened.lockCaptureOrientation(DeviceOrientation.portraitUp);
      try {
        await opened.setFlashMode(FlashMode.off);
      } on CameraException {
        // Many front cameras have none.
      }
      return _RealCamera(opened);
    } on CameraException catch (error) {
      await opened?.dispose();
      debugPrint('The camera did not open: ${error.code}');
      // AccessDenied, AccessDeniedWithoutPrompt, AccessRestricted.
      throw error.code.contains('Access') ? const CameraLocked() : const CameraBroken();
    }
  }

  @override
  Future<Uint8List?> choose() async {
    final file = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      // Where it was taken is nobody's business.
      requestFullMetadata: false,
    );
    return file == null ? null : await readOnce(file);
  }

  @override
  Future<void> openSettings() async {
    try {
      await const MethodChannel('nawaina/work').invokeMethod<void>('settings');
    } on MissingPluginException {
      debugPrint('This phone has no page of settings');
    }
  }

  @override
  Future<void> forgetOriginals() async {
    // The folder of this app alone. On a computer it would be the one of everybody.
    if (!Platform.isAndroid && !Platform.isIOS) return;
    try {
      for (final original in await originals()) {
        await _delete(original);
      }
    } on Object catch (error) {
      debugPrint('The originals of the pictures were not found: ${error.runtimeType}');
    }
  }
}

class _RealCamera implements PaperCamera {
  _RealCamera(this._camera);
  final CameraController _camera;

  @override
  double get shape => 1 / _camera.value.aspectRatio;
  @override
  Widget view() => CameraPreview(_camera);
  @override
  Future<Uint8List> take() async => readOnce(await _camera.takePicture());
  @override
  Future<void> close() => _camera.dispose();
}
