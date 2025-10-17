# 04 — 包结构

> 本文档定义 workflow-mcp 的 Monorepo 结构、包职责、依赖关系
> 参考：[ADR.md](./ADR.md) ADR-001

---

## 4.1 Monorepo 结构

```
workflow-mcp/
├── packages/
│   ├── mcp-server/              # MCP 服务器（核心）
│   ├── dashboard/               # Dashboard Web UI
│   ├── shared-types/            # 共享类型定义
│   └── cli/                     # CLI 工具（可选）
├── scripts/
│   ├── generate-index.ts        # 生成 docs/INDEX.md
│   └── validate-index.ts        # 验证 INDEX.md 正确性
├── docs/
│   ├── INDEX.md                 # 文档索引（自动生成）
│   ├── ADR.md                   # 架构决策记录
│   ├── 00-architect.md          # 架构设计
│   ├── 01-datamodel.md          # 数据模型
│   ├── 02-interface.md          # MCP 接口
│   ├── 03-datastream.md         # 数据流
│   ├── 04-packages.md           # 包结构（本文件）
│   └── 05-quickstart.md         # 快速开始
├── MVP.md                       # 里程碑进度管理
├── TRUTH.md                     # 架构决策记录（高层）
└── package.json                 # Workspace 配置
```

---

## 4.2 包职责划分

### 4.2.1 mcp-server

**职责**：MCP 协议实现、数据库管理、业务逻辑

**目录结构**：
```
packages/mcp-server/
├── src/
│   ├── core/
│   │   ├── status-manager.ts    # 状态管理器
│   │   ├── dependency-resolver.ts # 依赖解析器
│   │   └── event-bus.ts         # 事件总线
│   ├── export/
│   │   └── plan-markdown-exporter.ts # 按需导出器
│   ├── tools/
│   │   ├── mvp-milestone-crud.ts # MVP & Milestone CRUD Tools
│   │   │                         # create-mvp, create-milestone, update-milestone
│   │   │                         # add-functionality, update-functionality
│   │   │                         # link-functionality-to-plan
│   │   ├── plan-crud.ts         # Plan CRUD Tools
│   │   │                         # create-plan (支持 functionality_id)
│   │   │                         # update-plan-status, link-plan-to-milestone
│   │   ├── task-crud.ts         # Task CRUD Tools
│   │   ├── adr-crud.ts          # ADR CRUD Tools
│   │   ├── list.ts              # List Tools
│   │   │                         # list-milestones, list-functionalities
│   │   │                         # list-plans, list-tasks, list-adrs
│   │   ├── read.ts              # Read Tools
│   │   │                         # read-mvp (包含功能清单)
│   │   │                         # read-milestone (包含功能清单)
│   │   │                         # read-truth, read-plan, read-task
│   │   ├── export.ts            # Export Tools (export-plans, export-tasks)
│   │   └── approval.ts          # Approval Tools (approve-plan, reject-plan)
│   ├── resources/
│   │   └── template-provider.ts # MCP Resources 提供者（模板）
│   ├── db/
│   │   ├── schema.sql           # 数据库 schema
│   │   ├── migrations/          # 数据库迁移
│   │   └── index.ts             # Database 连接
│   └── index.ts                 # MCP Server 入口
├── tests/
│   ├── core/
│   ├── export/
│   └── tools/
└── package.json
```

**关键依赖**：
- `@modelcontextprotocol/sdk` — MCP SDK
- `better-sqlite3` — SQLite 数据库
- `zod` — 参数校验

### 4.2.2 dashboard

**职责**：Web UI、可视化、用户交互

**目录结构**：
```
packages/dashboard/
├── src/
│   ├── components/
│   │   ├── MilestoneProgress.tsx  # 里程碑进度条
│   │   ├── PlanList.tsx           # 计划列表
│   │   ├── TaskKanban.tsx         # 任务看板
│   │   └── DependencyGraph.tsx    # 依赖关系图
│   ├── hooks/
│   │   ├── usePlans.ts            # 计划数据
│   │   ├── useTasks.ts            # 任务数据
│   │   └── useADRs.ts             # ADR 数据
│   ├── api/
│   │   └── client.ts              # API 客户端（直接访问 SQLite）
│   └── App.tsx
├── public/
└── package.json
```

**关键依赖**：
- `react` — UI 框架
- `@tanstack/react-query` — 数据获取
- `recharts` — 图表
- `@radix-ui/*` — UI 组件

### 4.2.3 shared-types

**职责**：共享类型定义、工具函数

**目录结构**：
```
packages/shared-types/
├── src/
│   ├── plan.ts          # Plan 类型
│   ├── task.ts          # Task 类型
│   ├── adr.ts           # ADR 类型
│   ├── status.ts        # 状态枚举
│   └── index.ts
└── package.json
```

**导出类型**：
```typescript
export type PlanStatus = 'pending' | 'in_progress' | 'paused' | 'completed' | 'cancelled';
export type TaskStatus = 'pending' | 'in_progress' | 'blocked' | 'completed';
export type Milestone = 'M1' | 'M2' | 'M3' | 'M4';

export interface Plan {
  id: string;
  title: string;
  milestone: Milestone;
  status: PlanStatus;
  goal?: string;
  priority: number;
  created_at: string;
  updated_at: string;
}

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

export interface ADR {
  adr_number: string;
  title: string;
  status: 'active' | 'superseded' | 'deprecated';
  decision_date: string;
  content?: string;
  supersedes?: string;
  superseded_by?: string;
}
```

---

## 4.3 包依赖关系

```mermaid
graph TB
    A[mcp-server]
    B[dashboard]
    C[shared-types]
    D[cli]

    A -->|import types| C
    B -->|import types| C
    D -->|import types| C

    B -.->|read SQLite| A
    D -.->|call MCP Tools| A

    style A fill:#e1f5ff
    style B fill:#90EE90
    style C fill:#FFE6E6
    style D fill:#FFA500
```

**说明**：
- `shared-types` 不依赖任何其他包（纯类型定义）
- `mcp-server` 只依赖 `shared-types`
- `dashboard` 依赖 `shared-types`，直接访问 SQLite（不通过 MCP）
- `cli` 依赖 `shared-types`，通过 MCP Protocol 调用 `mcp-server`

---

## 4.4 构建配置

### 4.4.1 根 package.json

```json
{
  "name": "workflow-mcp",
  "private": true,
  "workspaces": [
    "packages/*"
  ],
  "scripts": {
    "build": "pnpm -r build",
    "dev": "pnpm -r --parallel dev",
    "test": "pnpm -r test",
    "generate-index": "tsx scripts/generate-index.ts",
    "validate-index": "tsx scripts/validate-index.ts",
    "postinstall": "pnpm run generate-index"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "tsx": "^4.7.0",
    "vitest": "^1.0.0"
  }
}
```

### 4.4.2 TypeScript 配置

**根 tsconfig.json**：
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "baseUrl": ".",
    "paths": {
      "@workflow-mcp/shared-types": ["packages/shared-types/src"],
      "@workflow-mcp/mcp-server": ["packages/mcp-server/src"]
    }
  }
}
```

### 4.4.3 ESM 模块配置注意事项 ⚠️

**重要**：本项目使用 ESM (ES Modules)，必须遵循以下规则：

1. **所有 `package.json` 必须包含 `"type": "module"`**:
   ```json
   {
     "type": "module",
     "main": "dist/index.js"
   }
   ```

2. **import 语句必须包含 `.js` 扩展名**（即使源文件是 `.ts`）:
   ```typescript
   // ✅ 正确
   import { PlanStatus } from './status.js';

   // ❌ 错误
   import { PlanStatus } from './status';
   ```

3. **`src/` 目录必须保持干净**：
   - TypeScript 编译产物（`.js`, `.d.ts`, `.map`）只应在 `dist/` 目录
   - 如果 `src/` 目录出现 `.js` 或 `.d.ts` 文件，会导致 import 冲突
   - 定期清理：`rm -rf packages/*/src/*.js packages/*/src/*.d.ts packages/*/src/*.map`

4. **避免类型重复定义**：
   - `shared-types` 是类型定义的 Single Source of Truth
   - 其他包应该 import 类型，而不是重新定义
   - 示例：
     ```typescript
     // ❌ 错误：在 database.ts 中重复定义
     export type PlanStatus = 'pending' | 'in_progress' | ...;

     // ✅ 正确：从 status.ts 导入
     import type { PlanStatus } from './status.js';
     ```

5. **vitest 配置**：
   - vitest 会直接运行 `.ts` 源文件（通过 esbuild 转译）
   - 确保测试文件的 import 使用 `.js` 扩展名
   - 如果测试失败但源代码正确，检查是否有编译产物污染 `src/` 目录

---

## 参考

- [ADR.md](./ADR.md) — 架构决策记录
- [00-architect.md](./00-architect.md) — 架构设计
- [05-quickstart.md](./05-quickstart.md) — 快速开始
