// :applib, the app (design D2, D3): every class of the app is here, so that the harness, a
// library, can use it. :app adds only the manifest and the identity. Trust-critical (QA-8) as a
// build file.
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

// NETW-2: the User-Agent names the version that :app declares (D8 1), taken from :app's build, not
// written a second time: BuildConfig.APP_VERSION.
evaluationDependsOn(":app")
val appVersion: String =
    checkNotNull(project(":app").extensions.getByType<com.android.build.api.dsl.ApplicationExtension>().defaultConfig.versionName) {
        ":app declares no versionName"
    }

android {
    namespace = "sunshine.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        minSdk = 29
        buildConfigField("String", "APP_VERSION", "\"$appVersion\"")
    }
    buildFeatures {
        compose = true
        buildConfig = true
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

// The unit tests run in two JVMs (design D7, DX-3): on 4 cores they took 108 s in one JVM, 75 s
// in two and 77 s in three (the processor is the limit). CI runs them in two of its jobs: the
// Gradle property `sunshine.unitPart` (`run.mjs unit --modules applib-ui` or `applib-other`)
// chooses those of the package sunshine.app.ui and its packages, or all others; without it, all
// run. Both parts use the one pattern, so that together they are all (a test of run.mjs holds it).
val unitPart: String? = providers.gradleProperty("sunshine.unitPart").orNull
if (unitPart != null && unitPart != "ui" && unitPart != "other") {
    throw GradleException("sunshine.unitPart is ui or other; found \"$unitPart\"")
}
tasks.withType<Test>().configureEach {
    maxParallelForks = 2
    when (unitPart) {
        "ui" -> filter { includeTestsMatching("sunshine.app.ui.*") }
        "other" -> filter { excludeTestsMatching("sunshine.app.ui.*") }
    }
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
