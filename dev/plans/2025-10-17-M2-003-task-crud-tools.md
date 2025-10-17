# M2-003: Task CRUD 工具

> **创建日期**：2025-10-17
> **里程碑**：M2 核心功能
> **功能清单**：M2-F003
> **状态**：待执行
> **预计工期**：2-3 天

> **必读文档**:
> - [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义（Section 2.1.2）
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — tasks, task_dependencies 表结构
> - [docs/03-datastream.md](../../docs/03-datastream.md) — Task 完成触发链（Section 3.4.1）
> - [docs/06-workflow.md](../../docs/06-workflow.md) — 状态传播机制（Section 6.4.1）

---

## 1. 目标

实现 Task CRUD 的 3 个 MCP Tools：create-task, update-task-status, add-task-dependency

## 2. 背景与动机

**为什么需要这些工具**：
1. **Task 是最小执行单元**：将 Plan 拆分成可独立执行的 Tasks
2. **依赖管理**：add-task-dependency 支持任务间依赖关系（避免并发冲突）
3. **自动解除阻塞**：Task 完成时，自动解除依赖此 Task 的其他 Tasks 的阻塞

**核心设计理念**：
- **StatusManager 集成**：使用 StatusManager 管理 Task 状态转换
- **依赖检测**：add-task-dependency 检测循环依赖
- **级联更新**：Task 完成时，自动更新 Plan 进度、解除阻塞 Tasks

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN Plan M1-001 已创建
WHEN 调用 create-task({ task_id: 'T001', plan_id: 'M1-001', title: '设计 plans 表' })
THEN 创建 Task，状态为 'pending'

GIVEN Task T001 和 T002 已创建
WHEN 调用 add-task-dependency({ task_id: 'T002', depends_on_task_id: 'T001' })
THEN 在 task_dependencies 表插入记录，T002 状态变为 'blocked'

GIVEN Task T001 完成
WHEN StatusManager 触发级联更新
THEN T002 的阻塞自动解除（状态变为 'pending'），Plan 进度重新计算

GIVEN Task T001 和 T002 已有依赖关系
WHEN 调用 add-task-dependency({ task_id: 'T001', depends_on_task_id: 'T002' })
THEN 返回错误：检测到循环依赖
```

## 4. 依赖

### 前置任务
- [✅ M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [✅ M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)
- [✅ M1-003: StatusManager 状态机](./M1-003-status-manager.md)
- [✅ M1-004: MCP Server 基础框架](./M1-004-mcp-framework.md)
- [M2-002: Plan CRUD 工具](./2025-10-17-M2-002-plan-crud-tools.md)

### 前置文档
- [docs/02-interface.md](../../docs/02-interface.md) — create-task, update-task-status 接口
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — Task 状态机

### 前置工具
- WorkflowDatabase（来自 M1-002）
- StatusManager（来自 M1-003）

## 5. 实施步骤

### 阶段 1: 定义 TypeScript 接口（0.5 天）

**步骤**：

1. **在 `packages/shared-types/src/task.ts` 定义接口**
   ```typescript
   export type TaskStatus = 'pending' | 'in_progress' | 'blocked' | 'completed';

   export interface Task {
     id: string;
     plan_id: string;
     title: string;
     status: TaskStatus;
     description?: string;
     sequence: number;
     created_at: string;
     updated_at: string;
   }

   export interface TaskDependency {
     task_id: string;
     depends_on_task_id: string;
     created_at: string;
   }
   ```

2. **定义 Zod schemas**
   创建 `packages/mcp-server/src/tools/schemas/task.ts`
   ```typescript
   import { z } from 'zod';

   export const CreateTaskSchema = z.object({
     task_id: z.string(),
     plan_id: z.string(),
     title: z.string(),
     description: z.string().optional(),
     depends_on: z.array(z.string()).optional(),
     sequence: z.number().optional()
   });

   export const UpdateTaskStatusSchema = z.object({
     task_id: z.string(),
     status: z.enum(['pending', 'in_progress', 'blocked', 'completed']),
     reason: z.string().optional()
   });

   export const AddTaskDependencySchema = z.object({
     task_id: z.string(),
     depends_on_task_id: z.string()
   });
   ```

### 阶段 2: 实现 create-task 工具（1 天）

**步骤**：

1. **创建 `packages/mcp-server/src/tools/task-crud.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { CreateTaskSchema } from './schemas/task.js';

   export async function createTask(db: Database.Database, input: unknown) {
     const validated = CreateTaskSchema.parse(input);
     const now = new Date().toISOString();

     const transaction = db.transaction(() => {
       // 1. 获取当前 Plan 的任务数量（用于 sequence）
       const taskCount = db.prepare(`
         SELECT COUNT(*) as count FROM tasks WHERE plan_id = ?
       `).get(validated.plan_id) as { count: number };

       const sequence = validated.sequence || taskCount.count + 1;

       // 2. 创建 Task
       db.prepare(`
         INSERT INTO tasks
         (id, plan_id, title, status, description, sequence, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)
       `).run(
         validated.task_id,
         validated.plan_id,
         validated.title,
         validated.description || null,
         sequence,
         now,
         now
       );

       // 3. 如果有依赖，添加依赖关系
       if (validated.depends_on && validated.depends_on.length > 0) {
         for (const depTaskId of validated.depends_on) {
           // 检测循环依赖
           if (detectCircularDependency(db, validated.task_id, depTaskId)) {
             throw new Error(`检测到循环依赖: ${validated.task_id} → ${depTaskId}`);
           }

           db.prepare(`
             INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at)
             VALUES (?, ?, ?)
           `).run(validated.task_id, depTaskId, now);
         }

         // 如果有依赖，检查依赖是否都完成
         const allCompleted = validated.depends_on.every(depTaskId => {
           const dep = db.prepare('SELECT status FROM tasks WHERE id = ?')
             .get(depTaskId) as { status: string };
           return dep.status === 'completed';
         });

         // 如果依赖未完成，标记为 blocked
         if (!allCompleted) {
           db.prepare('UPDATE tasks SET status = ? WHERE id = ?')
             .run('blocked', validated.task_id);
         }
       }

       return {
         sequence,
         has_dependencies: validated.depends_on && validated.depends_on.length > 0
       };
     });

     const result = transaction();

     return {
       success: true,
       task_id: validated.task_id,
       message: `成功创建任务 ${validated.task_id}`,
       sequence: result.sequence,
       has_dependencies: result.has_dependencies
     };
   }

   // 循环依赖检测（深度优先搜索）
   function detectCircularDependency(
     db: Database.Database,
     taskId: string,
     newDepId: string
   ): boolean {
     const visited = new Set<string>();
     const stack = [newDepId];

     while (stack.length > 0) {
       const current = stack.pop()!;

       if (current === taskId) {
         return true; // 检测到循环
       }

       if (visited.has(current)) {
         continue;
       }

       visited.add(current);

       // 获取当前任务的所有依赖
       const deps = db.prepare(`
         SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?
       `).all(current) as { depends_on_task_id: string }[];

       for (const dep of deps) {
         stack.push(dep.depends_on_task_id);
       }
     }

     return false;
   }
   ```

### 阶段 3: 实现 update-task-status 工具（1 天）

**步骤**：

1. **实现状态更新逻辑（集成 StatusManager）**
   ```typescript
   import { StatusManager } from '../core/status-manager.js';

   export async function updateTaskStatus(
     db: Database.Database,
     statusManager: StatusManager,
     input: unknown
   ) {
     const validated = UpdateTaskStatusSchema.parse(input);

     // 1. 获取当前 Task
     const task = db.prepare('SELECT * FROM tasks WHERE id = ?')
       .get(validated.task_id) as Task;

     if (!task) {
       throw new Error(`Task ${validated.task_id} 不存在`);
     }

     // 2. 使用 StatusManager 更新状态
     await statusManager.updateTaskStatus(
       validated.task_id,
       validated.status,
       validated.reason
     );

     // 3. 触发级联更新
     const cascadedUpdates = [];

     // 3.1 如果 Task 完成，解除依赖此 Task 的其他 Tasks 的阻塞
     if (validated.status === 'completed') {
       const blockedTasks = db.prepare(`
         SELECT t.*
         FROM tasks t
         JOIN task_dependencies td ON t.id = td.task_id
         WHERE td.depends_on_task_id = ? AND t.status = 'blocked'
       `).all(validated.task_id) as Task[];

       for (const blockedTask of blockedTasks) {
         const canUnblock = await checkTaskDependenciesSatisfied(db, blockedTask.id);

         if (canUnblock) {
           await statusManager.updateTaskStatus(
             blockedTask.id,
             'pending',
             `依赖任务 ${validated.task_id} 已完成`
           );

           cascadedUpdates.push({
             type: 'unblock_task',
             target: blockedTask.id
           });
         }
       }
     }

     // 3.2 更新 Plan 进度
     const planProgress = db.prepare(`
       SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
       FROM tasks
       WHERE plan_id = ?
     `).get(task.plan_id) as { total: number; completed: number };

     const progressPercentage = Math.round(
       (planProgress.completed / planProgress.total) * 100
     );

     db.prepare(`
       UPDATE plans
       SET progress_percentage = ?, updated_at = ?
       WHERE id = ?
     `).run(progressPercentage, new Date().toISOString(), task.plan_id);

     cascadedUpdates.push({
       type: 'plan_progress',
       target: task.plan_id
     });

     return {
       success: true,
       message: `成功更新任务 ${validated.task_id} 状态为 ${validated.status}`,
       cascaded_updates: cascadedUpdates
     };
   }

   // 检查任务的所有依赖是否都满足
   async function checkTaskDependenciesSatisfied(
     db: Database.Database,
     taskId: string
   ): Promise<boolean> {
     const dependencies = db.prepare(`
       SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?
     `).all(taskId) as { depends_on_task_id: string }[];

     if (dependencies.length === 0) {
       return true;
     }

     return dependencies.every(dep => {
       const task = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get(dep.depends_on_task_id) as { status: string };
       return task.status === 'completed';
     });
   }
   ```

2. **StatusManager 集成**
   在 `packages/mcp-server/src/core/status-manager.ts` 添加方法：
   ```typescript
   export class StatusManager {
     // Task 状态转换规则
     private static TASK_TRANSITIONS: Record<string, string[]> = {
       'pending': ['in_progress', 'blocked'],
       'in_progress': ['completed', 'blocked'],
       'blocked': ['pending', 'in_progress'],
       'completed': []
     };

     isValidTaskTransition(from: string, to: string): boolean {
       return StatusManager.TASK_TRANSITIONS[from]?.includes(to) || false;
     }

     async updateTaskStatus(
       taskId: string,
       newStatus: string,
       reason?: string
     ): Promise<void> {
       const task = this.db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get(taskId) as { status: string };

       // 校验转换
       if (!this.isValidTaskTransition(task.status, newStatus)) {
         throw new Error(`非法状态转换: ${task.status} → ${newStatus}`);
       }

       const now = new Date().toISOString();

       // 事务：更新状态 + 记录历史
       const transaction = this.db.transaction(() => {
         this.db.prepare(`
           UPDATE tasks
           SET status = ?, updated_at = ?
           WHERE id = ?
         `).run(newStatus, now, taskId);

         this.db.prepare(`
           INSERT INTO status_history
           (entity_type, entity_id, old_status, new_status, reason, changed_by, changed_at)
           VALUES ('task', ?, ?, ?, ?, 'system', ?)
         `).run(taskId, task.status, newStatus, reason || null, now);
       });

       transaction();
     }
   }
   ```

### 阶段 4: 实现 add-task-dependency 工具（0.5 天）

**步骤**：

1. **实现依赖添加逻辑**
   ```typescript
   export async function addTaskDependency(db: Database.Database, input: unknown) {
     const validated = AddTaskDependencySchema.parse(input);
     const now = new Date().toISOString();

     // 1. 检测循环依赖
     if (detectCircularDependency(db, validated.task_id, validated.depends_on_task_id)) {
       throw new Error(
         `检测到循环依赖: ${validated.task_id} → ${validated.depends_on_task_id}`
       );
     }

     // 2. 添加依赖关系
     db.prepare(`
       INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at)
       VALUES (?, ?, ?)
     `).run(validated.task_id, validated.depends_on_task_id, now);

     // 3. 检查依赖任务状态，如果未完成，标记为 blocked
     const depTask = db.prepare('SELECT status FROM tasks WHERE id = ?')
       .get(validated.depends_on_task_id) as { status: string };

     if (depTask.status !== 'completed') {
       db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?')
         .run('blocked', now, validated.task_id);
     }

     return {
       success: true,
       message: `成功添加任务依赖 ${validated.task_id} → ${validated.depends_on_task_id}`,
       task_blocked: depTask.status !== 'completed'
     };
   }
   ```

### 阶段 5: 编写测试（1 天）

**步骤**：

1. **单元测试**
   创建 `packages/mcp-server/tests/tools/task-crud.test.ts`
   ```typescript
   import { describe, it, expect, beforeEach } from 'vitest';
   import Database from 'better-sqlite3';
   import { createTask, updateTaskStatus, addTaskDependency } from '../../src/tools/task-crud.js';
   import { StatusManager } from '../../src/core/status-manager.js';

   describe('Task CRUD Tools', () => {
     let db: Database.Database;
     let statusManager: StatusManager;

     beforeEach(() => {
       db = new Database(':memory:');
       // 初始化 schema
       statusManager = new StatusManager(db);
     });

     it('should create task without dependencies', async () => {
       // 先创建 Plan
       // ...

       const result = await createTask(db, {
         task_id: 'T001',
         plan_id: 'M1-001',
         title: '设计 plans 表'
       });

       expect(result.success).toBe(true);
       expect(result.sequence).toBe(1);
       expect(result.has_dependencies).toBe(false);

       // 验证 Task 创建
       const task = db.prepare('SELECT * FROM tasks WHERE id = ?')
         .get('T001') as Task;
       expect(task.status).toBe('pending');
     });

     it('should create task with dependencies and auto-block', async () => {
       await createTask(db, { task_id: 'T001', plan_id: 'M1-001', title: 'Task 1' });

       const result = await createTask(db, {
         task_id: 'T002',
         plan_id: 'M1-001',
         title: 'Task 2',
         depends_on: ['T001']
       });

       expect(result.has_dependencies).toBe(true);

       // 验证 Task 被自动阻塞
       const task = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T002') as { status: string };
       expect(task.status).toBe('blocked');

       // 验证依赖关系记录
       const dep = db.prepare('SELECT * FROM task_dependencies WHERE task_id = ?')
         .get('T002');
       expect(dep).toBeDefined();
     });

     it('should detect circular dependency', async () => {
       await createTask(db, { task_id: 'T001', plan_id: 'M1-001', title: 'Task 1' });
       await createTask(db, {
         task_id: 'T002',
         plan_id: 'M1-001',
         title: 'Task 2',
         depends_on: ['T001']
       });

       // T001 依赖 T002 会形成循环
       await expect(
         addTaskDependency(db, {
           task_id: 'T001',
           depends_on_task_id: 'T002'
         })
       ).rejects.toThrow('检测到循环依赖');
     });

     it('should unblock task when dependency completed', async () => {
       await createTask(db, { task_id: 'T001', plan_id: 'M1-001', title: 'Task 1' });
       await createTask(db, {
         task_id: 'T002',
         plan_id: 'M1-001',
         title: 'Task 2',
         depends_on: ['T001']
       });

       // T002 初始状态为 blocked
       let task2 = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T002') as { status: string };
       expect(task2.status).toBe('blocked');

       // 完成 T001
       await updateTaskStatus(db, statusManager, {
         task_id: 'T001',
         status: 'in_progress'
       });
       await updateTaskStatus(db, statusManager, {
         task_id: 'T001',
         status: 'completed'
       });

       // T002 应该自动解除阻塞
       task2 = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T002') as { status: string };
       expect(task2.status).toBe('pending');
     });

     it('should update plan progress when task completed', async () => {
       await createTask(db, { task_id: 'T001', plan_id: 'M1-001', title: 'Task 1' });
       await createTask(db, { task_id: 'T002', plan_id: 'M1-001', title: 'Task 2' });

       // 完成 T001
       await updateTaskStatus(db, statusManager, {
         task_id: 'T001',
         status: 'in_progress'
       });
       await updateTaskStatus(db, statusManager, {
         task_id: 'T001',
         status: 'completed'
       });

       // 验证 Plan 进度
       const plan = db.prepare('SELECT progress_percentage FROM plans WHERE id = ?')
         .get('M1-001') as { progress_percentage: number };
       expect(plan.progress_percentage).toBe(50); // 1/2 = 50%
     });
   });
   ```

2. **集成测试**
   创建 `packages/mcp-server/tests/integration/task-workflow.test.ts`
   ```typescript
   describe('Task Workflow Integration', () => {
     it('should complete task dependency chain', async () => {
       // 1. 创建 Plan
       await createPlan(db, { plan_id: 'M1-001', title: 'Test', milestone: 'M1' });

       // 2. 创建任务链：T001 ← T002 ← T003
       await createTask(db, { task_id: 'T001', plan_id: 'M1-001', title: 'Base' });
       await createTask(db, {
         task_id: 'T002',
         plan_id: 'M1-001',
         title: 'Depends on T001',
         depends_on: ['T001']
       });
       await createTask(db, {
         task_id: 'T003',
         plan_id: 'M1-001',
         title: 'Depends on T002',
         depends_on: ['T002']
       });

       // 3. 完成 T001
       await updateTaskStatus(db, statusManager, { task_id: 'T001', status: 'in_progress' });
       await updateTaskStatus(db, statusManager, { task_id: 'T001', status: 'completed' });

       // T002 应该解除阻塞
       let t2 = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T002') as { status: string };
       expect(t2.status).toBe('pending');

       // T003 仍然阻塞（T002 未完成）
       let t3 = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T003') as { status: string };
       expect(t3.status).toBe('blocked');

       // 4. 完成 T002
       await updateTaskStatus(db, statusManager, { task_id: 'T002', status: 'in_progress' });
       await updateTaskStatus(db, statusManager, { task_id: 'T002', status: 'completed' });

       // T003 应该解除阻塞
       t3 = db.prepare('SELECT status FROM tasks WHERE id = ?')
         .get('T003') as { status: string };
       expect(t3.status).toBe('pending');
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/
├── shared-types/
│   └── src/
│       └── task.ts                             # Task 类型定义
│
├── mcp-server/
│   ├── src/
│   │   ├── tools/
│   │   │   ├── schemas/
│   │   │   │   └── task.ts                     # Zod schemas
│   │   │   └── task-crud.ts                    # 3 个工具实现
│   │   ├── core/
│   │   │   └── status-manager.ts               # StatusManager（修改）
│   │   └── index.ts                            # 工具注册（修改）
│   └── tests/
│       ├── tools/
│       │   └── task-crud.test.ts               # 单元测试
│       └── integration/
│           └── task-workflow.test.ts           # 集成测试
```

### 会影响的模块

- **StatusManager**（M1-003）：新增 Task 状态转换逻辑
- **MCP Server**（M1-004）：注册新工具

## 7. 测试计划

### 单元测试

- [ ] create-task: 创建 Task（无依赖）
- [ ] create-task: 创建 Task（有依赖，自动阻塞）
- [ ] create-task: 循环依赖检测
- [ ] update-task-status: pending → in_progress
- [ ] update-task-status: in_progress → completed
- [ ] update-task-status: 完成后自动解除阻塞其他 Tasks
- [ ] update-task-status: 自动更新 Plan 进度
- [ ] add-task-dependency: 添加依赖关系
- [ ] add-task-dependency: 循环依赖检测

### 集成测试

- [ ] 任务依赖链完整流程：T001 → T002 → T003

## 8. 回滚计划

**失败场景 1**：循环依赖检测失败
- **恢复方案**：返回错误，不创建依赖关系

**失败场景 2**：状态更新触发级联失败
- **恢复方案**：事务回滚，状态保持不变

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 循环依赖检测漏洞 | 死锁 | 使用深度优先搜索，覆盖所有场景 |
| 解除阻塞逻辑错误 | Task 永久阻塞 | 检查所有依赖都完成，才解除阻塞 |
| Plan 进度计算错误 | 进度不准确 | 使用 SQL 聚合查询 |

## 10. 完成检查清单

- [ ] Task 类型定义完成
- [ ] Zod schemas 定义完成
- [ ] 3 个工具实现完成
- [ ] 循环依赖检测算法正确
- [ ] StatusManager 集成完成
- [ ] 所有工具注册到 MCP Server
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试通过

## 11. 参考

- [docs/02-interface.md](../../docs/02-interface.md#212-task-crud) — 工具接口定义
- [docs/01-datamodel.md](../../docs/01-datamodel.md#112-tasks-表) — tasks 表结构
- [docs/03-datastream.md](../../docs/03-datastream.md#341-任务完成触发链) — Task 完成触发链
- [M1-003: StatusManager 状态机](./M1-003-status-manager.md) — 状态管理器设计
