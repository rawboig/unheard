# UNHEARD native app

This is the native iOS/Android application for UNHEARD. It is a React Native app (not a PWA and not a WebView) and shares the existing Supabase backend with the web platform.

## Current native foundation

- Supabase config is loaded from the existing Render `/api/config` endpoint. The mobile app uses the public/publishable key only; the Supabase session is stored with iOS Keychain through `expo-secure-store`.
- Approved tracks and private track media are loaded from the existing `tracks` table and `track-files` storage bucket using signed URLs.
- Email and `@handle` sign-in use the existing `sign-in-by-identifier` Supabase Edge Function; registration uses Supabase Auth.
- Favorites read/write `track_favorites` and are synchronized with the signed-in user's account.
- Track ratings use the existing `track_ratings` table and unlock after 30 seconds of actual playback in the app.
- Audio uses `expo-audio` with iOS background audio, lock-screen metadata and playback controls.
- `expo-live-activity` provides the ActivityKit widget/Live Activity target for Dynamic Island and the Lock Screen.
- `modules/unheard-now-playing` adds native iOS remote commands for Like, Next, Previous, Play and Pause. The Like command updates the Now Playing liked state and is synchronized back to Supabase.

## Development

```sh
npm install
npx expo prebuild --platform ios
npx expo run:ios
```

A Mac with Xcode is required for a local iOS build. On Windows, use an Expo account and EAS cloud builds:

```sh
npx eas-cli login
npx eas-cli build --profile development --platform ios
```

A physical-device development build requires Apple signing. TestFlight distribution requires Apple Developer Program access. Expo Go is not sufficient because the app includes native ActivityKit and Now Playing modules.

## Checks

```sh
npm run typecheck
npm run export:ios
npx expo-doctor
```

`expo-live-activity` is currently flagged by Expo Doctor's React Native Directory metadata as unmaintained. It is retained for the first ActivityKit implementation and must be validated on a real iPhone before production release.

## Current scope

The first native milestone covers discovery, search, Supabase auth, profile basics, favorites, playback, background audio, lock-screen commands, Dynamic Island activity and listen-gated track ratings. Remaining website parity work includes full public profile/follow flows, release detail/reviews, artist uploads, notifications, moderation, IQ/store and other admin workflows.
