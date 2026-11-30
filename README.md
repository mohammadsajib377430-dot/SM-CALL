# SM CALL

SM CALL is an Android-first communication project. The public GitHub Pages site is a separate web prototype, not the finished Android application.

## Project links

- Web prototype: https://mohammadsajib377430-dot.github.io/SM-CALL/
- Repository: https://github.com/mohammadsajib377430-dot/SM-CALL
- Android package: `com.smcall.app`
- Android Firebase project: `sm-call-665e5`
- Web prototype Firebase project: `sm-call-bf23e`

The Android and Web clients currently use different Firebase projects. Their Authentication accounts and Firestore data are not shared automatically. Do not migrate either client until the canonical project and data migration plan are agreed.

## Current implementation — 30 November 2026

### Native Android

- Email/Password registration, email verification and password reset.
- Separate `PhoneOtpActivity` using Firebase `PhoneAuthProvider` for SMS OTP sign-in. The Phone provider and real SMS delivery still require Firebase Console setup and physical-device testing.
- Bengali, English, Arabic and Hindi language options; translation coverage remains partial outside the new group-chat flow.
- Firebase user profiles and personal chat/message screens.
- Native group-chat creation and listing on the current Phone OTP main branch. The creator can invite 1–19 other User IDs (2–20 members total); duplicate IDs are removed and each invited public profile is checked before the group document is created.
- Group messages use the existing membership-restricted Firestore message rules. Group membership is immutable after creation; adding/removing members needs a separate secure invitation design.
- A native `CallActivity` contains one-to-one WebRTC media setup and Firestore SDP/ICE signaling. It compiles in CI but has not yet been verified in a two-device physical call.

### GitHub Pages Web prototype

- Mobile-friendly login, profile, personal chat and group chat screens.
- Email/Password sign-in and email verification.
- Local-only demo mode; local demo data does not sync to another device.
- Initial Bengali, English, Arabic and Hindi interface translations.
- Audio and video cards are explicit placeholders; they do not start calls.
- The Web prototype uses Firebase project `sm-call-bf23e`, not the Android project's `sm-call-665e5`.

### Group limits

- Firestore chat-group rules allow 2–20 members including the creator.
- Call rooms remain limited to five participants. The current Android call flow is one-to-one; the 20-person group-video target is not implemented.
- Do not simply raise the call-room limit: reliable 20-person video needs an SFU media architecture, server-side capacity enforcement, TURN/NAT planning and real-device load tests.

## Authentication and Firestore security

The native phone OTP screen alone is not sufficient. Android's verified-account policy and `firestore.rules` accept Firebase-verified email accounts and Firebase Phone Auth accounts. Public profiles contain only a `phoneVerified` marker, not the phone number; actual phone data belongs in owner-only `privateUsers/{uid}`.

The native group-chat client checks each invited UID by reading its public profile before creation. This is a user-experience check, not an authoritative server-side guarantee against a modified client. Firestore rules enforce the 2–20 member boundary and membership-only chat/message access. Membership cannot be changed after creation.

The repository includes `firestore.rules` and emulator tests in `tests/firestore.rules.test.mjs`. Emulator tests do not publish rules to a live Firebase project. After reviewing the rules and confirming the target project in Firebase Console, deploy only to the Android project:

```sh
firebase deploy --only firestore:rules --project sm-call-665e5
```

Do not deploy these rules to the Web Demo project without reviewing its separate data model.

The Firebase Phone provider, signing fingerprints for the exact APK, SMS region policy, billing/quota configuration and test phone numbers must be checked in Firebase Console. Use Firebase test numbers before attempting real SMS.

## Latest automated verification

The native group-chat change was merged in commit [`923e1fe`](https://github.com/mohammadsajib377430-dot/SM-CALL/commit/923e1fe28b2c575c185475d05374193844beff1b).

- Android unit tests and Firebase-enabled debug APK build passed in [Android run #83](https://github.com/mohammadsajib377430-dot/SM-CALL/actions/runs/46370576490).
- Firestore emulator tests passed: 18 tests, 0 failures, in [prototype run #115](https://github.com/mohammadsajib377430-dot/SM-CALL/actions/runs/46370576511).
- The debug APK artifact is available from the Android run until 14 December 2026.
- These checks do not send SMS, publish production Firestore rules, or prove that chat/calls work between physical devices.

## Development priorities

1. Complete Firebase Console Phone provider setup, register the exact test APK signing fingerprints, and test a Firebase test number on a physical Android device.
2. Review and publish Firestore rules to `sm-call-665e5`; confirm the active project before deploying.
3. Verify one-to-one WebRTC calling on two physical devices, including ICE/TURN and lifecycle handling.
4. Add secure group-chat member invitation/removal and authoritative invite validation.
5. Finish localization across every Android screen and error state.
6. Design an SFU-based architecture before implementing 20-person group video.
7. Align Web and Android Firebase projects only after choosing a canonical project and planning data migration.
8. Add stable release signing, AAB generation and Play Store readiness.

A screen, button, source file or successful build is not proof that a feature works. Mark features complete only after backend configuration and physical-device testing.
