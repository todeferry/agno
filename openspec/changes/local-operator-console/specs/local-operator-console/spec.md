# 规格增量

## Purpose

为本机已经启动的 AgentOS 提供一个本地操作台，使操作者无需登录 os.agno.com 就能使用运行时实际宣告的能力。

## ADDED Requirements

### Requirement: 操作台只使用本机 AgentOS
操作台 MUST 从本机 AgentOS 读取数据并提交操作。未另行配置时，基址 MUST 是 `http://127.0.0.1:8000`。完成这些能力的查看和操作 MUST NOT 需要访问 `https://os.agno.com` 或 `https://os-api.agno.com`。

#### Scenario: 本地开发直接打开
- **当** 本机 AgentOS 以 `RUNTIME_ENV=dev` 在 `http://127.0.0.1:8000` 运行，且操作者没有 Agno 账号令牌
- **则** 操作台可以打开，并完成本规格要求的查看和操作

#### Scenario: 配置了别的本机地址
- **当** 操作台被配置为另一个本机 AgentOS 基址
- **则** 后续请求发往该基址，而不是 `http://127.0.0.1:8000`

### Requirement: 导航只出现本机已经提供的能力
操作台 MUST 根据本机 `GET /config`、路由是否挂上，以及目录里是否有登记项来决定导航。某个区域在 `GET /config` 中没有宣告，对应路由也没有挂上时，导航 MUST NOT 出现该区域。只返回空目录的 workflow 或工程师名单 MUST NOT 算作已提供，导航 MUST NOT 出现对应模式。只缺少 `GET /config` 字段、但对应路由已挂上时，导航 MUST 仍然出现该区域。MCP 是否显示 MUST 以进程启用了 MCP 为准，操作台 MUST 显示本机 MCP 地址，MUST NOT 用浏览器对 `/mcp` 的 GET 状态码决定它是否出现。当前模板启动后，导航 MUST 包含聊天、会话、追踪、指标、记忆、学习、知识库、评估、审批、调度、队列、Company、文件系统、注册表、用户、服务账号和 MCP 连接信息。其中审批、调度、注册表、用户和服务账号靠已挂上的路由出现，MCP 靠进程启用出现。聊天 MUST 能选中运行时注册的 OS Manager 团队。没有登记 workflow 或工程师时，导航 MUST NOT 把它们当作可用模式。

#### Scenario: 当前模板的导航
- **当** 操作台连接按 `app/main.py` 启动的本机 AgentOS，且没有另行登记 workflow 或工程师
- **则** 导航包含聊天、会话、追踪、指标、记忆、学习、知识库、评估、审批、调度、队列、Company、文件系统、注册表、用户、服务账号和 MCP 连接信息，聊天可以选中 OS Manager 和 Company Manager，并且不提供 workflow 模式，也不列出工程师

#### Scenario: 运行时没有知识库
- **当** `GET /config` 没有宣告知识库，并且本机没有挂上知识库路由
- **则** 导航没有知识库入口，操作台也不请求知识库数据

#### Scenario: 配置字段缺失但路由已挂上
- **当** `GET /config` 没有某个区域的字段，但该区域的本机路由已挂上
- **则** 导航仍然出现该区域

#### Scenario: 空的 workflow 目录
- **当** workflow 路由有响应，但运行时没有登记任何 workflow
- **则** 导航不提供 workflow 模式

#### Scenario: MCP 已启用
- **当** 进程启用了 MCP
- **则** 导航显示 MCP，并展示本机 MCP 地址，且该判断不依赖浏览器 GET `/mcp` 的状态码

### Requirement: 线上控制台独有的功能没有页面
操作台 MUST NOT 提供 Agno 账号的登录、注册、重置密码、账单、套餐、组织订阅、成员邀请、Live OS 登记或升级提示。

#### Scenario: 打开操作台
- **当** 操作者查看导航和页面
- **则** 上述线上控制台页面都不存在

### Requirement: 可以和已宣告的代理或团队持续对话
操作台 MUST 列出 `GET /config` 宣告的代理和团队。操作者 MUST 能选定其中一个、开始会话、发送输入，并看到回复。继续同一会话时，操作台 MUST 把该会话标识传回本机 AgentOS。当前模板启动后，OS Manager MUST 可以作为团队被选中，Company Manager MUST 可以作为代理被选中。

#### Scenario: 与 OS Manager 对话
- **当** 运行时宣告了团队 OS Manager，操作者向它发送一条输入
- **则** 操作台显示回复，并且再次发送时仍使用同一会话

#### Scenario: 与 Company Manager 对话
- **当** 运行时宣告了代理 Company Manager，操作者向它发送一条输入
- **则** 操作台显示回复，并且再次发送时仍使用同一会话

#### Scenario: 未宣告的对象不可选
- **当** 运行时没有宣告某个代理或团队
- **则** 操作台不列出它，也不能向它发送输入

### Requirement: 已宣告的记录区域可以浏览
对导航中出现的会话、追踪、指标、记忆、学习、知识库、评估、审批、调度、队列、Company、文件系统、注册表、用户和服务账号，操作台 MUST 从本机 AgentOS 读取并展示记录。操作者打开一条会话时 MUST 看到该会话的内容。操作者打开一条追踪时 MUST 看到该追踪的内容。MCP 区域 MUST 显示本机 MCP 地址。读取失败时，操作台 MUST 显示失败状态，而不是改走线上控制台。

#### Scenario: 查看会话
- **当** 本机 AgentOS 中已有会话，操作者打开会话区域
- **则** 操作台列出这些会话，数据来自本机 AgentOS

#### Scenario: 打开一条会话
- **当** 操作者从会话列表打开其中一条
- **则** 操作台显示该会话的内容，数据来自本机 AgentOS

#### Scenario: 打开一条追踪
- **当** 操作者从追踪列表打开其中一条
- **则** 操作台显示该追踪的内容，数据来自本机 AgentOS

#### Scenario: 本机接口失败
- **当** 本机 AgentOS 对某个已显示区域返回错误
- **则** 该区域显示失败状态，操作台不打开 `https://os.agno.com`

### Requirement: 本机已有的写操作可以在操作台完成
操作台 MUST 让操作者启用或停用一条已有的 Company 例程，对一条待处理审批提交通过或拒绝，以及向已有知识库加入一条内容。这些提交 MUST 发往本机 AgentOS。用户、服务账号和 MCP 区域 MUST 保持为读取和地址展示。操作台 MUST NOT 在这些区域创建账号或发起 MCP 会话。

#### Scenario: 启用 Company 例程
- **当** 本机存在一条停用的 Company 例程，操作者启用它
- **则** 操作台把启用提交到本机 AgentOS，并显示该例程已启用

#### Scenario: 停用 Company 例程
- **当** 本机存在一条启用的 Company 例程，操作者停用它
- **则** 操作台把停用提交到本机 AgentOS，并显示该例程已停用

#### Scenario: 处理一条审批
- **当** 本机存在一条待处理审批，操作者选择通过或拒绝
- **则** 操作台把该决定提交到本机 AgentOS，并显示更新后的状态

#### Scenario: 向知识库加入内容
- **当** 本机已有知识库，操作者向它加入一条内容
- **则** 操作台把内容提交到本机 AgentOS，并在该知识库的记录中显示这条内容
