# observer-workflow (workflow-mcp)

> Database-driven project management with LLM integration

## 快速开始

### 安装

```bash
# 使用 pnpm 安装依赖（自动生成 docs/INDEX.md）
pnpm install

# 手动生成文档索引
pnpm run generate-index

# 验证文档索引
pnpm run validate-index
```

### 测试

```bash
# 运行测试（watch mode）
pnpm test

# 运行测试（单次）
pnpm test:run

# 运行测试 UI
pnpm test:ui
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
