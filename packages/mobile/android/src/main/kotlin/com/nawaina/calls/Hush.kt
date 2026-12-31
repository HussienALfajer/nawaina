package com.nawaina.calls

import android.util.Log
import java.lang.reflect.Proxy
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * What is left after the noise filter and is no word goes out much softer: a breath, a hand on the phone. On two real
 * phones a breath was as loud as somebody who talks softly, so the level alone cannot tell them apart. A voice has a
 * tone and a breath has none. It works on the sound on its way out, ten milliseconds at a time, and keeps none of it.
 */
class Hush {
    private var gain = 1f
    private var waits = 0

    /** The last thirty milliseconds, coarse: enough for the tone of a voice. */
    private val past = FloatArray(PAST)

    fun soften(sound: FloatBuffer, count: Int) {
        if (count < STEP) return
        var sum = 0.0
        var edges = 0.0
        for (at in 0 until count) {
            sum += sound[at].toDouble() * sound[at]
            if (at > 0) edges += (sound[at] - sound[at - 1]).toDouble().pow(2)
        }
        val level = 20 * log10(max(sqrt(sum / count) / FULL, 1e-6))
        remember(sound, count)
        waits = if (level > SILENCE && hasTone()) HOLD else max(0, waits - 1)
        // A word may begin with «س» or «ش», which have no tone either, but are much sharper than a breath.
        val sharp = edges / max(sum, 1.0) * (count / STEP_OF_48).pow(2) > SHARP
        val softer = if (waits > 0) 0.0 else ((LOUD - level) * SLOPE).coerceIn(0.0, if (sharp) SOFT else SOFTEST)
        val wanted = 10.0.pow(-softer / 20).toFloat()
        // A word opens it within one step. It closes slowly, so that the end of a word stays.
        val next = if (wanted > gain) wanted else max(wanted, gain * CLOSES)
        for (at in 0 until count) sound.put(at, sound[at] * (gain + (next - gain) * (at + 1) / count))
        gain = next
    }

    private fun remember(sound: FloatBuffer, count: Int) {
        past.copyInto(past, 0, STEP, PAST)
        val each = count / STEP
        for (at in 0 until STEP) {
            var sum = 0f
            for (one in 0 until each) sum += sound[at * each + one]
            past[PAST - STEP + at] = sum / each
        }
    }

    /** Whether the sound repeats itself 80 to 400 times a second. */
    private fun hasTone(): Boolean {
        for (lag in SHORTEST..LONGEST) {
            var both = 0.0
            var now = 0.0
            var before = 0.0
            for (at in LONGEST until PAST) {
                both += past[at] * past[at - lag]
                now += past[at] * past[at]
                before += past[at - lag] * past[at - lag]
            }
            if (both > TONE * sqrt(now * before) && both > 0) return true
        }
        return false
    }

    companion object {
        private const val FULL = 32768.0

        /** Below it (dBFS) there is nothing, not even a soft voice. */
        private const val SILENCE = -66.0

        /** So loud, everything passes: somebody shouts, or a door closes. */
        private const val LOUD = -22.0
        private const val SLOPE = 2.5
        private const val SOFTEST = 26.0
        private const val SOFT = 9.0

        /** Steps of ten milliseconds after a tone: the end of a word, and the sounds without a tone inside of it. */
        private const val HOLD = 30
        private const val CLOSES = .9f

        private const val STEP = 60
        private const val PAST = 180
        private const val SHORTEST = 15
        private const val LONGEST = 75
        private const val TONE = .6
        private const val SHARP = .3
        private const val STEP_OF_48 = 480.0

        /** Where it is already. An app that is closed and opened again in one process gets another. */
        private var into: Any? = null

        /** The package of the voices calls it for every step. It is there once a line has been opened. */
        fun putIn() {
            try {
                val plugin = Class.forName("com.cloudwebrtc.webrtc.FlutterWebRTCPlugin")
                val controller = plugin.getMethod("getAudioProcessingController")
                    .invoke(plugin.getField("sharedSingleton").get(null)) ?: return
                if (controller === into) return
                val before = controller.javaClass.getField("capturePostProcessing").get(controller)!!
                val step = Class.forName(
                    "com.cloudwebrtc.webrtc.audio.AudioProcessingAdapter\$ExternalAudioFrameProcessing",
                )
                val hush = Hush()
                val ours = Proxy.newProxyInstance(step.classLoader, arrayOf(step)) { self, method, values ->
                    when (method.name) {
                        "process" -> {
                            val sound = (values[2] as ByteBuffer).order(ByteOrder.nativeOrder()).asFloatBuffer()
                            hush.soften(sound, min(values[1] as Int, sound.capacity()))
                            null
                        }
                        "equals" -> self === values[0]
                        "hashCode" -> System.identityHashCode(self)
                        "toString" -> "Hush"
                        else -> null
                    }
                }
                before.javaClass.getMethod("addProcessor", step).invoke(before, ours)
                into = controller
            } catch (error: ReflectiveOperationException) {
                // The call goes on, and a breath is heard.
                Log.e("Nawaina", "Nothing softens a breath: ${error.javaClass.simpleName}")
            }
        }
    }
}
