/**
 * Plan CRUD Tools - Unit Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkflowDatabase } from '../db/index.js';
import { StatusManager } from '../core/status-manager.js';
import { createPlanTool, updatePlanStatusTool, linkPlanToMilestoneTool } from './plan-crud.js';
import type { Plan, Milestone } from '@workflow-mcp/shared-types';

describe('Plan CRUD Tools', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;

  beforeEach(() => {
    // Use in-memory database for tests
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    statusManager = new StatusManager(db);

    // Setup: Create MVP and Milestone M1
    db.exec(
      `INSERT INTO mvps (id, title, description, created_at, updated_at)
       VALUES ('mvp-test', 'Test MVP', 'Test Description', datetime('now'), datetime('now'))`
    );

    db.exec(
      `INSERT INTO milestones
       (milestone, mvp_id, title, description, target_date,
        total_plans, completed_plans, progress_percentage,
        created_at, updated_at)
       VALUES ('M1', 'mvp-test', 'Test Milestone', 'Test', '2025-12-01',
               0, 0, 0, datetime('now'), datetime('now'))`
    );

    // Setup: Create M2 for link-plan-to-milestone tests
    db.exec(
      `INSERT INTO milestones
       (milestone, mvp_id, title, description, target_date,
        total_plans, completed_plans, progress_percentage,
        created_at, updated_at)
       VALUES ('M2', 'mvp-test', 'Test Milestone 2', 'Test 2', '2025-12-15',
               0, 0, 0, datetime('now'), datetime('now'))`
    );
  });

  describe('create-plan', () => {
    it('should create plan without functionality_id', async () => {
      const tool = createPlanTool(db);
      const result = await tool.handler({
        plan_id: 'M1-001',
        title: 'Test Plan',
        milestone: 'M1',
        goal: 'Test goal',
        priority: 1,
      });

      expect(result).toEqual({
        success: true,
        plan_id: 'M1-001',
        message: '成功创建计划 M1-001',
        linked_functionality: null,
      });

      // Verify plan was created
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan).toBeDefined();
      expect(plan?.title).toBe('Test Plan');
      expect(plan?.milestone).toBe('M1');
      expect(plan?.status).toBe('pending');
      expect(plan?.goal).toBe('Test goal');
      expect(plan?.priority).toBe(1);
      expect(plan?.progress_percentage).toBe(0);

      // Verify milestone total_plans was incremented
      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.total_plans).toBe(1);
    });

    it('should create plan with functionality_id (auto-link)', async () => {
      // Setup: Create functionality
      db.exec(
        `INSERT INTO milestone_functionalities
         (id, milestone, title, description, sequence, plan_id, created_at, updated_at)
         VALUES ('M1-F001', 'M1', 'Test Functionality', 'Test', 1, NULL, datetime('now'), datetime('now'))`
      );

      const tool = createPlanTool(db);
      const result = await tool.handler({
        plan_id: 'M1-001',
        title: 'Test Plan',
        milestone: 'M1',
        functionality_id: 'M1-F001',
      });

      expect(result).toEqual({
        success: true,
        plan_id: 'M1-001',
        message: '成功创建计划 M1-001',
        linked_functionality: 'M1-F001',
      });

      // Verify functionality was linked
      const func = db.get<{ plan_id: string }>(
        'SELECT plan_id FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func?.plan_id).toBe('M1-001');
    });

    it('should use default priority when not provided', async () => {
      const tool = createPlanTool(db);
      await tool.handler({
        plan_id: 'M1-001',
        title: 'Test Plan',
        milestone: 'M1',
      });

      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.priority).toBe(2); // Default priority from schema
    });

    it('should throw error if functionality_id not found', async () => {
      const tool = createPlanTool(db);

      await expect(
        tool.handler({
          plan_id: 'M1-001',
          title: 'Test Plan',
          milestone: 'M1',
          functionality_id: 'M1-F999', // Non-existent
        })
      ).rejects.toThrow('Functionality M1-F999 not found');
    });

    it('should validate input with Zod schema', async () => {
      const tool = createPlanTool(db);

      // Missing plan_id
      await expect(
        tool.handler({
          title: 'Test Plan',
          milestone: 'M1',
        })
      ).rejects.toThrow();

      // Invalid milestone
      await expect(
        tool.handler({
          plan_id: 'M1-001',
          title: 'Test Plan',
          milestone: 'M5', // Invalid
        })
      ).rejects.toThrow();
    });
  });

  describe('update-plan-status', () => {
    beforeEach(() => {
      // Create a test plan
      db.exec(
        `INSERT INTO plans
         (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
         VALUES ('M1-001', 'Test Plan', 'M1', 'pending', 'Test', 1, 0, datetime('now'), datetime('now'))`
      );
    });

    it('should update plan status: pending → in_progress', async () => {
      const tool = updatePlanStatusTool(db, statusManager);
      const result = await tool.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
      });

      expect(result).toMatchObject({
        success: true,
        plan_id: 'M1-001',
        old_status: 'pending',
        new_status: 'in_progress',
      });

      // Verify status was updated
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('in_progress');
    });

    it('should update plan status: in_progress → completed', async () => {
      // First transition to in_progress
      db.exec(`UPDATE plans SET status = 'in_progress' WHERE id = 'M1-001'`);

      const tool = updatePlanStatusTool(db, statusManager);
      const result = await tool.handler({
        plan_id: 'M1-001',
        status: 'completed',
      });

      expect(result.success).toBe(true);

      // Verify milestone progress was updated
      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(100); // 1/1 = 100%
    });

    it('should reject invalid status transition: pending → completed', async () => {
      const tool = updatePlanStatusTool(db, statusManager);

      await expect(
        tool.handler({
          plan_id: 'M1-001',
          status: 'completed', // Invalid: must go through in_progress first
        })
      ).rejects.toThrow(/Invalid transition|Failed to update plan status/);

      // Verify status was NOT updated
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('pending');
    });

    it('should check dependencies before starting plan', async () => {
      // Create dependency plan M1-000
      db.exec(
        `INSERT INTO plans
         (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
         VALUES ('M1-000', 'Base Plan', 'M1', 'pending', 'Base', 0, 0, datetime('now'), datetime('now'))`
      );

      // Set M1-001 to depend on M1-000
      db.exec(`UPDATE plans SET depends_on_plan_id = 'M1-000' WHERE id = 'M1-001'`);

      const tool = updatePlanStatusTool(db, statusManager);

      // Try to start M1-001 while M1-000 is pending
      await expect(
        tool.handler({
          plan_id: 'M1-001',
          status: 'in_progress',
        })
      ).rejects.toThrow(/Blocked by plan|Failed to update plan status/);

      // Complete M1-000
      db.exec(`UPDATE plans SET status = 'completed' WHERE id = 'M1-000'`);

      // Now M1-001 should be able to start
      const result = await tool.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
      });
      expect(result.success).toBe(true);
    });

    it('should accept optional reason parameter', async () => {
      const tool = updatePlanStatusTool(db, statusManager);
      const result = await tool.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
        reason: 'Starting implementation',
      });

      expect(result.success).toBe(true);
    });

    it('should throw error if plan not found', async () => {
      const tool = updatePlanStatusTool(db, statusManager);

      await expect(
        tool.handler({
          plan_id: 'M1-999', // Non-existent
          status: 'in_progress',
        })
      ).rejects.toThrow('Plan M1-999 not found');
    });
  });

  describe('link-plan-to-milestone', () => {
    beforeEach(() => {
      // Create a test plan in M1
      db.exec(
        `INSERT INTO plans
         (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
         VALUES ('M1-001', 'Test Plan', 'M1', 'pending', 'Test', 1, 0, datetime('now'), datetime('now'))`
      );

      // Update M1 total_plans
      db.exec(`UPDATE milestones SET total_plans = 1 WHERE milestone = 'M1'`);
    });

    it('should move plan to different milestone', async () => {
      const tool = linkPlanToMilestoneTool(db);
      const result = await tool.handler({
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      expect(result).toMatchObject({
        success: true,
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      // Verify plan's milestone was updated
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.milestone).toBe('M2');

      // Verify M1 total_plans was decremented
      const m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.total_plans).toBe(0);

      // Verify M2 total_plans was incremented
      const m2 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M2']);
      expect(m2?.total_plans).toBe(1);
    });

    it('should recalculate progress for both milestones', async () => {
      // Create another plan in M1 and complete it
      db.exec(
        `INSERT INTO plans
         (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
         VALUES ('M1-002', 'Completed Plan', 'M1', 'completed', 'Test', 1, 100, datetime('now'), datetime('now'))`
      );
      db.exec(`UPDATE milestones SET total_plans = 2, completed_plans = 1, progress_percentage = 50 WHERE milestone = 'M1'`);

      const tool = linkPlanToMilestoneTool(db);
      await tool.handler({
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      // M1 should now have 100% progress (1 completed out of 1 total)
      const m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.progress_percentage).toBe(100);

      // M2 should have 0% progress (0 completed out of 1 total)
      const m2 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M2']);
      expect(m2?.progress_percentage).toBe(0);
    });

    it('should handle moving completed plan', async () => {
      // Complete the plan
      db.exec(`UPDATE plans SET status = 'completed', progress_percentage = 100 WHERE id = 'M1-001'`);
      db.exec(`UPDATE milestones SET completed_plans = 1, progress_percentage = 100 WHERE milestone = 'M1'`);

      const tool = linkPlanToMilestoneTool(db);
      await tool.handler({
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      // M1 should have 0 completed plans
      const m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.completed_plans).toBe(0);

      // M2 should have 1 completed plan
      const m2 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M2']);
      expect(m2?.completed_plans).toBe(1);
      expect(m2?.progress_percentage).toBe(100); // 1/1 = 100%
    });

    it('should throw error if plan not found', async () => {
      const tool = linkPlanToMilestoneTool(db);

      await expect(
        tool.handler({
          plan_id: 'M1-999', // Non-existent
          milestone: 'M2',
        })
      ).rejects.toThrow('Plan M1-999 not found');
    });

    it('should allow linking to same milestone (no-op)', async () => {
      const tool = linkPlanToMilestoneTool(db);
      const result = await tool.handler({
        plan_id: 'M1-001',
        milestone: 'M1', // Same milestone
      });

      expect(result.success).toBe(true);

      // Milestone counters should remain the same
      const m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.total_plans).toBe(1);
    });
  });

  describe('Integration: Complete plan lifecycle', () => {
    it('should handle complete plan lifecycle', async () => {
      // 1. Create plan
      const createTool = createPlanTool(db);
      await createTool.handler({
        plan_id: 'M1-001',
        title: 'Complete Lifecycle Plan',
        milestone: 'M1',
        goal: 'Test complete lifecycle',
        priority: 1,
      });

      // 2. Start plan
      const updateTool = updatePlanStatusTool(db, statusManager);
      await updateTool.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
      });

      // 3. Complete plan
      await updateTool.handler({
        plan_id: 'M1-001',
        status: 'completed',
      });

      // Verify final state
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('completed');

      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(100);
    });

    it('should handle plan cancellation', async () => {
      // Create and start plan
      const createTool = createPlanTool(db);
      await createTool.handler({
        plan_id: 'M1-001',
        title: 'Cancelled Plan',
        milestone: 'M1',
      });

      const updateTool = updatePlanStatusTool(db, statusManager);
      await updateTool.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
      });

      // Cancel plan
      await updateTool.handler({
        plan_id: 'M1-001',
        status: 'cancelled',
        reason: 'Requirements changed',
      });

      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('cancelled');
    });
  });
});
