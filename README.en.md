# OUSIF Conformance Suite

> Repeatable software conformance tests for OUSIF contracts, the connector and adapters. Passing this suite does not constitute formal certification, vendor compatibility or live-device safety acceptance.
>
> This is the full English translation of [`README.md`](README.md). The Chinese document is the working source of truth; both language versions must be updated in the same change.

## Current coverage

- `ousif-connector-core`: 68 tests covering the envelope, devices, telemetry de-duplication, lease generations, idempotency, two-phase terminal states, UNKNOWN, S1–S4 scenarios, D1 teleoperation sessions, timeout release, dual-robot fence/cue orchestration, D1/X2 HTTP end-to-end examples, 22 CR-012 reference-mapping tests and 9 CR-014 tests for Device Profiles, dynamic parameters, online / offline behavior, blocking, collaboration and persistence.
- `ousif-adapter-dji`: 4 tests covering OSD, separation of vendor acceptance from terminal states, unknown topics and non-live mapping previews.
- `ousif-adapter-ugv`: 3 tests covering delivery handoff, missing-field rejection and avoidance of fabricated vendor messages.
- `ousif-adapter-robot`: 20 tests covering D1 HighLevel speed limits and state, five simulated performance actions, X2 low-frequency guide/narration, site inspection, speech/pose cues, motion-field rejection, software-stop boundaries and avoidance of fabricated vendor methods.
- `test/cr012-topic-migration.test.js`: 25 CR-012 contract-level tests that directly consume the mapping, five complete messages and 23 positive / negative cases from `ousif-protocol-spec`, with additional channel-coverage, determinism and source-immutability checks.
- `cases/negative-smoke.json`: the first 20 negative-test entries, expanded incrementally with automated cases; this is not the planned 200-case negative-test library.

The complete regression run contains **120 tests**: core 68 + DJI 4 + delivery 3 + robot 20 + CR-012 contract-level 25. CR-012 demonstrates pure mapping and rejection behavior; CR-014 demonstrates simulated onboarding and evidence chains. Neither means that online topics have switched, control publication has been approved or live-device interoperability has passed.

## Run

Place this repository beside `ousif-connector-core` and `ousif-protocol-spec`. `ousif-connector-core` now holds the core, the risk library and the three adapters as npm workspaces; the older layout with four code repositories is still recognized. Then run:

```bash
npm test
```

The suite first runs its CR-012 contract-level cases, then the runner executes `npm ci` and `npm test` in `ousif-connector-core` (or each of the four code repositories' own `npm test` in the older layout) and stops with a non-zero exit code on the first failure. Console lint, production build and browser acceptance run in the CI of `ousif-connector-core`. The final step also checks this Chinese-English README pair for reciprocal links, shared identifiers and evidence semantics.

## Evidence levels

- `DECLARED`: an implementation declaration that has not yet been validated.
- `SIMULATED`: a simulator or public example has passed.
- `VENDOR_ACCEPTED`: the vendor service accepted a request; this is not action completion.
- `DEVICE_VERIFIED`: an on-device report for a specified model and firmware version.
- `INTEROPERABLE`: end-to-end cross-validation using at least two heterogeneous implementations.

The current public code supports only software evidence in the first three levels; it does not automatically produce the latter two. PICS / PIXIT, signed test reports, the complete negative-test set and the OUSIF-CERT operating process must still be developed through the standards-change and certification rules.

License: Apache-2.0. Primary site: [OUSIF-ose on GitHub](https://github.com/OUSIF-ose); domestic mirror: [ousif on Gitee](https://gitee.com/ousif).
