# M2-004: List & Read 工具

> **创建日期**：2025-10-17
> **里程碑**：M2 核心功能
> **功能清单**：M2-F004
> **状态**：待执行
> **预计工期**：2-3 天

> **必读文档**：
> - [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义（Section 2.1.4, 2.1.5）
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型（所有表）
> - [docs/03-datastream.md](../../docs/03-datastream.md) — Read Path (Context)（Section 3.2）
> - [docs/06-workflow.md](../../docs/06-workflow.md) — read-mvp 生成 Markdown 格式（Section 6.2.1）

---

## 1. 目标

实现 List & Read 工具的 8 个 MCP Tools：
- **List Tools**：list-milestones, list-functionalities, list-plans, list-tasks
- **Read Tools**：read-mvp, read-milestone, read-plan, read-task

## 2. 背景与动机

**为什么需要这些工具**：
1. **Context 读取**：LLM 通过这些工具读取项目状态（替代 Markdown 文件）
2. **实时数据**：直接从数据库查询，确保数据是最新的（不依赖文件导出）
3. **过滤与搜索**：支持按状态、里程碑、plan_id 等条件过滤
4. **丰富上下文**：read-* 工具返回 Markdown 格式，包含关联数据（如 Plan 包含 Tasks）

**核心设计理念**：
- **Database 为主**：所有数据从数据库实时查询
- **Markdown 生成**：read-* 工具动态生成 Markdown（不存储文件）
- **关联数据加载**：read-plan 包含 Tasks，read-milestone 包含 Plans 和功能清单

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 数据库中有 4 个 Milestones
WHEN 调用 list-milestones()
THEN 返回所有 Milestones 及进度（total_plans, completed_plans, progress_percentage）

GIVEN Milestone M1 有 3 个功能清单，其中 2 个已创建 Plan
WHEN 调用 list-functionalities({ milestone: 'M1', has_plan: false })
THEN 返回 1 个未创建 Plan 的功能清单

GIVEN 数据库中有 5 个 Plans
WHEN 调用 list-plans({ milestone: 'M2', status: 'in_progress' })
THEN 返回所有 M2 中进行中的 Plans

GIVEN Plan M1-001 有 3 个 Tasks
WHEN 调用 read-plan({ plan_id: 'M1-001' })
THEN 返回 Plan 详情 + 3 个 Tasks + Markdown 格式内容

GIVEN MVP 包含 4 个 Milestones 和功能清单
WHEN 调用 read-mvp()
THEN 返回 MVP.md 的 Markdown 内容（包含所有 Milestones、功能清单、关联 Plans）
```

## 4. 依赖

### 前置任务
- [✅ M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [✅ M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)
- [✅ M1-004: MCP Server 基础框架](./M1-004-mcp-framework.md)
- [M2-001: MVP & Milestone 管理工具](./2025-10-17-M2-001-mvp-milestone-tools.md)
- [M2-002: Plan CRUD 工具](./2025-10-17-M2-002-plan-crud-tools.md)
- [M2-003: Task CRUD 工具](./2025-10-17-M2-003-task-crud-tools.md)

### 前置文档
- [docs/02-interface.md](../../docs/02-interface.md) — list-*, read-* 接口定义
- [docs/06-workflow.md](../../docs/06-workflow.md) — read-mvp 生成格式示例

### 前置工具
- WorkflowDatabase（来自 M1-002）

## 5. 实施步骤

### 阶段 1: 实现 List Tools（1 天）

**步骤**：

1. **创建 `packages/mcp-server/src/tools/list.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { ListPlansSchema, ListTasksSchema, ListFunctionalitiesSchema } from './schemas/list.js';

   export async function listMilestones(db: Database.Database) {
     const milestones = db.prepare(`
       SELECT
         milestone,
         title,
         description,
         target_date,
         total_plans,
         completed_plans,
         progress_percentage
       FROM milestones
       ORDER BY milestone
     `).all();

     // 生成摘要
     const totalMilestones = milestones.length;
     const completedMilestones = milestones.filter(
       (m: any) => m.progress_percentage === 100
     ).length;
     const inProgressMilestones = milestones.filter(
       (m: any) => m.progress_percentage > 0 && m.progress_percentage < 100
     ).length;

     return {
       milestones,
       summary: `找到 ${totalMilestones} 个里程碑，${completedMilestones} 个已完成，${inProgressMilestones} 个进行中`
     };
   }

   export async function listFunctionalities(db: Database.Database, input: unknown) {
     const validated = ListFunctionalitiesSchema.parse(input);

     let query = `
       SELECT f.*, p.status as plan_status
       FROM milestone_functionalities f
       LEFT JOIN plans p ON f.plan_id = p.id
       WHERE f.milestone = ?
     `;

     const params: any[] = [validated.milestone];

     if (validated.has_plan === true) {
       query += ' AND f.plan_id IS NOT NULL';
     } else if (validated.has_plan === false) {
       query += ' AND f.plan_id IS NULL';
     }

     query += ' ORDER BY f.sequence';

     const functionalities = db.prepare(query).all(...params);

     const withPlan = functionalities.filter((f: any) => f.plan_id !== null).length;
     const withoutPlan = functionalities.filter((f: any) => f.plan_id === null).length;

     return {
       functionalities,
       summary: `找到 ${functionalities.length} 个功能，${withPlan} 个已创建计划，${withoutPlan} 个待规划`
     };
   }

   export async function listPlans(db: Database.Database, input: unknown) {
     const validated = ListPlansSchema.parse(input);

     let query = `
       SELECT
         p.id,
         p.title,
         p.milestone,
         p.status,
         p.priority,
         COUNT(t.id) as total_tasks,
         SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed_tasks
       FROM plans p
       LEFT JOIN tasks t ON p.id = t.plan_id
       WHERE 1=1
     `;

     const params: any[] = [];

     if (validated.milestone) {
       query += ' AND p.milestone = ?';
       params.push(validated.milestone);
     }

     if (validated.status) {
       query += ' AND p.status = ?';
       params.push(validated.status);
     }

     query += ' GROUP BY p.id ORDER BY p.milestone, p.id';

     if (validated.limit) {
       query += ' LIMIT ?';
       params.push(validated.limit);
     }

     const plans = db.prepare(query).all(...params);

     const statusCounts = plans.reduce((acc: any, p: any) => {
       acc[p.status] = (acc[p.status] || 0) + 1;
       return acc;
     }, {});

     const summary = `找到 ${plans.length} 个计划（${Object.entries(statusCounts).map(([s, c]) => `${c} 个 ${s}`).join('，')}）`;

     return {
       plans,
       summary
     };
   }

   export async function listTasks(db: Database.Database, input: unknown) {
     const validated = ListTasksSchema.parse(input);

     let query = `
       SELECT
         t.id,
         t.title,
         t.status,
         t.plan_id,
         GROUP_CONCAT(td.depends_on_task_id) as dependencies,
         (SELECT GROUP_CONCAT(td2.task_id)
          FROM task_dependencies td2
          WHERE td2.depends_on_task_id = t.id) as blocked_by
       FROM tasks t
       LEFT JOIN task_dependencies td ON t.id = td.task_id
       WHERE 1=1
     `;

     const params: any[] = [];

     if (validated.plan_id) {
       query += ' AND t.plan_id = ?';
       params.push(validated.plan_id);
     }

     if (validated.status) {
       query += ' AND t.status = ?';
       params.push(validated.status);
     }

     if (validated.has_dependencies) {
       query += ' AND td.depends_on_task_id IS NOT NULL';
     }

     query += ' GROUP BY t.id ORDER BY t.sequence';

     if (validated.limit) {
       query += ' LIMIT ?';
       params.push(validated.limit);
     }

     const tasks = db.prepare(query).all(...params);

     // 转换依赖数组
     const formattedTasks = tasks.map((t: any) => ({
       ...t,
       dependencies: t.dependencies ? t.dependencies.split(',') : [],
       blocked_by: t.blocked_by ? t.blocked_by.split(',') : []
     }));

     const statusCounts = tasks.reduce((acc: any, t: any) => {
       acc[t.status] = (acc[t.status] || 0) + 1;
       return acc;
     }, {});

     const summary = `找到 ${tasks.length} 个任务（${Object.entries(statusCounts).map(([s, c]) => `${c} 个 ${s}`).join('，')}）`;

     return {
       tasks: formattedTasks,
       summary
     };
   }
   ```

2. **定义 Zod schemas**
   创建 `packages/mcp-server/src/tools/schemas/list.ts`
   ```typescript
   import { z } from 'zod';

   export const ListFunctionalitiesSchema = z.object({
     milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
     has_plan: z.boolean().optional()
   });

   export const ListPlansSchema = z.object({
     milestone: z.enum(['M1', 'M2', 'M3', 'M4']).optional(),
     status: z.enum(['pending', 'in_progress', 'paused', 'completed', 'cancelled']).optional(),
     limit: z.number().optional()
   });

   export const ListTasksSchema = z.object({
     plan_id: z.string().optional(),
     status: z.enum(['pending', 'in_progress', 'blocked', 'completed']).optional(),
     has_dependencies: z.boolean().optional(),
     limit: z.number().optional()
   });
   ```

### 阶段 2: 实现 Read Tools（1.5 天）

**步骤**：

1. **创建 `packages/mcp-server/src/tools/read.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { ReadMilestoneSchema, ReadPlanSchema, ReadTaskSchema } from './schemas/read.js';

   export async function readMvp(db: Database.Database) {
     // 1. 获取 MVP 和所有 Milestones
     const mvp = db.prepare('SELECT * FROM mvps LIMIT 1').get() as any;
     const milestones = db.prepare(`
       SELECT * FROM milestones ORDER BY milestone
     `).all() as any[];

     // 2. 为每个 Milestone 获取功能清单和 Plans
     const milestonesData = [];

     for (const milestone of milestones) {
       const functionalities = db.prepare(`
         SELECT * FROM milestone_functionalities
         WHERE milestone = ?
         ORDER BY sequence
       `).all(milestone.milestone);

       const plans = db.prepare(`
         SELECT * FROM plans
         WHERE milestone = ?
         ORDER BY id
       `).all(milestone.milestone);

       milestonesData.push({
         name: milestone.milestone,
         title: milestone.title,
         total_plans: milestone.total_plans,
         completed_plans: milestone.completed_plans,
         progress: milestone.progress_percentage,
         functionalities,
         plans
       });
     }

     // 3. 生成 Markdown 内容
     const markdown = generateMvpMarkdown(mvp, milestonesData);

     return {
       content: markdown,
       milestones: milestonesData
     };
   }

   function generateMvpMarkdown(mvp: any, milestones: any[]): string {
     let markdown = `# MVP — 项目里程碑\n\n`;
     markdown += `**项目**：${mvp.title}\n`;
     markdown += `**描述**：${mvp.description || '（无）'}\n\n`;

     for (const milestone of milestones) {
       markdown += `## ${milestone.name}: ${milestone.title}\n\n`;
       markdown += `**进度**: ${milestone.progress}% (${milestone.completed_plans}/${milestone.total_plans} 计划完成)\n\n`;

       // 功能清单
       markdown += `### 功能清单\n\n`;
       for (const func of milestone.functionalities) {
         const icon = func.plan_id ? '✅' : '📋';
         const planLink = func.plan_id ? ` (→ ${func.plan_id})` : '';
         markdown += `- [${icon}] ${func.title}${planLink}\n`;
       }
       markdown += `\n`;

       // 关联 Plans
       markdown += `### 关联 Plans\n\n`;
       if (milestone.plans.length === 0) {
         markdown += `（暂无）\n\n`;
       } else {
         for (const plan of milestone.plans) {
           const statusIcon = {
             'pending': '📋',
             'in_progress': '🔄',
             'paused': '⏸️',
             'completed': '✅',
             'cancelled': '❌'
           }[plan.status] || '❓';
           markdown += `- ${statusIcon} ${plan.id}: ${plan.title}\n`;
         }
         markdown += `\n`;
       }

       markdown += `---\n\n`;
     }

     return markdown;
   }

   export async function readMilestone(db: Database.Database, input: unknown) {
     const validated = ReadMilestoneSchema.parse(input);

     // 1. 获取 Milestone
     const milestone = db.prepare(`
       SELECT * FROM milestones WHERE milestone = ?
     `).get(validated.milestone) as any;

     if (!milestone) {
       throw new Error(`Milestone ${validated.milestone} 不存在`);
     }

     // 2. 获取功能清单
     const functionalities = db.prepare(`
       SELECT f.*, p.status as plan_status
       FROM milestone_functionalities f
       LEFT JOIN plans p ON f.plan_id = p.id
       WHERE f.milestone = ?
       ORDER BY f.sequence
     `).all(validated.milestone);

     // 3. 获取 Plans
     const plans = db.prepare(`
       SELECT
         p.*,
         COUNT(t.id) as total_tasks,
         SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed_tasks
       FROM plans p
       LEFT JOIN tasks t ON p.id = t.plan_id
       WHERE p.milestone = ?
       GROUP BY p.id
       ORDER BY p.id
     `).all(validated.milestone);

     // 4. 生成 Markdown 内容
     const markdown = generateMilestoneMarkdown(milestone, functionalities, plans);

     return {
       milestone,
       functionalities,
       plans,
       content: markdown
     };
   }

   function generateMilestoneMarkdown(milestone: any, functionalities: any[], plans: any[]): string {
     let markdown = `# ${milestone.milestone}: ${milestone.title}\n\n`;
     markdown += `**目标**: ${milestone.description || '（无）'}\n`;
     markdown += `**目标日期**: ${milestone.target_date || '（未设定）'}\n`;
     markdown += `**进度**: ${milestone.progress_percentage}% (${milestone.completed_plans}/${milestone.total_plans})\n\n`;

     markdown += `## 功能清单\n\n`;
     for (const func of functionalities) {
       const icon = func.plan_id ? '✅' : '📋';
       const status = func.plan_status ? ` (${func.plan_status})` : '';
       markdown += `- [${icon}] ${func.title}${status}\n`;
     }
     markdown += `\n`;

     markdown += `## 关联 Plans\n\n`;
     if (plans.length === 0) {
       markdown += `（暂无）\n`;
     } else {
       for (const plan of plans) {
         const statusIcon = {
           'pending': '📋',
           'in_progress': '🔄',
           'paused': '⏸️',
           'completed': '✅',
           'cancelled': '❌'
         }[plan.status] || '❓';
         markdown += `- ${statusIcon} ${plan.id}: ${plan.title} (${plan.completed_tasks}/${plan.total_tasks} tasks)\n`;
       }
     }

     return markdown;
   }

   export async function readPlan(db: Database.Database, input: unknown) {
     const validated = ReadPlanSchema.parse(input);

     // 1. 获取 Plan
     const plan = db.prepare('SELECT * FROM plans WHERE id = ?')
       .get(validated.plan_id) as any;

     if (!plan) {
       throw new Error(`Plan ${validated.plan_id} 不存在`);
     }

     // 2. 获取 Tasks
     const tasks = db.prepare(`
       SELECT * FROM tasks WHERE plan_id = ? ORDER BY sequence
     `).all(validated.plan_id);

     // 3. 生成 Markdown 内容
     const markdown = generatePlanMarkdown(plan, tasks);

     return {
       plan,
       tasks,
       content: markdown
     };
   }

   function generatePlanMarkdown(plan: any, tasks: any[]): string {
     const statusIcon = {
       'pending': '📋',
       'in_progress': '🔄',
       'paused': '⏸️',
       'completed': '✅',
       'cancelled': '❌'
     }[plan.status] || '❓';

     let markdown = `# ${plan.id}: ${plan.title}\n\n`;
     markdown += `> 创建日期：${plan.created_at}\n`;
     markdown += `> 里程碑：${plan.milestone}\n`;
     markdown += `> 状态：${statusIcon} ${plan.status}\n`;
     markdown += `> 优先级：P${plan.priority}\n`;
     markdown += `> 进度：${plan.progress_percentage}%\n\n`;

     markdown += `## 目标\n\n${plan.goal || '（待补充）'}\n\n`;

     markdown += `## 任务清单\n\n`;
     if (tasks.length === 0) {
       markdown += `（暂无任务）\n`;
     } else {
       for (const task of tasks) {
         const checkbox = task.status === 'completed' ? 'X' : ' ';
         const statusBadge = task.status === 'blocked' ? ' 🔒' : '';
         markdown += `- [${checkbox}] ${task.id}: ${task.title}${statusBadge}\n`;
       }
     }

     return markdown;
   }

   export async function readTask(db: Database.Database, input: unknown) {
     const validated = ReadTaskSchema.parse(input);

     // 1. 获取 Task
     const task = db.prepare('SELECT * FROM tasks WHERE id = ?')
       .get(validated.task_id) as any;

     if (!task) {
       throw new Error(`Task ${validated.task_id} 不存在`);
     }

     // 2. 获取依赖
     const dependencies = db.prepare(`
       SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?
     `).all(validated.task_id).map((d: any) => d.depends_on_task_id);

     // 3. 生成 Markdown 内容
     const markdown = generateTaskMarkdown(task, dependencies);

     return {
       task,
       dependencies,
       content: markdown
     };
   }

   function generateTaskMarkdown(task: any, dependencies: string[]): string {
     const statusIcon = {
       'pending': '📋',
       'in_progress': '🔄',
       'blocked': '🔒',
       'completed': '✅'
     }[task.status] || '❓';

     let markdown = `# ${task.id}: ${task.title}\n\n`;
     markdown += `> 所属计划：${task.plan_id}\n`;
     markdown += `> 状态：${statusIcon} ${task.status}\n`;
     markdown += `> 创建日期：${task.created_at}\n\n`;

     markdown += `## 描述\n\n${task.description || '（无）'}\n\n`;

     if (dependencies.length > 0) {
       markdown += `## 依赖\n\n`;
       for (const dep of dependencies) {
         markdown += `- ${dep}\n`;
       }
       markdown += `\n`;
     }

     return markdown;
   }
   ```

2. **定义 Zod schemas**
   创建 `packages/mcp-server/src/tools/schemas/read.ts`
   ```typescript
   import { z } from 'zod';

   export const ReadMilestoneSchema = z.object({
     milestone: z.enum(['M1', 'M2', 'M3', 'M4'])
   });

   export const ReadPlanSchema = z.object({
     plan_id: z.string()
   });

   export const ReadTaskSchema = z.object({
     task_id: z.string()
   });
   ```

### 阶段 3: 编写测试（1 天）

**步骤**：

1. **单元测试**
   创建 `packages/mcp-server/tests/tools/list-read.test.ts`
   ```typescript
   import { describe, it, expect, beforeEach } from 'vitest';
   import Database from 'better-sqlite3';
   import {
     listMilestones,
     listFunctionalities,
     listPlans,
     listTasks
   } from '../../src/tools/list.js';
   import {
     readMvp,
     readMilestone,
     readPlan,
     readTask
   } from '../../src/tools/read.js';

   describe('List & Read Tools', () => {
     let db: Database.Database;

     beforeEach(() => {
       db = new Database(':memory:');
       // 初始化 schema 和测试数据
     });

     // List Tests
     it('should list all milestones with progress', async () => {
       const result = await listMilestones(db);

       expect(result.milestones.length).toBeGreaterThan(0);
       expect(result.summary).toContain('里程碑');
     });

     it('should list functionalities by has_plan filter', async () => {
       const result = await listFunctionalities(db, {
         milestone: 'M1',
         has_plan: false
       });

       expect(result.functionalities.every((f: any) => f.plan_id === null)).toBe(true);
     });

     it('should list plans by milestone and status', async () => {
       const result = await listPlans(db, {
         milestone: 'M1',
         status: 'in_progress'
       });

       expect(result.plans.every((p: any) => p.milestone === 'M1')).toBe(true);
       expect(result.plans.every((p: any) => p.status === 'in_progress')).toBe(true);
     });

     it('should list tasks with dependencies', async () => {
       const result = await listTasks(db, {
         plan_id: 'M1-001',
         has_dependencies: true
       });

       expect(result.tasks.every((t: any) => t.dependencies.length > 0)).toBe(true);
     });

     // Read Tests
     it('should read MVP with markdown content', async () => {
       const result = await readMvp(db);

       expect(result.content).toContain('# MVP — 项目里程碑');
       expect(result.milestones.length).toBeGreaterThan(0);
     });

     it('should read milestone with functionalities and plans', async () => {
       const result = await readMilestone(db, { milestone: 'M1' });

       expect(result.milestone).toBeDefined();
       expect(result.functionalities).toBeDefined();
       expect(result.plans).toBeDefined();
       expect(result.content).toContain('M1:');
     });

     it('should read plan with tasks', async () => {
       const result = await readPlan(db, { plan_id: 'M1-001' });

       expect(result.plan).toBeDefined();
       expect(result.tasks).toBeDefined();
       expect(result.content).toContain('M1-001:');
     });

     it('should read task with dependencies', async () => {
       const result = await readTask(db, { task_id: 'T001' });

       expect(result.task).toBeDefined();
       expect(result.dependencies).toBeDefined();
       expect(result.content).toContain('T001:');
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/
├── mcp-server/
│   ├── src/
│   │   ├── tools/
│   │   │   ├── schemas/
│   │   │   │   ├── list.ts                      # List schemas
│   │   │   │   └── read.ts                      # Read schemas
│   │   │   ├── list.ts                          # 4 个 List 工具
│   │   │   └── read.ts                          # 4 个 Read 工具
│   │   └── index.ts                             # 工具注册（修改）
│   └── tests/
│       └── tools/
│           └── list-read.test.ts                # 单元测试
```

### 会影响的模块

- **MCP Server**（M1-004）：注册新工具

## 7. 测试计划

### 单元测试

- [ ] list-milestones: 列出所有里程碑及进度
- [ ] list-functionalities: 过滤未创建计划的功能
- [ ] list-plans: 按 milestone 和 status 过滤
- [ ] list-tasks: 按 plan_id 和 has_dependencies 过滤
- [ ] read-mvp: 生成 MVP Markdown
- [ ] read-milestone: 生成 Milestone Markdown
- [ ] read-plan: 生成 Plan Markdown（包含 Tasks）
- [ ] read-task: 生成 Task Markdown（包含依赖）

### 集成测试

- [ ] LLM 通过 read-mvp 读取项目状态
- [ ] LLM 通过 list-plans 查询进行中的计划
- [ ] LLM 通过 read-plan 了解计划详情

## 8. 回滚计划

**失败场景 1**：Markdown 生成格式错误
- **恢复方案**：修复格式化函数，重新生成

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| Markdown 生成性能问题 | 大数据量慢 | 使用 SQL 优化，避免 N+1 查询 |
| 关联数据加载错误 | 数据不完整 | 使用 JOIN 一次性加载 |

## 10. 完成检查清单

- [ ] 8 个工具实现完成
- [ ] Markdown 生成格式正确
- [ ] 所有工具注册到 MCP Server
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试通过

## 11. 参考

- [docs/02-interface.md](../../docs/02-interface.md#214-list-tools查询列表) — 工具接口定义
- [docs/02-interface.md](../../docs/02-interface.md#215-read-tools读取详情) — Read 工具接口
- [docs/06-workflow.md](../../docs/06-workflow.md#621-阶段-0mvp-初始化纯功能清单) — read-mvp 格式示例
