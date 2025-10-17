# 00 — 架构设计

> 本文档定义 workflow-mcp 的技术选型、架构设计、设计原则
> 参考：[ADR.md](./ADR.md)

---

## 0.1 项目核心定位

### 0.1.1 问题：为什么需要 workflow-mcp？

**核心问题**：多模块联动的状态管理

在复杂软件项目中存在以下需求：
1. **任务完成 → 自动解除依赖任务的阻塞**（T002 完成 → T003 自动从 blocked → pending）
2. **任务完成 → 自动更新计划进度**（5/10 tasks done → 计划进度 50%）
3. **计划完成 → 自动更新里程碑统计**（M2 进度从 60% → 70%）
4. **ADR 变更 → 自动标记受影响的计划和文档**（ADR-009 废弃旧架构 → 标记需要重构的 3 个计划）
5. **状态变更 → 自动同步到文档标记**（Plan status = completed → MVP.md emoji = ✅）

**纯文件系统方案的致命缺陷**：
```
场景：任务 T002 完成后，自动通知 T003
纯 Markdown 方案：
  1. 更新 tasks/todo/T002.md（status: completed）
  2. 遍历所有 tasks/*.md 文件，查找依赖 T002 的任务 ❌（慢、易出错）
  3. 手动更新 T003.md（status: pending）
  4. 手动更新 plan/M2-001.md（进度 +1）
  5. 手动更新 MVP.md（emoji 更新）

问题：5 个手动步骤，容易遗漏，无法自动化
```

### 0.1.2 解决方案：Database + Markdown 混合架构

**核心架构**：

```mermaid
graph TB
    A[SQLite Database<br/>Single Source of Truth]

    subgraph MCP["MCP (Model Context Protocol)"]
        D1[MCP Tools<br/>MVP: create-mvp, read-mvp<br/>Milestone: create-milestone, list-milestones, read-milestone<br/>Plan: create-plan, update-plan, list-plans, read-plan<br/>Task: create-task, update-task, list-tasks, read-task<br/>Export: export-plans, export-tasks 按需]
        D2[MCP Resources<br/>Templates Only<br/>template://plan<br/>template://task]
    end

    D1 -->|Write/Read| A

    E[LLM Claude] -->|Call Tools| D1
    E -->|Read Templates| D2

    F[Dashboard] -->|Read/Write| A

    G[按需导出<br/>用户触发] -->|export-plans| H[Markdown Files<br/>.agent-context/plan/*.md]
    D1 -.->|触发导出| G

    I[标准 Read Tool] -->|读取项目文档| J[docs/INDEX.md<br/>docs/*.md]
    E -->|Read| I

    style A fill:#e1f5ff
    style D1 fill:#90EE90
    style D2 fill:#FFE6E6
    style H fill:#f0f0f0
    style J fill:#FFD700
```

### 0.1.3 数据层级与工具映射

完整的五层数据结构及对应的 MCP Tools：

```
MVP (顶层容器)
  │
  ├── create-mvp ← 一次性创建：MVP + 所有 Milestones + 所有功能清单 ⭐
  ├── read-mvp   ← 读取 MVP 状态（实时生成 MVP.md，包含功能清单）
  │
  ├── Milestone M1 (里程碑)
  │   │
  │   ├── create-milestone     ← 创建单个里程碑（手动补充用）
  │   ├── update-milestone     ← 更新里程碑
  │   ├── list-milestones      ← 列出所有里程碑
  │   ├── read-milestone       ← 读取里程碑详情（包含功能清单）
  │   │
  │   ├── Functionality M1-F001 (功能清单) ⭐ 新增层
  │   │   │
  │   │   ├── add-functionality         ← 添加功能（手动补充用）
  │   │   ├── update-functionality      ← 更新功能
  │   │   ├── list-functionalities      ← 列出功能清单
  │   │   ├── link-functionality-to-plan ← 关联功能到计划
  │   │   │
  │   │   └── Plan M1-001 (计划) ← 从功能创建
  │   │       │
  │   │       ├── create-plan           ← 创建计划（可选 functionality_id）
  │   │       ├── update-plan-status    ← 更新计划状态
  │   │       ├── list-plans            ← 列出计划
  │   │       ├── read-plan             ← 读取计划详情
  │   │       ├── export-plan           ← 导出计划
  │   │       │
  │   │       ├── Task T001
  │   │       │   ├── create-task         ← 创建任务
  │   │       │   ├── update-task-status  ← 更新任务状态
  │   │       │   ├── list-tasks          ← 列出任务
  │   │       │   └── read-task           ← 读取任务详情
  │   │       │
  │   │       └── Task T002
  │   │
  │   ├── Functionality M1-F002
  │   │   └── Plan M1-002
  │   │
  │   └── Functionality M1-F003 (未创建计划)
  │
  ├── Milestone M2
  │   ├── Functionality M2-F001
  │   └── Functionality M2-F002
  │
  └── Milestone M3
```

**关键层级关系**：
- `mvps` 1:N `milestones` 1:N `milestone_functionalities` 1:1 (可选) `plans` 1:N `tasks`
- **功能清单（Functionality List）**是计划的前身，在 Phase 0 创建
- 每层都支持完整的 CRUD + List + Read + Export 操作
- 下层状态变更自动触发上层进度重算（Task → Plan → Milestone）

**MVP 初始化流程（Phase 0）**：
1. 调用 `create-mvp` 一次性创建：
   - 1 个 MVP 记录
   - 多个 Milestones（M1/M2/M3/M4）
   - 每个 Milestone 下的功能清单（plan_id = NULL）
2. LLM 通过 `read-mvp` 查看所有待实现的功能
3. 开始执行时，为功能创建 Plan，自动关联 functionality_id

### 0.1.4 关键设计决策（详见 ADR.md）

1. **ADR-001：混合架构**
   - Database = Single Source of Truth（状态、关系、依赖）
   - Markdown = Exported Views（人类可读、LLM 上下文、Git 追踪）

2. **ADR-002：状态机 + 事件触发器**
   - 严格状态转换规则（pending → in_progress → completed）
   - 自动级联更新（任务完成 → 解除依赖 → 更新计划 → 更新里程碑）

3. **ADR-003：按需导出机制**
   - 移除 auto-export、Sync Layer
   - 用户通过 MCP Export Tools 明确触发导出
   - 数据库为主，Markdown 为可选快照

4. **ADR-004：Dashboard + Markdown 快照**
   - Dashboard = 主要交互界面（实时、可视化）
   - Markdown = 快照视图（Git 追踪、LLM 上下文）

5. **ADR-005：项目文档索引管理**
   - 通过 npm scripts 生成 docs/INDEX.md（详细章节结构）
   - LLM 直接用 Read tool 读取文件（不需要专门的 MCP Read tool）
   - 不创建 `project_documents` 数据库表（遵循 P5 原则）

---

## 0.2 技术栈选择

### 0.2.1 为什么选择 SQLite？

**优势**：
- ✅ **零配置**：单文件数据库，无需安装服务
- ✅ **事务支持**：ACID 保证状态一致性
- ✅ **触发器**：支持自动级联更新
- ✅ **性能优秀**：查询速度快，适合本地应用
- ✅ **跨平台**：macOS/Linux/Windows 均支持

**与其他方案对比**：

| 方案 | 优势 | 劣势 | 适用场景 |
|-----|------|------|---------|
| **SQLite** | 零配置、触发器、快 | 不支持网络访问 | ✅ 本地应用 |
| **PostgreSQL** | 功能强大、网络支持 | 需要安装配置 | 服务器应用 |
| **纯文件** | 简单、Git 友好 | 无法自动联动 | 静态网站 |
| **纯内存** | 速度最快 | 不持久化 | 临时数据 |

### 0.2.2 为什么选择 TypeScript？

**优势**：
- ✅ **类型安全**：编译时捕获错误
- ✅ **LLM 友好**：Claude 对 TypeScript 支持最好
- ✅ **生态丰富**：npm 包众多
- ✅ **跨平台**：Node.js 运行环境

### 0.2.3 为什么选择 MCP（Model Context Protocol）？

**优势**：
- ✅ **标准化**：Anthropic 官方协议
- ✅ **工具化**：LLM 通过 Tools 直接操作数据库
- ✅ **资源化**：LLM 通过 Resources 读取 Markdown
- ✅ **查询化**：LLM 通过 Query Tools 实时查询

---

## 0.3 数据流设计

### 0.3.1 Write Path（用户修改数据）

```
User Action
  ↓
MCP Tools (plan-crud, task-crud, adr-crud)
  ↓
SQLite Database (state change + event triggers)
  ↓
Sync Layer (MvpSync, TruthSync, PlanMarkdownExporter)
  ↓
Markdown Documents (MVP.md, TRUTH.md, plan/*.md)
```

### 0.3.2 Read Path (Context)（LLM 读取项目上下文）

```
LLM Claude
  ↓
MCP Resources (INDEX.md, ADR.md, MVP.md, plan/*.md)
  ↓
Markdown Documents (latest snapshot)
```

### 0.3.3 Read Path (Realtime)（LLM/Dashboard 查询实时数据）

```
LLM Claude / Dashboard
  ↓
MCP Query Tools / Dashboard API
  ↓
SQLite Database (current state)
  ↓
JSON response + human-readable summary
```

---

## 0.4 为什么需要 Markdown（尽管已有 Database）？

**三个关键原因**：

1. **Git 可追踪性（P3 设计原则）**
   - 团队协作需要 Git diff/review
   - 历史变更可追溯（"为什么删除了这个计划？"）
   - 示例：`git diff MVP.md` 可以看到计划状态变化

2. **LLM 友好性（P4 设计原则）**
   - LLM 通过 Resources 读取 Markdown 理解项目背景
   - Markdown 比纯 JSON 更易理解（语义化、结构清晰）
   - 示例：`01-datamodel.md` 比数据库 schema 更适合作为 LLM 上下文

3. **人类可读性**
   - 开发者可以直接打开 Markdown 文件查看项目状态
   - 无需启动 Dashboard 或查询数据库
   - 示例：快速浏览 `MVP.md` 了解里程碑进度

---

## 0.5 项目核心价值

**workflow-mcp 不是 TODO 应用，而是：**

1. **多模块联动引擎**：自动传播状态变化（任务 → 计划 → 里程碑 → 文档）
2. **依赖管理系统**：自动解除阻塞、检测循环依赖
3. **架构决策追踪器**：ADR 变更 → 影响分析 → 重构执行
4. **LLM 协作平台**：Claude 通过 MCP 直接读写项目状态

**与传统工具的区别**：

| 工具 | 核心能力 | workflow-mcp 的差异 |
|-----|---------|-------------------|
| Jira | 任务管理 | workflow-mcp 专注于**开发工作流**和**架构决策追踪** |
| Trello | 看板视图 | workflow-mcp 集成了**依赖管理**和**ADR 系统** |
| Obsidian | Markdown 笔记 | workflow-mcp 是**数据库驱动**，支持**自动联动** |
| Linear | Issue tracking | workflow-mcp 深度集成了**LLM（Claude）**和**MCP 协议** |

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [01-datamodel.md](./01-datamodel.md) — 数据模型
- [02-interface.md](./02-interface.md) — MCP 接口
