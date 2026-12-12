// EmuDome's Android glue: the SurfaceView under the WebView, the back button, games as documents
// (see ../src/android.rs), the controllers (../src/pads/android.rs), the Drive sign-in (../src/cloud.rs),
// Google Play's in-app updates (../src/updater.rs).
// Included in the app's Gradle project by tauri-build (DEP_EMUDOME_PLATFORM_ANDROID_LIBRARY_PATH).
import groovy.json.JsonSlurper
import java.security.MessageDigest
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

// The libretro cores packaged in the APK: exactly the files cores.lock (repo root) lists for an
// Android ABI of a shipped core, sha256-checked, copied into build/emudome-cores/jniLibs/<abi>/.
// A core whose Android build says `ship_debug: true` (an entry of a shipped core) goes into a debug
// APK only, never a release one; emudome-platform's `core_shipped` answers the same way (cores.rs
// `ships`). Nothing else in cores/android/ is packaged. A file with the wrong hash fails every
// build; a missing file fails a release build and only warns in a debug one (development without
// cores keeps working).
// Their licence texts, EmuDome's own and the source offer are the APK's assets, from the list
// licence-assets.json (generated from cores.lock by scripts/cores.mjs, which holds it equal to
// the lock): see emudomeLicences below.
// scripts/fetch-cores-android.ps1 puts the files in place (it downloads the cores cores.lock pins
// as upstream builds and builds the ones it marks `built`, mGBA and melonDS DS, from source: the hashes are checked
// the same way); scripts/cores.mjs is the desktop side.
val repoRoot: File = projectDir.resolve("../../..").canonicalFile
val coresOut: File = layout.buildDirectory.dir("emudome-cores").get().asFile
val licencesOut: File = layout.buildDirectory.dir("emudome-licences").get().asFile

data class PackagedFile(val from: File, val into: String, val sha256: String?, val debugOnly: Boolean = false)

val releaseRequested = gradle.startParameter.taskNames.any { it.contains("release", ignoreCase = true) }

@Suppress("UNCHECKED_CAST")
fun packagedCoreFiles(): List<PackagedFile> {
    val lock = JsonSlurper().parse(repoRoot.resolve("cores.lock")) as Map<String, Any?>
    val cores = lock["cores"] as Map<String, Map<String, Any?>>
    return cores.values.flatMap { core ->
        val builds = core["builds"] as Map<String, Map<String, Any?>>
        val shipped = { build: Map<String, Any?> ->
            core["ship"] == true && (!releaseRequested || build["ship_debug"] != true)
        }
        val packaged = builds.filter { (platform, build) -> platform.startsWith("android-") && shipped(build) }
        packaged.flatMap { (platform, build) ->
            val abi = platform.removePrefix("android-")
            val library = build["library"] as Map<String, String>
            listOf(
                PackagedFile(
                    repoRoot.resolve("cores/android/$abi/${library["file"]}"),
                    "jniLibs/$abi/${library["file"]}",
                    library["sha256"],
                ),
            )
        }
    }
}

// The licence texts: exactly the files licence-assets.json lists, as the APK's assets, byte for byte.
// An entry with a sha256 is checked first; `debug_only` ones (a `ship_debug` core's) are left out of a
// release, as its library is.
@Suppress("UNCHECKED_CAST")
fun packagedLicenceFiles(): List<PackagedFile> {
    val list = JsonSlurper().parse(projectDir.resolve("licence-assets.json")) as Map<String, Any?>
    val assets = list["assets"] as List<Map<String, Any?>>
    return assets
        .map {
            PackagedFile(
                repoRoot.resolve(it["from"] as String),
                "assets/${it["into"] as String}",
                it["sha256"] as String?,
                it["debug_only"] == true,
            )
        }
        .filter { !releaseRequested || !it.debugOnly }
}

fun sha256Of(file: File): String =
    MessageDigest.getInstance("SHA-256").digest(file.readBytes()).joinToString("") { "%02x".format(it) }

/** Copies [files] under [out]: a wrong hash fails the build, a missing file a release one (a debug one warns). */
fun copyChecked(task: Task, files: List<PackagedFile>, out: File, what: String, fetch: String) {
    out.deleteRecursively()
    val missing = files.filter { !it.from.isFile }
    val wrong = files.filter { it.from.isFile && it.sha256 != null && sha256Of(it.from) != it.sha256 }
    if (wrong.isNotEmpty()) {
        throw GradleException("$what not matching cores.lock ($fetch): " + wrong.joinToString { it.from.path })
    }
    if (missing.isNotEmpty()) {
        val message = "$what missing ($fetch): " + missing.joinToString { it.from.path }
        if (releaseRequested) throw GradleException(message)
        task.logger.warn("warning: $message; this debug APK goes without them")
    }
    files.filter { it.from.isFile }.forEach { it.from.copyTo(out.resolve(it.into), overwrite = true) }
}

val emudomeCores = tasks.register("emudomeCores") {
    description = "Copies the cores listed in cores.lock into the APK sources, sha256-checked."
    inputs.file(repoRoot.resolve("cores.lock"))
    inputs.dir(repoRoot.resolve("cores")).optional()
    // A debug APK's cores (with the `ship_debug` ones) are never taken as a release's up to date.
    inputs.property("release", releaseRequested)
    outputs.dir(coresOut)
    doLast {
        copyChecked(this, packagedCoreFiles(), coresOut, "Cores", "run scripts/fetch-cores-android.ps1")
    }
}

// The licence texts of the APK (Trello #322): EmuDome's LICENSE (as LICENSE.txt), THIRD_PARTY.md, the
// cores' source offer cores/SOURCES.md, and the licences of the shipped cores (cores/notices/), under
// the paths the desktop packages give them (the licences page reads both the same way, about.rs).
val emudomeLicences = tasks.register("emudomeLicences") {
    description = "Copies the licence texts licence-assets.json lists into the APK's assets, byte for byte."
    inputs.file(projectDir.resolve("licence-assets.json"))
    inputs.files(
        repoRoot.resolve("LICENSE"),
        repoRoot.resolve("THIRD_PARTY.md"),
        repoRoot.resolve("cores/SOURCES.md"),
    )
    inputs.dir(repoRoot.resolve("cores/notices")).optional()
    inputs.property("release", releaseRequested)
    outputs.dir(licencesOut)
    doLast {
        copyChecked(this, packagedLicenceFiles(), licencesOut, "Licence texts", "run scripts/fetch-cores-android.ps1")
    }
}

android {
    namespace = "it.domehub.emudome.platform"
    compileSdk = 36

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("consumer-rules.pro")
    }

    sourceSets {
        getByName("main") {
            jniLibs.srcDir(coresOut.resolve("jniLibs"))
            assets.srcDir(licencesOut.resolve("assets"))
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

tasks.named("preBuild") { dependsOn(emudomeCores, emudomeLicences) }

dependencies {
    // SystemBridge.kt: the back dispatcher (ComponentActivity, OnBackPressedCallback). compileOnly: the app
    // already ships AndroidX Activity (app/src-tauri/gen/android/app/build.gradle.kts, the same
    // version), so this library adds nothing to the APK and never moves the app's version.
    compileOnly("androidx.activity:activity:1.10.1")
    // CloudBridge.kt: Google Drive sign-in through Google Identity Services' AuthorizationClient
    // (Trello #137): the system hands out access tokens for the drive.file scope, no refresh token
    // and no client id in the app. implementation, not compileOnly: it must reach the APK. A
    // proprietary library (Android Software Development Kit License), allowed by the additional
    // permission in README.md «License» and listed in THIRD_PARTY.md. 22.0.0: minSdk 24, no
    // minimum compileSdk.
    implementation("com.google.android.gms:play-services-auth:22.0.0")
    // UpdateBridge.kt: EmuDome updating itself through Google Play's In-App Updates, flexible flow
    // (Trello #209). implementation: it must reach the APK. Proprietary (Play Core Software
    // Development Kit Terms of Service, as its POM and core-common's declare), allowed by the
    // same additional permission in README.md «License» and listed in THIRD_PARTY.md. It brings
    // play-services-basement / -tasks (already there through play-services-auth) and
    // com.google.android.play:core-common.
    implementation("com.google.android.play:app-update:2.1.0")
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}
