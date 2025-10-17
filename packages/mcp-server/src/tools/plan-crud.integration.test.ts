/**
 * Plan CRUD Tools - Integration Tests
 * Tests complete workflows involving multiple tools
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkflowDatabase } from '../db/index.js';
import { StatusManager } from '../core/status-manager.js';
import { createMvpTool, addFunctionalityTool } from './mvp-milestone.js';
import { createPlanTool, updatePlanStatusTool, linkPlanToMilestoneTool } from './plan-crud.js';
import type { Plan, Milestone, MilestoneFunctionality } from '@workflow-mcp/shared-types';

describe('Plan CRUD - Integration Tests', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    statusManager = new StatusManager(db);
  });

  describe('Workflow: Create MVP → Add Functionality → Create Plan from Functionality', () => {
    it('should create plan from functionality with auto-linking', async () => {
      // 1. Create MVP with milestones
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'workflow-mcp MVP',
        description: 'Project management MCP',
        milestones: [
          {
            milestone: 'M1',
            title: '基础设施',
            description: 'Infrastructure setup',
            target_date: '2025-11-01',
            functionalities: [
              { title: 'Setup Monorepo', description: 'Initialize monorepo structure' },
              { title: 'Database Schema', description: 'Design and implement schema' },
            ],
          },
          {
            milestone: 'M2',
            title: '核心功能',
            description: 'Core features',
            target_date: '2025-12-01',
            functionalities: [
              { title: 'Implement MCP Tools', description: 'Create CRUD tools' },
            ],
          },
        ],
      });

      // 2. Verify functionalities were created
      const functionalities = db.query<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities ORDER BY milestone, sequence'
      );
      expect(functionalities).toHaveLength(3);
      expect(functionalities[0].id).toBe('M1-F001');
      expect(functionalities[0].plan_id).toBeNull();

      // 3. Create plan from functionality M1-F001
      const createPlan = createPlanTool(db);
      const planResult = await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Setup Monorepo',
        milestone: 'M1',
        goal: 'Initialize pnpm workspace with 3 packages',
        priority: 0,
        functionality_id: 'M1-F001',
      });

      expect(planResult.success).toBe(true);
      expect(planResult.linked_functionality).toBe('M1-F001');

      // 4. Verify functionality was linked to plan
      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func?.plan_id).toBe('M1-001');

      // 5. Verify milestone total_plans was incremented
      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.total_plans).toBe(1);
    });

    it('should track multiple plans created from functionalities', async () => {
      // 1. Create MVP
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'workflow-mcp MVP',
        milestones: [
          {
            milestone: 'M1',
            title: '基础设施',
            functionalities: [
              { title: 'Monorepo' },
              { title: 'Database' },
              { title: 'MCP Server' },
            ],
          },
        ],
      });

      // 2. Create plans from all functionalities
      const createPlan = createPlanTool(db);

      await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Monorepo Setup',
        milestone: 'M1',
        functionality_id: 'M1-F001',
      });

      await createPlan.handler({
        plan_id: 'M1-002',
        title: 'Database Schema',
        milestone: 'M1',
        functionality_id: 'M1-F002',
      });

      await createPlan.handler({
        plan_id: 'M1-003',
        title: 'MCP Server Framework',
        milestone: 'M1',
        functionality_id: 'M1-F003',
      });

      // 3. Verify all functionalities are linked
      const unlinkedFuncs = db.query<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE milestone = ? AND plan_id IS NULL',
        ['M1']
      );
      expect(unlinkedFuncs).toHaveLength(0);

      // 4. Verify milestone totals
      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.total_plans).toBe(3);
      expect(milestone?.completed_plans).toBe(0);
      expect(milestone?.progress_percentage).toBe(0);
    });
  });

  describe('Workflow: Plan Status Transitions with Milestone Progress Updates', () => {
    beforeEach(async () => {
      // Setup MVP with 3 plans
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test Milestone',
            functionalities: [],
          },
        ],
      });

      const createPlan = createPlanTool(db);
      await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Plan 1',
        milestone: 'M1',
      });
      await createPlan.handler({
        plan_id: 'M1-002',
        title: 'Plan 2',
        milestone: 'M1',
      });
      await createPlan.handler({
        plan_id: 'M1-003',
        title: 'Plan 3',
        milestone: 'M1',
      });
    });

    it('should update milestone progress as plans are completed', async () => {
      const updateStatus = updatePlanStatusTool(db, statusManager);

      // Initially 0%
      let milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.progress_percentage).toBe(0);

      // Complete first plan: 33%
      await updateStatus.handler({ plan_id: 'M1-001', status: 'in_progress' });
      await updateStatus.handler({ plan_id: 'M1-001', status: 'completed' });

      milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(33); // 1/3 ≈ 33%

      // Complete second plan: 67%
      await updateStatus.handler({ plan_id: 'M1-002', status: 'in_progress' });
      await updateStatus.handler({ plan_id: 'M1-002', status: 'completed' });

      milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone?.completed_plans).toBe(2);
      expect(milestone?.progress_percentage).toBe(67); // 2/3 ≈ 67%

      // Complete third plan: 100%
      await updateStatus.handler({ plan_id: 'M1-003', status: 'in_progress' });
      await updateStatus.handler({ plan_id: 'M1-003', status: 'completed' });

      milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone?.completed_plans).toBe(3);
      expect(milestone?.progress_percentage).toBe(100); // 3/3 = 100%
    });

    it('should enforce status transition rules via StatusManager', async () => {
      const updateStatus = updatePlanStatusTool(db, statusManager);

      // Invalid: pending → completed (must go through in_progress)
      await expect(
        updateStatus.handler({ plan_id: 'M1-001', status: 'completed' })
      ).rejects.toThrow();

      // Valid: pending → in_progress → completed
      await updateStatus.handler({ plan_id: 'M1-001', status: 'in_progress' });
      await updateStatus.handler({ plan_id: 'M1-001', status: 'completed' });

      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('completed');

      // Invalid: completed → cancelled (terminal state)
      await expect(
        updateStatus.handler({ plan_id: 'M1-001', status: 'cancelled' })
      ).rejects.toThrow();
    });

    it('should handle plan pause and resume', async () => {
      const updateStatus = updatePlanStatusTool(db, statusManager);

      // Start plan
      await updateStatus.handler({ plan_id: 'M1-001', status: 'in_progress' });

      // Pause plan
      await updateStatus.handler({
        plan_id: 'M1-001',
        status: 'paused',
        reason: 'Blocked by external dependency',
      });

      let plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('paused');

      // Resume plan
      await updateStatus.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
        reason: 'Dependency resolved',
      });

      plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('in_progress');

      // Complete plan
      await updateStatus.handler({ plan_id: 'M1-001', status: 'completed' });

      plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('completed');
    });
  });

  describe('Workflow: Plan Dependencies', () => {
    beforeEach(async () => {
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test Milestone',
            functionalities: [],
          },
        ],
      });

      const createPlan = createPlanTool(db);
      await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Base Plan',
        milestone: 'M1',
        priority: 0,
      });
      await createPlan.handler({
        plan_id: 'M1-002',
        title: 'Dependent Plan',
        milestone: 'M1',
        priority: 1,
      });

      // Set dependency
      db.exec(
        `UPDATE plans SET depends_on_plan_id = 'M1-001' WHERE id = 'M1-002'`
      );
    });

    it('should block dependent plan until dependency is completed', async () => {
      const updateStatus = updatePlanStatusTool(db, statusManager);

      // Try to start M1-002 while M1-001 is pending
      await expect(
        updateStatus.handler({ plan_id: 'M1-002', status: 'in_progress' })
      ).rejects.toThrow(/Blocked by plan/);

      // Start M1-001
      await updateStatus.handler({ plan_id: 'M1-001', status: 'in_progress' });

      // M1-002 still blocked
      await expect(
        updateStatus.handler({ plan_id: 'M1-002', status: 'in_progress' })
      ).rejects.toThrow(/Blocked by plan/);

      // Complete M1-001
      await updateStatus.handler({ plan_id: 'M1-001', status: 'completed' });

      // Now M1-002 can start
      const result = await updateStatus.handler({
        plan_id: 'M1-002',
        status: 'in_progress',
      });
      expect(result.success).toBe(true);

      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-002']);
      expect(plan?.status).toBe('in_progress');
    });
  });

  describe('Workflow: Move Plan Between Milestones', () => {
    beforeEach(async () => {
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Milestone 1',
            functionalities: [{ title: 'Func 1' }],
          },
          {
            milestone: 'M2',
            title: 'Milestone 2',
            functionalities: [{ title: 'Func 2' }],
          },
        ],
      });

      const createPlan = createPlanTool(db);
      await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Plan in M1',
        milestone: 'M1',
        functionality_id: 'M1-F001',
      });
      await createPlan.handler({
        plan_id: 'M1-002',
        title: 'Another Plan in M1',
        milestone: 'M1',
      });
    });

    it('should correctly update both milestone progress when moving plan', async () => {
      const updateStatus = updatePlanStatusTool(db, statusManager);
      const linkPlan = linkPlanToMilestoneTool(db);

      // Complete M1-001
      await updateStatus.handler({ plan_id: 'M1-001', status: 'in_progress' });
      await updateStatus.handler({ plan_id: 'M1-001', status: 'completed' });

      // M1: 50% (1/2 completed)
      let m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.progress_percentage).toBe(50);

      // M2: 0% (0/0)
      let m2 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M2']);
      expect(m2?.progress_percentage).toBe(0);

      // Move M1-001 to M2
      await linkPlan.handler({
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      // M1: 0% (0/1 completed)
      m1 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(m1?.total_plans).toBe(1);
      expect(m1?.completed_plans).toBe(0);
      expect(m1?.progress_percentage).toBe(0);

      // M2: 100% (1/1 completed)
      m2 = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M2']);
      expect(m2?.total_plans).toBe(1);
      expect(m2?.completed_plans).toBe(1);
      expect(m2?.progress_percentage).toBe(100);
    });

    it('should preserve plan-functionality link when moving milestone', async () => {
      const linkPlan = linkPlanToMilestoneTool(db);

      // Move M1-001 to M2
      await linkPlan.handler({
        plan_id: 'M1-001',
        milestone: 'M2',
      });

      // Verify plan moved
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.milestone).toBe('M2');

      // Verify functionality link preserved (even though functionality is in M1)
      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func?.plan_id).toBe('M1-001');
      expect(func?.milestone).toBe('M1'); // Functionality still in M1
    });
  });

  describe('Workflow: Complete Plan Lifecycle with StatusManager Integration', () => {
    it('should demonstrate full plan lifecycle from creation to completion', async () => {
      // 1. Phase 0: Create MVP with functionalities
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'workflow-mcp MVP',
        milestones: [
          {
            milestone: 'M1',
            title: '基础设施',
            target_date: '2025-11-01',
            functionalities: [
              { title: 'Monorepo Setup', description: 'pnpm workspace' },
            ],
          },
        ],
      });

      // 2. Phase 1: Create plan from functionality
      const createPlan = createPlanTool(db);
      const planResult = await createPlan.handler({
        plan_id: 'M1-001',
        title: 'Setup Monorepo',
        milestone: 'M1',
        goal: 'Initialize pnpm workspace with packages',
        priority: 0,
        functionality_id: 'M1-F001',
      });
      expect(planResult.linked_functionality).toBe('M1-F001');

      // 3. Phase 2: Start plan (StatusManager validates transition)
      const updateStatus = updatePlanStatusTool(db, statusManager);
      let result = await updateStatus.handler({
        plan_id: 'M1-001',
        status: 'in_progress',
      });
      expect(result.success).toBe(true);

      let plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('in_progress');

      // 4. Phase 3: Complete plan (triggers milestone progress update)
      result = await updateStatus.handler({
        plan_id: 'M1-001',
        status: 'completed',
      });
      expect(result.cascaded_updates).toContainEqual({
        type: 'milestone_progress',
        target: 'M1',
      });

      plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
      expect(plan?.status).toBe('completed');

      // 5. Verify milestone reached 100%
      const milestone = db.get<Milestone>(
        'SELECT * FROM milestones WHERE milestone = ?',
        ['M1']
      );
      expect(milestone?.completed_plans).toBe(1);
      expect(milestone?.total_plans).toBe(1);
      expect(milestone?.progress_percentage).toBe(100);
    });
  });
});
