# 02 — MCP 接口

> 本文档定义 workflow-mcp 的 MCP Tools、Resources、Query Tools
> 参考：[ADR.md](./ADR.md) ADR-004

---

## 2.1 MCP Tools（写操作）

### 2.1.0 MVP & Milestone 管理

#### create-mvp

创建新 MVP（项目初始化时调用一次，包含所有 Milestones 和功能清单）

**输入**：
```typescript
{
  title: string;           // 'workflow-mcp MVP'
  description?: string;    // 项目描述
  milestones: Array<{
    milestone: string;     // 'M1' | 'M2' | 'M3' | 'M4'
    title: string;         // '基础设施'
    description?: string;  // 里程碑描述
    target_date?: string;  // '2025-11-01'
    functionalities: Array<{
      title: string;       // '实现 SQLite schema'
      description?: string;
      sequence?: number;
    }>;
  }>;
}
```

**输出**：
```typescript
{
  success: boolean;
  mvp_id: string;          // 自动生成
  milestones_created: number;        // 创建的里程碑数量
  functionalities_created: number;   // 创建的功能清单数量
  message: string;
}
```

**执行逻辑**：
1. 创建 MVP 记录
2. 批量创建所有 Milestones
3. 批量创建所有 Functionalities（plan_id = NULL）
4. 返回创建结果

**示例**：
```typescript
await createMvp({
  title: 'workflow-mcp MVP',
  description: '项目管理 MCP 服务器',
  milestones: [
    {
      milestone: 'M1',
      title: '基础设施',
      target_date: '2025-11-01',
      functionalities: [
        { title: '实现 SQLite schema', sequence: 1 },
        { title: '实现 StatusManager', sequence: 2 },
        { title: '实现 MCP Tools', sequence: 3 }
      ]
    },
    {
      milestone: 'M2',
      title: '核心功能',
      target_date: '2025-12-01',
      functionalities: [
        { title: '实现按需导出机制', sequence: 1 },
        { title: '实现审核模式', sequence: 2 }
      ]
    }
  ]
});

// 输出：
// {
//   success: true,
//   mvp_id: 'mvp-1729123456',
//   milestones_created: 2,
//   functionalities_created: 5,
//   message: '成功创建 MVP，包含 2 个里程碑和 5 个功能清单'
// }
```

#### create-milestone

创建新里程碑

**输入**：
```typescript
{
  milestone: string;       // 'M1' | 'M2' | 'M3' | 'M4'
  title: string;           // '基础设施'
  description?: string;    // 里程碑描述
  target_date?: string;    // 目标完成日期
}
```

**输出**：
```typescript
{
  success: boolean;
  milestone: string;
  message: string;
}
```

#### update-milestone

更新里程碑信息

**输入**：
```typescript
{
  milestone: string;       // 'M1'
  title?: string;          // 更新标题
  description?: string;    // 更新描述
  target_date?: string;    // 更新目标日期
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
}
```

#### link-plan-to-milestone

将计划关联到里程碑（创建计划时自动调用，也可手动调整）

**输入**：
```typescript
{
  plan_id: string;         // 'M2-001'
  milestone: string;       // 'M2'
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
  milestone_progress: number;  // 更新后的里程碑进度
}
```

#### add-functionality

添加功能到里程碑功能清单（Phase 0: MVP 初始化时使用）

**输入**：
```typescript
{
  milestone: string;       // 'M1'
  title: string;           // '实现 MCP Server 基础架构'
  description?: string;    // 功能描述
  sequence?: number;       // 显示顺序
}
```

**输出**：
```typescript
{
  success: boolean;
  functionality_id: string; // 'M1-F001'
  message: string;
}
```

#### update-functionality

更新功能清单项

**输入**：
```typescript
{
  functionality_id: string; // 'M1-F001'
  title?: string;
  description?: string;
  sequence?: number;
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
}
```

#### link-functionality-to-plan

将功能关联到计划（创建 Plan 时自动调用）

**输入**：
```typescript
{
  functionality_id: string; // 'M1-F001'
  plan_id: string;          // 'M1-001'
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
}
```

#### list-functionalities

列出里程碑的功能清单

**输入**：
```typescript
{
  milestone: string;        // 'M1'
  has_plan?: boolean;       // true = 已创建计划, false = 未创建计划, undefined = 全部
}
```

**输出**：
```typescript
{
  functionalities: Array<{
    id: string;             // 'M1-F001'
    title: string;
    description: string;
    sequence: number;
    plan_id: string | null; // NULL = 未创建计划
    plan_status?: string;   // 如果已关联 Plan
  }>;
  summary: string;          // '找到 5 个功能，3 个已创建计划，2 个待规划'
}
```

### 2.1.1 Plan CRUD

#### create-plan

创建新计划（可选从功能清单创建）

**输入**：
```typescript
{
  plan_id: string;          // 'M2-001'
  title: string;            // '实现 spec-kit-mcp'
  milestone: string;        // 'M1' | 'M2' | 'M3' | 'M4'
  goal?: string;            // 计划目标
  priority?: number;        // 0-4
  functionality_id?: string; // 'M1-F001' (如果从功能清单创建)
}
```

**输出**：
```typescript
{
  success: boolean;
  plan_id: string;
  message: string;
  linked_functionality?: string; // 如果关联了功能清单
}
```

**执行逻辑**：
1. 创建 Plan 记录
2. 如果提供 `functionality_id`：
   - 自动调用 `link-functionality-to-plan`
   - 更新 `milestone_functionalities.plan_id`
3. 自动调用 `link-plan-to-milestone`

#### update-plan-status

更新计划状态（触发自动级联）

**输入**：
```typescript
{
  plan_id: string;
  status: 'pending' | 'in_progress' | 'paused' | 'completed' | 'cancelled';
  reason?: string;
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
  cascaded_updates?: Array<{
    type: 'milestone_progress' | 'markdown_export';
    target: string;
  }>;
}
```

### 2.1.2 Task CRUD

#### create-task

创建新任务

**输入**：
```typescript
{
  task_id: string;
  plan_id: string;
  title: string;
  description?: string;
  depends_on?: string[];  // ['T001', 'T002']
  sequence?: number;
}
```

**输出**：
```typescript
{
  success: boolean;
  task_id: string;
  message: string;
}
```

#### update-task-status

更新任务状态（触发依赖解除、计划进度更新）

**输入**：
```typescript
{
  task_id: string;
  status: 'pending' | 'in_progress' | 'blocked' | 'completed';
  reason?: string;
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
  cascaded_updates?: Array<{
    type: 'unblock_task' | 'plan_progress' | 'markdown_export';
    target: string;
  }>;
}
```

### 2.1.3 ADR CRUD

#### create-adr

创建新 ADR

**输入**：
```typescript
{
  adr_number: string;   // 'ADR-006'
  title: string;
  decision_date: string;
  content: string;
  supersedes?: string;  // 'ADR-003'
}
```

**输出**：
```typescript
{
  success: boolean;
  adr_number: string;
  affected_documents: string[];  // ['01-datamodel.md', '02-interface.md']
  affected_plans: string[];      // ['M2-001', 'M3-002']
}
```

### 2.1.4 List Tools（查询列表）

#### list-milestones

列出所有里程碑及进度

**输入**：无

**输出**：
```typescript
{
  milestones: Array<{
    milestone: string;       // 'M1'
    title: string;           // '基础设施'
    description: string;
    target_date: string;
    total_plans: number;     // 总计划数
    completed_plans: number; // 已完成计划数
    progress: number;        // 进度百分比 0-100
  }>;
  summary: string;  // '找到 4 个里程碑，M1 已完成，M2 进行中（60%）'
}
```

#### list-plans

列出计划列表

**输入**：
```typescript
{
  milestone?: string;   // 'M2'
  status?: string;      // 'in_progress'
  limit?: number;       // 10
}
```

**输出**：
```typescript
{
  plans: Array<{
    id: string;
    title: string;
    milestone: string;
    status: string;
    priority: number;
    total_tasks: number;
    completed_tasks: number;
  }>;
  summary: string;  // '找到 5 个计划（3 个进行中，2 个已完成）'
}
```

#### list-tasks

列出任务列表

**输入**：
```typescript
{
  plan_id?: string;     // 'M2-001'
  status?: string;      // 'blocked'
  has_dependencies?: boolean;
  limit?: number;
}
```

**输出**：
```typescript
{
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    plan_id: string;
    dependencies: string[];
    blocked_by?: string[];
  }>;
  summary: string;
}
```

#### list-adrs

列出 ADR 列表

**输入**：
```typescript
{
  status?: 'active' | 'superseded';
  limit?: number;
}
```

**输出**：
```typescript
{
  adrs: Array<{
    adr_number: string;
    title: string;
    decision_date: string;
    status: string;
  }>;
  summary: string;
}
```

#### list-pending-reviews

列出待审核项（Review Mode）

**输入**：
```typescript
{
  type?: 'plan' | 'task' | 'adr';
}
```

**输出**：
```typescript
{
  items: Array<{
    id: string;
    type: 'plan' | 'task' | 'adr';
    title: string;
    created_at: string;
  }>;
  summary: string;
}
```

### 2.1.5 Read Tools（读取详情）

#### read-mvp

读取 MVP.md 内容（实时从数据库生成，包含功能清单）

**输入**：无

**输出**：
```typescript
{
  content: string;  // Markdown 格式的 MVP.md 内容
  milestones: Array<{
    name: string;
    title: string;
    total_plans: number;
    completed_plans: number;
    progress: number;
    functionalities: Array<{
      id: string;
      title: string;
      plan_id: string | null;  // NULL = 未创建计划
    }>;
  }>;
}
```

**生成的 Markdown 格式示例**：
```markdown
# 项目里程碑

## M1: 基础设施

**进度**: 60% (3/5 计划完成)
**目标日期**: 2025-11-01

### 功能清单

- [X] 实现 SQLite schema（→ M1-001）
- [X] 实现 StatusManager（→ M1-002）
- [X] 实现 MCP Tools（→ M1-003）
- [ ] 实现 Dashboard UI
- [ ] 编写单元测试

### 计划清单

- ✅ M1-001: 实现 SQLite schema
- ✅ M1-002: 实现 StatusManager
- ✅ M1-003: 实现 MCP Tools
- 📋 M1-004: 实现 Dashboard UI
- 📋 M1-005: 编写单元测试
```

#### read-truth

读取 TRUTH.md 内容（实时从数据库生成）

**输入**：无

**输出**：
```typescript
{
  content: string;  // Markdown 格式的 TRUTH.md 内容
  adrs: Array<{
    adr_number: string;
    title: string;
    status: string;
  }>;
}
```

#### read-milestone

读取单个里程碑详情（包含功能清单）

**输入**：
```typescript
{
  milestone: string;  // 'M2'
}
```

**输出**：
```typescript
{
  milestone: {
    milestone: string;       // 'M2'
    title: string;           // '核心功能'
    description: string;
    target_date: string;
    total_plans: number;
    completed_plans: number;
    progress: number;
  };
  functionalities: Array<{
    id: string;              // 'M2-F001'
    title: string;
    description: string;
    sequence: number;
    plan_id: string | null;  // NULL = 未创建计划
    plan_status?: string;    // 如果已关联 Plan
  }>;
  plans: Array<{
    id: string;
    title: string;
    status: string;
    total_tasks: number;
    completed_tasks: number;
  }>;
  content: string;  // Markdown 格式的里程碑内容（包含功能清单）
}
```

#### read-plan

读取单个计划详情

**输入**：
```typescript
{
  plan_id: string;  // 'M2-001'
}
```

**输出**：
```typescript
{
  plan: {
    id: string;
    title: string;
    milestone: string;
    status: string;
    goal: string;
    priority: number;
    total_tasks: number;
    completed_tasks: number;
    created_at: string;
    updated_at: string;
  };
  tasks: Array<{
    id: string;
    title: string;
    status: string;
  }>;
  content: string;  // Markdown 格式的计划内容
}
```

#### read-task

读取单个任务详情

**输入**：
```typescript
{
  task_id: string;  // 'T001'
}
```

**输出**：
```typescript
{
  task: {
    id: string;
    title: string;
    plan_id: string;
    status: string;
    description: string;
    dependencies: string[];
    created_at: string;
    updated_at: string;
  };
  content: string;  // Markdown 格式的任务内容
}
```

### 2.1.6 Export Tools（按需导出）

#### export-plans

批量导出计划到 Markdown

**输入**：
```typescript
{
  milestone?: string;   // 'M2'
  status?: string;      // 'completed'
  plan_ids?: string[];  // ['M2-001', 'M2-002']
}
```

**输出**：
```typescript
{
  success: boolean;
  exported_files: string[];  // ['.agent-context/plan/M2-001.md', ...]
  message: string;
}
```

#### export-plan

导出单个计划到 Markdown

**输入**：
```typescript
{
  plan_id: string;  // 'M2-001'
}
```

**输出**：
```typescript
{
  success: boolean;
  file_path: string;  // '.agent-context/plan/M2-001.md'
  message: string;
}
```

#### export-tasks

批量导出任务到 Markdown

**输入**：
```typescript
{
  plan_id?: string;     // 'M2-001'
  status?: string;      // 'completed'
  task_ids?: string[];  // ['T001', 'T002']
}
```

**输出**：
```typescript
{
  success: boolean;
  exported_files: string[];  // ['.agent-context/tasks/T001.md', ...]
  message: string;
}
```

### 2.1.7 Approval Tools（审核模式）

#### approve-plan

批准待审核计划（Review Mode）

**输入**：
```typescript
{
  plan_id: string;
  approved_by: string;  // 审核人
  comment?: string;
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
}
```

#### reject-plan

拒绝待审核计划（Review Mode）

**输入**：
```typescript
{
  plan_id: string;
  rejected_by: string;
  reason: string;
}
```

**输出**：
```typescript
{
  success: boolean;
  message: string;
}
```

---

## 2.2 MCP Resources（模板）

### 2.2.1 计划模板

| Resource URI | 说明 | 内容 |
|-------------|------|------|
| `template://plan` | 常规计划模板 | Regular Plan 模板（M1/M2/M3/M4） |
| `template://adr-plan` | ADR 重构计划模板 | ADR-driven 重构计划模板 |

**模板内容**（`template://plan`）：
```markdown
# <plan-id>: <title>

> 创建日期：YYYY-MM-DD
> 里程碑：M<X>
> 状态：待执行

## 1. 目标

（明确的可交付成果，1-2 句话）

## 2. 背景与动机

（为什么要做这个任务？解决什么问题？）

## 3. 验收标准（GIVEN-WHEN-THEN）

GIVEN <前置条件>
WHEN <执行动作>
THEN <预期结果>

## 4. 依赖

- 前置任务：（必须先完成哪些计划？）
- 前置文档：（需要参考哪些设计文档？）

## 5. 实施步骤

1. 步骤 1
2. 步骤 2

## 6. 影响范围

**会修改的文件**：
- 文件路径 1（修改原因）

## 7. 测试计划

- [ ] 单元测试
- [ ] 集成测试

## 8. 参考

- 相关文档链接
```

### 2.2.2 任务模板

| Resource URI | 说明 | 内容 |
|-------------|------|------|
| `template://task` | 任务模板 | 可执行任务模板 |

**模板内容**（`template://task`）：
```markdown
# <task-id>: <title>

> 创建日期：YYYY-MM-DD
> 所属计划：<plan-id>
> 状态：待执行
> 预计工时：X 小时/天

## 1. 目标

（一句话说明任务目标，清晰、可量化）

## 2. 验收标准（GIVEN-WHEN-THEN）

GIVEN <前置条件>
WHEN <执行动作>
THEN <预期结果>

## 3. 前置依赖

- [ ] <task-id>：<任务描述>（必须先完成）

## 4. 实施步骤

1. 步骤 1
2. 步骤 2

## 5. 测试/验证

- [ ] 验证点 1
- [ ] 单元测试通过
```

### 2.2.3 数据访问方式

**项目管理数据**（通过 MCP Tools 访问）：
- MVP.md：`read-mvp` tool
- TRUTH.md（ADR）：`read-truth` tool
- 计划列表：`list-plans` tool
- 计划详情：`read-plan` tool
- 任务列表：`list-tasks` tool
- 任务详情：`read-task` tool

**项目技术文档**（通过标准 Read tool 访问）：
- docs/INDEX.md：`Read('docs/INDEX.md')`
- docs/00-architect.md：`Read('docs/00-architect.md')`
- docs/01-datamodel.md：`Read('docs/01-datamodel.md')`
- 其他 docs/*.md 文件

**Markdown 导出**（按需触发）：
- 导出计划：`export-plans` tool
- 导出任务：`export-tasks` tool

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [01-datamodel.md](./01-datamodel.md) — 数据模型
- [03-datastream.md](./03-datastream.md) — 数据流
