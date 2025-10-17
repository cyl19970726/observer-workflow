# observer-workflow 开发指南

> **必读文档**：
> - [MVP.md](./MVP.md) — 项目里程碑和功能清单
> - [docs/00-architect.md](../docs/00-architect.md) — 架构设计
> - [docs/05-quickstart.md](../docs/05-quickstart.md) — 快速开始指南

---

## 开发原则

### 1. TDD 驱动开发

- **先写测试，后写实现**
- 测试框架：vitest
- 测试覆盖率目标：> 80%
- 测试层级：
  - 单元测试（Unit Tests）：测试单个函数/类
  - 集成测试（Integration Tests）：测试模块间交互
  - E2E 测试（End-to-End Tests）：测试完整工作流

### 2. 增量开发

- **小步快跑**：每个 Plan 拆分成多个可独立验证的 Task
- **持续集成**：每个 Task 完成后立即合并，保持主分支可用
- **及时反馈**：每个 Task 完成后运行全量测试

### 3. 文档优先

- **接口先行**：先定义接口（types, schemas），后实现逻辑
- **注释清晰**：每个公共函数/类都有 JSDoc 注释
- **示例完整**：每个工具都有使用示例

### 4. 代码质量

- **TypeScript strict mode**：无 `any`，无类型断言滥用
- **ESLint + Prettier**：统一代码风格
- **命名规范**：
  - 文件名：kebab-case（`status-manager.ts`）
  - 类名：PascalCase（`StatusManager`）
  - 函数名：camelCase（`createPlan`）
  - 常量：UPPER_SNAKE_CASE（`DEFAULT_STATUS`）

---

## 开发流程

### Phase 1: 创建 Plan

1. 在 `dev/plans/` 创建计划文件（如 `M1-001-database-schema.md`）
2. 明确目标、验收标准、实施步骤
3. 列出需要创建的 Tasks

### Phase 2: 拆分 Tasks

1. 在 `dev/tasks/` 创建任务文件（如 `M1-001-T001-create-tables.md`）
2. 每个 Task 应在 0.5-2 天内完成
3. 明确前置依赖、验收标准

### Phase 3: TDD 实现

1. **Red**：编写失败的测试（`*.test.ts`）
2. **Green**：编写最小实现代码，使测试通过
3. **Refactor**：重构代码，保持测试通过
4. **Commit**：提交代码，更新 Task 状态

### Phase 4: 集成验证

1. 运行全量测试：`pnpm test`
2. 运行类型检查：`pnpm typecheck`
3. 运行 Linter：`pnpm lint`
4. 更新 MVP.md 进度

---

## 测试策略

### 单元测试（Unit Tests）

**位置**：`src/**/*.test.ts`

**示例**：
```typescript
// src/core/status-manager.test.ts
import { describe, it, expect } from 'vitest';
import { StatusManager } from './status-manager';

describe('StatusManager', () => {
  describe('canTransition', () => {
    it('should allow transition from draft to ready', () => {
      const manager = new StatusManager();
      expect(manager.canTransition('draft', 'ready')).toBe(true);
    });

    it('should not allow transition from completed to draft', () => {
      const manager = new StatusManager();
      expect(manager.canTransition('completed', 'draft')).toBe(false);
    });
  });
});
```

### 集成测试（Integration Tests）

**位置**：`tests/integration/**/*.test.ts`

**示例**：
```typescript
// tests/integration/mcp-tools.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createMvp, createPlan } from '../../src/tools';
import { Database } from '../../src/core/database';

describe('MCP Tools Integration', () => {
  let db: Database;

  beforeEach(() => {
    db = new Database(':memory:');
  });

  it('should create MVP and then create Plan', async () => {
    // 1. Create MVP
    const mvp = await createMvp({
      title: 'Test MVP',
      milestones: [/* ... */]
    });

    // 2. Create Plan
    const plan = await createPlan({
      plan_id: 'M1-001',
      title: 'Test Plan',
      milestone: 'M1'
    });

    expect(plan.plan_id).toBe('M1-001');
  });
});
```

### E2E 测试（End-to-End Tests）

**位置**：`tests/e2e/**/*.test.ts`

**示例**：
```typescript
// tests/e2e/complete-workflow.test.ts
import { describe, it, expect } from 'vitest';
import { MCPServer } from '../../src/mcp-server';

describe('Complete Workflow', () => {
  it('should complete full project lifecycle', async () => {
    const server = new MCPServer();

    // Phase 0: Initialize MVP
    await server.callTool('create-mvp', {/* ... */});

    // Phase 1: Create Plan
    await server.callTool('create-plan', {/* ... */});

    // Phase 2: Create Task
    await server.callTool('create-task', {/* ... */});

    // Phase 3: Complete Task
    await server.callTool('update-task-status', {
      task_id: 'T001',
      status: 'completed'
    });

    // Phase 4: Export
    const exported = await server.callTool('export-plans', {
      milestone: 'M1'
    });

    expect(exported.files).toHaveLength(1);
  });
});
```

---

## 技术栈详细说明

### TypeScript 配置

**tsconfig.json**:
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
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

### vitest 配置

**vitest.config.ts**:
```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['tests/', 'dist/', '*.config.ts']
    }
  }
});
```

### pnpm 脚本

**package.json**:
```json
{
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "typecheck": "tsc --noEmit",
    "lint": "eslint src tests",
    "format": "prettier --write src tests"
  }
}
```

---

## 进度管理

### 当前里程碑：M1 基础设施

**进度**：0% (0/3 计划完成)

- [ ] M1-001: 数据库 Schema 设计与实现（待开始）
- [ ] M1-002: StatusManager 状态机（待开始）
- [ ] M1-003: MCP Server 基础框架（待开始）

### 下一步行动

1. 创建 `dev/plans/M1-001-database-schema.md`
2. 初始化项目结构（pnpm init, package.json）
3. 配置 TypeScript + vitest + ESLint
4. 编写数据库 Schema 测试
5. 实现数据库 Schema

---

## 参考

- [MVP.md](./MVP.md) — 完整里程碑和功能清单
- [docs/01-datamodel.md](../docs/01-datamodel.md) — 数据库设计
- [docs/02-interface.md](../docs/02-interface.md) — MCP Tools 接口定义
- [docs/06-workflow.md](../docs/06-workflow.md) — 完整工作流程
