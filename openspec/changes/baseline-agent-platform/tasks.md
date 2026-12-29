# 任务

这些任务用来核对现有代码。文件已经符合规格时，不要重建平台，也不要修改应用代码。

## 1. 运行时与 Company

- [ ] 1.1 确认 `app/main.py` 在 `RUNTIME_ENV` 不是 `dev` 时启用授权，并启用 MCP、追踪、调度器、用户隔离和用户目录；OS Manager 的工作区是仓库根目录；持久化队列使用共享数据库。阅读 `AgentOS(...)` 的参数来核对。已经符合 `agentos-runtime` 时不要改文件。
- [ ] 1.2 确认 `app/config.yaml` 提供启动时加载的描述和提示。把它的组件标识与运行时规格对照。已经符合时不要改文件。
- [ ] 1.3 确认 `app/company.py` 声明了产品 `this-agentos`、发布页和本地来源，以及默认关闭的例程 `agentos-maintenance`（`0 9 * * *`，`auto_accept` 为 false）。阅读产品和例程字段来核对。已经符合 `company-maintenance` 时不要改文件。

## 2. 存储、Studio 与接口

- [ ] 2.1 确认 `db/url.py` 和 `db/__init__.py` 按文档中的环境变量默认值建立一个共享数据库，并给共享知识库一个不同的内容库标识和混合检索。阅读 `build_db_url` 和 `create_knowledge` 来核对。已经符合 `shared-storage` 时不要改文件。
- [ ] 2.2 确认 `app/registry.py` 注册了默认模型、由 `PARALLEL_API_KEY` 决定的 Parallel 网页工具、笔记、不生成 DOCX 的 PDF、计算器、五个工作流辅助函数，以及共享数据库、学习和知识库。阅读 `Registry(...)` 的参数来核对。已经符合 `studio-registry` 和 `shared-storage` 里的学习要求时不要改文件。
- [ ] 2.3 确认 `app/interfaces.py` 发布 `os_manager` 和内置 MCP 工具，只在设置了 `MCP_CONNECT_SECRET` 时启用 MCP OAuth，并且只在两个 Slack 变量都设置时接入 Slack。阅读 `mcp_auth` 和 `attach_interfaces` 来核对。已经符合 `operator-interfaces` 时不要改文件。

## 3. 编程代理

- [ ] 3.1 确认 `app/main.py` 仍注释掉两个工程师工厂，并且 `agents/engineers.py` 保持标识 `claude-engineer` 和 `codex-engineer`，使用共享数据库。阅读这两个文件来核对。已经符合 `coding-harness` 时不要改文件。
- [ ] 3.2 确认 `app/sandbox.py` 默认 `SANDBOX_ENABLED` 为 false、`REPOSITORY` 为空；拒绝未知提供者；在缺少 ARN 或存储桶时拒绝 AgentCore；Docker 沙箱使用镜像 `agno-sandbox:local`、隔离网络、2048 MB 工作区和 `tmp/checkpoints` 下的检查点。阅读 `sandbox_provider` 和 `docker_sandbox` 来核对。已经符合时不要改文件。

## 4. 交付与检查

- [ ] 4.1 确认 `compose.yaml` 把数据库发布在 `127.0.0.1:5432`，把 API 发布在 `127.0.0.1:8000` 且 `RUNTIME_ENV=dev`，会等待数据库，并且热重载只监视 `agents`、`app`、`db`、`evals`。阅读服务定义来核对。已经符合 `local-runtime` 时不要改文件。
- [ ] 4.2 确认 `Dockerfile` 有 `agentos` 和 `sandbox` 两个目标；`scripts/entrypoint.sh` 只在 `WAIT_FOR_DB` 为 true 时最多等待 300 秒；`railway.json` 运行一个副本并检查 `/health`；`scripts/railway/deploy.py` 会拒绝非 `prd` 的运行环境、没有 JWT 材料的部署、缺失或仍为 `sk-***` 的模型密钥、只填一半的 Slack、短于 16 个字符的 `MCP_CONNECT_SECRET`，以及不是纯 HTTPS 源的 `AGENTOS_URL`。阅读这四个文件来核对。已经符合 `production-delivery` 时不要改文件。
- [ ] 4.3 确认 `scripts/validate.sh` 运行格式检查、静态检查和类型检查；`scripts/mcp_check.sh` 要求那九个具名工具，并且除非带 `--prompt` 否则不调用模型；`evals/cases.py` 包含三条 `smoke` 用例。阅读这些文件来核对。已经符合 `application-checks` 时不要改文件。
- [ ] 4.4 运行 `openspec validate baseline-agent-platform --type change --strict --no-interactive`，并确认退出码为 0。
