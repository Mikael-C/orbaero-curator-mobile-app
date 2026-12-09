# Deploying Orbelo Curator with EAS

Icons and splash use the OrbAero mark (navy ring, gold dashed path and plane) on the app's cream background `#FBF8F2`.
The previous icons are kept in `assets/_previous/`.

The server addresses are in `eas.json` (`build.base.env`) because `.env` is git-ignored and EAS never sees it.
If the backend or web portal address changes, change it in both `.env` and `eas.json`.

## One-time setup (PowerShell, in this folder)

```powershell
npx expo install expo-splash-screen   # adds the splash plugin at the SDK 58 version, updates package-lock.json
npx expo-doctor                       # should report no problems
npx tsc --noEmit                      # typecheck

git init                              # EAS uploads what git tracks; .env and node_modules stay out
git add -A
git commit -m "EAS setup, OrbAero icon and splash"

npm install -g eas-cli
eas login                             # your Expo account
eas init                              # links the project; writes extra.eas.projectId into app.json
git commit -am "Link EAS project"
```

## Android (installable APK for testers)

```powershell
eas build --platform android --profile preview
```

When it finishes, EAS shows a link and QR code. Open it on an Android phone to install.
For the Play Store, use `eas build --platform android --profile production` (an .aab). The first Play upload must be made by hand in Play Console.

## iOS to TestFlight

You need a paid Apple Developer account.

```powershell
eas build --platform ios --profile production --auto-submit
```

- Sign in with your Apple ID when asked (you type it; EAS keeps it only for this run).
- Answer **Yes** to let EAS create the distribution certificate and provisioning profile.
- `--auto-submit` creates the app in App Store Connect (bundle ID `com.orbelo.curator`) if needed and uploads the build.
- About 10 to 30 minutes after the upload, Apple finishes processing. The build then appears under App Store Connect → TestFlight.
  Add yourself under Internal Testing and install with the TestFlight app.
- Export compliance is already answered (`usesNonExemptEncryption: false`), so there's no question to answer in App Store Connect.

## Every later release

```powershell
git commit -am "What changed"
eas build --platform all --profile production --auto-submit
```

Build numbers increase automatically (`appVersionSource: remote` plus `autoIncrement`).
Change `version` in `app.json` (for example 1.0.1) when you want a new version shown to users.

## Notes

- Check the splash screen in the built app, not in Expo Go. Expo Go shows its own splash screen.
- `supportsTablet: true` means App Store review (not TestFlight) will also ask for iPad screenshots.
  Set it to `false` in `app.json` if the app is phone-only.
