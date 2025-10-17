# Architecture Decision Records (ADR)

> 本文档记录 workflow-mcp 项目的所有关键架构决策
>
> **阅读指南**：
> - 第 1 节：设计原则（所有 ADR 的基础）
> - 第 2 节：ADR 索引（快速查找）
> - 第 3 节起：具体的 ADR 记录

---

## 1. 设计原则（Design Principles）

这些原则指导所有架构决策，**优先级从高到低**：

### P0: 多模块联动能力
系统必须支持自动化的跨模块联动（任务完成 → 自动解除依赖阻塞 → 更新计划进度 → 更新里程碑统计）

### P1: 状态一致性
所有状态必须有唯一的真相源（Single Source of Truth），避免多个状态源导致不一致

### P2: 实时查询能力
系统必须支持复杂查询和统计（毫秒级响应），如"所有阻塞中的任务"、"M2 里程碑完成进度"

### P3: Git 可追踪性
重要变更必须可以通过 Git 追踪（diff、review、历史追溯）

### P4: LLM 友好性
LLM 应该能方便地读写项目信息（通过 MCP Tools + Resources）

### P5: 项目管理边界 ⭐
workflow-mcp 只管理**项目管理数据**（Plans, Tasks, ADRs, Milestones），**不管理**项目本身的内容（代码文件、项目文档、配置文件）

**类比**：Jira 管理 Issues，但不管理代码；workflow-mcp 管理工作流，但不管理项目文件

**设计推论**：
- ✅ 项目文档（如 01-08.md）应通过 npm scripts 生成索引，而非 MCP Tools
- ✅ LLM 通过标准 Read tool 读取项目文档，而非专门的 MCP Read tool
- ❌ 不应创建 `project_documents` 数据库表来管理项目文档
- ❌ 不应创建 `register-document` MCP Tool 来注册项目文档

**优先级冲突处理**：当原则冲突时，按 P0 > P1 > P2 > P3 > P4 > P5 决策

---

## 2. ADR 索引

| ADR | 标题 | 状态 | 日期 | 核心问题 |
|-----|------|------|------|---------|
| ADR-001 | Database 作为唯一真相源 | Active | 2025-10-15 | 如何实现多模块自动联动？ |
| ADR-002 | 状态机 + 事件触发器 | Active | 2025-10-15 | 如何保证状态转换合法性和自动级联？ |
| ADR-003 | Markdown 导出机制（可配置） | Active | 2025-10-15 | 如何支持 Git 追踪和 LLM 上下文？ |
| ADR-004 | Dashboard 主交互界面 | Active | 2025-10-15 | 用户如何查看项目状态？ |
| ADR-005 | 项目特定文档管理 | Active | 2025-10-15 | 如何管理自定义文档（01-08.md）？ |

---

## ADR-001: Database 作为唯一真相源

**状态**: Active
**决策日期**: 2025-10-15

### 背景与问题

**核心需求**：
- 任务 T002 完成 → 自动检测 T003 依赖 → 自动解除阻塞
- 任务完成 → 自动更新计划进度 → 自动更新里程碑统计
- ADR 变更 → 自动标记受影响的计划和文档

**纯文件系统方案的致命缺陷**：
- ❌ 无法实现事件驱动（文件变化无法触发其他文件的自动更新）
- ❌ 查询性能低下（查询"所有阻塞中的任务"需要遍历所有 Markdown 文件）
- ❌ 依赖追踪困难（无法高效查询"哪些任务依赖 T002"）

### 方案对比

| 方案 | 优势 | 劣势 | 选择 |
|-----|------|------|------|
| **A. 纯文件系统** | LLM 友好、Git 友好、零依赖 | 无法实现自动联动、查询慢 | ❌ |
| **B. 纯数据库** | 查询快、事务支持、触发器 | LLM 不友好、Git 不友好 | ❌ |
| **C. Database + Markdown** | 兼具两者优势 | 增加复杂度 | ✅ |

### 决策

**采用 Database 作为唯一真相源，Markdown 作为可选导出视图**

```mermaid
graph TB
    A[SQLite Database<br/>Single Source of Truth]
    B[Sync Layer<br/>可配置的导出机制]
    C[Markdown Documents<br/>Git 快照 + LLM 上下文]

    subgraph MCP["MCP (Model Context Protocol)"]
        D1[MCP Tools<br/>plan-crud, task-crud, adr-crud]
        D2[MCP Resources<br/>docs/*.md]
        D3[MCP Query Tools<br/>query-plans, query-tasks]
    end

    D1 -->|Write| A
    D3 -->|Query| A
    A -->|Event Triggers| B
    B -->|Auto Export<br/>可配置| C
    D2 -.->|Serve| C

    E[LLM Claude] -->|Call| D1
    E -->|Call| D3
    E -->|Read| D2

    F[Dashboard] -->|Read/Write| A

    style A fill:#e1f5ff
    style B fill:#fff4e1
    style C fill:#f0f0f0
    style MCP fill:#FFE6F0
```

### 影响

**新增模块**：
- SQLite Database（schema: plans, tasks, adrs, milestones, status_history）
- Sync Layer（MvpSync, TruthSync, PlanMarkdownExporter）

**数据流**：
- Write: MCP Tools → Database → Event Triggers → Sync Layer → Markdown
- Read (Context): LLM → MCP Resources → Markdown
- Read (Realtime): LLM/Dashboard → MCP Query Tools → Database

**设计原则符合性**：
- ✅ P0（多模块联动）：数据库触发器实现自动联动
- ✅ P1（状态一致性）：Database 是唯一真相源
- ✅ P2（实时查询）：SQL 聚合查询，毫秒级响应
- ✅ P3（Git 可追踪）：通过 Markdown 导出支持
- ✅ P4（LLM 友好）：MCP Tools + Resources

---

## ADR-002: 状态机 + 事件触发器

**状态**: Active
**决策日期**: 2025-10-15

### 背景与问题

**核心需求**：
1. 防止非法状态转换（如 `completed` → `pending`）
2. 任务完成后自动解除依赖任务的阻塞
3. 记录所有状态变更的历史和原因

### 决策

**采用严格状态机 + 事件触发器机制**

#### Plan 状态机

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> in_progress
    pending --> cancelled
    in_progress --> paused
    in_progress --> completed
    in_progress --> cancelled
    paused --> in_progress
    paused --> cancelled
    completed --> [*]
    cancelled --> [*]
```

#### Task 状态机

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> in_progress
    pending --> blocked
    in_progress --> completed
    in_progress --> blocked
    blocked --> pending: 依赖满足
    blocked --> in_progress: 依赖满足
    completed --> [*]
```

#### 事件级联流程

```mermaid
sequenceDiagram
    participant User
    participant Tool as MCP Tool
    participant DB as Database
    participant SM as StatusManager
    participant Sync as Sync Layer

    User->>Tool: updateTaskStatus('T002', 'completed')
    Tool->>SM: 调用状态管理器
    SM->>SM: 校验状态转换合法性
    SM->>DB: UPDATE tasks SET status='completed'
    SM->>DB: INSERT INTO status_history
    DB->>DB: 触发器：查询依赖 T002 的任务
    DB->>DB: 发现 T003（blocked, depends_on: T002）
    DB->>SM: 自动调用 updateTaskStatus('T003', 'pending')
    SM->>DB: UPDATE tasks SET status='pending'
    DB->>Sync: 事件：任务状态变更
    Sync->>Sync: 更新 MVP.md、plan/*.md
```

### 影响

**新增模块**：
- StatusManager（状态转换验证 + 事件触发）
- status_history 表（审计追踪）

**设计原则符合性**：
- ✅ P0（多模块联动）：事件触发器实现自动联动
- ✅ P1（状态一致性）：状态机保证合法转换

---

## ADR-003: 按需导出机制

**状态**: Active
**决策日期**: 2025-10-15

### 背景与问题

**核心需求**：
1. 用户需要通过 Git diff 追踪项目变更（需要 Markdown）
2. 所有读写操作应该走 Database（避免状态不一致）
3. 不应该实时同步 Markdown（性能浪费）

### 决策

**采用按需导出策略（On-Demand Export）**

```mermaid
flowchart LR
    A[MCP Tools 写入 Database] --> B[SQLite Database<br/>Single Source of Truth]

    C[用户明确要求导出] --> D[export-plans Tool]
    D --> E[读取 Database]
    E --> F[生成 Markdown]
    F --> G[写入 .agent-context/plan/*.md]

    H[LLM 读取数据] --> I{数据类型?}
    I -->|项目管理数据| J[MCP Tools<br/>list-plans, read-mvp]
    I -->|项目文档| K[标准 Read Tool<br/>docs/INDEX.md]

    J --> B
    K --> L[docs/ 文件系统]

    style B fill:#e1f5ff
    style G fill:#f0f0f0
    style L fill:#FFD700
```

**核心原则**：
- ✅ **Database 为主**：所有状态存储在 SQLite
- ✅ **按需导出**：用户明确要求时才导出 Markdown
- ✅ **统一位置**：导出到 `.agent-context/`
- ❌ **不自动导出**：移除所有 auto-export 逻辑

### 导出 Tools

```typescript
// 导出所有 Plans
{
  name: 'export-plans',
  description: '导出计划到 Markdown（按需）',
  inputSchema: {
    milestone?: 'M1' | 'M2' | 'M3' | 'M4',
    status?: string,
    destination?: 'todo' | 'done' | 'archive'
  }
}

// 导出单个 Plan
{
  name: 'export-plan',
  description: '导出单个计划到 Markdown',
  inputSchema: {
    plan_id: string
  }
}

// 导出 Tasks
{
  name: 'export-tasks',
  description: '导出任务到 Markdown',
  inputSchema: {
    plan_id?: string,
    status?: string
  }
}
```

### 影响

**所有读操作走 Database 或 MCP Tools**：
- ❌ 不读取 Markdown 文件获取状态
- ✅ 通过 MCP Tools 查询 Database（`read-mvp`, `list-plans`）
- ✅ 项目文档通过标准 Read Tool（`Read('docs/INDEX.md')`）

**Markdown 用途**：
- Git diff 和历史追踪（按需导出）
- 人类快速浏览项目状态（按需导出）
- ❌ 不再用于 LLM 读取（改用 MCP Tools）

**移除的模块**：
- ❌ MvpSync（移除自动同步）
- ❌ TruthSync（移除自动同步）
- ❌ PlanMarkdownExporter（改为按需导出）
- ❌ auto_export 配置项

**设计原则符合性**：
- ✅ P1（状态一致性）：Database 唯一真相源
- ✅ P3（Git 可追踪）：按需导出支持
- ✅ P4（LLM 友好）：通过 MCP Tools 直接读取 Database

---

## ADR-004: Dashboard 主交互界面

**状态**: Active
**决策日期**: 2025-10-15

### 背景与问题

用户希望通过可视化界面查看项目状态（进度条、依赖图、时间线），而非手动打开 Markdown 文件。

### 决策

**Dashboard 作为主要交互界面，Markdown 作为快照视图**

```mermaid
graph TB
    A[用户交互]
    B[Dashboard<br/>Web UI]
    C[SQLite Database]
    D[Markdown 快照<br/>可选]

    A --> B
    B -->|实时查询| C
    C -.->|定期/手动导出| D

    E[LLM Claude]
    E -->|MCP Query Tools| C
    E -->|MCP Resources| D

    style B fill:#90EE90
    style C fill:#e1f5ff
    style D fill:#f0f0f0
```

**Dashboard 核心功能**：
1. 项目概览（里程碑进度条、ADR 清单、关键指标）
2. 计划列表（按里程碑分组、状态筛选）
3. 任务看板（Kanban 视图、依赖关系图）
4. 状态历史（时间线、状态变更记录）
5. 文档导航（01-08.md 文档树）

**技术栈**：
- Frontend: React + TypeScript + shadcn/ui
- Backend: Tauri (桌面应用) 或 Electron
- Database Access: better-sqlite3

### 影响

**Markdown 角色变化**：
- 从"主要交互方式"降级为"可选快照"
- 用户主要通过 Dashboard 查看/修改
- Markdown 仅用于 Git 追踪和 LLM 上下文

**设计原则符合性**：
- ✅ P2（实时查询）：Dashboard 直接查询 Database，无延迟
- ✅ P3（Git 可追踪）：保留 Markdown 导出
- ✅ P5（用户体验）：Dashboard 直观、交互性强

---

## ADR-005: 项目文档索引管理

**状态**: Active
**决策日期**: 2025-10-15

### 背景与问题

**核心需求**：
1. 项目包含多个技术文档（如 01-datastream.md, 02-architecture.md 等）
2. 创建任务时，LLM 需要知道要阅读哪些文档以理解项目背景
3. 创建 ADR 时，LLM 需要知道哪些文档需要更新
4. 文档数量不固定，且层次结构可能达到 3-4 层深度（章节、小节、子小节）

**为什么不使用数据库管理文档**（违反 P5 原则）：
- 项目文档（01-08.md）属于**项目本身**的内容，而非**项目管理数据**
- workflow-mcp 应该管理 Plans/Tasks/ADRs，而非管理项目文档
- 类比：Jira 不会把你的代码文件存到 Jira 数据库里

### 决策

**采用 npm scripts 生成 docs/INDEX.md 索引文件（包含详细章节结构）**

```mermaid
flowchart TB
    A[项目文档<br/>01-08.md, 99-glossary.md] --> B[npm run generate-index]
    B --> C[scripts/generate-index.ts<br/>解析 Markdown headers]
    C --> D[提取 3-4 层级结构<br/># ## ### ####]
    D --> E[生成 docs/INDEX.md<br/>详细目录]

    F[LLM 执行任务] --> G[Read docs/INDEX.md<br/>查看文档结构]
    G --> H[根据任务选择章节<br/>精确到小节级别]
    H --> I[Read docs/02-architecture.md#database-design<br/>定位到具体章节]

    J[创建 ADR] --> K[Read docs/INDEX.md]
    K --> L[识别受影响文档<br/>基于关键词匹配]
    L --> M[Read 相关文档<br/>分析需要修改的章节]

    style E fill:#FFE6E6
    style I fill:#E6FFE6
```

### INDEX.md 示例（详细章节结构）

```markdown
# 项目文档索引

> 本文件由脚本自动生成，请勿手动编辑
> 生成命令：`npm run generate-index`
> 验证命令：`npm run validate-index`

---

## 📖 文档编写逻辑

本项目文档采用**分层架构**：

1. **架构层**（00）：技术选型 + 架构设计
2. **实现层**（01-04）：数据模型、接口、数据流、包结构
3. **使用层**（05）：快速开始

**阅读路径**：
- 新加入项目：必读 00 → 01 → 05
- 后端开发：必读 00 → 01 → 02 → 03
- 前端开发：必读 00 → 02 → 04 → 05

---

## 📚 Table of Contents

- [00 — 架构设计](./00-architect.md)
  - [0.1 技术栈选择](./00-architect.md#01-技术栈选择)
    - [0.1.1 为什么选择 SQLite](./00-architect.md#011-为什么选择-sqlite)
    - [0.1.2 为什么选择 TypeScript](./00-architect.md#012-为什么选择-typescript)
  - [0.2 架构总览](./00-architect.md#02-架构总览)
    - [0.2.1 Database + Markdown 混合架构](./00-architect.md#021-database--markdown-混合架构)
    - [0.2.2 MCP (Model Context Protocol)](./00-architect.md#022-mcp-model-context-protocol)
  - [0.3 设计原则](./00-architect.md#03-设计原则)

- [01 — 数据模型](./01-datamodel.md)
  - [1.1 核心表结构](./01-datamodel.md#11-核心表结构)
    - [1.1.1 plans 表](./01-datamodel.md#111-plans-表)
    - [1.1.2 tasks 表](./01-datamodel.md#112-tasks-表)
    - [1.1.3 adrs 表](./01-datamodel.md#113-adrs-表)
  - [1.2 状态机定义](./01-datamodel.md#12-状态机定义)
    - [Plan 状态机](./01-datamodel.md#plan-状态机)
    - [Task 状态机](./01-datamodel.md#task-状态机)

- [ADR — 架构决策记录](./ADR.md)
  - [1. 设计原则](./ADR.md#1-设计原则design-principles)
    - [P0: 多模块联动能力](./ADR.md#p0-多模块联动能力)
    - [P5: 项目管理边界](./ADR.md#p5-项目管理边界)
  - [ADR-001: Database 作为唯一真相源](./ADR.md#adr-001-database-作为唯一真相源)
  - [ADR-005: 项目文档索引管理](./ADR.md#adr-005-项目文档索引管理)
```

### 实现方案：npm scripts

**package.json**:
```json
{
  "scripts": {
    "generate-index": "tsx scripts/generate-index.ts",
    "validate-index": "tsx scripts/validate-index.ts",
    "postinstall": "npm run generate-index"
  }
}
```

**scripts/generate-index.ts**（核心逻辑）：
1. 扫描 `docs/*.md` 所有文件
2. 解析每个文件的 Markdown headers (`#`, `##`, `###`, `####`)
3. 生成带锚点链接的详细目录结构（3-4 层深度）
4. 添加"文档编写逻辑"说明（帮助 LLM 理解如何选择文档）
5. 写入 `docs/INDEX.md`

**scripts/validate-index.ts**（验证逻辑）：
1. 读取 `docs/INDEX.md`
2. 提取所有链接 (`./xx.md#anchor`)
3. 验证文件存在性
4. 验证锚点存在性（通过解析目标文件的 headers）
5. 报告错误（文件不存在、锚点不存在）

### 工作流程

**初始化项目时**：
```bash
npm install  # 自动触发 postinstall → generate-index
```

**修改文档后**：
```bash
npm run generate-index  # 手动重新生成索引
npm run validate-index  # 验证索引正确性
```

**LLM 创建任务时**：
```
1. LLM: Read('docs/INDEX.md')
2. LLM 看到：
   "后端开发必读：00-architect.md → 01-datamodel.md → 02-interface.md"
3. LLM: Read('docs/01-datamodel.md#111-plans-表')
   → 直接跳转到 plans 表的章节
4. LLM 基于文档内容调用 create-task(...)
```

**LLM 创建 ADR 时**：
```
1. LLM: Read('docs/INDEX.md')
2. LLM 搜索关键词"Database"
   → 找到：ADR.md#adr-001, 00-architect.md#021, 01-datamodel.md
3. LLM: Read 这 3 个文档
4. LLM 分析需要修改的章节
5. LLM 在 ADR 计划中列出受影响文档清单
```

### 影响

**不需要**：
- ❌ `project_documents` 数据库表
- ❌ `register-document` MCP Tool
- ❌ `rebuild-document-index` MCP Tool
- ❌ 专门的文档 Read Tool

**需要**：
- ✅ `scripts/generate-index.ts`（npm script）
- ✅ `scripts/validate-index.ts`（npm script）
- ✅ `docs/INDEX.md`（自动生成，包含详细章节结构）
- ✅ MCP Resources 提供 `docs/INDEX.md`（LLM 通过标准 Read tool 访问）

**设计原则符合性**：
- ✅ P5（项目管理边界）：不通过数据库管理项目文档
- ✅ P4（LLM 友好）：详细的 Markdown 索引，直接定位到章节
- ✅ 简化架构：不引入数据库依赖

---

## 变更日志

- **2025-10-15**: 完全重写 ADR.md，采用简明扼要风格，多用图表
- **2025-10-15**: 新增 ADR-001 到 ADR-005
- **2025-10-15**: 删除废弃的 ADR-000
- **2025-10-15**: 删除所有代码示例（移至 00-core-concepts.md）
