# Called from Rust through JNI (attach) and implemented in Rust (native methods). Every class Rust
# loads by name is kept whole: R8 cannot see a JNI caller and drops or renames what it thinks
# unused (#195's SyncNotifications was missing from the release build). tests/proguard_keep.rs
# holds this list against the class names in src/.
-keep class it.domehub.emudome.platform.NativeSurface { *; }
-keep class it.domehub.emudome.platform.SystemBridge { *; }
-keep class it.domehub.emudome.platform.GamepadInput { *; }
-keep class it.domehub.emudome.platform.CloudBridge { *; }
-keep class it.domehub.emudome.platform.UpdateBridge { *; }
-keep class it.domehub.emudome.platform.SyncNotifications { *; }
-keep class it.domehub.emudome.platform.SyncService { *; }
