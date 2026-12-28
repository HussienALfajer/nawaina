package com.nawaina.captain

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator

/** Rings for an order until it is answered or over, also on a locked phone and over it. */
class Bell(private val context: Context) {
    private val shelf = context.getSystemService(NotificationManager::class.java)
    private val end = Runnable { quiet() }
    private var sound: MediaPlayer? = null
    private var show: ((String) -> Unit)? = null
    var isRinging = false
        private set

    init {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = context.getString(R.string.orders)
            shelf.createNotificationChannel(
                NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_HIGH).apply {
                    // The app plays its own sound, because that of a channel sounds once and cannot be made quiet.
                    setSound(null, null)
                    enableVibration(false)
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                },
            )
        }
    }

    fun ring(title: String, lines: List<String>, left: Long, isLoud: Boolean) {
        quiet()
        if (left <= 0) return
        isRinging = true
        show = { channel -> shelf.notify(NUMBER, order(channel, title, lines, left)) }
        show?.invoke(if (WorkPhone.isInFront) WorkService.CHANNEL else CHANNEL)
        light(left)
        shake()
        if (isLoud) play()
        WorkPhone.hands.postDelayed(end, left)
    }

    /** The page stands there now. A message that drops down over it would hide the fare and the seconds. */
    fun seen() {
        if (!isRinging) return
        shelf.cancel(NUMBER)
        show?.invoke(WorkService.CHANNEL)
    }

    fun quiet() {
        show = null
        WorkPhone.hands.removeCallbacks(end)
        shelf.cancel(NUMBER)
        sound?.release()
        sound = null
        shaker().cancel()
        isRinging = false
    }

    private fun order(channel: String, title: String, lines: List<String>, left: Long): Notification {
        val opens = PendingIntent.getActivity(
            context,
            1,
            WorkPhone.opens(context),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return builder(context, channel)
            .setSmallIcon(R.drawable.ic_work)
            .setContentTitle(title)
            .setContentText(lines.first())
            .setStyle(Notification.BigTextStyle().bigText(lines.joinToString("\n")))
            .setCategory(Notification.CATEGORY_CALL)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(opens)
            .setOngoing(true)
            .apply {
                // On a locked phone the page itself comes up. On one in use it is only announced.
                if (channel == CHANNEL) setFullScreenIntent(opens, true)
                @Suppress("DEPRECATION")
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) setPriority(Notification.PRIORITY_MAX)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) setTimeoutAfter(left)
            }
            .build()
    }

    /** Also where the phone does not let the page come over its lock (Android 14 and later). */
    private fun light(left: Long) {
        @Suppress("DEPRECATION")
        val kind = PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP
        context.getSystemService(PowerManager::class.java).newWakeLock(kind, "nawaina:order").acquire(left)
    }

    private fun play() {
        // As an alarm, so that a phone which was left on silent does not lose an order. The switch in the app ends it.
        val loud = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        sound = MediaPlayer.create(context, R.raw.order, loud, 0)?.apply {
            isLooping = true
            start()
        }
    }

    private fun shake() {
        val beat = longArrayOf(0, 400, 200, 400, 900)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            shaker().vibrate(VibrationEffect.createWaveform(beat, 0), AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM).build())
        } else {
            @Suppress("DEPRECATION")
            shaker().vibrate(beat, 0)
        }
    }

    @Suppress("DEPRECATION")
    private fun shaker() = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator

    companion object {
        private const val CHANNEL = "orders"
        private const val NUMBER = 2

        fun builder(context: Context, channel: String): Notification.Builder =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(context, channel)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(context)
            }
    }
}
