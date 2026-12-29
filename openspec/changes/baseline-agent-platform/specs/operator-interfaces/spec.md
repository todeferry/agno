# 规格增量

## Purpose

让人通过 MCP 联系 OS Manager；两个 Slack 凭证都配置好时，也可以通过 Slack 联系。

## ADDED Requirements

### Requirement: MCP 发布 OS Manager 和内置工具
平台 MUST 发布名为 `os_manager` 的 MCP 工具，用来与 OS Manager 对话，并在调用方传回会话标识时继续同一段对话。内置 MCP 工具 MUST 保持启用。

#### Scenario: MCP 工具列表包含 OS Manager
- **当** 客户端在运行中的平台上列出 MCP 工具
- **则** `os_manager` 与内置工具 `get_agentos_config`、`run_agent`、`run_team`、`run_workflow`、`continue_run`、`cancel_run`、`get_sessions`、`get_session_runs` 一起出现

### Requirement: 接口依赖 OS Manager
未配置 OS Manager 时，接入接口 MUST 失败。

#### Scenario: 缺少管理者
- **当** 接入接口时 OS Manager 不存在
- **则** 启动失败，并且不发布 MCP

### Requirement: MCP OAuth 可选
设置了 `MCP_CONNECT_SECRET` 时，平台 MUST 用该密钥启用 MCP OAuth。未设置时，MCP OAuth MUST 保持关闭。

#### Scenario: 密钥启用 OAuth
- **当** 设置了 `MCP_CONNECT_SECRET`
- **则** MCP OAuth 使用 AgentOS 地址和该密钥

#### Scenario: 没有密钥时 OAuth 关闭
- **当** 未设置 `MCP_CONNECT_SECRET`
- **则** MCP 在没有 OAuth 的情况下启动

### Requirement: 两个 Slack 密钥都设置才接入
只有 `SLACK_BOT_TOKEN` 和 `SLACK_SIGNING_SECRET` 都设置时，平台 MUST 把 Slack 接到 OS Manager。Slack MUST 流式返回回复并解析 Slack 用户。任一变量缺失时，Slack MUST 保持不接入。

#### Scenario: 两个密钥启用 Slack
- **当** 两个 Slack 变量都已设置
- **则** Slack 接到 OS Manager

#### Scenario: 只设一个密钥不够
- **当** 两个 Slack 变量只设置了其中一个
- **则** 不接入 Slack
