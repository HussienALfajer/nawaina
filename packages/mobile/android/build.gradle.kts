// What a call needs from Android itself, for both apps: the ringing, the microphone, and where the voice comes out.
plugins { id("com.android.library") }

// Flutter's template leaves the compiler of Kotlin to the app (`android.builtInKotlin=false`).
if (extensions.findByName("kotlin") == null) pluginManager.apply("kotlin-android")

android {
    namespace = "com.nawaina.calls"
    compileSdk = 36
    defaultConfig { minSdk = 24 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinJvmCompile>().configureEach {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies { testImplementation("junit:junit:4.13.2") }
