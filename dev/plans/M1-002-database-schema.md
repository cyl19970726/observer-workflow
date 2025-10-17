# M1-002: 数据库 Schema 设计与实现

> **创建日期**：2025-10-16
> **里程碑**：M1 基础设施
> **功能清单**：M1-F002
> **状态**：待开始
> **预计工期**：2-3 天

> **必读文档**：
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型（完整表结构）
> - [dev/ADR.md](../ADR.md) — ADR-001: Database 作为唯一真相源

---

## 1. 目标

实现完整的 SQLite 数据库 Schema，包含 9 张表 + 索引 + 迁移机制，支持 MVP → Milestone → Functionality → Plan → Task 五层数据结构。

## 2. 背景与动机

**为什么需要 Database**（参考 ADR-001）：
1. **多模块自动联动**：任务完成 → 自动解除依赖阻塞 → 更新计划进度
2. **实时查询能力**：复杂查询（"所有阻塞中的任务"）毫秒级响应
3. **状态一致性**：Database 作为唯一真相源（Single Source of Truth）
4. **事务支持**：ACID 保证状态变更的原子性

**为什么选择 SQLite**（参考 docs/00-architect.md）：
- ✅ 零配置（单文件数据库）
- ✅ 事务支持（ACID）
- ✅ 性能优秀（本地查询）
- ✅ 跨平台（macOS/Linux/Windows）

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 数据库初始化脚本
WHEN 执行 db.initialize()
THEN 创建 9 张表 + 索引，数据库版本为 1

GIVEN 数据库已初始化
WHEN 插入 MVP → Milestone → Functionality → Plan → Task
THEN 外键约束生效，查询能正确返回关联数据

GIVEN Plan M1-002 依赖 M1-001
WHEN M1-001 status = 'completed'
THEN 可以查询到 M1-002 的依赖已满足
```

## 4. 依赖

### 前置任务
- [M1-001: Monorepo 基础设施搭建](./M1-001-setup-monorepo.md)（需要 packages/mcp-server 目录）

### 前置文档
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — 完整的 9 张表定义

### 前置工具
- better-sqlite3（已在 M1-001 安装）
- zod（参数校验）

## 5. 实施步骤

### 阶段 1: 定义 Schema SQL（1 天）

**步骤**：

1. **创建 schema.sql 文件**
   ```bash
   mkdir -p packages/mcp-server/src/db
   touch packages/mcp-server/src/db/schema.sql
   ```

2. **定义 9 张表**（基于 docs/01-datamodel.md）

   **表 1: mvps**
   ```sql
   CREATE TABLE IF NOT EXISTS mvps (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     description TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   ```

   **表 2: milestones**
   ```sql
   CREATE TABLE IF NOT EXISTS milestones (
     milestone TEXT PRIMARY KEY,
     mvp_id TEXT NOT NULL,
     title TEXT NOT NULL,
     description TEXT,
     target_date TEXT,
     total_plans INTEGER DEFAULT 0,
     completed_plans INTEGER DEFAULT 0,
     progress_percentage INTEGER DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (mvp_id) REFERENCES mvps(id) ON DELETE CASCADE
   );
   ```

   **表 3: milestone_functionalities**
   ```sql
   CREATE TABLE IF NOT EXISTS milestone_functionalities (
     id TEXT PRIMARY KEY,
     milestone TEXT NOT NULL,
     title TEXT NOT NULL,
     description TEXT,
     sequence INTEGER,
     plan_id TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (milestone) REFERENCES milestones(milestone) ON DELETE CASCADE,
     FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL
   );
   ```

   **表 4: plans**
   ```sql
   CREATE TABLE IF NOT EXISTS plans (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     milestone TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending',
     goal TEXT,
     priority INTEGER DEFAULT 1,
     progress_percentage INTEGER DEFAULT 0,
     depends_on_plan_id TEXT,
     blocked_by_adr TEXT,
     blocked_at TEXT,
     cancelled_reason TEXT,
     cancelled_at TEXT,
     approval_status TEXT DEFAULT NULL,
     approved_by TEXT,
     approved_at TEXT,
     rejection_reason TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (milestone) REFERENCES milestones(milestone) ON DELETE CASCADE,
     FOREIGN KEY (depends_on_plan_id) REFERENCES plans(id) ON DELETE SET NULL
   );
   ```

   **表 5: tasks**
   ```sql
   CREATE TABLE IF NOT EXISTS tasks (
     id TEXT PRIMARY KEY,
     plan_id TEXT NOT NULL,
     title TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending',
     description TEXT,
     sequence INTEGER,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE
   );
   ```

   **表 6: task_dependencies**
   ```sql
   CREATE TABLE IF NOT EXISTS task_dependencies (
     task_id TEXT NOT NULL,
     depends_on_task_id TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     PRIMARY KEY (task_id, depends_on_task_id),
     FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
     FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id) ON DELETE CASCADE
   );
   ```

   **表 7: adrs**
   ```sql
   CREATE TABLE IF NOT EXISTS adrs (
     adr_number INTEGER PRIMARY KEY,
     title TEXT NOT NULL,
     context TEXT NOT NULL,
     decision TEXT NOT NULL,
     consequences TEXT,
     status TEXT NOT NULL DEFAULT 'proposed',
     superseded_by INTEGER,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (superseded_by) REFERENCES adrs(adr_number) ON DELETE SET NULL
   );
   ```

   **表 8: adr_impacts**
   ```sql
   CREATE TABLE IF NOT EXISTS adr_impacts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     adr_number INTEGER NOT NULL,
     impact_type TEXT NOT NULL,
     impact_target TEXT NOT NULL,
     impact_description TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     FOREIGN KEY (adr_number) REFERENCES adrs(adr_number) ON DELETE CASCADE
   );
   ```

   **表 9: migrations**
   ```sql
   CREATE TABLE IF NOT EXISTS migrations (
     version INTEGER PRIMARY KEY,
     description TEXT NOT NULL,
     applied_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   ```

3. **定义索引**（性能优化）
   ```sql
   -- milestones 索引
   CREATE INDEX IF NOT EXISTS idx_milestones_mvp ON milestones(mvp_id);

   -- milestone_functionalities 索引
   CREATE INDEX IF NOT EXISTS idx_functionalities_milestone ON milestone_functionalities(milestone);
   CREATE INDEX IF NOT EXISTS idx_functionalities_plan ON milestone_functionalities(plan_id);

   -- plans 索引
   CREATE INDEX IF NOT EXISTS idx_plans_milestone_status ON plans(milestone, status);
   CREATE INDEX IF NOT EXISTS idx_plans_depends_on ON plans(depends_on_plan_id);
   CREATE INDEX IF NOT EXISTS idx_plans_blocked_by_adr ON plans(blocked_by_adr);

   -- tasks 索引
   CREATE INDEX IF NOT EXISTS idx_tasks_plan ON tasks(plan_id);
   CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

   -- adr_impacts 索引
   CREATE INDEX IF NOT EXISTS idx_adr_impacts_adr ON adr_impacts(adr_number);
   CREATE INDEX IF NOT EXISTS idx_adr_impacts_type ON adr_impacts(impact_type);
   ```

4. **初始迁移记录**
   ```sql
   INSERT OR IGNORE INTO migrations (version, description)
   VALUES (1, 'Initial schema: 9 tables + indexes');
   ```

### 阶段 2: 定义 TypeScript 类型（1 天）

**步骤**：

1. **在 shared-types 定义数据库类型**
   ```bash
   touch packages/shared-types/src/database.ts
   ```

2. **定义所有表的 TypeScript interface**
   ```typescript
   // packages/shared-types/src/database.ts
   export interface Mvp {
     id: string;
     title: string;
     description: string | null;
     created_at: string;
     updated_at: string;
   }

   export interface Milestone {
     milestone: string;
     mvp_id: string;
     title: string;
     description: string | null;
     target_date: string | null;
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
     description: string | null;
     sequence: number | null;
     plan_id: string | null;
     created_at: string;
     updated_at: string;
   }

   export type PlanStatus =
     | 'pending'
     | 'in_progress'
     | 'paused'
     | 'completed'
     | 'cancelled';

   export interface Plan {
     id: string;
     title: string;
     milestone: string;
     status: PlanStatus;
     goal: string | null;
     priority: number;
     progress_percentage: number;
     depends_on_plan_id: string | null;
     blocked_by_adr: string | null;
     blocked_at: string | null;
     cancelled_reason: string | null;
     cancelled_at: string | null;
     approval_status: string | null;
     approved_by: string | null;
     approved_at: string | null;
     rejection_reason: string | null;
     created_at: string;
     updated_at: string;
   }

   export type TaskStatus =
     | 'pending'
     | 'in_progress'
     | 'blocked'
     | 'completed';

   export interface Task {
     id: string;
     plan_id: string;
     title: string;
     status: TaskStatus;
     description: string | null;
     sequence: number | null;
     created_at: string;
     updated_at: string;
   }

   export interface TaskDependency {
     task_id: string;
     depends_on_task_id: string;
     created_at: string;
   }

   export type AdrStatus =
     | 'proposed'
     | 'accepted'
     | 'deprecated'
     | 'superseded';

   export interface Adr {
     adr_number: number;
     title: string;
     context: string;
     decision: string;
     consequences: string | null;
     status: AdrStatus;
     superseded_by: number | null;
     created_at: string;
     updated_at: string;
   }

   export type AdrImpactType =
     | 'document'
     | 'code'
     | 'plan'
     | 'process';

   export interface AdrImpact {
     id: number;
     adr_number: number;
     impact_type: AdrImpactType;
     impact_target: string;
     impact_description: string | null;
     created_at: string;
   }

   export interface Migration {
     version: number;
     description: string;
     applied_at: string;
   }
   ```

3. **使用 zod 定义 schema**
   ```typescript
   import { z } from 'zod';

   export const PlanSchema = z.object({
     id: z.string().regex(/^M\d+-\d{3}[A-Z]?$/),
     title: z.string().min(1),
     milestone: z.string().regex(/^M\d+$/),
     status: z.enum([
       'pending',
       'in_progress',
       'paused',
       'completed',
       'cancelled'
     ]).default('pending'),
     goal: z.string().optional(),
     priority: z.number().int().min(0).max(4).default(1),
     // ... 其他字段
   });

   export type PlanInput = z.infer<typeof PlanSchema>;
   ```

### 阶段 3: 实现 Database 类（1 天）

**步骤**：

1. **创建 Database 类**
   ```bash
   touch packages/mcp-server/src/db/index.ts
   ```

2. **实现核心方法**
   ```typescript
   import Database from 'better-sqlite3';
   import { readFileSync } from 'fs';
   import { join, dirname } from 'path';
   import { fileURLToPath } from 'url';

   const __filename = fileURLToPath(import.meta.url);
   const __dirname = dirname(__filename);

   export class WorkflowDatabase {
     private db: Database.Database;

     constructor(dbPath: string = ':memory:') {
       this.db = new Database(dbPath);
       this.db.pragma('foreign_keys = ON');
     }

     initialize(): void {
       const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
       this.db.exec(schema);
     }

     getVersion(): number {
       try {
         const result = this.db
           .prepare('SELECT MAX(version) as version FROM migrations')
           .get() as { version: number | null };
         return result?.version ?? 0;
       } catch {
         return 0;
       }
     }

     query<T = unknown>(sql: string, params: unknown[] = []): T[] {
       return this.db.prepare(sql).all(...params) as T[];
     }

     get<T = unknown>(sql: string, params: unknown[] = []): T | undefined {
       return this.db.prepare(sql).get(...params) as T | undefined;
     }

     exec(sql: string, params: unknown[] = []): Database.RunResult {
       return this.db.prepare(sql).run(...params);
     }

     transaction<T>(fn: () => T): T {
       return this.db.transaction(fn)();
     }

     close(): void {
       this.db.close();
     }
   }
   ```

### 阶段 4: 编写测试（1 天）

**步骤**：

1. **单元测试**（`packages/mcp-server/src/db/index.test.ts`）
   ```typescript
   import { describe, it, expect, beforeEach, afterEach } from 'vitest';
   import { WorkflowDatabase } from './index';

   describe('WorkflowDatabase', () => {
     let db: WorkflowDatabase;

     beforeEach(() => {
       db = new WorkflowDatabase(':memory:');
     });

     afterEach(() => {
       db.close();
     });

     it('should create all 9 tables', () => {
       db.initialize();

       const tables = db.query<{ name: string }>(
         "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
       );

       expect(tables).toHaveLength(9);
       expect(tables.map(t => t.name)).toContain('mvps');
       expect(tables.map(t => t.name)).toContain('milestones');
       expect(tables.map(t => t.name)).toContain('plans');
     });

     it('should enforce foreign key constraints', () => {
       db.initialize();

       expect(() => {
         db.exec(
           "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'invalid', 'Test')"
         );
       }).toThrow();
     });

     it('should set initial migration version to 1', () => {
       db.initialize();
       expect(db.getVersion()).toBe(1);
     });
   });
   ```

2. **集成测试**（`packages/mcp-server/tests/integration/database.test.ts`）
   ```typescript
   import { describe, it, expect, beforeEach, afterEach } from 'vitest';
   import { WorkflowDatabase } from '../../src/db';

   describe('Database Integration', () => {
     let db: WorkflowDatabase;

     beforeEach(() => {
       db = new WorkflowDatabase(':memory:');
       db.initialize();
     });

     afterEach(() => {
       db.close();
     });

     it('should support full data hierarchy', () => {
       // 1. Insert MVP
       db.exec(
         "INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')"
       );

       // 2. Insert Milestone
       db.exec(
         "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
       );

       // 3. Insert Functionality
       db.exec(
         "INSERT INTO milestone_functionalities (id, milestone, title) VALUES ('M1-F001', 'M1', 'Func 1')"
       );

       // 4. Insert Plan
       db.exec(
         "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
       );

       // 5. Insert Task
       db.exec(
         "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')"
       );

       // 6. Query hierarchy
       const hierarchy = db.query(`
         SELECT m.title as milestone_title, p.title as plan_title, t.title as task_title
         FROM milestones m
         JOIN plans p ON m.milestone = p.milestone
         JOIN tasks t ON p.id = t.plan_id
         WHERE m.mvp_id = 'mvp-1'
       `);

       expect(hierarchy).toHaveLength(1);
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/mcp-server/
├── src/
│   └── db/
│       ├── schema.sql              # 数据库 Schema（SQL DDL）
│       ├── index.ts                # Database 类实现
│       └── index.test.ts           # 单元测试
└── tests/
    └── integration/
        └── database.test.ts        # 集成测试

packages/shared-types/
└── src/
    └── database.ts                 # TypeScript 类型定义
```

## 7. 回滚计划

**失败场景**：Schema 定义错误导致测试失败
- **恢复方案**：删除 schema.sql，基于 docs/01-datamodel.md 重新编写

## 8. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| better-sqlite3 编译失败 | 无法安装依赖 | 提供 prebuild 二进制文件 |
| 外键约束过于严格 | 开发阶段频繁报错 | 提供禁用外键的开发模式 |
| 索引设计不合理 | 查询性能差 | 在集成测试中验证查询性能 |

## 9. 完成检查清单

- [ ] schema.sql 包含 9 张表定义
- [ ] schema.sql 包含所有索引
- [ ] shared-types/database.ts 定义所有类型
- [ ] Database 类实现完成
- [ ] 单元测试通过（表创建、外键、索引）
- [ ] 集成测试通过（数据层级、依赖关系）
- [ ] `pnpm -F mcp-server test` 通过

## 10. 参考

- [docs/01-datamodel.md](../../docs/01-datamodel.md) — 完整表结构定义
- [dev/ADR.md](../ADR.md) — ADR-001
- [better-sqlite3 文档](https://github.com/WiseLibs/better-sqlite3/wiki/API)
