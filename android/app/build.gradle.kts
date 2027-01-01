import groovy.json.JsonSlurper
import org.gradle.api.artifacts.component.ModuleComponentIdentifier
import org.gradle.api.artifacts.result.ResolvedComponentResult
import org.gradle.api.artifacts.result.ResolvedDependencyResult

plugins {
    id("com.android.application")
}

/** The page, built by `pnpm --dir app build`. */
val page = rootDir.resolve("../app/dist")
val contract = rootDir.resolve("../app/dist-contract")

/** The version of all three platforms. */
val appVersion = (JsonSlurper().parse(rootDir.resolve("../app/package.json")) as Map<*, *>)["version"] as String

android {
    namespace = "com.sunshine.app"
    compileSdk = 37
    defaultConfig {
        applicationId = "com.sunshine.app"
        minSdk = 29
        targetSdk = 37
        versionName = appVersion
        // Grows with every build on GitHub, so that each version installs over the last one.
        versionCode = providers.environmentVariable("BUILD").orElse("1").get().toInt()
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "MAP_SERVER", "\"https://tile.opentopomap.org\"")
        buildConfigField("String", "ELEVATION_SERVER", "\"https://tiles.mapterhorn.com\"")
        val swisstopo = { layer: String -> "\"https://wmts.geo.admin.ch/1.0.0/$layer/default/current/3857\"" }
        buildConfigField("String", "WINTER_SERVER", swisstopo("ch.swisstopo.pixelkarte-farbe-winter"))
        buildConfigField("String", "ROUTES_SERVER", swisstopo("ch.swisstopo-karto.skitouren"))
        buildConfigField("String", "SEARCH_SERVER", "\"https://photon.komoot.io\"")
        manifestPlaceholders["cleartext"] = "false"
    }
    signingConfigs {
        // The key is public like the repository. Before a public release another one takes its place (ANDROID-1).
        create("test") {
            storeFile = file("test-key.p12")
            storePassword = "sunshine"
            keyAlias = "sunshine"
            keyPassword = "sunshine"
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("test")
        }
        // The same app for the tests: it asks the tests' own tile server and holds the pages of the tests.
        create("checked") {
            initWith(getByName("release"))
            isDebuggable = true
            buildConfigField("String", "MAP_SERVER", "\"http://127.0.0.1:8123\"")
            buildConfigField("String", "ELEVATION_SERVER", "\"http://127.0.0.1:8123\"")
            buildConfigField("String", "WINTER_SERVER", "\"http://127.0.0.1:8123\"")
            buildConfigField("String", "ROUTES_SERVER", "\"http://127.0.0.1:8123/routes\"")
            buildConfigField("String", "SEARCH_SERVER", "\"http://127.0.0.1:8123\"")
            manifestPlaceholders["cleartext"] = "true"
        }
    }
    testBuildType = "checked"
    // Every test gets a fresh process, as the app has after a normal start. When the app opens for a second time in one
    // process, the web view now and then hides the page's controls from a screen reader (web views 124 and 149).
    testOptions.execution = "ANDROIDX_TEST_ORCHESTRATOR"
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
    onVariants { variant ->
        variant.sources.assets?.addStaticSourceDirectory(page.path)
        if (variant.buildType == "checked") variant.sources.assets?.addStaticSourceDirectory(contract.path)
    }
}

/** Every library in the app has its notice on the page `Sources and licences` (CFG-3, `app/licences.ts`). */
val checkNotices = tasks.register("checkNotices") {
    val known = (JsonSlurper().parse(rootDir.resolve("libraries.json")) as Map<*, *>).keys.map { it as String }
    val groups = configurations.named("releaseRuntimeClasspath").flatMap { it.incoming.resolutionResult.rootComponent }.map { app ->
        val seen = mutableSetOf<ResolvedComponentResult>()
        fun visit(component: ResolvedComponentResult) {
            if (seen.add(component)) component.dependencies.filterIsInstance<ResolvedDependencyResult>().forEach { visit(it.selected) }
        }
        visit(app)
        seen.mapNotNull { (it.id as? ModuleComponentIdentifier)?.group }.toSet()
    }
    doLast {
        val missing = groups.get().filterNot { it in known || it.startsWith("androidx.") }
        check(missing.isEmpty()) { "No notice for $missing in android/libraries.json" }
    }
}
tasks.named("preBuild") { dependsOn(checkNotices) }

dependencies {
    implementation("androidx.activity:activity:1.13.1")
    implementation("androidx.concurrent:concurrent-futures:1.3.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.work:work-runtime:2.12.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    androidTestImplementation("androidx.test:core:1.7.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test.uiautomator:uiautomator:2.4.1")
    androidTestUtil("androidx.test:orchestrator:1.6.1")
}
