# College Connect Mobile — implementation milestone 1

**Status: native projects and tested shared foundation implemented. NOT yet a shippable native release or a massive-scale-certified system.** All development for this milestone is confined to `College-Connect-App/project/`. Parent starter documents describe the initial copy; this file is the current implementation status.

## Implemented

- Pinned **Capacitor 8.6.2** core/CLI/Android/iOS; generated actual `android/` and `ios/` source projects and synchronized built React assets. Node **22+** is required for Capacitor commands.
- Kept the approved React UI, green/sage styles, account design, existing backend endpoints/roles and real Python AI. PostgreSQL, uploads and AI processing stay on the server. No new business records, mock replacement recommendations or native-bundled model weights.
- Added validated native HTTPS API-origin configuration; web requests remain relative/same-origin. Missing/unsafe native server settings fail clearly instead of silently calling a phone's localhost.
- Native builds do **not** read/write the anonymous sample workspace or use preview-session tokens. Unauthenticated native users see the existing account UI without demo projects/role switching. Server-provided roles remain authoritative. The existing website's labelled prototype is unaffected.
- Integrated native HTTP as the **cookie-session candidate**, keeping the backend session/CSRF/revocation flow. No bearer-token workaround or OS preferences store was added. Native cookie persistence, HttpOnly/header visibility, timeouts and WebView/HTTP-plugin interactions still require device/security verification; the integration is not certified complete.
- Added native-only safe-area/touch/keyboard styling, Android back handling and listener cleanup. These hooks are implemented, not device-verified.
- Added streamed native protected-file transfer into private temporary cache and the platform share sheet, rather than large base64 copies through JavaScript. Failed transfers are removed; successful shares are retained briefly so recipients can read their URI, then expired cached downloads are cleaned at startup; logout attempts cache purge. **Cookie-jar parity, denial handling, share lifetime and cleanup must pass device tests before release.** Existing web uploads/downloads are retained.
- Generated College Connect app icons/launch artwork. Android backup and cleartext traffic are disabled; file sharing is restricted to temporary app cache. Added the Filesystem required-reason privacy manifest to the iOS resources. Store privacy declarations/signing still require owner review.
- Bounded workspace startup reads to **four simultaneous requests**, preserving order and avoiding cross-user caching. This does not paginate or reduce the total records returned.
- Added a bounded server-side PostgreSQL pool (default max **8 per process**, queue **32**, wait **5s**) with transaction commit/rollback/reset, shutdown cleanup, connection checking and a retryable 503 when capacity is exhausted.
- Removed the post-feed attachment **N+1 query**: one authorized post query plus one batch attachment query. Private/campus/moderation filters and response shape are preserved. No schema migration was required.
- Added API/config/concurrency tests, pool/reset/batch-query tests, an opt-in read-only load-smoke runner and a release checker that deliberately remains **blocked** without real build/device/load evidence.

## Executed results

Reports are in `mobile/reports/`. Browser tests below targeted this mobile project's built assets and its copied backend on temporary loopback 8081/8001, with dedicated `_test` databases and a separate upload copy—not the original website or its database.

| Check | Result |
|---|---|
| React production build | PASS; previous Router directive / large optional landing-scene warnings remain |
| Capacitor Android/iOS add + sync | PASS; native source projects created, plugin/assets synchronized |
| API/config/read scheduling unit checks | PASS; 100 tasks retain order with max concurrency 4; unsafe origins blocked; native preview-token fallback disabled |
| Full-response timeout tests | PASS in JavaScript/web transport; native abort behavior remains a device gate |
| Backend tests | **31 passed, 19.73s**: existing 29 plus bounded pool/rollback/transaction-local timeout and constant two-query post metadata tests |
| Existing local browser suites | **11 passed** |
| Existing layout suite | **45 route/width combinations passed** plus discovery checks |
| Real Student/Faculty/Admin checks | PASS, cookie-only isolated HTTP setup: password login, role/CSRF, reload/logout |
| Existing connected UI | PASS: actual recommendations/explanations, injected-503 form recovery, request counts and mobile layout |
| Signup/auth regression | PASS: real isolated signup/login, duplicate email, invalid password, duplicate-submit guard, post-auth workspace recovery, offline messages, four widths and CSS motion |
| Existing connected workflows | **2 suites passed**, including teams/exchanges/workshops/moderation/session revocation |
| Native auth-shell simulation | PASS in Chromium with a simulated platform flag: no demo records/sidebar/storage; missing native API config is a recoverable error. **Not a native device test.** |
| Small load smoke | **200 health requests, concurrency 8, 0 errors**; p50 **16.45ms**, p95 **30.36ms**, 1.331s total on this sandbox. Tiny health payload only, not representative student capacity. |
| Runtime dependency audit | npm audit `--omit=dev` reported **0 known vulnerabilities** at execution time; not a security certification |
| Native toolchain preflight | Node 22 available via execution tool; host Java 11 is below required 21, Android SDK 36 absent, Xcode absent |
| Native release check | **BLOCKED as intended**; no signed build/device/load evidence supplied |

Capacitor Doctor's Android metadata success is **not** a Gradle/APK compilation result. No APK/AAB/IPA, Android emulator/device build, iOS simulator/archive, native protected-file test, hardware performance result or store submission is claimed. iOS requires a suitable Mac/Xcode toolchain; Android needs Java 21 and SDK 36 for this generated project.

## Why this is not yet “massive student data ready”

The legacy workspace still requests complete project/student/post lists and stores/maps them in the client. Reducing simultaneous requests and using a pool does not fix response growth or DOM/list memory at campus scale. Read `mobile/PERFORMANCE_AND_SCALE.md`: cursor-based list APIs and coordinated UI loading, query plans/index work using representative data, AI/NAT-rate-limit/concurrency policy, deployment connection/memory budgets, backups and measured authenticated workload tests are release blockers. They were not hidden behind a synthetic health benchmark.

## Next inputs / release blockers

1. Your actual deployed **HTTPS API origin**, ownership-confirmed Android/iOS application identifier and intended distribution method.
2. Target registered students, peak concurrent active users, approximate projects/posts/files and acceptable startup/API latency. No capacity number has been assumed or certified.
3. A Java 21 / Android SDK 36 environment and Mac/Xcode environment, signing/developer accounts and physical test devices.
4. Native cookie/CSRF/session restore/revocation/logout, uploads/downloads/sharing, back/keyboard/safe areas, slow/offline/resume, accessibility and privacy checks on both platforms.
5. Representative scale/security/restore evidence and store information.

`capacitor.config.json` deliberately uses **`com.example.collegeconnect` as a development placeholder**, not an identity owned by the developer. Replace it consistently in both generated native projects before a real release. `mobile/release-evidence.json` remains `not_run`; do not mark it passed without actual evidence.

## Build/use this development source

```sh
# In College-Connect-App/project, using Node 22+
npm ci
npm run build
npm run mobile:check
node checks/auth-timeout.mjs

# Supply your real public HTTPS origin; the template is .env.native.example.
export VITE_NATIVE_API_ORIGIN='<your real HTTPS origin, no /api suffix>'
npm run mobile:sync
npm run mobile:toolchain
# Then compile with Android Studio/Gradle or Xcode on the right host.
npm run mobile:release:check
```

`mobile:sync` validates configuration and syncs assets; **it does not compile/sign native code**. Native HTTP is explicitly enabled for cookie/multipart transport; do not enable broad navigation, cleartext HTTP or disable CSRF to work around a failed test. `project/README.md` and the existing setup/DB guides describe the web/backend baseline; use this status file for current mobile facts.

The original website ZIP and both independent checkpoint ZIPs are verified unchanged. Original working-tree comparison found differences recorded in `mobile/reports/original-preservation.log`; the historical database snapshot comparison also failed, so complete working-tree/database preservation is not certified. No root files were restored or overwritten during final verification. No main database reset/reseed was performed. The downloadable development-source package intentionally omits installed dependencies, private runtime credentials, caches, signing secrets and historical comparison HTML/screenshots; the full historical source/evidence remain in the original preserved project and starter archive. It includes current source/native projects, backend/SQL/backup/uploads, build assets, tests, setup docs, release blockers and a new file-integrity manifest. It is not a store-installable app package.
