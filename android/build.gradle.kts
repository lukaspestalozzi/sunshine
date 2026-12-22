// The root of the Android app's build (design D1, D2). Trust-critical (QA-8): the plugins, the
// pins, ktlint, the offline Robolectric jar and the settings every test JVM gets.
//
// Gradle is always run through `node android/scripts/run.mjs`, which adds the suite's properties
// and `--offline` once the cache is complete (android/README.md).
import org.gradle.api.artifacts.component.ModuleComponentIdentifier
import org.gradle.api.tasks.testing.logging.TestExceptionFormat

buildscript {
    // The plugins' own classpath is locked too (buildscript-gradle.lockfile).
    configurations.classpath {
        resolutionStrategy.activateDependencyLocking()
    }
}

plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.android.test) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.licensee) apply false
}

// The repository's root: the shared tools, spec/ and openspec/ live there. Tests read it as the
// system property `sunshine.root` (the pinned tiles, the vocabulary), never copy from it.
val repositoryRoot: String = rootDir.parentFile.absolutePath

allprojects {
    // Every configuration of every module is locked (GEN-9, QA-8): `gradle.lockfile` beside each
    // build file pins the transitive versions. `run.mjs locks` writes them again.
    dependencyLocking {
        lockAllConfigurations()
    }

    // Resolves every configuration of the module and downloads its external artifacts:
    // `run.mjs setup` runs it before it marks Gradle's cache complete, `run.mjs locks` with
    // `--write-locks`.
    tasks.register("resolveDependencies") {
        group = "help"
        description = "Resolves every configuration of this module and downloads its artifacts."
        val resolvable = configurations.matching { it.isCanBeResolved }
        doLast {
            resolvable.forEach { configuration ->
                configuration.incoming
                    .artifactView {
                        isLenient = true
                        componentFilter { it is ModuleComponentIdentifier }
                    }.files.files
            }
        }
    }
}

// --- ktlint (design D1: the command line in a JavaExec task, spike S5) ----------------------------

val ktlint: Configuration =
    configurations.create("ktlint") {
        isCanBeConsumed = false
    }

// --- Robolectric offline (design D1, QA-6): no test downloads anything --------------------------

val robolectricRuntime: Configuration =
    configurations.create("robolectricRuntime") {
        isCanBeConsumed = false
        isTransitive = false
    }

dependencies {
    ktlint(libs.ktlint.cli) {
        attributes { attribute(Bundling.BUNDLING_ATTRIBUTE, objects.named(Bundling.EXTERNAL)) }
    }
    robolectricRuntime(libs.robolectric.android.all)
}

val kotlinSources =
    fileTree(rootDir) {
        include("**/src/**/*.kt", "**/*.kts")
        exclude("**/build/**", ".gradle/**", ".kotlin/**")
    }
val ktlintArguments = listOf("--relative", "**/src/**/*.kt", "**/*.kts", "!**/build/**", "!.gradle/**", "!.kotlin/**")

tasks.register<JavaExec>("ktlintCheck") {
    group = "verification"
    description = "Checks the style of every Kotlin file and build script with ktlint (android/.editorconfig)."
    inputs.files(kotlinSources)
    inputs.file(".editorconfig")
    val marker = layout.buildDirectory.file("ktlint/passed")
    outputs.file(marker)
    classpath = ktlint
    mainClass.set("com.pinterest.ktlint.Main")
    workingDir = rootDir
    jvmArgs("--add-opens=java.base/java.lang=ALL-UNNAMED")
    args(ktlintArguments)
    doLast {
        marker.get().asFile.apply {
            parentFile.mkdirs()
            writeText("ktlint passed\n")
        }
    }
}

tasks.register<JavaExec>("ktlintFormat") {
    group = "formatting"
    description = "Formats every Kotlin file and build script with ktlint."
    classpath = ktlint
    mainClass.set("com.pinterest.ktlint.Main")
    workingDir = rootDir
    jvmArgs("--add-opens=java.base/java.lang=ALL-UNNAMED")
    args(listOf("--format") + ktlintArguments)
}

// The Android 17 jar of Robolectric (about 250 MB) comes from Gradle's cache, which CI keeps; the
// tests read it from here in offline mode (design D1).
val robolectricJars =
    tasks.register<Copy>("robolectricJars") {
        description = "Puts Robolectric's android-all-instrumented jar where the tests read it offline."
        from(robolectricRuntime)
        into(layout.buildDirectory.dir("robolectric"))
    }
val robolectricDirectory: String = layout.buildDirectory.dir("robolectric").get().asFile.absolutePath

// --- No test reaches a server (QA-6): the network guard ----------------------------------------------
//
// testguard/ holds a Java agent that every test JVM starts with: it refuses a connection to any
// host that is not loopback (sunshine.testguard.NetworkGuard). Plain Java, compiled and packed here.

val testGuardClasses =
    tasks.register<JavaCompile>("compileTestGuard") {
        description = "Compiles the network guard of the test JVMs (testguard/)."
        source = fileTree("testguard/src") { include("**/*.java") }
        classpath = files()
        destinationDirectory.set(layout.buildDirectory.dir("testguard/classes"))
        sourceCompatibility = "17"
        targetCompatibility = "17"
        options.release.set(17)
        options.encoding = "UTF-8"
    }
val testGuardJar =
    tasks.register<org.gradle.jvm.tasks.Jar>("testGuardJar") {
        description = "Packs the network guard as a Java agent."
        from(testGuardClasses)
        archiveFileName.set("testguard.jar")
        destinationDirectory.set(layout.buildDirectory.dir("testguard"))
        manifest { attributes("Premain-Class" to "sunshine.testguard.NetworkGuard") }
    }
val testGuardAgent: String = layout.buildDirectory.file("testguard/testguard.jar").get().asFile.absolutePath

// --- Every test JVM of every module ----------------------------------------------------------------

subprojects {
    tasks.withType<Test>().configureEach {
        dependsOn(robolectricJars)
        // QA-6: the guard refuses every connection to a host that is not loopback (testguard/).
        dependsOn(testGuardJar)
        inputs.files(testGuardJar).withPropertyName("testGuard")
        jvmArgs("-javaagent:$testGuardAgent")
        // Robolectric closes a SharedMemory's file descriptor through the JDK's internals (the
        // large payloads of Rpc, change emulator-driver R2).
        jvmArgs("--add-exports=java.base/jdk.internal.access=ALL-UNNAMED")
        // A test's result never comes from Gradle's build cache (QA-3): a fresh checkout, as in
        // CI, runs every test. Within one worktree an unchanged test task stays up to date.
        outputs.cacheIf { false }
        maxHeapSize = "2g"
        systemProperty("sunshine.root", repositoryRoot)
        systemProperty("robolectric.offline", "true")
        systemProperty("robolectric.dependency.dir", robolectricDirectory)
        // Robolectric's own log stays quiet; a failure prints its whole exception (DX-5).
        systemProperty("robolectric.logging.enabled", "false")
        testLogging {
            events("failed")
            exceptionFormat = TestExceptionFormat.FULL
            showStandardStreams = false
        }
    }
}
