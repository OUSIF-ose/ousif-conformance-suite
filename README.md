# OUSIF Conformance Suite

[![Conformance](https://github.com/OUSIF-ose/ousif-conformance-suite/actions/workflows/conformance.yml/badge.svg?branch=main)](https://github.com/OUSIF-ose/ousif-conformance-suite/actions/workflows/conformance.yml)
[![Release](https://img.shields.io/github/v/release/OUSIF-ose/ousif-conformance-suite?label=release)](https://github.com/OUSIF-ose/ousif-conformance-suite/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

> 按规范版本对运行中的 OUSIF 实现做黑盒一致性测试。通过本套件不等于正式认证、厂商兼容或实机安全验收。

## 当前范围

本套件 `0.10.0` 对应规范 `ousif-protocol-spec` 的 `v0.10.0`，只通过北向 HTTP 接口测试运行中的实现，不读取、不导入任何实现的源码。

- 5 条接口冒烟用例 `OUSIF-API-001`～`OUSIF-API-005`：健康检查、系统信息、未知接口的错误信封、适配器目录、注册模拟设备。
- 4 条共用请求检查 `OUSIF-API-006`～`OUSIF-API-009`：对规范中每个相关操作逐一发送共用请求处理必须拒绝的请求——不带 API 密钥、API 密钥错误、租户无效（须返回 400 `INVALID_TENANT`）、JSON 格式错误（只发给带请求体的操作）。`OUSIF-API-006`、`OUSIF-API-007` 只在使用 `--api-key` 运行时执行，否则记为 `NOT_APPLICABLE`。
- `cases/negative-smoke.json` 的 23 条负向用例 `OUSIF-NEG-001`～`OUSIF-NEG-023`。其中 21 条通过 HTTP 自动执行；`OUSIF-NEG-001`、`OUSIF-NEG-002` 是南向消息信封校验，北向接口不接收信封，结果记为 `NOT_APPLICABLE`，待南向传输配置文件确定后再测。DJI、配送和机器人适配器相关用例只在被测实现提供对应适配器时运行，否则记为 `NOT_RUN`。
- `OUSIF-NEG-021`～`OUSIF-NEG-023` 检查真实设备的只读边界：对真实设备下发的指令（包括软件停止）和租约申请必须被拒绝，真实设备不能重新登记成模拟设备。只在使用 `--live-devices` 运行时执行，否则记为 `NOT_APPLICABLE`。

每个请求都按规范判定：状态码须是规范为该操作声明的状态码，响应体须符合规范的 Schema。规范没有声明、但响应体符合错误 Schema 的 4xx 状态码，记为“规范缺口”，提示修订规范，不判失败。厂商报文被拒绝的分类（`unsupported` 或 `invalid`）从审计记录中观察。

报告给出覆盖率：功能用例（冒烟与负向用例）和共用请求检查分别调用到了规范中的多少个操作。共用请求检查只能说明共用处理正确，不能说明操作本身的功能。

## 运行

先启动被测实现，然后运行：

```bash
npm ci
node run-all.mjs --target http://127.0.0.1:8080
```

只对模拟环境运行，不要对生产环境运行：用例会新建测试租户，并在其中注册设备、申请租约和下发任务。可选参数：

- `--api-key`：被测实现启用 `X-API-Key` 时使用，同时启用 `OUSIF-API-006`、`OUSIF-API-007`。
- `--fixture-tenant`：夹具租户，默认 `demo`。
- `--report-dir`：报告目录，默认 `reports`。
- `--only OUSIF-NEG-003,OUSIF-NEG-004`：只运行指定用例。
- `--live-devices`：被测实现接受真实测试设备时使用，执行 `OUSIF-NEG-021`～`023`，跳过 `OUSIF-NEG-005`。**只对没有连接机器人的实例使用**：用例会登记一台不存在的“真实设备”，并向它下发停止指令，验证实现会拒绝。
- `--strict`：把 `NOT_RUN` 也算作失败。

一次运行约发出 300 个请求。参考实现默认把写请求限制在每分钟 120 次，测试时请调高，例如设置 `OUSIF_RATE_LIMIT=6000`；被测实现返回 429 时，相关用例记为 `ERROR`。

测试数据都在本次运行新建的测试租户里，通过规范定义的接口创建。只有 `OUSIF-NEG-007`（无租约下发控制动作）需要被测实现在夹具租户里提供一台已进入 `OPERATION_READY` 的模拟设备；参考实现的 `demo` 租户自带这类设备。

报告写入 `reports/conformance-report.json` 和 `reports/conformance-report.md`，记录套件版本、规范版本、被测实现版本、每条用例的结果（`PASS`、`FAIL`、`NOT_APPLICABLE`、`NOT_RUN`、`ERROR`）、请求证据、覆盖率和规范缺口。出现 `FAIL` 或 `ERROR` 时退出码非零。

`npm test` 运行套件自测：用一个模拟实现确认判定逻辑能区分合规与不合规，并检查本中英文 README。CI 还会构建参考实现 `ousif-connector-core` 的镜像，以临时 API 密钥启动，对它运行全部用例；再启动一个接受真实设备的实例，运行 `OUSIF-NEG-021`～`023`，并保存两份报告。

## 版本

套件版本与它测试的规范版本一致，`package.json` 按 tag 固定依赖 `ousif-protocol-spec`；运行时如发现安装的规范版本与套件不符，会直接报错。规范发布新版本时，套件同步发布新版本。发布时由 Owner 在 Actions 页对 `main` 运行 `Release` 工作流：它先运行自测，再对参考实现跑全部用例，并对一个接受真实设备的实例运行 `OUSIF-NEG-021`～`023`；全部通过后才创建 tag 和 GitHub Release，并附上报告；各版本说明见 `releases/` 目录。

## 证据分级

- `DECLARED`：实现方声明，尚未验证。
- `SIMULATED`：模拟器或公开样例通过。
- `VENDOR_ACCEPTED`：厂商服务受理，不是动作完成。
- `DEVICE_VERIFIED`：指定型号／固件实机报告。
- `INTEROPERABLE`：至少两种异构实现的端到端交叉验证。

本套件只产生 `SIMULATED` 级别的软件证据，不自动产生后几级。PICS／PIXIT、签名测试报告、完整负向集和 OUSIF-CERT 运营流程仍需按标准变更与认证规则建设。

许可：Apache-2.0。GitHub：[OUSIF-ose](https://github.com/OUSIF-ose)；Gitee：[ousif](https://gitee.com/ousif)。

<!-- OUSIF-ENGLISH-SECTION -->
## Full English version

[Read the complete English translation](README.en.md). The Chinese document is the working source of truth; both language versions must be updated in the same change.
