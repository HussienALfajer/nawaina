package com.nawaina.customer

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val whereabouts by lazy { Whereabouts(this) }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        MethodChannel(messenger, "nawaina/location").setMethodCallHandler { call, result ->
            when (call.method) {
                "find" -> whereabouts.find(result)
                "openSettings" -> {
                    whereabouts.openSettings()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
        MethodChannel(messenger, "nawaina/phone").setMethodCallHandler { call, result ->
            when (call.method) {
                // Only writes the number. The person presses the call themselves.
                "dial" -> try {
                    startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", call.arguments as String, null)))
                    result.success(null)
                } catch (_: ActivityNotFoundException) {
                    result.error("no_phone", null, null)
                }
                "version" -> result.success(packageManager.getPackageInfo(packageName, 0).versionName)
                else -> result.notImplemented()
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (requestCode == Whereabouts.QUESTION) whereabouts.onAnswer()
    }

    override fun onDestroy() {
        whereabouts.stop()
        super.onDestroy()
    }
}
