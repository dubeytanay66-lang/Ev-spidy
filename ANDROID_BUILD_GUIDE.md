# EV-SPIDY — Android APK & PWA Setup Guide

EV-SPIDY is architected as a modular full-stack assistant with:
- **AI Brain (`server/geminiBrain.ts`)**: Server-side `@google/genai` (`gemini-4-hydrogen`) with 12 function declarations and Google Search grounding.
- **Voice Processing (`src/services/voiceEngine.ts`)**: Wake-word (`Hey EV-SPIDY`), continuous listening, Web Audio frequency spectrum analyzer, and customizable Speech Synthesis with interruption.
- **Tool Executor & Android Bridge (`src/services/toolExecutor.ts` & `src/services/androidBridge.ts`)**: Permission-enforced execution for phone controls, calls, messages, alarms, reminders, notes, tasks, and routines.
- **PWA & Android Native Bridge (`vite.config.ts`, `capacitor.config.ts`, `android-native/EVSpidyNativeBridge.kt`)**.

## Option 1: Install Directly on Android as a PWA (Zero Build)
1. Deploy or open the EV-SPIDY HTTPS URL in Chrome on Android.
2. Tap **Install App** in the EV-SPIDY top bar (or Chrome's *Add to Home screen*).
3. Grant Microphone and Notification permissions when prompted.

## Option 2: Compile an Installable Android APK (Capacitor + Android Studio)
1. Build the production web bundle:
   ```bash
   npm install
   npm run build
   ```
2. Add Capacitor Android dependencies:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   ```
3. Configure `android/app/src/main/AndroidManifest.xml` permissions:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.READ_CONTACTS" />
   <uses-permission android:name="android.permission.CALL_PHONE" />
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.FLASHLIGHT" />
   <uses-permission android:name="com.android.alarm.permission.SET_ALARM" />
   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
   ```
4. Copy `android-native/EVSpidyNativeBridge.kt` into `android/app/src/main/java/com/evspidy/assistant/` and attach it inside `MainActivity.kt`:
   ```kotlin
   bridge.webView.addJavascriptInterface(EVSpidyNativeBridge(this), "EVSpidyAndroid")
   ```
5. Point the Capacitor build to your deployed EV-SPIDY backend URL (so `/api/assistant/*` routes reach your Express server with `GEMINI_API_KEY` secured on the server), then build the APK:
   ```bash
   npx cap open android
   # In Android Studio: Build > Build Bundle(s) / APK(s) > Build APK(s)
   ```
