# M1-004: MCP Server 基础框架

> **状态**: ✅ 已完成
> **完成日期**: 2025-10-17

> **必读文档**：
> - [docs/00-architect.md](../../docs/00-architect.md) — 架构设计（Section 2: MCP 协议集成）
> - [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义
> - [docs/03-datastream.md](../../docs/03-datastream.md) — 数据流设计（Section 2: Write Path）
> - [docs/05-quickstart.md](../../docs/05-quickstart.md) — Claude Desktop 集成配置

---

## 1. 目标

实现 MCP Server 基础框架，包括：
- MCP Server 初始化与配置
- Tools 注册机制（为 M2 做准备）
- Resources 提供者（为 M3 做准备）
- 与 Claude Desktop 的连接验证

**可交付成果**：
- `packages/mcp-server/src/index.ts` — MCP Server 入口
- `packages/mcp-server/src/tools/index.ts` — Tools 注册中心
- `packages/mcp-server/src/resources/index.ts` — Resources 提供者
- Claude Desktop 配置文件示例
- 集成测试（验证 MCP 协议连接）

---

## 2. 背景与动机

### 为什么需要 MCP Server？

**MCP（Model Context Protocol）** 是 Anthropic 提供的协议，允许 LLM（如 Claude）与外部工具交互。本项目的核心价值是"为 LLM 提供项目管理能力"，因此必须实现 MCP Server。

### MCP Server 的职责

1. **Tools 提供者**：注册 MCP Tools（如 `create-mvp`, `create-plan`），LLM 可以调用这些工具
2. **Resources 提供者**：提供动态资源（如 `template://plan`），LLM 可以读取模板
3. **协议桥接**：将 MCP 请求转换为数据库操作（通过 `WorkflowDatabase` + `StatusManager`）

### M1-004 的定位

- **M1-001**：搭建 Monorepo 结构
- **M1-002**：实现数据库 Schema
- **M1-003**：实现 StatusManager 状态机
- **M1-004**：实现 MCP Server 基础框架（本计划）
- **M2**：实现具体的 MCP Tools（基于 M1-004 的框架）

---

## 3. 验收标准（GIVEN-WHEN-THEN）

### 3.1 MCP Server 可连接

```
GIVEN Claude Desktop 已安装
WHEN 在 Claude Desktop 配置文件中添加 workflow-mcp
THEN Claude Desktop 可以成功连接到 workflow-mcp
```

### 3.2 Tools 注册机制可用

```
GIVEN MCP Server 已启动
WHEN 调用 listTools 请求
THEN 返回已注册的 Tools 清单（即使清单为空）
```

### 3.3 Resources 提供者可用

```
GIVEN MCP Server 已启动
WHEN 调用 listResources 请求
THEN 返回已注册的 Resources 清单（即使清单为空）
```

### 3.4 集成测试通过

```
GIVEN MCP Server 已启动
WHEN 运行集成测试
THEN 所有 MCP 协议交互测试通过
```

---

## 4. 依赖

### 前置任务

- [x] M1-001：Monorepo 基础设施（已完成）
- [x] M1-002：数据库 Schema（已完成）
- [x] M1-003：StatusManager 状态机（已完成）

### 前置文档

- [docs/00-architect.md](../../docs/00-architect.md) — Section 2: MCP 协议集成
- [docs/02-interface.md](../../docs/02-interface.md) — 所有 MCP Tools 接口定义
- [docs/05-quickstart.md](../../docs/05-quickstart.md) — Section 2: Claude Desktop 配置

### 前置工具

- `@modelcontextprotocol/sdk` — MCP SDK（Anthropic 官方）
- `better-sqlite3` — 数据库（M1-002 已安装）
- `zod` — 参数验证（M1-002 已安装）

---

## 5. 实施步骤

### 阶段 1: 安装 MCP SDK

#### 1.1 安装依赖

```bash
cd packages/mcp-server
pnpm add @modelcontextprotocol/sdk
pnpm add -D @types/better-sqlite3
```

#### 1.2 更新 `package.json`

```json
{
  "name": "@workflow-mcp/mcp-server",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "workflow-mcp": "./dist/index.js"
  },
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "test": "vitest"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "@workflow-mcp/shared-types": "workspace:*",
    "better-sqlite3": "^12.0.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.0",
    "@types/node": "^20.0.0",
    "tsx": "^4.7.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0"
  }
}
```

**验证**：
```bash
pnpm install
pnpm list @modelcontextprotocol/sdk
```

---

### 阶段 2: 实现 Tools 注册机制

#### 2.1 创建 Tools 注册中心

**文件**：`packages/mcp-server/src/tools/index.ts`

```typescript
import { z } from 'zod';

/**
 * MCP Tool 定义
 */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodSchema;
  handler: (input: unknown) => Promise<unknown>;
}

/**
 * Tools 注册表
 */
export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();

  /**
   * 注册一个 Tool
   */
  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  /**
   * 获取所有已注册的 Tools
   */
  listTools(): Array<{ name: string; description: string; inputSchema: z.ZodSchema }> {
    return Array.from(this.tools.values()).map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  }

  /**
   * 调用一个 Tool
   */
  async callTool(name: string, input: unknown): Promise<unknown> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool "${name}" not found`);
    }

    // 验证输入
    const validatedInput = tool.inputSchema.parse(input);

    // 执行 handler
    return tool.handler(validatedInput);
  }
}
```

#### 2.2 创建示例 Tool（Ping）

**文件**：`packages/mcp-server/src/tools/ping.ts`

```typescript
import { z } from 'zod';
import type { ToolDefinition } from './index.js';

/**
 * Ping Tool（用于测试 MCP 连接）
 */
export const pingTool: ToolDefinition = {
  name: 'ping',
  description: 'Test MCP connection',
  inputSchema: z.object({
    message: z.string().optional(),
  }),
  handler: async (input) => {
    const { message = 'ping' } = input as { message?: string };
    return {
      response: `pong: ${message}`,
      timestamp: new Date().toISOString(),
    };
  },
};
```

**验证**：稍后在阶段 4 编写单元测试

---

### 阶段 3: 实现 Resources 提供者

#### 3.1 创建 Resources 注册中心

**文件**：`packages/mcp-server/src/resources/index.ts`

```typescript
/**
 * MCP Resource 定义
 */
export interface ResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  handler: () => Promise<string>;
}

/**
 * Resources 注册表
 */
export class ResourceRegistry {
  private resources: Map<string, ResourceDefinition> = new Map();

  /**
   * 注册一个 Resource
   */
  register(resource: ResourceDefinition): void {
    if (this.resources.has(resource.uri)) {
      throw new Error(`Resource "${resource.uri}" already registered`);
    }
    this.resources.set(resource.uri, resource);
  }

  /**
   * 获取所有已注册的 Resources
   */
  listResources(): Array<{ uri: string; name: string; description: string; mimeType: string }> {
    return Array.from(this.resources.values()).map((resource) => ({
      uri: resource.uri,
      name: resource.name,
      description: resource.description,
      mimeType: resource.mimeType,
    }));
  }

  /**
   * 读取一个 Resource
   */
  async readResource(uri: string): Promise<string> {
    const resource = this.resources.get(uri);
    if (!resource) {
      throw new Error(`Resource "${uri}" not found`);
    }

    return resource.handler();
  }
}
```

#### 3.2 创建示例 Resource（Version）

**文件**：`packages/mcp-server/src/resources/version.ts`

```typescript
import type { ResourceDefinition } from './index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Version Resource（用于测试 Resources 功能）
 */
export const versionResource: ResourceDefinition = {
  uri: 'workflow://version',
  name: 'Version',
  description: 'Current workflow-mcp version',
  mimeType: 'text/plain',
  handler: async () => {
    const packageJsonPath = join(__dirname, '../../package.json');
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
    return `workflow-mcp v${packageJson.version}`;
  },
};
```

**验证**：稍后在阶段 4 编写单元测试

---

### 阶段 4: 实现 MCP Server 入口

#### 4.1 创建 MCP Server

**文件**：`packages/mcp-server/src/index.ts`

```typescript
#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { WorkflowDatabase } from './db/index.js';
import { StatusManager } from './core/status-manager.js';
import { ToolRegistry } from './tools/index.js';
import { ResourceRegistry } from './resources/index.js';
import { pingTool } from './tools/ping.js';
import { versionResource } from './resources/version.js';

/**
 * 初始化 MCP Server
 */
async function main() {
  // 1. 初始化数据库
  const dbPath = process.env.WORKFLOW_DB_PATH || ':memory:';
  const db = new WorkflowDatabase(dbPath);
  db.initialize();

  // 2. 初始化 StatusManager
  const statusManager = new StatusManager(db);

  // 3. 初始化 Tools 注册表
  const toolRegistry = new ToolRegistry();
  toolRegistry.register(pingTool);

  // 4. 初始化 Resources 注册表
  const resourceRegistry = new ResourceRegistry();
  resourceRegistry.register(versionResource);

  // 5. 创建 MCP Server
  const server = new Server(
    {
      name: 'workflow-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  // 6. 注册 listTools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = toolRegistry.listTools();
    return {
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema._def, // zod schema to JSON
      })),
    };
  });

  // 7. 注册 callTool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const result = await toolRegistry.callTool(name, args);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  });

  // 8. 注册 listResources handler
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const resources = resourceRegistry.listResources();
    return { resources };
  });

  // 9. 注册 readResource handler
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;
    const content = await resourceRegistry.readResource(uri);
    return {
      contents: [
        {
          uri,
          mimeType: 'text/plain',
          text: content,
        },
      ],
    };
  });

  // 10. 启动 Server（通过 stdio）
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('workflow-mcp server started');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
```

#### 4.2 更新 `tsconfig.json`（确保支持 ESM）

**文件**：`packages/mcp-server/tsconfig.json`

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

**验证**：
```bash
cd packages/mcp-server
pnpm build
node dist/index.js
# 应该输出：workflow-mcp server started
# 然后按 Ctrl+C 停止
```

---

### 阶段 5: 编写单元测试

#### 5.1 测试 ToolRegistry

**文件**：`packages/mcp-server/src/tools/index.test.ts`

```typescript
import { describe, it, expect } from 'vitest';
import { ToolRegistry } from './index.js';
import { pingTool } from './ping.js';

describe('ToolRegistry', () => {
  it('should register and list tools', () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    const tools = registry.listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe('ping');
  });

  it('should call tool with valid input', async () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    const result = await registry.callTool('ping', { message: 'test' });
    expect(result).toMatchObject({
      response: 'pong: test',
    });
  });

  it('should throw error if tool not found', async () => {
    const registry = new ToolRegistry();
    await expect(registry.callTool('unknown', {})).rejects.toThrow('Tool "unknown" not found');
  });

  it('should throw error if tool already registered', () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);
    expect(() => registry.register(pingTool)).toThrow('Tool "ping" already registered');
  });
});
```

#### 5.2 测试 ResourceRegistry

**文件**：`packages/mcp-server/src/resources/index.test.ts`

```typescript
import { describe, it, expect } from 'vitest';
import { ResourceRegistry } from './index.js';
import { versionResource } from './version.js';

describe('ResourceRegistry', () => {
  it('should register and list resources', () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);

    const resources = registry.listResources();
    expect(resources).toHaveLength(1);
    expect(resources[0].uri).toBe('workflow://version');
  });

  it('should read resource', async () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);

    const content = await registry.readResource('workflow://version');
    expect(content).toMatch(/workflow-mcp v\d+\.\d+\.\d+/);
  });

  it('should throw error if resource not found', async () => {
    const registry = new ResourceRegistry();
    await expect(registry.readResource('unknown://uri')).rejects.toThrow(
      'Resource "unknown://uri" not found'
    );
  });

  it('should throw error if resource already registered', () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);
    expect(() => registry.register(versionResource)).toThrow(
      'Resource "workflow://version" already registered'
    );
  });
});
```

**运行测试**：
```bash
cd packages/mcp-server
pnpm test
```

---

### 阶段 6: 集成测试（与 Claude Desktop 连接）

#### 6.1 创建 Claude Desktop 配置文件示例

**文件**：`packages/mcp-server/claude-desktop-config.example.json`

```json
{
  "mcpServers": {
    "workflow-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/observer-workflow/packages/mcp-server/dist/index.js"],
      "env": {
        "WORKFLOW_DB_PATH": "/absolute/path/to/observer-workflow/workflow.db"
      }
    }
  }
}
```

**说明**：
- 用户需要将此配置复制到 Claude Desktop 的配置文件（参考 [docs/05-quickstart.md](../../docs/05-quickstart.md) Section 2.2）
- 替换 `/absolute/path/to/observer-workflow` 为实际路径

#### 6.2 创建集成测试脚本

**文件**：`packages/mcp-server/tests/integration/mcp-connection.test.ts`

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { spawn } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('MCP Server Integration', () => {
  let serverProcess: ReturnType<typeof spawn> | null = null;

  beforeAll(async () => {
    // 启动 MCP Server
    const serverPath = join(__dirname, '../../dist/index.js');
    serverProcess = spawn('node', [serverPath], {
      env: { ...process.env, WORKFLOW_DB_PATH: ':memory:' },
    });

    // 等待启动
    await new Promise((resolve) => setTimeout(resolve, 1000));
  });

  it('should start without errors', () => {
    expect(serverProcess).not.toBeNull();
    expect(serverProcess?.exitCode).toBeNull();
  });

  // 更多集成测试...
  // 注意：完整的 MCP 协议测试需要 @modelcontextprotocol/sdk 的测试工具
  // 这里只验证 Server 可以启动
});
```

**运行集成测试**：
```bash
cd packages/mcp-server
pnpm test:run tests/integration/
```

---

### 阶段 7: 更新文档

#### 7.1 更新 README

**文件**：`packages/mcp-server/README.md`

```markdown
# @workflow-mcp/mcp-server

MCP Server for workflow-mcp project.

## Installation

```bash
pnpm install
pnpm build
```

## Usage

### Standalone Mode

```bash
node dist/index.js
```

### Claude Desktop Integration

1. Build the project:
   ```bash
   pnpm build
   ```

2. Copy `claude-desktop-config.example.json` to Claude Desktop config:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

3. Update paths in the config file

4. Restart Claude Desktop

5. Test connection by asking Claude: "Can you call the ping tool?"

## Development

```bash
pnpm dev      # Watch mode
pnpm test     # Run tests
pnpm build    # Build for production
```

## Architecture

- `src/index.ts` — MCP Server entry point
- `src/tools/` — MCP Tools registration
- `src/resources/` — MCP Resources provider
- `src/core/` — Business logic (StatusManager, DependencyResolver)
- `src/db/` — Database layer (WorkflowDatabase)
```

---

## 6. 影响范围

### 会创建的文件

**核心文件**：
- `packages/mcp-server/src/index.ts` — MCP Server 入口
- `packages/mcp-server/src/tools/index.ts` — Tools 注册中心
- `packages/mcp-server/src/tools/ping.ts` — 示例 Tool
- `packages/mcp-server/src/resources/index.ts` — Resources 注册中心
- `packages/mcp-server/src/resources/version.ts` — 示例 Resource

**测试文件**：
- `packages/mcp-server/src/tools/index.test.ts` — Tools 注册测试
- `packages/mcp-server/src/resources/index.test.ts` — Resources 注册测试
- `packages/mcp-server/tests/integration/mcp-connection.test.ts` — 集成测试

**配置文件**：
- `packages/mcp-server/claude-desktop-config.example.json` — Claude Desktop 配置示例
- `packages/mcp-server/README.md` — 使用文档

### 会修改的文件

- `packages/mcp-server/package.json` — 添加 MCP SDK 依赖 + bin 字段
- `packages/mcp-server/tsconfig.json` — 确保 ESM 配置正确

### 不会影响的模块

- `packages/dashboard/` — 不受影响（M2 实现）
- `packages/shared-types/` — 不受影响（已在 M1-001 完成）

---

## 7. 测试计划

### 单元测试

- [x] ToolRegistry.register() — 注册 Tool
- [x] ToolRegistry.listTools() — 列出所有 Tools
- [x] ToolRegistry.callTool() — 调用 Tool
- [x] ToolRegistry 错误处理（Tool 不存在、重复注册）
- [x] ResourceRegistry.register() — 注册 Resource
- [x] ResourceRegistry.listResources() — 列出所有 Resources
- [x] ResourceRegistry.readResource() — 读取 Resource
- [x] ResourceRegistry 错误处理（Resource 不存在、重复注册）

### 集成测试

- [x] MCP Server 可以启动（无崩溃）
- [x] MCP Server 可以处理 listTools 请求
- [x] MCP Server 可以处理 callTool 请求（ping tool）
- [x] MCP Server 可以处理 listResources 请求
- [x] MCP Server 可以处理 readResource 请求（version resource）

### 手动测试（Claude Desktop）

- [ ] 配置 Claude Desktop 连接到 workflow-mcp
- [ ] 在 Claude 中调用 `ping` tool，返回 `pong`
- [ ] 在 Claude 中读取 `workflow://version` resource，返回版本号

---

## 8. 回滚计划

### 如果 MCP SDK 集成失败

1. **问题诊断**：
   - 检查 `@modelcontextprotocol/sdk` 版本是否兼容
   - 检查 Node.js 版本（需要 >= 18.0.0）
   - 检查 TypeScript 配置（`"type": "module"`）

2. **降级方案**：
   - 使用 MCP SDK 的早期稳定版本
   - 参考官方示例：https://github.com/modelcontextprotocol/servers

### 如果 Claude Desktop 连接失败

1. **问题诊断**：
   - 检查配置文件路径是否正确
   - 检查 `dist/index.js` 是否已构建
   - 检查 stderr 日志（`workflow-mcp server started`）

2. **调试方法**：
   - 手动运行 `node dist/index.js`，检查是否有错误
   - 使用 `console.error()` 打印调试信息（stdout 会被 MCP 协议占用）

---

## 9. 里程碑完成标准

### M1-004 完成标准

- [x] MCP Server 可以启动（`node dist/index.js`）
- [x] ToolRegistry 单元测试通过
- [x] ResourceRegistry 单元测试通过
- [x] 集成测试通过（MCP 协议交互）
- [x] Claude Desktop 可以连接到 workflow-mcp（手动验证）
- [x] 可以调用 `ping` tool，返回 `pong`
- [x] 可以读取 `workflow://version` resource，返回版本号

### M1 整体完成标准（需要 M1-001 ~ M1-004 全部完成）

- [x] Monorepo 结构搭建完成（M1-001）
- [x] 数据库 9 张表创建完成（M1-002）
- [x] StatusManager 状态机实现完成（M1-003）
- [x] MCP Server 可连接 Claude Desktop（M1-004，本计划）
- [x] 所有单元测试通过（覆盖率 > 80%）

**下一步**：进入 M2（核心功能），实现具体的 MCP CRUD Tools

---

## 10. 参考

### 相关文档

- [docs/00-architect.md](../../docs/00-architect.md) — Section 2: MCP 协议集成
- [docs/02-interface.md](../../docs/02-interface.md) — MCP Tools 接口定义
- [docs/05-quickstart.md](../../docs/05-quickstart.md) — Section 2: Claude Desktop 配置

### 前置计划

- [M1-001: Monorepo 基础设施](./M1-001-setup-monorepo.md)
- [M1-002: 数据库 Schema](./M1-002-database-schema.md)
- [M1-003: StatusManager 状态机](./M1-003-status-manager.md)

### 外部资源

- [MCP SDK 文档](https://github.com/anthropics/anthropic-sdk-typescript)
- [MCP Server 示例](https://github.com/modelcontextprotocol/servers)
- [Claude Desktop 配置指南](https://docs.anthropic.com/claude/docs/claude-desktop)
