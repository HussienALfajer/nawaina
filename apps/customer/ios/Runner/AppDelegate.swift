import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private let whereabouts = Whereabouts()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let messenger = engineBridge.applicationRegistrar.messenger()
    FlutterMethodChannel(name: "nawaina/location", binaryMessenger: messenger)
      .setMethodCallHandler { [whereabouts] call, result in
        switch call.method {
        case "find": whereabouts.find(result)
        case "openSettings":
          whereabouts.openSettings()
          result(nil)
        default: result(FlutterMethodNotImplemented)
        }
      }
    FlutterMethodChannel(name: "nawaina/phone", binaryMessenger: messenger)
      .setMethodCallHandler { call, result in
        switch call.method {
        case "dial":
          guard let number = call.arguments as? String, let page = URL(string: "tel:\(number)") else {
            return result(FlutterError(code: "no_phone", message: nil, details: nil))
          }
          UIApplication.shared.open(page) { isOpen in
            result(isOpen ? nil : FlutterError(code: "no_phone", message: nil, details: nil))
          }
        case "version":
          result(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString"))
        default: result(FlutterMethodNotImplemented)
        }
      }
  }
}
