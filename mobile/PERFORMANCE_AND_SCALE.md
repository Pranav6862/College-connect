# Performance and scale: changes, limits, next gates

## Implemented and tested

1. **Bounded login/workspace request fan-out:** four active reads rather than thirteen simultaneous startup requests. Results keep their original ordering; there is no global user-data cache. A failing batch stops launching queued reads; already-running requests have their existing deadlines.
2. **Bounded DB pool:** default 8 connections/process, 32 queued leases, 5s wait, checked connections and clean transaction return. `SET LOCAL statement_timeout='10s'` does not leak into the next user's transaction. Saturation produces a retryable 503, not an unlimited connection storm. Pool bounds/reset/rollback were tested against PostgreSQL.
3. **Post attachment batching:** five posts are returned using two feed queries rather than six (authorization dependency queries are separate). Existing visible-post filters select the only IDs eligible for attachment metadata. The test checks the actual query count/shape; existing privacy/file tests still pass.
4. **Light native frontend:** reuse React; native-only plugin adapters lazily load. Account decoration remains CSS-only. Landing Three.js stays optional/on-demand; no native model weights or database engine. Native device FPS/startup/memory are not measured yet.
5. **No risky broad caching:** do not cache authenticated GETs across students, cache private responses via service worker or silently queue mutations. Correctness/privacy first.

## Capacity budget is per deployment, not per app download

PostgreSQL connection budget is approximately `replicas × API workers × DB_POOL_MAX`, plus migration/admin/backup/reserve connections. Choose it below actual server limits. A pool of 8 on each of 20 processes can exceed a database configured for 100 connections. The new pool is a control, not a claim of infinite capacity.

AI model and bounded embedding/keyword caches remain per-process server resources. More API workers can multiply model memory and CPU contention. Preserve MiniLM/KeyBERT and the normalized compatibility semantics; do not replace real results with random scores to make a load test pass. Existing recommendation endpoints use bounded candidate queries (50 projects / 100 students), but can still do role/profile queries and expensive cold-model work. Candidate selection/fairness and cold/warm workload costs require explicit review before increasing these bounds.

## Remaining blockers before a large campus rollout

- **Whole-list loading:** `/students`, `/posts`, `/projects` and other bootstrap lists need keyset/cursor pagination, bounded page sizes and server-side search/filtering. UI consumers must fetch subsequent pages; merely adding a SQL LIMIT would silently hide working features/records. This milestone intentionally did not truncate data.
- **Large list UI:** measure scrolling/DOM memory using real-sized datasets; add accessible incremental rendering/virtualization only where measured, without breaking keyboard navigation or search semantics.
- **Query evidence:** collect `EXPLAIN (ANALYZE, BUFFERS)` on representative authorized queries; add indexes justified by plans, including foreign-key lookup paths. Do not claim index coverage from tiny demo data.
- **AI concurrency:** test simultaneous recommendation requests, cold startup, cache hit/miss behavior, CPU/memory and denial/backpressure. Use bounded execution/admission policy as needed; do not introduce an unrequested external AI service/vector DB.
- **Rate limiting:** the current limiter is in-process. Shared deployment enforcement and campus-NAT fairness require review with trusted proxy configuration; never trust arbitrary forwarded client IP headers or disable protection for a benchmark.
- **Security/privacy:** tenant/private visibility, file bytes/metadata, session expiry/revocation, CSRF, native HTTP cookie/header visibility, origin/redirect policy, transport encryption, retention and administrative access need deployment/device review.
- **Operations:** staging/prod isolation, managed schema rollout, migrations before multi-replica startup, connection/CPU/RAM/file-storage budgets, monitoring/alerts and tested encrypted backups/restores. No Docker/Kubernetes is required for this architecture.
- **Product SLOs:** agree on expected registered students, peak active concurrency, data volumes, API latency, cold-start and device classes before picking hardware or claiming scale readiness.

## Measured smoke — deliberately limited

`reports/load-smoke.json`: 200 read-only `/api/health` requests, 8 concurrent clients, 0 errors, p50 16.45ms / p95 30.36ms on the isolated sandbox installation. It uses a tiny health response. It proves that small smoke completed, **not** that thousands of students, authenticated feeds, file transfer or recommendations meet any target.

`mobile/scripts/load-smoke.py` is opt-in, GET-only, bounded to at most 500 requests / 32 concurrent clients, supports an externally supplied cookie and reports no private response bodies. Target only an authorized isolated/staging service. Do not run unapproved stress against a campus deployment. Extend a measured authenticated scenario mix and realistic data distribution in the next performance phase.

## Native evidence still missing

Signed Android/iOS builds, physical low-memory Android/iPhone tests, startup/scrolling/memory/thermal/battery metrics, supported OS coverage, session/CSRF lifecycle, native transfer authorization and size behavior, keyboard/back/safe areas, font scaling and real slow/offline/reconnect handling. Browser emulation/Capacitor synchronization are not substitutes for these tests.
