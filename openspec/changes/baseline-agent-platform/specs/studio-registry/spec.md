# 规格增量

## Purpose

把 Studio 在界面里组装代理时可以选用的模型、工具和辅助函数提供出来。

## ADDED Requirements

### Requirement: 调色板包含默认模型
注册表 MUST 向 Studio 提供平台默认模型。

#### Scenario: Studio 可以选择默认模型
- **当** Studio 列出模型
- **则** 平台默认模型在列表中

### Requirement: 网页工具跟随 Parallel 凭证
设置了 `PARALLEL_API_KEY` 时，注册表 MUST 使用已认证的 Parallel 网页工具。未设置时，注册表 MUST 使用免密钥的 Parallel MCP 服务。

#### Scenario: 本地免密钥网页访问
- **当** 未设置 `PARALLEL_API_KEY`
- **则** 网页工具来自免密钥的 Parallel MCP 端点

#### Scenario: 已认证的网页访问
- **当** 设置了 `PARALLEL_API_KEY`
- **则** 网页工具使用已认证的 Parallel 工具

### Requirement: 调色板包含笔记、PDF 生成和计算器
注册表 MUST 提供共享笔记工具、PDF 文件生成和计算器。DOCX 生成 MUST 保持关闭。

#### Scenario: Studio 工具列表
- **当** Studio 列出工具
- **则** 共享笔记、PDF 生成和计算器可用，DOCX 生成不可用

### Requirement: 工作流辅助函数可用
注册表 MUST 提供这些辅助函数：提取 JSON、提取网址、JSON 转 CSV、CSV 转 Markdown 表格、把内容变成文件。

#### Scenario: 辅助函数列表
- **当** Studio 列出函数
- **则** 这五个辅助函数都可用

### Requirement: 共享数据资源已注册
注册表 MUST 提供共享数据库、共享学习和共享知识库。

#### Scenario: 列出数据资源
- **当** Studio 列出数据库、学习和知识库
- **则** 共享数据库、共享学习和共享知识库都在其中
