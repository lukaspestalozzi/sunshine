plugins{id("com.android.application");id("org.jetbrains.kotlin.android")}
android{compileSdk=36;defaultConfig{minSdk=29;targetSdk=36;versionCode=1;versionName="trial"};buildTypes{release{isMinifyEnabled=true;proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"));signingConfig=signingConfigs.getByName("debug")}};compileOptions{sourceCompatibility=JavaVersion.VERSION_21;targetCompatibility=JavaVersion.VERSION_21};lint{checkReleaseBuilds=false}}
android{namespace="t";defaultConfig{applicationId="com.sunshine.trial.one"}}
kotlin{jvmToolchain(21)}
dependencies{implementation("androidx.webkit:webkit:1.15.0");implementation("androidx.activity:activity-ktx:1.11.0")}
