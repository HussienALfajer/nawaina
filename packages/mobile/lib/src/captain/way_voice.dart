/// Recorded sentences for the way, one file for each part of a sentence.
class WayVoice {
  const WayVoice({required this.folder, required this.parts});

  /// Below the assets of this package.
  final String folder;

  /// The names of the files that are there, without their ending.
  final Set<String> parts;
}

/// The owner has chosen none yet (D-053). Without one nothing speaks, and no page speaks of it.
WayVoice? chosenVoice;
