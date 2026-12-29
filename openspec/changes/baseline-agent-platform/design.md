# 设计

## 背景

这条基线为什么存在，见 `proposal.md`。应用是钉在 Agno `3.1.12` 上的一层薄模板。OS Manager、Company Manager、授权、持久化队列和沙箱生命周期的框架行为留在 Agno。这个仓库只做接线，并记下围绕这些部件的策略。

当前代码已经实现了这些行为。本文把代码位置标出来，方便拿规格去核对。它不引入新的运行时。

## 目标 / 非目标

**目标：**

- 每个新能力都指向已经实现它的文件。
- 默认关闭的功能保持“配置不完整就失败”：编程代理、沙箱、维护例程、Slack 和 MCP OAuth。
- 以后如果运行 apply，只做核对，不重建现有代码。

**非目标：**

- 在这个仓库里重写 AgentOS、CompanyOS 或队列。
- 启用工程师、沙箱或维护例程。
- 为了记录基线而改动 Agno、镜像、Compose 或 Railway。

## 决策

### 用一条 change 记录整个模板

仓库是一个可部署的应用，不是一组互相独立的服务。把基线拆成多条 change，会让 `openspec/specs/` 在全部落地之前一直缺一块。一条 change、九个能力，对应 `AGENTS.md` 里已经使用的模块边界。

另一种做法是整个应用只写一个能力。没有采用，因为以后的增量都得去改一份过大的规格。

### 规格写行为，本文写文件

要求里不写类名。下面是实现位置：

- `agentos-runtime`：`app/main.py`、`app/config.yaml`、`app/settings.py`
- `company-maintenance`：`app/company.py`
- `shared-storage`：`db/url.py`、`db/__init__.py`、`app/registry.py`（`shared_knowledge`、`shared_learning`、`shared_notes`）
- `studio-registry`：`app/registry.py`
- `operator-interfaces`：`app/interfaces.py`、`scripts/mcp_check.sh`
- `coding-harness`：`agents/engineers.py`、`app/sandbox.py`，以及 `app/main.py` 里被注释掉的工厂函数
- `local-runtime`：`compose.yaml`
- `production-delivery`：`Dockerfile`、`scripts/entrypoint.sh`、`railway.json`、`scripts/railway/deploy.py`
- `application-checks`：`scripts/validate.sh`、`evals/cases.py`、`evals/__main__.py`

另一种做法是把源码贴进规格。没有采用，因为复制代码的规格分不清行为变化和单纯重构。

### 默认值留在代码里，不只放在环境变量

`SANDBOX_ENABLED` 和 `REPOSITORY` 在 `app/sandbox.py`。`RUNTIME_ENV` 和可选密钥在环境变量里。Compose 让本地 API 使用 `RUNTIME_ENV=dev` 和 `SANDBOX_PROVIDER=docker`。沙箱仍然要在代码里把 `SANDBOX_ENABLED` 打开才会启用。AgentCore 的设置从环境变量读取，不提交进仓库。

另一种做法是只要设置了 `SANDBOX_PROVIDER` 就打开沙箱。没有采用，因为模板已经把不完整的沙箱当成启动失败，而且这个开关与提供者名称彼此独立。

### 已保存的 Company 状态优先于声明

`app/company.py` 播下产品和例程。Agno 不会用这份声明覆盖已经保存的例程。规格记下这一点，避免以后的改动误以为改 Python 文件就会改掉已有部署。

### 任务用来核对，不用来重建

如果运行 apply，它只核对上面的文件是否符合规格，已经符合就停止。它不重新生成模板。

## 风险 / 取舍

- [基线规格固定了当前默认值] → 以后有意的改动使用增量规格，归档之后不要直接改这些要求。
- [Agno 拥有 Manager 和队列的行为] → 这些规格只覆盖本仓库的配置。框架变化通过升级 Agno 处理，不在本地重写。
- [冒烟评估会调用模型并写入会话] → 规格记录的是现有检查，这条 change 本身不运行它们。
- [Compose 把 Docker 套接字挂进 API] → 这是当前本地开发的做法。沙箱容器仍然不能拿到这个套接字。

## 迁移计划

不部署，也不需要回滚。新增文件只在 `openspec/changes/baseline-agent-platform/` 下面。归档这条 change 时，增量规格会复制到 `openspec/specs/`。归档之前，主规格目录保持为空。

## 未决问题

无。记录的行为就是当前代码的行为。启用工程师或沙箱是另一条 change。
