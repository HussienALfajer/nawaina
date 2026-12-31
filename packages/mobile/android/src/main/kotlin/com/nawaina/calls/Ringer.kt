package com.nawaina.calls

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import java.io.IOException

/** Rings with the sound that the person chose for their phone, and like it stays quiet on one that is silent. */
class Ringer(private val context: Context) {
    private val shelf = context.getSystemService(NotificationManager::class.java)
    private val sounds = context.getSystemService(AudioManager::class.java)
    private val hands = Handler(Looper.getMainLooper())
    private val end = Runnable { quiet() }
    private val loud = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    private var sound: MediaPlayer? = null
    private var tone: ToneGenerator? = null
    private var request: AudioFocusRequest? = null
    var isRinging = false
        private set

    fun ring(title: String, text: String, isInFront: Boolean) {
        quiet()
        isRinging = true
        // In the open app the page itself says it. A message above it would hide the name.
        if (!isInFront) announce(title, text)
        if (sounds.ringerMode == AudioManager.RINGER_MODE_NORMAL) play()
        if (sounds.ringerMode != AudioManager.RINGER_MODE_SILENT) shake()
        // The app ends it. This is for an app that no longer can.
        hands.postDelayed(end, LONGEST_MILLISECONDS)
    }

    /** The page stands there now. */
    fun seen() {
        if (isRinging) shelf.cancel(NUMBER)
    }

    fun quiet() {
        hands.removeCallbacks(end)
        shelf.cancel(NUMBER)
        sound?.release()
        sound = null
        tone?.release()
        tone = null
        if (isRinging) shaker().cancel()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) request?.let(sounds::abandonAudioFocusRequest)
        request = null
        isRinging = false
    }

    private fun announce(title: String, text: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = context.getString(R.string.nawaina_calls)
            shelf.createNotificationChannel(
                NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_HIGH).apply {
                    // The app plays its own sound, because that of a channel sounds once.
                    setSound(null, null)
                    enableVibration(false)
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                },
            )
        }
        val opens = CallService.opens(context)
        val what = CallService.builder(context, CHANNEL)
            .setSmallIcon(R.drawable.nawaina_call)
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(Notification.CATEGORY_CALL)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(opens)
            .setOngoing(true)
            // On a locked phone the page itself comes up, where the app may do that.
            .setFullScreenIntent(opens, true)
            .apply {
                @Suppress("DEPRECATION")
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) setPriority(Notification.PRIORITY_MAX)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) setTimeoutAfter(LONGEST_MILLISECONDS)
            }
            .build()
        shelf.notify(NUMBER, what)
        @Suppress("DEPRECATION")
        val kind = PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP
        context.getSystemService(PowerManager::class.java)
            .newWakeLock(kind, "nawaina:call").acquire(LIT_MILLISECONDS)
    }

    private fun play() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // Music waits meanwhile.
            request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(loud)
                .build()
                .also(sounds::requestAudioFocus)
        }
        val chosen = RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_RINGTONE)
        val made = MediaPlayer()
        try {
            made.setDataSource(context, chosen ?: throw IOException("none chosen"))
            made.setAudioAttributes(loud)
            made.isLooping = true
            made.prepare()
            made.start()
            sound = made
        } catch (error: Exception) {
            // None is chosen, or it lies where this app may not read.
            Log.w("Nawaina", "The sound of the phone is not there: ${error.javaClass.simpleName}")
            made.release()
            beep()
        }
    }

    private fun beep() {
        try {
            tone = ToneGenerator(AudioManager.STREAM_RING, TONE_VOLUME)
                .apply { startTone(ToneGenerator.TONE_SUP_RINGTONE) }
        } catch (error: RuntimeException) {
            Log.w("Nawaina", "No tone: ${error.javaClass.simpleName}")
        }
    }

    private fun shake() {
        val beat = longArrayOf(0, 600, 900)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            shaker().vibrate(VibrationEffect.createWaveform(beat, 0), loud)
        } else {
            @Suppress("DEPRECATION")
            shaker().vibrate(beat, 0)
        }
    }

    @Suppress("DEPRECATION")
    private fun shaker() = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator

    private companion object {
        const val CHANNEL = "calls"
        const val NUMBER = 11
        const val TONE_VOLUME = 90
        const val LIT_MILLISECONDS = 10_000L
        const val LONGEST_MILLISECONDS = 60_000L
    }
}
