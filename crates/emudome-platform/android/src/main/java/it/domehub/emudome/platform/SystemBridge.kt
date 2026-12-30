package it.domehub.emudome.platform

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.util.Log
import android.view.View
import android.view.Window
import android.view.WindowInsets
import android.view.WindowInsetsController
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContract
import androidx.activity.result.contract.ActivityResultContracts
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.SyncFailedException
import java.util.concurrent.ExecutionException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicInteger

/**
 * What the system asks of EmuDome outside the page, and the games it hands over as documents.
 * Rust (crates/emudome-platform/src/android.rs) registers [nativeBackPressed] and calls [attach]
 * on the UI thread once the WebView exists; the document calls come from any thread.
 *
 * - Back: the back button / gesture goes to Rust, which routes it as the controller's menu
 *   button (in game) or its B (anywhere else). At the shell's root the interface asks for
 *   [moveToBack] (Rust's `move_to_background`).
 * - Games as `content://` documents: «Open with» at start ([launchIntent]) and while the app runs
 *   (the activity's new intents, [nativeNewIntent]; both read by Rust's `parse_launch_intent`), and
 *   [openDocument], which gives Rust a file descriptor (no copy: a 3DS game is GBs).
 * - The system's pickers (Trello #47): a folder of games ([pickTree], `ACTION_OPEN_DOCUMENT_TREE`)
 *   or one game file ([pickDocument], `ACTION_OPEN_DOCUMENT`), or one image ([pickImage]: a
 *   cover or a background), or one save file to import ([pickSave], every file offered), answered through
 *   [nativeDocumentPicked]; several game files to add to the library ([pickDocuments]), answered
 *   through [nativeDocumentsPicked]; a picked folder's documents listed one folder per call
 *   ([listTree]), a document picked on its own read by [documentEntry].
 * - Saving a file where the user chooses (Trello #314): [pickCreate] (`ACTION_CREATE_DOCUMENT`) creates
 *   the document, [writeDocument] copies the bytes Rust prepared into it, [deleteDocument] takes it
 *   away when that fails.
 */
object SystemBridge {
    private const val TAG = "EmuDome"

    /** The back button or gesture, on the UI thread. */
    @JvmStatic
    external fun nativeBackPressed()

    /** A picker's answer: the document or tree picked and its display name, or nulls (cancelled). */
    @JvmStatic
    external fun nativeDocumentPicked(uri: String?, name: String?)

    /**
     * A picker of several documents answered: URI and display name of each, flattened ("" when
     * the name is not known), or null (cancelled).
     */
    @JvmStatic
    external fun nativeDocumentsPicked(fields: Array<String>?)

    /** An intent reached the running activity ([intentFields]'s three strings), on the UI thread. */
    @JvmStatic
    external fun nativeNewIntent(fields: Array<String>)

    @JvmStatic
    fun attach(activity: Activity) {
        val owner = activity as? ComponentActivity ?: run {
            Log.e(TAG, "not a ComponentActivity: the back button keeps the system's default")
            return
        }
        // «Open with» / `am start` while the app runs (the activity is singleTask): the activity's
        // `onNewIntent` reaches this listener (ComponentActivity dispatches it), so the generated
        // MainActivity needs no code of its own. Rust decides whether the intent holds a game.
        owner.addOnNewIntentListener { intent -> nativeNewIntent(intentFields(intent)) }
        // The dispatcher asks the newest enabled callback first. Tauri's app plugin adds its own
        // (WebView history, else the activity's default) when it loads, which is expected before
        // the WebView reaches Rust and this call: to be confirmed on a device (Trello #14).
        owner.onBackPressedDispatcher.addCallback(owner, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = nativeBackPressed()
        })
    }

    /**
     * Back at the shell's root (Trello #29): what the system's back does at an app's first
     * screen, without finishing the activity: the task goes behind the others, the app keeps
     * running (a game's data is already flushed by `onPause`). Called from any thread.
     */
    @JvmStatic
    fun moveToBack(activity: Activity) {
        activity.runOnUiThread { activity.moveTaskToBack(true) }
    }

    /**
     * The system bars (Trello #131, Rust's `set_immersive`): hidden while a game is open, the whole
     * screen the game's (a swipe shows them for a moment), shown again in the shell, which then
     * lays itself out inside their insets (the page's `env(safe-area-inset-*)`). Applied again
     * each time the window gets the focus back (the notification shade, another app, a system
     * dialog can leave the bars shown). Before Android 11 nothing changes: the bars stay as the
     * system shows them. Called from any thread.
     */
    @JvmStatic
    fun setImmersive(activity: Activity, on: Boolean) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        immersive = on
        activity.runOnUiThread {
            if (!focusWatched) {
                focusWatched = true
                activity.window.decorView.viewTreeObserver.addOnWindowFocusChangeListener { focused ->
                    if (focused) applyBars(activity)
                }
            }
            applyBars(activity)
        }
    }

    /**
     * The bars' icons for the ground the page draws under them (Rust's `set_light_bars`): dark icons
     * over a light ground ([light], the Chiaro theme), light icons over a dark one (the startup
     * splash, Scuro, Nero), whatever the system's own dark mode says. The bars themselves stay
     * transparent with no scrim (MainActivity's `enableEdgeToEdge`, which starts with light icons
     * for the splash): the contrast scrim of the 3-button navigation is kept off here too. Called
     * from any thread.
     */
    @JvmStatic
    fun setLightBars(activity: Activity, light: Boolean) {
        activity.runOnUiThread { applyBarIcons(activity.window, light) }
    }

    // Before Android 11 the icons are the decor view's flags (deprecated since, still honoured there).
    @Suppress("DEPRECATION")
    private fun applyBarIcons(window: Window, light: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val controller = window.insetsController ?: return
            val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            controller.setSystemBarsAppearance(if (light) mask else 0, mask)
        } else {
            val view = window.decorView
            val flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            view.systemUiVisibility = if (light) view.systemUiVisibility or flags else view.systemUiVisibility and flags.inv()
        }
    }

    /**
     * The screen's orientation while a game is open (Trello #313, Rust's `set_orientation`):
     * 1 upright and 2 on its side, each following the sensor for both ways up, anything else gives
     * the choice back to the system (the shell's). Called from any thread.
     */
    @JvmStatic
    fun setRequestedOrientation(activity: Activity, mode: Int) {
        val orientation = when (mode) {
            1 -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            2 -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
        activity.runOnUiThread { activity.requestedOrientation = orientation }
    }

    /** Whether the bars are wanted hidden ([setImmersive]); read on the UI thread. */
    @Volatile
    private var immersive = false

    /** The window's focus listener is added once (UI thread only). */
    private var focusWatched = false

    private fun applyBars(activity: Activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        val controller = activity.window.insetsController ?: return
        if (immersive) {
            controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsets.Type.systemBars())
        } else {
            controller.show(WindowInsets.Type.systemBars())
        }
    }

    /**
     * What an intent says, for Rust's `parse_launch_intent` (which decides what game it hands
     * over, the same rule for the launch intent and a new one): its action, its `game` extra (adb)
     * and its data URI (the document of «Open with»), each "" when it has none.
     */
    private fun intentFields(intent: Intent?): Array<String> = arrayOf(
        intent?.action ?: "",
        intent?.getStringExtra("game") ?: "",
        intent?.data?.toString() ?: "",
    )

    /** The intent the app was started with, as [intentFields] gives it. */
    @JvmStatic
    fun launchIntent(activity: Activity): Array<String> = intentFields(activity.intent)

    /** [openDocument]'s answers when it fails (Rust's `content::open_failure` reads them). */
    private const val OPEN_FAILED = -1
    private const val OPEN_NOT_FOUND = -2
    private const val OPEN_PERMISSION_DENIED = -3

    /**
     * Opens [uri] for reading: a file descriptor the caller owns and closes, or a negative code
     * (logged) saying why not: [OPEN_NOT_FOUND] the document is gone, [OPEN_PERMISSION_DENIED]
     * the system refused it (the permission was taken back), [OPEN_FAILED] anything else.
     * Takes the persistable permission first when one was granted, so the game opens again after
     * a restart.
     */
    @JvmStatic
    fun openDocument(context: Context, uri: String): Int = openRead(context, uri, keep = true)

    /**
     * Opens [uri] for reading once, as [openDocument] but without keeping its permission: a picked
     * image (a cover, a background), read right away and never opened again.
     */
    @JvmStatic
    fun openOnce(context: Context, uri: String): Int = openRead(context, uri, keep = false)

    private fun openRead(context: Context, uri: String, keep: Boolean): Int {
        return try {
            val parsed = Uri.parse(uri)
            if (keep) keepPermission(context, parsed)
            context.contentResolver.openFileDescriptor(parsed, "r")?.detachFd() ?: OPEN_FAILED
        } catch (e: Exception) {
            Log.w(TAG, "document not opened: $uri: $e")
            openFailure(e)
        }
    }

    /** [openDocumentWithin]'s answer when the provider did not open the document in time. */
    private const val OPEN_TIMED_OUT = -4

    /** The state of one [openDocumentWithin]: waiting, answered in time, or given up on. */
    private const val OPEN_PENDING = 0
    private const val OPEN_ANSWERED = 1
    private const val OPEN_ABANDONED = 2

    /** The threads [openDocumentWithin] opens on: daemons, as a provider may never answer. */
    private val openers: ExecutorService = Executors.newCachedThreadPool { task ->
        Thread(task, "emudome-open").apply { isDaemon = true }
    }

    /**
     * [openDocument] with a deadline: a cloud provider (Google Drive's) downloads the whole file
     * before it answers, so a big ROM, a slow link or no network blocks the open for as long as it
     * takes. After [timeoutMs] the open is cancelled (the [CancellationSignal] the provider may
     * honour) and given up on, answering [OPEN_TIMED_OUT]: a provider that ignores the signal
     * keeps its own thread, and the descriptor it answers with later is closed, never leaked.
     * The library scan uses it; starting a game waits as long as the provider takes
     * ([openDocument]).
     */
    @JvmStatic
    fun openDocumentWithin(context: Context, uri: String, timeoutMs: Long): Int {
        val signal = CancellationSignal()
        val state = AtomicInteger(OPEN_PENDING)
        val parsed = Uri.parse(uri)
        val opening = openers.submit<ParcelFileDescriptor?> {
            keepPermission(context, parsed)
            val opened = context.contentResolver.openFileDescriptor(parsed, "r", signal)
            if (!state.compareAndSet(OPEN_PENDING, OPEN_ANSWERED)) {
                // Answered after the caller gave up: nobody will read it.
                opened?.close()
                null
            } else {
                opened
            }
        }
        return try {
            opening.get(timeoutMs, TimeUnit.MILLISECONDS)?.detachFd() ?: OPEN_FAILED
        } catch (e: TimeoutException) {
            if (state.compareAndSet(OPEN_PENDING, OPEN_ABANDONED)) {
                signal.cancel()
                Log.w(TAG, "document not opened in $timeoutMs ms: $uri")
                OPEN_TIMED_OUT
            } else {
                // It answered between the wait ending and now.
                try {
                    opening.get()?.detachFd() ?: OPEN_FAILED
                } catch (late: Exception) {
                    Log.w(TAG, "document not opened: $uri: $late")
                    openFailure(late)
                }
            }
        } catch (e: ExecutionException) {
            val cause = e.cause ?: e
            Log.w(TAG, "document not opened: $uri: $cause")
            openFailure(cause)
        } catch (e: Exception) {
            Log.w(TAG, "document not opened: $uri: $e")
            openFailure(e)
        }
    }

    /** How deep [openFailure] follows an exception's causes. */
    private const val CAUSE_DEPTH = 8

    /**
     * The [openRead] failure code for [e]: [OPEN_NOT_FOUND] or [OPEN_PERMISSION_DENIED] when a
     * `FileNotFoundException` or a `SecurityException` is [e] itself or one of its causes (the
     * first one found wins), [OPEN_FAILED] otherwise. Providers wrap the real failure: the
     * ExternalStorageProvider answers a document of a picked tree whose file is gone with
     * `IllegalArgumentException: Failed to determine if primary:… is child of primary:…:
     * java.io.FileNotFoundException: Missing file for primary:… at /storage/emulated/0/…`, the
     * `FileNotFoundException` only in the message, no cause set; such a message counts as not
     * found too. At most [CAUSE_DEPTH] levels, a cause seen before ends the walk.
     */
    private fun openFailure(e: Throwable): Int {
        val seen = HashSet<Throwable>()
        var current: Throwable? = e
        var depth = 0
        while (current != null && depth < CAUSE_DEPTH && seen.add(current)) {
            when {
                current is FileNotFoundException -> return OPEN_NOT_FOUND
                current is SecurityException -> return OPEN_PERMISSION_DENIED
                current is IllegalArgumentException &&
                    current.message?.contains("FileNotFoundException") == true -> return OPEN_NOT_FOUND
            }
            current = current.cause
            depth++
        }
        return OPEN_FAILED
    }

    /** The document's file name as its provider tells it, or null. */
    @JvmStatic
    fun displayName(context: Context, uri: String): String? {
        return try {
            context.contentResolver
                .query(Uri.parse(uri), arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
        } catch (e: Exception) {
            Log.w(TAG, "document name not read: $uri: $e")
            null
        }
    }

    /**
     * The text of a file packaged in the APK's assets ([path] relative to the assets' root: the
     * licence texts, `emudomeLicences` in build.gradle.kts), decoded as UTF-8 with the bytes the
     * file holds; null when the APK has no such file. Any thread.
     */
    @JvmStatic
    fun assetText(context: Context, path: String): String? {
        return try {
            context.assets.open(path).use { String(it.readBytes(), Charsets.UTF_8) }
        } catch (e: Exception) {
            Log.w(TAG, "asset not read: $path: $e")
            null
        }
    }

    /**
     * A one-shot vibration for a touch control's press (Trello #29, `touch.thapt`): [millis] long
     * at [amplitude] (1–255). A device without a vibrator, or a failure, only logs. Any thread.
     */
    @JvmStatic
    fun vibrate(context: Context, millis: Long, amplitude: Int) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(VibratorManager::class.java)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Vibrator::class.java)
            }
            if (vibrator == null || !vibrator.hasVibrator()) return
            vibrator.vibrate(VibrationEffect.createOneShot(millis, amplitude.coerceIn(1, 255)))
        } catch (e: Exception) {
            Log.w(TAG, "no vibration: $e")
        }
    }

    /** The picker shown now, unregistered once it answered or when another one replaces it. */
    private var picker: ActivityResultLauncher<*>? = null

    private const val PICKER_KEY = "emudome-document-picker"

    /**
     * Shows the system's folder picker (`ACTION_OPEN_DOCUMENT_TREE`). The folder picked keeps its
     * read permission across restarts (persisted); its tree URI and display name reach Rust
     * through [nativeDocumentPicked], from a background thread (the name is a provider query).
     * [start], a tree picked before (null: where the system chooses), is where the picker opens
     * (`EXTRA_INITIAL_URI`, set by the contract), so the same folder is picked again with one
     * tap (Trello #141). Any thread.
     */
    @JvmStatic
    fun pickTree(activity: Activity, start: String?) {
        val initial = start?.let { treeRoot(it) }
        showPicker(activity, ActivityResultContracts.OpenDocumentTree(), initial) { uri ->
            persistRead(activity, uri)
            uri.toString() to treeName(activity, uri.toString())
        }
    }

    /**
     * Shows the system's file picker (`ACTION_OPEN_DOCUMENT`) for one game file. ROM files have no
     * registered MIME types, so every file is offered (MIME type any); Rust checks the extension.
     * The document keeps its read permission across restarts (persisted), so a game opened from
     * it opens again from the library. Any thread.
     */
    @JvmStatic
    fun pickDocument(activity: Activity) {
        showPicker(activity, ActivityResultContracts.OpenDocument(), arrayOf("*/*")) { uri ->
            persistRead(activity, uri)
            uri.toString() to displayName(activity, uri.toString())
        }
    }

    /**
     * Shows the system's file picker (`ACTION_OPEN_DOCUMENT`) for one image: PNG, JPEG or WebP, the
     * formats a cover is made from (Rust checks the bytes). Read once, right after the pick, so its
     * permission is not persisted. Any thread.
     */
    @JvmStatic
    fun pickImage(activity: Activity) {
        showPicker(
            activity,
            ActivityResultContracts.OpenDocument(),
            arrayOf("image/png", "image/jpeg", "image/webp"),
        ) { uri ->
            uri.toString() to displayName(activity, uri.toString())
        }
    }

    /**
     * Shows the system's file picker (`ACTION_OPEN_DOCUMENT`) for one save file. Saves have no MIME
     * type, so every file is offered (Rust checks the extension and the bytes). Read once, right
     * after the pick, so its permission is not persisted. Any thread.
     */
    @JvmStatic
    fun pickSave(activity: Activity) {
        showPicker(activity, ActivityResultContracts.OpenDocument(), arrayOf("*/*")) { uri ->
            uri.toString() to displayName(activity, uri.toString())
        }
    }

    /**
     * Shows the system's «save as» picker (`ACTION_CREATE_DOCUMENT`, Trello #314) proposing [name]
     * and [mime] as the file's type (`application/octet-stream` keeps the name as it is: for a type
     * the provider does not know from the name's extension it appends its own). The provider
     * creates the document, empty, where the user chooses; this app may write it until its process
     * ends (the temporary permission of the result, never persisted). Answered through
     * [nativeDocumentPicked] with its URI and display name, nulls when cancelled. Written by
     * [writeDocument], which deletes it when that fails. Any thread.
     */
    @JvmStatic
    fun pickCreate(activity: Activity, name: String, mime: String) {
        showPicker(activity, ActivityResultContracts.CreateDocument(mime), name) { uri ->
            uri.toString() to displayName(activity, uri.toString())
        }
    }

    /** Copy buffer of [writeDocument]. */
    private const val COPY_BUFFER = 64 * 1024

    /** [writeDocument]'s answer when the document was written. */
    private const val WRITE_OK = 0

    /**
     * Writes the file at [source] (the bytes Rust prepared in the cache, already fsynced) into the
     * document [uri] that [pickCreate] created: opened with `"wt"` (truncated), copied through its
     * descriptor, fsynced where the provider's descriptor allows it (a pipe or a proxy answers
     * `SyncFailedException`: logged, the close then reports the provider's status) and closed, which
     * throws when the provider reports a failure. Any failure deletes the document, so the user is
     * left with no empty or half-written file, and answers a negative code as [openDocument]
     * does ([OPEN_NOT_FOUND], [OPEN_PERMISSION_DENIED], [OPEN_FAILED]); [WRITE_OK] when written.
     * Not on the UI thread.
     */
    @JvmStatic
    fun writeDocument(context: Context, uri: String, source: String): Int {
        val parsed = Uri.parse(uri)
        var pfd: ParcelFileDescriptor? = null
        return try {
            pfd = context.contentResolver.openFileDescriptor(parsed, "wt")
                ?: throw FileNotFoundException("the provider gave no descriptor")
            val out = FileOutputStream(pfd.fileDescriptor)
            FileInputStream(source).use { input ->
                val buffer = ByteArray(COPY_BUFFER)
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    out.write(buffer, 0, read)
                }
            }
            out.flush()
            try {
                out.fd.sync()
            } catch (e: SyncFailedException) {
                Log.i(TAG, "document $uri cannot be synced, its provider's close decides: $e")
            }
            // The close, not a stream's: it reports a provider that failed to store the bytes.
            pfd.close()
            pfd = null
            WRITE_OK
        } catch (e: Exception) {
            Log.w(TAG, "document not written: $uri: $e")
            try {
                pfd?.close()
            } catch (closing: Exception) {
                Log.i(TAG, "descriptor of $uri closed with $closing")
            }
            deleteDocument(context, uri)
            openFailure(e)
        }
    }

    /**
     * Deletes the document [uri] a picker created (a save that failed). True when it is gone;
     * false (logged) when the provider could not.
     */
    @JvmStatic
    fun deleteDocument(context: Context, uri: String): Boolean {
        return try {
            DocumentsContract.deleteDocument(context.contentResolver, Uri.parse(uri))
        } catch (e: Exception) {
            Log.w(TAG, "document not deleted: $uri: $e")
            false
        }
    }

    /**
     * Shows the system's file picker (`ACTION_OPEN_DOCUMENT`, several files at once) for game
     * files to add to the library: every file offered (ROMs have no registered MIME types; Rust
     * checks the extension). Each document keeps its read permission across restarts (persisted),
     * so the library finds it again at every scan. Unlike a folder, a file can be picked from
     * `Download` (Android 11+ refuses that folder as a tree). Any thread.
     */
    @JvmStatic
    fun pickDocuments(activity: Activity) {
        launchPicker(
            activity,
            ActivityResultContracts.OpenMultipleDocuments(),
            arrayOf("*/*"),
            cancelled = { nativeDocumentsPicked(null) },
        ) { uris ->
            val fields = ArrayList<String>(uris.size * 2)
            for (uri in uris) {
                persistRead(activity, uri)
                fields.add(uri.toString())
                fields.add(displayName(activity, uri.toString()) ?: "")
            }
            nativeDocumentsPicked(if (uris.isEmpty()) null else fields.toTypedArray())
        }
    }

    /** A picker of one document, answered through [nativeDocumentPicked]. */
    private fun <I> showPicker(
        activity: Activity,
        contract: ActivityResultContract<I, Uri?>,
        input: I,
        answer: (Uri) -> Pair<String, String?>,
    ) {
        launchPicker(activity, contract, input, cancelled = { nativeDocumentPicked(null, null) }) { uri ->
            val picked = try {
                uri?.let(answer)
            } catch (e: Exception) {
                Log.w(TAG, "picked document not read: $uri: $e")
                null
            }
            nativeDocumentPicked(picked?.first, picked?.second)
        }
    }

    /**
     * Shows a picker; [answer] gets its result on a background thread (it may query the
     * provider). [cancelled] when it cannot be shown.
     */
    private fun <I, O> launchPicker(
        activity: Activity,
        contract: ActivityResultContract<I, O>,
        input: I,
        cancelled: () -> Unit,
        answer: (O) -> Unit,
    ) {
        val owner = activity as? ComponentActivity ?: run {
            Log.e(TAG, "not a ComponentActivity: no picker")
            cancelled()
            return
        }
        activity.runOnUiThread {
            try {
                picker?.unregister()
                // Registered without a lifecycle owner (allowed once the activity started) and
                // unregistered by hand. The activity is not recreated on rotation
                // (configChanges in the app's manifest), so the answer comes back here.
                val launcher = owner.activityResultRegistry.register(PICKER_KEY, contract) { result ->
                    picker?.unregister()
                    picker = null
                    Thread {
                        try {
                            answer(result)
                        } catch (e: Exception) {
                            Log.w(TAG, "picker's answer not read: $e")
                            cancelled()
                        }
                    }.start()
                }
                picker = launcher
                launcher.launch(input)
            } catch (e: Exception) {
                Log.e(TAG, "picker not shown: $e")
                cancelled()
            }
        }
    }

    /** Persists the read permission of a picked document or tree (logged when refused). */
    private fun persistRead(context: Context, uri: Uri) {
        try {
            context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (e: SecurityException) {
            Log.w(TAG, "read permission not persisted for $uri (lost at the next start): $e")
        }
    }

    /**
     * The root folder of the tree [tree] as a document URI, the form the picker's
     * `EXTRA_INITIAL_URI` takes; null (the picker opens where the system chooses) when [tree] is
     * not a tree URI.
     */
    private fun treeRoot(tree: String): Uri? {
        return try {
            val treeUri = Uri.parse(tree)
            DocumentsContract.buildDocumentUri(
                treeUri.authority,
                DocumentsContract.getTreeDocumentId(treeUri),
            )
        } catch (e: Exception) {
            Log.w(TAG, "picker not opened on $tree: $e")
            null
        }
    }

    /** The display name of a picked folder (its root document), or null when it cannot be read. */
    @JvmStatic
    fun treeName(context: Context, tree: String): String? {
        return try {
            val treeUri = Uri.parse(tree)
            val root = DocumentsContract.buildDocumentUriUsingTree(
                treeUri,
                DocumentsContract.getTreeDocumentId(treeUri),
            )
            context.contentResolver
                .query(root, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)
                ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
        } catch (e: Exception) {
            Log.w(TAG, "folder name not read: $tree: $e")
            null
        }
    }

    /**
     * The children of one folder of a picked tree: [dir] is a document URI of the tree (one this
     * call returned), or null for the tree's root. One provider query per folder: "loading" or
     * "ready" first (a cloud provider answers a folder it is still fetching empty or in part,
     * `EXTRA_LOADING`), then five strings per child: document URI, display name, size, last
     * modified (Unix ms, "0" when unknown), "d" for a folder or "f". Null when the folder cannot
     * be listed (permission revoked, folder deleted): Rust reports it unreachable. Not on the UI
     * thread.
     */
    @JvmStatic
    fun listTree(context: Context, tree: String, dir: String?): Array<String>? {
        return try {
            val treeUri = Uri.parse(tree)
            val parent = if (dir == null) {
                DocumentsContract.getTreeDocumentId(treeUri)
            } else {
                DocumentsContract.getDocumentId(Uri.parse(dir))
            }
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parent)
            val columns = arrayOf(
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_SIZE,
                DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
            )
            context.contentResolver.query(children, columns, null, null, null)?.use { c ->
                val loading = c.extras?.getBoolean(DocumentsContract.EXTRA_LOADING) == true
                val out = ArrayList<String>(1 + c.count * 5)
                out.add(if (loading) "loading" else "ready")
                while (c.moveToNext()) {
                    val id = c.getString(0) ?: continue
                    out.add(DocumentsContract.buildDocumentUriUsingTree(treeUri, id).toString())
                    out.add(c.getString(1) ?: "")
                    out.add(if (c.isNull(2)) "0" else c.getLong(2).toString())
                    out.add(if (c.isNull(3)) "0" else c.getLong(3).toString())
                    out.add(if (c.getString(4) == DocumentsContract.Document.MIME_TYPE_DIR) "d" else "f")
                }
                out.toTypedArray()
            }
        } catch (e: Exception) {
            Log.w(TAG, "folder not listed: $tree ${dir ?: "(root)"}: $e")
            null
        }
    }

    /**
     * A document picked on its own (a game file added with «Aggiungi dei file»), as [listTree]
     * gives a folder's children: its URI, display name, size, last modified (Unix ms, "0" when
     * unknown), "d" or "f". Null when it cannot be read (its permission given back, the file
     * gone): Rust marks its game unavailable. Not on the UI thread.
     */
    @JvmStatic
    fun documentEntry(context: Context, uri: String): Array<String>? {
        return try {
            val columns = arrayOf(
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_SIZE,
                DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
            )
            context.contentResolver.query(Uri.parse(uri), columns, null, null, null)?.use { c ->
                if (!c.moveToFirst()) return null
                arrayOf(
                    uri,
                    c.getString(0) ?: "",
                    if (c.isNull(1)) "0" else c.getLong(1).toString(),
                    if (c.isNull(2)) "0" else c.getLong(2).toString(),
                    if (c.getString(3) == DocumentsContract.Document.MIME_TYPE_DIR) "d" else "f",
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "document not read: $uri: $e")
            null
        }
    }

    /**
     * Whether the app still holds the persisted read permission of the picked tree [tree].
     * Android takes it back when the app is uninstalled, even with its data kept: the library
     * still has the tree URI, but listing it fails. Not on the UI thread.
     */
    @JvmStatic
    fun treePermitted(context: Context, tree: String): Boolean {
        val uri = Uri.parse(tree)
        return context.contentResolver.persistedUriPermissions.any { it.uri == uri && it.isReadPermission }
    }

    /** Gives back the persisted read permission of a folder that left the library. */
    @JvmStatic
    fun releaseTree(context: Context, tree: String) {
        try {
            context.contentResolver.releasePersistableUriPermission(
                Uri.parse(tree),
                Intent.FLAG_GRANT_READ_URI_PERMISSION,
            )
        } catch (e: Exception) {
            Log.i(TAG, "no permission to give back for $tree: $e")
        }
    }

    /**
     * Keeps the read permission across restarts. Only a document picked with
     * `ACTION_OPEN_DOCUMENT` carries a persistable one; the others (the interface's picker today,
     * `ACTION_GET_CONTENT`, and most «Open with») are read only while the app runs.
     */
    private fun keepPermission(context: Context, uri: Uri) {
        // A document of a picked folder reads through the folder's persisted permission.
        if (DocumentsContract.isTreeUri(uri)) return
        try {
            context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (e: SecurityException) {
            Log.i(TAG, "no persistable permission for $uri")
        }
    }
}
