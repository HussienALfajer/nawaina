package com.nawaina.customer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.PowerManager
import android.util.Log

/**
 * Stands on the phone, visible, for as long as a call for help is open, so that Android leaves the app its connection
 * and its place behind the dialler.
 */
class HelpService : Service() {
    private val awake by lazy {
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nawaina:help")
            .apply { setReferenceCounted(false) }
    }

    override fun onBind(intent: Intent?) = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            stand(intent?.getStringExtra(TITLE), intent?.getStringExtra(TEXT))
        } catch (error: RuntimeException) {
            // Without the permission for the place Android does not allow it. The call for help goes on all the same,
            // as long as the app is open.
            Log.w("Nawaina", "The service of the help could not begin: ${error.javaClass.simpleName}")
            stopSelf()
            return START_NOT_STICKY
        }
        awake.acquire(LONGEST_MILLISECONDS)
        return START_NOT_STICKY
    }

    private fun stand(title: String?, text: String?) {
        val sign = sign(title, text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NUMBER, sign, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NUMBER, sign)
        }
    }

    private fun sign(title: String?, text: String?): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, getString(R.string.help), NotificationManager.IMPORTANCE_LOW)
                    .apply { setShowBadge(false) },
            )
            Notification.Builder(this, CHANNEL)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val opens = Intent(this, MainActivity::class.java)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return builder
            .setSmallIcon(R.drawable.ic_help)
            .setContentTitle(title)
            .setContentText(text)
            // Somebody else may hold the phone: on the lock only the name of the app stands.
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(PendingIntent.getActivity(this, 0, opens, PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .setShowWhen(false)
            .apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
                }
            }
            .build()
    }

    override fun onDestroy() {
        if (awake.isHeld) awake.release()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "help"
        private const val NUMBER = 1
        private const val TITLE = "title"
        private const val TEXT = "text"

        /** The team closes a call for help long before. */
        private const val LONGEST_MILLISECONDS = 6 * 3_600_000L

        fun start(context: Context, title: String, text: String) {
            try {
                // Not `startForegroundService`: Android ends an app that promised to stand there and then may not.
                context.startService(
                    Intent(context, HelpService::class.java).putExtra(TITLE, title).putExtra(TEXT, text),
                )
            } catch (error: IllegalStateException) {
                Log.w("Nawaina", "The service of the help could not begin: ${error.javaClass.simpleName}")
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, HelpService::class.java))
        }
    }
}
