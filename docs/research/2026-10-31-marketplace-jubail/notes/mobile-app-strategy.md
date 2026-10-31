# Mobile App Strategy: Bilingual (AR/EN) Laundry Marketplace, Jubail (as of 31 Oct 2026)

Scope: going from the existing React + Vite PWA / Next.js / Supabase / Cloudflare stack (pnpm + Turborepo) to native apps for three roles (customer, vendor/laundry, driver/staff). Two-developer TypeScript team.

## 1. Options: PWA-first vs Capacitor vs Expo (React Native) vs Flutter vs web+native sharing

### Takeaway

Expo is the strongest fit for a TypeScript/React team in 2026. It is current (SDK 58, released 15 Oct 2026, on React Native 0.88 / React 19.2) and has first-class monorepo, RTL and background-location support. A PWA is enough for customers and vendors in Phase 1. It is not enough for drivers, who need background location. Capacitor is the cheapest way to get the existing Vite portal into the stores, but Apple's "beyond a repackaged website" rule makes thin wrappers risky. Flutter would mean dropping the team's TypeScript and shared-package advantage.

### Cited Findings

- **Expo current version:** SDK 58 was released 15 Oct 2026 (beta 15 Sep 2026). Earlier releases: SDK 57 on 30 Jun 2026 and SDK 56 on 21 May 2026. Expo ships roughly three SDKs a year. — [Expo changelog](https://expo.dev/changelog)
- **SDK 58 versions:** targets React Native 0.88, React 19.2 and React Native Web 0.21.0, with a minimum Node 22.13.x. The upgrade guide (21 Oct 2026) says it jumps from RN 0.86 to 0.88. — [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0); [How to upgrade to SDK 58](https://expo.dev/blog/how-to-upgrade-to-sdk-58)
- **Library lag:** third-party libraries can trail new SDKs. Example: one library's 1.1.x supported only up to RN 0.86 while 0.87+ support was still in nightly. — [react-native-enriched-html discussion](https://github.com/software-mansion/react-native-enriched-html/discussions/823)
- **New Architecture adoption:** the State of React Native 2025 survey reports 80% New Architecture adoption and more use of Expo Router and Tailwind-style styling. — [Callstack newsletter](https://www.callstack.com/newsletters/react-native-evals-expo-sdk-55-and-webassembly-in-hermes)
- **Expo usage:** the Dec 2024–Jan 2025 survey (3,501 responses) found 60% of RN developers use Expo, up from 40% in 2023, and 71% use EAS Build. — [InfoQ](https://www.infoq.com/news/2025/04/state-react-native-survey-2024); [ssojet summary](https://ssojet.com/blog/highlights-from-the-2024-state-of-react-native-survey-results/) (secondary)
- **Capacitor 8 (8 Dec 2025):** built-in Android edge-to-edge through a new SystemBars plugin. Swift Package Manager is the default for new iOS projects (CocoaPods still works). 8.3/8.4 brought Android safe-area fixes, and some users still report edge-to-edge issues on 8.4.2. — [Ionic: Announcing Capacitor 8](https://ionic.io/blog/announcing-capacitor-8); [Capawesome 8.4.0](https://capawesome.io/blog/whats-new-in-capacitor-8-4-0); [GitHub discussion #8540](https://github.com/ionic-team/capacitor/discussions/8540)
- **Apple 4.2 Minimum Functionality:** "Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or 'app-like,' it doesn't belong on the App Store." This is a direct risk for a thin Capacitor wrapper. — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **PWA on iOS:** Web Push for Home Screen web apps arrived in iOS/iPadOS 16.4. It works only after the app is installed, and permission must be requested from a user tap. Safari 18.4 added Declarative Web Push, and iOS 26 opens Home Screen sites as web apps by default. — [MagicBell PWA iOS guide](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide) (secondary)
- **PWA gaps on iOS:** no Web Bluetooth, USB or NFC, no heavy background processing, and WebKit has no position on Background Sync or Background Fetch. — [MagicBell](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide) (secondary)
- **EU:** Apple moved to remove Home Screen web apps in the EU under the DMA (iOS 17.4 betas, early 2024), then reversed and kept the capability. This is EU-only and does not affect Saudi Arabia. — [HCL forum thread](https://developer.ds.hcl-software.com/t/please-note-no-more-pwa-web-apps-in-ios-starting-in-v17-4-for-eu-users/169287); [Apple developer forums](https://developers.apple.com/forums/thread/745414?page=2)

### Inferences

- **Driver app:** a PWA cannot do reliable background location (no background execution on iOS), so the driver app must be native from the start of driver operations, or drivers use the PWA only with the screen on and active.
- **Customer app:** a PWA is viable for launch, but iOS push needs the user to "Add to Home Screen" first. That is high friction for Saudi consumers, who are used to App Store apps, so a store app matters for customer retention and push.
- **Capacitor:**
  - It reuses the Vite portal almost as-is, but React-DOM UI inside a WebView feels less native.
  - Background location and push need plugins (community or Capawesome).
  - App Review 4.2 risk rises if the app is "just the website."
  - Reasonable as a stop-gap for the vendor app only.
- **Expo:** the team writes React and TypeScript, which transfers directly, and they share Zod, Supabase types, i18n messages and business logic. The UI layer must be rewritten (View/Text, not div). Expo Router mirrors file-based routing.
- **Flutter:** good RTL and maps, but Dart means no code sharing with the existing TypeScript packages. Not recommended for a two-developer TypeScript team.
- **Tamagui / React Native Web / Solito:** RN Web 0.21 is bundled with SDK 58, so one Expo codebase can technically also target web. But the existing Vite PWA and Next.js sites already exist. Sharing logic packages, not UI, is the lower-risk path. Rewriting the web onto RN Web or Tamagui is not justified.

### Gaps

- Not fetched from the release notes: the exact Expo Router version in SDK 58, and whether the Legacy Architecture is fully removed. The survey says the New Architecture is at 80% adoption. My training data says SDK 55+ dropped legacy architecture support, but I did not verify it.
- No official 2025 State of React Native Expo-usage percentage was retrieved (results.stateofreactnative.com not fetched).
- Not verified against WebKit primary docs: iOS PWA background geolocation behavior. Believed unsupported, but no primary source found.
- No Saudi-specific PWA restrictions were found. None appear to exist; the EU DMA changes do not apply.

## 2. Monorepo: Expo in pnpm + Turborepo, and sharing packages

### Takeaway

Expo officially supports pnpm workspaces and has auto-configured Metro for monorepos since SDK 52. Since SDK 54 it supports pnpm's isolated `node_modules`, but some libraries break. The documented fallback is `nodeLinker: hoisted` in `pnpm-workspace.yaml`. A single React and React Native version across the monorepo is mandatory, which matters because `apps/studio`/`site-renderer` (Next.js) and `apps/portal` (Vite) also use React.

### Cited Findings

- **Supported managers:** Expo supports Bun, npm, pnpm and Yarn monorepos and "automatically detects monorepos and configures new app projects added to a monorepo". pnpm uses `pnpm-workspace.yaml`. — [Expo monorepos guide](https://docs.expo.dev/guides/monorepos/)
- **Metro:** "Expo configures Metro automatically for monorepos" since SDK 52 via `expo/metro-config`. Remove the old manual `watchFolders`/`nodeModulesPaths` settings. — [Expo monorepos guide](https://docs.expo.dev/guides/monorepos/)
- **Isolated installs:** SDK 54 added support for isolated (pnpm-default) installs. Some libraries may fail, and the fix is `nodeLinker: hoisted` in `pnpm-workspace.yaml`. — [Expo monorepos guide](https://docs.expo.dev/guides/monorepos/)
- **Duplicates:**
  - Duplicate React Native versions in one monorepo are not supported.
  - Duplicate React in one app causes runtime errors; force a single version with an override.
  - Native modules must not be duplicated. `experiments.autolinkingModuleResolution` (SDK 54) aligns Metro with autolinking, and this is automatic from SDK 55.
  - Use `pnpm why --depth=10` to find duplicates.

  — [Expo monorepos guide](https://docs.expo.dev/guides/monorepos/)

- **Turborepo:** the guide gives no Turborepo-specific setup. It only warns that duplicate Expo modules cause build errors. — [Expo monorepos guide](https://docs.expo.dev/guides/monorepos/)

### Inferences

- **Layout:** add `apps/mobile` (or `apps/customer`, `apps/vendor`, `apps/driver`) as Expo apps, plus packages such as `packages/data` (Zod schemas, Supabase typed queries), `packages/i18n` (messages and `Intl` formatters) and a pure-TypeScript `packages/domain` (order state machine, pricing).
- **Platform-agnostic shared code:** shared packages must not import `react-dom`, Next.js or Vite-only APIs. Use `.native.ts`/`.web.ts` file splits where needed.
- **React version pinning:** React 19.2 is pinned by SDK 58. The Next.js and Vite apps must be on a compatible React 19.x, or pnpm overrides will conflict. Check this before adding Expo.
- **Turborepo:** native builds run on EAS, not in Turbo. Turbo caches only lint, typecheck and test for `apps/mobile`.

### Gaps

- No official Turborepo + Expo template details were verified (the Turborepo docs have a `with-react-native-web` example, not checked).

## 3. RTL and Arabic in React Native / Expo

### Takeaway

As of SDK 58, RTL is on by default everywhere (including Expo Go) and follows the device language through `I18nManager`. iOS also requires the language in `supportedLocales`. An in-app language switch needs `I18nManager.allowRTL/forceRTL` followed by a reload (`Updates.reloadAsync()`). `textAlign` does not accept `start`/`end`, so wrap `Text` in a shared component.

### Cited Findings

- **Default:** "RTL support is on by default" and layout follows `I18nManager`. The app renders RTL on Arabic devices. On iOS, the device language must be in `supportedLocales`. Before SDK 58, RTL was off in Expo Go. — [Expo localization guide](https://docs.expo.dev/guides/localization/)
- **Config plugin:** `expo-localization` accepts `"supportsRTL": false` to disable RTL and `"forcesRTL": true` to force it (for testing or RTL-only apps). — [Expo localization guide](https://docs.expo.dev/guides/localization/)
- **Runtime switch:** `I18nManager.allowRTL(x); I18nManager.forceRTL(x); Updates.reloadAsync();`, only when the value differs from `I18nManager.isRTL`. This does not work in Expo Go, which resets RTL preferences. — [Expo localization guide](https://docs.expo.dev/guides/localization/)
- **Expo Router:** wrap navigators in `LocaleProvider` with `direction` so headers, transitions and gestures mirror. It affects navigation only, not content. — [Expo localization guide](https://docs.expo.dev/guides/localization/)
- **Layout and text rules:**
  - Use `start`/`end` in flex styles; they auto-mirror.
  - `textAlign` does not accept `start`/`end`: `left` acts as start and `right` as end, so set it explicitly on each `Text` through a reusable component.
  - Use `getLocales()[0].textDirection` to read the locale's direction, and `getCalendars()` for 24-hour clock and first weekday.

  — [Expo localization guide](https://docs.expo.dev/guides/localization/)

### Inferences

- **Recommended pattern:** follow the device language by default. Offer an in-app AR/EN toggle that persists the choice, calls `forceRTL` and reloads. Saudi users often run English-language phones but want the Arabic app, or the reverse, so the toggle is needed.
- **Number formatting:** reuse the repo's `@alahillah/i18n` `ar-AE-u-nu-latn` approach. For Saudi Arabia, `ar-SA-u-nu-latn` (or `nu-arab` if the business prefers Arabic-Indic digits) is the analogue. Hermes in recent RN ships `Intl` support. Not verified here; test `Intl.NumberFormat` and `DateTimeFormat` on device.
- **Arabic fonts:** bundle an Arabic-capable font (e.g. IBM Plex Sans Arabic, Noto Sans Arabic, Tajawal) through `expo-font`. System fonts render Arabic, but brand consistency with the web requires bundling.
- **Lint rule:** add a rule banning `marginLeft`/`left`/`paddingRight` in RN styles, mirroring the repo's logical-class rule.

### Gaps

- No official Expo guidance was fetched on Arabic font bundling, or on Hermes `Intl` completeness for `ar-SA` (Hijri calendar, digit systems).
- Known pitfalls not verified from primary sources: `I18nManager` state cached across launches, and Android needing `android:supportsRtl`. Expo config handles this by default per the guide.

## 4. Supabase in React Native (auth storage, phone OTP, deep links, Realtime)

### Takeaway

The official Supabase Expo tutorial uses `createClient` with a custom encrypted storage (`LargeSecureStore`): an AES key in `expo-secure-store` and the encrypted session in AsyncStorage, because SecureStore values are limited to 2048 bytes. Set `detectSessionInUrl: false` and handle deep links manually. For Saudi phone OTP, the Send SMS Hook lets you use a regional SMS or WhatsApp provider instead of Twilio, MessageBird, Textlocal or Vonage.

### Cited Findings

- **Client options:** `createClient(url, publishableKey, { auth: { storage: new LargeSecureStore(), autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })`. — [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
- **SecureStore limit:** "As Expo's SecureStore does not support values larger than 2048". Hence the AES-256 key in SecureStore plus encrypted data in AsyncStorage. — [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
- **Deep links:** email verification requires handling deep links yourself, because `detectSessionInUrl` is false. — [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
- **Built-in SMS providers:** Twilio, MessageBird, Textlocal and Vonage. — [Supabase blog: Auth hooks](https://supabase.com/blog/third-party-auth-mfa-phone-send-hooks)
- **Send SMS Hook:** replaces built-in sending with a POST to your HTTPS endpoint. Supabase suggests it for regional SMS providers or channels like WhatsApp. — [Supabase Send SMS Hook docs](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook)

### Inferences

- **OTP delivery:** phone OTP via the Send SMS Hook to a Cloudflare Worker (`apps/api`) fits the existing architecture and keeps the service key out of the app. Use a KSA-registered sender ID provider (e.g. Unifonic or Taqnyat, the usual local options; unverified here) or WhatsApp OTP.
- **Phone OTP and deep links:** phone OTP avoids the deep-link complexity of magic links entirely. That is a good fit for Saudi consumers and drivers.
- **AppState refresh:** the tutorial page fetched did not show it, but the standard Supabase RN pattern adds an AppState listener calling `supabase.auth.startAutoRefresh()`/`stopAutoRefresh()` (training knowledge, unverified for 2026). Confirm when implementing.
- **Realtime:** works in RN over WebSocket while the app is foregrounded. Background updates (order status) should arrive via push notifications, not Realtime.

### Gaps

- Not verified: KSA sender-ID registration rules (CST / CITC) and which providers support Saudi routes.
- Not checked: the Realtime-on-mobile docs (reconnect behavior, background).

## 5. Native capabilities: push, maps, background location, camera, scanning, offline

### Takeaway

Driver background tracking is feasible with `expo-location` + `TaskManager` in a development build (not Expo Go). It carries the heaviest store-review burden: a Google Play declaration form, a 30-second video and prominent disclosure, and Apple's `UIBackgroundModes` `location` with "Always" permission. `expo-maps` uses Apple Maps on iOS and Google Maps on Android (iOS 17+). If Google Maps is required on iOS, use react-native-maps or another library.

### Cited Findings

- **Task registration:** `startLocationUpdatesAsync(taskName, options)` with `TaskManager.defineTask` at module top level delivers updates in the background. — [expo-location docs](https://docs.expo.dev/versions/latest/sdk/location/)
- **Android foreground service:** set `foregroundService: { notificationTitle, notificationBody }`. The config plugin flags are `isAndroidBackgroundLocationEnabled` (adds `ACCESS_BACKGROUND_LOCATION`) and `isIosBackgroundLocationEnabled` (adds `location` to `UIBackgroundModes`). `isAndroidForegroundServiceEnabled` defaults to true when Android background is enabled. — [expo-location docs](https://docs.expo.dev/versions/latest/sdk/location/)
- **Expo Go:** iOS background location "is not supported in the Expo Go app", and Android foreground and background services are unavailable in Expo Go. A development build is required. — [expo-location docs](https://docs.expo.dev/versions/latest/sdk/location/)
- **Permission flow:**
  - Foreground permission must be granted first.
  - On Android 11+, the background request opens Settings.
  - On iOS, background needs "Always"; users may grant only "When In Use". "Allow Once" blocks further prompts.

  — [expo-location docs](https://docs.expo.dev/versions/latest/sdk/location/)

- **Termination:** "Background location will stop if the user terminates the app". A terminated Android app is not restarted by location events. — [expo-location docs](https://docs.expo.dev/versions/latest/sdk/location/)
- **Google Play background location policy:**
  - Background access is allowed only for core functionality.
  - Declare **one** feature in Play Console (App content > Sensitive app permissions > Location permissions).
  - Submit a ≤30 s video showing the feature working while the app is not in use, the disclosure and the prompt.
  - Show a prominent in-app disclosure before the prompt, mentioning "location" and "when the app is closed or not in use".
  - Provide a non-PDF privacy policy.
  - "Delivery/service tracking … for users (not drivers)" is listed as foreground-capable.
  - Foreground-service location must be a continuation of a user action and stop when the task ends.

  — [Google Play background location help](https://support.google.com/googleplay/android-developer/answer/9799150)

- **Apple background use:** Apple 2.5.4: "Multitasking apps may only use background services for their intended purposes: VoIP, audio playback, location…". Apple 5.1.5: use Location Services only when directly relevant. — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **expo-maps:**
  - iOS uses `AppleMaps.View` with no key.
  - Android uses `GoogleMaps.View` and needs a Maps SDK for Android key restricted by package name and SHA-1.
  - Google Maps on iOS is not supported.
  - Requires iOS 17+; marker tap callbacks need iOS 18+.

  — [expo-maps docs](https://docs.expo.dev/versions/latest/sdk/maps/)

### Inferences

- **Driver tracking design:** start tracking when the driver taps "Start shift/route". Run an Android foreground service with a persistent notification and stop at shift end. That fits Google's foreground-service wording ("continuation of a user-initiated action") and may avoid the full background declaration.
- **Customer-side tracking:** customers see the driver location via Supabase Realtime, foreground only.
- **Play policy and driver apps:** Google's policy explicitly treats delivery tracking for _users_ as foreground. A _driver_ app justifying background tracking is the stronger case, but expect manual review. A separate driver app keeps this permission out of the customer app's review, which is a strong argument for separating apps.
- **Push:** `expo-notifications` with EAS push credentials (FCM v1 for Android, APNs for iOS). Send through the Expo Push API or directly from the `apps/api` Worker. Not fetched this session; standard Expo practice.
- **Camera and scanning:** `expo-camera` covers proof-of-pickup photos and has built-in barcode/QR scanning, which handles garment tags without an extra dependency. Upload photos to Supabase Storage with RLS. (Training knowledge; not verified this session.)
- **Offline:** drivers in industrial Jubail areas may lose signal. Queue status updates and photos locally (expo-sqlite / MMKV) and sync on reconnect. Full offline-first sync (PowerSync, WatermelonDB) is probably overkill for an MVP.

### Gaps

- Not fetched: `expo-notifications` docs (FCM v1 setup), `expo-camera` barcode-scanning docs, react-native-maps New Architecture status, and MapLibre RN status.
- No source on Apple's specific review stance for driver or employee tracking apps beyond 2.5.4 and 5.1.5.

## 6. App store requirements (Apple, Google, Saudi specifics)

### Takeaway

Enroll Apple as an **organization**, which needs a D-U-N-S number for the legal entity (no trade names or branches; allow about 7 business days). Apple's fee is $99/year. A Google Play **organization** account avoids the 12-testers/14-days closed-test rule that applies to new personal accounts. Both stores require in-app account deletion; Google also requires a web deletion link. Laundry is a physical service, so Apple requires a non-IAP payment method, which allows Apple Pay or a card or mada gateway. Sign in with Apple, or an equivalent privacy-preserving login, is needed only if you offer Google or other social login.

### Cited Findings

- **Apple organization enrollment:** requires a D-U-N-S number to verify legal-entity status. Apple does not accept DBAs, trade names or branches. D&B can take up to 5 business days, plus up to 2 more for Apple to receive the data. — [Apple D-U-N-S help](https://developer.apple.com/support/D-U-N-S/)
- **Apple fee:** $99 USD per year, the same for individuals and organizations. — [Apple D-U-N-S/enrollment help via search summary](https://developer.apple.com/support/D-U-N-S/) (confirm on Apple's enrollment page; no SAR price found)
- **Google closed test:** personal developer accounts created after 13 Nov 2023 must run a closed test with ≥12 testers opted in continuously for ≥14 days before production access. Opting out restarts the count. — [Google Play Console help](https://support.google.com/googleplay/android-developer/answer/14151465)
- **Google account deletion:** apps must offer an in-app path to delete the account and its data. They must also provide a working web link where deletion can be requested without reinstalling, and answer the Data safety "Data deletion" questions. — [Google Play account deletion policy](https://support.google.com/googleplay/android-developer/answer/13327111)
- **Apple account deletion:** guideline 5.1.1(v): "If your app supports account creation, you must also offer account deletion within the app." — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **Apple 4.8 Login Services:** apps using a third-party or social login for the primary account must also offer an equivalent service that limits data to name and email, allows a private email, and does no ad tracking. Exempt: apps using only the company's own account system, such as phone OTP. — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **Apple 3.1.3(e):** physical goods or services consumed outside the app "must use purchase methods other than in-app purchase … such as Apple Pay or traditional credit card entry." — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **Apple 4.2.6 template apps:** rejected unless submitted by the content provider. Apple 4.3(a): "Don't create multiple Bundle IDs of the same app". — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Inferences

- **Login:** phone OTP only means Sign in with Apple is not required. Adding Google Sign-In would trigger 4.8.
- **Payments:** mada and Apple Pay go through a Saudi PSP (e.g. Moyasar, HyperPay, Tap; unverified here). Apple IAP is not allowed or needed for laundry services. The repo's "no payments" rule (CLAUDE.md rule 8) applies to the Al Ahillah studio. The marketplace may need its own payment decision, which is the user's call.
- **App separation and 4.3:** three apps with different purposes (customer, vendor, driver) are not "the same app" under 4.3(a). But per-laundry white-label apps would fall under 4.2.6/4.3. Keep one marketplace customer app, not one app per vendor.
- **Google organization account:** register it under the company. This avoids the 14-day/12-tester gate. It typically needs a D-U-N-S number too (not confirmed from the fetched page).

### Gaps

- Not fetched: Google Play's $25 one-time registration fee and its organization D-U-N-S requirement. Believed current, not verified this session.
- Not researched: Apple privacy manifests (required-reason APIs). Expo SDKs ship privacy manifests for their modules (training knowledge, unverified).
- Not verified: Saudi App Store specifics (mada in Apple Pay, local PSP support for Apple Pay, Saudi storefront presence or ratings).

## 7. One app with role switching vs separate apps; what Saudi players do

### Takeaway

Saudi delivery leaders split roles across apps. HungerStation publishes a separate "Hungerstation rider" app in the Saudi App Store. This review found no confirmation for Jahez or Mrsool. Separate apps (or at least a separate driver app) isolate background-location permissions, keep the customer app lean and match how the industry does it.

### Cited Findings

- **HungerStation:** "Hungerstation rider" is a separate free app on the Saudi App Store; it "helps the Rider of HungerStation deliver orders to the customer's location". — [App Store (SA): Hungerstation rider](https://apps.apple.com/sa/app/id1417971080)
- **Mrsool:** started as a courier service with a courier-bidding model. Its app structure was not confirmed. — [Deonde blog](https://deonde.co/blog/top-food-delivery-apps-in-saudi-arabia/) (secondary)
- **Washmen:** no evidence of operations in Saudi Arabia. It is a Dubai-based laundry operator (Series B $6.2M) whose Saudi link is a 2015 seed investment from a Saudi angel. — [CINET](https://www.cinet-online.com/dubai-based-laundry-service-washmen-raises-6-2-million-to-facilitate-further-growth/); [ArabNet](https://www.arabnet.me/english/editorials/entrepreneurship/investment/washmen-laundry-app-gets--400000-in-seed-funding)
- **Laundry players in Saudi Arabia:** Washlee (Riyadh) and CleanLine (Dubai, Riyadh, Jeddah, Dammam, Al Khobar). — [App Store: Washlee](https://apps.apple.com/sa/app/%D9%85%D8%BA%D8%A7%D8%B3%D9%84-%D9%88%D8%A7%D8%B4%D9%84%D9%8A-laundry-washlee/id1526802483); [App Store: CleanLine](https://apps.apple.com/app/id1095259220)

### Inferences

- **Recommendation:**
  - (a) **Customer app**: store app, consumer-facing.
  - (b) **Driver app**: separate store app holding background location, camera and scanning.
  - (c) **Vendor app**: start as the existing PWA portal (web is fine for laundry counter staff on tablets or desktop). Wrap later, or add a "partner" Expo app.
- **Code sharing:** use one Expo monorepo with shared packages, so the extra apps cost little.
- **Single-app alternative:** one app with role switching saves store overhead. But it mixes background-location justification into a consumer app and complicates review. That is the Google declaration "one feature" rule and Apple 5.1.5.

### Gaps

- Not confirmed: Jahez partner/courier apps, Mrsool courier app listings, and Saudi laundry competitors' (Washlee etc.) driver or vendor app structure. These need direct App Store searches.

## 8. Phased path, timeline, costs and OTA updates

### Takeaway

Phase 1: responsive web + PWA for customers and vendors, with the driver flow as a foreground-only PWA. Phase 2: Expo customer and driver apps sharing packages. EAS costs are low at this scale. Free covers 15 iOS + 15 Android builds a month and 1,000 Update MAUs. Starter at $19 per month includes $45 build credit and 3,000 MAUs.

### Cited Findings

- **EAS Free:** $0; up to 15 Android + 15 iOS builds per month; 1,000 EAS Update MAUs; low queue priority; 1 macOS concurrency. — [Expo pricing](https://expo.dev/pricing)
- **EAS Starter:** $19 per month plus usage; $45 build credit; 3,000 MAUs, then $0.005/MAU (3,001–200k); high priority; 2 macOS concurrency. — [Expo pricing](https://expo.dev/pricing)
- **EAS Production:** $199 per month plus usage; $225 credit; 50,000 MAUs. Enterprise is custom, from $1,000. — [Expo pricing](https://expo.dev/pricing)
- **EAS build overage:** Android medium $1 / large $2; iOS medium $2 / large $4 per build. — [Expo pricing](https://expo.dev/pricing)
- **EAS Observe:** native crash reporting announced 7 Oct 2026; requires 57.0.21+ on SDK 57. — [Expo changelog](https://expo.dev/changelog)

### Inferences

- **Suggested phases** (estimates are my judgment, not sourced):
  - **Phase 0 (in parallel, start now, about 2–3 weeks of calendar time):** company D-U-N-S, Apple organization enrollment, Google Play organization account, KSA SMS sender ID, payment gateway onboarding.
  - **Phase 1 (about 6–10 weeks):** shared packages (`domain`, `data`, `i18n`). Responsive web/PWA for customer ordering and vendor order management. Web Push for Android and installed iOS users, with SMS/WhatsApp notification fallback. Driver flow as a mobile web page used with the screen on.
  - **Phase 2 (about 8–12 weeks for two developers):**
    - Expo customer app (Expo Router, phone OTP, push, maps, order tracking).
    - Expo driver app (background location with foreground service, camera proof photos, QR garment tags, offline queue).
    - Store review cycles of 1–3 weeks, including Google's background-location declaration.
  - **Phase 3:** vendor native app, or a Capacitor wrapper of the portal, only if vendors demand push or scanning beyond what the PWA can do.
- **Cost (Year 1):** Apple $99/yr, Google (about $25 one-time, unverified), and EAS Free or Starter ($0–$228/yr plus small build overage). Google Maps Platform usage is extra (not researched).
- **OTA updates:** EAS Update lets the team ship JS-only fixes without store review. A $19 Starter plan covers 3,000 MAUs, roughly enough for an early Jubail launch (inference). Native changes (new permissions, SDK upgrades) still need store builds. Plan for one SDK upgrade roughly every 4–6 months, because Expo releases about three SDKs a year (changelog cadence).

### Gaps

- No sourced industry benchmarks for delivery-app development time or cost in Saudi Arabia.
- Google Maps Platform pricing and Saudi map data quality (Google vs Apple vs MapLibre/HERE) were not researched.
- App Store review times for Saudi apps were not researched.
