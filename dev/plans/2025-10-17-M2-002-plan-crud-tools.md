# M2-002: Plan CRUD 工具

> **创建日期**：2025-10-17
> **里程碑**：M2 核心功能
> **功能清单**：M2-F002
> **状态**：待执行
> **预计工期**：2-3 天

> **必读文档**：
> - [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义（Section 2.1.1）
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — plans 表结构与状态机
> - [docs/03-datastream.md](../../docs/03-datastream.md) — 状态变更触发机制
> - [docs/06-workflow.md](../../docs/06-workflow.md) — Plan 创建流程（Section 6.2.2）

---

## 1. 目标

实现 Plan CRUD 的 3 个 MCP Tools：create-plan, update-plan-status, link-plan-to-milestone

## 2. 背景与动机

**为什么需要这些工具**：
1. **Plan 是执行单元**：从功能清单创建 Plan（what → how 的转换）
2. **状态驱动开发**：update-plan-status 触发级联更新（里程碑进度、Markdown 导出）
3. **自动关联**：create-plan 自动关联 Functionality 和 Milestone

**核心设计理念**：
- **从功能创建**：create-plan 支持 functionality_id 参数（自动关联功能清单）
- **状态管理器集成**：update-plan-status 使用 StatusManager 校验状态转换
- **依赖检查**：状态转换前检查前置 Plan 是否完成

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN Milestone M1 有功能清单 'M1-F001'
WHEN 调用 create-plan({ plan_id: 'M1-001', functionality_id: 'M1-F001', ... })
THEN 创建 Plan + 自动关联 Functionality + 自动关联 Milestone

GIVEN Plan M1-001 状态为 'pending'，依赖的 Plan M1-000 已完成
WHEN 调用 update-plan-status({ plan_id: 'M1-001', status: 'in_progress' })
THEN Plan 状态更新为 'in_progress'，StatusManager 记录历史

GIVEN Plan M1-001 依赖 M1-000，但 M1-000 状态为 'pending'
WHEN 调用 update-plan-status({ plan_id: 'M1-001', status: 'in_progress' })
THEN 返回错误：前置 Plan 未完成

GIVEN Plan M1-001 状态变为 'completed'
WHEN StatusManager 触发级联更新
THEN Milestone M1 进度自动重新计算
```

## 4. 依赖

### 前置任务
- [✅ M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [✅ M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)
- [✅ M1-003: StatusManager 状态机](./M1-003-status-manager.md)
- [✅ M1-004: MCP Server 基础框架](./M1-004-mcp-framework.md)
- [M2-001: MVP & Milestone 管理工具](./2025-10-17-M2-001-mvp-milestone-tools.md)（并行开发）

### 前置文档
- [docs/02-interface.md](../../docs/02-interface.md) — create-plan 接口定义
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — plans 表字段说明

### 前置工具
- WorkflowDatabase（来自 M1-002）
- StatusManager（来自 M1-003）
- linkFunctionalityToPlan（来自 M2-001）

## 5. 实施步骤

### 阶段 1: 定义 TypeScript 接口（0.5 天）

**步骤**：

1. **在 `packages/shared-types/src/plan.ts` 定义接口**
   ```typescript
   export type PlanStatus = 'pending' | 'in_progress' | 'paused' | 'completed' | 'cancelled';
   export type Milestone = 'M1' | 'M2' | 'M3' | 'M4';

   export interface Plan {
     id: string;
     title: string;
     milestone: Milestone;
     status: PlanStatus;
     goal?: string;
     priority: number;
     progress_percentage: number;
     depends_on_plan_id?: string | null;
     blocked_by_adr?: string | null;
     blocked_at?: string | null;
     cancelled_reason?: string | null;
     cancelled_at?: string | null;
     approval_status?: 'pending_review' | 'approved' | 'rejected' | null;
     approved_by?: string | null;
     approved_at?: string | null;
     rejection_reason?: string | null;
     created_at: string;
     updated_at: string;
   }
   ```

2. **定义 Zod schemas**
   创建 `packages/mcp-server/src/tools/schemas/plan.ts`
   ```typescript
   import { z } from 'zod';

   export const CreatePlanSchema = z.object({
     plan_id: z.string(),
     title: z.string(),
     milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
     goal: z.string().optional(),
     priority: z.number().min(0).max(4).optional().default(2),
     functionality_id: z.string().optional()
   });

   export const UpdatePlanStatusSchema = z.object({
     plan_id: z.string(),
     status: z.enum(['pending', 'in_progress', 'paused', 'completed', 'cancelled']),
     reason: z.string().optional()
   });

   export const LinkPlanToMilestoneSchema = z.object({
     plan_id: z.string(),
     milestone: z.enum(['M1', 'M2', 'M3', 'M4'])
   });
   ```

### 阶段 2: 实现 create-plan 工具（1 天）

**步骤**：

1. **创建 `packages/mcp-server/src/tools/plan-crud.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { CreatePlanSchema } from './schemas/plan.js';
   import { linkFunctionalityToPlan } from './mvp-milestone-crud.js';

   export async function createPlan(db: Database.Database, input: unknown) {
     const validated = CreatePlanSchema.parse(input);
     const now = new Date().toISOString();

     // 1. 创建 Plan 记录
     const transaction = db.transaction(() => {
       db.prepare(`
         INSERT INTO plans
         (id, title, milestone, status, goal, priority,
          progress_percentage, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?, 0, ?, ?)
       `).run(
         validated.plan_id,
         validated.title,
         validated.milestone,
         validated.goal || null,
         validated.priority,
         now,
         now
       );

       // 2. 如果提供 functionality_id，自动关联功能清单
       if (validated.functionality_id) {
         db.prepare(`
           UPDATE milestone_functionalities
           SET plan_id = ?, updated_at = ?
           WHERE id = ?
         `).run(validated.plan_id, now, validated.functionality_id);
       }

       // 3. 更新 Milestone 的 total_plans
       db.prepare(`
         UPDATE milestones
         SET total_plans = total_plans + 1,
             updated_at = ?
         WHERE milestone = ?
       `).run(now, validated.milestone);

       return {
         linked_functionality: validated.functionality_id || null
       };
     });

     const result = transaction();

     return {
       success: true,
       plan_id: validated.plan_id,
       message: `成功创建计划 ${validated.plan_id}`,
       linked_functionality: result.linked_functionality
     };
   }
   ```

2. **添加前置依赖检查**
   ```typescript
   // 在 create-plan 内部添加依赖检查逻辑
   function checkPlanDependencies(db: Database.Database, planId: string): boolean {
     const plan = db.prepare('SELECT depends_on_plan_id FROM plans WHERE id = ?')
       .get(planId) as { depends_on_plan_id: string | null };

     if (!plan.depends_on_plan_id) {
       return true; // 无依赖
     }

     const dependsOn = db.prepare('SELECT status FROM plans WHERE id = ?')
       .get(plan.depends_on_plan_id) as { status: string };

     return dependsOn.status === 'completed';
   }
   ```

### 阶段 3: 实现 update-plan-status 工具（1 天）

**步骤**：

1. **实现状态更新逻辑（集成 StatusManager）**
   ```typescript
   import { StatusManager } from '../core/status-manager.js';

   export async function updatePlanStatus(
     db: Database.Database,
     statusManager: StatusManager,
     input: unknown
   ) {
     const validated = UpdatePlanStatusSchema.parse(input);

     // 1. 获取当前 Plan
     const plan = db.prepare('SELECT * FROM plans WHERE id = ?')
       .get(validated.plan_id) as Plan;

     if (!plan) {
       throw new Error(`Plan ${validated.plan_id} 不存在`);
     }

     // 2. 使用 StatusManager 校验状态转换
     const isValid = statusManager.isValidPlanTransition(
       plan.status,
       validated.status
     );

     if (!isValid) {
       throw new Error(
         `非法状态转换: ${plan.status} → ${validated.status}`
       );
     }

     // 3. 如果转换到 in_progress，检查依赖
     if (validated.status === 'in_progress' && plan.depends_on_plan_id) {
       const dependsOn = db.prepare('SELECT status FROM plans WHERE id = ?')
         .get(plan.depends_on_plan_id) as { status: string };

       if (dependsOn.status !== 'completed') {
         throw new Error(
           `前置计划 ${plan.depends_on_plan_id} 未完成（当前状态：${dependsOn.status}）`
         );
       }
     }

     // 4. 执行状态更新（使用 StatusManager）
     await statusManager.updatePlanStatus(
       validated.plan_id,
       validated.status,
       validated.reason
     );

     // 5. 触发级联更新
     const cascadedUpdates = [];

     // 5.1 重新计算 Milestone 进度
     const milestone = db.prepare(`
       SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
       FROM plans
       WHERE milestone = ?
     `).get(plan.milestone) as { total: number; completed: number };

     const progress = Math.round((milestone.completed / milestone.total) * 100);

     db.prepare(`
       UPDATE milestones
       SET completed_plans = ?,
           progress_percentage = ?,
           updated_at = ?
       WHERE milestone = ?
     `).run(
       milestone.completed,
       progress,
       new Date().toISOString(),
       plan.milestone
     );

     cascadedUpdates.push({
       type: 'milestone_progress',
       target: plan.milestone
     });

     return {
       success: true,
       message: `成功更新计划 ${validated.plan_id} 状态为 ${validated.status}`,
       cascaded_updates: cascadedUpdates
     };
   }
   ```

2. **StatusManager 集成**
   在 `packages/mcp-server/src/core/status-manager.ts` 添加方法：
   ```typescript
   export class StatusManager {
     // Plan 状态转换规则
     private static PLAN_TRANSITIONS: Record<string, string[]> = {
       'pending': ['in_progress', 'cancelled'],
       'in_progress': ['paused', 'completed', 'cancelled'],
       'paused': ['in_progress', 'cancelled'],
       'completed': [],
       'cancelled': []
     };

     isValidPlanTransition(from: string, to: string): boolean {
       return StatusManager.PLAN_TRANSITIONS[from]?.includes(to) || false;
     }

     async updatePlanStatus(
       planId: string,
       newStatus: string,
       reason?: string
     ): Promise<void> {
       const plan = this.db.prepare('SELECT status FROM plans WHERE id = ?')
         .get(planId) as { status: string };

       // 校验转换
       if (!this.isValidPlanTransition(plan.status, newStatus)) {
         throw new Error(`非法状态转换: ${plan.status} → ${newStatus}`);
       }

       const now = new Date().toISOString();

       // 事务：更新状态 + 记录历史
       const transaction = this.db.transaction(() => {
         this.db.prepare(`
           UPDATE plans
           SET status = ?, updated_at = ?
           WHERE id = ?
         `).run(newStatus, now, planId);

         this.db.prepare(`
           INSERT INTO status_history
           (entity_type, entity_id, old_status, new_status, reason, changed_by, changed_at)
           VALUES ('plan', ?, ?, ?, ?, 'system', ?)
         `).run(planId, plan.status, newStatus, reason || null, now);
       });

       transaction();
     }
   }
   ```

### 阶段 4: 实现 link-plan-to-milestone 工具（0.5 天）

**步骤**：

1. **实现关联逻辑**
   ```typescript
   export async function linkPlanToMilestone(db: Database.Database, input: unknown) {
     const validated = LinkPlanToMilestoneSchema.parse(input);
     const now = new Date().toISOString();

     // 更新 Plan 的 milestone 字段
     db.prepare(`
       UPDATE plans
       SET milestone = ?, updated_at = ?
       WHERE id = ?
     `).run(validated.milestone, now, validated.plan_id);

     // 重新计算 Milestone 进度
     const stats = db.prepare(`
       SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
       FROM plans
       WHERE milestone = ?
     `).get(validated.milestone) as { total: number; completed: number };

     const progress = stats.total > 0
       ? Math.round((stats.completed / stats.total) * 100)
       : 0;

     db.prepare(`
       UPDATE milestones
       SET total_plans = ?,
           completed_plans = ?,
           progress_percentage = ?,
           updated_at = ?
       WHERE milestone = ?
     `).run(
       stats.total,
       stats.completed,
       progress,
       now,
       validated.milestone
     );

     return {
       success: true,
       message: `成功关联计划 ${validated.plan_id} 到里程碑 ${validated.milestone}`,
       milestone_progress: progress
     };
   }
   ```

### 阶段 5: 编写测试（1 天）

**步骤**：

1. **单元测试**
   创建 `packages/mcp-server/tests/tools/plan-crud.test.ts`
   ```typescript
   import { describe, it, expect, beforeEach } from 'vitest';
   import Database from 'better-sqlite3';
   import { createPlan, updatePlanStatus } from '../../src/tools/plan-crud.js';
   import { StatusManager } from '../../src/core/status-manager.js';

   describe('Plan CRUD Tools', () => {
     let db: Database.Database;
     let statusManager: StatusManager;

     beforeEach(() => {
       db = new Database(':memory:');
       // 初始化 schema
       statusManager = new StatusManager(db);
     });

     it('should create plan with functionality_id', async () => {
       // 先创建 MVP 和功能清单
       // ...

       const result = await createPlan(db, {
         plan_id: 'M1-001',
         title: 'Test Plan',
         milestone: 'M1',
         functionality_id: 'M1-F001'
       });

       expect(result.success).toBe(true);
       expect(result.linked_functionality).toBe('M1-F001');

       // 验证功能关联
       const func = db.prepare('SELECT plan_id FROM milestone_functionalities WHERE id = ?')
         .get('M1-F001') as { plan_id: string };
       expect(func.plan_id).toBe('M1-001');
     });

     it('should update plan status with StatusManager', async () => {
       await createPlan(db, { plan_id: 'M1-001', title: 'Test', milestone: 'M1' });

       const result = await updatePlanStatus(db, statusManager, {
         plan_id: 'M1-001',
         status: 'in_progress'
       });

       expect(result.success).toBe(true);

       // 验证状态更新
       const plan = db.prepare('SELECT status FROM plans WHERE id = ?')
         .get('M1-001') as { status: string };
       expect(plan.status).toBe('in_progress');

       // 验证历史记录
       const history = db.prepare(`
         SELECT * FROM status_history
         WHERE entity_type = 'plan' AND entity_id = ?
       `).get('M1-001');
       expect(history).toBeDefined();
     });

     it('should reject invalid status transition', async () => {
       await createPlan(db, { plan_id: 'M1-001', title: 'Test', milestone: 'M1' });

       // pending → completed 是非法转换
       await expect(
         updatePlanStatus(db, statusManager, {
           plan_id: 'M1-001',
           status: 'completed'
         })
       ).rejects.toThrow('非法状态转换');
     });

     it('should check dependencies before starting plan', async () => {
       // 创建两个 Plan，M1-002 依赖 M1-001
       await createPlan(db, { plan_id: 'M1-001', title: 'Base', milestone: 'M1' });
       await createPlan(db, { plan_id: 'M1-002', title: 'Dependent', milestone: 'M1' });

       db.prepare('UPDATE plans SET depends_on_plan_id = ? WHERE id = ?')
         .run('M1-001', 'M1-002');

       // M1-001 未完成，M1-002 不能开始
       await expect(
         updatePlanStatus(db, statusManager, {
           plan_id: 'M1-002',
           status: 'in_progress'
         })
       ).rejects.toThrow('前置计划 M1-001 未完成');
     });

     it('should update milestone progress when plan completed', async () => {
       await createPlan(db, { plan_id: 'M1-001', title: 'Test', milestone: 'M1' });
       await updatePlanStatus(db, statusManager, {
         plan_id: 'M1-001',
         status: 'in_progress'
       });
       await updatePlanStatus(db, statusManager, {
         plan_id: 'M1-001',
         status: 'completed'
       });

       // 验证 Milestone 进度
       const milestone = db.prepare('SELECT * FROM milestones WHERE milestone = ?')
         .get('M1') as any;
       expect(milestone.completed_plans).toBe(1);
       expect(milestone.progress_percentage).toBe(100); // 1/1 = 100%
     });
   });
   ```

2. **集成测试**
   创建 `packages/mcp-server/tests/integration/plan-workflow.test.ts`
   ```typescript
   describe('Plan Workflow Integration', () => {
     it('should complete Plan creation flow from Functionality', async () => {
       // 1. 创建 MVP
       await createMvp(db, { /* ... */ });

       // 2. 从功能清单创建 Plan
       const planResult = await createPlan(db, {
         plan_id: 'M1-001',
         title: 'Monorepo 基础设施',
         milestone: 'M1',
         functionality_id: 'M1-F001',
         priority: 0
       });

       expect(planResult.linked_functionality).toBe('M1-F001');

       // 3. 开始执行 Plan
       await updatePlanStatus(db, statusManager, {
         plan_id: 'M1-001',
         status: 'in_progress'
       });

       // 4. 完成 Plan
       await updatePlanStatus(db, statusManager, {
         plan_id: 'M1-001',
         status: 'completed'
       });

       // 5. 验证 Milestone 进度更新
       const milestone = db.prepare('SELECT progress_percentage FROM milestones WHERE milestone = ?')
         .get('M1') as { progress_percentage: number };
       expect(milestone.progress_percentage).toBeGreaterThan(0);
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/
├── shared-types/
│   └── src/
│       └── plan.ts                             # Plan 类型定义
│
├── mcp-server/
│   ├── src/
│   │   ├── tools/
│   │   │   ├── schemas/
│   │   │   │   └── plan.ts                     # Zod schemas
│   │   │   └── plan-crud.ts                    # 3 个工具实现
│   │   ├── core/
│   │   │   └── status-manager.ts               # StatusManager（修改）
│   │   └── index.ts                            # 工具注册（修改）
│   └── tests/
│       ├── tools/
│       │   └── plan-crud.test.ts               # 单元测试
│       └── integration/
│           └── plan-workflow.test.ts           # 集成测试
```

### 会影响的模块

- **StatusManager**（M1-003）：新增 Plan 状态转换逻辑
- **MCP Server**（M1-004）：注册新工具
- **linkFunctionalityToPlan**（M2-001）：create-plan 内部调用

## 7. 测试计划

### 单元测试

- [ ] create-plan: 创建 Plan（不关联功能）
- [ ] create-plan: 创建 Plan + 自动关联功能
- [ ] create-plan: 自动更新 Milestone total_plans
- [ ] update-plan-status: pending → in_progress
- [ ] update-plan-status: in_progress → completed
- [ ] update-plan-status: 非法转换（pending → completed）
- [ ] update-plan-status: 依赖检查（前置 Plan 未完成）
- [ ] update-plan-status: 自动更新 Milestone 进度
- [ ] link-plan-to-milestone: 关联计划到里程碑

### 集成测试

- [ ] 完整流程：create-mvp → create-plan → update-plan-status → 完成 Plan → Milestone 进度更新

## 8. 回滚计划

**失败场景 1**：状态转换失败
- **恢复方案**：事务回滚，Plan 状态保持不变

**失败场景 2**：依赖检查失败
- **恢复方案**：返回错误信息，用户等待前置 Plan 完成

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 状态转换规则不完整 | 非法状态 | 使用 StatusManager 集中管理规则 |
| 依赖检查漏洞 | 循环依赖 | 在 create-plan 时校验依赖图 |
| Milestone 进度计算错误 | 进度不准确 | 使用 SQL 聚合查询，避免手动计算 |

## 10. 完成检查清单

- [ ] Plan 类型定义完成
- [ ] Zod schemas 定义完成
- [ ] 3 个工具实现完成
- [ ] StatusManager 集成完成
- [ ] 所有工具注册到 MCP Server
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试通过
- [ ] 依赖检查逻辑正确

## 11. 参考

- [docs/02-interface.md](../../docs/02-interface.md#211-plan-crud) — 工具接口定义
- [docs/01-datamodel.md](../../docs/01-datamodel.md#111-plans-表) — plans 表结构
- [docs/06-workflow.md](../../docs/06-workflow.md#622-阶段-1确认-mvp创建-m1-的第一个-plan) — Plan 创建流程
- [M1-003: StatusManager 状态机](./M1-003-status-manager.md) — 状态管理器设计
