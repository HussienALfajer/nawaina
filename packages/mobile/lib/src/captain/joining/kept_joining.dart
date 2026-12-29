import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Joining;
import 'package:path_provider/path_provider.dart';

import '../../personal_shelf.dart';
import 'paper_phone.dart';
import 'papers.dart';

/// One side of a paper that has not arrived yet. Its key was made when it was taken, so that sending it twice does
/// its work once (INV-11), and it is the name of its file.
class WaitingPicture {
  const WaitingPicture({required this.kind, required this.part, required this.key, required this.car});

  factory WaitingPicture.fromJson(Map<String, dynamic> json) => WaitingPicture(
    kind: PaperKind.values.byName(json['kind'] as String),
    part: json['part'] as int,
    key: json['key'] as String,
    car: json['car'] as String?,
  );

  final PaperKind kind;

  /// From 1.
  final int part;
  final String key;

  /// The car that it belongs to, as [carMark] writes it. Null for what belongs to the person.
  final String? car;

  Map<String, dynamic> toJson() => {'kind': kind.name, 'part': part, 'key': key, 'car': car};
}

/// Which car it is, for the papers of one: another plate, type or owner is another car. Like `plate_key` on the server
/// it does not care for spaces, dashes and the kind of the digits.
String? carMark(Joining? joining) => switch (joining?.car) {
  null => null,
  final car => '${car.type.toJson()} ${car.isOwn} ${_plateKey(car.plate)}',
};

String _plateKey(String plate) => plate
    .replaceAllMapped(RegExp('[\u0660-\u0669\u06f0-\u06f9]'), (digit) => '${digit[0]!.codeUnitAt(0) & 0xf}')
    .replaceAll(RegExp(r'[\s\u00a0\u0640-]'), '')
    .toUpperCase();

/// What the phone still has of an application: how it looked last, and the pictures that wait. The pictures lie as
/// files in the private folder of the app, in no backup, and nowhere else (INV-12).
class KeptJoining {
  KeptJoining(this._shelf);

  final PersonalShelf _shelf;

  Joining? joining;
  List<WaitingPicture> waiting = const [];

  /// The answer about the criminal record that has not arrived yet.
  ({bool isGiven, String key})? consent;

  static const name = 'nawaina-joining';

  void read(dynamic json) {
    final kept = json as Map<String, dynamic>;
    final answer = kept['consent'] as Map<String, dynamic>?;
    joining = kept['joining'] == null ? null : Joining.fromJson(kept['joining'] as Map<String, dynamic>);
    consent = answer == null ? null : (isGiven: answer['isGiven'] as bool, key: answer['key'] as String);
    waiting = [
      for (final one in kept['waiting'] as List) WaitingPicture.fromJson(one as Map<String, dynamic>),
    ];
  }

  Future<void> keep() => _shelf.write(name, {
    'joining': joining?.toJson(),
    'consent': consent == null ? null : {'isGiven': consent!.isGiven, 'key': consent!.key},
    'waiting': [for (final one in waiting) one.toJson()],
  });

  // --- the files

  bool _isOver = false;

  static Future<Directory> _folder() async =>
      Directory('${(await getApplicationSupportDirectory()).path}/papers');

  static File _file(Directory folder, WaitingPicture picture) => File('${folder.path}/${picture.key}.jpg');

  /// The file first, then the list, and only then goes the one that it replaces: whenever the phone dies in between,
  /// nothing that was photographed is lost. Throws where the phone has no room.
  Future<void> add(WaitingPicture picture, Uint8List bytes) async {
    final folder = await _folder();
    if (!folder.existsSync()) {
      await folder.create(recursive: true);
      await _keepOutOfBackups(folder);
    }
    final file = _file(folder, picture);
    await file.writeAsBytes(bytes, flush: true);
    if (_isOver) {
      await file.delete();
      return;
    }
    final before = waiting.where((one) => one.kind == picture.kind && one.part == picture.part).toList();
    waiting = [
      for (final one in waiting)
        if (!before.contains(one)) one,
      picture,
    ];
    await keep();
    await _delete(before);
  }

  /// Null when the file is gone, or cannot be read.
  Future<Uint8List?> open(WaitingPicture picture) async {
    try {
      return await _file(await _folder(), picture).readAsBytes();
    } on Object catch (error) {
      debugPrint('A picture that waits could not be read: ${error.runtimeType}');
      return null;
    }
  }

  Future<void> drop(Iterable<WaitingPicture> pictures) async {
    final gone = pictures.toList();
    if (gone.isEmpty) return;
    waiting = [
      for (final one in waiting)
        if (!gone.contains(one)) one,
    ];
    await keep();
    await _delete(gone);
  }

  Future<void> _delete(List<WaitingPicture> pictures) async {
    for (final picture in pictures) {
      try {
        await _file(await _folder(), picture).delete();
      } on Object catch (error) {
        debugPrint('A picture could not be deleted: ${error.runtimeType}');
      }
    }
  }

  /// Files that no list knows: the app was ended between two steps.
  Future<void> tidy() async {
    unawaited(paperPhone.forgetOriginals());
    try {
      final folder = await _folder();
      if (_isOver || !folder.existsSync()) return;
      final known = {for (final one in waiting) _file(folder, one).path};
      await for (final file in folder.list()) {
        // One that was taken since the list was read is not a stranger.
        final isKnown = known.contains(file.path) || waiting.any((one) => file.path.contains(one.key));
        if (!isKnown) await file.delete();
      }
    } on Object catch (error) {
      debugPrint('The folder of the papers could not be tidied: ${error.runtimeType}');
    }
  }

  /// The application is over, or became a captain's. Nothing of it stays.
  Future<void> clear() async {
    joining = null;
    consent = null;
    waiting = const [];
    await _shelf.write(name, null);
    await wipe();
  }

  /// The person left. What was still being written goes too.
  void end() {
    _isOver = true;
    unawaited(wipe());
  }

  static Future<void> wipe() async {
    unawaited(paperPhone.forgetOriginals());
    try {
      final folder = await _folder();
      if (!folder.existsSync()) return;
      // What lies there now, and nothing that the next person takes.
      for (final file in folder.listSync()) {
        await file.delete();
      }
    } on Object catch (error) {
      debugPrint('The folder of the papers could not be emptied: ${error.runtimeType}');
    }
  }

  /// Android leaves everything of this app out. An iPhone has to be told for each folder.
  static Future<void> _keepOutOfBackups(Directory folder) async {
    if (defaultTargetPlatform != TargetPlatform.iOS) return;
    try {
      await const MethodChannel('nawaina/work').invokeMethod<void>('keepOutOfBackups', folder.path);
    } on Object catch (error) {
      debugPrint('The folder of the papers may be in a backup: ${error.runtimeType}');
    }
  }
}
