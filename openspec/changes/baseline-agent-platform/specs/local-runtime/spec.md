# 规格增量

## Purpose

在开发者机器上运行 PostgreSQL 和 API，只绑定本机回环地址，并关闭开发环境的授权。

## ADDED Requirements

### Requirement: Compose 把数据库发布在回环地址
本地数据库服务 MUST 使用带 pgvector 的 PostgreSQL 镜像，监听 `127.0.0.1:5432`，并把数据放在命名卷里。凭证 MUST 来自 `DB_USER`、`DB_PASS` 和 `DB_DATABASE`，默认都是 `ai`。

#### Scenario: 数据库只在本机
- **当** Compose 启动数据库
- **则** PostgreSQL 在 `127.0.0.1:5432` 接受连接，并把数据保存在命名卷中

### Requirement: Compose 以开发模式运行 API
本地 API MUST 监听 `127.0.0.1:8000`，把 `RUNTIME_ENV` 设为 `dev`，等待数据库，并重载 `agents`、`app`、`db`、`evals` 目录中的代码。它 MUST 把仓库和 Docker 套接字只挂载进 API 容器。

#### Scenario: API 是开发进程
- **当** Compose 启动 API
- **则** API 使用 `RUNTIME_ENV=dev`，等到数据库端口可连接后，在 `http://127.0.0.1:8000` 提供服务

#### Scenario: 重载忽略无关目录
- **当** `agents`、`app`、`db`、`evals` 之外的文件发生变化
- **则** 开发重载监视器不会因此重启

### Requirement: API 在数据库之后启动
API 服务 MUST 依赖数据库服务。

#### Scenario: 启动顺序
- **当** Compose 启动整套服务
- **则** 数据库服务先于 API 服务启动
