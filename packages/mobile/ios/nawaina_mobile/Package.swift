// swift-tools-version: 5.9
// What a call needs from iOS itself, for both apps.
import PackageDescription

let package = Package(
  name: "nawaina_mobile",
  platforms: [.iOS("15.5")],
  products: [.library(name: "nawaina-mobile", targets: ["nawaina_mobile"])],
  dependencies: [.package(name: "FlutterFramework", path: "../FlutterFramework")],
  targets: [
    .target(
      name: "nawaina_mobile",
      dependencies: [.product(name: "FlutterFramework", package: "FlutterFramework")]
    )
  ]
)
