# ousif-conformance-suite

> OUSIF 一致性测试套件：协议映射、消息契约与回执链路的可重复验证。

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)

## 关于 OUSIF

OUSIF 用适配器把厂商私有协议翻译为统一开放标准，让设备一次接入、全域互联，平台一次开发、多品牌即插即用。

- GitHub: https://github.com/OUSIF-ose ｜ Gitee: https://gitee.com/calvinusys
- 运行参考站点：https://152.136.39.242/ousif/
- 交流与调研演示：http://43.136.64.97/

## 本仓库定位

| 项目 | 内容 |
|---|---|
| 层级 | 一致性测试 / 认证基础 |
| 责任 SIG | Protocol SIG / Adapter SIG |
| 许可 | Apache-2.0 |
| 成熟度 | 软件联调可验证；实机与生产验证待完成 |

## 站点能力交付口径

站点系统设置页将能力分为三档：已实现（ready）、待验证（pending）、后续建设（planned）。

- **已实现**：设备身份与遥测接入、指令幂等与两阶段回执、控制租约与独占预留、时间窗口与结果审计、双向协议转换与设备版本绑定、MQTT 5.0 接入桥、批量转换测试与历史回归。
- **待验证**：厂商实机与生产安全验证。
- **后续建设**：mTLS 设备 PKI、集群高可用与万级压测。

## 测试用例要点

- 字段映射：源字段 × 倍率 + 偏移，验证字段类型、必填值与数值范围；样例报文映射通过后才发布新版本。
- 消息契约：唯一 `message_id`、`boot_id` + 递增 `sequence`、UTC ISO 8601。
- 指令链路：投递 ≠ 受理 ≠ 完成；`UNKNOWN` 保留资源占用，不自动重发。
- 租约：旧代次与过期动作必须拒绝，重复投递返回已存结果。
- 本地急停、避障与联锁独立于中台。

## 边界

通过本套件仅说明软件转换与消息链路符合规范，**不构成 OUSIF 正式认证**，也不代表任何厂商型号兼容。真实设备需登记接口、固件、能力及安全验证证据并完成现场验证。

## 参与共建

协议变更需在本仓库补充用例；CLA/DCO 双轨。工具包：https://github.com/OUSIF-ose/ousif-cli/releases/download/adapter-kit-v0.6.0/ousif-adapter-kit.zip 。GitHub/Gitee 通过镜像工作流对齐。

## 许可

Apache-2.0，见 [LICENSE](LICENSE)。
