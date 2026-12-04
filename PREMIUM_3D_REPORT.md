> Historical selective-depth release. The subsequent account reliability/design update is documented in [ACCOUNT_AUTH_REPORT.md](ACCOUNT_AUTH_REPORT.md). Measurements below describe the earlier premium-depth build.

# College Connect — selective premium depth

**Completed: 5 November 2026 (Asia/Kolkata).** The approved forest-green redesign is retained. The app is still primarily a clean 2D workspace; only the separate landing route `/welcome` uses WebGL. The root `/` remains the existing role-aware dashboard. Open the existing live preview and visit `/welcome` to see the main visual.

## What changed

- **Landing:** a bespoke abstract collaboration sculpture: layered project sheets, forest/sage nodes, fine connections, rounded geometry, warm lighting and contact shadows. Fine-pointer movement gives a restrained damped response. Existing headings, actions, project links and sections are retained. No image/model/texture downloads and no new sample records.
- **Account/login/register:** a small reusable CSS-only layered project mark; no changes to forms, validation, submission or authentication.
- **Dashboard:** the same mark sits discreetly near the date. Existing composition, search, quick links and actions remain intact. It is hidden on narrow layouts.
- **Explore Projects:** subtle hover lift/tilt on fine-pointer, non-reduced-motion devices; keyboard focus has a border/shadow treatment without tilt. Touch does not depend on hovering.
- **Recommendations:** the actual API-returned hybrid compatibility is displayed to three decimals on its existing 0–1 scale. Every badge says **“Not ability or probability.”** Existing factor explanations, limitations, weights and ranking logic are unchanged. Seven rendered scores were checked against real API responses, not mocked values.
- **Profiles/portfolio:** subtle static layered edges on the existing profile/avatar, self-declared skill chips and portfolio cards. No achievements, credentials or verified-expertise claims were invented.

`Premium-3D-Before-and-After.html` contains embedded, actual before/after screenshots of five screens; it works offline and is not a substitute for running the full application. The earlier `UI-Before-and-After.html` remains the historical Checkpoint 1 → approved redesign comparison.

## Implementation and performance choices

The only added runtime dependency is **Three.js 0.187.0**, pinned in the lockfile. No R3F, animation framework, OrbitControls, models, texture/HDR loaders or remote assets were added. Its MIT license is included at `docs/licenses/three-LICENSE.txt`.

| Module | Responsibility |
|---|---|
| `src/components/experience/CollaborationVisual.jsx` | Static CSS sculpture, visibility/idle loading, device/motion policy and failure handling |
| `collaborationScene.js` | Camera/lights/renderer, bounded pose response, resize/visibility/context lifecycle and disposal |
| `collaborationGeometry.js` | Small reusable geometries/materials, abstract sculpture and shared-resource disposal |
| `demandLoop.js` | One coalesced requestAnimationFrame loop that stops when settled or inactive |
| `DepthMark.jsx` | CSS-only accent for account/dashboard; no Three.js import |
| `src/premium-depth.css` | Scoped additive depth styles; does not replace either existing stylesheet |

The scene loads dynamically only for an eligible, visible landing visual, after an idle opportunity (1.6-second scheduling deadline). The static composition is already present during loading. Reduced motion, Save-Data and reported device memory below 4 GB skip the scene download. Browsers without these optional device APIs use the remaining checks. WebGL2/initialization/download failure or context loss retains the static composition. Actual GPU speed is not automatically benchmarked.

Rendering is **on demand**, not an endless floating animation: a brief reveal or pointer response settles, then no further frames are requested. Offscreen and document-hidden states pause rendering. There is no gyroscope input or touch orbit/drag interception. Touch scrolling remains native. DPR is capped at 1.25 for narrow visual panels and 1.5 otherwise; one shadow map is 512² or 1024². The small canvas retains its drawing buffer so the last on-demand frame remains available; this has a modest buffer-memory cost rather than requiring a permanent render loop.

Unmount cancels the frame loop/idle callbacks, disconnects observers, removes listeners/canvas, disposes unique geometries/materials/shadow target/renderer and releases the context. A failed scene does not retry on every scroll. Three repeated SPA mount/unmount cycles released all three created WebGL contexts and deleted GPU buffers; this is observed lifecycle verification, not a universal memory-leak certification.

### Measured production bundle

Compressed sizes below use Python gzip level 9 consistently for both builds, in bytes. Vite's printed gzip estimates use different compression defaults. See `docs/verification/premium-3d/bundle.json` for exact files.

| Asset | Checkpoint 2 raw / gzip | Current raw / gzip |
|---|---:|---:|
| Initial application JavaScript | 425,610 / 124,919 | 430,575 / 126,484 |
| Stylesheet | 70,447 / 14,649 | 77,207 / 16,424 |
| Optional landing scene + Three.js | — | 544,973 / 135,632 |

Initial JS+CSS adds **3,340 compressed bytes (~3.3 KiB)**. The optional scene is **~132.5 KiB gzip**, separate from the initial application. It was not requested on the ordinary dashboard or in reduced-motion/Save-Data/low-memory tests. This is lazy loading, not a claim that Three.js is free: Vite still emits its >500 kB **raw lazy-chunk** warning, intentionally not hidden. Existing nonfatal React Router bundler directive warnings also remain. Hosting must enable compression to obtain compressed transfer sizes.

## Executed verification

All listed final runs passed; logs and actual screenshots are under `docs/verification/premium-3d/`.

| Check | Result |
|---|---|
| Production `npm run build` | PASS |
| Existing backend pytest suite | **29 passed**, 19.22 s; dedicated owned `_test` database and isolated upload location |
| Existing `npm run check` | **11 browser suites passed** |
| Existing `npm run check:ui` | **45 route/width combinations passed**, no overflow, keyboard/modal/form/search/notification checks |
| Existing approved-redesign contract | PASS; forest navigation, larger hero, preserved green, project headers and actions |
| Existing connected browser suites | **2 passed**, separate restored test database/upload copy |
| Existing connected UI regression | PASS; duplicate-request checks, injected-503 unsaved-edit preservation, actual recommendations/explanations, logout |
| Existing audit-fix suite | PASS; moderation hide/resolve/restore, key warnings, profile persistence/request count and gap consistency |
| Student / Faculty / Admin auth | PASS in fresh contexts, both isolated cookie-only setup and the main 8080 preview; real password login, role/CSRF enforcement, reload and logout |
| New `npm run check:depth` | **13 grouped checks passed**: actual WebGL, idle stop, pointer wake/settle, visibility/offscreen, teardown, fallback policies, failed chunk, context loss, live reduced motion, three touch widths |
| New connected depth check | PASS; **7 displayed scores equal actual API scores**, truthful labels and mobile fit |
| Offline comparison | Embedded screenshots/toggle/screen selector verified without network |
| Preservation | **23 non-session main tables unchanged**; **35 backend/schema/tests/backup/upload files byte-identical** to Checkpoint 2; base/workspace CSS, App routes/navigation and existing sample catalog unchanged |

The earlier visual contract was made deterministic by waiting for the first project card before asserting card counts; no business assertion was removed. Generated screenshots in `checks/` were refreshed by existing suites.

Test-environment issues were corrected without application workarounds: restore used shell redirection because the PostgreSQL service user cannot traverse the private home directory; the audit-fix runner requires preview-token mode for its Node HTTP helper, so that flag was enabled only for the isolated API after cookie-only auth testing; touch scrolling was exercised using dispatched touch swipes because the headless synthetic-gesture helper did not scroll. Final suites passed. Mutation tests never targeted the main database or upload folder. The temporary test servers/databases were removed afterward.

### What these checks do not establish

WebGL was actually rendered by Chromium **ANGLE SwiftShader**. The sandbox reports 2 GB device memory, so tests explicitly simulated 8 GB eligibility to exercise real WebGL rather than quietly photographing only the low-memory fallback; the real 2 GB fallback was separately tested. Software-renderer timing is not native GPU performance. Document-hidden behavior was checked with a synthetic visibility signal; real offscreen scrolling was also tested. No native Mac, Safari/Firefox, physical phone, thermal/battery, network-throttled Lighthouse/Core Web Vitals, broad load/security audit or WCAG certification was executed. Console 401s for anonymous session probes and expected errors from deliberately failed WebGL/download cases are not represented as clean-console claims. No uncaught application exceptions occurred in the depth suite.

## Preservation and rollback

No backend source, endpoint, database/schema/migration, AI implementation, auth logic, existing record or upload was changed. All 23 existing route paths remain. Session rows may naturally change during login/logout verification and are excluded from the record comparison. Existing landing/local-preview sample content was preserved, not introduced or substituted for connected data.

Both independent rollback artifacts are untouched:

- Checkpoint 1 SHA-256: `7f910697b5173e296d60e0d2fea8c4e3518a600030864293ea2937bf24e0ceb6`
- Checkpoint 2 SHA-256: `b0d344c5f6e5b20f382e18f4f08c05cce7933e2949d834101da088b493ea2745`

They remain in `checkpoints/checkpoint-1/` and `checkpoints/checkpoint-2/` in the shared workspace, separate from the newly updated `College-Connect.zip`. A source rollback must not overwrite newer database records/uploads automatically.

## Full project and reproduction

The updated complete ZIP still includes the React source/production build, FastAPI backend, SQL migrations, saved PostgreSQL dump, matching uploads, local AI implementation, tests and setup/editing/hosting/credentials/backup guides. Installed dependencies and AI weights are not bundled; install/download them per `DOWNLOAD_AND_RUN.md`. The existing saved DB dump is unchanged; this UI update did not reseed or reset anything.

```sh
npm ci
npx playwright install chromium
npm run build
# Start the API and built preview on 8000/8080 using the existing setup guide.
npm run check:depth
# Only against an isolated restored demonstration installation:
BASE_URL=http://localhost:8081 DEMO_PASSWORD='<supplied privately>' npm run check:depth:connected
```

Never aim the mutation suites at institutional/user data. The optional 8081 example is a temporary loopback regression target, not a second deployed frontend; the live preview remains 8080. Keep the API calls same-origin/relative. To tune only the artwork, edit geometry/materials or `premium-depth.css`; do not touch business/API code.
