import 'papers.dart';

/// How a paper stands for the person: what the server has and what still waits on this phone, seen together.
enum PaperLook { missing, begun, sending, waits, failed, arrived, accepted, sentBack, toBring }

class PaperNow {
  const PaperNow(this.kind, this.look, {required this.lacks, this.reason, this.isUnderway = false});

  /// [state] is the one of the contract, and [here] the pictures that wait on this phone.
  factory PaperNow.of(
    PaperKind kind, {
    required int pictures,
    required List<int> arrived,
    required String state,
    required String? reason,
    required Set<int> here,
    required bool hasFailed,
    required bool isOffline,
    required bool isSent,
  }) {
    // A picture for a paper that was sent back, or that has ended, begins it anew.
    final isOpen = state == 'arriving' || state == 'sent';
    final lacks = [
      for (var part = 1; part <= pictures; part += 1)
        if (!here.contains(part) && !(isOpen && arrived.contains(part))) part,
    ];
    if (here.isEmpty) {
      return PaperNow(
        kind,
        switch (state) {
          'sent' => PaperLook.arrived,
          'accepted' => PaperLook.accepted,
          'sentBack' => PaperLook.sentBack,
          'toBring' => PaperLook.toBring,
          'arriving' => PaperLook.begun,
          _ => PaperLook.missing,
        },
        lacks: state == 'sent' || state == 'accepted' ? const [] : lacks,
        reason: reason,
      );
    }
    return PaperNow(
      kind,
      hasFailed
          ? PaperLook.failed
          : lacks.isNotEmpty && state != 'sent'
          ? PaperLook.begun
          : isOffline
          ? PaperLook.waits
          : PaperLook.sending,
      lacks: lacks,
      reason: reason,
      isUnderway: isSent && lacks.isEmpty,
    );
  }

  final PaperKind kind;
  final PaperLook look;

  /// The pictures that nobody has taken yet, from 1.
  final List<int> lacks;

  /// Why it was sent back.
  final String? reason;

  /// It was sent back, and all of the new pictures are on this phone.
  final bool isUnderway;

  /// Nothing of it has reached the office as a whole.
  bool get isUntouched => look == PaperLook.missing || look == PaperLook.begun;

  /// Nobody has to do anything about it now.
  bool get isReady => switch (look) {
    PaperLook.missing || PaperLook.begun || PaperLook.failed || PaperLook.sentBack => false,
    _ => true,
  };
}
