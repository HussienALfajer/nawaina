package com.nawaina.customer

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.Manifest.permission.ACCESS_FINE_LOCATION
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import io.flutter.plugin.common.MethodChannel

/**
 * Where the phone is, from Android itself. The location service of Google is not used, because its terms
 * leave Syria out (ADR-0004).
 */
class Whereabouts(private val activity: Activity) {
    private val manager = activity.getSystemService(LocationManager::class.java)
    private val hands = Handler(Looper.getMainLooper())

    /** Everybody who asked while one search was going on. */
    private val waiting = mutableListOf<MethodChannel.Result>()
    private var isAsking = false
    private var best: Location? = null

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if (best.let { it == null || location.accuracy <= it.accuracy }) best = location
            if (location.accuracy <= GOOD_METRES) answer()
        }

        // Older Android calls these, and has no body of its own for them.
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
        @Deprecated("Android before 10 calls it")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }

    fun find(result: MethodChannel.Result) {
        waiting += result
        if (waiting.size > 1) return
        if (isAllowed()) {
            search()
        } else if (!memory().getBoolean(ASKED, false)) {
            // Once by itself. Afterwards the person allows it in the settings, when they want.
            memory().edit().putBoolean(ASKED, true).apply()
            isAsking = true
            activity.requestPermissions(arrayOf(ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION), QUESTION)
        } else {
            say(mapOf("state" to "refused"))
        }
    }

    fun onAnswer() {
        if (!isAsking) return
        isAsking = false
        if (isAllowed()) search() else say(mapOf("state" to "refused"))
    }

    fun openSettings() {
        val page = if (isAllowed()) {
            Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null))
        }
        activity.startActivity(page)
    }

    fun stop() {
        hands.removeCallbacksAndMessages(null)
        manager.removeUpdates(listener)
        waiting.clear()
    }

    private fun memory() = activity.getSharedPreferences("whereabouts", Activity.MODE_PRIVATE)

    private fun isAllowed() = listOf(ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION).any {
        activity.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED
    }

    private fun search() {
        best = null
        try {
            val sources = manager.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER }
            if (sources.isEmpty()) return say(mapOf("state" to "off"))
            val last = (sources + LocationManager.PASSIVE_PROVIDER)
                .mapNotNull { manager.getLastKnownLocation(it) }
                .filter { ageOf(it) < FRESH_MILLISECONDS }
                .minByOrNull { it.accuracy }
            best = last
            if (last != null && last.accuracy <= GOOD_METRES) return answer()
            sources.forEach { manager.requestLocationUpdates(it, 0, 0f, listener, Looper.getMainLooper()) }
            // Inside a house the satellites may never answer. What is known by then has to do.
            hands.postDelayed(::answer, LONGEST_MILLISECONDS)
        } catch (_: SecurityException) {
            say(mapOf("state" to "refused"))
        }
    }

    private fun ageOf(location: Location) =
        (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000

    private fun answer() {
        hands.removeCallbacksAndMessages(null)
        manager.removeUpdates(listener)
        val found = best
        say(
            if (found == null) {
                mapOf("state" to "off")
            } else {
                mapOf(
                    "state" to "on",
                    "longitude" to found.longitude,
                    "latitude" to found.latitude,
                    "accuracy" to found.accuracy.toDouble(),
                )
            },
        )
    }

    private fun say(what: Map<String, Any>) {
        val all = waiting.toList()
        waiting.clear()
        all.forEach { it.success(what) }
    }

    companion object {
        const val QUESTION = 4712
        private const val ASKED = "asked"

        /** Close enough for a captain to find somebody. */
        private const val GOOD_METRES = 40f
        private const val FRESH_MILLISECONDS = 60_000L
        private const val LONGEST_MILLISECONDS = 8_000L
    }
}
