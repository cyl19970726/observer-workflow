/**
 * Example: Using create-mvp tool to initialize a new project
 * This demonstrates Phase 0 MVP initialization workflow
 */

import { createDatabase } from '../src/db/index.js';
import { createMvpTool, listFunctionalitiesTool } from '../src/tools/mvp-milestone.js';

async function main() {
  // 1. Initialize database
  const db = createDatabase('example-workflow.db');

  console.log('🚀 Starting Phase 0: MVP Initialization\n');

  // 2. Create MVP with all milestones and functionalities
  const createMvp = createMvpTool(db);
  const result = await createMvp.handler({
    title: 'observer-workflow MVP',
    description: '项目管理 MCP 服务器 - 通过 MCP 协议管理项目里程碑、计划和任务',
    milestones: [
      {
        milestone: 'M1',
        title: '基础设施',
        description: 'Infrastructure and foundation',
        target_date: '2025-11-15',
        functionalities: [
          {
            title: 'Monorepo 基础设施',
            description: 'Setup pnpm workspace with shared-types, mcp-server, dashboard packages',
            sequence: 1,
          },
          {
            title: '数据库 Schema 设计与实现',
            description: 'Design and implement SQLite schema with 9 tables',
            sequence: 2,
          },
          {
            title: 'StatusManager 状态机',
            description: 'Implement Plan and Task status transitions with validation',
            sequence: 3,
          },
          {
            title: 'MCP Server 基础框架',
            description: 'Setup MCP server with ToolRegistry and ResourceRegistry',
            sequence: 4,
          },
        ],
      },
      {
        milestone: 'M2',
        title: '核心功能',
        description: 'Core functionality implementation',
        target_date: '2025-12-15',
        functionalities: [
          {
            title: 'MVP & Milestone 管理工具',
            description: 'Implement create-mvp, create-milestone, update-milestone, add-functionality tools',
            sequence: 1,
          },
          {
            title: 'Plan CRUD 工具',
            description: 'Implement create-plan, update-plan-status, list-plans, read-plan tools',
            sequence: 2,
          },
          {
            title: 'Task CRUD 工具',
            description: 'Implement create-task, update-task-status, list-tasks, read-task tools',
            sequence: 3,
          },
          {
            title: 'List & Read 工具',
            description: 'Implement list-milestones, read-mvp, read-truth tools',
            sequence: 4,
          },
          {
            title: 'Export 工具',
            description: 'Implement export-plans, export-tasks tools for Markdown generation',
            sequence: 5,
          },
          {
            title: 'Dashboard 基础页面',
            description: 'Build React dashboard with MVP overview and milestone progress',
            sequence: 6,
          },
        ],
      },
      {
        milestone: 'M3',
        title: '扩展功能',
        description: 'Extended features',
        target_date: '2026-01-15',
        functionalities: [
          {
            title: 'ADR 管理工具',
            description: 'Implement create-adr, list-adrs tools for architecture decision records',
            sequence: 1,
          },
          {
            title: '审核模式',
            description: 'Implement approve-plan, reject-plan tools for review workflow',
            sequence: 2,
          },
          {
            title: 'Dashboard 高级功能',
            description: 'Add task dependency graph, progress charts, ADR viewer',
            sequence: 3,
          },
        ],
      },
      {
        milestone: 'M4',
        title: '生产就绪',
        description: 'Production readiness',
        target_date: '2026-02-15',
        functionalities: [
          {
            title: '性能优化',
            description: 'Optimize database queries, implement caching, reduce memory usage',
            sequence: 1,
          },
          {
            title: '文档完善',
            description: 'Complete user guide, API documentation, deployment guide',
            sequence: 2,
          },
          {
            title: '测试覆盖率 > 90%',
            description: 'Add comprehensive unit, integration, and E2E tests',
            sequence: 3,
          },
        ],
      },
    ],
  });

  console.log('✅ MVP Created Successfully!\n');
  console.log(`   MVP ID: ${result.mvp_id}`);
  console.log(`   Milestones Created: ${result.milestones_created}`);
  console.log(`   Functionalities Created: ${result.functionalities_created}`);
  console.log(`   Message: ${result.message}\n`);

  // 3. List all M1 functionalities (to see what needs to be planned)
  console.log('📋 M1 Functionalities (待规划):\n');

  const listFuncs = listFunctionalitiesTool(db);
  const m1Result = await listFuncs.handler({
    milestone: 'M1',
    has_plan: false, // Only show functionalities without plans
  });

  const m1Funcs = (m1Result as any).functionalities;
  for (const func of m1Funcs) {
    console.log(`   ${func.id}: ${func.title}`);
    if (func.description) {
      console.log(`      ${func.description}`);
    }
  }
  console.log(`\n   ${(m1Result as any).summary}\n`);

  // 4. List all M2 functionalities
  console.log('📋 M2 Functionalities (待规划):\n');

  const m2Result = await listFuncs.handler({
    milestone: 'M2',
    has_plan: false,
  });

  const m2Funcs = (m2Result as any).functionalities;
  for (const func of m2Funcs) {
    console.log(`   ${func.id}: ${func.title}`);
  }
  console.log(`\n   ${(m2Result as any).summary}\n`);

  console.log('🎉 Phase 0 完成！下一步：为 M1 功能清单创建执行计划');

  // Close database
  db.close();
}

main().catch((error) => {
  console.error('❌ Error:', error);
  process.exit(1);
});
