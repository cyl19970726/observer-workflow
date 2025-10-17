# 03 — 数据流

> 本文档定义 workflow-mcp 的数据流、事件触发、级联更新机制
> 参考：[ADR.md](./ADR.md) ADR-002, ADR-003

---

## 3.1 Write Path（写入路径）

### 3.1.1 流程概览

```mermaid
sequenceDiagram
    participant User
    participant Tool as MCP Tool
    participant DB as Database
    participant SM as StatusManager

    User->>Tool: update-task-status('T002', 'completed')
    Tool->>SM: 调用状态管理器
    SM->>SM: 校验状态转换合法性
    SM->>DB: UPDATE tasks SET status='completed'
    SM->>DB: INSERT INTO status_history
    DB->>DB: 触发器：查询依赖 T002 的任务
    DB->>DB: 发现 T003（blocked, depends_on: T002）
    DB->>SM: 自动调用 updateTaskStatus('T003', 'pending')
    SM->>DB: UPDATE tasks SET status='pending'
    SM->>DB: 重算计划进度（UPDATE plans）
    Note over SM,DB: 数据库为主，不自动导出 Markdown
```

### 3.1.2 StatusManager 核心逻辑

```typescript
class StatusManager {
  /**
   * 更新任务状态（带自动级联）
   */
  async updateTaskStatus(
    taskId: string,
    newStatus: TaskStatus,
    reason?: string
  ): Promise<void> {
    const task = await db.get('SELECT * FROM tasks WHERE id = ?', taskId);

    // 1. 校验状态转换合法性
    if (!TASK_STATUS_TRANSITIONS[task.status].includes(newStatus)) {
      throw new Error(`非法状态转换: ${task.status} → ${newStatus}`);
    }

    // 2. 在事务中执行状态更新 + 历史记录
    await db.run('BEGIN TRANSACTION');
    try {
      await db.run(
        'UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?',
        newStatus, new Date().toISOString(), taskId
      );

      await db.run(
        `INSERT INTO status_history
         (entity_type, entity_id, old_status, new_status, reason, changed_by, changed_at)
         VALUES ('task', ?, ?, ?, ?, 'system', ?)`,
        taskId, task.status, newStatus, reason, new Date().toISOString()
      );

      await db.run('COMMIT');
    } catch (error) {
      await db.run('ROLLBACK');
      throw error;
    }

    // 3. 触发联动事件
    await this.triggerTaskStatusChangeEvents(taskId, task.status, newStatus);
  }

  /**
   * 任务状态变更事件触发器
   */
  private async triggerTaskStatusChangeEvents(
    taskId: string,
    oldStatus: TaskStatus,
    newStatus: TaskStatus
  ): Promise<void> {
    // 事件 1: 任务完成 → 解除依赖此任务的其他任务的阻塞
    if (newStatus === 'completed') {
      const blockedTasks = await db.all(
        `SELECT t.* FROM tasks t
         JOIN task_dependencies td ON t.id = td.task_id
         WHERE td.depends_on_task_id = ? AND t.status = 'blocked'`,
        taskId
      );

      for (const blockedTask of blockedTasks) {
        const canUnblock = await this.checkTaskDependenciesSatisfied(blockedTask.id);
        if (canUnblock) {
          await this.updateTaskStatus(
            blockedTask.id,
            'pending',
            `依赖任务 ${taskId} 已完成`
          );
        }
      }
    }

    // 事件 2: 更新计划进度
    const task = await db.get('SELECT plan_id FROM tasks WHERE id = ?', taskId);
    if (task.plan_id) {
      await this.recalculatePlanProgress(task.plan_id);
    }
  }
}
```

---

## 3.2 Read Path (Context)（上下文读取）

### 3.2.1 LLM 读取文档流程

```mermaid
flowchart LR
    A[LLM Claude] --> B{资源类型?}
    B -->|项目文档| C[标准 Read tool<br/>docs/INDEX.md<br/>docs/*.md]
    B -->|计划模板| D[MCP Resource<br/>template://plan<br/>template://task]
    B -->|项目管理数据| E[MCP Tools<br/>read-mvp<br/>read-plan]
    C --> F[Markdown 文件]
    D --> G[模板内容]
    E --> H[数据库实时数据]
    F --> I[LLM 理解上下文]
    G --> I
    H --> I
```

### 3.2.2 示例 A：MVP 初始化（Phase 0）

```typescript
// 1. LLM 读取项目文档（标准 Read tool）
const docs = await Read('/Users/xxx/project/docs/00-architect.md');
// 理解项目架构

// 2. LLM 调用 MCP Tool 创建 MVP（包含所有 Milestones 和功能清单）
await createMvp({
  title: 'workflow-mcp MVP',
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

// 3. LLM 读取 MVP 状态
const mvp = await readMvp();
// 看到：M1 有 3 个功能待实现，M2 有 2 个功能待实现
```

### 3.2.3 示例 B：从功能清单创建 Plan（Phase 1+）

```typescript
// 1. LLM 查看 M1 的功能清单
const milestone = await readMilestone({ milestone: 'M1' });
// 看到：
// - M1-F001: 实现 SQLite schema (未创建计划)
// - M1-F002: 实现 StatusManager (未创建计划)
// - M1-F003: 实现 MCP Tools (未创建计划)

// 2. LLM 读取计划模板（MCP Resource）
const template = await Read('template://plan');
// 获取计划模板格式

// 3. LLM 为功能创建 Plan
await createPlan({
  plan_id: 'M1-001',
  title: '实现 SQLite schema',
  milestone: 'M1',
  functionality_id: 'M1-F001',  // ← 关联功能清单
  priority: 0
});

// 自动执行：
// 1. 创建 Plan 记录
// 2. 更新 milestone_functionalities.plan_id = 'M1-001'
// 3. 调用 link-plan-to-milestone

// 4. LLM 读取更新后的 MVP 状态
const updatedMvp = await readMvp();
// 看到：M1-F001 已关联到 M1-001 (✓)
```

### 3.2.4 示例 C：创建任务

```typescript
// 1. LLM 读取项目文档（标准 Read tool）
const datamodel = await Read('/Users/xxx/project/docs/01-datamodel.md');
// 理解 plans 表结构

// 2. LLM 读取计划详情（MCP Tool）
const plan = await readPlan({ plan_id: 'M1-001' });
// 了解计划目标和现有任务

// 3. LLM 读取任务模板（MCP Resource）
const template = await Read('template://task');
// 获取任务模板格式

// 4. LLM 调用 MCP Tool 创建任务
await createTask({
  task_id: 'T001',
  plan_id: 'M1-001',
  title: '实现 plans 表 schema',
  description: '基于 01-datamodel.md 的设计实现 plans 表...'
});
```

---

## 3.3 Read Path (Realtime)（实时查询）

### 3.3.1 LLM 实时查询流程

```mermaid
flowchart LR
    A[LLM Claude] --> B[MCP List/Read Tool]
    B --> C{查询类型?}
    C -->|list-plans| D[Database<br/>SELECT * FROM plans]
    C -->|list-tasks| E[Database<br/>SELECT * FROM tasks]
    C -->|read-plan| F[Database<br/>SELECT plan + tasks]
    D --> G[JSON response]
    E --> G
    F --> G
    G --> H[LLM 分析数据]
```

### 3.3.2 示例：查询阻塞中的任务

```typescript
// LLM 调用 List Tool
const result = await listTasks({
  status: 'blocked',
  limit: 10
});

// 输出：
{
  tasks: [
    {
      id: 'T003',
      title: '实现 task_dependencies 表',
      status: 'blocked',
      plan_id: 'M2-001',
      dependencies: ['T001', 'T002'],
      blocked_by: ['T002']  // T002 未完成
    },
    // ...
  ],
  summary: '找到 3 个阻塞中的任务'
}
```

---

## 3.4 Event Triggers（事件触发器）

### 3.4.1 任务完成触发链

```mermaid
flowchart TB
    A[任务 T002 完成] --> B{检查依赖}
    B -->|有依赖的任务| C[查询 task_dependencies]
    C --> D[找到 T003 依赖 T002]
    D --> E{T003 状态?}
    E -->|blocked| F[检查 T003 所有依赖]
    F -->|都已完成| G[T003 → pending]
    F -->|还有未完成| H[保持 blocked]
    G --> I[更新计划进度]
    H --> I
    I --> J[重算 M2 进度]
    J --> K[完成（数据库已更新）]
```

### 3.4.2 计划完成触发链

```mermaid
flowchart TB
    A[计划 M2-001 完成] --> B[查询里程碑 M2]
    B --> C[统计 M2 所有计划]
    C --> D{M2 完成度?}
    D -->|100%| E[里程碑 M2 完成<br/>更新数据库]
    D -->|<100%| F[更新 M2 进度百分比<br/>更新数据库]
    E --> G[完成]
    F --> G
```

---

## 3.5 Export Layer（按需导出）

### 3.5.1 导出触发方式

**数据库为主**：所有状态存储在 SQLite 数据库

**按需导出**：用户明确调用 MCP Export Tools 时才导出 Markdown

```typescript
// 用户通过 MCP Tool 触发导出
await exportPlans({
  milestone: 'M2',
  status: 'completed'
});

// 输出：
{
  success: true,
  exported_files: [
    '.agent-context/plan/M2-001.md',
    '.agent-context/plan/M2-002.md'
  ],
  message: '成功导出 2 个计划'
}
```

### 3.5.2 PlanMarkdownExporter

```typescript
class PlanMarkdownExporter {
  /**
   * 导出单个计划到 Markdown
   */
  async exportPlan(planId: string): Promise<string> {
    const plan = await db.get('SELECT * FROM plans WHERE id = ?', planId);
    const tasks = await db.all('SELECT * FROM tasks WHERE plan_id = ?', planId);

    const statusEmoji = {
      'pending': '📋',
      'in_progress': '🔄',
      'paused': '⏸️',
      'completed': '✅',
      'cancelled': '❌'
    };

    const markdown = `# ${plan.id}: ${plan.title}

> 创建日期：${plan.created_at}
> 里程碑：${plan.milestone}
> 状态：${statusEmoji[plan.status]} ${plan.status}
> 优先级：P${plan.priority}

## 目标

${plan.goal || '（待补充）'}

## 任务清单

${tasks.map(t => `- [${t.status === 'completed' ? 'X' : ' '}] ${t.id}: ${t.title}`).join('\n')}

## 进度

- 总任务：${tasks.length}
- 已完成：${tasks.filter(t => t.status === 'completed').length}
- 进行中：${tasks.filter(t => t.status === 'in_progress').length}
- 阻塞中：${tasks.filter(t => t.status === 'blocked').length}
`;

    const filePath = path.join('.agent-context', 'plan', `${plan.id}.md`);
    await writeFile(filePath, markdown);

    return filePath;
  }

  /**
   * 批量导出计划
   */
  async exportPlans(filter: {
    milestone?: string;
    status?: string;
    plan_ids?: string[];
  }): Promise<string[]> {
    let query = 'SELECT id FROM plans WHERE 1=1';
    const params: any[] = [];

    if (filter.milestone) {
      query += ' AND milestone = ?';
      params.push(filter.milestone);
    }

    if (filter.status) {
      query += ' AND status = ?';
      params.push(filter.status);
    }

    if (filter.plan_ids) {
      query += ` AND id IN (${filter.plan_ids.map(() => '?').join(',')})`;
      params.push(...filter.plan_ids);
    }

    const plans = await db.all(query, params);

    const exportedFiles: string[] = [];
    for (const plan of plans) {
      const filePath = await this.exportPlan(plan.id);
      exportedFiles.push(filePath);
    }

    return exportedFiles;
  }
}
```

### 3.5.3 导出位置

所有导出的 Markdown 文件存放在 `.agent-context/` 目录：

```
.agent-context/
├── plan/
│   ├── M1-001.md
│   ├── M2-001.md
│   └── ...
├── tasks/
│   ├── T001.md
│   ├── T002.md
│   └── ...
└── archive/
    ├── done/
    │   ├── M1-001.md
    │   └── ...
    └── cancelled/
        └── ...
```

**用途**：
- Git 追踪（commit history）
- 团队协作（code review）
- LLM 上下文（当 read-plan tool 不可用时）

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [01-datamodel.md](./01-datamodel.md) — 数据模型
- [02-interface.md](./02-interface.md) — MCP 接口
