/**
 * Unit tests for Task CRUD tools
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkflowDatabase } from '../db/index.js';
import { StatusManager } from '../core/status-manager.js';
import {
  createTask,
  updateTaskStatus,
  addTaskDependency
} from './task-crud.js';
import type { Task } from '@workflow-mcp/shared-types';

describe('Task CRUD Tools', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    statusManager = new StatusManager(db);

    // Create a test MVP
    db.exec(
      `INSERT INTO mvps (id, title, created_at, updated_at)
       VALUES ('mvp-test', 'Test MVP', datetime('now'), datetime('now'))`
    );

    // Create a test milestone
    db.exec(
      `INSERT INTO milestones (milestone, title, mvp_id, created_at, updated_at)
       VALUES ('M1', 'Test Milestone', 'mvp-test', datetime('now'), datetime('now'))`
    );

    // Create a test plan
    db.exec(
      `INSERT INTO plans (id, title, milestone, goal, status, priority, progress_percentage, created_at, updated_at)
       VALUES ('M1-001', 'Test Plan', 'M1', 'Test goal', 'in_progress', 2, 0, datetime('now'), datetime('now'))`
    );
  });

  // ==========================================================================
  // create-task Tests
  // ==========================================================================

  describe('create-task', () => {
    it('should create task without dependencies', async () => {
      const result = await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Design plans table'
      });

      expect(result.success).toBe(true);
      expect(result.task_id).toBe('T001');
      expect(result.sequence).toBe(1);
      expect(result.has_dependencies).toBe(false);
      expect(result.auto_blocked).toBe(false);

      // Verify task created
      const task = db.get<Task>(
        'SELECT * FROM tasks WHERE id = ?',
        ['T001']
      );
      expect(task).toBeDefined();
      expect(task?.status).toBe('pending');
      expect(task?.title).toBe('Design plans table');
    });

    it('should auto-assign sequence number', async () => {
      // Create first task
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });

      // Create second task (should get sequence 2)
      const result = await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2'
      });

      expect(result.sequence).toBe(2);
    });

    it('should accept custom sequence number', async () => {
      const result = await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1',
        sequence: 10
      });

      expect(result.sequence).toBe(10);
    });

    it('should create task with dependencies and auto-block', async () => {
      // Create dependency task
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });

      // Create task with dependency
      const result = await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2',
        depends_on: ['T001']
      });

      expect(result.success).toBe(true);
      expect(result.has_dependencies).toBe(true);
      expect(result.auto_blocked).toBe(true);

      // Verify task is blocked
      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T002']
      );
      expect(task?.status).toBe('blocked');

      // Verify dependency created
      const dep = db.get<{ task_id: string }>(
        'SELECT task_id FROM task_dependencies WHERE task_id = ? AND depends_on_task_id = ?',
        ['T002', 'T001']
      );
      expect(dep).toBeDefined();
    });

    it('should not auto-block if all dependencies completed', async () => {
      // Create and complete dependency task
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });
      statusManager.transitionTask('T001', 'in_progress');
      statusManager.transitionTask('T001', 'completed');

      // Create task with completed dependency
      const result = await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2',
        depends_on: ['T001']
      });

      expect(result.auto_blocked).toBe(false);

      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T002']
      );
      expect(task?.status).toBe('pending');
    });

    it('should detect circular dependency', async () => {
      // Create T001
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });

      // Create T002 depends on T001
      await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2',
        depends_on: ['T001']
      });

      // Try to create T001 depending on T002 (circular)
      await expect(
        createTask(db, {
          task_id: 'T003',
          plan_id: 'M1-001',
          title: 'Task 3',
          depends_on: ['T002']
        })
      ).resolves.toBeDefined(); // This should succeed

      // But creating T001 → T003 would create a cycle if T002 → T001 existed
      // Let's test direct cycle: T003 → T002 → T001 → T003
      await expect(
        addTaskDependency(db, {
          task_id: 'T001',
          depends_on_task_id: 'T003'
        })
      ).rejects.toThrow('Circular dependency detected');
    });

    it('should throw error if plan not found', async () => {
      await expect(
        createTask(db, {
          task_id: 'T001',
          plan_id: 'NONEXISTENT',
          title: 'Task 1'
        })
      ).rejects.toThrow('Plan not found');
    });

    it('should throw error if task already exists', async () => {
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });

      await expect(
        createTask(db, {
          task_id: 'T001',
          plan_id: 'M1-001',
          title: 'Task 1 duplicate'
        })
      ).rejects.toThrow('Task already exists');
    });

    it('should throw error if dependency task not found', async () => {
      await expect(
        createTask(db, {
          task_id: 'T001',
          plan_id: 'M1-001',
          title: 'Task 1',
          depends_on: ['NONEXISTENT']
        })
      ).rejects.toThrow('Dependency task not found');
    });
  });

  // ==========================================================================
  // update-task-status Tests
  // ==========================================================================

  describe('update-task-status', () => {
    beforeEach(async () => {
      // Create test tasks
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });
      await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2'
      });
    });

    it('should update task status: pending → in_progress', async () => {
      const result = await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });

      expect(result.success).toBe(true);
      expect(result.message).toContain('in_progress');

      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T001']
      );
      expect(task?.status).toBe('in_progress');
    });

    it('should update task status: in_progress → completed', async () => {
      // First transition to in_progress
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });

      // Then complete
      const result = await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'completed'
      });

      expect(result.success).toBe(true);

      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T001']
      );
      expect(task?.status).toBe('completed');
    });

    it('should update plan progress when task completed', async () => {
      // Complete T001
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'completed'
      });

      // Check plan progress (1/2 = 50%)
      const plan = db.get<{ progress_percentage: number }>(
        'SELECT progress_percentage FROM plans WHERE id = ?',
        ['M1-001']
      );
      expect(plan?.progress_percentage).toBe(50);
    });

    it('should unblock dependent task when dependency completed', async () => {
      // Create T003 depending on T001
      await createTask(db, {
        task_id: 'T003',
        plan_id: 'M1-001',
        title: 'Task 3',
        depends_on: ['T001']
      });

      // T003 should be blocked
      let task3 = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T003']
      );
      expect(task3?.status).toBe('blocked');

      // Complete T001
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'completed'
      });

      // T003 should be unblocked
      task3 = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T003']
      );
      expect(task3?.status).toBe('pending');
    });

    it('should return cascade updates info', async () => {
      // Create T003 depending on T001
      await createTask(db, {
        task_id: 'T003',
        plan_id: 'M1-001',
        title: 'Task 3',
        depends_on: ['T001']
      });

      // Complete T001
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });
      const result = await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'completed'
      });

      expect(result.cascaded_updates).toBeDefined();
      expect(result.cascaded_updates.length).toBeGreaterThan(0);

      // Should have plan_progress update
      const planUpdate = result.cascaded_updates.find(
        u => u.type === 'plan_progress'
      );
      expect(planUpdate).toBeDefined();
    });

    it('should throw error for invalid transition', async () => {
      // Try to go from pending directly to completed (not allowed)
      await expect(
        updateTaskStatus(db, statusManager, {
          task_id: 'T001',
          status: 'completed'
        })
      ).rejects.toThrow('Invalid transition');
    });

    it('should throw error if task not found', async () => {
      await expect(
        updateTaskStatus(db, statusManager, {
          task_id: 'NONEXISTENT',
          status: 'in_progress'
        })
      ).rejects.toThrow('Task not found');
    });

    it('should not allow starting task with incomplete dependencies', async () => {
      // Create T003 depending on T001 (T001 is pending)
      await createTask(db, {
        task_id: 'T003',
        plan_id: 'M1-001',
        title: 'Task 3',
        depends_on: ['T001']
      });

      // Try to start T003 (should fail due to incomplete dependency)
      await expect(
        updateTaskStatus(db, statusManager, {
          task_id: 'T003',
          status: 'in_progress'
        })
      ).rejects.toThrow('Cannot start task');
    });
  });

  // ==========================================================================
  // add-task-dependency Tests
  // ==========================================================================

  describe('add-task-dependency', () => {
    beforeEach(async () => {
      // Create test tasks
      await createTask(db, {
        task_id: 'T001',
        plan_id: 'M1-001',
        title: 'Task 1'
      });
      await createTask(db, {
        task_id: 'T002',
        plan_id: 'M1-001',
        title: 'Task 2'
      });
      await createTask(db, {
        task_id: 'T003',
        plan_id: 'M1-001',
        title: 'Task 3'
      });
    });

    it('should add dependency relationship', async () => {
      const result = await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      expect(result.success).toBe(true);
      expect(result.message).toContain('T002 → T001');

      // Verify dependency created
      const dep = db.get<{ task_id: string }>(
        'SELECT task_id FROM task_dependencies WHERE task_id = ? AND depends_on_task_id = ?',
        ['T002', 'T001']
      );
      expect(dep).toBeDefined();
    });

    it('should auto-block task if dependency not completed', async () => {
      const result = await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      expect(result.task_blocked).toBe(true);

      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T002']
      );
      expect(task?.status).toBe('blocked');
    });

    it('should not auto-block if dependency completed', async () => {
      // Complete T001
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'in_progress'
      });
      await updateTaskStatus(db, statusManager, {
        task_id: 'T001',
        status: 'completed'
      });

      // Add dependency
      const result = await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      expect(result.task_blocked).toBe(false);

      const task = db.get<Task>(
        'SELECT status FROM tasks WHERE id = ?',
        ['T002']
      );
      expect(task?.status).toBe('pending');
    });

    it('should detect circular dependency', async () => {
      // T002 → T001
      await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      // T001 → T002 would create cycle
      await expect(
        addTaskDependency(db, {
          task_id: 'T001',
          depends_on_task_id: 'T002'
        })
      ).rejects.toThrow('Circular dependency detected');
    });

    it('should detect indirect circular dependency', async () => {
      // T002 → T001
      await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      // T003 → T002
      await addTaskDependency(db, {
        task_id: 'T003',
        depends_on_task_id: 'T002'
      });

      // T001 → T003 would create cycle (T001 → T003 → T002 → T001)
      await expect(
        addTaskDependency(db, {
          task_id: 'T001',
          depends_on_task_id: 'T003'
        })
      ).rejects.toThrow('Circular dependency detected');
    });

    it('should throw error if dependency already exists', async () => {
      await addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T001'
      });

      await expect(
        addTaskDependency(db, {
          task_id: 'T002',
          depends_on_task_id: 'T001'
        })
      ).rejects.toThrow('Dependency already exists');
    });

    it('should throw error if task not found', async () => {
      await expect(
        addTaskDependency(db, {
          task_id: 'NONEXISTENT',
          depends_on_task_id: 'T001'
        })
      ).rejects.toThrow('Task not found');
    });

    it('should throw error if dependency task not found', async () => {
      await expect(
        addTaskDependency(db, {
          task_id: 'T001',
          depends_on_task_id: 'NONEXISTENT'
        })
      ).rejects.toThrow('Dependency task not found');
    });
  });
});
