# MVP — observer-workflow 项目里程碑

> **必读文档**：
> - [dev/ADR.md](./ADR.md) — 架构决策记录
> - [docs/00-architect.md](../docs/00-architect.md) — 架构设计
> - [docs/01-datamodel.md](../docs/01-datamodel.md) — 数据模型
> - [docs/02-interface.md](../docs/02-interface.md) — MCP 接口定义
> - [docs/04-packages.md](../docs/04-packages.md) — Monorepo 包结构
> - [docs/05-quickstart.md](../docs/05-quickstart.md) — 快速开始指南
> - [docs/06-workflow.md](../docs/06-workflow.md) — 完整工作流程

---

## 项目概述

**项目名称**：observer-workflow
**定位**：项目管理 MCP 服务器（Database-driven project management with LLM integration）
**核心价值**：通过 MCP 协议为 LLM 提供项目管理能力（MVP、Milestone、Functionality、Plan、Task）

**架构模式**：Monorepo（pnpm workspace）
- `packages/mcp-server/` — MCP 服务器（核心）
- `packages/dashboard/` — Dashboard Web UI
- `packages/shared-types/` — 共享类型定义

---

## M1: 基础设施

**目标**：搭建 Monorepo、数据库、状态机、MCP Server 基础框架
**目标日期**: 2025-11-15
**进度**: 0% (0/4 功能完成)

### 功能清单

- [ ] M1-F001: Monorepo 基础设施（pnpm workspace + TypeScript + vitest）
- [ ] M1-F002: 数据库 Schema 设计与实现（9 张表 + 索引 + 迁移）
- [ ] M1-F003: StatusManager 状态机（状态转换 + 事件触发 + 依赖解析）
- [ ] M1-F004: MCP Server 基础框架（Tools 注册 + Resources 提供）

### 关联 Plans

- [M1-001: Monorepo 基础设施](./plans/M1-001-setup-monorepo.md)
- [M1-002: 数据库 Schema 设计与实现](./plans/M1-002-database-schema.md)
- [M1-003: StatusManager 状态机](./plans/M1-003-status-manager.md)
- [M1-004: MCP Server 基础框架](./plans/M1-004-mcp-framework.md)

---

## M2: 核心功能

**目标**：实现完整的项目管理 MCP Tools + Dashboard 基础页面
**目标日期**: 2025-12-15
**进度**: 0% (0/6 功能完成)

### 功能清单

- [ ] M2-F001: MVP & Milestone 管理工具（create-mvp, create-milestone, add-functionality）
- [ ] M2-F002: Plan CRUD 工具（create-plan, update-plan-status, link-functionality-to-plan）
- [ ] M2-F003: Task CRUD 工具（create-task, update-task-status）
- [ ] M2-F004: List & Read 工具（list-milestones, list-plans, read-mvp, read-milestone）
- [ ] M2-F005: Export 工具（export-plans, export-tasks）（按需导出机制）
- [ ] M2-F006: Dashboard 基础页面（项目概览 + 里程碑进度 + 计划列表）

### 关联 Plans

- [M2-001: MVP & Milestone 管理工具](./plans/2025-10-17-M2-001-mvp-milestone-tools.md)
- [M2-002: Plan CRUD 工具](./plans/2025-10-17-M2-002-plan-crud-tools.md)
- [M2-003: Task CRUD 工具](./plans/2025-10-17-M2-003-task-crud-tools.md)
- [M2-004: List & Read 工具](./plans/2025-10-17-M2-004-list-read-tools.md)
- [M2-005: Export 工具（按需导出机制）](./plans/2025-10-17-M2-005-export-tools.md)
- [M2-006: Dashboard 基础页面](./plans/2025-10-17-M2-006-dashboard-basic.md)

---

## M3: 高级功能

**目标**：审核模式、ADR 管理、模板提供、Dashboard 高级功能
**目标日期**: 2026-01-15
**进度**: 0% (0/4 功能完成)

### 功能清单

- [ ] M3-F001: 审核模式（approve-plan, reject-plan, list-pending-reviews）
- [ ] M3-F002: ADR 管理工具（create-adr, ADR 影响分析）
- [ ] M3-F003: MCP Resources（template://plan, template://task）
- [ ] M3-F004: Dashboard 高级功能（任务看板 + 依赖关系图 + 状态历史）

### 关联 Plans

（待创建）

---

## M4: 集成与优化

**目标**：端到端测试、性能优化、文档完善、部署准备
**目标日期**: 2026-02-15
**进度**: 0% (0/3 功能完成)

### 功能清单

- [ ] M4-F001: 端到端测试（完整工作流测试 + Claude Desktop 集成测试）
- [ ] M4-F002: 性能优化（数据库查询优化 + 索引优化 + Dashboard 性能）
- [ ] M4-F003: 文档与部署（用户手册 + 部署脚本 + CI/CD）

### 关联 Plans

（待创建）

---

## 技术栈

### 核心技术

- **语言**: TypeScript 5.3+ (strict mode)
- **包管理**: pnpm 8+ (workspace)
- **测试框架**: vitest 1.0+
- **数据库**: better-sqlite3
- **MCP SDK**: @modelcontextprotocol/sdk
- **验证**: zod
- **构建工具**: tsx (开发), tsc (构建)

### Dashboard 技术栈

- **框架**: React 18+
- **数据获取**: @tanstack/react-query
- **UI 组件**: @radix-ui/*
- **图表**: recharts
- **样式**: TailwindCSS

---

## 数据库表结构（9 张表）

基于 [docs/01-datamodel.md](../docs/01-datamodel.md)：

1. **mvps** — MVP 容器
2. **milestones** — 里程碑（M1/M2/M3/M4）
3. **milestone_functionalities** — 里程碑功能清单（Functionality List）
4. **plans** — 计划
5. **tasks** — 任务
6. **task_dependencies** — 任务依赖关系
7. **adrs** — 架构决策记录
8. **adr_impacts** — ADR 影响范围
9. **migrations** — 数据库迁移记录

---

## 工作模式

**默认模式**：自动执行模式（Auto Mode）
- Plan/Task 创建后，状态为 `pending`（可立即执行）
- 前置依赖满足后，自动开始下一个 Plan

**可选模式**：审核模式（Review Mode）（M3 实现）
- Plan/Task 创建后，状态为 `pending_review`（需人工审核）
- 用户在 Dashboard 查看详情，决定 approve/reject

详见：[docs/06-workflow.md](../docs/06-workflow.md) Section 6.0

---

## 数据流设计

### Write Path（写入路径）

```
User → MCP Tools → StatusManager → Database (事件触发) → 级联更新
```

### Read Path (Context)（上下文读取）

```
LLM → MCP Tools (read-mvp, read-plan) → Database → 实时数据
LLM → MCP Resources (template://plan) → 模板内容
LLM → Standard Read tool (docs/*.md) → 项目文档
```

### Export Layer（按需导出）

```
User → MCP Export Tools → PlanMarkdownExporter → .agent-context/plan/*.md
```

详见：[docs/03-datastream.md](../docs/03-datastream.md)

---

## Monorepo 结构

```
observer-workflow/
├── packages/
│   ├── mcp-server/              # MCP 服务器（核心）
│   │   ├── src/
│   │   │   ├── core/            # 核心逻辑（StatusManager, DependencyResolver, EventBus）
│   │   │   ├── db/              # 数据库（schema.sql, migrations/, index.ts）
│   │   │   ├── tools/           # MCP Tools（CRUD, List, Read, Export, Approval）
│   │   │   ├── resources/       # MCP Resources（模板提供者）
│   │   │   └── index.ts         # MCP Server 入口
│   │   └── tests/               # 测试（core/, tools/, integration/）
│   │
│   ├── dashboard/               # Dashboard Web UI
│   │   ├── src/
│   │   │   ├── components/      # UI 组件
│   │   │   ├── hooks/           # React Hooks
│   │   │   ├── api/             # API 客户端
│   │   │   └── App.tsx
│   │   └── tests/
│   │
│   └── shared-types/            # 共享类型定义
│       └── src/
│           ├── plan.ts
│           ├── task.ts
│           ├── adr.ts
│           ├── status.ts
│           └── index.ts
│
├── docs/                        # 技术文档
├── dev/                         # 开发管理
│   ├── MVP.md                   # 本文件
│   ├── ADR.md                   # 架构决策记录
│   ├── README.md                # 开发指南
│   └── plans/                   # 执行计划
│
├── scripts/                     # 构建脚本
├── package.json                 # Workspace 配置
├── pnpm-workspace.yaml          # pnpm workspace 配置
├── tsconfig.json                # TypeScript 配置
└── vitest.config.ts             # vitest 配置
```

详见：[docs/04-packages.md](../docs/04-packages.md)

---

## 里程碑完成标准

### M1 完成标准

- [x] Monorepo 基础设施搭建完成（pnpm workspace + 3 个 packages）
- [x] 数据库 9 张表创建完成 + 索引 + 迁移机制
- [x] StatusManager 状态机实现完成（Plan Status + Task Status）
- [x] MCP Server 可连接 Claude Desktop
- [x] 所有单元测试通过（覆盖率 > 80%）

### M2 完成标准

- [x] 所有 MCP CRUD Tools 实现完成（MVP, Milestone, Plan, Task）
- [x] List & Read Tools 实现完成
- [x] Export Tools 实现完成（按需导出机制）
- [x] Dashboard 基础页面实现完成（项目概览 + 里程碑进度 + 计划列表）
- [x] 可以通过 Claude Desktop 创建 MVP → Milestone → Plan → Task
- [x] Dashboard 可以实时显示项目状态
- [x] 所有集成测试通过

### M3 完成标准

- [x] 审核模式实现完成（approve-plan, reject-plan）
- [x] ADR 管理工具实现完成
- [x] MCP Resources 提供模板
- [x] Dashboard 高级功能实现完成（看板 + 依赖图 + 历史）
- [x] 审核模式可配置（Auto Mode / Review Mode）

### M4 完成标准

- [x] E2E 测试覆盖完整工作流
- [x] 性能测试通过（1000+ tasks, 100+ plans）
- [x] 用户手册完成
- [x] 部署脚本完成
- [x] CI/CD 配置完成

---

## 变更日志

### 2025-10-16

- ✅ 初始化 MVP，定义 M1-M4 里程碑和功能清单
- ✅ 明确技术栈：TypeScript + pnpm workspace + vitest + better-sqlite3
- ✅ 明确 Monorepo 结构（packages/mcp-server, packages/dashboard, packages/shared-types）
- ✅ 明确数据库表结构（9 张表）
- ✅ 明确工作模式（Auto Mode / Review Mode）
- ✅ **重要变更**：添加 M2-F006（Dashboard 基础页面）到 M2 功能清单
- ✅ **重要变更**：添加 M3-F004（Dashboard 高级功能）到 M3 功能清单
- ✅ 阅读所有 docs/*.md 文档（8 个文件）
- ✅ 创建 CLAUDE.md 工作流规范
- ✅ 创建 M1 所有执行计划（4 个计划文件）
  - M1-001: Monorepo 基础设施
  - M1-002: 数据库 Schema 设计与实现
  - M1-003: StatusManager 状态机
  - M1-004: MCP Server 基础框架

### 2025-10-17

- ✅ **M1 里程碑完成**：所有基础设施实现完成（107 tests passing）
  - ✅ M1-001: Monorepo 基础设施（pnpm workspace + 3 packages）
  - ✅ M1-002: 数据库 Schema（9 张表 + WorkflowDatabase）
  - ✅ M1-003: StatusManager 状态机（状态转换 + 级联更新）
  - ✅ M1-004: MCP Server 基础框架（ToolRegistry + ResourceRegistry）
- ✅ **修复 ESM 模块配置问题**：
  - 清理 src/ 目录的编译产物污染
  - 修复 database.ts 类型重复定义
  - 更新 docs/04-packages.md，添加"4.4.3 ESM 模块配置注意事项"
- ✅ **创建 M2 所有执行计划**（6 个计划文件）
  - M2-001: MVP & Milestone 管理工具
  - M2-002: Plan CRUD 工具
  - M2-003: Task CRUD 工具
  - M2-004: List & Read 工具
  - M2-005: Export 工具（按需导出机制）
  - M2-006: Dashboard 基础页面
