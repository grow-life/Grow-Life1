# Capacitor Bridge, Plugins, and Grow-Life Android Release ProGuard / R8 Rules
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

-keep class com.getcapacitor.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class health.growlife.app.** { *; }

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.capacitorjs.plugins.pushnotifications.** { *; }
-keep class com.aparajita.capacitor.** { *; }
-keep class androidx.biometric.** { *; }
-keep class com.google.firebase.messaging.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn com.aparajita.**
-dontwarn androidx.webkit.**
-dontwarn com.google.firebase.**
