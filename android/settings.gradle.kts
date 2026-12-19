// The Android app of Sunshine: four modules (design D2). Trust-critical (QA-8): it names where
// every dependency comes from.
//
// Repositories (design D1): Google's Maven first, then Google's mirror of Maven Central, then
// Maven Central itself. Maven Central answered 429 to large files (Robolectric's) during the
// design; the mirror serves the same files, so it stays before Maven Central.
pluginManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/") {
            name = "MavenCentralMirror"
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    // No module declares repositories of its own: every dependency comes from these.
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/") {
            name = "MavenCentralMirror"
        }
        mavenCentral()
    }
}

rootProject.name = "sunshine-android"

// core: the calculations, pure Kotlin. applib: the app (a library, so that the harness can use
// it). harness: the scenario harness for both runs. app: the manifest, the identity and the
// entry points of the JVM and emulator runs. agent: the app's side of the emulator's driver, in the
// app's build type `agent` only. driver: the emulator's driver, a self-instrumenting test APK
// (change emulator-driver).
include(":core", ":applib", ":harness", ":app", ":agent", ":driver")
