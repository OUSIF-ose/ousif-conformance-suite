# ousif-conformance-suite

> OUSIF Conformance Test Suite - automated checks for connector and adapter compliance with the protocol specification.

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)

## About OUSIF

OUSIF (Open Unmanned Systems Interconnection Framework) is an open interconnection standard and connector hub for UAVs, UGVs, robots, USVs and urban infrastructure. Triple-helix model: standards organization + open-source community + commercial ecosystem.

- International main site (GitHub): https://github.com/chinesecalvin8282
- China mirror (Gitee): https://gitee.com/calvinusys

> NOTE: Repositories currently live under personal accounts as a transitional step, to be transferred to the `ousif` organizations once created. See `ousif-docs` for the migration checklist.

## Role in the project group

| Item | Value |
|---|---|
| Layer | Testing & certification |
| Language | Go / Python |
| Owner SIG | Conformance SIG |
| License | Apache-2.0 |

## Contents

- Protocol compatibility and message-roundtrip test cases
- Adapter conformance fixtures for DJI, UGV, robot and USV adapters
- Coverage and security gates used by CI

## Contributing

Contributions follow the CLA/DCO dual-track agreement. Every new protocol feature in `ousif-protocol-spec` should ship with a corresponding conformance case here.

## License

Apache License 2.0. See [LICENSE](LICENSE).
