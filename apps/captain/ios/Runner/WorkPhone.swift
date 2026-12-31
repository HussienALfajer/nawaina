import AudioToolbox
import CoreLocation
import Flutter
import UIKit
import UserNotifications

/// What an iPhone does for a captain at work, as `WorkPhone.kt` of Android. The place in the background is what
/// keeps the app and its connection awake. An app that iOS or the captain has ended does not ring: that needs
/// messages through Apple (M1.6).
class WorkPhone: NSObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
  private let manager = CLLocationManager()
  private let messages = UNUserNotificationCenter.current()
  private let voice = Voice()
  private var channel: FlutterMethodChannel?

  /// Answered when the person is back from the question or from the settings.
  private var waiting: FlutterResult?
  private var isInSettings = false
  private var isWorking = false
  private var end: DispatchWorkItem?

  private static let order = "order"

  func attach(_ messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "nawaina/work", binaryMessenger: messenger)
    channel.setMethodCallHandler { [weak self] call, result in self?.answer(call, result) }
    self.channel = channel
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    manager.pausesLocationUpdatesAutomatically = false
    messages.delegate = self
    NotificationCenter.default.addObserver(
      self, selector: #selector(onScreen), name: UIApplication.didBecomeActiveNotification, object: nil)
  }

  private func answer(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    let words = call.arguments as? [String: Any] ?? [:]
    switch call.method {
    case "check": return check(result)
    case "ask": return ask(call.arguments as? String ?? "", result)
    // Without the place nothing keeps an iPhone awake. What waits goes when the app is open again.
    case "start": words["follows"] as? Bool ?? true ? start() : stop()
    // The blue mark of iOS stands above every page while the place is followed. It has no words of its own.
    case "tell": break
    case "stop":
      stop()
      voice.hush()
    case "drive":
      let isDriving = call.arguments as? Bool ?? false
      UIApplication.shared.isIdleTimerDisabled = isDriving
      manager.desiredAccuracy =
        isDriving ? kCLLocationAccuracyBestForNavigation : kCLLocationAccuracyNearestTenMeters
    case "ring":
      ring(
        title: words["title"] as? String ?? "", lines: words["lines"] as? [String] ?? [],
        left: words["left"] as? Int ?? 0, isLoud: words["isLoud"] as? Bool ?? true)
    case "quiet": quiet()
    case "say": voice.say(words["files"] as? [String] ?? [])
    case "hush": voice.hush()
    case "settings": openSettings()
    case "keepOutOfBackups": keepOutOfBackups(call.arguments as? String ?? "")
    default: return result(FlutterMethodNotImplemented)
    }
    result(nil)
  }

  // --- what is allowed

  private func check(_ result: @escaping FlutterResult) {
    messages.getNotificationSettings { settings in
      DispatchQueue.main.async {
        result([
          "location": self.location(), "notifications": settings.authorizationStatus == .authorized,
          // iOS has no switch that ends an app which follows the place.
          "battery": true,
        ])
      }
    }
  }

  private func location() -> String {
    switch manager.authorizationStatus {
    // An iPhone with its location off answers the same as one where it was refused.
    case .authorizedAlways: return manager.accuracyAuthorization == .fullAccuracy ? "always" : "refused"
    case .authorizedWhenInUse: return manager.accuracyAuthorization == .fullAccuracy ? "using" : "refused"
    default: return "refused"
    }
  }

  private func ask(_ what: String, _ result: @escaping FlutterResult) {
    // Whoever asked before is answered with what holds now.
    done()
    waiting = result
    if what == "location" {
      switch manager.authorizationStatus {
      // The answer comes to `locationManagerDidChangeAuthorization`.
      case .notDetermined: manager.requestAlwaysAuthorization()
      default: openSettings()
      }
    } else {
      messages.getNotificationSettings { settings in
        DispatchQueue.main.async {
          guard settings.authorizationStatus == .notDetermined else { return self.openSettings() }
          self.messages.requestAuthorization(options: [.alert, .sound]) { _, _ in
            DispatchQueue.main.async { self.done() }
          }
        }
      }
    }
  }

  /// The pictures of papers that wait for the internet belong to this phone alone (INV-12).
  private func keepOutOfBackups(_ path: String) {
    var folder = URL(fileURLWithPath: path, isDirectory: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? folder.setResourceValues(values)
  }

  private func openSettings() {
    guard let page = URL(string: UIApplication.openSettingsURLString) else { return done() }
    isInSettings = true
    UIApplication.shared.open(page)
  }

  private func done() {
    isInSettings = false
    guard let result = waiting else { return }
    waiting = nil
    check(result)
  }

  @objc private func onScreen() {
    if isInSettings { done() }
    changed()
  }

  private func changed() {
    channel?.invokeMethod("changed", arguments: nil)
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard manager.authorizationStatus != .notDetermined else { return }
    if isWorking { start() }
    done()
    changed()
  }

  // --- where the car is

  private func start() {
    isWorking = true
    guard location() == "always" || location() == "using" else { return }
    manager.allowsBackgroundLocationUpdates = true
    manager.showsBackgroundLocationIndicator = true
    manager.startUpdatingLocation()
  }

  private func stop() {
    isWorking = false
    manager.stopUpdatingLocation()
    manager.allowsBackgroundLocationUpdates = false
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let found = locations.last, found.horizontalAccuracy >= 0 else { return }
    channel?.invokeMethod(
      "position",
      arguments: [
        "longitude": found.coordinate.longitude, "latitude": found.coordinate.latitude,
        "accuracy": found.horizontalAccuracy,
        "age": Int(max(0, -found.timestamp.timeIntervalSinceNow) * 1000),
        "isFaked": found.sourceInformation?.isSimulatedBySoftware ?? false,
      ])
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // It goes on looking. A refusal comes to `locationManagerDidChangeAuthorization`.
  }

  // --- an order

  private func ring(title: String, lines: [String], left: Int, isLoud: Bool) {
    quiet()
    guard left > 0 else { return }
    let message = UNMutableNotificationContent()
    message.title = title
    message.body = lines.joined(separator: "\n")
    // Holds eight rounds of the sound, about 14 seconds. Without a sound iOS only shows it, so it also shakes.
    if isLoud { message.sound = UNNotificationSound(named: UNNotificationSoundName("order.wav")) }
    messages.add(UNNotificationRequest(identifier: Self.order, content: message, trigger: nil))
    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    let end = DispatchWorkItem { [weak self] in self?.quiet() }
    self.end = end
    DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(left), execute: end)
  }

  private func quiet() {
    end?.cancel()
    end = nil
    messages.removeDeliveredNotifications(withIdentifiers: [Self.order])
    messages.removePendingNotificationRequests(withIdentifiers: [Self.order])
  }

  /// With the app open the page itself shows the order, and only the sound is missing.
  func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.sound])
  }
}
