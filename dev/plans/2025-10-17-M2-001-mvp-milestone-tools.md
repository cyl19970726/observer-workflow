# M2-001: MVP & Milestone 管理工具

> **创建日期**：2025-10-17
> **里程碑**：M2 核心功能
> **功能清单**：M2-F001
> **状态**：待执行
> **预计工期**：2-3 天

> **必读文档**：
> - [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义（Section 2.1.0）
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型（mvps, milestones, milestone_functionalities 表）
> - [docs/03-datastream.md](../../docs/03-datastream.md) — 数据流设计
> - [docs/06-workflow.md](../../docs/06-workflow.md) — 完整工作流程（Section 6.2.1 - Phase 0: MVP 初始化）

---

## 1. 目标

实现 MVP & Milestone 管理的 6 个 MCP Tools：create-mvp, create-milestone, update-milestone, add-functionality, update-functionality, link-functionality-to-plan

## 2. 背景与动机

**为什么需要这些工具**：
1. **Phase 0 初始化**：create-mvp 是项目启动时的第一个工具（创建 MVP + 所有 Milestones + 功能清单）
2. **功能清单管理**：Milestone 的功能清单是 Plan 的来源（功能→计划的映射关系）
3. **进度追踪**：功能清单的 plan_id 字段标记哪些功能已创建计划

**核心设计理念**：
- **一次性创建**：create-mvp 包含所有 Milestones 和功能清单（避免多次调用）
- **功能优先**：先定义功能清单（what to do），再创建计划（how to do）
- **自动关联**：创建 Plan 时自动关联 Functionality（通过 functionality_id 参数）

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 新项目初始化
WHEN 调用 create-mvp 工具
THEN 创建 1 个 MVP + 4 个 Milestones + 12 个功能清单项

GIVEN M1 的功能清单 'M1-F001'
WHEN 调用 link-functionality-to-plan({ functionality_id: 'M1-F001', plan_id: 'M1-001' })
THEN milestone_functionalities 表的 plan_id 字段更新为 'M1-001'

GIVEN Milestone M1
WHEN 调用 list-functionalities({ milestone: 'M1', has_plan: false })
THEN 返回所有未创建计划的功能清单项（plan_id = NULL）
```

## 4. 依赖

### 前置任务
- [✅ M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [✅ M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)
- [✅ M1-004: MCP Server 基础框架](./M1-004-mcp-framework.md)

### 前置文档
- [docs/02-interface.md](../../docs/02-interface.md) — 完整的工具接口定义
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — mvps, milestones, milestone_functionalities 表结构

### 前置工具
- WorkflowDatabase（来自 M1-002）
- ToolRegistry（来自 M1-004）

## 5. 实施步骤

### 阶段 1: 定义 TypeScript 接口（0.5 天）

**步骤**：

1. **在 `packages/shared-types/src/mvp.ts` 定义接口**
   ```typescript
   export interface MVP {
     id: string;
     title: string;
     description?: string;
     created_at: string;
     updated_at: string;
   }

   export interface Milestone {
     milestone: string;
     mvp_id: string;
     title: string;
     description?: string;
     target_date?: string;
     total_plans: number;
     completed_plans: number;
     progress_percentage: number;
     created_at: string;
     updated_at: string;
   }

   export interface MilestoneFunctionality {
     id: string;
     milestone: string;
     title: string;
     description?: string;
     sequence: number;
     plan_id?: string | null;
     created_at: string;
     updated_at: string;
   }
   ```

2. **在 `packages/shared-types/src/index.ts` 导出**
   ```typescript
   export * from './mvp.js';
   export * from './milestone.js';
   ```

3. **定义 Zod schemas（用于输入验证）**
   创建 `packages/mcp-server/src/tools/schemas/mvp-milestone.ts`
   ```typescript
   import { z } from 'zod';

   export const CreateMvpSchema = z.object({
     title: z.string(),
     description: z.string().optional(),
     milestones: z.array(z.object({
       milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
       title: z.string(),
       description: z.string().optional(),
       target_date: z.string().optional(),
       functionalities: z.array(z.object({
         title: z.string(),
         description: z.string().optional(),
         sequence: z.number().optional()
       }))
     }))
   });

   export const CreateMilestoneSchema = z.object({
     milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
     title: z.string(),
     description: z.string().optional(),
     target_date: z.string().optional()
   });

   export const AddFunctionalitySchema = z.object({
     milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
     title: z.string(),
     description: z.string().optional(),
     sequence: z.number().optional()
   });

   export const LinkFunctionalityToPlanSchema = z.object({
     functionality_id: z.string(),
     plan_id: z.string()
   });
   ```

### 阶段 2: 实现 create-mvp 工具（1 天）

**步骤**：

1. **创建 `packages/mcp-server/src/tools/mvp-milestone-crud.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { CreateMvpSchema } from './schemas/mvp-milestone.js';

   export async function createMvp(db: Database.Database, input: unknown) {
     // 1. 验证输入
     const validated = CreateMvpSchema.parse(input);

     // 2. 生成 MVP ID
     const mvpId = `mvp-${Date.now()}`;
     const now = new Date().toISOString();

     // 3. 使用事务批量创建
     const transaction = db.transaction(() => {
       // 创建 MVP
       db.prepare(`
         INSERT INTO mvps (id, title, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
       `).run(mvpId, validated.title, validated.description || null, now, now);

       let totalFunctionalities = 0;

       // 创建所有 Milestones 和功能清单
       for (const milestone of validated.milestones) {
         db.prepare(`
           INSERT INTO milestones
           (milestone, mvp_id, title, description, target_date,
            total_plans, completed_plans, progress_percentage,
            created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
         `).run(
           milestone.milestone,
           mvpId,
           milestone.title,
           milestone.description || null,
           milestone.target_date || null,
           now,
           now
         );

         // 创建功能清单
         for (const [index, func] of milestone.functionalities.entries()) {
           const funcId = `${milestone.milestone}-F${String(index + 1).padStart(3, '0')}`;
           db.prepare(`
             INSERT INTO milestone_functionalities
             (id, milestone, title, description, sequence, plan_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
           `).run(
             funcId,
             milestone.milestone,
             func.title,
             func.description || null,
             func.sequence || index + 1,
             now,
             now
           );
           totalFunctionalities++;
         }
       }

       return {
         mvpId,
         milestonesCreated: validated.milestones.length,
         functionalitiesCreated: totalFunctionalities
       };
     });

     const result = transaction();

     return {
       success: true,
       mvp_id: result.mvpId,
       milestones_created: result.milestonesCreated,
       functionalities_created: result.functionalitiesCreated,
       message: `成功创建 MVP，包含 ${result.milestonesCreated} 个里程碑和 ${result.functionalitiesCreated} 个功能清单`
     };
   }
   ```

2. **注册到 MCP Server**
   在 `packages/mcp-server/src/index.ts` 注册工具：
   ```typescript
   import { createMvp } from './tools/mvp-milestone-crud.js';

   server.setRequestHandler(CallToolRequestSchema, async (request) => {
     if (request.params.name === 'create-mvp') {
       return {
         content: [{
           type: 'text',
           text: JSON.stringify(await createMvp(db, request.params.arguments))
         }]
       };
     }
     // ... 其他工具
   });
   ```

### 阶段 3: 实现其他工具（1 天）

**步骤**：

1. **实现 create-milestone**
   ```typescript
   export async function createMilestone(db: Database.Database, input: unknown) {
     const validated = CreateMilestoneSchema.parse(input);
     const now = new Date().toISOString();

     // 获取默认 MVP ID（假设只有一个 MVP）
     const mvp = db.prepare('SELECT id FROM mvps LIMIT 1').get() as { id: string };

     db.prepare(`
       INSERT INTO milestones
       (milestone, mvp_id, title, description, target_date,
        total_plans, completed_plans, progress_percentage,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
     `).run(
       validated.milestone,
       mvp.id,
       validated.title,
       validated.description || null,
       validated.target_date || null,
       now,
       now
     );

     return {
       success: true,
       milestone: validated.milestone,
       message: `成功创建里程碑 ${validated.milestone}`
     };
   }
   ```

2. **实现 update-milestone**
   ```typescript
   export async function updateMilestone(db: Database.Database, input: unknown) {
     const validated = UpdateMilestoneSchema.parse(input);
     const now = new Date().toISOString();

     const updates: string[] = [];
     const params: any[] = [];

     if (validated.title) {
       updates.push('title = ?');
       params.push(validated.title);
     }
     if (validated.description !== undefined) {
       updates.push('description = ?');
       params.push(validated.description);
     }
     if (validated.target_date !== undefined) {
       updates.push('target_date = ?');
       params.push(validated.target_date);
     }

     updates.push('updated_at = ?');
     params.push(now);
     params.push(validated.milestone);

     db.prepare(`
       UPDATE milestones
       SET ${updates.join(', ')}
       WHERE milestone = ?
     `).run(...params);

     return {
       success: true,
       message: `成功更新里程碑 ${validated.milestone}`
     };
   }
   ```

3. **实现 add-functionality**
   ```typescript
   export async function addFunctionality(db: Database.Database, input: unknown) {
     const validated = AddFunctionalitySchema.parse(input);
     const now = new Date().toISOString();

     // 生成 functionality ID
     const count = db.prepare(`
       SELECT COUNT(*) as count FROM milestone_functionalities
       WHERE milestone = ?
     `).get(validated.milestone) as { count: number };

     const funcId = `${validated.milestone}-F${String(count.count + 1).padStart(3, '0')}`;

     db.prepare(`
       INSERT INTO milestone_functionalities
       (id, milestone, title, description, sequence, plan_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
     `).run(
       funcId,
       validated.milestone,
       validated.title,
       validated.description || null,
       validated.sequence || count.count + 1,
       now,
       now
     );

     return {
       success: true,
       functionality_id: funcId,
       message: `成功添加功能 ${funcId}`
     };
   }
   ```

4. **实现 update-functionality**
   ```typescript
   export async function updateFunctionality(db: Database.Database, input: unknown) {
     const validated = UpdateFunctionalitySchema.parse(input);
     const now = new Date().toISOString();

     const updates: string[] = [];
     const params: any[] = [];

     if (validated.title) {
       updates.push('title = ?');
       params.push(validated.title);
     }
     if (validated.description !== undefined) {
       updates.push('description = ?');
       params.push(validated.description);
     }
     if (validated.sequence !== undefined) {
       updates.push('sequence = ?');
       params.push(validated.sequence);
     }

     updates.push('updated_at = ?');
     params.push(now);
     params.push(validated.functionality_id);

     db.prepare(`
       UPDATE milestone_functionalities
       SET ${updates.join(', ')}
       WHERE id = ?
     `).run(...params);

     return {
       success: true,
       message: `成功更新功能 ${validated.functionality_id}`
     };
   }
   ```

5. **实现 link-functionality-to-plan**
   ```typescript
   export async function linkFunctionalityToPlan(db: Database.Database, input: unknown) {
     const validated = LinkFunctionalityToPlanSchema.parse(input);
     const now = new Date().toISOString();

     db.prepare(`
       UPDATE milestone_functionalities
       SET plan_id = ?, updated_at = ?
       WHERE id = ?
     `).run(validated.plan_id, now, validated.functionality_id);

     return {
       success: true,
       message: `成功关联功能 ${validated.functionality_id} 到计划 ${validated.plan_id}`
     };
   }
   ```

6. **实现 list-functionalities**
   ```typescript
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

     const withPlan = functionalities.filter(f => f.plan_id !== null).length;
     const withoutPlan = functionalities.filter(f => f.plan_id === null).length;

     return {
       functionalities,
       summary: `找到 ${functionalities.length} 个功能，${withPlan} 个已创建计划，${withoutPlan} 个待规划`
     };
   }
   ```

### 阶段 4: 编写测试（0.5 天）

**步骤**：

1. **创建 `packages/mcp-server/tests/tools/mvp-milestone-crud.test.ts`**
   ```typescript
   import { describe, it, expect, beforeEach } from 'vitest';
   import Database from 'better-sqlite3';
   import { createMvp, addFunctionality, linkFunctionalityToPlan } from '../../src/tools/mvp-milestone-crud.js';

   describe('MVP & Milestone CRUD Tools', () => {
     let db: Database.Database;

     beforeEach(() => {
       db = new Database(':memory:');
       // 初始化 schema（使用 M1-002 的 schema.sql）
     });

     it('should create MVP with milestones and functionalities', async () => {
       const result = await createMvp(db, {
         title: 'Test MVP',
         milestones: [
           {
             milestone: 'M1',
             title: '基础设施',
             functionalities: [
               { title: 'Monorepo 搭建' },
               { title: '数据库设计' }
             ]
           }
         ]
       });

       expect(result.success).toBe(true);
       expect(result.milestones_created).toBe(1);
       expect(result.functionalities_created).toBe(2);
     });

     it('should link functionality to plan', async () => {
       // 先创建 MVP 和功能
       await createMvp(db, { /* ... */ });

       // 关联功能到计划
       const result = await linkFunctionalityToPlan(db, {
         functionality_id: 'M1-F001',
         plan_id: 'M1-001'
       });

       expect(result.success).toBe(true);

       // 验证数据库更新
       const func = db.prepare('SELECT plan_id FROM milestone_functionalities WHERE id = ?')
         .get('M1-F001') as { plan_id: string };
       expect(func.plan_id).toBe('M1-001');
     });

     it('should list functionalities by has_plan filter', async () => {
       await createMvp(db, { /* ... */ });
       await linkFunctionalityToPlan(db, { functionality_id: 'M1-F001', plan_id: 'M1-001' });

       // 列出未创建计划的功能
       const result = await listFunctionalities(db, {
         milestone: 'M1',
         has_plan: false
       });

       expect(result.functionalities.length).toBe(1); // 只有 M1-F002
       expect(result.functionalities[0].id).toBe('M1-F002');
     });
   });
   ```

2. **集成测试**
   创建 `packages/mcp-server/tests/integration/mvp-workflow.test.ts`
   ```typescript
   describe('MVP Workflow Integration', () => {
     it('should complete Phase 0: MVP initialization', async () => {
       // 1. 创建 MVP
       const mvpResult = await createMvp(db, { /* ... */ });
       expect(mvpResult.success).toBe(true);

       // 2. 列出 M1 功能清单
       const funcsResult = await listFunctionalities(db, { milestone: 'M1' });
       expect(funcsResult.functionalities.length).toBeGreaterThan(0);

       // 3. 创建计划并关联功能
       // (这部分测试在 M2-002 实现)
     });
   });
   ```

### 阶段 5: 文档与示例（0.5 天）

**步骤**：

1. **创建示例文件 `packages/mcp-server/examples/create-mvp-example.ts`**
   ```typescript
   import Database from 'better-sqlite3';
   import { createMvp } from '../src/tools/mvp-milestone-crud.js';

   const db = new Database('workflow.db');

   const result = await createMvp(db, {
     title: 'observer-workflow MVP',
     description: '项目管理 MCP 服务器',
     milestones: [
       {
         milestone: 'M1',
         title: '基础设施',
         target_date: '2025-11-15',
         functionalities: [
           { title: 'Monorepo 基础设施', sequence: 1 },
           { title: '数据库 Schema 设计与实现', sequence: 2 },
           { title: 'StatusManager 状态机', sequence: 3 },
           { title: 'MCP Server 基础框架', sequence: 4 }
         ]
       },
       {
         milestone: 'M2',
         title: '核心功能',
         target_date: '2025-12-15',
         functionalities: [
           { title: 'MVP & Milestone 管理工具', sequence: 1 },
           { title: 'Plan CRUD 工具', sequence: 2 },
           { title: 'Task CRUD 工具', sequence: 3 },
           { title: 'List & Read 工具', sequence: 4 },
           { title: 'Export 工具', sequence: 5 },
           { title: 'Dashboard 基础页面', sequence: 6 }
         ]
       }
     ]
   });

   console.log(result);
   ```

2. **更新 README**
   在 `packages/mcp-server/README.md` 添加工具使用说明

## 6. 影响范围

### 会创建的文件

```
packages/
├── shared-types/
│   └── src/
│       ├── mvp.ts                              # MVP 类型定义
│       └── milestone.ts                        # Milestone 类型定义
│
├── mcp-server/
│   ├── src/
│   │   ├── tools/
│   │   │   ├── schemas/
│   │   │   │   └── mvp-milestone.ts            # Zod schemas
│   │   │   └── mvp-milestone-crud.ts           # 6 个工具实现
│   │   └── index.ts                            # 工具注册（修改）
│   ├── tests/
│   │   ├── tools/
│   │   │   └── mvp-milestone-crud.test.ts      # 单元测试
│   │   └── integration/
│   │       └── mvp-workflow.test.ts            # 集成测试
│   └── examples/
│       └── create-mvp-example.ts               # 示例代码
```

### 会影响的模块

- **WorkflowDatabase**（M1-002）：依赖数据库表已创建
- **MCP Server**（M1-004）：需要注册新工具

## 7. 测试计划

### 单元测试

- [ ] create-mvp: 创建 MVP + Milestones + 功能清单
- [ ] create-mvp: 事务回滚测试（中途失败）
- [ ] create-milestone: 创建单个里程碑
- [ ] update-milestone: 更新里程碑信息
- [ ] add-functionality: 添加功能到里程碑
- [ ] update-functionality: 更新功能信息
- [ ] link-functionality-to-plan: 关联功能到计划
- [ ] list-functionalities: 列出功能清单（has_plan 过滤）

### 集成测试

- [ ] Phase 0 完整流程：create-mvp → list-functionalities
- [ ] 功能→计划映射：add-functionality → create-plan（M2-002） → link-functionality-to-plan

## 8. 回滚计划

**失败场景 1**：create-mvp 事务中途失败
- **恢复方案**：事务自动回滚，数据库保持一致

**失败场景 2**：功能 ID 生成冲突
- **恢复方案**：使用数据库查询当前最大序号，确保唯一性

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 功能清单 ID 格式不统一 | 查询困难 | 使用固定格式：M1-F001（3 位数字补零） |
| create-mvp 数据量大导致超时 | 工具调用失败 | 使用事务批量插入，避免单条插入 |
| 功能关联计划时，plan_id 不存在 | 外键约束失败 | 先验证 plan_id 存在，再更新 |

## 10. 完成检查清单

- [ ] 所有类型定义在 shared-types
- [ ] 所有 Zod schemas 定义完成
- [ ] 6 个工具实现完成
- [ ] 所有工具注册到 MCP Server
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试通过
- [ ] 示例代码可运行
- [ ] README 更新

## 11. 参考

- [docs/02-interface.md](../../docs/02-interface.md#210-mvp--milestone-管理) — 工具接口定义
- [docs/01-datamodel.md](../../docs/01-datamodel.md#110-mvps-表) — 数据模型
- [docs/06-workflow.md](../../docs/06-workflow.md#621-阶段-0mvp-初始化纯功能清单) — MVP 初始化流程
