package com.nawaina.customer

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Says where the phone is as long as a call for help is open, also behind the dialler and when the app is swiped away
 * (S-023). There is one for the whole process, because it goes on without a screen. The places come from Android
 * itself: the terms of Google's location service leave Syria out (ADR-0004).
 */
@SuppressLint("StaticFieldLeak") // The context is that of the application.
object Following {
    private const val EVERY_MILLISECONDS = 3_000L
    private const val FRESH_MILLISECONDS = 60_000L

    private lateinit var context: Context
    private var channel: MethodChannel? = null
    private val locations by lazy { context.getSystemService(LocationManager::class.java) }

    /** The running app, with a screen or without one, and the screen that made it or took it over last. */
    private var engine: FlutterEngine? = null
    private var screen: Any? = null

    /**
     * What a new screen goes on with: the app that asks for help, or one that was left without a screen. Not the app of
     * a screen that is still going away, because that one ends it.
     */
    val running get() = engine.takeIf { isOn || screen == null }

    fun keeps(asked: FlutterEngine?) = isOn && asked != null && asked === engine
    var isOn = false
        private set

    private val places = object : LocationListener {
        override fun onLocationChanged(location: Location) = tell(location)

        // Older Android calls these, and has no body of its own for them.
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
        @Deprecated("Android before 10 calls it")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }

    /** The location of the phone was switched on or off. */
    private val switched = object : BroadcastReceiver() {
        override fun onReceive(from: Context, intent: Intent) {
            if (isOn) look()
        }
    }

    fun attach(shown: Any, running: FlutterEngine, location: MethodChannel, application: Context) {
        context = application
        screen = shown
        engine = running
        channel = location
    }

    /** This screen is gone. When nobody is asked for help it ends the app with it. */
    fun leave(shown: Any) {
        if (screen !== shown) return
        screen = null
        if (isOn) return
        channel = null
        engine = null
    }

    fun start(title: String, text: String) {
        HelpService.start(context, title, text)
        if (!isOn) context.registerReceiver(switched, IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION))
        isOn = true
        look()
    }

    fun stop() {
        if (!isOn) return
        isOn = false
        context.unregisterReceiver(switched)
        locations.removeUpdates(places)
        HelpService.stop(context)
    }

    private fun look() {
        locations.removeUpdates(places)
        try {
            val sources = locations.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER }
            sources.mapNotNull { locations.getLastKnownLocation(it) }
                .filter { ageOf(it) < FRESH_MILLISECONDS }
                .minByOrNull { it.accuracy }
                ?.let(::tell)
            sources.forEach {
                locations.requestLocationUpdates(it, EVERY_MILLISECONDS, 0f, places, Looper.getMainLooper())
            }
        } catch (_: SecurityException) {
            // Not allowed: the app says so itself, and asks for it.
            Log.w("Nawaina", "The place is not allowed")
        }
    }

    private fun ageOf(location: Location) =
        (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000

    private fun tell(location: Location) {
        channel?.invokeMethod(
            "position",
            mapOf(
                "longitude" to location.longitude,
                "latitude" to location.latitude,
                "accuracy" to location.accuracy.toDouble(),
                "age" to ageOf(location),
            ),
        )
    }
}
