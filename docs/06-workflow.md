# 06 — 工作流与层级关系

> 本文档定义 workflow-mcp 的核心工作流、层级关系、创建策略
> 参考：[ADR.md](./ADR.md), [00-architect.md](./00-architect.md)

---

## 6.0 两种工作模式 ⭐

workflow-mcp 支持两种工作模式，用户可根据项目复杂度和信任程度选择：

### 6.0.1 模式 A：自动执行模式（Auto Mode）

**适用场景**：
- ✅ 简单项目、需求明确
- ✅ 信任 LLM 的决策能力
- ✅ 快速迭代、敏捷开发

**工作流程**：

```mermaid
sequenceDiagram
    participant LLM
    participant Tool as MCP Tool
    participant DB as Database
    participant SM as StatusManager

    LLM->>Tool: createPlan({ plan_id: 'M1-001', ... })
    Tool->>DB: INSERT INTO plans (status='pending')
    DB->>SM: 触发 plan_created 事件
    SM->>SM: 检查前置依赖
    SM->>DB: 自动开始执行（status='pending' 保持）
    SM-->>LLM: { success: true, auto_started: true }

    Note over LLM,DB: 无需审核，直接执行
```

**特点**：
- ✅ **创建即可执行**：Plan/Task 创建后，状态为 `pending`（可开始执行）
- ✅ **自动触发**：前置依赖满足后，自动开始下一个 Plan
- ✅ **快速反馈**：LLM 立即看到执行结果

**配置**：

```json
// config.json
{
  "mode": "auto",
  "auto_settings": {
    "auto_start_plan": true,
    "auto_start_task": true
  }
}
```

---

### 6.0.2 模式 B：审核模式（Review Mode）

**适用场景**：
- ✅ 复杂项目、需要人工把关
- ✅ 多人协作、需要 Code Review
- ✅ 关键决策、需要团队讨论

**工作流程**：

```mermaid
sequenceDiagram
    participant LLM
    participant Tool as MCP Tool
    participant DB as Database
    participant User
    participant SM as StatusManager

    LLM->>Tool: createPlan({ plan_id: 'M1-001', ... })
    Tool->>DB: INSERT INTO plans (status='pending_review')
    DB-->>Tool: { success: true, pending_review: true }
    Tool-->>LLM: 等待用户审核

    Note over User: 用户在 Dashboard 中审核

    User->>Tool: approvePlan({ plan_id: 'M1-001' })
    Tool->>DB: UPDATE plans SET status='pending'
    DB->>SM: 触发 plan_approved 事件
    SM-->>User: Plan 已批准，可以开始执行
```

**特点**：
- ✅ **创建后暂停**：Plan/Task 创建后，状态为 `pending_review`（不可执行）
- ✅ **人工审核**：用户在 Dashboard 查看详情，决定 approve/reject
- ✅ **可修改**：审核时可以修改 Plan/Task 内容
- ✅ **可拒绝**：不合适的 Plan 可以 reject（状态变为 `cancelled`）

**审核流程**：

```
1. LLM 创建 Plan
   → Database: status='pending_review'

2. Dashboard 显示待审核列表
   → 用户查看 Plan 详情（目标、实施步骤、影响范围）

3. 用户决策：
   a) Approve → status='pending' (可执行)
   b) Reject → status='cancelled' (废弃)
   c) Request Changes → LLM 修改后重新提交
```

**配置**：

```json
// config.json
{
  "mode": "review",
  "review_settings": {
    "require_plan_approval": true,
    "require_task_approval": false,    // Task 可以自动创建
    "require_adr_plan_approval": true  // ADR Plan 必须审核
  }
}
```

---

### 6.0.3 混合模式（Hybrid Mode）

**推荐配置**：

```json
{
  "mode": "hybrid",
  "hybrid_settings": {
    "require_plan_approval": true,     // Plan 需要审核
    "require_task_approval": false,    // Task 自动创建
    "require_adr_plan_approval": true, // ADR Plan 必须审核
    "auto_start_after_approval": true  // 审核通过后自动开始
  }
}
```

**适用场景**：
- Plan 创建需要审核（战略层决策）
- Task 创建自动执行（战术层执行）
- ADR Plan 必须审核（架构变更重大）

---

### 6.0.4 状态机补充（支持审核）

**Plan 状态机（补充 pending_review 状态）**：

```mermaid
stateDiagram-v2
    [*] --> pending_review: 审核模式
    [*] --> pending: 自动模式

    pending_review --> pending: approve
    pending_review --> cancelled: reject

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

**数据库字段补充**：

```sql
-- plans 表新增字段
ALTER TABLE plans ADD COLUMN approval_status TEXT DEFAULT NULL;
-- 'pending_review' | 'approved' | 'rejected' | NULL (自动模式)

ALTER TABLE plans ADD COLUMN approved_by TEXT DEFAULT NULL;
ALTER TABLE plans ADD COLUMN approved_at TEXT DEFAULT NULL;
ALTER TABLE plans ADD COLUMN rejection_reason TEXT DEFAULT NULL;
```

---

### 6.0.5 MCP Tools 补充

**审核相关 Tools**：

```typescript
// 批准 Plan
{
  name: 'approve-plan',
  description: '批准待审核的计划',
  inputSchema: {
    plan_id: string,
    comment?: string
  }
}

// 拒绝 Plan
{
  name: 'reject-plan',
  description: '拒绝待审核的计划',
  inputSchema: {
    plan_id: string,
    reason: string
  }
}

// 查询待审核列表
{
  name: 'list-pending-reviews',
  description: '列出所有待审核的 Plans/Tasks',
  inputSchema: {
    type?: 'plan' | 'task' | 'adr-plan'
  }
}
```

---

## 6.1 核心概念层级

```mermaid
graph TB
    A[MVP.md<br/>产品愿景]
    B1[Milestone M1<br/>基础设施]
    B2[Milestone M2<br/>核心功能]
    B3[Milestone M3<br/>集成测试]

    C1[功能清单 1<br/>数据库设计]
    C2[功能清单 2<br/>MCP Server]
    C3[功能清单 3<br/>StatusManager]

    D1[Regular Plan M1-001<br/>数据库 Schema 设计]
    D2[Regular Plan M1-002<br/>MCP Server 框架]

    E1[Task T001<br/>设计 plans 表]
    E2[Task T002<br/>设计 tasks 表]
    E3[Task T003<br/>设计 adrs 表]

    A --> B1
    A --> B2
    A --> B3

    B1 --> C1
    B1 --> C2
    B1 --> C3

    C1 --> D1
    C2 --> D2

    D1 --> E1
    D1 --> E2
    D1 --> E3

    style A fill:#FFD700
    style B1 fill:#87CEEB
    style D1 fill:#90EE90
    style E1 fill:#FFE4B5
```

### 层级关系说明

| 层级 | 名称 | 粒度 | 存储位置 | 说明 |
|-----|------|------|---------|------|
| **Level 0** | MVP | 整个产品 | `MVP.md` | 产品愿景、所有 Milestones |
| **Level 1** | Milestone | 大版本 | `MVP.md` 章节 | M1/M2/M3/M4，每个包含功能清单 |
| **Level 2** | 功能清单项 | 单个功能 | `MVP.md` 列表项 | Milestone 的待完成功能 |
| **Level 3** | Regular Plan | 3-7 天 | `.agent-context/plan/` | 执行某个功能的具体计划 |
| **Level 4** | Task | 0.5-2 天 | `.agent-context/tasks/` | Plan 拆分的可执行任务 |

---

## 6.2 完整工作流程

### 6.2.1 阶段 0：MVP 初始化（纯功能清单）

**时机**：项目启动时

**操作**：调用 `create-mvp` MCP Tool，一次性创建所有 Milestones 和功能清单

**特点**：
- ✅ 只有功能清单（milestone_functionalities），**没有任何 Plans**
- ✅ 每个 Milestone 列出 3-10 个待完成功能
- ✅ 不规划具体实施细节（避免过度设计）
- ✅ 所有功能存储在数据库（plan_id = NULL）

**MCP Tool 调用**：

```typescript
await createMvp({
  title: 'workflow-mcp MVP',
  description: '项目管理 MCP 服务器',
  milestones: [
    {
      milestone: 'M1',
      title: '基础设施',
      description: '搭建数据库、MCP Server、状态机基础',
      target_date: '2025-11-01',
      functionalities: [
        { title: '数据库 Schema 设计（plans, tasks, adrs 表）', sequence: 1 },
        { title: 'MCP Server 基础框架（Tools, Resources, Query Tools）', sequence: 2 },
        { title: 'StatusManager 状态机（状态转换、事件触发）', sequence: 3 }
      ]
    },
    {
      milestone: 'M2',
      title: '核心功能',
      description: '实现完整的项目管理功能',
      target_date: '2025-12-01',
      functionalities: [
        { title: 'Plan CRUD Tools 实现', sequence: 1 },
        { title: 'Task CRUD Tools 实现', sequence: 2 },
        { title: '按需导出机制实现', sequence: 3 },
        { title: 'Dashboard 基础页面', sequence: 4 }
      ]
    },
    {
      milestone: 'M3',
      title: '集成与优化',
      target_date: '2026-01-01',
      functionalities: [
        { title: '端到端测试', sequence: 1 },
        { title: '性能优化', sequence: 2 },
        { title: '文档完善', sequence: 3 }
      ]
    },
    {
      milestone: 'M4',
      title: '发布准备',
      target_date: '2026-02-01',
      functionalities: [
        { title: '打包与部署', sequence: 1 },
        { title: '用户手册', sequence: 2 }
      ]
    }
  ]
});

// 输出：
// {
//   success: true,
//   mvp_id: 'mvp-1729123456',
//   milestones_created: 4,
//   functionalities_created: 12,
//   message: '成功创建 MVP，包含 4 个里程碑和 12 个功能清单'
// }
```

**通过 `read-mvp` 查看生成的 Markdown**：

```markdown
# MVP — 项目里程碑

## M1: 基础设施

**目标**：搭建数据库、MCP Server、状态机基础
**目标日期**: 2025-11-01
**进度**: 0% (0/3 计划完成)

### 功能清单

- [ ] 数据库 Schema 设计（plans, tasks, adrs 表）
- [ ] MCP Server 基础框架（Tools, Resources, Query Tools）
- [ ] StatusManager 状态机（状态转换、事件触发）

### 关联 Plans

（暂无）

---

## M2: 核心功能

**目标**：实现完整的项目管理功能
**目标日期**: 2025-12-01
**进度**: 0% (0/4 计划完成)

### 功能清单

- [ ] Plan CRUD Tools 实现
- [ ] Task CRUD Tools 实现
- [ ] 按需导出机制实现
- [ ] Dashboard 基础页面

### 关联 Plans

（暂无）
```

---

### 6.2.2 阶段 1：确认 MVP，创建 M1 的第一个 Plan

**时机**：MVP.md 确认无误后

**操作**：
1. LLM 读取 `MVP.md`
2. 读取 M1 功能清单的第一项
3. 读取必读文档（`docs/INDEX.md` → 相关技术文档）
4. 创建 `M1-001` Plan

**Plan 必须包含的内容**：

```markdown
# M1-001: 数据库 Schema 设计

> 创建日期：2025-10-15
> 里程碑：M1
> 状态：pending

## 1. 目标

完成 SQLite Schema 设计和初始化（plans, tasks, adrs, status_history 表）

## 2. 必读文档 ⭐

**必须先阅读**：
- [01-datamodel.md](../../../docs/01-datamodel.md) — 完整的数据库设计
  - 重点：1.1 核心表结构
- [ADR.md](../../../docs/ADR.md#adr-001) — Database 作为唯一真相源

**可选阅读**：
- [00-architect.md](../../../docs/00-architect.md#021-为什么选择-sqlite)

## 3. 前置 Plan

- 无（这是 M1 的第一个 Plan）

## 4. 后续 Plan（预期）

- M1-002: MCP Server 基础框架（需要等待本 Plan 完成）

## 5. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 01-datamodel.md 的设计
WHEN 执行 schema.sql 初始化脚本
THEN 数据库包含 plans, tasks, adrs, status_history 表，且索引已创建
```

## 6. 实施步骤

1. 创建 `packages/mcp-server/src/db/schema.sql`
2. 创建 `packages/mcp-server/src/db/init.ts`
3. 编写单元测试
4. 执行初始化脚本

## 7. 影响范围

**会创建的文件**：
- `packages/mcp-server/src/db/schema.sql`
- `packages/mcp-server/src/db/init.ts`
- `packages/mcp-server/src/db/index.ts`

## 8. 测试计划

- [ ] 表结构正确性测试
- [ ] 索引创建测试
- [ ] 外键约束测试
```

**此时 MVP.md 更新**：

```markdown
## M1: 基础设施

**进度**: 0% (0/3)

**功能清单**：
- [🔄] 数据库 Schema 设计
- [ ] MCP Server 基础框架
- [ ] StatusManager 状态机

**关联 Plans**:
- 🔄 M1-001: 数据库 Schema 设计（2025-10-15 创建）
```

---

### 6.2.3 阶段 2：M1-001 完成，创建 M1-002

**时机**：M1-001 状态变为 `completed`

**自动触发**：
1. Database: `UPDATE plans SET status='completed' WHERE id='M1-001'`
2. StatusManager: 检测到 M1-001 完成
3. MvpSync: 更新 MVP.md（M1 进度 33% → 功能清单项标记 ✅）

**手动操作**：
- LLM 创建下一个 Plan `M1-002`

**M1-002 Plan 内容**：

```markdown
# M1-002: MCP Server 基础框架

## 1. 目标

搭建 MCP Server 基础框架（Tools, Resources, Query Tools 注册机制）

## 2. 必读文档 ⭐

**必须先阅读**：
- [02-interface.md](../../../docs/02-interface.md) — MCP 接口设计
- [04-packages.md](../../../docs/04-packages.md) — 包结构

## 3. 前置 Plan

- [✅ M1-001: 数据库 Schema 设计](./2025-10-15-M1-001-database-schema.md)

## 4. 后续 Plan（预期）

- M1-003: StatusManager 状态机（依赖本 Plan）

## 5. 验收标准

```
GIVEN MCP SDK 已安装
WHEN 启动 MCP Server
THEN 可以通过 Claude Desktop 连接，且可以列出已注册的 Tools/Resources
```

## 6. 实施步骤

1. 创建 `packages/mcp-server/src/index.ts`
2. 注册示例 Tool（如 `ping`）
3. 注册示例 Resource（如 `template://plan`）
4. 配置 Claude Desktop
5. 测试连接
```

**此时 MVP.md 更新**：

```markdown
## M1: 基础设施

**进度**: 33% (1/3)

**功能清单**：
- [✅] 数据库 Schema 设计
- [🔄] MCP Server 基础框架
- [ ] StatusManager 状态机

**关联 Plans**:
- ✅ M1-001: 数据库 Schema 设计（2025-10-15 完成）
- 🔄 M1-002: MCP Server 基础框架（2025-10-16 创建）
```

---

### 6.2.4 阶段 3：M1 完成，开始创建 M2 Plans

**时机**：M1 所有功能清单项完成（进度 100%）

**操作**：
1. MvpSync 自动更新 M1 状态为 ✅
2. LLM 读取 M2 功能清单
3. 创建 M2 的第一个 Plan

**关键原则**：
- ✅ **按 Milestone 顺序创建 Plans**（M1 完成后才创建 M2 Plans）
- ✅ **避免过度规划**（不要一次性创建所有 Milestones 的 Plans）
- ✅ **需求会变化**（M1 执行过程中可能影响 M2 的设计）

---

## 6.3 ADR 驱动的全局影响

### 6.3.1 ADR Plan 创建时机

**触发条件**：
- 发现架构问题需要全局调整
- 需要引入新技术/框架
- 需要统一架构标准

**示例**：
```
正在执行 M2-003 时，发现当前的 Sync Layer 设计有性能问题
→ 创建 ADR-010: 异步导出机制
→ 创建 ADR Plan: 2025-10-20-ADR-010-async-export.md
```

---

### 6.3.2 影响分析机制

**ADR Plan 创建后，必须执行影响分析**：

```mermaid
flowchart TB
    A[创建 ADR-010] --> B[创建 ADR Plan]
    B --> C{影响分析}

    C --> D[MVP 受影响?]
    D -->|是| D1[调整 Milestone 功能清单<br/>或新增 Milestone]
    D -->|否| E

    C --> E[Regular Plans 受影响?]
    E --> E1{冲突程度?}
    E1 -->|完全冲突| E2[❌ 废弃 Plan<br/>移到 .agent-context/archive/plans/]
    E1 -->|部分影响| E3[✏️ 修改 Plan<br/>添加 ADR 引用]
    E1 -->|需等待| E4[⏸️ 暂停 Plan<br/>Database: blocked_by_adr='ADR-010']

    C --> F[Tasks 受影响?]
    F --> F1{冲突程度?}
    F1 -->|完全冲突| F2[❌ 废弃 Task<br/>移到 .agent-context/archive/tasks/]
    F1 -->|部分影响| F3[✏️ 修改 Task]

    E2 --> G[执行 ADR Plan]
    E3 --> G
    E4 --> G
    F2 --> G
    F3 --> G

    G --> H[ADR Plan 完成]
    H --> I[恢复被暂停的 Plans/Tasks<br/>Database: blocked_by_adr=NULL]
```

---

### 6.3.3 Regular Plans 处理策略

#### 策略 1：废弃 Plan ❌

**条件**：Plan 与新架构完全冲突

**操作**：
```sql
-- 1. 更新数据库
UPDATE plans
SET status='cancelled',
    cancelled_reason='与 ADR-010 冲突：旧 Sync Layer 设计已废弃',
    cancelled_at='2025-10-20T10:00:00Z'
WHERE id='M2-003';

-- 2. 导出 Markdown（按需）
-- 导出到 .agent-context/archive/plans/2025-10-20-M2-003-old-sync-layer.md

-- 3. 更新 MVP.md
-- M2-003 从关联 Plans 列表移除
```

#### 策略 2：修改 Plan ✏️

**条件**：Plan 部分受影响，可以通过调整适应新架构

**操作**：
```sql
-- 1. 更新数据库
UPDATE plans
SET updated_at='2025-10-20T10:00:00Z'
WHERE id='M2-002';

-- 2. 修改 Plan Markdown（按需导出时体现）
-- 在 "必读文档" 章节添加：
-- - [ADR.md](../../../docs/ADR.md#adr-010) — 异步导出机制

-- 在 "实施步骤" 章节添加注意事项：
-- ⚠️ 注意：需遵循 ADR-010 的异步导出设计
```

#### 策略 3：暂停 Plan ⏸️

**条件**：Plan 需要等待 ADR Plan 完成后才能继续

**操作**：
```sql
-- 1. 更新数据库
UPDATE plans
SET status='blocked',
    blocked_by_adr='ADR-010',
    blocked_at='2025-10-20T10:00:00Z'
WHERE id='M2-004';

-- 2. ADR Plan 完成后自动恢复
-- StatusManager 检测到 ADR Plan 完成
UPDATE plans
SET status='pending',
    blocked_by_adr=NULL,
    blocked_at=NULL
WHERE blocked_by_adr='ADR-010';
```

---

### 6.3.4 Tasks 处理策略

**与 Plans 类似**：

| 策略 | 条件 | Database 操作 | 文件操作 |
|-----|------|--------------|---------|
| ❌ 废弃 | 与新架构冲突 | `status='cancelled'` | 导出到 `archive/tasks/` |
| ✏️ 修改 | 部分受影响 | `updated_at` 更新 | 按需导出时体现修改 |

---

## 6.4 状态传播机制

### 6.4.1 Task 完成 → Plan 进度更新

```mermaid
sequenceDiagram
    participant User
    participant Tool as MCP Tool
    participant DB as Database
    participant SM as StatusManager
    participant Sync as MvpSync

    User->>Tool: updateTaskStatus('T003', 'completed')
    Tool->>SM: 调用状态管理器
    SM->>DB: UPDATE tasks SET status='completed'
    SM->>DB: 查询 Plan 进度
    DB->>SM: M1-001: 3/3 tasks completed
    SM->>DB: UPDATE plans SET status='completed'
    SM->>Sync: 触发 MVP 同步
    Sync->>DB: 查询 M1 进度
    DB->>Sync: M1: 1/3 plans completed (33%)
    Sync->>Sync: 更新 MVP.md (按需导出)
```

**Database 自动计算 Plan 进度**：

```sql
-- 自动重算 Plan 进度（StatusManager 调用）
WITH task_stats AS (
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
  FROM tasks
  WHERE plan_id = 'M1-001'
)
UPDATE plans
SET
  progress_percentage = (SELECT completed * 100 / total FROM task_stats),
  status = CASE
    WHEN (SELECT completed FROM task_stats) = (SELECT total FROM task_stats)
    THEN 'completed'
    ELSE status
  END
WHERE id = 'M1-001';
```

---

### 6.4.2 Plan 完成 → Milestone 进度更新

```sql
-- 自动重算 Milestone 进度（MvpSync 调用）
WITH plan_stats AS (
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
  FROM plans
  WHERE milestone = 'M1'
)
SELECT
  (completed * 100 / total) as percentage,
  completed,
  total
FROM plan_stats;

-- MvpSync 使用此数据更新 MVP.md（按需导出）
```

---

### 6.4.3 ADR Plan 完成 → 恢复被暂停的 Plans

```sql
-- ADR Plan 完成时，StatusManager 自动恢复被阻塞的 Plans
UPDATE plans
SET
  status = 'pending',
  blocked_by_adr = NULL,
  blocked_at = NULL
WHERE blocked_by_adr = 'ADR-010';
```

---

## 6.5 数据库设计补充

### 6.5.1 plans 表（补充字段）

```sql
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  milestone TEXT NOT NULL,
  status TEXT NOT NULL,
  goal TEXT,
  priority INTEGER,

  -- 新增：进度追踪
  progress_percentage INTEGER DEFAULT 0,

  -- 新增：前置 Plan 依赖
  depends_on_plan_id TEXT,
  FOREIGN KEY (depends_on_plan_id) REFERENCES plans(id),

  -- 新增：ADR 阻塞标记
  blocked_by_adr TEXT,
  blocked_at TEXT,

  -- 新增：取消原因
  cancelled_reason TEXT,
  cancelled_at TEXT,

  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 索引优化
CREATE INDEX idx_plans_milestone_status ON plans(milestone, status);
CREATE INDEX idx_plans_depends_on ON plans(depends_on_plan_id);
CREATE INDEX idx_plans_blocked_by_adr ON plans(blocked_by_adr);
```

---

### 6.5.2 plan_adr_impacts 表（ADR 影响记录）

```sql
CREATE TABLE plan_adr_impacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id TEXT NOT NULL,
  adr_number TEXT NOT NULL,
  impact_type TEXT NOT NULL,  -- 'cancelled' | 'modified' | 'blocked'
  impact_reason TEXT,
  created_at TEXT NOT NULL,

  FOREIGN KEY (plan_id) REFERENCES plans(id),
  FOREIGN KEY (adr_number) REFERENCES adrs(adr_number)
);

-- 索引优化
CREATE INDEX idx_plan_adr_impacts_plan ON plan_adr_impacts(plan_id);
CREATE INDEX idx_plan_adr_impacts_adr ON plan_adr_impacts(adr_number);
```

---

## 6.6 导出策略（按需导出）⭐

**核心原则**：
- ✅ **Database 为主**：所有状态存储在 SQLite
- ✅ **按需导出**：用户明确要求时才导出 Markdown
- ✅ **统一位置**：导出到 `.agent-context/`

### 6.6.1 导出目录结构

```
.agent-context/
├── plan/
│   ├── todo/              # 进行中的 Plans（按需导出）
│   ├── done/              # 已完成的 Plans（按需导出）
│   └── archive/           # 已废弃的 Plans（按需导出）
├── tasks/
│   ├── todo/              # 进行中的 Tasks（按需导出）
│   ├── done/              # 已完成的 Tasks（按需导出）
│   └── archive/           # 已废弃的 Tasks（按需导出）
└── truth/
    ├── todo/              # ADR Plans（按需导出）
    └── done/              # 已完成的 ADR Plans（按需导出）
```

### 6.6.2 导出触发方式

**手动触发（MCP Tool）**

```typescript
// LLM 调用 MCP Tool
await exportPlans({
  milestone: 'M1',
  status: 'completed'
});

// → 导出所有 M1 已完成的 Plans 到 .agent-context/plan/done/

// 导出单个 Plan
await exportPlan({
  plan_id: 'M1-001'
});

// 导出所有 Tasks
await exportTasks({
  plan_id: 'M1-001',
  status: 'completed'
});
```

**特点**：
- ✅ **按需导出**：用户明确要求时才导出
- ✅ **灵活过滤**：可按 milestone、status、plan_id 过滤
- ✅ **统一位置**：导出到 `.agent-context/` 对应目录

### 6.6.3 导出内容格式

**导出 Plan Markdown**：

```markdown
# M1-001: 数据库 Schema 设计

> 导出时间：2025-10-20 10:30:00
> Database 状态：completed
> 完成时间：2025-10-16 15:20:00

## 1. 目标

完成 SQLite Schema 设计和初始化

## 2. 必读文档

- [01-datamodel.md](../../../docs/01-datamodel.md)

## 3. 前置 Plan

- 无

## 4. 执行历史

| 时间 | 事件 | 说明 |
|------|------|------|
| 2025-10-15 10:00 | 创建 | 创建计划 |
| 2025-10-15 14:00 | 开始执行 | status: pending → in_progress |
| 2025-10-16 15:20 | 完成 | status: in_progress → completed |

## 5. 关联 Tasks

- ✅ T001: 设计 plans 表（2025-10-16 完成）
- ✅ T002: 设计 tasks 表（2025-10-16 完成）
- ✅ T003: 设计 adrs 表（2025-10-16 完成）
```

---

## 6.7 最佳实践

### ✅ 推荐做法

1. **MVP 先行**：先创建完整的 MVP.md，确认功能边界
2. **按 Milestone 创建**：M1 完成后再创建 M2 Plans（避免过度规划）
3. **必读文档明确**：每个 Plan 必须列出必读文档
4. **前置 Plan 清晰**：明确标记依赖关系
5. **影响分析全面**：ADR 变更时，全面评估影响范围
6. **按需导出**：不需要实时导出 Markdown，需要时再导出

### ❌ 避免做法

1. **过度规划**：一次性创建所有 Milestones 的 Plans
2. **忽略依赖**：不标记前置 Plan，导致执行顺序混乱
3. **跳过文档**：不阅读必读文档就开始执行
4. **忽略 ADR 影响**：ADR 变更后不审查现有 Plans
5. **实时导出**：每次状态变更都导出 Markdown（性能浪费）

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [00-architect.md](./00-architect.md) — 架构设计
- [01-datamodel.md](./01-datamodel.md) — 数据模型
- [02-interface.md](./02-interface.md) — MCP 接口
