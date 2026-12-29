import AVFoundation
import CallKit
import Flutter

/// Speaks the recorded sentences of the way, which come with the app, as `Voice.kt` of Android. Other sound gets lower
/// for as long as it speaks, and during a call it says nothing.
class Voice: NSObject, AVAudioPlayerDelegate {
  private let calls = CXCallObserver()
  private let session = AVAudioSession.sharedInstance()
  private var player: AVAudioPlayer?
  private var waiting: [String] = []

  override init() {
    super.init()
    NotificationCenter.default.addObserver(
      self, selector: #selector(interrupted), name: AVAudioSession.interruptionNotification, object: nil)
  }

  /// What is being said ends its word. What still waited is old by now.
  func say(_ files: [String]) {
    waiting = []
    guard !isInCall else { return hush() }
    waiting = files
    if player == nil { next() }
  }

  func hush() {
    waiting = []
    guard player != nil else { return }
    player?.delegate = nil
    player?.stop()
    player = nil
    giveBack()
  }

  private var isInCall: Bool { calls.calls.contains { !$0.hasEnded } }

  private func next() {
    let wasSpeaking = player != nil
    player = nil
    guard !waiting.isEmpty, !isInCall else {
      waiting = []
      if wasSpeaking { giveBack() }
      return
    }
    let file = waiting.removeFirst()
    do {
      let key = FlutterDartProject.lookupKey(forAsset: file)
      guard let place = Bundle.main.url(forResource: key, withExtension: nil) else { throw CocoaError(.fileNoSuchFile) }
      try session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
      try session.setActive(true)
      let made = try AVAudioPlayer(contentsOf: place)
      made.delegate = self
      player = made
      made.play()
    } catch {
      // A sentence that cannot be read is left out. The bar says it too.
      waiting = []
      player = nil
      giveBack()
    }
  }

  private func giveBack() {
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
  }

  @objc private func interrupted(_ message: Notification) {
    guard let raw = message.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
      AVAudioSession.InterruptionType(rawValue: raw) == .began
    else { return }
    DispatchQueue.main.async { self.hush() }
  }

  func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) { next() }
  func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) { next() }
}
