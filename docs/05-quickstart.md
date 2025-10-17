# 05 — 快速开始

> 本文档提供 workflow-mcp 的安装、配置、使用指南
> 参考：[04-packages.md](./04-packages.md)

---

## 5.1 安装

### 5.1.1 前置要求

- Node.js >= 18
- pnpm >= 8
- Claude Desktop（用于 MCP 协议）

### 5.1.2 安装步骤

```bash
# 1. 克隆仓库
git clone https://github.com/your-org/workflow-mcp.git
cd workflow-mcp

# 2. 安装依赖
pnpm install  # 自动生成 docs/INDEX.md

# 3. 初始化数据库
pnpm -F mcp-server db:init

# 4. 构建所有包
pnpm build

# 5. 启动 MCP Server
pnpm -F mcp-server dev
```

---

## 5.2 配置 Claude Desktop

### 5.2.1 编辑配置文件

打开 Claude Desktop 配置文件：
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

### 5.2.2 添加 workflow-mcp 服务器

```json
{
  "mcpServers": {
    "workflow-mcp": {
      "command": "node",
      "args": ["/path/to/workflow-mcp/packages/mcp-server/dist/index.js"],
      "env": {
        "DATABASE_PATH": "/path/to/workflow-mcp/data/workflow.db"
      }
    }
  }
}
```

### 5.2.3 重启 Claude Desktop

重启后，Claude Desktop 会自动连接到 workflow-mcp 服务器

---

## 5.3 基本使用

### 5.3.0 初始化 MVP（首次使用）

在 Claude Desktop 中输入：

```
请初始化 workflow-mcp 项目的 MVP，包含以下里程碑和功能清单：

M1: 基础设施 (2025-11-01)
- 实现 SQLite schema
- 实现 StatusManager
- 实现 MCP Tools

M2: 核心功能 (2025-12-01)
- 实现按需导出机制
- 实现审核模式
```

Claude 会调用 `create-mvp` MCP Tool，一次性创建：
- 1 个 MVP 记录
- 2 个 Milestones (M1, M2)
- 5 个功能清单项 (M1-F001 ~ M2-F002)

**查看 MVP 状态**：
```
显示 MVP 进度
```

Claude 会调用 `read-mvp`，返回包含所有功能清单的 Markdown 内容

### 5.3.1 从功能清单创建计划

在 Claude Desktop 中输入：

```
为 M1 的第一个功能创建计划
```

Claude 会：
1. 调用 `read-milestone({ milestone: 'M1' })` 查看功能清单
2. 选择 M1-F001（实现 SQLite schema）
3. 调用 `create-plan` 创建计划并关联功能：
   ```typescript
   createPlan({
     plan_id: 'M1-001',
     title: '实现 SQLite schema',
     milestone: 'M1',
     functionality_id: 'M1-F001'  // ← 自动关联
   })
   ```

**或者手动指定功能**：
```
为功能 M1-F001 创建计划 M1-001
```

### 5.3.2 创建任务

```
为计划 M1-001 创建 3 个任务：
1. 实现 SQLite schema（T001）
2. 实现 StatusManager 类（T002，依赖 T001）
3. 实现 MvpSync 同步器（T003，依赖 T002）
```

Claude 会调用 `create-task` 创建 3 个任务，并自动设置依赖关系

### 5.3.3 更新任务状态

```
标记任务 T001 为已完成
```

Claude 会调用 `update-task-status`，触发自动级联：
1. T001 状态 → completed
2. T002 依赖满足 → blocked → pending
3. 计划 M1-001 进度更新（数据库）

### 5.3.4 查询项目状态

```
查询所有阻塞中的任务
```

Claude 会调用 `list-tasks({ status: 'blocked' })`，返回实时数据

### 5.3.5 导出计划到 Markdown

```
导出里程碑 M1 的所有已完成计划
```

Claude 会调用 `export-plans({ milestone: 'M1', status: 'completed' })`，生成 Markdown 文件到 `.agent-context/plan/`

---

## 5.4 启动 Dashboard

### 5.4.1 启动开发服务器

```bash
pnpm -F dashboard dev
```

浏览器打开 `http://localhost:5173`

### 5.4.2 Dashboard 功能

- **项目概览**：里程碑进度条、关键指标
- **计划列表**：按里程碑分组、状态筛选
- **任务看板**：Kanban 视图、依赖关系图
- **状态历史**：时间线、状态变更记录

---

## 5.5 项目初始化

### 5.5.1 初始化文档体系

```bash
# 如果是新项目，需要创建文档
mkdir -p docs
touch docs/00-architect.md
touch docs/01-datamodel.md
# ...

# 生成文档索引
pnpm run generate-index

# 验证索引正确性
pnpm run validate-index
```

### 5.5.2 初始化 MVP.md

使用 `read-mvp` MCP Tool 查看 MVP 状态（实时从数据库生成）：

```bash
# 或者手动创建 MVP.md（可选，用于 Git 追踪）
```

```markdown
# 项目里程碑

## M1: 基础设施

**进度**: 0%

**计划清单**：
- 📋 M1-001: 初始化项目基础设施

## M2: 核心功能

**进度**: 0%

**计划清单**：
- 📋 M2-001: 实现 MCP Tools
- 📋 M2-002: 实现按需导出机制
```

### 5.5.3 初始化 TRUTH.md

创建 `TRUTH.md`：

```markdown
# 架构决策记录

## ADR 索引

| ADR | 标题 | 状态 | 日期 |
|-----|------|------|------|
| ADR-001 | Database 作为唯一真相源 | Active | 2025-10-15 |

## ADR-001: Database 作为唯一真相源

（复制 docs/ADR.md 的内容）
```

---

## 5.6 常见命令

```bash
# 开发模式（所有包并行启动）
pnpm dev

# 构建所有包
pnpm build

# 运行测试
pnpm test

# 生成文档索引
pnpm run generate-index

# 验证文档索引
pnpm run validate-index

# 清理构建产物
pnpm clean

# 数据库迁移
pnpm -F mcp-server db:migrate

# 数据库重置（危险操作）
pnpm -F mcp-server db:reset
```

---

## 5.7 故障排查

### 5.7.1 MCP Server 无法连接

**症状**：Claude Desktop 无法调用 MCP Tools

**检查**：
1. 检查 `claude_desktop_config.json` 路径是否正确
2. 检查 MCP Server 是否运行：`ps aux | grep mcp-server`
3. 查看日志：`tail -f ~/.workflow-mcp/logs/mcp-server.log`

**解决方案**：
```bash
# 重启 MCP Server
pnpm -F mcp-server dev

# 重启 Claude Desktop
killall "Claude" && open -a "Claude"
```

### 5.7.2 数据库锁定

**症状**：`Error: database is locked`

**原因**：多个进程同时访问 SQLite

**解决方案**：
```bash
# 检查占用进程
lsof /path/to/workflow.db

# 关闭 Dashboard 和 MCP Server
killall node

# 重启
pnpm dev
```

### 5.7.3 文档索引不一致

**症状**：`docs/INDEX.md` 缺少新文档

**解决方案**：
```bash
# 重新生成索引
pnpm run generate-index

# 验证
pnpm run validate-index
```

---

## 5.8 下一步

- 阅读 [00-architect.md](./00-architect.md) 理解架构设计
- 阅读 [01-datamodel.md](./01-datamodel.md) 理解数据模型
- 阅读 [ADR.md](./ADR.md) 理解架构决策
- 创建第一个计划，体验自动联动

---

## 参考

- [00-architect.md](./00-architect.md) — 架构设计
- [04-packages.md](./04-packages.md) — 包结构
- [ADR.md](./ADR.md) — 架构决策记录
