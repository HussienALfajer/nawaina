import 'package:camera/camera.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:image_picker/image_picker.dart';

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
    return file?.readAsBytes();
  }

  @override
  Future<void> openSettings() async {
    try {
      await const MethodChannel('nawaina/work').invokeMethod<void>('settings');
    } on MissingPluginException {
      debugPrint('This phone has no page of settings');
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
  Future<Uint8List> take() async => (await _camera.takePicture()).readAsBytes();
  @override
  Future<void> close() => _camera.dispose();
}
