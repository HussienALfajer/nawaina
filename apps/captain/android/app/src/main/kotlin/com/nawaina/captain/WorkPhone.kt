package com.nawaina.captain

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import io.flutter.FlutterInjector
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.engine.dart.DartExecutor
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * What the phone itself does for a captain at work: it keeps the app and its connection alive behind a dark screen,
 * says where the car is, and rings. The other side is `work_phone.dart`. There is one for the whole process, because
 * the work goes on when nobody has the app open.
 */
@SuppressLint("StaticFieldLeak") // The context is that of the application, and the activity takes itself out.
object WorkPhone {
    private const val CHANNEL = "nawaina/work"

    private lateinit var context: Context
    private lateinit var bell: Bell
    private lateinit var voice: Voice
    private lateinit var allowed: Allowed
    private var channel: MethodChannel? = null

    /** The running app, with a screen or without one. */
    var engine: FlutterEngine? = null
        private set

    var screen: MainActivity? = null
    var isInFront = false
    var isWorking = false
        private set
    private var isFollowing = false
    var isDriving = false
        private set
    val isRinging get() = ::bell.isInitialized && bell.isRinging

    private fun prepare(application: Context) {
        if (::context.isInitialized) return
        context = application
        bell = Bell(application)
        voice = Voice(application)
        allowed = Allowed(application)
        // For as long as the app lives: the location is switched on and off without opening the app, also off work.
        application.registerReceiver(
            object : BroadcastReceiver() {
                override fun onReceive(from: Context, intent: Intent) = changed()
            },
            IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION),
        )
    }

    fun attach(running: FlutterEngine, application: Context) {
        prepare(application)
        if (engine === running) return
        engine = running
        channel = MethodChannel(running.dartExecutor.binaryMessenger, CHANNEL).apply {
            setMethodCallHandler(::answer)
        }
    }

    /** The system ended the process while the captain was at work. The app begins again, without a screen. */
    fun goOn(application: Context) {
        prepare(application)
        if (engine != null) return
        val loader = FlutterInjector.instance().flutterLoader()
        loader.startInitialization(application)
        loader.ensureInitializationComplete(application, null)
        val running = FlutterEngine(application)
        attach(running, application)
        running.dartExecutor.executeDartEntrypoint(DartExecutor.DartEntrypoint.createDefault())
    }

    /** The app was closed, and there is no work to go on with. The activity ends the engine. */
    fun letGo() {
        channel?.setMethodCallHandler(null)
        channel = null
        engine = null
    }

    fun onScreen() {
        if (!::allowed.isInitialized) return
        allowed.onScreen()
        bell.seen()
        // Whoever comes back from the settings may have switched something on or off there.
        changed()
    }

    fun onAnswer(question: Int) = allowed.onAnswer(question)

    fun changed() {
        channel?.invokeMethod("changed", null)
        if (isFollowing) follow()
    }

    private fun answer(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "check" -> return result.success(allowed.now())
            "ask" -> return allowed.ask(call.arguments as String, screen, result)
            "start" -> {
                isWorking = true
                WorkService.start(context, call.argument<String>("title")!!, call.argument<String>("text")!!)
                isFollowing = call.argument<Boolean>("follows")!!
                if (isFollowing) follow() else forget()
            }
            "tell" -> WorkService.tell(context, call.argument<String>("title")!!, call.argument<String>("text")!!)
            "stop" -> {
                isWorking = false
                isFollowing = false
                forget()
                voice.hush()
                WorkService.stop(context)
            }
            // On the way the screen stays lit, and the car is looked for more often.
            "drive" -> {
                isDriving = call.arguments as Boolean
                screen?.show()
                if (isFollowing) follow()
            }
            "ring" -> {
                bell.ring(
                    title = call.argument<String>("title")!!,
                    lines = call.argument<List<String>>("lines")!!,
                    left = call.argument<Number>("left")!!.toLong(),
                    isLoud = call.argument<Boolean>("isLoud")!!,
                )
                screen?.show()
            }
            "settings" -> screen?.let(allowed::openOwnPage)
            "quiet" -> bell.quiet()
            "say" -> voice.say(call.argument<List<String>>("files")!!)
            "hush" -> voice.hush()
            else -> return result.notImplemented()
        }
        result.success(null)
    }

    // --- where the car is, from Android itself: the terms of Google's location service leave Syria out (ADR-0004)

    private val locations by lazy { context.getSystemService(LocationManager::class.java) }
    private var every = 0L
    private var followed = emptyList<String>()

    private val places = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            val age = (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000
            channel?.invokeMethod(
                "position",
                mapOf(
                    "longitude" to location.longitude,
                    "latitude" to location.latitude,
                    "accuracy" to location.accuracy.toDouble(),
                    "age" to age,
                    "isFaked" to isFaked(location),
                ),
            )
        }

        /** Another program made it up, as Android itself says. */
        private fun isFaked(location: Location) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            location.isMock
        } else {
            @Suppress("DEPRECATION")
            location.isFromMockProvider
        }

        // Older Android calls these, and has no body of its own for them.
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
        @Deprecated("Android before 10 calls it")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }

    private fun forget() {
        locations.removeUpdates(places)
        every = 0
    }

    private fun follow() {
        val wanted = if (isDriving) 1_000L else 8_000L
        val sources = locations.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER }
        if (wanted == every && sources == followed) return
        locations.removeUpdates(places)
        try {
            sources.forEach { locations.requestLocationUpdates(it, wanted, 0f, places, Looper.getMainLooper()) }
            every = wanted
            followed = sources
        } catch (_: SecurityException) {
            // Not allowed any more: the app hears it from `check`, and says it.
            every = 0
        }
    }

    /** The screen of the app, as a press on what the phone shows opens it. */
    fun opens(from: Context): Intent = Intent(from, MainActivity::class.java)
        .setAction(Intent.ACTION_MAIN)
        .addCategory(Intent.CATEGORY_LAUNCHER)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    val hands = Handler(Looper.getMainLooper())
}
