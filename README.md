# RotiHai Customer Mobile

This Expo / React Native application lets customers discover kitchens in a delivery area, build a basket, pay against a server quote, and track ordinary orders or subscriptions. The shared RotiHai API owns catalogue availability, checkout totals, payment verification, order status and issued financial documents.

> The feature inventory below comes from the December 2026 development audit. This integration includes the Cashfree sandbox SDK and callback tests. Use the checked-in package and Expo configuration for builds from main. The detailed screen and API guide is linked to the development documentation commit.

## Current implementation status

| Feature | Status and source | Backend / last evidence |
| --- | --- | --- |
| Startup, pincode and OTP | Implemented in the entry navigator and DeliveryArea/Onboarding screens. Browsing admits guest use. | Configured area and OTP APIs. Source plus address and checkout tests. |
| Home, categories, kitchen and size discovery | Implemented in Discovery and Catalog screens. | Area, product/category, stock and offer data. Source and customer-flow tests. |
| Cart, instructions, address and checkout | Implemented. Distinct baskets by kitchen/category, option and quantity checks, saved address and pin review, offer and schedule checks. | Current server quote accepted before order creation. Source, quote and cart tests. |
| Delivery, GST, wallet and promotions | Implemented client presentation of authoritative fields. GST depends on approved backend configuration. | No client tax calculation. Customer-flow tests cover included/added GST, stale quotes and wallet arithmetic. |
| Ordinary payments and recovery | Includes native Cashfree sandbox and server reconciliation. | Saved backend order and verified receipt. Cashfree callbacks request reconciliation. Historical arm64 APK contained Cashfree SDK; provider payment unverified on device. |
| History, tracking, invoices and refunds | Implemented reads and conditional actions. Issued invoices/refund evidence require server visibility. | Order ownership, status and document APIs. Current documentation run used tests, not provider or device transactions. |
| Subscription plans and custom requests | Implemented browsing, enrollment, status/schedule and supported lifecycle actions. | Server plans, slots, payable and schedule. Tests cover slot handling and draft/recovery rules. |
| Profile, wallet, referrals and notices | Implemented. Authenticated summaries, profile edits and notice controls. | Account/profile API and permissions; test coverage varies by feature. |
| Craving Buddy | Implemented catalogue-backed typed and voice discovery. Speech permission, engine and locale affect availability. | Reviewed vocabulary and optional consent-gated analytics. Provider/device speech unverified in this run. |
| Remote push | Configuration- and provider-dependent. | Expo/device registration, permission, server delivery and order ownership checks. No remote push test in this run. |

## Stack and architecture

| Package | Declared version |
| --- | --- |
| expo | ^58.0.25 |
| react | 19.3.0 |
| react-native | 0.88.1 |
| typescript | ~6.0.3 |
| @react-navigation/native | ^7.4.1 |
| @react-navigation/bottom-tabs | ^7.19.2 |
| @react-navigation/native-stack | ^7.19.2 |
| @tanstack/react-query | ^5.104.0 |
| @react-native-async-storage/async-storage | ^2.2.0 |
| expo-secure-store | ^58.0.3 |
| react-native-maps | ^1.29.11 |
| react-native-webview | ^14.0.1 |
| expo-notifications | ^58.1.9 |
| expo-speech-recognition | ^58.0.1 |
| react-native-cashfree-pg-sdk | 2.5.1 |
| cashfree-pg-api-contract | 2.2.0 |
| @playwright/test | ^1.65.1 |

The HTTP layer uses native fetch. TypeScript extends Expo's strict base and tests use Node's test runner. Android uses the generated Expo native project and Gradle wrapper when present. [Package configuration](package.json) · [Expo configuration](app.json) · [TypeScript configuration](tsconfig.json)

```text
App.tsx                       startup, fonts and providers
src/presentation/user/        navigators, screens, hook adapters, shared UI and theme
src/application/user/         auth, cart, catalog, orders, payments and policy helpers
src/core/                     API models/client, storage, location, push, voice and providers
src/review/                   guarded developer UI review transport
plugins/                      native configuration helpers
assets/                       brand artwork, fonts and media
tests/                        non-database rule/flow and integration fixtures
```

React Query handles remote reads. The Cart and Customer providers coordinate user/guest state. Secure storage protects session and payment proof, while cache and basket rules scope local data to the appropriate owner. Read-only offline data may be shown with a saved-state indicator. Fresh financial/status operations must reach the backend. See the [navigation, screen inventory and API contracts](https://github.com/sayyedtanveer/rotihai-user-app/blob/98b898f1eae562d8fa48f2ae14a5ca8d4f65e457/docs/SCREENS_AND_API.md).

## Sessions, payments and privacy

The entry navigator verifies OTP through the server, restores an authenticated session through its profile, and cleans up identity and private state on logout. The app carries a destination through verification. A guest contact remains distinct from an authenticated customer. Exact saved guest order proof may grant access to payment and tracking only for that order. Foreground location and maps help select a delivery pin. Voice requires a supported native build and permission. Notifications remain optional and authenticated order navigation rechecks ownership.

Checkout validates items and accepted backend quote before submitting the saved request. The Bill Card uses server tax, delivery, discount and tender fields. A Cashfree response, UPI handoff or redirect is not final payment evidence. The server must confirm the saved order. Issued invoices and refund status are displayed when returned by authorized endpoints. Token, payment proof and provider secrets must stay out of logs and screenshots.

## Local development

1. Use Node/npm and the Android SDK, compatible JDK and Gradle wrapper for native development. Follow the checked-out Expo dependency versions. Install dependencies with `npm ci`.
2. Copy `.env.example` to a local env file and use an approved development API. Set `EXPO_PUBLIC_API_BASE_URL` and optionally `EXPO_PUBLIC_WEB_BASE_URL` for Web links. Example API origin `http://127.0.0.1:5002` only works on device with an authorized `adb reverse tcp:5002 tcp:5002`. Android Studio emulator can use `http://10.0.2.2:5002` instead. Release origins must use HTTPS. `EXPO_PUBLIC_INTERNAL_LAN_TEST` enables the separate internal LAN path. Review mode must stay development-only.
3. Run `npm start` for Expo, `npm run start:device` for a native dev client on LAN, or `npm run android` to build/run locally. For Cashfree, native maps, voice, or push, use a native development build with required modules and authorized provider configuration.
4. On blank catalogue, verify pincode, backend reachability and active products. On a stale bill, re-quote. On uncertain payment, use the saved order and check verification status before retrying. Fix SDK linking in the native build rather than substituting a callback result.

## Build and release

The checked-in Expo config is version 0.1.0 with Android package `com.anonymous.rotihaiuser`. Local generated Android variants can have a different application ID. Inspect the emitted manifest/APK before installation or provider setup. This checkout declares an internal EAS `development` APK profile and has no preview/production profile. Build a debug APK using the generated project’s `:app:assembleDebug` task. EAS signing and release versioning depend on the owner’s release workflow. Release APK/AAB profile, signing and store deployment are unverified for this branch. Keep signing materials and Expo/FCM credentials out of source and docs. Windows native builds may need shortened CMake paths. See [push setup](docs/MOBILE_PUSH_SETUP.md).

## Testing and known issues

- `npm run typecheck` passed on the audited development working tree.
- `node --test --test-isolation=none tests/customer-flows.test.cjs tests/cashfree-native-callback.test.cjs` passed 64 tests on that working tree. The combined command requires the development callback test file. Type checks and mocked callbacks do not establish on-device payment. Historical results include three broader customer-session test failures expecting removed exports. See [API review](docs/API_CONTRACT_REVIEW.md) for older findings, which may predate this branch.
- Sandbox credentials/provider configuration and device verification are separate from client implementation. A provider webhook, approved GST configuration, issued invoice, and remote push need integration acceptance. No production release or new native device test occurred in this documentation task.

## Planned enhancements

This README adopts no new roadmap. Historical review and parity documents describe candidate work whose current status must be checked against source before implementation.

## Documentation index

- [Navigation, screens and API integration](https://github.com/sayyedtanveer/rotihai-user-app/blob/98b898f1eae562d8fa48f2ae14a5ca8d4f65e457/docs/SCREENS_AND_API.md)
- [Billing synchronization](docs/BILLING_SYNC_IMPLEMENTATION.md)
- [Pincode and address](docs/PINCODE_ADDRESS_FLOW.md)
- [Checkout and order tracking](docs/CHECKOUT_TRACKING_REVIEW.md)
- [Craving Buddy](docs/CRAVING_BUDDY.md) and [voice tests](docs/VOICE_TESTING.md)
- [Home food search and Craving Buddy QA evaluation](docs/CRAVING_BUDDY_HOME_SEARCH_QA.md)
- [Craving Buddy intelligence enhancement](docs/CRAVING_BUDDY_INTELLIGENCE_ENHANCEMENT.md)
- [Craving Buddy quantity, budget and variants](docs/CRAVING_BUDDY_QUANTITY_VARIANTS.md)
- [Push setup](docs/MOBILE_PUSH_SETUP.md)
- [Web/mobile parity baseline](docs/WEB_MOBILE_PARITY.md)

## Verification baseline

Verification date **2026-12-08 IST**. The audit covered the local development working tree, including changes beyond its base commit. This README publication changes documentation only. Builds, device behavior and provider integration require separate evidence. Branch `codex/gst-billing`, audited base commit `c9bf88d392145e91f7272eb3bd3136b536c97cea`.

### Documentation validation

- Cross-checked 23 registered routes, screen source references, API endpoints and 17 declared dependency versions against this checkout. All 30 relative links in the changed Markdown resolved. Checked the 14 Mermaid edges for the flowchart syntax used here.
- Matched the documented npm commands to package scripts. The testing section records the commands exercised. Build and startup instructions were checked against source and configuration.
- Reviewed the new documentation for credentials and personal information.

## RH-1 engineering workflow

See [developer onboarding](CONTRIBUTING.md) and [security reporting](SECURITY.md). Only reviewed QA changes may be promoted.

## Customer integration verification

The QA app requests the configured customer OTP channel before sending a code. SMS fallback requires an eligible WhatsApp challenge and server permission. Guest data remains separate until successful verification. Test a fresh sign-in and a restored account before release.

Check cart estimates, saved instructions, the expandable GST breakdown, invoice visibility and refunds against the server quote. A partial estimate cannot authorize payment. Test notifications, address selection and Cashfree sandbox callbacks on a native device before rollout.

QA runtime `qa-customer-native-2` requires a new binary for native dependencies and icon changes. Do not send this bundle to runtime 1. For rollback use the prior QA binary and its compatible update, or revert the reviewed integration through a PR. No backend migration is included.

## QA Android updates

Customer QA runtime qa-customer-native-3 also hides the Android launch icon before the app splash. A new APK is required.

The QA build profile selects the qa channel and the preview environment. New QA binaries use Expo Updates with an explicit QA runtime version and an embedded bundle for offline launch. Increment the native runtime identifier and its assertion before any change to native dependencies, config plugins or Android resources. Earlier APKs with updates disabled require a new installation. Keep the QA API, web and socket origins from the build profile when exporting a compatible update. Never publish an update from another environment.

Before building for notifications, set QA_GOOGLE_SERVICES_FILE to the private Firebase client file matching the exact Android application ID. Confirm the Expo project's Android FCM credentials and backend push configuration separately. The configuration check is `node tests/qa-identity.cjs`. It does not test notification delivery.
