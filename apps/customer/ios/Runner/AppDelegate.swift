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
    let location = FlutterMethodChannel(name: "nawaina/location", binaryMessenger: messenger)
    whereabouts.channel = location
    location
      .setMethodCallHandler { [whereabouts] call, result in
        switch call.method {
        case "find": whereabouts.find(result)
        // The blue mark of iOS stands above every page meanwhile. It has no words of its own.
        case "follow":
          whereabouts.follow()
          result(nil)
        case "unfollow":
          whereabouts.unfollow()
          result(nil)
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
        case "share":
          // The person chooses who gets it, in the list of the phone.
          let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
          var page = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }?.rootViewController
          while let above = page?.presentedViewController { page = above }
          guard let text = call.arguments as? String, let page = page else {
            return result(FlutterError(code: "nobody", message: nil, details: nil))
          }
          let list = UIActivityViewController(activityItems: [text], applicationActivities: nil)
          // An iPad shows it beside something.
          list.popoverPresentationController?.sourceView = page.view
          list.popoverPresentationController?.sourceRect = CGRect(
            x: page.view.bounds.midX, y: page.view.bounds.maxY, width: 0, height: 0)
          page.present(list, animated: true)
          result(nil)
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
