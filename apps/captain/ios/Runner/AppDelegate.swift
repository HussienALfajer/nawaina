import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private let work = WorkPhone()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let messenger = engineBridge.applicationRegistrar.messenger()
    work.attach(messenger)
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
        // iOS gives it to our apps alone, and a new one after they were all deleted.
        case "id":
          result(UIDevice.current.identifierForVendor?.uuidString)
        case "version":
          result(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString"))
        default: result(FlutterMethodNotImplemented)
        }
      }
  }
}
