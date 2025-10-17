# M1-003: StatusManager 状态机实现

> **创建日期**：2025-10-16
> **里程碑**：M1 基础设施
> **功能清单**：M1-F003
> **状态**：待开始
> **预计工期**：2-3 天

> **必读文档**：
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — Section 1.3 状态机定义
> - [docs/03-datastream.md](../../docs/03-datastream.md) — Section 3.1 StatusManager 核心逻辑
> - [dev/ADR.md](../ADR.md) — ADR-002: 状态机 + 事件触发器

---

## 1. 目标

实现 StatusManager 状态机，管理 Plan 和 Task 的状态转换、事件触发、依赖解析，确保状态转换符合业务规则并自动触发级联更新。

## 2. 背景与动机

**为什么需要 StatusManager**（参考 ADR-002）：
1. **状态转换验证**：防止非法状态转换（如 pending → completed 跳过 in_progress）
2. **事件触发**：状态变化时自动级联更新（Task 完成 → 解除依赖 → 更新 Plan 进度）
3. **依赖解析**：检查前置依赖是否满足（Plan 依赖、Task 依赖）
4. **多模块联动**：实现 P0 设计原则（多模块自动联动能力）

**核心价值**：
- ✅ 自动化：无需手动检查依赖和更新进度
- ✅ 一致性：所有状态变更遵循相同规则
- ✅ 可追溯：状态变更历史完整记录

## 3. 验收标准（GIVEN-WHEN-THEN）

### Plan Status 状态机

```
GIVEN Plan 状态为 'pending'
WHEN 调用 canTransition('pending', 'in_progress')
THEN 返回 true

GIVEN Plan 状态为 'pending'
WHEN 调用 canTransition('pending', 'completed')
THEN 返回 false（必须先经过 in_progress）

GIVEN Plan M1-002 依赖 M1-001
WHEN M1-001 status = 'completed'
THEN canStartPlan('M1-002') 返回 true
```

### Task Status 状态机

```
GIVEN Task 状态为 'pending'
WHEN 调用 transitionTask('T001', 'in_progress')
THEN Task 状态更新为 'in_progress'，started_at 自动设置

GIVEN Task T002 依赖 T001（未完成）
WHEN 调用 canStartTask('T002')
THEN 返回 false（依赖未满足）

GIVEN Task T001 完成，T002 依赖 T001
WHEN transitionTask('T001', 'completed')
THEN T002 自动从 'blocked' → 'pending'（如果所有依赖都满足）
```

### 级联更新

```
GIVEN Plan M1-001 有 3 个 Tasks（T001, T002, T003）
WHEN T003 完成（最后一个）
THEN Plan M1-001 progress_percentage 更新为 100%

GIVEN Milestone M1 有 3 个 Plans
WHEN M1-003 完成（最后一个）
THEN Milestone M1 progress_percentage 更新为 100%
```

## 4. 依赖

### 前置任务
- [M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)（需要 Database 类和表结构）

### 前置文档
- [docs/01-datamodel.md](../../docs/01-datamodel.md) Section 1.3 — 状态机定义
- [docs/03-datastream.md](../../docs/03-datastream.md) Section 3.1.2 — StatusManager 核心逻辑

### 前置工具
- WorkflowDatabase（已在 M1-002 实现）

## 5. 实施步骤

### 阶段 1: 定义状态转换规则（0.5 天）

**步骤**：

1. **在 shared-types 定义状态转换映射**
   ```bash
   touch packages/shared-types/src/status.ts
   ```

2. **定义 Plan 状态转换规则**
   ```typescript
   // packages/shared-types/src/status.ts
   export type PlanStatus =
     | 'pending'
     | 'in_progress'
     | 'paused'
     | 'completed'
     | 'cancelled';

   export type StatusTransitionMap<T extends string> = {
     [K in T]: T[];
   };

   export const PLAN_STATUS_TRANSITIONS: StatusTransitionMap<PlanStatus> = {
     pending: ['in_progress', 'cancelled'],
     in_progress: ['paused', 'completed', 'cancelled'],
     paused: ['in_progress', 'cancelled'],
     completed: [],
     cancelled: []
   };
   ```

3. **定义 Task 状态转换规则**
   ```typescript
   export type TaskStatus =
     | 'pending'
     | 'in_progress'
     | 'blocked'
     | 'completed';

   export const TASK_STATUS_TRANSITIONS: StatusTransitionMap<TaskStatus> = {
     pending: ['in_progress', 'blocked'],
     in_progress: ['blocked', 'completed'],
     blocked: ['pending', 'in_progress'],
     completed: []
   };
   ```

4. **定义依赖检查结果类型**
   ```typescript
   export interface DependencyCheckResult {
     canProceed: boolean;
     blockedBy: string[];
     message?: string;
   }
   ```

### 阶段 2: 实现 Plan 状态管理（1 天）

**步骤**：

1. **创建 StatusManager 类**
   ```bash
   touch packages/mcp-server/src/core/status-manager.ts
   ```

2. **实现 Plan 状态管理方法**
   ```typescript
   import type { WorkflowDatabase } from '../db';
   import type { Plan, PlanStatus } from '@workflow-mcp/shared-types';
   import {
     PLAN_STATUS_TRANSITIONS,
     type DependencyCheckResult
   } from '@workflow-mcp/shared-types';

   export class StatusManager {
     constructor(private db: WorkflowDatabase) {}

     // ============================================================
     // Plan Status Management
     // ============================================================

     canTransitionPlan(from: PlanStatus, to: PlanStatus): boolean {
       const validTransitions = PLAN_STATUS_TRANSITIONS[from];
       return validTransitions.includes(to);
     }

     getPlanValidTransitions(status: PlanStatus): PlanStatus[] {
       return PLAN_STATUS_TRANSITIONS[status];
     }

     transitionPlan(planId: string, toStatus: PlanStatus): void {
       const plan = this.db.get<Plan>(
         'SELECT * FROM plans WHERE id = ?',
         [planId]
       );

       if (!plan) {
         throw new Error(`Plan not found: ${planId}`);
       }

       if (!this.canTransitionPlan(plan.status, toStatus)) {
         throw new Error(
           `Invalid transition: ${plan.status} → ${toStatus} for plan ${planId}`
         );
       }

       // 检查依赖（如果转换到 in_progress）
       if (toStatus === 'in_progress') {
         const depCheck = this.checkPlanDependencies(planId);
         if (!depCheck.canProceed) {
           throw new Error(
             `Cannot start plan ${planId}: blocked by ${depCheck.blockedBy.join(', ')}`
           );
         }
       }

       // 更新状态
       this.db.exec(
         `UPDATE plans SET status = ?, updated_at = datetime('now') WHERE id = ?`,
         [toStatus, planId]
       );

       // 触发级联更新
       this.recalculateMilestoneProgress(plan.milestone);
     }

     checkPlanDependencies(planId: string): DependencyCheckResult {
       const plan = this.db.get<Plan>(
         'SELECT depends_on_plan_id FROM plans WHERE id = ?',
         [planId]
       );

       if (!plan || !plan.depends_on_plan_id) {
         return { canProceed: true, blockedBy: [] };
       }

       const depPlan = this.db.get<Plan>(
         'SELECT id, status FROM plans WHERE id = ?',
         [plan.depends_on_plan_id]
       );

       if (!depPlan || depPlan.status !== 'completed') {
         return {
           canProceed: false,
           blockedBy: [plan.depends_on_plan_id],
           message: `Blocked by: ${plan.depends_on_plan_id}`
         };
       }

       return { canProceed: true, blockedBy: [] };
     }

     canStartPlan(planId: string): boolean {
       const plan = this.db.get<Plan>(
         'SELECT status FROM plans WHERE id = ?',
         [planId]
       );

       if (!plan) return false;

       if (!this.canTransitionPlan(plan.status, 'in_progress')) {
         return false;
       }

       const depCheck = this.checkPlanDependencies(planId);
       return depCheck.canProceed;
     }
   }
   ```

### 阶段 3: 实现 Task 状态管理（1 天）

**步骤**：

1. **添加 Task 状态管理方法**
   ```typescript
   // StatusManager 类（续）

   // ============================================================
   // Task Status Management
   // ============================================================

   canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
     const validTransitions = TASK_STATUS_TRANSITIONS[from];
     return validTransitions.includes(to);
   }

   getTaskValidTransitions(status: TaskStatus): TaskStatus[] {
     return TASK_STATUS_TRANSITIONS[status];
   }

   transitionTask(taskId: string, toStatus: TaskStatus): void {
     const task = this.db.get<Task>(
       'SELECT * FROM tasks WHERE id = ?',
       [taskId]
     );

     if (!task) {
       throw new Error(`Task not found: ${taskId}`);
     }

     if (!this.canTransitionTask(task.status, toStatus)) {
       throw new Error(
         `Invalid transition: ${task.status} → ${toStatus} for task ${taskId}`
       );
     }

     // 检查依赖（如果转换到 in_progress）
     if (toStatus === 'in_progress') {
       const depCheck = this.checkTaskDependencies(taskId);
       if (!depCheck.canProceed) {
         throw new Error(
           `Cannot start task ${taskId}: blocked by ${depCheck.blockedBy.join(', ')}`
         );
       }
     }

     // 更新状态
     this.db.exec(
       `UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?`,
       [toStatus, taskId]
     );

     // 触发级联更新
     if (toStatus === 'completed') {
       this.onTaskCompleted(taskId);
     }

     // 更新 Plan 进度
     this.recalculatePlanProgress(task.plan_id);
   }

   checkTaskDependencies(taskId: string): DependencyCheckResult {
     const dependencies = this.db.query<{ depends_on_task_id: string }>(
       'SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?',
       [taskId]
     );

     if (dependencies.length === 0) {
       return { canProceed: true, blockedBy: [] };
     }

     const blockedBy: string[] = [];
     for (const dep of dependencies) {
       const depTask = this.db.get<Task>(
         'SELECT id, status FROM tasks WHERE id = ?',
         [dep.depends_on_task_id]
       );

       if (!depTask || depTask.status !== 'completed') {
         blockedBy.push(dep.depends_on_task_id);
       }
     }

     return {
       canProceed: blockedBy.length === 0,
       blockedBy,
       message: blockedBy.length > 0
         ? `Blocked by: ${blockedBy.join(', ')}`
         : undefined
     };
   }

   canStartTask(taskId: string): boolean {
     const task = this.db.get<Task>(
       'SELECT status FROM tasks WHERE id = ?',
       [taskId]
     );

     if (!task) return false;

     if (!this.canTransitionTask(task.status, 'in_progress')) {
       return false;
     }

     const depCheck = this.checkTaskDependencies(taskId);
     return depCheck.canProceed;
   }
   ```

### 阶段 4: 实现级联更新（1 天）

**步骤**：

1. **实现 Task 完成事件处理**
   ```typescript
   // StatusManager 类（续）

   private onTaskCompleted(taskId: string): void {
     // 查询依赖此任务的其他任务
     const blockedTasks = this.db.query<Task>(
       `SELECT t.* FROM tasks t
        JOIN task_dependencies td ON t.id = td.task_id
        WHERE td.depends_on_task_id = ? AND t.status = 'blocked'`,
       [taskId]
     );

     // 尝试解除阻塞
     for (const blockedTask of blockedTasks) {
       const depCheck = this.checkTaskDependencies(blockedTask.id);
       if (depCheck.canProceed) {
         this.transitionTask(blockedTask.id, 'pending');
       }
     }
   }

   private recalculatePlanProgress(planId: string): void {
     const stats = this.db.get<{ total: number; completed: number }>(
       `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
        FROM tasks
        WHERE plan_id = ?`,
       [planId]
     );

     if (!stats || stats.total === 0) return;

     const percentage = Math.round((stats.completed / stats.total) * 100);

     this.db.exec(
       `UPDATE plans SET progress_percentage = ?, updated_at = datetime('now') WHERE id = ?`,
       [percentage, planId]
     );

     // 如果所有任务完成，自动完成 Plan
     if (percentage === 100) {
       const plan = this.db.get<Plan>(
         'SELECT status FROM plans WHERE id = ?',
         [planId]
       );
       if (plan && plan.status === 'in_progress') {
         this.transitionPlan(planId, 'completed');
       }
     }
   }

   private recalculateMilestoneProgress(milestone: string): void {
     const stats = this.db.get<{ total: number; completed: number }>(
       `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
        FROM plans
        WHERE milestone = ?`,
       [milestone]
     );

     if (!stats || stats.total === 0) return;

     const percentage = Math.round((stats.completed / stats.total) * 100);

     this.db.exec(
       `UPDATE milestones
        SET total_plans = ?, completed_plans = ?, progress_percentage = ?, updated_at = datetime('now')
        WHERE milestone = ?`,
       [stats.total, stats.completed, percentage, milestone]
     );
   }
   ```

### 阶段 5: 编写测试（1 天）

**步骤**：

1. **单元测试**（`packages/mcp-server/src/core/status-manager.test.ts`）
   ```typescript
   import { describe, it, expect, beforeEach, afterEach } from 'vitest';
   import { WorkflowDatabase } from '../db';
   import { StatusManager } from './status-manager';

   describe('StatusManager', () => {
     let db: WorkflowDatabase;
     let manager: StatusManager;

     beforeEach(() => {
       db = new WorkflowDatabase(':memory:');
       db.initialize();
       manager = new StatusManager(db);

       // Setup test data
       db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
       db.exec("INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')");
     });

     afterEach(() => {
       db.close();
     });

     describe('Plan Status Transitions', () => {
       it('should allow pending → in_progress', () => {
         expect(manager.canTransitionPlan('pending', 'in_progress')).toBe(true);
       });

       it('should not allow pending → completed', () => {
         expect(manager.canTransitionPlan('pending', 'completed')).toBe(false);
       });

       it('should transition plan status', () => {
         db.exec("INSERT INTO plans (id, title, milestone, status) VALUES ('M1-001', 'Plan 1', 'M1', 'pending')");

         manager.transitionPlan('M1-001', 'in_progress');

         const plan = db.get<{ status: string }>('SELECT status FROM plans WHERE id = ?', ['M1-001']);
         expect(plan?.status).toBe('in_progress');
       });
     });

     describe('Task Status Transitions', () => {
       beforeEach(() => {
         db.exec("INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')");
         db.exec("INSERT INTO tasks (id, plan_id, title, status) VALUES ('T001', 'M1-001', 'Task 1', 'pending')");
       });

       it('should allow pending → in_progress', () => {
         expect(manager.canTransitionTask('pending', 'in_progress')).toBe(true);
       });

       it('should transition task status', () => {
         manager.transitionTask('T001', 'in_progress');

         const task = db.get<{ status: string }>('SELECT status FROM tasks WHERE id = ?', ['T001']);
         expect(task?.status).toBe('in_progress');
       });
     });

     describe('Dependency Resolution', () => {
       it('should check plan dependencies', () => {
         db.exec("INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')");
         db.exec("INSERT INTO plans (id, title, milestone, depends_on_plan_id) VALUES ('M1-002', 'Plan 2', 'M1', 'M1-001')");

         expect(manager.canStartPlan('M1-002')).toBe(false);

         manager.transitionPlan('M1-001', 'in_progress');
         manager.transitionPlan('M1-001', 'completed');

         expect(manager.canStartPlan('M1-002')).toBe(true);
       });

       it('should check task dependencies', () => {
         db.exec("INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')");
         db.exec("INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')");
         db.exec("INSERT INTO tasks (id, plan_id, title, status) VALUES ('T002', 'M1-001', 'Task 2', 'blocked')");
         db.exec("INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T002', 'T001')");

         expect(manager.canStartTask('T002')).toBe(false);

         manager.transitionTask('T001', 'in_progress');
         manager.transitionTask('T001', 'completed');

         expect(manager.canStartTask('T002')).toBe(true);
       });
     });

     describe('Cascade Updates', () => {
       it('should update plan progress when task completes', () => {
         db.exec("INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')");
         db.exec("INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')");
         db.exec("INSERT INTO tasks (id, plan_id, title) VALUES ('T002', 'M1-001', 'Task 2')");

         manager.transitionTask('T001', 'in_progress');
         manager.transitionTask('T001', 'completed');

         const plan = db.get<{ progress_percentage: number }>(
           'SELECT progress_percentage FROM plans WHERE id = ?',
           ['M1-001']
         );

         expect(plan?.progress_percentage).toBe(50);
       });

       it('should update milestone progress when plan completes', () => {
         db.exec("INSERT INTO plans (id, title, milestone, status) VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress')");

         manager.transitionPlan('M1-001', 'completed');

         const milestone = db.get<{ progress_percentage: number; completed_plans: number }>(
           'SELECT progress_percentage, completed_plans FROM milestones WHERE milestone = ?',
           ['M1']
         );

         expect(milestone?.completed_plans).toBe(1);
         expect(milestone?.progress_percentage).toBe(100);
       });
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/shared-types/
└── src/
    └── status.ts                       # 状态转换规则

packages/mcp-server/
├── src/
│   └── core/
│       ├── status-manager.ts           # StatusManager 类实现
│       └── status-manager.test.ts      # 单元测试
```

## 7. 回滚计划

**失败场景**：状态转换逻辑错误导致非法状态
- **恢复方案**：通过数据库事务回滚状态变更

## 8. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 循环依赖未检测 | 系统死锁 | 在创建依赖时检测循环（拓扑排序） |
| 并发状态变更冲突 | 数据不一致 | 使用数据库事务 + 乐观锁 |
| 状态机规则复杂度高 | 维护困难 | 使用数据驱动的状态转换表 |

## 9. 完成检查清单

- [ ] PLAN_STATUS_TRANSITIONS 定义完成
- [ ] TASK_STATUS_TRANSITIONS 定义完成
- [ ] StatusManager 类实现完成
- [ ] Plan 状态管理方法实现完成
- [ ] Task 状态管理方法实现完成
- [ ] 依赖检查方法实现完成
- [ ] 级联更新方法实现完成
- [ ] 单元测试通过（覆盖率 > 80%）
- [ ] `pnpm -F mcp-server test` 通过

## 10. 参考

- [docs/01-datamodel.md](../../docs/01-datamodel.md) Section 1.3 — 状态机定义
- [docs/03-datastream.md](../../docs/03-datastream.md) Section 3.1.2 — StatusManager 逻辑
- [dev/ADR.md](../ADR.md) — ADR-002: 状态机 + 事件触发器
- [有限状态机设计模式](https://en.wikipedia.org/wiki/Finite-state_machine)
