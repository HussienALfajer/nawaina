package com.nawaina.captain

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import io.flutter.FlutterInjector
import java.io.IOException

/**
 * Speaks the recorded sentences of the way, which come with the app. Other sound gets lower for as long as it speaks,
 * and during a call it says nothing.
 */
class Voice(private val context: Context) {
    private val sounds = context.getSystemService(AudioManager::class.java)
    private val words = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    private val listener = AudioManager.OnAudioFocusChangeListener { change ->
        // Somebody calls, or another app needs to be heard alone.
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) hush()
    }
    private var request: AudioFocusRequest? = null
    private var player: MediaPlayer? = null
    private val waiting = ArrayDeque<String>()

    /** What is being said ends its word. What still waited is old by now. */
    fun say(files: List<String>) {
        waiting.clear()
        if (isInCall()) return hush()
        waiting.addAll(files)
        if (player == null) next()
    }

    fun hush() {
        waiting.clear()
        player?.release()
        player = null
        giveBack()
    }

    private fun isInCall() = sounds.mode != AudioManager.MODE_NORMAL

    private fun next() {
        player?.release()
        player = null
        val file = waiting.removeFirstOrNull() ?: return giveBack()
        if (isInCall() || !take()) return hush()
        val made = MediaPlayer()
        try {
            val key = FlutterInjector.instance().flutterLoader().getLookupKeyForAsset(file)
            context.assets.openFd(key).use { made.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            made.setAudioAttributes(words)
            made.setOnCompletionListener { next() }
            made.setOnErrorListener { _, _, _ ->
                hush()
                true
            }
            made.prepare()
            made.start()
            player = made
        } catch (_: IOException) {
            // A sentence that cannot be read is left out. The bar says it too.
            made.release()
            hush()
        }
    }

    private fun take(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            @Suppress("DEPRECATION")
            return sounds.requestAudioFocus(
                listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK,
            ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }
        if (request != null) return true
        val asked = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(words)
            .setOnAudioFocusChangeListener(listener)
            .build()
        if (sounds.requestAudioFocus(asked) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false
        request = asked
        return true
    }

    private fun giveBack() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            @Suppress("DEPRECATION")
            sounds.abandonAudioFocus(listener)
        } else {
            request?.let(sounds::abandonAudioFocusRequest)
            request = null
        }
    }
}
