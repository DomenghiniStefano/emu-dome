package it.domehub.emudome.platform

import android.app.Activity
import android.app.Application
import android.content.Context
import android.hardware.input.InputManager
import android.os.Build
import android.os.Bundle
import android.os.CombinedVibration
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.Window
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

/**
 * Physical controllers (Bluetooth / USB) for Rust's controller thread (Trello #47).
 * Rust (crates/emudome-platform/src/pads/android.rs) registers the native methods and calls
 * [attach] on the UI thread, right after SystemBridge.
 *
 * The activity window's [Window.Callback] is wrapped, so every key and generic motion event is
 * seen before the views: the WebView would otherwise take the d-pad and the face buttons.
 * Only the events of a gamepad or joystick device go to Rust, as raw key codes and axis values
 * (Rust decides what each one is); a key Rust does not read, and every event of any other device
 * (touch, the phone's own back key, keyboards, IME), goes on to the system untouched.
 * Devices come and go through [InputManager.InputDeviceListener]. Everything runs on the UI
 * thread, except [rumble], which Rust's controller thread calls.
 *
 * Rumble (Trello #262): a pad vibrates through its own vibrators (`InputDevice.getVibratorManager()`
 * from Android 12, `InputDevice.getVibrator()` before), never the phone's. Rust decides the
 * amplitude of each one ([rumble]'s [first] and [second], 0 off or 1-255); here they are only played.
 */
object GamepadInput {
    private const val TAG = "EmuDome"

    /** A pad connected: [ranges] holds min and max of each of the attach's axes, NaN if absent. */
    @JvmStatic
    external fun nativePadAdded(
        id: Int,
        name: String?,
        descriptor: String?,
        vendor: Int,
        product: Int,
        ranges: FloatArray,
        battery: Int,
        atStart: Boolean,
        motors: Int,
        amplitudeControl: Boolean,
    )

    @JvmStatic
    external fun nativePadRemoved(id: Int)

    /** A pad's charge read again, 0-100 or -1 when not told; Rust sends an event only on a change. */
    @JvmStatic
    external fun nativePadBattery(id: Int, battery: Int)

    /** True when Rust reads the key: the event is consumed. */
    @JvmStatic
    external fun nativePadKey(id: Int, keyCode: Int, down: Boolean): Boolean

    /** [values] in the attach's axes order. True when Rust knows the pad: the event is consumed. */
    @JvmStatic
    external fun nativePadMotion(id: Int, values: FloatArray): Boolean

    /** The `MotionEvent.AXIS_*` Rust reads, in the order of the values it gets. */
    private var axes = IntArray(0)
    private var values = FloatArray(0)
    /** The pads announced to Rust. */
    private val known = HashSet<Int>()
    private var attached = false

    /** Android has no battery callback for input devices: it is read again every this long. */
    private const val BATTERY_POLL_MS = 60_000L
    private val handler = Handler(Looper.getMainLooper())
    private var inFront = true
    private var batteryScheduled = false
    private val batteryTick = Runnable {
        batteryScheduled = false
        refreshBatteries()
        scheduleBattery()
    }

    /** The timer runs only while the app is in front and a pad is connected. */
    private fun scheduleBattery() {
        val wanted = inFront && known.isNotEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
        if (wanted && !batteryScheduled) {
            batteryScheduled = true
            handler.postDelayed(batteryTick, BATTERY_POLL_MS)
        } else if (!wanted && batteryScheduled) {
            batteryScheduled = false
            handler.removeCallbacks(batteryTick)
        }
    }

    /** Re-reads every known pad's battery and hands it to Rust, which sends only a change. */
    private fun refreshBatteries() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        for (id in known.toList()) {
            val device = InputDevice.getDevice(id) ?: continue
            nativePadBattery(id, battery(device))
        }
    }

    private val lifecycle = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(activity: Activity) {
            inFront = true
            refreshBatteries()
            scheduleBattery()
        }

        override fun onActivityPaused(activity: Activity) {
            inFront = false
            scheduleBattery()
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
        override fun onActivityStarted(activity: Activity) {}
        override fun onActivityStopped(activity: Activity) {}
        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
        override fun onActivityDestroyed(activity: Activity) {}
    }

    /** The vibrators of the pads that have any, by device id. */
    private val motors = ConcurrentHashMap<Int, Motors>()
    private var rumbleWarned = false

    /**
     * Vibrates the pad [id] for [durationMs]: [first] and [second] are the amplitudes of its first
     * and second vibrator, 0 for off or 1-255 (both 0 stops it). Each call replaces the last. False
     * when the pad has no vibrator or the system refuses. Called from Rust's controller thread.
     */
    @JvmStatic
    fun rumble(id: Int, first: Int, second: Int, durationMs: Int): Boolean {
        val pad = motors[id] ?: return false
        return try {
            synchronized(pad) { pad.play(first, second, durationMs.toLong().coerceAtLeast(1)) }
            true
        } catch (e: Exception) {
            if (!rumbleWarned) {
                rumbleWarned = true
                Log.w(TAG, "controller rumble refused: $e")
            }
            false
        }
    }

    /** One pad's vibrators: the first two the device reports, in the order the system gives. */
    private class Motors(
        private val manager: VibratorManager?,
        private val ids: IntArray,
        private val vibrators: List<Vibrator>,
    ) {
        val count get() = vibrators.size
        val amplitudeControl get() = vibrators.all { it.hasAmplitudeControl() }

        /** The amplitudes asked last, to see when one vibrator goes off while the other goes on. */
        private val last = IntArray(2)

        fun play(first: Int, second: Int, durationMs: Long) {
            val wanted = intArrayOf(first.coerceIn(0, 255), second.coerceIn(0, 255))
            if (vibrators.size < 2) wanted[1] = 0
            if (wanted[0] == 0 && wanted[1] == 0) {
                cancel()
                return
            }
            // An effect has no amplitude 0: a vibrator that stops while the other goes on needs
            // everything stopped first.
            if ((wanted[0] == 0 && last[0] != 0) || (wanted[1] == 0 && last[1] != 0)) cancel()
            if (manager != null && vibrators.size > 1) {
                val combined = CombinedVibration.startParallel()
                for (i in 0 until 2) {
                    if (wanted[i] > 0) {
                        combined.addVibrator(ids[i], VibrationEffect.createOneShot(durationMs, wanted[i]))
                    }
                }
                manager.vibrate(combined.combine())
            } else {
                vibrators[0].vibrate(VibrationEffect.createOneShot(durationMs, wanted[0]))
            }
            wanted.copyInto(last)
        }

        fun cancel() {
            if (manager != null) manager.cancel() else vibrators.forEach { it.cancel() }
            last.fill(0)
        }
    }

    /** The pad's own vibrators, or null when it has none. */
    private fun motorsOf(device: InputDevice): Motors? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = device.vibratorManager
                val ids = manager.vibratorIds.take(2)
                val vibrators = ids.map { manager.getVibrator(it) }
                val found = ids.indices.filter { vibrators[it].hasVibrator() }
                if (found.isEmpty()) {
                    null
                } else {
                    Motors(manager, found.map { ids[it] }.toIntArray(), found.map { vibrators[it] })
                }
            } else {
                @Suppress("DEPRECATION")
                val vibrator = device.vibrator
                if (vibrator.hasVibrator()) Motors(null, IntArray(0), listOf(vibrator)) else null
            }
        } catch (e: Exception) {
            Log.w(TAG, "controller vibrators not read: $e")
            null
        }
    }

    /** A pad that went: its vibrators forgotten (it is gone, nothing to stop). */
    private fun forget(id: Int): Boolean {
        motors.remove(id)
        val was = known.remove(id)
        scheduleBattery()
        return was
    }

    @JvmStatic
    fun attach(activity: Activity, axes: IntArray) {
        if (attached) return
        val window = activity.window
        val inner = window?.callback
        if (window == null || inner == null) {
            Log.e(TAG, "controllers: the activity has no window callback to read them from")
            return
        }
        attached = true
        this.axes = axes
        values = FloatArray(axes.size)
        window.callback = PadCallback(inner)
        val input = activity.getSystemService(Context.INPUT_SERVICE) as? InputManager
        if (input == null) {
            Log.e(TAG, "controllers: no InputManager, connections will not be followed")
        } else {
            input.registerInputDeviceListener(listener, Handler(Looper.getMainLooper()))
        }
        activity.application.registerActivityLifecycleCallbacks(lifecycle)
        for (id in InputDevice.getDeviceIds()) {
            val device = InputDevice.getDevice(id) ?: continue
            if (isPad(device)) announce(device, atStart = true)
        }
    }

    /** The activity's own callback, with the pads' events taken first. */
    private class PadCallback(private val inner: Window.Callback) : Window.Callback by inner {
        override fun dispatchKeyEvent(event: KeyEvent): Boolean =
            onKey(event) || inner.dispatchKeyEvent(event)

        override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
            onMotion(event) || inner.dispatchGenericMotionEvent(event)
    }

    private fun onKey(event: KeyEvent): Boolean {
        val device = event.device ?: return false
        if (!isPad(device)) return false
        val down = when (event.action) {
            KeyEvent.ACTION_DOWN -> true
            KeyEvent.ACTION_UP -> false
            else -> return false
        }
        if (device.id !in known) announce(device, atStart = false)
        return nativePadKey(device.id, event.keyCode, down)
    }

    private fun onMotion(event: MotionEvent): Boolean {
        if (!event.isFromSource(InputDevice.SOURCE_JOYSTICK)) return false
        if (event.actionMasked != MotionEvent.ACTION_MOVE) return false
        val device = event.device ?: return false
        if (!isPad(device)) return false
        if (device.id !in known) announce(device, atStart = false)
        for (i in axes.indices) values[i] = event.getAxisValue(axes[i])
        return nativePadMotion(device.id, values)
    }

    /**
     * A gamepad or a joystick, not a virtual device (the navigation bar's back). A keyboard or a
     * TV remote with arrow keys reports SOURCE_DPAD only: it stays the system's.
     */
    private fun isPad(device: InputDevice): Boolean {
        if (device.isVirtual) return false
        val sources = device.sources
        return (sources and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
            (sources and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
    }

    private fun announce(device: InputDevice, atStart: Boolean) {
        val ranges = FloatArray(axes.size * 2) { Float.NaN }
        for ((i, axis) in axes.withIndex()) {
            val range = device.getMotionRange(axis, InputDevice.SOURCE_JOYSTICK) ?: continue
            ranges[2 * i] = range.min
            ranges[2 * i + 1] = range.max
        }
        known.add(device.id)
        scheduleBattery()
        val pad = motorsOf(device)
        if (pad == null) motors.remove(device.id) else motors[device.id] = pad
        nativePadAdded(
            device.id,
            device.name,
            device.descriptor,
            device.vendorId,
            device.productId,
            ranges,
            battery(device),
            atStart,
            pad?.count ?: 0,
            pad?.amplitudeControl ?: false,
        )
    }

    /** The charge, 0–100, or -1 when the device does not tell (or before Android 12). */
    private fun battery(device: InputDevice): Int {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return -1
        return try {
            val state = device.batteryState
            val capacity = state.capacity
            if (!state.isPresent || capacity.isNaN()) -1 else (capacity * 100).roundToInt().coerceIn(0, 100)
        } catch (e: Exception) {
            Log.w(TAG, "controller battery not read: $e")
            -1
        }
    }

    private val listener = object : InputManager.InputDeviceListener {
        override fun onInputDeviceAdded(deviceId: Int) {
            val device = InputDevice.getDevice(deviceId) ?: return
            if (isPad(device) && deviceId !in known) announce(device, atStart = false)
        }

        override fun onInputDeviceRemoved(deviceId: Int) {
            if (forget(deviceId)) nativePadRemoved(deviceId)
        }

        override fun onInputDeviceChanged(deviceId: Int) {
            val device = InputDevice.getDevice(deviceId)
            if (device != null && isPad(device)) {
                if (deviceId !in known) announce(device, atStart = false)
                else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) nativePadBattery(deviceId, battery(device))
            } else if (forget(deviceId)) {
                nativePadRemoved(deviceId)
            }
        }
    }
}
