# OUSIF Conformance Suite

> 面向 OUSIF 契约、连接器与适配器的可重复软件一致性测试。通过本套件不等于正式认证、厂商兼容或实机安全验收。

## 当前范围

- `ousif-connector-core`：68 项测试，覆盖信封、设备、遥测去重、租约代次、幂等、两阶段终态、UNKNOWN、S1–S4 场景、D1 远遥会话、超时释放、双机围栏／cue 编排、D1／X2 示例 HTTP 端到端、22 项 CR-012 参考映射测试，以及 9 项 CR-014 设备 Profile、动态参数、线上／离线、阻断、协同和持久化测试。
- `ousif-adapter-dji`：4 项测试，覆盖 OSD、厂商受理与终态分离、未知 Topic、非实机映射预览。
- `ousif-adapter-ugv`：3 项测试，覆盖配送交接、缺失字段和不虚构厂商报文。
- `ousif-adapter-robot`：20 项测试，覆盖 D1 HighLevel 限速与状态、五类模拟表演、X2 低频导览／讲解、场地探查、语音／姿势 cue、运动字段拒绝、软件停止边界和无虚构厂商方法。
- `test/cr012-topic-migration.test.js`：25 项 CR-012 契约级测试，直接读取 `ousif-protocol-spec` 的映射、5 份完整报文和 23 个正负向场景，并检查通道覆盖、确定性和原报文不变性。
- `cases/negative-smoke.json`：首批 20 条负向测试目录，与自动化用例逐项扩展；不是规划中的 200 条完整负向库。

当前完整回归合计 **120 项**：核心 68＋DJI 4＋配送 3＋机器人 20＋CR-012 契约级 25。CR-012 只证明纯映射与拒绝行为，CR-014 只证明模拟接入和证据链；二者均不表示在线 Topic 已切换、控制发布已获批准或实机互操作已通过。

## 运行

将本仓库与 `ousif-connector-core`、`ousif-protocol-spec` 放在同一父目录。`ousif-connector-core` 已把核心、风险库和三个适配器合并为 npm workspaces；旧布局下的四个代码仓库仍可识别。

```bash
npm test
```

测试先执行本仓库的 CR-012 契约级用例，再由运行器在 `ousif-connector-core` 中执行 `npm ci` 和 `npm test`（旧布局下逐个执行四个代码仓库的 `npm test`），任一失败即停止并返回非零退出码。控制台的 lint、生产构建和浏览器验收由 `ousif-connector-core` 的 CI 执行。最后还会检查本中英文 README 的双向链接、共享标识符和证据语义。

## 证据分级

- `DECLARED`：实现方声明，尚未验证。
- `SIMULATED`：模拟器或公开样例通过。
- `VENDOR_ACCEPTED`：厂商服务受理，不是动作完成。
- `DEVICE_VERIFIED`：指定型号／固件实机报告。
- `INTEROPERABLE`：至少两种异构实现的端到端交叉验证。

当前公开代码仅支持前三级中的软件证据，不自动产生后两级。PICS／PIXIT、签名测试报告、完整负向集和 OUSIF-CERT 运营流程仍需按标准变更与认证规则建设。

许可：Apache-2.0。GitHub：[OUSIF-ose](https://github.com/OUSIF-ose)；Gitee：[ousif](https://gitee.com/ousif)。

<!-- OUSIF-ENGLISH-SECTION -->
## Full English version

[Read the complete English translation](README.en.md). The Chinese document is the working source of truth; both language versions must be updated in the same change.
