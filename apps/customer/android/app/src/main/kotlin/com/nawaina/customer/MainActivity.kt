package com.nawaina.customer

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val whereabouts by lazy { Whereabouts(this) }

    /** The one that went on with a call for help, when there is one. Otherwise Flutter makes one for this activity. */
    override fun provideFlutterEngine(context: Context): FlutterEngine? = Following.running

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        val location = MethodChannel(messenger, "nawaina/location")
        Following.attach(this, flutterEngine, location, applicationContext)
        location.setMethodCallHandler { call, result ->
            when (call.method) {
                "find" -> whereabouts.find(result)
                "openSettings" -> {
                    whereabouts.openSettings()
                    result.success(null)
                }
                "follow" -> {
                    Following.start(call.argument<String>("title")!!, call.argument<String>("text")!!)
                    result.success(null)
                }
                "unfollow" -> {
                    Following.stop()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
        MethodChannel(messenger, "nawaina/phone").setMethodCallHandler { call, result ->
            when (call.method) {
                // Only writes the number. The person presses the call themselves.
                "dial" -> try {
                    val dialler = Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", call.arguments as String, null))
                    // Beside the app and not on top of it, or whoever comes back over the icon stands in the dialler.
                    startActivity(dialler.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    result.success(null)
                } catch (_: ActivityNotFoundException) {
                    result.error("no_phone", null, null)
                }
                // The person chooses who gets it, in the list of the phone.
                "share" -> try {
                    val message = Intent(Intent.ACTION_SEND)
                        .setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, call.arguments as String)
                    startActivity(Intent.createChooser(message, null))
                    result.success(null)
                } catch (_: ActivityNotFoundException) {
                    result.error("nobody", null, null)
                }
                // Android gives every app another one, and a new one when the phone is reset.
                "id" -> result.success(Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID))
                "version" -> result.success(packageManager.getPackageInfo(packageName, 0).versionName)
                else -> result.notImplemented()
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (requestCode == Whereabouts.QUESTION) whereabouts.onAnswer()
    }

    /** Whoever called for help goes on being found when the app is swiped away. */
    override fun shouldDestroyEngineWithHost() = !Following.keeps(flutterEngine)

    override fun onDestroy() {
        whereabouts.stop()
        Following.leave(this)
        super.onDestroy()
    }
}
