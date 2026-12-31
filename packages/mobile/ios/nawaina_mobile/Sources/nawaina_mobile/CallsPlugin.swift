import AVFoundation
import AudioToolbox
import CallKit
import Flutter
import UIKit

/// What a call needs from the phone itself, for both apps, as `CallsPlugin.kt` of Android. The other half is
/// `real_phone.dart`. The calling screen of iOS comes with M1.6: until then it rings in the open app alone.
public class CallsPlugin: NSObject, FlutterPlugin, CXCallObserverDelegate {
  private let channel: FlutterMethodChannel
  private let session = AVAudioSession.sharedInstance()
  private let calls = CXCallObserver()
  private var player: AVAudioPlayer?
  private var shaking: Timer?
  private var isOn = false
  private var beganLoud = false
  private var isLoud = false
  private var hadHeadset = false

  public static func register(with registrar: FlutterPluginRegistrar) {
    let channel = FlutterMethodChannel(name: "nawaina/calls", binaryMessenger: registrar.messenger())
    registrar.addMethodCallDelegate(CallsPlugin(channel), channel: channel)
  }

  private init(_ channel: FlutterMethodChannel) {
    self.channel = channel
    super.init()
    calls.setDelegate(self, queue: nil)
    NotificationCenter.default.addObserver(
      self, selector: #selector(wayChanged), name: AVAudioSession.routeChangeNotification, object: nil)
  }

  public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    let words = call.arguments as? [String: Any]
    switch call.method {
    case "askForMicrophone":
      session.requestRecordPermission { isAllowed in DispatchQueue.main.async { result(isAllowed) } }
      return
    case "mayHear":
      result(session.recordPermission == .granted)
      return
    case "openSettings":
      if let page = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(page) }
    case "ring": ring()
    case "stopRinging": stopRinging()
    case "begin": begin(isLoud: words?["isLoud"] as? Bool ?? false)
    case "setLoud":
      isLoud = words?["isLoud"] as? Bool ?? false
      lead()
    case "ringBack":
      play(words?["isRinging"] as? Bool == true ? Self.tone(on: 1, off: 4, loud: 0.15) : nil)
    case "end": end()
    default: return result(FlutterMethodNotImplemented)
    }
    result(nil)
  }

  // MARK: ringing

  private func ring() {
    stopRinging()
    // Quiet on a phone whose switch says so. It still shakes.
    try? session.setCategory(.soloAmbient)
    try? session.setActive(true)
    play(Self.tone(on: 1, off: 1.5, loud: 0.8))
    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    shaking = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: true) { _ in
      AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    }
  }

  private func stopRinging() {
    shaking?.invalidate()
    shaking = nil
    play(nil)
  }

  private func play(_ sound: Data?) {
    player?.stop()
    player = nil
    guard let sound = sound else { return }
    player = try? AVAudioPlayer(data: sound)
    player?.numberOfLoops = -1
    player?.play()
  }

  /// The two notes of a telephone that rings, as a file in the memory. iOS lends its own to nobody.
  private static func tone(on: Double, off: Double, loud: Double) -> Data {
    let rate = 16_000.0
    let count = Int((on + off) * rate)
    var samples = Data(capacity: count * 2)
    for index in 0..<count {
      let at = Double(index) / rate
      // Begins and ends softly, or it cracks.
      let edge = min(1, max(0, min(at, on - at)) * 50)
      let wave = (sin(2 * .pi * 440 * at) + sin(2 * .pi * 480 * at)) / 2
      let value = Int16(at < on ? wave * edge * loud * Double(Int16.max) : 0)
      withUnsafeBytes(of: value.littleEndian) { samples.append(contentsOf: $0) }
    }
    var file = Data()
    func put(_ text: String) { file.append(contentsOf: text.utf8) }
    func put(_ number: UInt32) { withUnsafeBytes(of: number.littleEndian) { file.append(contentsOf: $0) } }
    func put(_ number: UInt16) { withUnsafeBytes(of: number.littleEndian) { file.append(contentsOf: $0) } }
    put("RIFF")
    put(UInt32(36 + samples.count))
    put("WAVEfmt ")
    put(UInt32(16))
    put(UInt16(1))
    put(UInt16(1))
    put(UInt32(rate))
    put(UInt32(rate) * 2)
    put(UInt16(2))
    put(UInt16(16))
    put("data")
    put(UInt32(samples.count))
    file.append(samples)
    return file
  }

  // MARK: where the voice comes out

  private func begin(isLoud: Bool) {
    guard !isOn else { return }
    isOn = true
    beganLoud = isLoud
    try? session.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth])
    try? session.setActive(true)
    hadHeadset = hasHeadset
    self.isLoud = isLoud && !hadHeadset
    UIDevice.current.isProximityMonitoringEnabled = !self.isLoud && !hadHeadset
    lead()
  }

  private func end() {
    play(nil)
    guard isOn else { return }
    isOn = false
    UIDevice.current.isProximityMonitoringEnabled = false
    try? session.overrideOutputAudioPort(.none)
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
  }

  private var hasHeadset: Bool {
    let ways: [AVAudioSession.Port] = [.bluetoothHFP, .bluetoothLE, .headsetMic, .usbAudio, .carAudio]
    return (session.availableInputs ?? []).contains { ways.contains($0.portType) }
      || session.currentRoute.outputs.contains { $0.portType == .headphones }
  }

  private var isAtLoudspeaker: Bool {
    session.currentRoute.outputs.contains { $0.portType == .builtInSpeaker }
  }

  private func lead() {
    guard isOn else { return }
    if isLoud != isAtLoudspeaker { try? session.overrideOutputAudioPort(isLoud ? .speaker : .none) }
    let way = isLoud ? "loudspeaker" : hasHeadset ? "headset" : "ear"
    // Dark at the ear, so that the cheek presses nothing.
    UIDevice.current.isProximityMonitoringEnabled = way == "ear"
    channel.invokeMethod("way", arguments: way)
  }

  /// A headset came or went, or the package of the voices has set the way anew.
  @objc private func wayChanged() {
    DispatchQueue.main.async { [self] in
      guard isOn else { return }
      let has = hasHeadset
      // One that is put on takes the voice, and with it gone the call is as it began.
      if has != hadHeadset { isLoud = !has && beganLoud }
      let isOther = has != hadHeadset || isLoud != isAtLoudspeaker
      hadHeadset = has
      if isOther { lead() }
    }
  }

  /// The person takes an ordinary call. One that only rings leaves them the choice.
  public func callObserver(_ observer: CXCallObserver, callChanged call: CXCall) {
    if isOn, call.hasConnected, !call.hasEnded { channel.invokeMethod("ordinaryCall", arguments: nil) }
  }
}
