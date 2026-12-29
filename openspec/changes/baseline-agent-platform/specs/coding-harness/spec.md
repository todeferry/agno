# 规格增量

## Purpose

保留改代码的代理和它们的沙箱，并在操作者启用一份有效配置之前保持关闭。

## ADDED Requirements

### Requirement: 编程代理默认不注册
在应用入口启用工厂函数之前，模板 MUST NOT 注册 Claude Engineer 或 Codex Engineer。

#### Scenario: 全新模板没有编程代理
- **当** 应用按当前入口启动
- **则** Claude Engineer 和 Codex Engineer 都不是已注册代理

### Requirement: 启用后的工程师保持稳定标识
启用后，Claude Engineer MUST 使用标识 `claude-engineer`，Codex Engineer MUST 使用标识 `codex-engineer`。每个 MUST 使用各自声明的模型和共享数据库。

#### Scenario: 启用后的标识
- **当** 操作者启用一个工程师工厂
- **则** 该工程师以声明的标识和模型注册，并使用共享数据库

### Requirement: 没有沙箱时工程师才在服务器上运行
沙箱开关关闭时，已启用的工程师 MUST 在 API 主机的仓库根目录运行。沙箱开关打开时，工程师 MUST 在沙箱内运行，并且 MUST NOT 退回 API 主机。

#### Scenario: 沙箱开关保持关闭
- **当** 沙箱开关停留在模板默认值
- **则** 不创建沙箱

#### Scenario: 启用的沙箱拥有检出的代码
- **当** 沙箱开关打开且已配置仓库
- **则** 工程师在该沙箱中运行，而不是在 API 主机上运行

### Requirement: 启用沙箱但没有仓库时直接失败
沙箱已启用却没有配置仓库地址时，启动 MUST 失败。进程 MUST NOT 退回在 API 主机上运行工程师。

#### Scenario: 缺少仓库
- **当** 沙箱开关打开且仓库未设置
- **则** 进程在对外服务之前失败

### Requirement: 无效的沙箱提供者直接失败
沙箱提供者 MUST 是 `docker` 或 `agentcore`。其他值 MUST 使启动失败。缺少运行时 ARN 或检查点存储桶时，AgentCore MUST 使启动失败。Docker MUST 使用镜像 `agno-sandbox:local`、隔离网络、2048 MB 工作区，以及项目 `tmp/checkpoints` 目录下的文件检查点。

#### Scenario: 未知提供者
- **当** 沙箱开关打开，且提供者既不是 `docker` 也不是 `agentcore`
- **则** 启动失败

#### Scenario: AgentCore 设置不完整
- **当** 提供者为 `agentcore`，且运行时 ARN 或检查点存储桶为空
- **则** 启动失败

#### Scenario: Docker 沙箱的形态
- **当** 提供者为 `docker` 且沙箱开关打开
- **则** 沙箱使用镜像 `agno-sandbox:local`、隔离网络、2048 MB 工作区，以及 `tmp/checkpoints` 下的检查点
