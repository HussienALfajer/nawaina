import '../../personal_shelf.dart';
import '../joining/kept_pictures.dart';

/// The pictures of newer papers, of another car and of a new portrait that wait on this phone.
class KeptWorking extends KeptPictures {
  KeptWorking(this._shelf) : super(KeptPictures.newer);

  final PersonalShelf _shelf;
  static const name = 'nawaina-newer';

  void read(dynamic json) =>
      waiting = [for (final one in json as List) WaitingPicture.fromJson(one as Map<String, dynamic>)];

  @override
  Future<void> keep() =>
      _shelf.write(name, waiting.isEmpty ? null : [for (final one in waiting) one.toJson()]);
}
