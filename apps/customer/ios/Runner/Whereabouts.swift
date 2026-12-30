import CoreLocation
import Flutter
import UIKit

/// Where the phone is, from iOS itself, as in `Whereabouts.kt` of Android.
class Whereabouts: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()

  /// Everybody who asked while one search was going on.
  private var waiting: [FlutterResult] = []
  private var best: CLLocation?
  private var end: DispatchWorkItem?

  /// Hears every place as long as a call for help is open.
  var channel: FlutterMethodChannel?
  private var isFollowing = false

  /// Close enough for a captain to find somebody.
  private static let goodMetres = 40.0
  private static let longestSeconds = 8.0

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
  }

  func find(_ result: @escaping FlutterResult) {
    waiting.append(result)
    if waiting.count > 1 { return }
    look()
  }

  /// Also behind the dialler, until `unfollow` (S-023). Without the permission nothing begins, and it is called again
  /// once the person has given it.
  func follow() {
    isFollowing = true
    guard [.authorizedAlways, .authorizedWhenInUse].contains(manager.authorizationStatus) else { return }
    manager.allowsBackgroundLocationUpdates = true
    manager.showsBackgroundLocationIndicator = true
    manager.pausesLocationUpdatesAutomatically = false
    manager.startUpdatingLocation()
  }

  func unfollow() {
    isFollowing = false
    manager.stopUpdatingLocation()
    manager.allowsBackgroundLocationUpdates = false
  }

  func openSettings() {
    if let page = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(page) }
  }

  private func look() {
    switch manager.authorizationStatus {
    case .notDetermined:
      // The answer comes to `locationManagerDidChangeAuthorization`.
      manager.requestWhenInUseAuthorization()
    case .authorizedAlways, .authorizedWhenInUse:
      best = nil
      if let last = manager.location, -last.timestamp.timeIntervalSinceNow < 60 { best = last }
      if let found = best, found.horizontalAccuracy <= Self.goodMetres { return answer() }
      manager.startUpdatingLocation()
      let end = DispatchWorkItem { [weak self] in self?.answer() }
      self.end = end
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.longestSeconds, execute: end)
    default:
      say(["state": "refused"])
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if !waiting.isEmpty && manager.authorizationStatus != .notDetermined && end == nil { look() }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let found = locations.last, found.horizontalAccuracy >= 0 else { return }
    if isFollowing {
      channel?.invokeMethod(
        "position",
        arguments: [
          "longitude": found.coordinate.longitude, "latitude": found.coordinate.latitude,
          "accuracy": found.horizontalAccuracy,
          "age": Int(max(0, -found.timestamp.timeIntervalSinceNow) * 1000),
        ])
    }
    guard !waiting.isEmpty else { return }
    if best == nil || found.horizontalAccuracy <= best!.horizontalAccuracy { best = found }
    if found.horizontalAccuracy <= Self.goodMetres { answer() }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // It goes on looking after everything but a refusal, and the time limit ends it.
    if (error as? CLError)?.code == .denied { answer() }
  }

  private func answer() {
    end?.cancel()
    end = nil
    if !isFollowing { manager.stopUpdatingLocation() }
    if let found = best {
      say([
        "state": "on", "longitude": found.coordinate.longitude, "latitude": found.coordinate.latitude,
        "accuracy": found.horizontalAccuracy,
      ])
    } else {
      say(["state": "off"])
    }
  }

  private func say(_ what: [String: Any]) {
    let all = waiting
    waiting = []
    all.forEach { $0(what) }
  }
}
