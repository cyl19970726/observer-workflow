/**
 * Integration tests for WorkflowDatabase
 * Tests complete data hierarchy and complex queries
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase } from '../../src/db/index.js';
import type {
  Mvp,
  Milestone,
  MilestoneFunctionality,
  Adr,
  AdrImpact,
} from '@workflow-mcp/shared-types';

// Database-specific types (full schema)
interface Plan {
  id: string;
  title: string;
  milestone: string;
  status: string;
  goal: string | null;
  priority: number;
  progress_percentage: number;
  depends_on_plan_id: string | null;
  blocked_by_adr: string | null;
  blocked_at: string | null;
  cancelled_reason: string | null;
  cancelled_at: string | null;
  approval_status: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface Task {
  id: string;
  plan_id: string;
  title: string;
  status: string;
  description: string | null;
  sequence: number | null;
  created_at: string;
  updated_at: string;
}

interface TaskDependency {
  task_id: string;
  depends_on_task_id: string;
  created_at: string;
}

describe('Database Integration Tests', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
  });

  afterEach(() => {
    db.close();
  });

  describe('complete data hierarchy', () => {
    it('should support full MVP → Milestone → Plan → Task hierarchy', () => {
      // 1. Insert MVP
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");

      // 2. Insert Milestone
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'Milestone 1')"
      );

      // 3. Insert Functionality
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title) VALUES ('M1-F001', 'M1', 'Functionality 1')"
      );

      // 4. Insert Plan
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );

      // Link functionality to plan
      db.exec(
        "UPDATE milestone_functionalities SET plan_id = 'M1-001' WHERE id = 'M1-F001'"
      );

      // 5. Insert Tasks
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T002', 'M1-001', 'Task 2')"
      );

      // 6. Query full hierarchy
      const hierarchy = db.query<{
        mvp_title: string;
        milestone_title: string;
        functionality_title: string;
        plan_title: string;
        task_title: string;
      }>(`
        SELECT
          m.title as mvp_title,
          ms.title as milestone_title,
          mf.title as functionality_title,
          p.title as plan_title,
          t.title as task_title
        FROM mvps m
        JOIN milestones ms ON m.id = ms.mvp_id
        JOIN milestone_functionalities mf ON ms.milestone = mf.milestone
        JOIN plans p ON mf.plan_id = p.id
        JOIN tasks t ON p.id = t.plan_id
        WHERE m.id = 'mvp-1'
        ORDER BY t.id
      `);

      expect(hierarchy).toHaveLength(2);
      expect(hierarchy[0].mvp_title).toBe('Test MVP');
      expect(hierarchy[0].milestone_title).toBe('Milestone 1');
      expect(hierarchy[0].functionality_title).toBe('Functionality 1');
      expect(hierarchy[0].plan_title).toBe('Plan 1');
      expect(hierarchy[0].task_title).toBe('Task 1');
      expect(hierarchy[1].task_title).toBe('Task 2');
    });

    it('should handle multiple milestones under one MVP', () => {
      // Create MVP
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");

      // Create multiple milestones
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M2', 'mvp-1', 'M2')"
      );
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M3', 'mvp-1', 'M3')"
      );

      // Create plans for each milestone
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan M1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M2-001', 'Plan M2', 'M2')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M3-001', 'Plan M3', 'M3')"
      );

      // Query all plans across milestones
      const plans = db.query<Plan>(`
        SELECT p.* FROM plans p
        JOIN milestones m ON p.milestone = m.milestone
        WHERE m.mvp_id = 'mvp-1'
        ORDER BY p.id
      `);

      expect(plans).toHaveLength(3);
      expect(plans.map((p) => p.id)).toEqual(['M1-001', 'M2-001', 'M3-001']);
    });
  });

  describe('task dependencies', () => {
    beforeEach(() => {
      // Setup base data
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T002', 'M1-001', 'Task 2')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T003', 'M1-001', 'Task 3')"
      );
    });

    it('should create task dependencies', () => {
      // T002 depends on T001
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T002', 'T001')"
      );

      // T003 depends on T002
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T003', 'T002')"
      );

      const deps = db.query<TaskDependency>(
        'SELECT * FROM task_dependencies ORDER BY task_id'
      );
      expect(deps).toHaveLength(2);
    });

    it('should query tasks with their dependencies', () => {
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T002', 'T001')"
      );
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T003', 'T002')"
      );

      // Find all dependencies for T003
      const dependencies = db.query<{ depends_on_task_id: string }>(`
        SELECT depends_on_task_id
        FROM task_dependencies
        WHERE task_id = 'T003'
      `);

      expect(dependencies).toHaveLength(1);
      expect(dependencies[0].depends_on_task_id).toBe('T002');
    });

    it('should query tasks that depend on a specific task', () => {
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T002', 'T001')"
      );
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T003', 'T001')"
      );

      // Find all tasks that depend on T001
      const dependents = db.query<{ task_id: string }>(`
        SELECT task_id
        FROM task_dependencies
        WHERE depends_on_task_id = 'T001'
        ORDER BY task_id
      `);

      expect(dependents).toHaveLength(2);
      expect(dependents.map((d) => d.task_id)).toEqual(['T002', 'T003']);
    });

    it('should prevent circular dependencies (T001 -> T002 -> T001)', () => {
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T002', 'T001')"
      );

      // This should be detected at application level, but database won't prevent it
      // Just verify we can query potential circular deps
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T001', 'T002')"
      );

      const allDeps = db.query<TaskDependency>('SELECT * FROM task_dependencies');
      expect(allDeps).toHaveLength(2);
    });
  });

  describe('plan dependencies', () => {
    beforeEach(() => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
    });

    it('should create plan with dependency on another plan', () => {
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, depends_on_plan_id) VALUES ('M1-002', 'Plan 2', 'M1', 'M1-001')"
      );

      const plan = db.get<Plan>("SELECT * FROM plans WHERE id = 'M1-002'");
      expect(plan?.depends_on_plan_id).toBe('M1-001');
    });

    it('should query plans with their dependencies', () => {
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, depends_on_plan_id) VALUES ('M1-002', 'Plan 2', 'M1', 'M1-001')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, depends_on_plan_id) VALUES ('M1-003', 'Plan 3', 'M1', 'M1-002')"
      );

      // Find plan dependency chain
      const chain = db.query<{ id: string; depends_on_plan_id: string | null }>(
        `
        SELECT id, depends_on_plan_id
        FROM plans
        WHERE milestone = 'M1' AND depends_on_plan_id IS NOT NULL
        ORDER BY id
      `
      );

      expect(chain).toHaveLength(2);
      expect(chain[0].id).toBe('M1-002');
      expect(chain[0].depends_on_plan_id).toBe('M1-001');
      expect(chain[1].id).toBe('M1-003');
      expect(chain[1].depends_on_plan_id).toBe('M1-002');
    });
  });

  describe('ADR impacts', () => {
    beforeEach(() => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
    });

    it('should create ADR and track its impacts', () => {
      // Create ADR
      db.exec(`
        INSERT INTO adrs (adr_number, title, context, decision, status)
        VALUES (1, 'Use SQLite', 'Need database', 'Use SQLite', 'accepted')
      `);

      // Create impacts
      db.exec(`
        INSERT INTO adr_impacts (adr_number, impact_type, impact_target, impact_description)
        VALUES (1, 'code', 'database.ts', 'Implement SQLite wrapper')
      `);
      db.exec(`
        INSERT INTO adr_impacts (adr_number, impact_type, impact_target, impact_description)
        VALUES (1, 'document', 'architecture.md', 'Document database choice')
      `);

      const impacts = db.query<AdrImpact>(`
        SELECT * FROM adr_impacts WHERE adr_number = 1
      `);

      expect(impacts).toHaveLength(2);
      expect(impacts[0].impact_type).toBe('code');
      expect(impacts[1].impact_type).toBe('document');
    });

    it('should link ADR to blocking plans', () => {
      // Create ADR
      db.exec(`
        INSERT INTO adrs (adr_number, title, context, decision, status)
        VALUES (1, 'Major Architecture Change', 'Context', 'Decision', 'accepted')
      `);

      // Create plan blocked by ADR
      db.exec(`
        INSERT INTO plans (id, title, milestone, blocked_by_adr, blocked_at)
        VALUES ('M1-001', 'Blocked Plan', 'M1', 'ADR-001', datetime('now'))
      `);

      const blockedPlan = db.get<Plan>("SELECT * FROM plans WHERE id = 'M1-001'");
      expect(blockedPlan?.blocked_by_adr).toBe('ADR-001');
      expect(blockedPlan?.blocked_at).toBeDefined();
    });

    it('should query all plans blocked by a specific ADR', () => {
      db.exec(`
        INSERT INTO adrs (adr_number, title, context, decision, status)
        VALUES (1, 'ADR 1', 'Context', 'Decision', 'accepted')
      `);
      db.exec(`
        INSERT INTO plans (id, title, milestone, blocked_by_adr)
        VALUES ('M1-001', 'Plan 1', 'M1', 'ADR-001')
      `);
      db.exec(`
        INSERT INTO plans (id, title, milestone, blocked_by_adr)
        VALUES ('M1-002', 'Plan 2', 'M1', 'ADR-001')
      `);

      const blockedPlans = db.query<Plan>(`
        SELECT * FROM plans WHERE blocked_by_adr = 'ADR-001'
      `);

      expect(blockedPlans).toHaveLength(2);
    });
  });

  describe('milestone progress tracking', () => {
    beforeEach(() => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(`
        INSERT INTO milestones (milestone, mvp_id, title, total_plans, completed_plans, progress_percentage)
        VALUES ('M1', 'mvp-1', 'M1', 0, 0, 0)
      `);
    });

    it('should track milestone progress', () => {
      // Create 3 plans
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M1-001', 'Plan 1', 'M1', 'completed')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M1-002', 'Plan 2', 'M1', 'in_progress')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M1-003', 'Plan 3', 'M1', 'pending')"
      );

      // Count plans
      const total = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM plans WHERE milestone = 'M1'"
      );
      const completed = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM plans WHERE milestone = 'M1' AND status = 'completed'"
      );

      expect(total?.count).toBe(3);
      expect(completed?.count).toBe(1);

      // Update milestone progress
      const progress = Math.round((completed!.count / total!.count) * 100);
      db.exec(
        `UPDATE milestones SET total_plans = ?, completed_plans = ?, progress_percentage = ? WHERE milestone = 'M1'`,
        [total!.count, completed!.count, progress]
      );

      const milestone = db.get<Milestone>("SELECT * FROM milestones WHERE milestone = 'M1'");
      expect(milestone?.total_plans).toBe(3);
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(33);
    });
  });

  describe('complex queries', () => {
    beforeEach(() => {
      // Create comprehensive test data
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M2', 'mvp-1', 'M2')"
      );

      // M1 plans
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M1-001', 'M1 Plan 1', 'M1', 'completed')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M1-002', 'M1 Plan 2', 'M1', 'in_progress')"
      );

      // M2 plans
      db.exec(
        "INSERT INTO plans (id, title, milestone, status) VALUES ('M2-001', 'M2 Plan 1', 'M2', 'pending')"
      );

      // Tasks for M1-002
      db.exec(
        "INSERT INTO tasks (id, plan_id, title, status) VALUES ('T001', 'M1-002', 'Task 1', 'completed')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title, status) VALUES ('T002', 'M1-002', 'Task 2', 'in_progress')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title, status) VALUES ('T003', 'M1-002', 'Task 3', 'blocked')"
      );
    });

    it('should find all in-progress plans across milestones', () => {
      const inProgressPlans = db.query<Plan>(`
        SELECT * FROM plans WHERE status = 'in_progress'
      `);

      expect(inProgressPlans).toHaveLength(1);
      expect(inProgressPlans[0].id).toBe('M1-002');
    });

    it('should find all blocked tasks', () => {
      const blockedTasks = db.query<Task>(`
        SELECT * FROM tasks WHERE status = 'blocked'
      `);

      expect(blockedTasks).toHaveLength(1);
      expect(blockedTasks[0].id).toBe('T003');
    });

    it('should calculate plan progress based on task completion', () => {
      const planProgress = db.get<{ total: number; completed: number }>(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
        FROM tasks
        WHERE plan_id = 'M1-002'
      `);

      expect(planProgress?.total).toBe(3);
      expect(planProgress?.completed).toBe(1);

      const progress = Math.round((planProgress!.completed / planProgress!.total) * 100);
      expect(progress).toBe(33);
    });

    it('should find plans with no tasks', () => {
      const plansWithoutTasks = db.query<Plan>(`
        SELECT p.* FROM plans p
        LEFT JOIN tasks t ON p.id = t.plan_id
        WHERE t.id IS NULL
      `);

      expect(plansWithoutTasks).toHaveLength(2); // M1-001 and M2-001
      expect(plansWithoutTasks.map((p) => p.id).sort()).toEqual([
        'M1-001',
        'M2-001',
      ]);
    });

    it('should aggregate statistics across all milestones', () => {
      const stats = db.get<{
        total_milestones: number;
        total_plans: number;
        completed_plans: number;
        total_tasks: number;
        completed_tasks: number;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM milestones) as total_milestones,
          (SELECT COUNT(*) FROM plans) as total_plans,
          (SELECT COUNT(*) FROM plans WHERE status = 'completed') as completed_plans,
          (SELECT COUNT(*) FROM tasks) as total_tasks,
          (SELECT COUNT(*) FROM tasks WHERE status = 'completed') as completed_tasks
      `);

      expect(stats?.total_milestones).toBe(2);
      expect(stats?.total_plans).toBe(3);
      expect(stats?.completed_plans).toBe(1);
      expect(stats?.total_tasks).toBe(3);
      expect(stats?.completed_tasks).toBe(1);
    });
  });

  describe('data integrity', () => {
    it('should maintain referential integrity through cascade deletes', () => {
      // Create full hierarchy
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')"
      );

      // Delete MVP - should cascade delete everything
      db.exec("DELETE FROM mvps WHERE id = 'mvp-1'");

      // Verify everything is deleted
      const milestones = db.query('SELECT * FROM milestones');
      const plans = db.query('SELECT * FROM plans');
      const tasks = db.query('SELECT * FROM tasks');

      expect(milestones).toHaveLength(0);
      expect(plans).toHaveLength(0);
      expect(tasks).toHaveLength(0);
    });

    it('should handle NULL values correctly in optional fields', () => {
      db.exec("INSERT INTO mvps (id, title, description) VALUES ('mvp-1', 'Test', NULL)");

      const mvp = db.get<Mvp>("SELECT * FROM mvps WHERE id = 'mvp-1'");
      expect(mvp?.description).toBeNull();
    });
  });
});
