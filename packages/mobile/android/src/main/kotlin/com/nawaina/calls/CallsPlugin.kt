package com.nawaina.calls

import android.Manifest.permission.RECORD_AUDIO
import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.WindowManager
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.PluginRegistry

/** What a call needs from the phone itself, for both apps. The other half is `real_phone.dart`. */
class CallsPlugin :
    FlutterPlugin, MethodChannel.MethodCallHandler, ActivityAware, PluginRegistry.RequestPermissionsResultListener {
    private lateinit var context: Context
    private lateinit var channel: MethodChannel
    private lateinit var sounds: CallSounds
    private lateinit var ringer: Ringer
    private var binding: ActivityPluginBinding? = null
    private val screen get() = binding?.activity
    private val waiting = mutableListOf<MethodChannel.Result>()
    private var isTalking = false
    private var isInFront = false

    override fun onAttachedToEngine(engine: FlutterPlugin.FlutterPluginBinding) {
        context = engine.applicationContext
        channel = MethodChannel(engine.binaryMessenger, "nawaina/calls")
        channel.setMethodCallHandler(this)
        sounds = CallSounds(context) { what, how -> channel.invokeMethod(what, how) }
        ringer = Ringer(context)
        leaveSoundsToUs()
    }

    /**
     * The package of the voices switches the whole phone to a call as soon as the other phone is connected. That happens
     * while it still rings here, and the ringing would come out at the ear.
     */
    private fun leaveSoundsToUs() {
        try {
            Class.forName("com.cloudwebrtc.webrtc.audio.AudioSwitchManager")
                .getMethod("setAudioSessionManagementEnabled", Boolean::class.javaPrimitiveType)
                .invoke(null, false)
        } catch (error: ReflectiveOperationException) {
            Log.e("Nawaina", "The sounds of a call are not ours: ${error.javaClass.simpleName}")
        }
    }

    override fun onDetachedFromEngine(engine: FlutterPlugin.FlutterPluginBinding) {
        ringer.quiet()
        end()
        channel.setMethodCallHandler(null)
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        fun words(name: String) = call.argument<String>(name).orEmpty()
        fun isSo(name: String) = call.argument<Boolean>(name) ?: false
        when (call.method) {
            "askForMicrophone" -> return askForMicrophone(result)
            "mayHear" -> return result.success(mayHear())
            "openSettings" -> openSettings()
            "ring" -> {
                ringer.ring(words("title"), words("text"), isInFront)
                needsScreen = true
                overLock(true)
            }
            "stopRinging" -> {
                ringer.quiet()
                if (!isTalking) letScreenGo()
            }
            "begin" -> begin(words("title"), words("text"), isSo("isLoud"))
            "hush" -> Hush.putIn()
            "setLoud" -> sounds.choose(isSo("isLoud"))
            "ringBack" -> sounds.ringBack(isSo("isRinging"))
            "end" -> end()
            else -> return result.notImplemented()
        }
        result.success(null)
    }

    private fun begin(title: String, text: String, isLoud: Boolean) {
        isTalking = true
        // Whoever answered on the locked phone goes on talking there, and hangs up there.
        needsScreen = true
        overLock(true)
        CallService.start(context, title, text)
        sounds.begin(isLoud)
        // The buttons at the side change how loud the other one is.
        screen?.volumeControlStream = AudioManager.STREAM_VOICE_CALL
    }

    private fun end() {
        if (!isTalking) return
        isTalking = false
        sounds.end()
        CallService.stop(context)
        screen?.volumeControlStream = AudioManager.USE_DEFAULT_STREAM_TYPE
        letScreenGo()
    }

    private fun letScreenGo() {
        needsScreen = false
        overLock(false)
    }

    // --- the microphone

    private fun mayHear() = context.checkSelfPermission(RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun askForMicrophone(result: MethodChannel.Result) {
        val asked = screen
        if (mayHear() || asked == null) return result.success(mayHear())
        waiting += result
        // After two refusals Android shows nothing any more and answers no at once.
        if (waiting.size == 1) asked.requestPermissions(arrayOf(RECORD_AUDIO), QUESTION)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray): Boolean {
        if (code != QUESTION) return false
        answer()
        return true
    }

    private fun answer() {
        waiting.forEach { it.success(mayHear()) }
        waiting.clear()
    }

    private fun openSettings() {
        val page = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", context.packageName, null),
        )
        context.startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // --- the screen

    /** Whoever is called sees who it is without opening the phone, and can go on talking there. */
    private fun overLock(isOver: Boolean) {
        val shown = screen ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            shown.setShowWhenLocked(isOver)
            shown.setTurnScreenOn(isOver)
        } else {
            @Suppress("DEPRECATION")
            val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            if (isOver) shown.window.addFlags(flags) else shown.window.clearFlags(flags)
        }
    }

    private val watching = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(activity: Activity) {
            if (activity !== screen) return
            isInFront = true
            ringer.seen()
        }
        override fun onActivityPaused(activity: Activity) {
            if (activity === screen) isInFront = false
        }
        override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
        override fun onActivityStarted(activity: Activity) = Unit
        override fun onActivityStopped(activity: Activity) = Unit
        override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
        override fun onActivityDestroyed(activity: Activity) = Unit
    }

    override fun onAttachedToActivity(shown: ActivityPluginBinding) {
        binding = shown
        shown.addRequestPermissionsResultListener(this)
        shown.activity.application.registerActivityLifecycleCallbacks(watching)
        if (ringer.isRinging || isTalking) overLock(true)
        if (isTalking) shown.activity.volumeControlStream = AudioManager.STREAM_VOICE_CALL
    }

    override fun onDetachedFromActivity() {
        binding?.removeRequestPermissionsResultListener(this)
        binding?.activity?.application?.unregisterActivityLifecycleCallbacks(watching)
        binding = null
        isInFront = false
        answer()
    }

    override fun onReattachedToActivityForConfigChanges(shown: ActivityPluginBinding) = onAttachedToActivity(shown)
    override fun onDetachedFromActivityForConfigChanges() = onDetachedFromActivity()

    companion object {
        private const val QUESTION = 4731

        /** A call rings or runs, and its page stays in front of the lock. Whoever else uses that switch looks here. */
        @JvmStatic
        var needsScreen = false
            private set
    }
}
