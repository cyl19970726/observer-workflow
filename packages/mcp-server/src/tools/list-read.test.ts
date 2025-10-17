/**
 * Unit tests for List & Read Tools
 * Tests list-milestones, list-plans, list-tasks, read-mvp, read-milestone, read-plan, read-task
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type WorkflowDatabase } from '../db/index.js';
import {
  listMilestonesTool,
  listPlansTool,
  listTasksTool,
  getAllListTools,
} from './list.js';
import {
  readMvpTool,
  readMilestoneTool,
  readPlanTool,
  readTaskTool,
  getAllReadTools,
} from './read.js';

describe('List & Read Tools', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');

    // Setup test data
    setupTestData(db);
  });

  describe('list-milestones', () => {
    it('should list all milestones with progress', async () => {
      const tool = listMilestonesTool(db);
      const result = await tool.handler({}) as {
        milestones: Array<{
          milestone: string;
          title: string;
          progress_percentage: number;
        }>;
        summary: string;
      };

      expect(result.milestones.length).toBe(4);
      expect(result.milestones[0].milestone).toBe('M1');
      expect(result.summary).toContain('找到 4 个里程碑');
    });

    it('should calculate completed and in-progress milestones', async () => {
      const tool = listMilestonesTool(db);
      const result = await tool.handler({}) as {
        milestones: Array<{
          progress_percentage: number;
        }>;
        summary: string;
      };

      const completed = result.milestones.filter((m) => m.progress_percentage === 100);
      expect(completed.length).toBeGreaterThanOrEqual(0);
      expect(result.summary).toMatch(/\d+ 个已完成/);
    });
  });

  describe('list-plans', () => {
    it('should list all plans without filters', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({}) as {
        plans: Array<{ id: string; milestone: string }>;
        summary: string;
      };

      expect(result.plans.length).toBeGreaterThan(0);
      expect(result.summary).toContain('找到');
    });

    it('should filter plans by milestone', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({ milestone: 'M1' }) as {
        plans: Array<{ milestone: string }>;
      };

      expect(result.plans.every((p) => p.milestone === 'M1')).toBe(true);
    });

    it('should filter plans by status', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({ status: 'in_progress' }) as {
        plans: Array<{ status: string }>;
      };

      expect(result.plans.every((p) => p.status === 'in_progress')).toBe(true);
    });

    it('should filter plans by milestone and status', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({
        milestone: 'M1',
        status: 'completed',
      }) as {
        plans: Array<{ milestone: string; status: string }>;
      };

      expect(result.plans.every((p) => p.milestone === 'M1' && p.status === 'completed')).toBe(
        true
      );
    });

    it('should respect limit parameter', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({ limit: 2 }) as {
        plans: Array<{ id: string }>;
      };

      expect(result.plans.length).toBeLessThanOrEqual(2);
    });

    it('should include task counts', async () => {
      const tool = listPlansTool(db);
      const result = await tool.handler({}) as {
        plans: Array<{ total_tasks: number; completed_tasks: number }>;
      };

      expect(result.plans[0]).toHaveProperty('total_tasks');
      expect(result.plans[0]).toHaveProperty('completed_tasks');
    });
  });

  describe('list-tasks', () => {
    it('should list all tasks without filters', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({}) as {
        tasks: Array<{ id: string }>;
        summary: string;
      };

      expect(result.tasks.length).toBeGreaterThan(0);
      expect(result.summary).toContain('找到');
    });

    it('should filter tasks by plan_id', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({ plan_id: 'M1-001' }) as {
        tasks: Array<{ plan_id: string }>;
      };

      expect(result.tasks.every((t) => t.plan_id === 'M1-001')).toBe(true);
    });

    it('should filter tasks by status', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({ status: 'pending' }) as {
        tasks: Array<{ status: string }>;
      };

      expect(result.tasks.every((t) => t.status === 'pending')).toBe(true);
    });

    it('should filter tasks with dependencies', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({ has_dependencies: true }) as {
        tasks: Array<{ dependencies: string[] }>;
      };

      expect(result.tasks.every((t) => t.dependencies.length > 0)).toBe(true);
    });

    it('should respect limit parameter', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({ limit: 3 }) as {
        tasks: Array<{ id: string }>;
      };

      expect(result.tasks.length).toBeLessThanOrEqual(3);
    });

    it('should include dependencies and blocked_by arrays', async () => {
      const tool = listTasksTool(db);
      const result = await tool.handler({}) as {
        tasks: Array<{ dependencies: string[]; blocked_by: string[] }>;
      };

      expect(Array.isArray(result.tasks[0].dependencies)).toBe(true);
      expect(Array.isArray(result.tasks[0].blocked_by)).toBe(true);
    });
  });

  describe('read-mvp', () => {
    it('should generate MVP markdown with all milestones', async () => {
      const tool = readMvpTool(db);
      const result = await tool.handler({}) as {
        content: string;
        milestones: Array<{ name: string }>;
      };

      expect(result.content).toContain('# MVP — 项目里程碑');
      expect(result.milestones.length).toBe(4);
    });

    it('should include functionalities in markdown', async () => {
      const tool = readMvpTool(db);
      const result = await tool.handler({}) as { content: string };

      expect(result.content).toContain('### 功能清单');
    });

    it('should include plans in markdown', async () => {
      const tool = readMvpTool(db);
      const result = await tool.handler({}) as { content: string };

      expect(result.content).toContain('### 关联 Plans');
    });

    it('should use correct status icons', async () => {
      const tool = readMvpTool(db);
      const result = await tool.handler({}) as { content: string };

      // Should contain at least one status icon
      expect(result.content).toMatch(/[📋🔄⏸️✅❌]/);
    });
  });

  describe('read-milestone', () => {
    it('should read milestone detail', async () => {
      const tool = readMilestoneTool(db);
      const result = await tool.handler({ milestone: 'M1' }) as {
        milestone: { milestone: string; title: string };
        functionalities: Array<{ id: string }>;
        plans: Array<{ id: string }>;
        content: string;
      };

      expect(result.milestone.milestone).toBe('M1');
      expect(result.functionalities).toBeDefined();
      expect(result.plans).toBeDefined();
      expect(result.content).toContain('# M1:');
    });

    it('should throw error for non-existent milestone', async () => {
      // Delete M4 so we have a valid enum value that doesn't exist in DB
      db.exec('DELETE FROM milestones WHERE milestone = ?', ['M4']);

      const tool = readMilestoneTool(db);

      await expect(tool.handler({ milestone: 'M4' })).rejects.toThrow('不存在');
    });

    it('should include functionalities with plan status', async () => {
      const tool = readMilestoneTool(db);
      const result = await tool.handler({ milestone: 'M1' }) as {
        functionalities: Array<{ plan_id: string | null; plan_status?: string }>;
      };

      const withPlan = result.functionalities.find((f) => f.plan_id !== null);
      if (withPlan) {
        expect(withPlan).toHaveProperty('plan_status');
      }
    });

    it('should include plans with task counts', async () => {
      const tool = readMilestoneTool(db);
      const result = await tool.handler({ milestone: 'M1' }) as {
        plans: Array<{ total_tasks: number; completed_tasks: number }>;
      };

      if (result.plans.length > 0) {
        expect(result.plans[0]).toHaveProperty('total_tasks');
        expect(result.plans[0]).toHaveProperty('completed_tasks');
      }
    });
  });

  describe('read-plan', () => {
    it('should read plan detail', async () => {
      const tool = readPlanTool(db);
      const result = await tool.handler({ plan_id: 'M1-001' }) as {
        plan: { id: string; title: string };
        tasks: Array<{ id: string }>;
        content: string;
      };

      expect(result.plan.id).toBe('M1-001');
      expect(result.tasks).toBeDefined();
      expect(result.content).toContain('# M1-001:');
    });

    it('should throw error for non-existent plan', async () => {
      const tool = readPlanTool(db);

      await expect(tool.handler({ plan_id: 'M99-999' })).rejects.toThrow('不存在');
    });

    it('should include task checklist in markdown', async () => {
      const tool = readPlanTool(db);
      const result = await tool.handler({ plan_id: 'M1-001' }) as { content: string };

      expect(result.content).toContain('## 任务清单');
    });

    it('should mark completed tasks with [X]', async () => {
      // Create a plan with a completed task
      db.exec(
        `INSERT INTO plans (id, title, milestone, status, goal, priority, created_at, updated_at)
         VALUES ('TEST-001', 'Test Plan', 'M1', 'in_progress', 'Test', 0, datetime('now'), datetime('now'))`
      );
      db.exec(
        `INSERT INTO tasks (id, plan_id, title, status, description, sequence, created_at, updated_at)
         VALUES ('T-DONE', 'TEST-001', 'Done Task', 'completed', 'Test', 1, datetime('now'), datetime('now'))`
      );

      const tool = readPlanTool(db);
      const result = await tool.handler({ plan_id: 'TEST-001' }) as { content: string };

      expect(result.content).toContain('- [X] T-DONE');
    });
  });

  describe('read-task', () => {
    it('should read task detail', async () => {
      const tool = readTaskTool(db);
      const result = await tool.handler({ task_id: 'T001' }) as {
        task: { id: string; title: string };
        dependencies: string[];
        content: string;
      };

      expect(result.task.id).toBe('T001');
      expect(result.dependencies).toBeDefined();
      expect(result.content).toContain('# T001:');
    });

    it('should throw error for non-existent task', async () => {
      const tool = readTaskTool(db);

      await expect(tool.handler({ task_id: 'T999' })).rejects.toThrow('不存在');
    });

    it('should include dependencies in markdown', async () => {
      // Create task with dependency
      db.exec(
        `INSERT INTO plans (id, title, milestone, status, goal, priority, created_at, updated_at)
         VALUES ('TEST-002', 'Test Plan 2', 'M1', 'in_progress', 'Test', 0, datetime('now'), datetime('now'))`
      );
      db.exec(
        `INSERT INTO tasks (id, plan_id, title, status, description, sequence, created_at, updated_at)
         VALUES ('T-A', 'TEST-002', 'Task A', 'pending', 'Test', 1, datetime('now'), datetime('now')),
                ('T-B', 'TEST-002', 'Task B', 'pending', 'Test', 2, datetime('now'), datetime('now'))`
      );
      db.exec(
        `INSERT INTO task_dependencies (task_id, depends_on_task_id)
         VALUES ('T-B', 'T-A')`
      );

      const tool = readTaskTool(db);
      const result = await tool.handler({ task_id: 'T-B' }) as {
        dependencies: string[];
        content: string;
      };

      expect(result.dependencies).toContain('T-A');
      expect(result.content).toContain('## 依赖');
    });
  });

  describe('Tool Export Functions', () => {
    it('should export all list tools', () => {
      const tools = getAllListTools(db);
      expect(tools.length).toBe(3);
      expect(tools.map((t) => t.name)).toEqual([
        'list-milestones',
        'list-plans',
        'list-tasks',
      ]);
    });

    it('should export all read tools', () => {
      const tools = getAllReadTools(db);
      expect(tools.length).toBe(4);
      expect(tools.map((t) => t.name)).toEqual([
        'read-mvp',
        'read-milestone',
        'read-plan',
        'read-task',
      ]);
    });
  });
});

/**
 * Setup test data for all tests
 */
function setupTestData(db: WorkflowDatabase): void {
  const now = new Date().toISOString();

  // Create MVP
  db.exec(
    `INSERT INTO mvps (id, title, description, created_at, updated_at)
     VALUES ('mvp-1', 'Test MVP', 'Test project', ?, ?)`,
    [now, now]
  );

  // Create Milestones
  const milestones = ['M1', 'M2', 'M3', 'M4'];
  for (const m of milestones) {
    db.exec(
      `INSERT INTO milestones (milestone, mvp_id, title, description, target_date, total_plans, completed_plans, progress_percentage)
       VALUES (?, ?, ?, ?, ?, 0, 0, 0)`,
      [m, 'mvp-1', `${m} 基础设施`, `${m} 描述`, '2025-12-31']
    );
  }

  // Create Plans FIRST (before functionalities that reference them)
  db.exec(
    `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
     VALUES ('M1-001', 'Plan 1', 'M1', 'completed', 'Goal 1', 0, 100, ?, ?),
            ('M1-002', 'Plan 2', 'M1', 'in_progress', 'Goal 2', 1, 50, ?, ?),
            ('M2-001', 'Plan 3', 'M2', 'pending', 'Goal 3', 0, 0, ?, ?)`,
    [now, now, now, now, now, now]
  );

  // Create Functionalities (after plans)
  db.exec(
    `INSERT INTO milestone_functionalities (id, milestone, title, description, sequence, plan_id)
     VALUES ('M1-F001', 'M1', '功能 1', '描述 1', 1, NULL),
            ('M1-F002', 'M1', '功能 2', '描述 2', 2, 'M1-001')`
  );

  // Update milestone counts
  db.exec(
    `UPDATE milestones SET total_plans = 2, completed_plans = 1, progress_percentage = 50 WHERE milestone = 'M1'`
  );
  db.exec(
    `UPDATE milestones SET total_plans = 1, completed_plans = 0, progress_percentage = 0 WHERE milestone = 'M2'`
  );

  // Create Tasks
  db.exec(
    `INSERT INTO tasks (id, plan_id, title, status, description, sequence, created_at, updated_at)
     VALUES ('T001', 'M1-001', 'Task 1', 'completed', 'Description 1', 1, ?, ?),
            ('T002', 'M1-001', 'Task 2', 'pending', 'Description 2', 2, ?, ?),
            ('T003', 'M1-002', 'Task 3', 'in_progress', 'Description 3', 1, ?, ?),
            ('T004', 'M1-002', 'Task 4', 'blocked', 'Description 4', 2, ?, ?)`,
    [now, now, now, now, now, now, now, now]
  );

  // Create Task Dependencies
  db.exec(
    `INSERT INTO task_dependencies (task_id, depends_on_task_id)
     VALUES ('T002', 'T001'),
            ('T004', 'T003')`
  );
}
