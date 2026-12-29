# 规格增量

## Purpose

为 API 和沙箱构建同一份镜像，并部署一个已授权的 API 副本；该部署拒绝开发环境。

## ADDED Requirements

### Requirement: 镜像包含 API 目标和沙箱目标
容器构建 MUST 提供运行 API 的 `agentos` 目标，以及运行沙箱监督进程的 `sandbox` 目标。默认目标 MUST 是 API。两个目标 MUST 安装同一份钉住的依赖。

#### Scenario: 默认构建是 API
- **当** 构建镜像时没有指定目标
- **则** 结果运行 API 入口

#### Scenario: 沙箱目标需要显式指定
- **当** 以沙箱目标构建镜像
- **则** 结果运行沙箱监督进程，并且不包含复制进 API 目标的 Docker 客户端

### Requirement: 入口只在被要求时等待数据库
`WAIT_FOR_DB` 为 `true` 或 `True` 时，入口 MUST 在执行命令前最多等待 300 秒，直到 `DB_HOST`:`DB_PORT` 可连接。否则它 MUST 立即启动命令。第一个参数为 `chill` 时，容器 MUST 保持运行且不启动 API。

#### Scenario: 打开等待
- **当** `WAIT_FOR_DB` 为 `true`
- **则** 入口一直阻塞到数据库端口可连接，或在 300 秒后失败

#### Scenario: 不打开等待
- **当** 未设置 `WAIT_FOR_DB`
- **则** 入口直接执行给定命令，不等待

### Requirement: Railway 运行一个 API 副本
提交的 Railway 配置 MUST 用 Dockerfile 构建，运行一个副本，在 8000 端口启动 `uvicorn`，检查 `/health`，并在失败时最多重启 10 次。

#### Scenario: 生产进程形态
- **当** 应用按提交的 Railway 配置部署
- **则** 一个副本提供 API，平台健康检查路径是 `/health`

### Requirement: 生产部署拒绝开发环境
`RUNTIME_ENV` 不是 `prd` 时，部署工具 MUST 拒绝同步或部署。部署 API 之前，它 MUST 要求有 `JWT_VERIFICATION_KEY` 或 `JWT_JWKS_FILE`。

#### Scenario: 开发环境被拒绝
- **当** 生产环境文件把 `RUNTIME_ENV` 设为 `dev`
- **则** 部署失败，并且不发布该环境

#### Scenario: 缺少 JWT 材料被拒绝
- **当** API 部署既没有 `JWT_VERIFICATION_KEY` 也没有 `JWT_JWKS_FILE`
- **则** 部署在 API 发布之前失败

### Requirement: 生产环境文件拒绝不安全的值
部署工具 MUST 拒绝缺失的 `OPENAI_API_KEY` 和占位值 `sk-***`。环境文件只设置了 `SLACK_BOT_TOKEN` 和 `SLACK_SIGNING_SECRET` 中的一个时，它 MUST 拒绝。存在 `MCP_CONNECT_SECRET` 时，短于 16 个字符的值 MUST 被拒绝。存在 `AGENTOS_URL` 时，凡不是“无用户信息、无路径、无查询串、无片段的 HTTPS 源”的值 MUST 被拒绝。

#### Scenario: 占位模型密钥
- **当** `OPENAI_API_KEY` 缺失或设为 `sk-***`
- **则** 部署在 API 发布之前失败

#### Scenario: Slack 只配置一半
- **当** `SLACK_BOT_TOKEN` 和 `SLACK_SIGNING_SECRET` 只设置了其中一个
- **则** 部署在 API 发布之前失败

#### Scenario: MCP 密钥过短
- **当** 设置了 `MCP_CONNECT_SECRET`，且长度少于 16 个字符
- **则** 部署在 API 发布之前失败

#### Scenario: 不安全的公开地址
- **当** `AGENTOS_URL` 不是 HTTPS，或 HTTPS 地址包含用户信息、路径、查询串或片段
- **则** 部署在 API 发布之前失败
