# M1-001: Monorepo 基础设施搭建

> **创建日期**：2025-10-16
> **里程碑**：M1 基础设施
> **功能清单**：M1-F001
> **状态**：已完成
> **完成日期**：2025-10-16
> **预计工期**：1 天

> **必读文档**：
> - [docs/04-packages.md](../../docs/04-packages.md) — Monorepo 包结构
> - [docs/00-architect.md](../../docs/00-architect.md) — 架构设计（技术选型）

---

## 1. 目标

搭建 pnpm workspace Monorepo 基础设施，创建 3 个 packages（mcp-server, dashboard, shared-types），配置 TypeScript 和 vitest。

## 2. 背景与动机

**为什么需要 Monorepo**：
1. **代码共享**：mcp-server 和 dashboard 共享类型定义（shared-types）
2. **统一构建**：一次性构建所有 packages
3. **依赖管理**：packages 间依赖关系清晰
4. **团队协作**：独立开发，统一发布

**为什么选择 pnpm workspace**：
- ✅ 磁盘空间节省（硬链接共享依赖）
- ✅ 安装速度快
- ✅ 严格依赖（防止幽灵依赖）

## 3. 验收标准（GIVEN-WHEN-THEN）

```
GIVEN 新项目初始化
WHEN 运行 pnpm install
THEN 创建 3 个 packages，每个 package 可独立构建和测试

GIVEN packages/shared-types 定义了 Plan 类型
WHEN packages/mcp-server 导入 @workflow-mcp/shared-types
THEN 可以正确使用 Plan 类型（类型检查通过）

GIVEN 所有 packages 配置完成
WHEN 运行 pnpm test
THEN 所有 packages 的测试执行（即使测试为空）
```

## 4. 依赖

### 前置任务
- 无（这是 M1 的第一个计划）

### 前置文档
- [docs/04-packages.md](../../docs/04-packages.md) — 完整的 Monorepo 结构定义

### 前置工具
- Node.js >= 18
- pnpm >= 8

## 5. 实施步骤

### 阶段 1: 初始化 Workspace（0.5 天）

**步骤**：

1. **创建根 package.json**
   ```bash
   cd /Users/hhh0x/workflows/doing/observer-workflow
   pnpm init
   ```

2. **配置 pnpm-workspace.yaml**
   ```yaml
   packages:
     - 'packages/*'
   ```

3. **配置根 package.json scripts**
   ```json
   {
     "scripts": {
       "build": "pnpm -r build",
       "dev": "pnpm -r --parallel dev",
       "test": "pnpm -r test",
       "typecheck": "pnpm -r typecheck",
       "clean": "pnpm -r clean"
     }
   }
   ```

4. **创建 packages 目录**
   ```bash
   mkdir -p packages/{mcp-server,dashboard,shared-types}
   ```

### 阶段 2: 配置 shared-types（0.5 天）

**步骤**：

1. **初始化 package**
   ```bash
   cd packages/shared-types
   pnpm init
   ```

2. **配置 package.json**
   ```json
   {
     "name": "@workflow-mcp/shared-types",
     "version": "0.1.0",
     "type": "module",
     "main": "dist/index.js",
     "types": "dist/index.d.ts",
     "scripts": {
       "build": "tsc",
       "dev": "tsc --watch",
       "typecheck": "tsc --noEmit",
       "clean": "rm -rf dist"
     }
   }
   ```

3. **创建 src 目录和初始文件**
   ```bash
   mkdir src
   touch src/index.ts src/plan.ts src/task.ts src/status.ts
   ```

4. **配置 tsconfig.json**
   ```json
   {
     "extends": "../../tsconfig.json",
     "compilerOptions": {
       "outDir": "dist",
       "rootDir": "src"
     },
     "include": ["src"]
   }
   ```

### 阶段 3: 配置 mcp-server（1 天）

**步骤**：

1. **初始化 package**
   ```bash
   cd packages/mcp-server
   pnpm init
   ```

2. **配置 package.json**
   ```json
   {
     "name": "@workflow-mcp/mcp-server",
     "version": "0.1.0",
     "type": "module",
     "main": "dist/index.js",
     "scripts": {
       "dev": "tsx watch src/index.ts",
       "build": "tsc",
       "test": "vitest run",
       "test:watch": "vitest",
       "typecheck": "tsc --noEmit",
       "clean": "rm -rf dist"
     },
     "dependencies": {
       "@workflow-mcp/shared-types": "workspace:*",
       "better-sqlite3": "^12.0.0",
       "zod": "^3.22.0"
     },
     "devDependencies": {
       "@types/better-sqlite3": "^7.6.0",
       "tsx": "^4.7.0",
       "typescript": "^5.3.0",
       "vitest": "^1.0.0"
     }
   }
   ```

3. **创建目录结构**
   ```bash
   mkdir -p src/{core,db,tools,resources}
   mkdir -p tests/{core,tools,integration}
   ```

4. **创建初始文件**
   ```bash
   touch src/index.ts
   touch src/core/.gitkeep
   touch src/db/.gitkeep
   touch src/tools/.gitkeep
   touch src/resources/.gitkeep
   ```

5. **配置 tsconfig.json**
   ```json
   {
     "extends": "../../tsconfig.json",
     "compilerOptions": {
       "outDir": "dist",
       "rootDir": "src",
       "types": ["node", "vitest/globals"]
     },
     "include": ["src", "tests"]
   }
   ```

6. **配置 vitest.config.ts**
   ```typescript
   import { defineConfig } from 'vitest/config';

   export default defineConfig({
     test: {
       globals: true,
       environment: 'node',
       include: ['src/**/*.test.ts', 'tests/**/*.test.ts']
     }
   });
   ```

### 阶段 4: 配置 dashboard（1 天）

**步骤**：

1. **初始化 Vite + React 项目**
   ```bash
   cd packages/dashboard
   pnpm create vite . --template react-ts
   ```

2. **修改 package.json**
   ```json
   {
     "name": "@workflow-mcp/dashboard",
     "version": "0.1.0",
     "type": "module",
     "scripts": {
       "dev": "vite",
       "build": "tsc && vite build",
       "preview": "vite preview",
       "test": "vitest run",
       "test:watch": "vitest",
       "typecheck": "tsc --noEmit",
       "clean": "rm -rf dist"
     },
     "dependencies": {
       "@workflow-mcp/shared-types": "workspace:*",
       "react": "^18.2.0",
       "react-dom": "^18.2.0"
     },
     "devDependencies": {
       "@types/react": "^18.2.0",
       "@types/react-dom": "^18.2.0",
       "@vitejs/plugin-react": "^4.2.0",
       "typescript": "^5.3.0",
       "vite": "^5.0.0",
       "vitest": "^1.0.0"
     }
   }
   ```

3. **创建目录结构**
   ```bash
   mkdir -p src/{components,hooks,api}
   ```

### 阶段 5: 配置根 TypeScript（0.5 天）

**步骤**：

1. **创建根 tsconfig.json**
   ```json
   {
     "compilerOptions": {
       "target": "ES2022",
       "module": "ESNext",
       "moduleResolution": "bundler",
       "lib": ["ES2022"],
       "strict": true,
       "esModuleInterop": true,
       "skipLibCheck": true,
       "forceConsistentCasingInFileNames": true,
       "resolveJsonModule": true,
       "allowSyntheticDefaultImports": true,
       "declaration": true,
       "declarationMap": true,
       "sourceMap": true,
       "baseUrl": ".",
       "paths": {
         "@workflow-mcp/shared-types": ["packages/shared-types/src"],
         "@workflow-mcp/mcp-server": ["packages/mcp-server/src"]
       }
     }
   }
   ```

2. **安装根依赖**
   ```bash
   pnpm add -D typescript vitest tsx @types/node -w
   ```

### 阶段 6: 验证构建（0.5 天）

**步骤**：

1. **安装所有依赖**
   ```bash
   pnpm install
   ```

2. **构建所有 packages**
   ```bash
   pnpm build
   ```

3. **运行所有测试**
   ```bash
   pnpm test
   ```

4. **类型检查**
   ```bash
   pnpm typecheck
   ```

## 6. 影响范围

### 会创建的文件

```
observer-workflow/
├── package.json                         # 根 package.json
├── pnpm-workspace.yaml                  # Workspace 配置
├── tsconfig.json                        # 根 TypeScript 配置
├── .gitignore                           # Git 忽略文件
├── packages/
│   ├── shared-types/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── plan.ts
│   │       ├── task.ts
│   │       └── status.ts
│   │
│   ├── mcp-server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── core/
│   │   │   ├── db/
│   │   │   ├── tools/
│   │   │   └── resources/
│   │   └── tests/
│   │       ├── core/
│   │       ├── tools/
│   │       └── integration/
│   │
│   └── dashboard/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── index.html
│       └── src/
│           ├── App.tsx
│           ├── main.tsx
│           ├── components/
│           ├── hooks/
│           └── api/
```

### 会影响的模块

- **无**（这是项目的第一个模块）

## 7. 测试计划

### 验证 Workspace

```bash
# 验证所有 packages 可见
pnpm list -r --depth 0

# 输出应包含：
# @workflow-mcp/shared-types
# @workflow-mcp/mcp-server
# @workflow-mcp/dashboard
```

### 验证类型共享

在 `packages/mcp-server/src/index.ts` 中：

```typescript
import type { Plan } from '@workflow-mcp/shared-types';

const plan: Plan = {
  id: 'M1-001',
  title: 'Test Plan',
  milestone: 'M1',
  status: 'pending',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

console.log(plan);
```

运行 `pnpm -F mcp-server typecheck` 应通过。

### 验证构建

```bash
# 构建所有 packages
pnpm build

# 检查输出目录
ls packages/shared-types/dist
ls packages/mcp-server/dist
ls packages/dashboard/dist
```

## 8. 回滚计划

**失败场景 1**：pnpm workspace 配置错误
- **恢复方案**：删除 `pnpm-lock.yaml`，重新 `pnpm install`

**失败场景 2**：TypeScript path mapping 不生效
- **恢复方案**：检查根 `tsconfig.json` 的 `baseUrl` 和 `paths` 配置

## 9. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| pnpm 版本不兼容 | 安装失败 | 在文档中明确 pnpm >= 8 要求 |
| workspace 依赖循环 | 构建失败 | shared-types 不依赖其他 packages |
| TypeScript 版本冲突 | 类型检查失败 | 所有 packages 使用相同版本 |

## 10. 完成检查清单

- [x] pnpm-workspace.yaml 创建完成
- [x] 3 个 packages 目录结构创建完成
- [x] 所有 package.json 配置完成
- [x] 所有 tsconfig.json 配置完成
- [x] `pnpm install` 成功
- [x] `pnpm build` 成功
- [x] `pnpm test` 成功（即使测试为空）
- [x] `pnpm typecheck` 成功
- [x] shared-types 可以被 mcp-server 正确导入

## 11. 参考

- [docs/04-packages.md](../../docs/04-packages.md) — Monorepo 包结构
- [pnpm workspace 文档](https://pnpm.io/workspaces)
- [TypeScript Project References](https://www.typescriptlang.org/docs/handbook/project-references.html)
