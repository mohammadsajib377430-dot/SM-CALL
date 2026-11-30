# SM CALL Android app

Native Android client for SM CALL.

## App identity

- Android package: `com.smcall.app`
- Minimum Android: API 24 (Android 7.0)
- UI language options: Bengali, English, Arabic and Hindi; translation coverage is partial
- Android Firebase project in `google-services.json`: `sm-call-665e5`

## Current repository state — 30 November 2026

- Main branch includes Email/Password authentication and a separate `PhoneOtpActivity` using Firebase Phone Auth.
- The shared account policy accepts Firebase-verified email accounts or accounts with a Firebase Phone Auth phone-number claim.
- Public user profiles store `phoneVerified: true`, not the actual phone number. Private phone data belongs in owner-only `privateUsers/{uid}`.
- Native personal chat remains available.
- Native group chat is now available in Main: create a named group, invite 1–19 other User IDs, and open the group from the chat list. Total membership is limited to 2–20, including the creator.
- The group-chat flow normalizes comma/newline/semicolon-separated IDs, removes duplicates and the creator's own ID, validates the name and member count, then reads each invited user's public profile before creating the group.
- Group-chat UI strings added in this change are localized in Bengali, English, Arabic and Hindi. Arabic inherits the app's RTL layout.
- Group membership is immutable after creation. A secure add/remove-member flow is not implemented.
- The Android call flow remains one-to-one WebRTC with a five-person room metadata limit. No two-device physical call has been verified, and 20-person group video is not implemented.

## Latest CI evidence

The group-chat change was merged as commit [`923e1fe`](https://github.com/mohammadsajib377430-dot/SM-CALL/commit/923e1fe28b2c575c185475d05374193844beff1b).

- Android unit tests: passed.
- Firebase configuration validation: passed.
- Firebase-enabled debug APK build and artifact upload: passed in [run #83](https://github.com/mohammadsajib377430-dot/SM-CALL/actions/runs/46370576490).
- Firestore Emulator: 18 tests passed, 0 failed, in [run #115](https://github.com/mohammadsajib377430-dot/SM-CALL/actions/runs/46370576511).

CI does not enable the Firebase Phone provider, send SMS, publish production rules, or verify behavior on a physical phone.

## Firebase Phone Auth setup still required

For Android Firebase project `sm-call-665e5`:

1. Enable **Authentication → Sign-in method → Phone**.
2. Register the signing certificate fingerprints for the exact APK being tested.
3. Restrict the SMS region policy to the countries needed for testing.
4. Add a Firebase test phone number and fixed verification code.
5. Test that number on a physical Android device before attempting real SMS.

Use Firebase test numbers first to avoid unnecessary SMS charges. Real SMS delivery may require eligible billing and is subject to country quotas and anti-abuse controls.

## Firestore security

The repository rules file is `firestore.rules`, referenced by `firebase.json`. Emulator tests run in CI but do not publish production rules.

After reviewing the rules and confirming the active Firebase project, deploy only to the Android project:

```sh
firebase deploy --only firestore:rules --project sm-call-665e5
```

Do not deploy these rules to the Web Demo project without reviewing its separate data model.

## Remaining Android work

- Enable Phone Auth in Firebase Console and complete a test-number login on a physical device.
- Publish the reviewed Firestore rules to the intended Android Firebase project.
- Register a stable signing key; GitHub-hosted debug signing fingerprints can change between runs.
- Verify one-to-one WebRTC calling on two physical devices and configure TURN if required.
- Add secure group-chat member management and authoritative invite validation.
- Finish localization across all screens and error states.
- Design and test an SFU before raising group video above the current five-person room limit.
- Add release signing, AAB generation and physical-device regression tests.

A passing unit test or APK build does not prove SMS delivery, production-rule publication, or successful calls.
