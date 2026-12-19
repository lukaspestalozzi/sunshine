// :agent, the app's side of the emulator's driver (change emulator-driver, design D3): the
// application of the app's build type `agent`, which attaches to the driver's world before the
// app's graph exists, and serves the driver's reads of the user interface. Never delivered: only
// `agentImplementation` of :app depends on it. Trust-critical (QA-8).
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "sunshine.agent"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        minSdk = 29
    }
    buildFeatures {
        compose = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
}

dependencies {
    api(project(":applib"))
    implementation(project(":harness"))
}
