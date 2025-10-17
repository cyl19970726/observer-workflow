# 01 — 数据模型

> 本文档定义 workflow-mcp 的数据库 schema、状态机、ER 关系
> 参考：[ADR.md](./ADR.md) ADR-001, ADR-002

---

## 1.1 核心表结构

### 1.1.0 mvps 表

```sql
CREATE TABLE mvps (
  id TEXT PRIMARY KEY,                  -- 自动生成 'mvp-<timestamp>'
  title TEXT NOT NULL,                  -- '项目里程碑'
  description TEXT,                     -- 项目描述
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

**说明**：
- 通常一个项目只有一个 MVP 记录（在初始化时创建）
- 作为所有 Milestones 的容器

### 1.1.0.1 milestones 表

```sql
CREATE TABLE milestones (
  milestone TEXT PRIMARY KEY,           -- 'M1' | 'M2' | 'M3' | 'M4'
  mvp_id TEXT NOT NULL,
  title TEXT NOT NULL,                  -- '基础设施'
  description TEXT,                     -- 里程碑描述
  target_date TEXT,                     -- 目标完成日期 'YYYY-MM-DD'

  -- 进度追踪
  total_plans INTEGER DEFAULT 0,        -- 总计划数（自动统计）
  completed_plans INTEGER DEFAULT 0,    -- 已完成计划数（自动统计）
  progress_percentage INTEGER DEFAULT 0,-- 进度百分比 0-100（自动计算）

  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (mvp_id) REFERENCES mvps(id)
);
```

**说明**：
- `milestone`：里程碑标识（M1/M2/M3/M4）
- `mvp_id`：所属 MVP（外键）
- `total_plans`, `completed_plans`, `progress_percentage`：自动统计和计算
- 当某 Milestone 下的所有 Plans 完成时，`progress_percentage = 100`

### 1.1.0.2 milestone_functionalities 表

```sql
CREATE TABLE milestone_functionalities (
  id TEXT PRIMARY KEY,                  -- 'M1-F001', 'M2-F002'
  milestone TEXT NOT NULL,
  title TEXT NOT NULL,                  -- '实现 MCP Server 基础架构'
  description TEXT,                     -- 功能描述
  sequence INTEGER,                     -- 显示顺序

  -- 关联的 Plan（可选）
  plan_id TEXT,                         -- NULL = 未创建计划，非 NULL = 已创建计划
  FOREIGN KEY (plan_id) REFERENCES plans(id),

  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (milestone) REFERENCES milestones(milestone)
);
```

**说明**：
- **功能清单（Functionality List）**：Milestone 的待实现功能列表
- **生命周期**：
  1. **Phase 0（MVP 初始化）**：创建 Milestone 时添加功能清单（plan_id = NULL）
  2. **Phase 1+（开始执行）**：为某个功能创建 Plan 时，设置 `plan_id`
- **与 Plan 的关系**：
  - 一对一：一个功能对应一个 Plan（常见）
  - 一对多：一个功能拆分成多个 Plans（复杂功能）
  - 通过 `plan_id` 字段关联
- **用途**：
  - LLM 读取 MVP 时看到所有待实现的功能
  - 创建 Plan 时从功能清单中选择
  - 跟踪哪些功能还没有计划

### 1.1.1 plans 表

```sql
CREATE TABLE plans (
  id TEXT PRIMARY KEY,              -- 'M2-001'
  title TEXT NOT NULL,
  milestone TEXT NOT NULL,          -- 'M1' | 'M2' | 'M3' | 'M4'
  status TEXT NOT NULL,             -- 'pending' | 'in_progress' | 'paused' | 'completed' | 'cancelled'
  goal TEXT,
  priority INTEGER,                 -- 0-4

  -- 进度追踪
  progress_percentage INTEGER DEFAULT 0,

  -- 前置 Plan 依赖
  depends_on_plan_id TEXT,
  FOREIGN KEY (depends_on_plan_id) REFERENCES plans(id),

  -- 里程碑关联
  FOREIGN KEY (milestone) REFERENCES milestones(milestone),

  -- ADR 阻塞标记
  blocked_by_adr TEXT,
  blocked_at TEXT,

  -- 取消原因
  cancelled_reason TEXT,
  cancelled_at TEXT,

  -- 审核模式字段
  approval_status TEXT DEFAULT NULL,  -- 'pending_review' | 'approved' | 'rejected' | NULL (自动模式)
  approved_by TEXT,
  approved_at TEXT,
  rejection_reason TEXT,

  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

**说明**：
- `id`：计划唯一标识符（格式：`M<X>-<序号>`）
- `milestone`：所属里程碑（M1/M2/M3/M4）
- `status`：当前状态（见状态机定义）
- `priority`：优先级（0 最高，4 最低）
- `progress_percentage`：进度百分比（根据 tasks 自动计算）
- `depends_on_plan_id`：前置 Plan（如 M1-002 依赖 M1-001）
- `blocked_by_adr`：被哪个 ADR 阻塞（如 'ADR-010'）
- `cancelled_reason`：取消原因（如果 status='cancelled'）
- `approval_status`：审核状态（仅审核模式使用）
- `approved_by`：审核人
- `rejection_reason`：拒绝原因

### 1.1.2 tasks 表

```sql
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,              -- 'T001'
  plan_id TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,             -- 'pending' | 'in_progress' | 'blocked' | 'completed'
  description TEXT,
  sequence INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (plan_id) REFERENCES plans(id)
);
```

**说明**：
- `id`：任务唯一标识符（格式：`T<序号>`）
- `plan_id`：所属计划（外键）
- `status`：当前状态（见状态机定义）
- `sequence`：任务执行顺序

### 1.1.3 task_dependencies 表

```sql
CREATE TABLE task_dependencies (
  task_id TEXT NOT NULL,
  depends_on_task_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (task_id, depends_on_task_id),
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id)
);
```

**说明**：
- 记录任务间依赖关系（T003 依赖 T002）
- 支持循环依赖检测

### 1.1.4 adrs 表

```sql
CREATE TABLE adrs (
  adr_number TEXT PRIMARY KEY,      -- 'ADR-001'
  title TEXT NOT NULL,
  status TEXT NOT NULL,             -- 'active' | 'superseded' | 'deprecated'
  decision_date TEXT NOT NULL,
  content TEXT,
  supersedes TEXT,
  superseded_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

**说明**：
- `adr_number`：ADR 编号（格式：`ADR-<序号>`）
- `status`：ADR 状态（活跃/已被替代/已废弃）
- `supersedes`：替代的旧 ADR 编号
- `superseded_by`：被哪个新 ADR 替代

### 1.1.5 status_history 表

```sql
CREATE TABLE status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,        -- 'plan' | 'task' | 'adr'
  entity_id TEXT NOT NULL,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  reason TEXT,
  changed_by TEXT,
  changed_at TEXT NOT NULL
);
```

**说明**：
- 审计追踪（所有状态变更都有记录）
- 支持回溯分析（为什么任务被阻塞？）

### 1.1.6 plan_adr_impacts 表

```sql
CREATE TABLE plan_adr_impacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id TEXT NOT NULL,
  adr_number TEXT NOT NULL,
  impact_type TEXT NOT NULL,        -- 'cancelled' | 'modified' | 'blocked'
  impact_reason TEXT,
  created_at TEXT NOT NULL,

  FOREIGN KEY (plan_id) REFERENCES plans(id),
  FOREIGN KEY (adr_number) REFERENCES adrs(adr_number)
);
```

**说明**：
- 记录 ADR 对 Plans 的影响
- `impact_type`：
  - `cancelled`：Plan 被废弃
  - `modified`：Plan 需要修改
  - `blocked`：Plan 暂停，等待 ADR Plan 完成

---

## 1.2 状态机定义

### Plan 状态机

**自动模式**：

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

**审核模式**（补充 pending_review 状态）：

```mermaid
stateDiagram-v2
    [*] --> pending_review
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

**状态转换规则**：

| 当前状态 | 允许转换到 | 触发条件 |
|---------|-----------|---------|
| `pending` | `in_progress` | 开始执行计划 |
| `pending` | `cancelled` | 取消计划 |
| `in_progress` | `paused` | 暂停计划 |
| `in_progress` | `completed` | 所有任务完成 |
| `in_progress` | `cancelled` | 取消计划 |
| `paused` | `in_progress` | 恢复计划 |
| `paused` | `cancelled` | 取消计划 |
| `completed` | - | 终态（不可转换） |
| `cancelled` | - | 终态（不可转换） |

### Task 状态机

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

**状态转换规则**：

| 当前状态 | 允许转换到 | 触发条件 |
|---------|-----------|---------|
| `pending` | `in_progress` | 开始执行任务 |
| `pending` | `blocked` | 依赖未满足 |
| `in_progress` | `completed` | 任务完成 |
| `in_progress` | `blocked` | 发现依赖 |
| `blocked` | `pending` | 依赖任务完成 |
| `blocked` | `in_progress` | 依赖任务完成（继续执行） |
| `completed` | - | 终态（不可转换） |

---

## 1.3 ER 关系图

```mermaid
erDiagram
    mvps ||--o{ milestones : "1:N"
    milestones ||--o{ milestone_functionalities : "1:N"
    milestones ||--o{ plans : "1:N"
    milestone_functionalities ||--o| plans : "1:1 (可选)"
    plans ||--o{ tasks : "1:N"
    tasks ||--o{ task_dependencies : "1:N 依赖"
    tasks ||--o{ task_dependencies : "1:N 被依赖"
    plans ||--o{ status_history : "1:N"
    tasks ||--o{ status_history : "1:N"
    adrs ||--o{ status_history : "1:N"
    plans ||--o{ plan_adr_impacts : "1:N"
    adrs ||--o{ plan_adr_impacts : "1:N"

    mvps {
        TEXT id PK
        TEXT title
        TEXT description
    }

    milestones {
        TEXT milestone PK
        TEXT mvp_id FK
        TEXT title
        TEXT description
        TEXT target_date
        INTEGER total_plans
        INTEGER completed_plans
        INTEGER progress_percentage
    }

    milestone_functionalities {
        TEXT id PK
        TEXT milestone FK
        TEXT title
        TEXT description
        INTEGER sequence
        TEXT plan_id FK
    }

    plans {
        TEXT id PK
        TEXT title
        TEXT milestone FK
        TEXT status
        TEXT goal
        INTEGER priority
        INTEGER progress_percentage
    }

    tasks {
        TEXT id PK
        TEXT plan_id FK
        TEXT title
        TEXT status
        TEXT description
        INTEGER sequence
    }

    task_dependencies {
        TEXT task_id FK
        TEXT depends_on_task_id FK
    }

    adrs {
        TEXT adr_number PK
        TEXT title
        TEXT status
        TEXT decision_date
        TEXT content
    }

    status_history {
        INTEGER id PK
        TEXT entity_type
        TEXT entity_id
        TEXT old_status
        TEXT new_status
        TEXT reason
    }

    plan_adr_impacts {
        INTEGER id PK
        TEXT plan_id FK
        TEXT adr_number FK
        TEXT impact_type
        TEXT impact_reason
    }
```

---

## 1.4 索引优化

```sql
-- 加速里程碑查询（按 MVP）
CREATE INDEX idx_milestones_mvp_id ON milestones(mvp_id);

-- 加速计划查询（按里程碑、状态）
CREATE INDEX idx_plans_milestone_status ON plans(milestone, status);

-- 加速计划依赖查询
CREATE INDEX idx_plans_depends_on ON plans(depends_on_plan_id);

-- 加速 ADR 阻塞查询
CREATE INDEX idx_plans_blocked_by_adr ON plans(blocked_by_adr);

-- 加速任务查询（按计划、状态）
CREATE INDEX idx_tasks_plan_status ON tasks(plan_id, status);

-- 加速依赖查询（查找依赖某任务的所有任务）
CREATE INDEX idx_task_deps_depends_on ON task_dependencies(depends_on_task_id);

-- 加速历史查询（按实体类型、实体 ID、时间）
CREATE INDEX idx_status_history_entity ON status_history(entity_type, entity_id, changed_at);

-- 加速 ADR 影响查询
CREATE INDEX idx_plan_adr_impacts_plan ON plan_adr_impacts(plan_id);
CREATE INDEX idx_plan_adr_impacts_adr ON plan_adr_impacts(adr_number);
```

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [00-architect.md](./00-architect.md) — 架构设计
- [02-interface.md](./02-interface.md) — MCP 接口
