import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api.dart';

/// The map package of the governorate (ADR-0004). It is loaded once, in the background and in pieces, and then
/// the map works without internet.
abstract final class MapFile {
  /// Where it lies. Null until the phone has it: then the map shows the way without streets.
  static final path = ValueNotifier<String?>(null);
  static const _mark = 'nawaina-map';
  static bool _isLoading = false;
  static bool _isFresh = false;

  /// Finds the one that the phone has, and asks once whether there is a newer one.
  static Future<void> load(http.Client client) async {
    if (_isLoading || _isFresh) return;
    _isLoading = true;
    try {
      final folder = Directory('${(await getApplicationSupportDirectory()).path}/map');
      await folder.create(recursive: true);
      final open = await SharedPreferences.getInstance();
      final mark = open.getString(_mark);
      final has = mark == null ? null : File('${folder.path}/${_nameOf(mark)}');
      final isThere = has != null && has.existsSync();
      if (isThere) path.value = has.path;
      final newMark = await _fetch(client, folder, isThere ? mark : null);
      _isFresh = true;
      if (newMark == null) return;
      path.value = '${folder.path}/${_nameOf(newMark)}';
      await open.setString(_mark, newMark);
      // The one before it. A map that shows it now has it open, so nothing breaks.
      if (isThere && has.path != path.value) await has.delete();
    } on Object catch (error) {
      // Asked for again when the app comes back.
      debugPrint('The map could not be loaded: ${error.runtimeType}');
    } finally {
      _isLoading = false;
    }
  }

  static String _nameOf(String mark) => '${mark.replaceAll(RegExp('[^A-Za-z0-9]'), '')}.pmtiles';

  /// Null when the phone has the newest one already.
  static Future<String?> _fetch(http.Client client, Directory folder, String? mark) async {
    final part = File('${folder.path}/part');
    final partMark = File('${folder.path}/part.mark');
    final request = http.Request('GET', Uri.parse('$apiUrl/v1/map.pmtiles'));
    var begun = 0;
    if (part.existsSync() && partMark.existsSync()) {
      // Goes on where the connection was lost, if it is still the same map.
      begun = part.lengthSync();
      request.headers.addAll({'Range': 'bytes=$begun-', 'If-Range': partMark.readAsStringSync()});
    } else if (mark != null) {
      request.headers['If-None-Match'] = mark;
    }
    final answer = await client.send(request).timeout(giveUpAfter);
    final newMark = answer.headers['etag'];
    if (answer.statusCode == 304 || newMark == null || ![200, 206].contains(answer.statusCode)) {
      await answer.stream.listen(null).cancel();
      if (answer.statusCode == 304) return null;
      if (begun > 0) await part.delete();
      throw http.ClientException('HTTP ${answer.statusCode}');
    }
    final goesOn = answer.statusCode == 206;
    partMark.writeAsStringSync(newMark);
    final out = part.openWrite(mode: goesOn ? FileMode.append : FileMode.write);
    try {
      await out.addStream(answer.stream.timeout(const Duration(seconds: 30)));
    } finally {
      await out.close();
    }
    final whole = (goesOn ? begun : 0) + (answer.contentLength ?? 0);
    if (answer.contentLength != null && part.lengthSync() != whole) {
      throw const HttpException('The map is not complete');
    }
    await part.rename('${folder.path}/${_nameOf(newMark)}');
    await partMark.delete();
    return newMark;
  }
}
