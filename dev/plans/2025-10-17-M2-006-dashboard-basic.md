# M2-006: Dashboard 基础页面

> **创建日期**：2025-10-17
> **里程碑**：M2 核心功能
> **功能清单**：M2-F006
> **状态**：待执行
> **预计工期**：3-4 天

> **必读文档**：
> - [docs/04-packages.md](../../docs/04-packages.md) — dashboard 包结构（Section 4.2.2）
> - [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型（所有表）
> - [docs/00-architect.md](../../docs/00-architect.md) — 架构设计（Dashboard 定位）
> - [docs/06-workflow.md](../../docs/06-workflow.md) — 数据流设计

---

## 1. 目标

实现 Dashboard 基础页面的 3 个核心组件：
- **MilestoneProgress** — 里程碑进度条
- **PlanList** — 计划列表
- **TaskSummary** — 任务汇总

## 2. 背景与动机

**为什么需要 Dashboard**：
1. **可视化**：图形化展示项目进度（替代纯文本的 MVP.md）
2. **实时数据**：直接从数据库读取，确保数据是最新的
3. **交互式**：支持筛选、排序、点击查看详情
4. **团队协作**：团队成员可以查看项目状态（无需 Claude Desktop）

**核心设计理念**：
- **Direct SQLite Access**：Dashboard 直接访问 SQLite（不通过 MCP）
- **React Query**：使用 @tanstack/react-query 管理数据获取和缓存
- **Shared Types**：使用 packages/shared-types 的类型定义
- **基础组件库**：使用 @radix-ui/* 提供无障碍 UI 组件

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 数据库中有 4 个 Milestones
WHEN 打开 Dashboard
THEN 显示 4 个里程碑的进度条（包含进度百分比）

GIVEN Milestone M2 有 5 个 Plans
WHEN 点击 M2 里程碑
THEN PlanList 显示 M2 的 5 个 Plans（支持按状态筛选）

GIVEN Plan M1-001 有 3 个 Tasks（2 个完成，1 个进行中）
WHEN 点击 M1-001 计划
THEN TaskSummary 显示任务汇总（3 个总任务，2 个完成，1 个进行中）

GIVEN 数据库更新后
WHEN Dashboard 自动刷新（react-query refetch）
THEN 显示最新数据
```

## 4. 依赖

### 前置任务
- [✅ M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [✅ M1-002: 数据库 Schema 设计与实现](./M1-002-database-schema.md)
- [M2-001: MVP & Milestone 管理工具](./2025-10-17-M2-001-mvp-milestone-tools.md)（共享类型）
- [M2-002: Plan CRUD 工具](./2025-10-17-M2-002-plan-crud-tools.md)（共享类型）
- [M2-003: Task CRUD 工具](./2025-10-17-M2-003-task-crud-tools.md)（共享类型）

### 前置文档
- [docs/04-packages.md](../../docs/04-packages.md) — dashboard 目录结构
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型

### 前置工具
- packages/shared-types（来自 M1-001）
- WorkflowDatabase（来自 M1-002）

## 5. 实施步骤

### 阶段 1: 搭建 Dashboard 基础框架（1 天）

**步骤**：

1. **初始化 Vite + React 项目（已在 M1-001 完成）**
   验证目录结构：
   ```
   packages/dashboard/
   ├── src/
   │   ├── App.tsx
   │   ├── main.tsx
   │   ├── components/
   │   ├── hooks/
   │   └── api/
   ├── package.json
   ├── tsconfig.json
   └── vite.config.ts
   ```

2. **安装依赖**
   ```bash
   cd packages/dashboard
   pnpm add @tanstack/react-query better-sqlite3 recharts
   pnpm add @radix-ui/react-progress @radix-ui/react-select
   pnpm add -D @types/better-sqlite3
   ```

3. **创建 API 客户端**
   创建 `packages/dashboard/src/api/client.ts`
   ```typescript
   import Database from 'better-sqlite3';
   import type { Milestone, Plan, Task } from '@workflow-mcp/shared-types';

   export class WorkflowClient {
     private db: Database.Database;

     constructor(dbPath: string) {
       this.db = new Database(dbPath);
     }

     // Milestones
     async getMilestones(): Promise<Milestone[]> {
       return this.db.prepare(`
         SELECT * FROM milestones ORDER BY milestone
       `).all() as Milestone[];
     }

     // Plans
     async getPlans(filter?: { milestone?: string; status?: string }): Promise<Plan[]> {
       let query = 'SELECT * FROM plans WHERE 1=1';
       const params: any[] = [];

       if (filter?.milestone) {
         query += ' AND milestone = ?';
         params.push(filter.milestone);
       }

       if (filter?.status) {
         query += ' AND status = ?';
         params.push(filter.status);
       }

       query += ' ORDER BY milestone, id';

       return this.db.prepare(query).all(...params) as Plan[];
     }

     // Tasks
     async getTasks(planId: string): Promise<Task[]> {
       return this.db.prepare(`
         SELECT * FROM tasks WHERE plan_id = ? ORDER BY sequence
       `).all(planId) as Task[];
     }

     // Task Summary
     async getTaskSummary(planId: string): Promise<{
       total: number;
       completed: number;
       in_progress: number;
       pending: number;
       blocked: number;
     }> {
       const result = this.db.prepare(`
         SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
           SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
           SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked
         FROM tasks
         WHERE plan_id = ?
       `).get(planId) as any;

       return result;
     }

     close() {
       this.db.close();
     }
   }
   ```

4. **配置 React Query**
   创建 `packages/dashboard/src/api/queries.ts`
   ```typescript
   import { useQuery } from '@tanstack/react-query';
   import { WorkflowClient } from './client.js';

   const client = new WorkflowClient('workflow.db');

   export function useMilestones() {
     return useQuery({
       queryKey: ['milestones'],
       queryFn: () => client.getMilestones(),
       refetchInterval: 5000 // 每 5 秒自动刷新
     });
   }

   export function usePlans(filter?: { milestone?: string; status?: string }) {
     return useQuery({
       queryKey: ['plans', filter],
       queryFn: () => client.getPlans(filter),
       refetchInterval: 5000
     });
   }

   export function useTasks(planId: string) {
     return useQuery({
       queryKey: ['tasks', planId],
       queryFn: () => client.getTasks(planId),
       refetchInterval: 5000
     });
   }

   export function useTaskSummary(planId: string) {
     return useQuery({
       queryKey: ['task-summary', planId],
       queryFn: () => client.getTaskSummary(planId),
       refetchInterval: 5000
     });
   }
   ```

5. **配置 QueryClient**
   更新 `packages/dashboard/src/main.tsx`
   ```typescript
   import React from 'react';
   import ReactDOM from 'react-dom/client';
   import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
   import App from './App';

   const queryClient = new QueryClient({
     defaultOptions: {
       queries: {
         staleTime: 1000, // 1 秒后数据过期
         retry: 1
       }
     }
   });

   ReactDOM.createRoot(document.getElementById('root')!).render(
     <React.StrictMode>
       <QueryClientProvider client={queryClient}>
         <App />
       </QueryClientProvider>
     </React.StrictMode>
   );
   ```

### 阶段 2: 实现 MilestoneProgress 组件（1 天）

**步骤**：

1. **创建 `packages/dashboard/src/components/MilestoneProgress.tsx`**
   ```typescript
   import React from 'react';
   import * as Progress from '@radix-ui/react-progress';
   import { useMilestones } from '../api/queries.js';
   import type { Milestone } from '@workflow-mcp/shared-types';

   export function MilestoneProgress() {
     const { data: milestones, isLoading, error } = useMilestones();

     if (isLoading) return <div>加载中...</div>;
     if (error) return <div>错误：{error.message}</div>;
     if (!milestones) return null;

     return (
       <div className="milestone-progress-container">
         <h2>项目里程碑</h2>
         {milestones.map(milestone => (
           <MilestoneCard key={milestone.milestone} milestone={milestone} />
         ))}
       </div>
     );
   }

   function MilestoneCard({ milestone }: { milestone: Milestone }) {
     const progressColor =
       milestone.progress_percentage === 100
         ? 'bg-green-500'
         : milestone.progress_percentage > 0
         ? 'bg-blue-500'
         : 'bg-gray-300';

     return (
       <div className="milestone-card">
         <div className="milestone-header">
           <h3>{milestone.milestone}: {milestone.title}</h3>
           <span className="progress-badge">
             {milestone.progress_percentage}%
           </span>
         </div>

         <Progress.Root className="progress-root" value={milestone.progress_percentage}>
           <Progress.Indicator
             className={`progress-indicator ${progressColor}`}
             style={{ width: `${milestone.progress_percentage}%` }}
           />
         </Progress.Root>

         <div className="milestone-stats">
           <span>总计划：{milestone.total_plans}</span>
           <span>已完成：{milestone.completed_plans}</span>
           <span>目标日期：{milestone.target_date || '未设定'}</span>
         </div>
       </div>
     );
   }
   ```

2. **添加样式（可选使用 TailwindCSS）**
   创建 `packages/dashboard/src/components/MilestoneProgress.css`
   ```css
   .milestone-progress-container {
     padding: 20px;
   }

   .milestone-card {
     border: 1px solid #ddd;
     border-radius: 8px;
     padding: 16px;
     margin-bottom: 16px;
   }

   .milestone-header {
     display: flex;
     justify-content: space-between;
     align-items: center;
     margin-bottom: 12px;
   }

   .progress-badge {
     background: #f0f0f0;
     padding: 4px 12px;
     border-radius: 16px;
     font-weight: bold;
   }

   .progress-root {
     width: 100%;
     height: 20px;
     background: #f0f0f0;
     border-radius: 10px;
     overflow: hidden;
   }

   .progress-indicator {
     height: 100%;
     transition: width 0.3s ease;
   }

   .milestone-stats {
     display: flex;
     gap: 16px;
     margin-top: 12px;
     font-size: 14px;
     color: #666;
   }
   ```

### 阶段 3: 实现 PlanList 组件（1 天）

**步骤**：

1. **创建 `packages/dashboard/src/components/PlanList.tsx`**
   ```typescript
   import React, { useState } from 'react';
   import * as Select from '@radix-ui/react-select';
   import { usePlans } from '../api/queries.js';
   import type { Plan, Milestone as MilestoneType, PlanStatus } from '@workflow-mcp/shared-types';

   export function PlanList() {
     const [selectedMilestone, setSelectedMilestone] = useState<MilestoneType | undefined>(undefined);
     const [selectedStatus, setSelectedStatus] = useState<PlanStatus | undefined>(undefined);

     const { data: plans, isLoading } = usePlans({
       milestone: selectedMilestone,
       status: selectedStatus
     });

     const statusIcons = {
       'pending': '📋',
       'in_progress': '🔄',
       'paused': '⏸️',
       'completed': '✅',
       'cancelled': '❌'
     };

     return (
       <div className="plan-list-container">
         <div className="plan-list-header">
           <h2>计划列表</h2>
           <div className="plan-filters">
             <Select.Root value={selectedMilestone} onValueChange={(value) => setSelectedMilestone(value as MilestoneType)}>
               <Select.Trigger className="select-trigger">
                 {selectedMilestone || '所有里程碑'}
               </Select.Trigger>
               <Select.Content>
                 <Select.Item value={undefined}>所有里程碑</Select.Item>
                 <Select.Item value="M1">M1</Select.Item>
                 <Select.Item value="M2">M2</Select.Item>
                 <Select.Item value="M3">M3</Select.Item>
                 <Select.Item value="M4">M4</Select.Item>
               </Select.Content>
             </Select.Root>

             <Select.Root value={selectedStatus} onValueChange={(value) => setSelectedStatus(value as PlanStatus)}>
               <Select.Trigger className="select-trigger">
                 {selectedStatus || '所有状态'}
               </Select.Trigger>
               <Select.Content>
                 <Select.Item value={undefined}>所有状态</Select.Item>
                 <Select.Item value="pending">待执行</Select.Item>
                 <Select.Item value="in_progress">进行中</Select.Item>
                 <Select.Item value="completed">已完成</Select.Item>
               </Select.Content>
             </Select.Root>
           </div>
         </div>

         {isLoading ? (
           <div>加载中...</div>
         ) : (
           <div className="plan-list">
             {plans?.map(plan => (
               <PlanCard key={plan.id} plan={plan} statusIcon={statusIcons[plan.status]} />
             ))}
           </div>
         )}
       </div>
     );
   }

   function PlanCard({ plan, statusIcon }: { plan: Plan; statusIcon: string }) {
     return (
       <div className="plan-card">
         <div className="plan-card-header">
           <span className="plan-status-icon">{statusIcon}</span>
           <h3>{plan.id}: {plan.title}</h3>
         </div>
         <div className="plan-card-meta">
           <span>里程碑：{plan.milestone}</span>
           <span>优先级：P{plan.priority}</span>
           <span>进度：{plan.progress_percentage}%</span>
         </div>
         {plan.goal && (
           <p className="plan-goal">{plan.goal}</p>
         )}
       </div>
     );
   }
   ```

### 阶段 4: 实现 TaskSummary 组件（1 天）

**步骤**：

1. **创建 `packages/dashboard/src/components/TaskSummary.tsx`**
   ```typescript
   import React from 'react';
   import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
   import { useTaskSummary } from '../api/queries.js';

   export function TaskSummary({ planId }: { planId: string }) {
     const { data: summary, isLoading } = useTaskSummary(planId);

     if (isLoading) return <div>加载中...</div>;
     if (!summary) return null;

     const chartData = [
       { name: '待执行', value: summary.pending, fill: '#94a3b8' },
       { name: '进行中', value: summary.in_progress, fill: '#3b82f6' },
       { name: '阻塞中', value: summary.blocked, fill: '#ef4444' },
       { name: '已完成', value: summary.completed, fill: '#22c55e' }
     ];

     const completionRate = summary.total > 0
       ? Math.round((summary.completed / summary.total) * 100)
       : 0;

     return (
       <div className="task-summary-container">
         <h3>任务汇总 - {planId}</h3>

         <div className="task-stats">
           <div className="stat-card">
             <span className="stat-label">总任务</span>
             <span className="stat-value">{summary.total}</span>
           </div>
           <div className="stat-card">
             <span className="stat-label">已完成</span>
             <span className="stat-value">{summary.completed}</span>
           </div>
           <div className="stat-card">
             <span className="stat-label">完成率</span>
             <span className="stat-value">{completionRate}%</span>
           </div>
         </div>

         <ResponsiveContainer width="100%" height={300}>
           <BarChart data={chartData}>
             <XAxis dataKey="name" />
             <YAxis />
             <Tooltip />
             <Legend />
             <Bar dataKey="value" fill="#8884d8" />
           </BarChart>
         </ResponsiveContainer>
       </div>
     );
   }
   ```

### 阶段 5: 整合组件到 App.tsx（0.5 天）

**步骤**：

1. **更新 `packages/dashboard/src/App.tsx`**
   ```typescript
   import React from 'react';
   import { MilestoneProgress } from './components/MilestoneProgress.js';
   import { PlanList } from './components/PlanList.js';
   import { TaskSummary } from './components/TaskSummary.js';
   import './App.css';

   function App() {
     return (
       <div className="app">
         <header className="app-header">
           <h1>observer-workflow Dashboard</h1>
         </header>

         <main className="app-main">
           <section className="section">
             <MilestoneProgress />
           </section>

           <section className="section">
             <PlanList />
           </section>

           {/* TaskSummary 示例（可以改为点击 Plan 后显示） */}
           {/* <section className="section">
             <TaskSummary planId="M1-001" />
           </section> */}
         </main>
       </div>
     );
   }

   export default App;
   ```

2. **添加基础样式**
   创建 `packages/dashboard/src/App.css`
   ```css
   .app {
     min-height: 100vh;
     background: #f9fafb;
   }

   .app-header {
     background: white;
     border-bottom: 1px solid #e5e7eb;
     padding: 20px 40px;
   }

   .app-main {
     max-width: 1200px;
     margin: 0 auto;
     padding: 40px 20px;
   }

   .section {
     margin-bottom: 40px;
   }
   ```

### 阶段 6: 编写测试（0.5 天）

**步骤**：

1. **组件测试**
   创建 `packages/dashboard/tests/components/MilestoneProgress.test.tsx`
   ```typescript
   import { describe, it, expect } from 'vitest';
   import { render, screen } from '@testing-library/react';
   import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
   import { MilestoneProgress } from '../../src/components/MilestoneProgress.js';

   describe('MilestoneProgress', () => {
     it('should render milestones', () => {
       const queryClient = new QueryClient();

       render(
         <QueryClientProvider client={queryClient}>
           <MilestoneProgress />
         </QueryClientProvider>
       );

       // 测试逻辑
     });
   });
   ```

## 6. 影响范围

### 会创建的文件

```
packages/
└── dashboard/
    ├── src/
    │   ├── api/
    │   │   ├── client.ts                       # WorkflowClient（SQLite 访问）
    │   │   └── queries.ts                      # React Query hooks
    │   ├── components/
    │   │   ├── MilestoneProgress.tsx           # 里程碑进度条
    │   │   ├── MilestoneProgress.css           # 样式
    │   │   ├── PlanList.tsx                    # 计划列表
    │   │   ├── TaskSummary.tsx                 # 任务汇总
    │   │   └── index.ts                        # 组件导出
    │   ├── App.tsx                             # 主应用（修改）
    │   ├── App.css                             # 应用样式
    │   └── main.tsx                            # QueryClient 配置（修改）
    ├── tests/
    │   └── components/
    │       ├── MilestoneProgress.test.tsx
    │       ├── PlanList.test.tsx
    │       └── TaskSummary.test.tsx
    └── package.json                            # 依赖（修改）
```

### 会影响的模块

- **packages/shared-types**：Dashboard 导入类型定义
- **WorkflowDatabase**（M1-002）：Dashboard 直接访问数据库

## 7. 测试计划

### 单元测试

- [ ] MilestoneProgress: 渲染所有里程碑
- [ ] MilestoneProgress: 显示正确的进度百分比
- [ ] PlanList: 渲染所有计划
- [ ] PlanList: 按 milestone 筛选
- [ ] PlanList: 按 status 筛选
- [ ] TaskSummary: 显示任务统计
- [ ] TaskSummary: 渲染图表

### 集成测试

- [ ] Dashboard 启动成功
- [ ] 数据自动刷新（react-query refetch）

## 8. 回滚计划

**失败场景 1**：数据库连接失败
- **恢复方案**：检查数据库路径，确保 workflow.db 存在

**失败场景 2**：组件渲染错误
- **恢复方案**：检查 shared-types 导入，确保类型一致

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| SQLite 读取性能问题 | Dashboard 慢 | 使用索引，优化查询 |
| 类型不一致 | 编译失败 | 使用 shared-types 单一真相源 |
| 数据刷新频繁 | 性能浪费 | 调整 refetchInterval（5 秒） |

## 10. 完成检查清单

- [ ] WorkflowClient 实现完成
- [ ] React Query hooks 配置完成
- [ ] MilestoneProgress 组件实现完成
- [ ] PlanList 组件实现完成
- [ ] TaskSummary 组件实现完成
- [ ] App.tsx 集成所有组件
- [ ] Dashboard 可以启动（pnpm dev）
- [ ] 单元测试覆盖率 > 80%

## 11. 参考

- [docs/04-packages.md](../../docs/04-packages.md#422-dashboard) — dashboard 包结构
- [docs/01-datamodel.md](../../docs/01-datamodel.md) — 数据模型
- [@tanstack/react-query 文档](https://tanstack.com/query/latest)
- [@radix-ui 文档](https://www.radix-ui.com/)
- [recharts 文档](https://recharts.org/)
