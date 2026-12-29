# 规格增量

## Purpose

把平台状态、可检索文档、按用户的学习和共享笔记放在同一个 PostgreSQL 数据库里，避免操作者把存储拆开。

## ADDED Requirements

### Requirement: 各组件共用一个数据库
AgentOS、队列、学习、笔记和知识库内容 MUST 使用 `DB_DRIVER`、`DB_USER`、`DB_PASS`、`DB_HOST`、`DB_PORT`、`DB_DATABASE` 描述的数据库。未设置时 MUST 默认驱动 `postgresql+psycopg`、用户 `ai`、密码 `ai`、主机 `localhost`、端口 `5432`、数据库 `ai`。

#### Scenario: 本地默认值
- **当** 没有设置数据库环境变量
- **则** 平台以用户 `ai` 连接 `localhost:5432` 上的 PostgreSQL 数据库 `ai`

#### Scenario: 平台状态使用同一连接
- **当** OS、Company、队列、代理或团队保存状态
- **则** 它们使用同一个数据库，不另开第二个平台数据库

### Requirement: 共享知识库使用混合检索和独立内容库
共享知识库 MUST 支持混合检索。文档内容 MUST 放在单独的内容表中，且该内容库的标识 MUST 不同于平台数据库标识。

#### Scenario: 内容不存放为平台数据库
- **当** 创建共享知识库
- **则** 它的内容适配器标识不是平台数据库标识 `agentos-db`

### Requirement: 学习记住用户且不重新训练模型
共享学习 MUST 在共享数据库上以代理模式存储用户资料和用户记忆。它 MUST NOT 重新训练模型权重。

#### Scenario: 资料和记忆被保存
- **当** 操作者查看已配置的学习
- **则** 用户资料和用户记忆以代理模式启用，并存放在模型之外

### Requirement: 共享笔记是按用户隔离的笔记本
共享笔记 MUST 在共享数据库上提供读取、写入、追加、替换、列出、搜索和移动。可见性 MUST 跟随 AgentOS 的用户隔离。

#### Scenario: 笔记留在当前用户
- **当** 用户隔离已启用，且一个用户写入笔记
- **则** 另一个用户不能通过共享笔记工具拿到这条笔记
