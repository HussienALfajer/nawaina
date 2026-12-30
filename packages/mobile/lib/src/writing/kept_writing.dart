import '../personal_shelf.dart';

/// Why something that somebody wrote is not with the server.
enum UnsentState {
  /// It leaves as soon as it can.
  waits,

  /// The conversation was closed before it arrived.
  late,

  /// The server does not take it. Only a new try changes that.
  failed,
}

/// Something that somebody wrote and that has no number yet. Its key goes with it until it is answered (INV-11).
class Unsent {
  const Unsent({required this.key, required this.text, required this.at, this.state = UnsentState.waits});

  factory Unsent.read(Map<String, dynamic> json) => Unsent(
    key: json['key'] as String,
    text: json['text'] as String,
    at: DateTime.parse(json['at'] as String),
    state: UnsentState.values.byName(json['state'] as String),
  );

  final String key;
  final String text;
  final DateTime at;
  final UnsentState state;

  Unsent but({String? key, UnsentState? state}) =>
      Unsent(key: key ?? this.key, text: text, at: at, state: state ?? this.state);

  Map<String, dynamic> toJson() => {
    'key': key,
    'text': text,
    'at': at.toUtc().toIso8601String(),
    'state': state.name,
  };
}

/// What was written on this phone, as it lies on it: a message that waits outlives the app. What others wrote is not
/// kept, because the server erases it by time and could not erase it here.
class KeptWriting {
  KeptWriting(this._shelf);
  final PersonalShelf _shelf;

  static const name = 'nawaina-writing';

  /// The conversation that the first part belongs to. What waits for one captain is never sent to the next.
  String? chatId;
  List<Unsent> toRide = const [];

  /// The last message of that conversation that was read here.
  int read = 0;
  List<Unsent> toTeam = const [];

  void take(dynamic json) {
    final its = json as Map<String, dynamic>;
    chatId = its['chatId'] as String?;
    toRide = _list(its['toRide']);
    read = its['read'] as int;
    toTeam = _list(its['toTeam']);
  }

  static List<Unsent> _list(Object? json) => [
    for (final one in json! as List) Unsent.read(one as Map<String, dynamic>),
  ];

  Future<void> keep() => _shelf.write(
    name,
    chatId == null && toTeam.isEmpty
        ? null
        : {
            ...{'chatId': chatId, 'read': read},
            'toRide': [for (final one in toRide) one.toJson()],
            'toTeam': [for (final one in toTeam) one.toJson()],
          },
  );
}
