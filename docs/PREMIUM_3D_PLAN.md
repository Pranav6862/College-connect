# Selective premium depth — implementation plan

Keep Checkpoint 2 (`b0d344c5f6e5b20f382e18f4f08c05cce7933e2949d834101da088b493ea2745`) frozen. Preserve the forest-green workspace, fonts, routes and all features. No backend, API/auth service, schema, seed, recommendation algorithm or existing-record changes.

## Scope

1. Landing `/welcome`: retain content/actions/project links; add a side-by-side abstract collaboration sculpture made from small Three.js geometries with soft lighting/contact shadow. Separate geometry, render lifecycle and interaction scheduling. No external models/textures/fonts.
2. Load the scene dynamically only when visible and effects are appropriate. Static CSS sculpture remains beneath it while loading and if WebGL, download or context initialization fails. Reduced-motion/Save-Data/low-memory modes retain the static sculpture without downloading Three.js.
3. Render on demand, not continuously: a bounded reveal and damped fine-pointer response, then stop. Pause offscreen/hidden, clamp DPR/shadow resolution, respect touch scroll, cancel animation/listeners/observers and dispose GPU resources on unmount.
4. Account/dashboard: reuse a small CSS-only layered mark; no WebGL contexts. Project cards: subtle fine-pointer hover depth, no transform on touch/reduced motion. Profiles/portfolios: static layered edges. Recommendations: visually distinguish the actual returned 0–1 compatibility score, explicitly not ability/probability.
5. Scope new styles in `premium-depth.css` without replacing the existing workspace/base styles. Add only `three` as a runtime dependency; no second scene framework.

## Verification

Capture before/after screenshots. Test actual WebGL, no-WebGL, reduced-motion, Save-Data, touch widths, lazy-loading, idle rendering, pointer response, offscreen/tab pause and route cleanup. Measure initial/lazy raw+gzip bundles against the baseline. Run frontend build/local/UI/connected/auth/backend regressions using isolated mutation-test records; compare main data, uploads and checkpoint hashes. Record executed outcomes and limitations, not inferred performance claims.
