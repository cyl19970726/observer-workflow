/**
 * Integration tests for Task workflow
 * Tests complete task dependency chains and cascade updates
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkflowDatabase } from '../db/index.js';
import { StatusManager } from '../core/status-manager.js';
import {
  createTask,
  updateTaskStatus,
  addTaskDependency
} from './task-crud.js';
import type { Task, Plan } from '@workflow-mcp/shared-types';

describe('Task Workflow Integration', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    statusManager = new StatusManager(db);

    // Create test MVP
    db.exec(
      `INSERT INTO mvps (id, title, created_at, updated_at)
       VALUES ('mvp-test', 'Test MVP', datetime('now'), datetime('now'))`
    );

    // Create test milestone
    db.exec(
      `INSERT INTO milestones (milestone, title, mvp_id, created_at, updated_at)
       VALUES ('M1', 'Test Milestone', 'mvp-test', datetime('now'), datetime('now'))`
    );

    // Create test plan
    db.exec(
      `INSERT INTO plans (id, title, milestone, goal, status, priority, progress_percentage, created_at, updated_at)
       VALUES ('M1-001', 'Test Plan', 'M1', 'Test goal', 'in_progress', 2, 0, datetime('now'), datetime('now'))`
    );
  });

  // ==========================================================================
  // Task Dependency Chain
  // ==========================================================================

  it('should complete task dependency chain: T001 ← T002 ← T003', async () => {
    // 1. Create base task
    await createTask(db, {
      task_id: 'T001',
      plan_id: 'M1-001',
      title: 'Base task'
    });

    // 2. Create T002 depending on T001
    const result2 = await createTask(db, {
      task_id: 'T002',
      plan_id: 'M1-001',
      title: 'Depends on T001',
      depends_on: ['T001']
    });

    expect(result2.auto_blocked).toBe(true);

    // 3. Create T003 depending on T002
    const result3 = await createTask(db, {
      task_id: 'T003',
      plan_id: 'M1-001',
      title: 'Depends on T002',
      depends_on: ['T002']
    });

    expect(result3.auto_blocked).toBe(true);

    // Verify initial states
    let t1 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T001']);
    let t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    let t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);

    expect(t1?.status).toBe('pending');
    expect(t2?.status).toBe('blocked');
    expect(t3?.status).toBe('blocked');

    // 4. Complete T001
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'completed'
    });

    // T002 should be unblocked, T003 still blocked
    t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);

    expect(t2?.status).toBe('pending');
    expect(t3?.status).toBe('blocked'); // Still blocked by T002

    // 5. Complete T002
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'completed'
    });

    // T003 should be unblocked
    t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);
    expect(t3?.status).toBe('pending');

    // 6. Complete T003
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'completed'
    });

    // All tasks completed
    t1 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T001']);
    t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);

    expect(t1?.status).toBe('completed');
    expect(t2?.status).toBe('completed');
    expect(t3?.status).toBe('completed');

    // Plan should be 100% complete
    const plan = db.get<Plan>(
      'SELECT progress_percentage FROM plans WHERE id = ?',
      ['M1-001']
    );
    expect(plan?.progress_percentage).toBe(100);
  });

  // ==========================================================================
  // Multiple Dependencies
  // ==========================================================================

  it('should handle task with multiple dependencies', async () => {
    // Create T001, T002, T003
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

    // Create T004 depending on T001, T002, T003
    const result = await createTask(db, {
      task_id: 'T004',
      plan_id: 'M1-001',
      title: 'Task 4',
      depends_on: ['T001', 'T002', 'T003']
    });

    expect(result.auto_blocked).toBe(true);

    // Complete T001
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'completed'
    });

    // T004 should still be blocked
    let t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);
    expect(t4?.status).toBe('blocked');

    // Complete T002
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'completed'
    });

    // T004 should still be blocked
    t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);
    expect(t4?.status).toBe('blocked');

    // Complete T003
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'completed'
    });

    // Now T004 should be unblocked
    t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);
    expect(t4?.status).toBe('pending');
  });

  // ==========================================================================
  // Diamond Dependency Pattern
  // ==========================================================================

  it('should handle diamond dependency pattern', async () => {
    //      T001
    //     /    \
    //   T002  T003
    //     \    /
    //      T004

    // Create tasks
    await createTask(db, {
      task_id: 'T001',
      plan_id: 'M1-001',
      title: 'Top'
    });

    await createTask(db, {
      task_id: 'T002',
      plan_id: 'M1-001',
      title: 'Left',
      depends_on: ['T001']
    });

    await createTask(db, {
      task_id: 'T003',
      plan_id: 'M1-001',
      title: 'Right',
      depends_on: ['T001']
    });

    await createTask(db, {
      task_id: 'T004',
      plan_id: 'M1-001',
      title: 'Bottom',
      depends_on: ['T002', 'T003']
    });

    // All should be blocked except T001
    let t1 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T001']);
    let t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    let t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);
    let t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);

    expect(t1?.status).toBe('pending');
    expect(t2?.status).toBe('blocked');
    expect(t3?.status).toBe('blocked');
    expect(t4?.status).toBe('blocked');

    // Complete T001
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'completed'
    });

    // T002 and T003 should be unblocked, T004 still blocked
    t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    t3 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T003']);
    t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);

    expect(t2?.status).toBe('pending');
    expect(t3?.status).toBe('pending');
    expect(t4?.status).toBe('blocked');

    // Complete T002
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'completed'
    });

    // T004 still blocked (waiting for T003)
    t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);
    expect(t4?.status).toBe('blocked');

    // Complete T003
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'completed'
    });

    // Now T004 should be unblocked
    t4 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T004']);
    expect(t4?.status).toBe('pending');
  });

  // ==========================================================================
  // Plan Auto-Completion
  // ==========================================================================

  it('should auto-complete plan when all tasks are done', async () => {
    // Create 3 tasks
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

    // Plan should be in_progress with 0% progress
    let plan = db.get<Plan>(
      'SELECT status, progress_percentage FROM plans WHERE id = ?',
      ['M1-001']
    );
    expect(plan?.status).toBe('in_progress');
    expect(plan?.progress_percentage).toBe(0);

    // Complete T001
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'completed'
    });

    plan = db.get<Plan>(
      'SELECT progress_percentage FROM plans WHERE id = ?',
      ['M1-001']
    );
    expect(plan?.progress_percentage).toBe(33); // 1/3

    // Complete T002
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T002',
      status: 'completed'
    });

    plan = db.get<Plan>(
      'SELECT progress_percentage FROM plans WHERE id = ?',
      ['M1-001']
    );
    expect(plan?.progress_percentage).toBe(67); // 2/3

    // Complete T003
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T003',
      status: 'completed'
    });

    // Plan should auto-complete
    plan = db.get<Plan>(
      'SELECT status, progress_percentage FROM plans WHERE id = ?',
      ['M1-001']
    );
    expect(plan?.status).toBe('completed');
    expect(plan?.progress_percentage).toBe(100);
  });

  // ==========================================================================
  // Adding Dependencies Mid-Flow
  // ==========================================================================

  it('should handle adding dependencies after task creation', async () => {
    // Create T001 and T002 without dependencies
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

    // Both should be pending
    let t1 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T001']);
    let t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);

    expect(t1?.status).toBe('pending');
    expect(t2?.status).toBe('pending');

    // Add dependency: T002 → T001
    const result = await addTaskDependency(db, {
      task_id: 'T002',
      depends_on_task_id: 'T001'
    });

    expect(result.task_blocked).toBe(true);

    // T002 should now be blocked
    t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    expect(t2?.status).toBe('blocked');

    // Complete T001
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'in_progress'
    });
    await updateTaskStatus(db, statusManager, {
      task_id: 'T001',
      status: 'completed'
    });

    // T002 should be unblocked
    t2 = db.get<Task>('SELECT status FROM tasks WHERE id = ?', ['T002']);
    expect(t2?.status).toBe('pending');
  });

  // ==========================================================================
  // Complex Circular Dependency Detection
  // ==========================================================================

  it('should detect complex circular dependencies', async () => {
    // Create chain: T001 → T002 → T003 → T004
    await createTask(db, {
      task_id: 'T001',
      plan_id: 'M1-001',
      title: 'Task 1'
    });
    await createTask(db, {
      task_id: 'T002',
      plan_id: 'M1-001',
      title: 'Task 2',
      depends_on: ['T001']
    });
    await createTask(db, {
      task_id: 'T003',
      plan_id: 'M1-001',
      title: 'Task 3',
      depends_on: ['T002']
    });
    await createTask(db, {
      task_id: 'T004',
      plan_id: 'M1-001',
      title: 'Task 4',
      depends_on: ['T003']
    });

    // Try to create cycle at different points
    // T001 → T004 would create: T001 → T004 → T003 → T002 → T001
    await expect(
      addTaskDependency(db, {
        task_id: 'T001',
        depends_on_task_id: 'T004'
      })
    ).rejects.toThrow('Circular dependency detected');

    // T002 → T004 would create: T002 → T004 → T003 → T002
    await expect(
      addTaskDependency(db, {
        task_id: 'T002',
        depends_on_task_id: 'T004'
      })
    ).rejects.toThrow('Circular dependency detected');

    // T003 → T001 would create: T003 → T001 → T002 → T003
    await expect(
      addTaskDependency(db, {
        task_id: 'T003',
        depends_on_task_id: 'T001'
      })
    ).rejects.toThrow('Circular dependency detected');
  });
});
