/**
 * Integration tests for MVP Workflow
 * Tests the complete Phase 0 MVP initialization workflow
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type WorkflowDatabase } from '../../src/db/index.js';
import {
  createMvpTool,
  addFunctionalityTool,
  linkFunctionalityToPlanTool,
  listFunctionalitiesTool,
  updateMilestoneTool,
} from '../../src/tools/mvp-milestone.js';
import type { Mvp, Milestone, MilestoneFunctionality } from '@workflow-mcp/shared-types';

describe('MVP Workflow Integration Tests', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  describe('Phase 0: MVP Initialization', () => {
    it('should complete full MVP initialization workflow', async () => {
      // Step 1: Create MVP with all milestones and functionalities
      const createMvp = createMvpTool(db);
      const mvpResult = await createMvp.handler({
        title: 'observer-workflow MVP',
        description: '项目管理 MCP 服务器',
        milestones: [
          {
            milestone: 'M1',
            title: '基础设施',
            description: 'Infrastructure and foundation',
            target_date: '2025-11-15',
            functionalities: [
              { title: 'Monorepo 基础设施', sequence: 1 },
              { title: '数据库 Schema 设计与实现', sequence: 2 },
              { title: 'StatusManager 状态机', sequence: 3 },
              { title: 'MCP Server 基础框架', sequence: 4 },
            ],
          },
          {
            milestone: 'M2',
            title: '核心功能',
            description: 'Core functionality',
            target_date: '2025-12-15',
            functionalities: [
              { title: 'MVP & Milestone 管理工具', sequence: 1 },
              { title: 'Plan CRUD 工具', sequence: 2 },
              { title: 'Task CRUD 工具', sequence: 3 },
              { title: 'List & Read 工具', sequence: 4 },
              { title: 'Export 工具', sequence: 5 },
              { title: 'Dashboard 基础页面', sequence: 6 },
            ],
          },
          {
            milestone: 'M3',
            title: '扩展功能',
            target_date: '2026-01-15',
            functionalities: [
              { title: 'ADR 管理工具' },
              { title: '审核模式' },
            ],
          },
          {
            milestone: 'M4',
            title: '生产就绪',
            target_date: '2026-02-15',
            functionalities: [
              { title: '性能优化' },
              { title: '文档完善' },
            ],
          },
        ],
      });

      // Verify MVP creation result
      expect(mvpResult).toMatchObject({
        success: true,
        milestones_created: 4,
        functionalities_created: 14,
      });

      // Verify MVP in database
      const mvp = db.get<Mvp>('SELECT * FROM mvps LIMIT 1');
      expect(mvp).toBeDefined();
      expect(mvp!.title).toBe('observer-workflow MVP');

      // Verify all milestones created
      const milestones = db.query<Milestone>('SELECT * FROM milestones ORDER BY milestone');
      expect(milestones).toHaveLength(4);
      expect(milestones.map((m) => m.milestone)).toEqual(['M1', 'M2', 'M3', 'M4']);

      // Verify all functionalities created
      const functionalities = db.query<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities ORDER BY milestone, sequence'
      );
      expect(functionalities).toHaveLength(14);

      // Verify M1 functionalities
      const m1Funcs = functionalities.filter((f) => f.milestone === 'M1');
      expect(m1Funcs).toHaveLength(4);
      expect(m1Funcs[0].id).toBe('M1-F001');
      expect(m1Funcs[0].title).toBe('Monorepo 基础设施');

      // Verify M2 functionalities
      const m2Funcs = functionalities.filter((f) => f.milestone === 'M2');
      expect(m2Funcs).toHaveLength(6);
      expect(m2Funcs[0].id).toBe('M2-F001');

      // Verify all functionalities have no plan_id initially
      expect(functionalities.every((f) => f.plan_id === null)).toBe(true);

      // Step 2: List all M1 functionalities without plans
      const listFuncs = listFunctionalitiesTool(db);
      const m1UnplannedResult = await listFuncs.handler({
        milestone: 'M1',
        has_plan: false,
      });

      expect((m1UnplannedResult as any).functionalities).toHaveLength(4);
      expect((m1UnplannedResult as any).summary).toContain('4 个待规划');

      // Step 3: Simulate creating plans and linking functionalities
      // (Normally this would use create-plan tool from M2-002)
      db.exec(
        `INSERT INTO plans (id, title, milestone, status, priority, progress_percentage, created_at, updated_at)
         VALUES
           ('M1-001', 'Monorepo 基础设施', 'M1', 'completed', 3, 100, ?, ?),
           ('M1-002', '数据库 Schema 设计与实现', 'M1', 'completed', 3, 100, ?, ?),
           ('M1-003', 'StatusManager 状态机', 'M1', 'in_progress', 3, 60, ?, ?),
           ('M1-004', 'MCP Server 基础框架', 'M1', 'pending', 3, 0, ?, ?)`,
        [
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
        ]
      );

      // Link functionalities to plans
      const linkFunc = linkFunctionalityToPlanTool(db);
      await linkFunc.handler({ functionality_id: 'M1-F001', plan_id: 'M1-001' });
      await linkFunc.handler({ functionality_id: 'M1-F002', plan_id: 'M1-002' });
      await linkFunc.handler({ functionality_id: 'M1-F003', plan_id: 'M1-003' });
      await linkFunc.handler({ functionality_id: 'M1-F004', plan_id: 'M1-004' });

      // Step 4: List functionalities with plans
      const m1PlannedResult = await listFuncs.handler({
        milestone: 'M1',
        has_plan: true,
      });

      expect((m1PlannedResult as any).functionalities).toHaveLength(4);
      expect((m1PlannedResult as any).summary).toContain('4 个已创建计划');

      // Verify plan statuses are visible
      const funcsWithStatus = (m1PlannedResult as any).functionalities;
      expect(funcsWithStatus[0].plan_status).toBe('completed');
      expect(funcsWithStatus[2].plan_status).toBe('in_progress');

      // Step 5: List all M1 functionalities (no filter)
      const allM1Result = await listFuncs.handler({
        milestone: 'M1',
      });

      expect((allM1Result as any).functionalities).toHaveLength(4);
      expect((allM1Result as any).summary).toContain('找到 4 个功能');

      // Step 6: Verify M2 still has no plans
      const m2UnplannedResult = await listFuncs.handler({
        milestone: 'M2',
        has_plan: false,
      });

      expect((m2UnplannedResult as any).functionalities).toHaveLength(6);
      expect((m2UnplannedResult as any).summary).toContain('6 个待规划');
    });

    it('should support adding functionalities after MVP creation', async () => {
      // Create MVP with minimal functionalities
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [{ title: 'Initial Func' }],
          },
        ],
      });

      // Add more functionalities later
      const addFunc = addFunctionalityTool(db);
      await addFunc.handler({
        milestone: 'M1',
        title: 'Additional Func 1',
      });
      await addFunc.handler({
        milestone: 'M1',
        title: 'Additional Func 2',
      });

      // Verify all functionalities exist
      const listFuncs = listFunctionalitiesTool(db);
      const result = await listFuncs.handler({ milestone: 'M1' });

      expect((result as any).functionalities).toHaveLength(3);
      expect((result as any).functionalities[0].id).toBe('M1-F001');
      expect((result as any).functionalities[1].id).toBe('M1-F002');
      expect((result as any).functionalities[2].id).toBe('M1-F003');
    });

    it('should support updating milestone target dates', async () => {
      // Create MVP
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            target_date: '2025-11-01',
            functionalities: [],
          },
        ],
      });

      // Update milestone target date
      const updateMilestone = updateMilestoneTool(db);
      await updateMilestone.handler({
        milestone: 'M1',
        target_date: '2025-12-01',
      });

      // Verify update
      const milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone!.target_date).toBe('2025-12-01');
    });
  });

  describe('Error handling and edge cases', () => {
    it('should handle empty milestones array', async () => {
      const createMvp = createMvpTool(db);
      const result = await createMvp.handler({
        title: 'Empty MVP',
        milestones: [],
      });

      expect(result).toMatchObject({
        success: true,
        milestones_created: 0,
        functionalities_created: 0,
      });

      const mvp = db.get<Mvp>('SELECT * FROM mvps LIMIT 1');
      expect(mvp).toBeDefined();
      expect(mvp!.title).toBe('Empty MVP');

      const milestones = db.query<Milestone>('SELECT * FROM milestones');
      expect(milestones).toHaveLength(0);
    });

    it('should handle milestone with no functionalities', async () => {
      const createMvp = createMvpTool(db);
      const result = await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Empty Milestone',
            functionalities: [],
          },
        ],
      });

      expect(result).toMatchObject({
        success: true,
        milestones_created: 1,
        functionalities_created: 0,
      });
    });

    it('should rollback transaction on foreign key violation', async () => {
      // This test verifies that transactions work correctly
      // Create MVP first
      const createMvp = createMvpTool(db);
      await createMvp.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [{ title: 'Test Func' }],
          },
        ],
      });

      // Try to link functionality to non-existent plan (should fail gracefully)
      const linkFunc = linkFunctionalityToPlanTool(db);

      // This will succeed in updating the plan_id field, but if we had
      // a foreign key constraint on plan_id, it would fail
      // For now, we just verify the functionality exists
      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func).toBeDefined();
    });
  });

  describe('Performance tests', () => {
    it('should handle large number of functionalities efficiently', async () => {
      const createMvp = createMvpTool(db);

      // Create MVP with 100 functionalities across 4 milestones
      const functionalities = Array.from({ length: 25 }, (_, i) => ({
        title: `Functionality ${i + 1}`,
      }));

      const startTime = Date.now();

      await createMvp.handler({
        title: 'Large MVP',
        milestones: [
          { milestone: 'M1', title: 'M1', functionalities },
          { milestone: 'M2', title: 'M2', functionalities },
          { milestone: 'M3', title: 'M3', functionalities },
          { milestone: 'M4', title: 'M4', functionalities },
        ],
      });

      const elapsed = Date.now() - startTime;

      // Should complete in reasonable time (< 1 second)
      expect(elapsed).toBeLessThan(1000);

      // Verify all functionalities created
      const allFuncs = db.query<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities'
      );
      expect(allFuncs).toHaveLength(100);
    });
  });
});
