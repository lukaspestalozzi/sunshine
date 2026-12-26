pluginManagement {
    repositories {
        google()
        // Google's mirror of Maven Central, which answers 429 at times.
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}

rootProject.name = "sunshine-android"
include(":app")
