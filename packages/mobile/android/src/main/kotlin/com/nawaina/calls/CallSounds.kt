package com.nawaina.calls

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log

/**
 * Where the voice of the other one comes out: at a headset, at the ear or at the loudspeaker. While it runs the phone
 * is in a call, and other sound waits.
 */
class CallSounds(context: Context, private val tell: (String, String?) -> Unit) {
    private val sounds = context.getSystemService(AudioManager::class.java)
    private val hands = Handler(Looper.getMainLooper())
    private val voice = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    private val nobody = AudioManager.OnAudioFocusChangeListener { }
    private var request: AudioFocusRequest? = null
    private var tone: ToneGenerator? = null
    private var isOn = false

    /** How the call began, and where it goes back to without a headset. */
    private var beganLoud = false
    private var isLoud = false
    private var hadHeadset = false

    /** Dark at the ear, so that the cheek presses nothing. */
    private val dark = context.getSystemService(PowerManager::class.java).run {
        if (!isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) return@run null
        newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "nawaina:ear").apply { setReferenceCounted(false) }
    }

    private val devices = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = onDevices()
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = onDevices()
    }

    /** Android tells nobody of an ordinary call without a permission to read them. The state of its sounds shows it. */
    private val watch = object : Runnable {
        override fun run() {
            if (sounds.mode == AudioManager.MODE_IN_CALL) return tell("ordinaryCall", null)
            hands.postDelayed(this, WATCH_MILLISECONDS)
        }
    }

    fun begin(isLoud: Boolean) {
        if (isOn) return
        isOn = true
        beganLoud = isLoud
        hadHeadset = hasHeadset()
        this.isLoud = isLoud && !hadHeadset
        take()
        sounds.mode = AudioManager.MODE_IN_COMMUNICATION
        sounds.registerAudioDeviceCallback(devices, hands)
        hands.postDelayed(watch, WATCH_MILLISECONDS)
        lead()
    }

    fun choose(isLoud: Boolean) {
        this.isLoud = isLoud
        if (isOn) lead()
    }

    fun end() {
        if (!isOn) return
        isOn = false
        hands.removeCallbacks(watch)
        sounds.unregisterAudioDeviceCallback(devices)
        ringBack(false)
        dark?.release()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            sounds.clearCommunicationDevice()
        } else {
            headsetWithoutCable(false)
            @Suppress("DEPRECATION")
            sounds.isSpeakerphoneOn = false
        }
        sounds.mode = AudioManager.MODE_NORMAL
        giveBack()
    }

    /** The caller hears that it rings over there. */
    fun ringBack(isRinging: Boolean) {
        tone?.release()
        tone = null
        if (!isRinging || !isOn) return
        try {
            tone = ToneGenerator(AudioManager.STREAM_VOICE_CALL, TONE_VOLUME)
                .apply { startTone(ToneGenerator.TONE_SUP_RINGTONE) }
        } catch (error: RuntimeException) {
            // The page shows it too.
            Log.w("Nawaina", "No tone: ${error.javaClass.simpleName}")
        }
    }

    // --- the ways

    private fun onDevices() {
        if (!isOn) return
        val has = hasHeadset()
        // One that is put on takes the voice, and with it gone the call is as it began.
        if (has != hadHeadset) isLoud = !has && beganLoud
        hadHeadset = has
        lead()
    }

    private fun ways(): List<AudioDeviceInfo> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            sounds.availableCommunicationDevices
        } else {
            sounds.getDevices(AudioManager.GET_DEVICES_OUTPUTS).toList()
        }

    private fun headset() = ways().filter { it.type in HEADSETS }.minByOrNull { HEADSETS.indexOf(it.type) }
    private fun hasHeadset() = headset() != null

    private fun lead() {
        val headset = headset()
        val way = when {
            isLoud -> "loudspeaker"
            headset != null -> "headset"
            ways().any { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE } -> "ear"
            // A tablet has none.
            else -> "loudspeaker"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val type = if (way == "ear") {
                AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
            } else {
                AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
            }
            val device = if (way == "headset") headset else ways().firstOrNull { it.type == type }
            if (device != null) sounds.setCommunicationDevice(device)
        } else {
            headsetWithoutCable(way == "headset" && headset?.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
            @Suppress("DEPRECATION")
            sounds.isSpeakerphoneOn = way == "loudspeaker"
        }
        if (way == "ear") dark?.acquire(LONGEST_MILLISECONDS) else dark?.release()
        tell("way", way)
    }

    @Suppress("DEPRECATION")
    private fun headsetWithoutCable(isOn: Boolean) {
        if (sounds.isBluetoothScoOn == isOn) return
        if (isOn) sounds.startBluetoothSco() else sounds.stopBluetoothSco()
        sounds.isBluetoothScoOn = isOn
    }

    // --- other sound

    private fun take() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            @Suppress("DEPRECATION")
            sounds.requestAudioFocus(nobody, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            return
        }
        request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(voice)
            .setOnAudioFocusChangeListener(nobody)
            .build()
            .also(sounds::requestAudioFocus)
    }

    private fun giveBack() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            @Suppress("DEPRECATION")
            sounds.abandonAudioFocus(nobody)
        } else {
            request?.let(sounds::abandonAudioFocusRequest)
            request = null
        }
    }

    private companion object {
        const val WATCH_MILLISECONDS = 500L
        const val TONE_VOLUME = 60
        const val LONGEST_MILLISECONDS = 3 * 3_600_000L

        /** The first of them wins. */
        val HEADSETS = listOf(
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
            26, // TYPE_BLE_HEADSET, Android 12
            23, // TYPE_HEARING_AID, Android 9
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            22, // TYPE_USB_HEADSET, Android 8
        )
    }
}
