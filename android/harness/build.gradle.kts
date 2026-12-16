// :harness, the scenario harness and the case runner (design D6): one library that both of :app's
// test source sets use, on the JVM (Robolectric) and on the emulator. None of it is in the APK.
// Trust-critical (QA-8).
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "sunshine.harness"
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
    testBuildType = "release"
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
        }
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
}

dependencies {
    api(project(":applib"))
    api(libs.junit)
    api(libs.compose.ui.test.junit4)
    api(libs.androidx.test.core)
    api(libs.androidx.test.ext.junit)
    api(libs.work.testing)
    // Reads spec/cases/*/case.toml (design D6.1).
    implementation(libs.tomlj)

    testImplementation(libs.robolectric)
}
