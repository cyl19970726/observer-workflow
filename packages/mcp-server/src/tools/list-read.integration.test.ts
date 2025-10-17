/**
 * Integration tests for List & Read Tools
 * Tests filtering, data relationships, and Markdown generation
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type WorkflowDatabase } from '../db/index.js';
import { StatusManager } from '../core/status-manager.js';
import { listMilestonesTool, listPlansTool, listTasksTool } from './list.js';
import { readMvpTool, readMilestoneTool, readPlanTool, readTaskTool } from './read.js';
import { createMvpTool } from './mvp-milestone.js';
import { createPlanTool, updatePlanStatusTool } from './plan-crud.js';
import { createTaskTool, updateTaskStatus } from './task-crud.js';

describe('List & Read Tools - Integration', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;

  beforeEach(() => {
    db = createDatabase(':memory:');
    statusManager = new StatusManager(db);

    // Create realistic project structure
    setupRealisticProject(db);
  });

  describe('List Tools - Filtering', () => {
    it('should filter plans by milestone and show correct counts', async () => {
      const listTool = listPlansTool(db);

      // Get M1 plans
      const m1Plans = await listTool.handler({ milestone: 'M1' }) as {
        plans: Array<{ milestone: string }>;
        summary: string;
      };

      expect(m1Plans.plans.every((p) => p.milestone === 'M1')).toBe(true);
      expect(m1Plans.summary).toContain('找到');

      // Get M2 plans
      const m2Plans = await listTool.handler({ milestone: 'M2' }) as {
        plans: Array<{ milestone: string }>;
      };

      expect(m2Plans.plans.every((p) => p.milestone === 'M2')).toBe(true);
    });

    it('should filter plans by status', async () => {
      const listTool = listPlansTool(db);

      // Get completed plans
      const completed = await listTool.handler({ status: 'completed' }) as {
        plans: Array<{ status: string }>;
      };

      expect(completed.plans.every((p) => p.status === 'completed')).toBe(true);

      // Get in_progress plans
      const inProgress = await listTool.handler({ status: 'in_progress' }) as {
        plans: Array<{ status: string }>;
      };

      expect(inProgress.plans.every((p) => p.status === 'in_progress')).toBe(true);
    });

    it('should combine milestone and status filters', async () => {
      const listTool = listPlansTool(db);

      const result = await listTool.handler({
        milestone: 'M1',
        status: 'in_progress',
      }) as {
        plans: Array<{ milestone: string; status: string }>;
      };

      expect(result.plans.every((p) => p.milestone === 'M1' && p.status === 'in_progress')).toBe(
        true
      );
    });

    it('should filter tasks by plan_id', async () => {
      const listTool = listTasksTool(db);

      const result = await listTool.handler({ plan_id: 'M1-001' }) as {
        tasks: Array<{ plan_id: string }>;
      };

      expect(result.tasks.every((t) => t.plan_id === 'M1-001')).toBe(true);
    });

    it('should filter tasks with dependencies', async () => {
      const listTool = listTasksTool(db);

      const result = await listTool.handler({ has_dependencies: true }) as {
        tasks: Array<{ dependencies: string[] }>;
      };

      expect(result.tasks.every((t) => t.dependencies.length > 0)).toBe(true);
    });
  });

  describe('Read Tools - Data Relationships', () => {
    it('should include all milestones with functionalities in read-mvp', async () => {
      const readTool = readMvpTool(db);

      const result = await readTool.handler({}) as {
        content: string;
        milestones: Array<{
          name: string;
          functionalities: Array<{ id: string; plan_id: string | null }>;
        }>;
      };

      // Should have all milestones
      expect(result.milestones.length).toBe(4);

      // Should have functionalities
      const m1 = result.milestones.find((m) => m.name === 'M1');
      expect(m1?.functionalities.length).toBeGreaterThan(0);
    });

    it('should link functionalities to plans in read-milestone', async () => {
      const readTool = readMilestoneTool(db);

      const result = await readTool.handler({ milestone: 'M1' }) as {
        functionalities: Array<{ id: string; plan_id: string | null; plan_status?: string }>;
        plans: Array<{ id: string }>;
      };

      // Should have functionalities linked to plans
      const linked = result.functionalities.find((f) => f.plan_id !== null);
      expect(linked).toBeDefined();
      expect(linked?.plan_status).toBeDefined();

      // Should have plans
      expect(result.plans.length).toBeGreaterThan(0);
    });

    it('should include tasks in read-plan', async () => {
      const readTool = readPlanTool(db);

      const result = await readTool.handler({ plan_id: 'M1-001' }) as {
        plan: { id: string };
        tasks: Array<{ id: string; status: string }>;
      };

      expect(result.plan.id).toBe('M1-001');
      expect(result.tasks.length).toBeGreaterThan(0);
    });

    it('should include dependencies in read-task', async () => {
      const readTool = readTaskTool(db);

      // Read a task with dependencies
      const result = await readTool.handler({ task_id: 'T002' }) as {
        task: { id: string };
        dependencies: string[];
      };

      expect(result.task.id).toBe('T002');
      expect(result.dependencies.length).toBeGreaterThan(0);
      expect(result.dependencies).toContain('T001');
    });
  });

  describe('Read Tools - Markdown Generation', () => {
    it('should generate well-formatted MVP markdown', async () => {
      const readTool = readMvpTool(db);

      const result = await readTool.handler({}) as { content: string };

      // Should have main heading
      expect(result.content).toContain('# MVP — 项目里程碑');

      // Should have milestone sections
      expect(result.content).toContain('## M1:');
      expect(result.content).toContain('## M2:');

      // Should have subsections
      expect(result.content).toContain('### 功能清单');
      expect(result.content).toContain('### 关联 Plans');

      // Should have progress indicators
      expect(result.content).toMatch(/\d+%/);
    });

    it('should generate milestone markdown with status icons', async () => {
      const readTool = readMilestoneTool(db);

      const result = await readTool.handler({ milestone: 'M1' }) as { content: string };

      // Should have heading
      expect(result.content).toContain('# M1:');

      // Should have metadata
      expect(result.content).toContain('**目标**:');
      expect(result.content).toContain('**进度**:');

      // Should have sections
      expect(result.content).toContain('## 功能清单');
      expect(result.content).toContain('## 关联 Plans');

      // Should have status icons
      expect(result.content).toMatch(/[📋✅🔄]/);
    });

    it('should generate plan markdown with task checklist', async () => {
      const readTool = readPlanTool(db);

      const result = await readTool.handler({ plan_id: 'M1-001' }) as { content: string };

      // Should have heading
      expect(result.content).toContain('# M1-001:');

      // Should have metadata block
      expect(result.content).toContain('> 创建日期：');
      expect(result.content).toContain('> 里程碑：');
      expect(result.content).toContain('> 状态：');

      // Should have sections
      expect(result.content).toContain('## 目标');
      expect(result.content).toContain('## 任务清单');

      // Should have task checkboxes
      expect(result.content).toMatch(/- \[[ X]\]/);
    });

    it('should mark completed tasks with [X] in plan markdown', async () => {
      const readTool = readPlanTool(db);

      const result = await readTool.handler({ plan_id: 'M1-001' }) as { content: string };

      // Should have completed task marked with [X]
      expect(result.content).toContain('- [X]');
    });

    it('should generate task markdown with dependencies', async () => {
      const readTool = readTaskTool(db);

      const result = await readTool.handler({ task_id: 'T002' }) as { content: string };

      // Should have heading
      expect(result.content).toContain('# T002:');

      // Should have metadata
      expect(result.content).toContain('> 所属计划：');
      expect(result.content).toContain('> 状态：');

      // Should have sections
      expect(result.content).toContain('## 描述');
      expect(result.content).toContain('## 依赖');

      // Should list dependencies
      expect(result.content).toContain('- T001');
    });
  });

  describe('Status-driven Updates - Integration with List/Read', () => {
    it('should reflect plan status updates in list-plans', async () => {
      const updateTool = updatePlanStatusTool(db, statusManager);
      const listTool = listPlansTool(db);

      // Update plan status
      await updateTool.handler({
        plan_id: 'M1-002',
        status: 'completed',
      });

      // Query completed plans
      const result = await listTool.handler({ status: 'completed' }) as {
        plans: Array<{ id: string; status: string }>;
      };

      expect(result.plans.some((p) => p.id === 'M1-002')).toBe(true);
    });

    it('should reflect task status updates in list-tasks', async () => {
      const listTool = listTasksTool(db);

      // Update task status
      await updateTaskStatus(db, statusManager, {
        task_id: 'T003',
        status: 'completed',
      });

      // Query completed tasks
      const result = await listTool.handler({ status: 'completed' }) as {
        tasks: Array<{ id: string; status: string }>;
      };

      expect(result.tasks.some((t) => t.id === 'T003')).toBe(true);
    });

    it('should show updated progress in read-milestone', async () => {
      const updateTool = updatePlanStatusTool(db, statusManager);
      const readTool = readMilestoneTool(db);

      // Complete a plan
      await updateTool.handler({
        plan_id: 'M1-002',
        status: 'completed',
      });

      // Read milestone
      const result = await readTool.handler({ milestone: 'M1' }) as {
        milestone: { completed_plans: number; progress_percentage: number };
      };

      // Progress should be updated
      expect(result.milestone.completed_plans).toBeGreaterThan(0);
      expect(result.milestone.progress_percentage).toBeGreaterThan(0);
    });
  });

  describe('Limit and Pagination', () => {
    it('should respect limit in list-plans', async () => {
      const listTool = listPlansTool(db);

      const result = await listTool.handler({ limit: 2 }) as {
        plans: Array<{ id: string }>;
      };

      expect(result.plans.length).toBeLessThanOrEqual(2);
    });

    it('should respect limit in list-tasks', async () => {
      const listTool = listTasksTool(db);

      const result = await listTool.handler({ limit: 3 }) as {
        tasks: Array<{ id: string }>;
      };

      expect(result.tasks.length).toBeLessThanOrEqual(3);
    });
  });
});

/**
 * Setup realistic project structure for integration tests
 */
function setupRealisticProject(db: WorkflowDatabase): void {
  const now = new Date().toISOString();

  // Create MVP
  db.exec(
    `INSERT INTO mvps (id, title, description, created_at, updated_at)
     VALUES ('mvp-test', 'observer-workflow MVP', 'Project management MCP server', ?, ?)`,
    [now, now]
  );

  // Create Milestones
  const milestones = [
    { id: 'M1', title: '基础设施', desc: 'Database & Core' },
    { id: 'M2', title: '核心功能', desc: 'CRUD & List/Read' },
    { id: 'M3', title: '高级功能', desc: 'Export & Approval' },
    { id: 'M4', title: 'UI & Polish', desc: 'Dashboard & UX' },
  ];

  for (const m of milestones) {
    db.exec(
      `INSERT INTO milestones (milestone, mvp_id, title, description, target_date, total_plans, completed_plans, progress_percentage)
       VALUES (?, ?, ?, ?, '2025-12-31', 0, 0, 0)`,
      [m.id, 'mvp-test', m.title, m.desc]
    );
  }

  // Create Plans FIRST (before functionalities that reference them)
  db.exec(
    `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
     VALUES ('M1-001', 'Database Schema Implementation', 'M1', 'completed', 'Implement SQLite schema', 0, 100, ?, ?),
            ('M1-002', 'Status Manager Implementation', 'M1', 'in_progress', 'Implement state machine', 1, 50, ?, ?),
            ('M2-001', 'MVP & Milestone Tools', 'M2', 'in_progress', 'Implement MVP CRUD', 0, 60, ?, ?)`,
    [now, now, now, now, now, now]
  );

  // Create Functionalities (after plans)
  db.exec(
    `INSERT INTO milestone_functionalities (id, milestone, title, description, sequence, plan_id)
     VALUES ('M1-F001', 'M1', 'Database Schema', 'SQLite schema design', 1, 'M1-001'),
            ('M1-F002', 'M1', 'Status Manager', 'State machine implementation', 2, 'M1-002'),
            ('M1-F003', 'M1', 'MCP Framework', 'MCP Server setup', 3, NULL),
            ('M2-F001', 'M2', 'MVP Tools', 'MVP & Milestone CRUD', 1, 'M2-001'),
            ('M2-F002', 'M2', 'Plan Tools', 'Plan CRUD', 2, NULL)`
  );

  // Update milestone progress
  db.exec(
    `UPDATE milestones SET total_plans = 2, completed_plans = 1, progress_percentage = 50 WHERE milestone = 'M1'`
  );
  db.exec(
    `UPDATE milestones SET total_plans = 1, completed_plans = 0, progress_percentage = 60 WHERE milestone = 'M2'`
  );

  // Create Tasks
  db.exec(
    `INSERT INTO tasks (id, plan_id, title, status, description, sequence, created_at, updated_at)
     VALUES ('T001', 'M1-001', 'Design schema', 'completed', 'Design all tables', 1, ?, ?),
            ('T002', 'M1-001', 'Write migrations', 'completed', 'Write migration scripts', 2, ?, ?),
            ('T003', 'M1-002', 'Implement StatusManager', 'in_progress', 'Core logic', 1, ?, ?),
            ('T004', 'M1-002', 'Write tests', 'pending', 'Unit tests', 2, ?, ?),
            ('T005', 'M2-001', 'Implement create-mvp', 'completed', 'MVP creation', 1, ?, ?),
            ('T006', 'M2-001', 'Implement update-milestone', 'in_progress', 'Milestone update', 2, ?, ?)`,
    [now, now, now, now, now, now, now, now, now, now, now, now]
  );

  // Create Task Dependencies
  db.exec(
    `INSERT INTO task_dependencies (task_id, depends_on_task_id)
     VALUES ('T002', 'T001'),
            ('T004', 'T003'),
            ('T006', 'T005')`
  );

  // Update plan progress
  db.exec(`UPDATE plans SET progress_percentage = 100 WHERE id = 'M1-001'`);
  db.exec(
    `UPDATE plans SET progress_percentage =
      (SELECT (COUNT(CASE WHEN status = 'completed' THEN 1 END) * 100.0 / COUNT(*))
       FROM tasks WHERE plan_id = 'M1-002')
     WHERE id = 'M1-002'`
  );
  db.exec(
    `UPDATE plans SET progress_percentage =
      (SELECT (COUNT(CASE WHEN status = 'completed' THEN 1 END) * 100.0 / COUNT(*))
       FROM tasks WHERE plan_id = 'M2-001')
     WHERE id = 'M2-001'`
  );
}
