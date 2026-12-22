// :app, the delivered app (design D1, D2): its manifest, identity, version, backup rules and
// launcher icon; the app's code is :applib. Its test source set holds the entry points of the
// JVM run (src/test); the emulator run is :driver's. Trust-critical (QA-8): it decides which
// tests run, with which forks, heap and properties.
import com.android.build.api.variant.DeviceTestBuilder
import groovy.json.JsonOutput
import groovy.json.JsonSlurper

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.licensee)
}

android {
    namespace = "com.sunshine.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        // ANDROID-1: the identity, Android 10 and newer, the version 0.<generation>.0 (D8 1).
        applicationId = "com.sunshine.app"
        minSdk = 29
        targetSdk = 37
        // The emulator driver's update APK (change emulator-driver, L10): the agent build with the
        // version code 101, built by `run.mjs apks` with -Psunshine.versionCode=101.
        versionCode = (findProperty("sunshine.versionCode") as String?)?.toInt() ?: 100
        versionName = "0.1.0"
    }
    buildTypes {
        // The one delivered build (ANDROID-1, DX-6): release, signed with the debug key, not
        // minified, so that the harness can read the app's classes by name (design D1).
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            signingConfig = signingConfigs.getByName("debug")
        }
        // The agent build (change emulator-driver): the delivered app with the agent, whose
        // platform reaches the world in the driver's process. Never delivered; apk.mjs checks
        // that the release APK holds none of it.
        create("agent") {
            initWith(getByName("release"))
            matchingFallbacks += listOf("release")
        }
    }
    testBuildType = "release"
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint {
        // The app's code is in :applib: lint it with the app.
        checkDependencies = true
        abortOnError = true
        // `run.mjs build` runs lintRelease itself; the vital checks of assembleRelease would repeat it.
        checkReleaseBuilds = false
    }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
        }
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
    // No instrumented test APK: the emulator's runner is the driver in an APK of its own (:driver,
    // change emulator-driver). The unit tests of the test build type stay.
    beforeVariants { it.deviceTests[DeviceTestBuilder.ANDROID_TEST_TYPE]?.enable = false }
}

// --- Licences (design D1, D8 14) ----------------------------------------------------------------

// The build fails on a library in the APK whose licence is not one of these. EPL (JUnit) is
// allowed for tests only, and Licensee does not read the test classpaths.
licensee {
    allow("Apache-2.0")
    allow("MIT")
    allow("BSD-2-Clause")
    allow("BSD-3-Clause")
    // A licence allowed and not used today is no finding: later packages may add such a library.
    unusedAction(app.cash.licensee.UnusedAction.IGNORE)
}

// Licensee's report of the libraries in the APK becomes the app's notices (package 22 shows
// them): `run.mjs licences` writes applib/src/main/assets/licences.json, `run.mjs build` checks
// that it is current.
val licenseeReport = layout.buildDirectory.file("reports/licensee/androidRelease/artifacts.json")
val licencesAsset = rootProject.layout.projectDirectory.file("applib/src/main/assets/licences.json")

fun licencesJson(report: File): String {
    @Suppress("UNCHECKED_CAST")
    val artifacts = JsonSlurper().parse(report) as List<Map<String, Any?>>
    val sorted = artifacts.sortedBy { "${it["groupId"]}:${it["artifactId"]}" }
    return JsonOutput.prettyPrint(JsonOutput.toJson(sorted)) + "\n"
}

tasks.register("writeLicences") {
    group = "licences"
    description = "Writes applib/src/main/assets/licences.json from Licensee's report."
    dependsOn("licenseeAndroidRelease")
    inputs.file(licenseeReport)
    outputs.file(licencesAsset)
    doLast {
        val target = licencesAsset.asFile
        target.parentFile.mkdirs()
        target.writeText(licencesJson(licenseeReport.get().asFile))
    }
}

tasks.register("checkLicences") {
    group = "verification"
    description = "Fails when applib/src/main/assets/licences.json differs from Licensee's report."
    dependsOn("licenseeAndroidRelease")
    inputs.file(licenseeReport)
    inputs.file(licencesAsset).optional()
    doLast {
        val expected = licencesJson(licenseeReport.get().asFile)
        val target = licencesAsset.asFile
        if (!target.isFile || target.readText() != expected) {
            throw GradleException(
                "applib/src/main/assets/licences.json does not match the libraries in the APK: " +
                    "run `node android/scripts/run.mjs licences` and commit the file."
            )
        }
    }
}

// --- The suites (design D2, D6) ---------------------------------------------------------------------
//
// The Gradle property `sunshine.suite` chooses what :app's test task runs: `unit` (the default)
// runs the unit tests of src/test and leaves the suites out; `cases`, `selftest`, `scenarios` and
// `timing` run only the entry class sunshine.jvm.suites.<Suite>. Every Gradle property
// `sunshine.<name>` (the selection of run.mjs: rule, name, capability, case, failed, shard,
// complete, feature) reaches the test JVM as the system property of that name. A suite's result
// is never taken from a cache: it runs every time (QA-3).
val suiteClasses = mapOf("cases" to "Cases", "selftest" to "SelfTest", "scenarios" to "Scenarios", "timing" to "Timing")
val suite: String = providers.gradleProperty("sunshine.suite").getOrElse("unit")
if (suite != "unit" && suite !in suiteClasses) {
    throw GradleException("sunshine.suite is unit, ${suiteClasses.keys.joinToString(", ")}; found \"$suite\"")
}
val sunshineProperties: Map<String, String> = providers.gradlePropertiesPrefixedBy("sunshine.").get()

tasks.withType<Test>().configureEach {
    if (suite == "unit") {
        for (name in suiteClasses.values) {
            exclude("sunshine/jvm/suites/$name.class", "sunshine/jvm/suites/$name\$*.class")
        }
    } else {
        filter {
            includeTestsMatching("sunshine.jvm.suites.${suiteClasses.getValue(suite)}")
            isFailOnNoMatchingTests = true
        }
        for ((name, value) in sunshineProperties) systemProperty(name, value)
        // The scenarios run in 3 JVMs by default (`--forks`), each replaced after 150 scenarios;
        // the other suites in one (design D6.1, D6.2).
        val defaultForks = if (suite == "scenarios") 3 else 1
        maxParallelForks = (sunshineProperties["sunshine.forks"] ?: "$defaultForks").toInt()
        if (suite == "scenarios") forkEvery = 150
        outputs.upToDateWhen { false }
        outputs.cacheIf { false }
        testLogging {
            events("failed")
            showStandardStreams = true
        }
    }
}

dependencies {
    implementation(project(":applib"))

    testImplementation(project(":harness"))
    testImplementation(libs.robolectric)

    "agentImplementation"(project(":agent"))
}

// The agent build runs the delivered app's libraries in the versions that the delivered APK has:
// what the agent and the harness bring may not move them (`apk.mjs --delivered` checks it).
configurations.configureEach {
    if (name == "agentRuntimeClasspath") shouldResolveConsistentlyWith(configurations.getByName("releaseRuntimeClasspath"))
}
