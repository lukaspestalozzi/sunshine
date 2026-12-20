// :driver, the emulator's driver (change emulator-driver, design D1, D2): a self-instrumenting
// test APK in a process of its own, which runs the scenario against the app's build type `agent`
// and outlives the app's process. Trust-critical (QA-8).
plugins {
    alias(libs.plugins.android.test)
}

android {
    namespace = "sunshine.driver"
    // The emulator's parts that need no code of the app, shared with :app's test APK (3b.2).
    sourceSets.getByName("main").kotlin.srcDir("../app/src/emulatorShared/kotlin")
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        minSdk = 29
        targetSdk = 37
        testInstrumentationRunner = "sunshine.driver.DriverRunner"
    }
    targetProjectPath = ":app"
    experimentalProperties["android.experimental.self-instrumenting"] = true
    buildTypes {
        create("agent") {
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += listOf("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    beforeVariants { it.enable = it.buildType == "agent" }
}

dependencies {
    implementation(project(":harness"))
    implementation(libs.androidx.test.runner)
    implementation(libs.androidx.test.ext.junit)
    implementation(libs.uiautomator)
}
