# 规格增量

## Purpose

启动供操作者和已连接代理调用的 AgentOS 服务，并用同一套策略处理授权、调度、追踪和持久化工作。

## ADDED Requirements

### Requirement: 运行环境决定是否授权
未设置 `RUNTIME_ENV` 时，进程 MUST 按 `prd` 处理并启用授权。只有 `RUNTIME_ENV` 为 `dev` 时，进程 MUST 关闭授权。

#### Scenario: 开发环境关闭授权
- **当** `RUNTIME_ENV` 为 `dev`
- **则** 进程启动时关闭授权

#### Scenario: 默认环境要求授权
- **当** `RUNTIME_ENV` 未设置，或设置成 `dev` 以外的值
- **则** 进程启动时启用授权

### Requirement: 平台服务一起启动
进程 MUST 启用 MCP、追踪、调度器、用户隔离和用户目录。设置了 `AGENTOS_URL` 时，调度器 MUST 使用该地址；未设置时 MUST 使用 `http://127.0.0.1:8000`。

#### Scenario: 默认本地调度地址
- **当** 进程启动且没有 `AGENTOS_URL`
- **则** 调度器基址为 `http://127.0.0.1:8000`

#### Scenario: 使用配置的公开地址
- **当** 设置了 `AGENTOS_URL`
- **则** 调度器使用这个地址

### Requirement: OS Manager 以仓库为工作区
进程 MUST 启动 OS Manager。它的工作区 MUST 是仓库根目录，并使用已配置的管理者模型和共享学习存储。

#### Scenario: 启动时管理者存在
- **当** 进程启动
- **则** OS Manager 可用，且它的工作区是包含本应用的仓库

### Requirement: 工作队列持久化
进程 MUST 启动持久化队列，并把它存放在平台其余部分使用的同一个数据库中。

#### Scenario: 队列与平台共用存储
- **当** 进程启动
- **则** 队列中的工作在进程重启后仍然存在，因为它存放在共享数据库里

### Requirement: 组件文案来自应用配置
进程 MUST 从 `app/config.yaml` 加载组件描述和建议提示。

#### Scenario: 配置文件是文案来源
- **当** 进程启动
- **则** OS Manager、Company Manager 和工程师的描述与提示就是 `app/config.yaml` 里声明的内容
