// :applib, the app (design D2, D3): every class of the app is here, so that the harness, a
// library, can use it. :app adds only the manifest and the identity. Trust-critical (QA-8) as a
// build file.
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "sunshine.app"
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
    // One build type is built and tested: release (design D1).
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

// The unit tests run in two JVMs (design D7, DX-3): CI's job `android-checks` waits for them. On
// 4 cores they took 108 s in one JVM, 75 s in two and 77 s in three (the processor is the limit).
tasks.withType<Test>().configureEach {
    maxParallelForks = 2
}

dependencies {
    api(project(":core"))
    api(platform(libs.compose.bom))
    api(libs.compose.ui)
    api(libs.compose.foundation)
    api(libs.compose.material3)
    api(libs.activity.compose)
    api(libs.work.runtime)
    implementation(libs.okhttp)

    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.work.testing)
    testImplementation(libs.okhttp.mockwebserver3)
}
