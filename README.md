# OUSIF Conformance Suite

> 面向 OUSIF 契约、连接器与适配器的可重复软件一致性测试。通过本套件不等于正式认证、厂商兼容或实机安全验收。

## 当前范围

- `ousif-connector-core`：37 项测试，覆盖信封、设备、遥测去重、租约代次、幂等、两阶段终态、UNKNOWN、S1–S4 场景、D1 远遥会话、超时释放、双机围栏／cue 编排和 D1／X2 示例 HTTP 端到端。
- `ousif-adapter-dji`：4 项测试，覆盖 OSD、厂商受理与终态分离、未知 Topic、非实机映射预览。
- `ousif-adapter-ugv`：3 项测试，覆盖配送交接、缺失字段和不虚构厂商报文。
- `ousif-adapter-robot`：20 项测试，覆盖 D1 HighLevel 限速与状态、五类模拟表演、X2 低频导览／讲解、场地探查、语音／姿势 cue、运动字段拒绝、软件停止边界和无虚构厂商方法。
- `cases/negative-smoke.json`：首批 20 条负向测试目录，与自动化用例逐项扩展；不是规划中的 200 条完整负向库。

## 运行

将本仓库与上述四个仓库放在同一父目录：

```bash
npm test
```

运行器逐个执行各仓库自己的 `npm test`，任一失败即停止并返回非零退出码。控制台的 lint、生产构建和浏览器验收另由 `ousif-console` 执行。

## 证据分级

- `DECLARED`：实现方声明，尚未验证。
- `SIMULATED`：模拟器或公开样例通过。
- `VENDOR_ACCEPTED`：厂商服务受理，不是动作完成。
- `DEVICE_VERIFIED`：指定型号／固件实机报告。
- `INTEROPERABLE`：至少两种异构实现的端到端交叉验证。

当前公开代码仅支持前三级中的软件证据，不自动产生后两级。PICS／PIXIT、签名测试报告、完整负向集和 OUSIF-CERT 运营流程仍需按标准变更与认证规则建设。

许可：Apache-2.0。GitHub：[OUSIF-ose](https://github.com/OUSIF-ose)；Gitee：[ousif](https://gitee.com/ousif)。

<!-- OUSIF-ENGLISH-SECTION -->
## English

> English companion for international contributors. The Chinese text above is the working source of truth; this section is maintained in sync with it.

**Scope:** Repeatable software conformance tests for OUSIF contracts, connector and adapters. Passing this suite is not formal certification, vendor compatibility or live-device safety acceptance.

**Coverage:** `ousif-connector-core` 37 tests (envelope, devices, telemetry de-dup, lease generations, idempotency, two-phase terminal states, UNKNOWN, S1–S4, D1 teleop, timeouts, dual-robot fence/cue, D1/X2 HTTP end-to-end); `ousif-adapter-dji` 4 tests; `ousif-adapter-ugv` 3 tests; `ousif-adapter-robot` 20 tests; `cases/negative-smoke.json` contains the first 20 negative-test entries (not the planned 200-case library).
**Run:** place this repository beside the four repositories above and run `npm test`. The runner executes each repository's own test suite and stops on the first failure; console lint/build/browser checks are handled by `ousif-console`.
**Evidence levels:** `DECLARED`, `SIMULATED`, `VENDOR_ACCEPTED`, `DEVICE_VERIFIED`, `INTEROPERABLE`. Current public code supports only the first three (software evidence); the last two require physical reports and cross-implementation testing.

**Contributing:** Issues and pull requests are welcome. See [CONTRIBUTING.md](https://github.com/OUSIF-ose/.github/blob/main/CONTRIBUTING.md) and [ousif-docs/COMMUNITY.md](https://github.com/OUSIF-ose/ousif-docs/blob/main/COMMUNITY.md). Please label evidence as *implemented*, *simulated*, *pending integration* or *planned*; never present plans or simulations as certified results.

**License:** Apache-2.0.

**Mirrors:** [GitHub OUSIF-ose](https://github.com/OUSIF-ose) (international primary) | [Gitee ousif](https://gitee.com/ousif) (China mirror).
