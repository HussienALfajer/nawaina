package com.nawaina.captain

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import com.nawaina.calls.CallsPlugin
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** The screen of the app. What goes on behind it, also without it, is in [WorkPhone]. */
class MainActivity : FlutterActivity() {
    /** The one that went on at work, when there is one. Otherwise Flutter makes one for this activity. */
    override fun provideFlutterEngine(context: Context): FlutterEngine? = WorkPhone.engine

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        WorkPhone.attach(flutterEngine, applicationContext)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "nawaina/phone").setMethodCallHandler { call, result ->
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
                // Android gives every app another one, and a new one when the phone is reset.
                "id" -> result.success(Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID))
                "version" -> result.success(packageManager.getPackageInfo(packageName, 0).versionName)
                else -> result.notImplemented()
            }
        }
    }

    /** At work the app goes on without a screen. */
    override fun shouldDestroyEngineWithHost() = !WorkPhone.isWorking

    override fun onStart() {
        super.onStart()
        WorkPhone.screen = this
        show()
    }

    override fun onResume() {
        super.onResume()
        WorkPhone.isInFront = true
        WorkPhone.onScreen()
    }

    override fun onPause() {
        super.onPause()
        WorkPhone.isInFront = false
    }

    override fun onStop() {
        super.onStop()
        // From the next time on the lock of the phone stands before it again.
        if (!WorkPhone.isRinging && !CallsPlugin.needsScreen) overLock(false)
    }

    override fun onDestroy() {
        if (WorkPhone.screen === this) WorkPhone.screen = null
        // Flutter ends the engine now, whatever ends the activity. The next one must not get it.
        if (shouldDestroyEngineWithHost()) WorkPhone.letGo()
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        WorkPhone.onAnswer(requestCode)
    }

    /** An order comes over the lock and lights the screen, and on the way the screen stays lit. */
    fun show() {
        if (WorkPhone.isRinging) overLock(true)
        if (WorkPhone.isDriving) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    private fun overLock(isOver: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(isOver)
            setTurnScreenOn(isOver)
        } else {
            @Suppress("DEPRECATION")
            val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            if (isOver) window.addFlags(flags) else window.clearFlags(flags)
        }
    }
}
