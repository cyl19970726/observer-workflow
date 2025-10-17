# observer-workflow (workflow-mcp)

> Database-driven project management with LLM integration

## 快速开始

### 1. 安装依赖

```bash
# 克隆仓库
git clone <your-repo-url>
cd observer-workflow

# 使用 pnpm 安装依赖
pnpm install

# 构建所有包
pnpm build
```

### 2. 配置 Claude Code MCP

**方法 1: 使用 CLI 命令添加（推荐）**

```bash
# 添加 workflow-mcp 服务器（stdio 模式）
claude mcp add --transport stdio workflow-mcp -- node $(pwd)/packages/mcp-server/dist/index.js
```

**方法 2: 手动编辑配置文件**

配置文件位置：
- **macOS**: `~/Library/Application Support/ClaudeCode/mcp.json`
- **Windows**: `%APPDATA%\ClaudeCode\mcp.json`
- **Linux**: `~/.config/claude-code/mcp.json`

添加以下配置：

```json
{
  "mcpServers": {
    "workflow-mcp": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/observer-workflow/packages/mcp-server/dist/index.js"],
      "env": {
        "WORKFLOW_DB_PATH": "/absolute/path/to/observer-workflow/workflow.db"
      }
    }
  }
}
```

**重要**：
- 将 `/absolute/path/to/observer-workflow` 替换为实际的项目路径
- 确保已运行 `pnpm build` 构建项目
- 重启 Claude Code 使配置生效

**验证配置**：

在 Claude Code 中询问：
```
Can you list all milestones using the list-milestones tool?
```

如果配置正确，Claude 会调用 MCP 工具返回里程碑列表。

### 3. 启动 Dashboard（可选）

Dashboard 提供 Web UI 可视化项目进度。

```bash
# 进入 dashboard 目录
cd packages/dashboard

# 开发模式启动（热重载）
pnpm dev

# 构建生产版本
pnpm build

# 预览生产版本
pnpm preview
```

Dashboard 默认访问地址：`http://localhost:5173`

**配置数据库路径**：

Dashboard 默认从当前目录读取 `workflow.db`。如需自定义：

```bash
# 设置环境变量
export VITE_DB_PATH=/path/to/your/workflow.db
pnpm dev
```

### 4. 测试

```bash
# 运行所有测试
pnpm test

# 运行测试（watch 模式）
pnpm test:watch

# 运行特定包的测试
pnpm -F mcp-server test
pnpm -F dashboard test
pnpm -F shared-types test

# 类型检查
pnpm typecheck
```

## 文档

完整文档位于 `docs/` 目录：

- **[docs/INDEX.md](./docs/INDEX.md)** — 文档索引（自动生成，包含详细章节结构）
- **[docs/ADR.md](./docs/ADR.md)** — 架构决策记录
- **[docs/00-architect.md](./docs/00-architect.md)** — 架构设计
- **[docs/01-datamodel.md](./docs/01-datamodel.md)** — 数据模型
- **[docs/02-interface.md](./docs/02-interface.md)** — MCP 接口
- **[docs/03-datastream.md](./docs/03-datastream.md)** — 数据流
- **[docs/04-packages.md](./docs/04-packages.md)** — 包结构
- **[docs/05-quickstart.md](./docs/05-quickstart.md)** — 快速开始

## 核心特性

1. **多模块联动引擎**：任务完成 → 自动解除依赖 → 更新计划进度 → 更新里程碑
2. **依赖管理系统**：自动解除阻塞、检测循环依赖
3. **架构决策追踪器**：ADR 变更 → 影响分析 → 重构执行
4. **LLM 协作平台**：Claude 通过 MCP 直接读写项目状态

## 设计原则

- **P0: 多模块联动能力** — 自动化的跨模块联动
- **P1: 状态一致性** — Database 作为唯一真相源
- **P2: 实时查询能力** — 毫秒级响应的复杂查询
- **P3: Git 可追踪性** — 通过 Markdown 导出支持 Git 追踪
- **P4: LLM 友好性** — MCP Tools + Resources
- **P5: 项目管理边界** — 只管理项目管理数据，不管理项目本身

## 架构

```
Database (SQLite)
    ↓ (Event Triggers)
Sync Layer (MvpSync, TruthSync, PlanMarkdownExporter)
    ↓ (Auto Export)
Markdown Documents (MVP.md, TRUTH.md, plan/*.md)
```

**核心模块**：
- **StatusManager** — 状态机管理、自动级联更新
- **Sync Layer** — Database → Markdown 单向同步
- **MCP Server** — Tools, Resources, Query Tools
- **Dashboard** — Web UI（可选）

## 项目状态

**当前版本**: 0.1.0

**已完成**：
- ✅ 架构设计文档（00-05.md）
- ✅ ADR 定义（P5 原则 + 5 个 ADR）
- ✅ 文档索引生成脚本（generate-index.ts）
- ✅ 文档索引验证脚本（validate-index.ts）
- ✅ 单元测试（vitest）

**待实现**：
- ⏳ MCP Server 实现
- ⏳ StatusManager 实现
- ⏳ Sync Layer 实现
- ⏳ Dashboard 实现

## License

MIT
