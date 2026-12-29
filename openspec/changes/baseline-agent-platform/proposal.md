# 提案

## Why

这个仓库已经在运行 AgentOS 平台，但 `openspec/specs/` 里还没有任何能力说明。以后的改动没有可以对照的基线。把当前代码已经实现的行为记下来，下一次改动才能在已知基线上做增量。

## What Changes

- 为今天已经存在的平台补上基线要求。这次不改应用代码、接口或部署设置。
- 覆盖进程启动、Company 维护、共享 PostgreSQL 存储、Studio 注册表、MCP 与 Slack、默认关闭的编程代理、本地 Compose、Railway 交付，以及三条冒烟评估。
- 把默认关闭也写成要求：Claude Engineer、Codex Engineer、沙箱、维护例程和 Slack 保持关闭，除非现有开关被打开。

## 能力

### 新增能力

- `agentos-runtime`：`app/main.py` 中的 AgentOS 进程接线，包括 OS Manager、授权、追踪、调度器、用户隔离和持久化队列。
- `company-maintenance`：`this-agentos` 产品、它的来源，以及默认关闭的每日维护例程。
- `shared-storage`：共享 PostgreSQL 数据库、混合检索知识库、代理式学习，以及共享笔记。
- `studio-registry`：Studio 可选的模型、工具、工作流函数、数据库、学习和知识库。
- `operator-interfaces`：内置 MCP、`os_manager` 工具、可选的 MCP OAuth，以及可选的 Slack。
- `coding-harness`：默认不注册的 Claude 与 Codex 工程师，以及配置不完整就拒绝启动的 Docker 或 AgentCore 沙箱。
- `local-runtime`：给 PostgreSQL 和开发用 API 用的 Compose 服务。
- `production-delivery`：单副本 Railway 部署、共用容器镜像，并拒绝开发环境、缺失的 JWT 材料、占位模型密钥、只填一半的 Slack、过短的 MCP 密钥，或不安全的公开地址。
- `application-checks`：格式、静态检查、类型检查、MCP 工具是否齐全，以及三条冒烟评估。

### 修改的能力

- 无。`openspec list --specs` 显示目前没有任何已有能力。

## 影响

- 只新增规划文件，位置在 `openspec/changes/baseline-agent-platform/`。
- 不改变运行时、依赖或数据库结构。Agno 仍钉在 `3.1.12`。
- 这条 change 归档并同步之后，新能力会进入 `openspec/specs/`。
- 假设：这一条 change 记录当前整个应用。以后按模块做的改动再写成增量。
