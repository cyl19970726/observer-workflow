# observer-workflow — Claude 工作流规范

> **最后更新**：2025-10-16
> **定位**：定义 Claude 在 observer-workflow 项目中的工作流程、执行规则、计划创建机制

---

## 1. 工作流总览

### 1.1 核心原则

1. **文档优先（Documentation First）**
   - 在开始任何 Milestone 实现前，**必须先阅读完所有** `docs/*.md` 文档
   - 理解架构设计、数据模型、接口定义后再开始编码
   - 遵循文档中定义的包结构（Monorepo: `packages/mcp-server/`, `packages/dashboard/`, `packages/shared-types/`）

2. **Milestone 驱动（Milestone-Driven）**
   - 每次只专注于一个 Milestone（M1/M2/M3/M4）
   - 在开始一个 Milestone 前，**必须为该 Milestone 创建所有执行计划**
   - 计划创建完成后，再逐个执行

3. **测试驱动开发（TDD）**
   - 先写测试，后写实现（Red → Green → Refactor）
   - 所有代码必须有对应的测试（单元测试 + 集成测试）
   - 测试覆盖率目标：> 80%

4. **增量交付（Incremental Delivery）**
   - 每个计划完成后立即更新 `dev/MVP.md` 进度
   - 保持主分支始终可运行（所有测试通过）

---

## 2. 执行流程

### 2.1 Milestone 开始前（Planning Phase）

#### 步骤 1：阅读所有文档

**必读文档列表**（按顺序）：
1. `dev/ADR.md` — 架构决策记录（设计原则 P0-P5）
2. `docs/00-architect.md` — 架构设计（技术选型、数据流）
3. `docs/01-datamodel.md` — 数据模型（表结构、状态机、ER关系）
4. `docs/02-interface.md` — MCP 接口定义（Tools、Resources）
5. `docs/03-datastream.md` — 数据流设计
6. `docs/04-packages.md` — 包结构（Monorepo结构、依赖关系）
7. `docs/05-quickstart.md` — 快速开始指南
8. `docs/06-workflow.md` — 完整工作流程（Phase 0 - Phase 4）

**阅读检查清单**：
- [ ] 理解 Monorepo 结构（`packages/mcp-server/`, `packages/dashboard/`, `packages/shared-types/`）
- [ ] 理解数据库表结构（9张表：mvps, milestones, milestone_functionalities, plans, tasks, task_dependencies, adrs, adr_impacts, migrations）
- [ ] 理解状态机（Plan Status, Task Status）
- [ ] 理解 MCP Tools 接口（create-mvp, create-plan, update-plan-status 等）
- [ ] 理解按需导出机制（export-plans, export-tasks）

#### 步骤 2：创建 Milestone 的所有执行计划

在 `dev/plans/` 目录下创建该 Milestone 的所有计划文件。

**计划命名规则**：
```
M<X>-<sequence>-<title>.md

示例：
M1-001-setup-monorepo.md
M1-002-database-schema.md
M1-003-status-manager.md
M1-004-mcp-server-framework.md
```

**每个计划必须包含**：
1. **目标**：明确的可交付成果（1-2句话）
2. **背景与动机**：为什么要做这个任务？
3. **验收标准**：GIVEN-WHEN-THEN 格式
4. **依赖**：前置任务、前置文档、前置工具
5. **实施步骤**：拆分成多个阶段（每个阶段 0.5-1天）
6. **影响范围**：会创建/修改哪些文件
7. **测试计划**：单元测试 + 集成测试示例
8. **回滚计划**：失败后如何恢复
9. **风险与缓解**：可能的风险及应对措施

**计划创建顺序**：
- 按照功能依赖顺序创建计划
- 先创建基础设施计划（数据库、状态机、MCP框架）
- 再创建功能性计划（CRUD Tools、Export Tools）

#### 步骤 3：更新 dev/MVP.md

将所有创建的计划链接添加到对应 Milestone 的"关联 Plans"章节。

**示例**：
```markdown
### 关联 Plans

- 📋 [dev/plans/M1-001-setup-monorepo.md](./plans/M1-001-setup-monorepo.md)（待开始）
- 📋 [dev/plans/M1-002-database-schema.md](./plans/M1-002-database-schema.md)（待开始）
- 📋 [dev/plans/M1-003-status-manager.md](./plans/M1-003-status-manager.md)（待开始）
```

### 2.2 执行阶段（Execution Phase）

#### 步骤 1：按顺序执行计划

从第一个计划开始，按照计划中的"实施步骤"执行。

**TDD 循环**：
```
1. Red   — 编写失败的测试（*.test.ts）
2. Green — 编写最小实现代码，使测试通过
3. Refactor — 重构代码，保持测试通过
4. Commit — 提交代码
```

**重要规则**：
- **严格遵循 Monorepo 结构**：
  - 所有代码放在 `packages/mcp-server/src/`
  - 共享类型放在 `packages/shared-types/src/`
  - Dashboard 代码放在 `packages/dashboard/src/`
- **不创建根目录的 `src/`**：避免与 Monorepo 结构冲突
- **每个阶段完成后运行测试**：`pnpm test:run`

#### 步骤 2：更新进度

每完成一个计划后：

1. **更新 dev/MVP.md**：
   - 标记计划为 ✅（已完成）
   - 更新 Milestone 进度百分比
   - 在"变更日志"记录完成情况

2. **更新计划文件本身**：
   - 标记状态为"已完成"
   - 记录完成日期

**示例**：
```markdown
### 关联 Plans

- ✅ [dev/plans/M1-001-setup-monorepo.md](./plans/M1-001-setup-monorepo.md)（已完成）
- 📋 [dev/plans/M1-002-database-schema.md](./plans/M1-002-database-schema.md)（进行中）
```

#### 步骤 3：集成验证

每个 Milestone 的所有计划完成后：

1. **运行全量测试**：
   ```bash
   pnpm test:run
   pnpm typecheck
   ```

2. **验证 Monorepo 构建**：
   ```bash
   pnpm build
   ```

3. **更新 dev/MVP.md**：
   - 标记 Milestone 为 100% 完成
   - 记录在"变更日志"

---

## 3. 文件组织规范

### 3.1 Monorepo 结构（目标架构）

```
observer-workflow/
├── packages/
│   ├── mcp-server/              # MCP 服务器（核心）
│   │   ├── src/
│   │   │   ├── core/
│   │   │   │   ├── status-manager.ts
│   │   │   │   ├── dependency-resolver.ts
│   │   │   │   └── event-bus.ts
│   │   │   ├── db/
│   │   │   │   ├── schema.sql
│   │   │   │   ├── migrations/
│   │   │   │   └── index.ts
│   │   │   ├── tools/
│   │   │   │   ├── mvp-milestone-crud.ts
│   │   │   │   ├── plan-crud.ts
│   │   │   │   ├── task-crud.ts
│   │   │   │   ├── list.ts
│   │   │   │   ├── read.ts
│   │   │   │   ├── export.ts
│   │   │   │   └── approval.ts
│   │   │   ├── resources/
│   │   │   │   └── template-provider.ts
│   │   │   └── index.ts
│   │   ├── tests/
│   │   │   ├── core/
│   │   │   ├── tools/
│   │   │   └── integration/
│   │   └── package.json
│   │
│   ├── dashboard/               # Dashboard Web UI
│   │   ├── src/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── api/
│   │   │   └── App.tsx
│   │   └── package.json
│   │
│   └── shared-types/            # 共享类型定义
│       ├── src/
│       │   ├── plan.ts
│       │   ├── task.ts
│       │   ├── adr.ts
│       │   ├── status.ts
│       │   └── index.ts
│       └── package.json
│
├── docs/                        # 技术文档
│   ├── 00-architect.md
│   ├── 01-datamodel.md
│   ├── 02-interface.md
│   ├── 03-datastream.md
│   ├── 04-packages.md
│   ├── 05-quickstart.md
│   └── 06-workflow.md
│
├── dev/                         # 开发管理
│   ├── MVP.md                   # 里程碑进度
│   ├── ADR.md                   # 架构决策记录
│   ├── README.md                # 开发指南
│   ├── plans/                   # 执行计划
│   │   ├── M1-001-setup-monorepo.md
│   │   ├── M1-002-database-schema.md
│   │   └── ...
│   └── tasks/                   # 任务拆分（可选）
│
├── scripts/                     # 构建脚本
│   ├── generate-index.ts
│   └── validate-index.ts
│
├── package.json                 # Workspace 配置
├── pnpm-workspace.yaml          # pnpm workspace 配置
├── tsconfig.json                # TypeScript 配置（根）
├── vitest.config.ts             # vitest 配置
├── CLAUDE.md                    # 本文件
└── README.md                    # 项目介绍
```

### 3.2 禁止的目录结构

❌ **不要创建以下结构**：
```
observer-workflow/
├── src/                         # 禁止！应该在 packages/mcp-server/src/
├── tests/                       # 禁止！应该在 packages/mcp-server/tests/
└── types/                       # 禁止！应该在 packages/shared-types/src/
```

**理由**：
- 与 Monorepo 结构冲突
- 违反 `docs/04-packages.md` 定义的架构
- 导致未来迁移困难

---

## 4. 质量标准

### 4.1 代码质量

- **TypeScript Strict Mode**：启用所有严格检查
- **无 `any` 类型**：除非有充分理由
- **ESLint + Prettier**：统一代码风格
- **命名规范**：
  - 文件名：kebab-case（`status-manager.ts`）
  - 类名：PascalCase（`StatusManager`）
  - 函数名：camelCase（`createPlan`）
  - 常量：UPPER_SNAKE_CASE（`DEFAULT_STATUS`）

### 4.2 测试质量

- **测试覆盖率**：> 80%
- **测试层级**：
  - 单元测试：每个函数/类
  - 集成测试：模块间交互
  - E2E 测试：完整工作流
- **测试命名**：清晰描述测试场景
  ```typescript
  it('should allow draft → ready transition', () => { ... });
  it('should not allow draft → completed transition', () => { ... });
  ```

### 4.3 文档质量

- **每个公共函数/类都有 JSDoc 注释**
- **每个模块有 README.md**（如果复杂）
- **API 接口有使用示例**

---

## 5. 遇到问题时的处理流程

### 5.1 文档不一致

如果发现代码实现与文档定义不一致：

1. **停止当前工作**
2. **记录冲突点**：具体是哪个文档的哪一节？
3. **询问用户**：
   - "发现文档 X 的章节 Y 与当前实现不一致"
   - "冲突点：文档说 A，但代码是 B"
   - "建议方案：C"
   - "是否需要我更新文档或代码？"

### 5.2 架构变更需求

如果需要修改架构（如改变包结构、数据库 schema）：

1. **停止当前工作**
2. **评估影响范围**：会影响哪些文档、代码、测试？
3. **询问用户**：
   - "此变更需要修改 ADR.md"
   - "影响范围：文档 A, B, C 和代码 X, Y, Z"
   - "是否继续？"

### 5.3 技术难题

如果遇到技术实现困难（尝试 3 次仍失败）：

1. **记录失败尝试**：
   - 尝试了什么方法？
   - 遇到了什么错误？
   - 为什么失败？
2. **寻找替代方案**：
   - 是否有其他库/工具？
   - 是否可以简化需求？
3. **询问用户**：
   - "遇到技术问题 X"
   - "已尝试方案 A, B, C，均失败"
   - "建议替代方案：D"
   - "是否需要用户协助？"

---

## 6. Milestone 实现检查清单

在开始一个 Milestone 前，确认：

- [ ] 已阅读所有 `docs/*.md` 文档
- [ ] 已阅读 `dev/ADR.md`
- [ ] 理解 Monorepo 结构（`packages/` 目录）
- [ ] 理解数据库 schema（9张表）
- [ ] 理解 MCP Tools 接口
- [ ] 已为该 Milestone 创建所有执行计划
- [ ] 所有计划已添加到 `dev/MVP.md`

在完成一个 Milestone 后，确认：

- [ ] 所有计划的测试通过（`pnpm test:run`）
- [ ] TypeScript 编译通过（`pnpm typecheck`）
- [ ] Monorepo 构建通过（`pnpm build`）
- [ ] `dev/MVP.md` 进度已更新为 100%
- [ ] "变更日志"已记录完成情况

---

## 7. 参考

- **架构设计**：[docs/00-architect.md](./docs/00-architect.md)
- **数据模型**：[docs/01-datamodel.md](./docs/01-datamodel.md)
- **MCP 接口**：[docs/02-interface.md](./docs/02-interface.md)
- **包结构**：[docs/04-packages.md](./docs/04-packages.md)
- **架构决策**：[dev/ADR.md](./dev/ADR.md)
- **进度管理**：[dev/MVP.md](./dev/MVP.md)
