# OUSIF Conformance Suite

[![Conformance](https://github.com/OUSIF-ose/ousif-conformance-suite/actions/workflows/conformance.yml/badge.svg?branch=main)](https://github.com/OUSIF-ose/ousif-conformance-suite/actions/workflows/conformance.yml)
[![Release](https://img.shields.io/github/v/release/OUSIF-ose/ousif-conformance-suite?label=release)](https://github.com/OUSIF-ose/ousif-conformance-suite/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

> Black-box conformance tests that check a running OUSIF implementation against a specification version. Passing this suite does not constitute formal certification, vendor compatibility or live-device safety acceptance.
>
> This is the full English translation of [`README.md`](README.md). The Chinese document is the working source of truth; both language versions must be updated in the same change.

## Current coverage

Suite `0.10.0` corresponds to `v0.10.0` of the `ousif-protocol-spec` specification. It tests a running implementation only through the northbound HTTP API and never reads or imports an implementation's source code.

- Five API smoke cases, `OUSIF-API-001` to `OUSIF-API-005`: health check, system information, the error envelope for an unknown API path, the adapter catalogue and registration of a simulated device.
- Four shared request checks, `OUSIF-API-006` to `OUSIF-API-009`: every relevant operation in the specification receives requests that the shared request handling must reject — without an API key, with a wrong API key, with an invalid tenant (which must return 400 `INVALID_TENANT`) and with malformed JSON (sent only to operations with a request body). `OUSIF-API-006` and `OUSIF-API-007` run only with `--api-key`; otherwise they are reported as `NOT_APPLICABLE`.
- The 23 negative cases `OUSIF-NEG-001` to `OUSIF-NEG-023` from `cases/negative-smoke.json`. 21 of them run automatically over HTTP. `OUSIF-NEG-001` and `OUSIF-NEG-002` validate southbound message envelopes, which the northbound API does not accept, so they are reported as `NOT_APPLICABLE` until a southbound transport profile is specified. Cases for the DJI, delivery and robot adapters run only when the implementation provides that adapter; otherwise they are reported as `NOT_RUN`.
- `OUSIF-NEG-021` to `OUSIF-NEG-023` check the read-only boundary of physical devices: commands to a physical device, the software stop included, and lease requests must be refused, and a physical device cannot be registered again as simulated. They run only with `--live-devices`; otherwise they are reported as `NOT_APPLICABLE`.

Every request is judged against the specification: the status code must be one the specification declares for the operation, and the body must match the specification's schema. A 4xx status that the specification does not declare, but whose body matches the error schema, is recorded as a specification gap that calls for a revision of the specification; it does not fail the case. The classification of rejected vendor messages (`unsupported` or `invalid`) is observed in the audit records.

The report states coverage: how many of the operations in the specification the functional cases (smoke and negative cases) and the shared request checks called. A shared request check shows only that the shared handling is correct, not what the operation itself does.

## Run

Start the implementation under test, then run:

```bash
npm ci
node run-all.mjs --target http://127.0.0.1:8080
```

Run it only against simulation environments, never against production: the cases create a test tenant and register devices, acquire leases and dispatch tasks in it. Optional arguments:

- `--api-key`: use when the implementation requires `X-API-Key`; it also enables `OUSIF-API-006` and `OUSIF-API-007`.
- `--fixture-tenant`: the fixture tenant, `demo` by default.
- `--report-dir`: the report directory, `reports` by default.
- `--only OUSIF-NEG-003,OUSIF-NEG-004`: run only the listed cases.
- `--live-devices`: use when the implementation accepts physical test devices; it runs `OUSIF-NEG-021` to `023` and skips `OUSIF-NEG-005`. **Only for an instance with no robot connected**: the cases register a physical device that does not exist and send it a stop command, to check that the implementation refuses it.
- `--strict`: count `NOT_RUN` as a failure.

One run sends about 300 requests. By default the reference implementation allows 120 write requests per minute, so raise the limit for test runs, for example with `OUSIF_RATE_LIMIT=6000`; when the implementation answers 429, the affected case is reported as `ERROR`.

All test data is created in a test tenant that is new for each run, through interfaces the specification defines. Only `OUSIF-NEG-007` (a control action without a lease) needs the implementation to provide, in the fixture tenant, a simulated device that has reached `OPERATION_READY`; the reference implementation's `demo` tenant includes such devices.

The report is written to `reports/conformance-report.json` and `reports/conformance-report.md`. It records the suite version, the specification version, the implementation version, the result of every case (`PASS`, `FAIL`, `NOT_APPLICABLE`, `NOT_RUN` or `ERROR`), the request evidence, the coverage and the specification gaps. The exit code is non-zero when any case is `FAIL` or `ERROR`.

`npm test` runs the suite's self-tests, which use a mock implementation to confirm that the judging logic tells conforming from non-conforming behavior, and checks this Chinese-English README pair. CI also builds the image of the reference implementation `ousif-connector-core`, starts it with a throwaway API key and runs every case against it; then it starts a second instance that accepts physical devices, runs `OUSIF-NEG-021` to `023`, and keeps both reports.

## Versions

The suite version matches the specification version it tests, and `package.json` pins `ousif-protocol-spec` to that tag. If the installed specification version does not match the suite, the run stops with an error. When the specification releases a new version, the suite releases a matching version. To release, an Owner runs the `Release` workflow on `main` from the Actions tab: it runs the self-tests, every case against the reference implementation, and `OUSIF-NEG-021` to `023` against an instance that accepts physical devices, and only if they all pass creates the tag and a GitHub Release with the reports attached. Notes for each version are in the `releases/` directory.

## Evidence levels

- `DECLARED`: an implementation declaration that has not yet been validated.
- `SIMULATED`: a simulator or public example has passed.
- `VENDOR_ACCEPTED`: the vendor service accepted a request; this is not action completion.
- `DEVICE_VERIFIED`: an on-device report for a specified model and firmware version.
- `INTEROPERABLE`: end-to-end cross-validation using at least two heterogeneous implementations.

This suite produces only `SIMULATED` software evidence and never produces the higher levels automatically. PICS / PIXIT, signed test reports, the complete negative-test set and the OUSIF-CERT operating process must still be developed through the standards-change and certification rules.

License: Apache-2.0. Primary site: [OUSIF-ose on GitHub](https://github.com/OUSIF-ose); domestic mirror: [ousif on Gitee](https://gitee.com/ousif).
