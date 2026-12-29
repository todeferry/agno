# 规格增量

## Purpose

给 CompanyOS 一个产品，用来审查这个平台，并把少量工作交给人来决定是否接受。

## ADDED Requirements

### Requirement: 平台声明一个 AgentOS 产品
平台 MUST 声明标识为 `this-agentos`、名称为 `AgentOS` 的产品。它的目的 MUST 是通过扫描本代码库和 Agno 发布来改进这个 AgentOS。

#### Scenario: 启动时产品可用
- **当** 平台按当前声明启动
- **则** CompanyOS 包含 `this-agentos` 产品

### Requirement: 产品来源保持可读
产品 MUST 包含 Agno 发布页和本地仓库这两个来源。只有配置了沙箱仓库地址时，它 MUST 再包含一个远程 Git 来源，并且这时 MUST 保留本地仓库来源。

#### Scenario: 没有配置远程仓库
- **当** 沙箱仓库未设置
- **则** 产品来源是 Agno 发布页和本地仓库

#### Scenario: 配置了远程仓库
- **当** 配置了沙箱仓库地址
- **则** 产品来源是 Agno 发布页、本地仓库和该远程 Git 地址

### Requirement: 维护例程声明为关闭
产品 MUST 声明名为 `agentos-maintenance` 的例程，时间为 UTC `0 9 * * *`，执行者是 Company Manager 代理 `company-manager-internal`。声明 MUST 把例程设为关闭，并且 MUST NOT 自动接受它的工作。指令 MUST 最多提出三个待办任务、复用已有提案，并禁止接受或执行工作。

#### Scenario: 新声明不会运行
- **当** 例程第一次由声明写入
- **则** 它排在每天 UTC 09:00，处于关闭状态，并且不会自动接受

#### Scenario: 审查只产生提案
- **当** 例程运行
- **则** 它最多创建三个待办任务；没有值得改的内容时不创建工作；它不接受也不执行这些任务

### Requirement: 已保存的例程修改被保留
声明文件后来的修改 MUST NOT 覆盖已经保存的例程，包括它的时间、指令和启用标志。

#### Scenario: 已保存的例程优先
- **当** 数据库里已经有 `agentos-maintenance`，而声明文件发生了变化
- **则** CompanyOS 继续运行已保存的那条例程
