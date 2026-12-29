# 规格增量

## Purpose

检查仓库仍然能通过格式和类型检查、MCP 是否暴露必需工具，以及 OS Manager 能否说明应用、健康状况和学习配置。

## ADDED Requirements

### Requirement: 静态检查覆盖格式、静态分析和类型
`scripts/validate.sh` MUST 对仓库运行格式检查、静态检查和类型检查。其中任何一项失败时，它 MUST 以非零状态退出；三项都通过时，它 MUST 以零状态退出。

#### Scenario: 一项失败则脚本失败
- **当** 格式检查、静态检查或类型检查报告失败
- **则** `scripts/validate.sh` 以非零状态退出

#### Scenario: 干净的树通过
- **当** 格式检查、静态检查和类型检查都通过
- **则** `scripts/validate.sh` 以零状态退出

### Requirement: MCP 检查在不调用模型时要求平台工具
`scripts/mcp_check.sh` MUST 初始化 MCP，并要求存在 `os_manager`、`get_agentos_config`、`run_agent`、`run_team`、`run_workflow`、`continue_run`、`cancel_run`、`get_sessions`、`get_session_runs`。除非提供 `--prompt`，否则它 MUST NOT 调用模型。额外工具 MUST 被允许。

#### Scenario: 只做握手
- **当** `scripts/mcp_check.sh` 在没有 `--prompt` 时运行
- **则** 它报告必需工具可用，并且不调用模型

#### Scenario: 缺少工具则失败
- **当** 任一必需工具不存在
- **则** 检查以非零状态退出，并写出缺少的工具名

### Requirement: 冒烟评估覆盖管理者说明、健康和学习
评估套件 MUST 包含三条冒烟用例：一条说明如何启动应用且不改动任何东西，一条报告诊断且不改变状态，一条说明已配置的学习且不声称模型被重新训练。运行 `smoke` 标签 MUST 使用应用数据库并保存会话。列出或运行评估 MUST 依赖该数据库，因为导入应用时会初始化知识库存储。

#### Scenario: smoke 标签选出这三条
- **当** 评估套件按 `smoke` 标签列出
- **则** 选出的就是这三条管理者用例

#### Scenario: 调用模型之前就需要数据库
- **当** 调用评估命令，包括 `--help` 或 `--list`
- **则** 应用数据库不可达时命令无法完成
