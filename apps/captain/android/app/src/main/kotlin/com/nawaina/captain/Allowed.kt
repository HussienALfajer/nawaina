package com.nawaina.captain

import android.Manifest.permission.ACCESS_BACKGROUND_LOCATION
import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.Manifest.permission.ACCESS_FINE_LOCATION
import android.Manifest.permission.POST_NOTIFICATIONS
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import io.flutter.plugin.common.MethodChannel

/** What the person has allowed, and the way to allow it: Android's own question, or the page where it stands. */
class Allowed(private val context: Context) {
    private val memory = context.getSharedPreferences("allowed", Context.MODE_PRIVATE)

    /** Answered when the person is back from the question or from the settings. */
    private var waiting: MethodChannel.Result? = null

    /** The answer comes to `onScreen`, and not to `onAnswer`. */
    private var isInSettings = false

    fun now(): Map<String, Any> = mapOf(
        "location" to location(),
        "notifications" to context.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
        "battery" to context.getSystemService(PowerManager::class.java)
            .isIgnoringBatteryOptimizations(context.packageName),
    )

    private fun has(permission: String) = context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun location(): String {
        val sources = context.getSystemService(LocationManager::class.java).getProviders(true)
        return when {
            // A place within two kilometres is of no use to a customer.
            !has(ACCESS_FINE_LOCATION) -> "refused"
            sources.none { it != LocationManager.PASSIVE_PROVIDER } -> "off"
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || has(ACCESS_BACKGROUND_LOCATION) -> "always"
            else -> "using"
        }
    }

    fun ask(what: String, screen: Activity?, result: MethodChannel.Result) {
        if (screen == null) return result.success(now())
        // Whoever asked before is answered with what holds now.
        waiting?.success(now())
        waiting = result
        when (what) {
            "location" -> askLocation(screen)
            "notifications" -> askNotifications(screen)
            else -> askBattery(screen)
        }
    }

    private fun askLocation(screen: Activity) {
        when (location()) {
            "refused" -> question(screen, LOCATION, listOf(ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION))
            "off" -> open(screen, Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
            "using" -> askAlways(screen)
            else -> done()
        }
    }

    private fun askAlways(screen: Activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return done()
        question(screen, ALWAYS, listOf(ACCESS_BACKGROUND_LOCATION))
    }

    private fun askNotifications(screen: Activity) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !has(POST_NOTIFICATIONS)) {
            question(screen, NOTIFICATIONS, listOf(POST_NOTIFICATIONS))
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val page = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            open(screen, page.putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
        } else {
            openOwnPage(screen)
        }
    }

    // The app rings for orders as a phone rings for calls, and that has to work for a whole day.
    @SuppressLint("BatteryLife")
    private fun askBattery(screen: Activity) {
        val page = Uri.fromParts("package", context.packageName, null)
        open(screen, Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, page))
    }

    /** Android asks twice at most, and then says nothing: from there on only its settings help. */
    private fun question(screen: Activity, number: Int, permissions: List<String>) {
        val isAsked = memory.getBoolean("asked $number", false)
        if (isAsked && !screen.shouldShowRequestPermissionRationale(permissions.first())) return openOwnPage(screen)
        memory.edit().putBoolean("asked $number", true).apply()
        screen.requestPermissions(permissions.toTypedArray(), number)
    }

    /** Where the camera is allowed again after a second no, for which Android never asks. */
    fun openOwnPage(screen: Activity) =
        open(
            screen,
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)),
        )

    private fun open(screen: Activity, page: Intent) {
        isInSettings = true
        try {
            screen.startActivity(page)
        } catch (_: ActivityNotFoundException) {
            done()
        }
    }

    fun onAnswer(question: Int) {
        // «Always» comes with the next press: Android opens a page of its settings for it, where another answer stands
        // chosen already, and the app says first what to choose there.
        if (question in LOCATION..NOTIFICATIONS) done()
    }

    fun onScreen() {
        if (isInSettings) done()
    }

    private fun done() {
        isInSettings = false
        waiting?.success(now())
        waiting = null
    }

    private companion object {
        const val LOCATION = 4721
        const val ALWAYS = 4722
        const val NOTIFICATIONS = 4723
    }
}
