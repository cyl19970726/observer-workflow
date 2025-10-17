/**
 * Tests for StatusManager
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase } from '../db/index.js';
import { StatusManager } from './status-manager.js';
import type { Plan, Task } from '@workflow-mcp/shared-types';

describe('StatusManager', () => {
  let db: WorkflowDatabase;
  let manager: StatusManager;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    manager = new StatusManager(db);

    // Setup test data
    db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
    db.exec("INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'Milestone 1')");
  });

  afterEach(() => {
    db.close();
  });

  describe('Plan Status Transitions', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'pending')`);
    });

    it('should allow pending → in_progress', () => {
      expect(manager.canTransitionPlan('pending', 'in_progress')).toBe(true);
    });

    it('should not allow pending → completed', () => {
      expect(manager.canTransitionPlan('pending', 'completed')).toBe(false);
    });

    it('should transition plan status', () => {
      manager.transitionPlan('M1-001', 'in_progress');

      const plan = db.get<Plan>('SELECT status FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('in_progress');
    });

    it('should throw error on invalid transition', () => {
      expect(() => {
        manager.transitionPlan('M1-001', 'completed');
      }).toThrow('Invalid transition: pending → completed');
    });

    it('should throw error for non-existent plan', () => {
      expect(() => {
        manager.transitionPlan('non-existent', 'in_progress');
      }).toThrow('Plan not found');
    });

    it('should return valid transitions for pending status', () => {
      const transitions = manager.getPlanValidTransitions('pending');
      expect(transitions).toEqual(['in_progress', 'cancelled']);
    });

    it('should return empty transitions for completed status', () => {
      const transitions = manager.getPlanValidTransitions('completed');
      expect(transitions).toEqual([]);
    });
  });

  describe('Plan Dependency Resolution', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'pending')`);
      db.exec(`INSERT INTO plans (id, title, milestone, status, depends_on_plan_id)
               VALUES ('M1-002', 'Plan 2', 'M1', 'pending', 'M1-001')`);
    });

    it('should check plan dependencies', () => {
      const result = manager.checkPlanDependencies('M1-002');
      expect(result.canProceed).toBe(false);
      expect(result.blockedBy).toEqual(['M1-001']);
    });

    it('should allow start when dependency is completed', () => {
      manager.transitionPlan('M1-001', 'in_progress');
      manager.transitionPlan('M1-001', 'completed');

      expect(manager.canStartPlan('M1-002')).toBe(true);
    });

    it('should not allow start when dependency is not completed', () => {
      expect(manager.canStartPlan('M1-002')).toBe(false);
    });

    it('should allow start for plan with no dependencies', () => {
      expect(manager.canStartPlan('M1-001')).toBe(true);
    });

    it('should block transition when dependencies not satisfied', () => {
      expect(() => {
        manager.transitionPlan('M1-002', 'in_progress');
      }).toThrow(/Cannot start plan M1-002.*blocked by/i);
    });
  });

  describe('Task Status Transitions', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress')`);
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T001', 'M1-001', 'Task 1', 'pending')`);
    });

    it('should allow pending → in_progress', () => {
      expect(manager.canTransitionTask('pending', 'in_progress')).toBe(true);
    });

    it('should not allow pending → completed', () => {
      expect(manager.canTransitionTask('pending', 'completed')).toBe(false);
    });

    it('should transition task status', () => {
      manager.transitionTask('T001', 'in_progress');

      const task = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T001']);
      expect(task?.status).toBe('in_progress');
    });

    it('should throw error on invalid transition', () => {
      expect(() => {
        manager.transitionTask('T001', 'completed');
      }).toThrow('Invalid transition: pending → completed');
    });

    it('should throw error for non-existent task', () => {
      expect(() => {
        manager.transitionTask('non-existent', 'in_progress');
      }).toThrow('Task not found');
    });

    it('should return valid transitions for pending status', () => {
      const transitions = manager.getTaskValidTransitions('pending');
      expect(transitions).toEqual(['in_progress', 'blocked']);
    });

    it('should return empty transitions for completed status', () => {
      const transitions = manager.getTaskValidTransitions('completed');
      expect(transitions).toEqual([]);
    });
  });

  describe('Task Dependency Resolution', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress')`);
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T001', 'M1-001', 'Task 1', 'pending')`);
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T002', 'M1-001', 'Task 2', 'blocked')`);
      db.exec(`INSERT INTO task_dependencies (task_id, depends_on_task_id)
               VALUES ('T002', 'T001')`);
    });

    it('should check task dependencies', () => {
      const result = manager.checkTaskDependencies('T002');
      expect(result.canProceed).toBe(false);
      expect(result.blockedBy).toEqual(['T001']);
    });

    it('should allow start when dependency is completed', () => {
      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      expect(manager.canStartTask('T002')).toBe(true);
    });

    it('should not allow start when dependency is not completed', () => {
      expect(manager.canStartTask('T002')).toBe(false);
    });

    it('should allow start for task with no dependencies', () => {
      expect(manager.canStartTask('T001')).toBe(true);
    });

    it('should block transition when dependencies not satisfied', () => {
      expect(() => {
        manager.transitionTask('T002', 'in_progress');
      }).toThrow(/Cannot start task T002.*blocked by/i);
    });
  });

  describe('Cascade Updates - Task Completion', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress')`);
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T001', 'M1-001', 'Task 1', 'pending'),
                      ('T002', 'M1-001', 'Task 2', 'blocked')`);
      db.exec(`INSERT INTO task_dependencies (task_id, depends_on_task_id)
               VALUES ('T002', 'T001')`);
    });

    it('should unblock dependent task when completed', () => {
      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      const task = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
      expect(task?.status).toBe('pending');
    });

    it('should update plan progress when task completes', () => {
      // Add third task
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T003', 'M1-001', 'Task 3', 'pending')`);

      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      const plan = db.get<Plan>(
        'SELECT progress_percentage FROM plans WHERE id = ?',
        ['M1-001']
      );

      expect(plan?.progress_percentage).toBe(33); // 1/3 completed
    });

    it('should auto-complete plan when all tasks done', () => {
      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      manager.transitionTask('T002', 'in_progress');
      manager.transitionTask('T002', 'completed');

      const plan = db.get<Plan>(
        'SELECT status, progress_percentage FROM plans WHERE id = ?',
        ['M1-001']
      );

      expect(plan?.status).toBe('completed');
      expect(plan?.progress_percentage).toBe(100);
    });
  });

  describe('Cascade Updates - Plan Completion', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress'),
                      ('M1-002', 'Plan 2', 'M1', 'pending')`);
    });

    it('should update milestone progress when plan completes', () => {
      manager.transitionPlan('M1-001', 'completed');

      const milestone = db.get<{
        total_plans: number;
        completed_plans: number;
        progress_percentage: number;
      }>(
        'SELECT total_plans, completed_plans, progress_percentage FROM milestones WHERE milestone = ?',
        ['M1']
      );

      expect(milestone?.total_plans).toBe(2);
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(50);
    });

    it('should update milestone to 100% when all plans complete', () => {
      manager.transitionPlan('M1-001', 'completed');
      manager.transitionPlan('M1-002', 'in_progress');
      manager.transitionPlan('M1-002', 'completed');

      const milestone = db.get<{ progress_percentage: number }>(
        'SELECT progress_percentage FROM milestones WHERE milestone = ?',
        ['M1']
      );

      expect(milestone?.progress_percentage).toBe(100);
    });
  });

  describe('Multi-level Dependencies', () => {
    beforeEach(() => {
      db.exec(`INSERT INTO plans (id, title, milestone, status)
               VALUES ('M1-001', 'Plan 1', 'M1', 'in_progress')`);
      db.exec(`INSERT INTO tasks (id, plan_id, title, status)
               VALUES ('T001', 'M1-001', 'Task 1', 'pending'),
                      ('T002', 'M1-001', 'Task 2', 'blocked'),
                      ('T003', 'M1-001', 'Task 3', 'blocked')`);
      db.exec(`INSERT INTO task_dependencies (task_id, depends_on_task_id)
               VALUES ('T002', 'T001'), ('T003', 'T001'), ('T003', 'T002')`);
    });

    it('should handle multiple dependencies', () => {
      // T003 depends on both T001 and T002
      const result = manager.checkTaskDependencies('T003');
      expect(result.canProceed).toBe(false);
      expect(result.blockedBy).toContain('T001');
      expect(result.blockedBy).toContain('T002');
    });

    it('should unblock T002 but keep T003 blocked', () => {
      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      const task2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
      const task3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);

      expect(task2?.status).toBe('pending'); // T002 unblocked
      expect(task3?.status).toBe('blocked'); // T003 still blocked by T002
    });

    it('should unblock T003 when both dependencies complete', () => {
      manager.transitionTask('T001', 'in_progress');
      manager.transitionTask('T001', 'completed');

      manager.transitionTask('T002', 'in_progress');
      manager.transitionTask('T002', 'completed');

      const task3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);
      expect(task3?.status).toBe('pending'); // T003 now unblocked
    });
  });
});
