package com.nawaina.captain

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.location.LocationManager
import android.os.Build
import android.os.PowerManager
import android.util.Log

/**
 * Stands on the phone, visible, for as long as the captain is at work, so that Android leaves the app its connection
 * and its place. When the system ends the process all the same, it brings the app back.
 */
class WorkService : Service() {
    private val switched = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = WorkPhone.changed()
    }
    private val awake by lazy {
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nawaina:work")
            .apply { setReferenceCounted(false) }
    }

    override fun onBind(intent: Intent?) = null

    override fun onCreate() {
        super.onCreate()
        registerReceiver(switched, IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!memory(this).contains(TITLE)) {
            stopSelf()
            return START_NOT_STICKY
        }
        try {
            // Once is enough: what stands already may not be allowed to begin again behind a dark screen.
            if (!isStanding) stand()
            isStanding = true
        } catch (error: RuntimeException) {
            // Without the location, or from behind another app, Android may not allow it. The app says what is missing.
            Log.w("Nawaina", "The service of the work could not begin: ${error.javaClass.simpleName}")
            stopSelf()
            return START_NOT_STICKY
        }
        awake.acquire(LONGEST_WORK)
        // Without an intent the system has started it again.
        WorkPhone.goOn(applicationContext)
        return START_STICKY
    }

    private fun stand() {
        val what = sign(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NUMBER, what, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NUMBER, what)
        }
    }

    override fun onDestroy() {
        isStanding = false
        unregisterReceiver(switched)
        if (awake.isHeld) awake.release()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "work"
        private const val NUMBER = 1
        private const val TITLE = "title"
        private const val TEXT = "text"

        /** Nobody drives longer without a stop. */
        private const val LONGEST_WORK = 24 * 3_600_000L

        /** The phone shows it. */
        private var isStanding = false

        private fun memory(context: Context) = context.getSharedPreferences("work", Context.MODE_PRIVATE)

        /** Written down, because the service may begin again without anybody who knows the words. */
        private fun remember(context: Context, title: String, text: String) =
            memory(context).edit().putString(TITLE, title).putString(TEXT, text).apply()

        fun start(context: Context, title: String, text: String) {
            remember(context, title, text)
            if (isStanding) return tell(context, title, text)
            try {
                // Not `startForegroundService`: Android ends an app that promised to stand there and then may not. The
                // work begins on the screen, where this is allowed.
                context.startService(Intent(context, WorkService::class.java))
            } catch (error: IllegalStateException) {
                Log.w("Nawaina", "The service of the work could not begin: ${error.javaClass.simpleName}")
            }
        }

        /** Other words on what stands there. Beginning anew is what Android may refuse behind a dark screen. */
        fun tell(context: Context, title: String, text: String) {
            remember(context, title, text)
            if (isStanding) context.getSystemService(NotificationManager::class.java).notify(NUMBER, sign(context))
        }

        fun stop(context: Context) {
            memory(context).edit().clear().apply()
            context.stopService(Intent(context, WorkService::class.java))
        }

        private fun sign(context: Context): Notification {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.getSystemService(NotificationManager::class.java).createNotificationChannel(
                    NotificationChannel(CHANNEL, context.getString(R.string.at_work), NotificationManager.IMPORTANCE_LOW).apply {
                        setShowBadge(false)
                        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    },
                )
            }
            val opens = PendingIntent.getActivity(context, 0, WorkPhone.opens(context), PendingIntent.FLAG_IMMUTABLE)
            val words = memory(context)
            return Bell.builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_work)
                .setContentTitle(words.getString(TITLE, null))
                .setContentText(words.getString(TEXT, null))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(opens)
                .setOngoing(true)
                .setShowWhen(false)
                .apply {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
                    }
                }
                .build()
        }
    }
}
