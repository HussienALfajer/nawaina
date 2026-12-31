/// What the phone itself does for a call: it rings, asks for the microphone, and holds the line over which the voices
/// go. The tests put an invented one in its place.
abstract interface class CallPhone {
  /// Whether the person allows the microphone. The phone asks them the first time.
  Future<bool> askForMicrophone();

  /// Where somebody allows it after all.
  Future<void> openSettings();

  /// Somebody calls. It rings until [stopRinging], also behind a dark screen.
  void ring({required String title, required String text});
  void stopRinging();

  /// Connects to the relay at once, while it still rings. No voice goes over it before [CallLine.speak].
  CallLine open(CallSetUp setUp, CallListener listener);
}

/// Set by a test. Otherwise it is the real one.
CallPhone? callPhone;

/// What the server gives each phone for one call, and what stands on the phone while it runs.
class CallSetUp {
  const CallSetUp({
    required this.id,
    required this.urls,
    required this.username,
    required this.password,
    required this.isCaller,
    required this.isLoud,
    required this.title,
    required this.text,
  });
  final String id;

  /// Of the relay, the one that is tried first in front.
  final List<String> urls;
  final String username;
  final String password;

  /// The one who called makes every offer. The other one answers.
  final bool isCaller;

  /// It begins on the loudspeaker, unless there is a headset.
  final bool isLoud;
  final String title;
  final String text;
}

/// How the voice of the other one arrives.
enum CallSound { connecting, clear, weak, gone }

/// Where it comes out.
enum CallWay { ear, loudspeaker, headset }

/// What the line tells the app.
abstract interface class CallListener {
  /// For the other phone, over the server.
  void onSay(int round, String kind, String text);
  void onSound(CallSound sound);
  void onWay(CallWay way);

  /// The person takes an ordinary call. Two at once are not possible.
  void onOrdinaryCall();
}

abstract interface class CallLine {
  /// What the other phone said, over the server.
  void hear(int round, String kind, String text);

  /// Opens the microphone. From now on the other one hears this phone.
  void speak();
  void mute({required bool isMuted});
  void setLoud({required bool isLoud});

  /// It rings on the other phone, and the caller hears that.
  void ringBack({required bool isRinging});
  void close();
}
