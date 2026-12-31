package com.nawaina.calls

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

/** Stands on the phone, visible, for as long as a call runs, so that Android leaves it the microphone and the network. */
class CallService : Service() {
    private val awake by lazy {
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nawaina:talk")
            .apply { setReferenceCounted(false) }
    }

    override fun onBind(intent: Intent?) = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            stand(intent?.getStringExtra(TITLE), intent?.getStringExtra(TEXT))
        } catch (error: RuntimeException) {
            // The call goes on all the same, as long as the app is open.
            Log.w("Nawaina", "The service of the call could not begin: ${error.javaClass.simpleName}")
            stopSelf()
            return START_NOT_STICKY
        }
        awake.acquire(LONGEST_MILLISECONDS)
        return START_NOT_STICKY
    }

    private fun stand(title: String?, text: String?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, getString(R.string.nawaina_in_call), NotificationManager.IMPORTANCE_LOW)
                    .apply { setShowBadge(false) },
            )
        }
        val sign = builder(this, CHANNEL)
            .setSmallIcon(R.drawable.nawaina_call)
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(Notification.CATEGORY_CALL)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(opens(this))
            .setOngoing(true)
            .setUsesChronometer(true)
            .apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
                }
            }
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            startForeground(NUMBER, sign, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } else {
            startForeground(NUMBER, sign)
        }
    }

    override fun onDestroy() {
        if (awake.isHeld) awake.release()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "in_call"
        private const val NUMBER = 12
        private const val TITLE = "title"
        private const val TEXT = "text"
        private const val LONGEST_MILLISECONDS = 3 * 3_600_000L

        fun start(context: Context, title: String, text: String) {
            try {
                // Not `startForegroundService`: Android ends an app that promised to stand there and then may not.
                context.startService(
                    Intent(context, CallService::class.java).putExtra(TITLE, title).putExtra(TEXT, text),
                )
            } catch (error: IllegalStateException) {
                Log.w("Nawaina", "The service of the call could not begin: ${error.javaClass.simpleName}")
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, CallService::class.java))
        }

        /** The app as it stands, and not a second one. */
        fun opens(context: Context): PendingIntent {
            val app = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
            return PendingIntent.getActivity(
                context,
                NUMBER,
                app.setPackage(null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE,
            )
        }

        fun builder(context: Context, channel: String): Notification.Builder =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(context, channel)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(context)
            }
    }
}
