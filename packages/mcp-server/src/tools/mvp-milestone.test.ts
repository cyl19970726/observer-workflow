/**
 * Unit tests for MVP & Milestone Management Tools
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type WorkflowDatabase } from '../db/index.js';
import {
  createMvpTool,
  createMilestoneTool,
  updateMilestoneTool,
  addFunctionalityTool,
  updateFunctionalityTool,
  linkFunctionalityToPlanTool,
  listFunctionalitiesTool,
} from './mvp-milestone.js';
import type { Mvp, Milestone, MilestoneFunctionality } from '@workflow-mcp/shared-types';

describe('MVP & Milestone Management Tools', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    // Create fresh in-memory database for each test
    db = createDatabase(':memory:');
  });

  describe('create-mvp', () => {
    it('should create MVP with milestones and functionalities', async () => {
      const tool = createMvpTool(db);
      const result = await tool.handler({
        title: 'Test MVP',
        description: 'Test Description',
        milestones: [
          {
            milestone: 'M1',
            title: '基础设施',
            description: 'Infrastructure setup',
            target_date: '2025-11-15',
            functionalities: [
              { title: 'Monorepo 搭建', description: 'Setup monorepo', sequence: 1 },
              { title: '数据库设计', sequence: 2 },
            ],
          },
          {
            milestone: 'M2',
            title: '核心功能',
            functionalities: [
              { title: 'MVP & Milestone 管理工具' },
            ],
          },
        ],
      });

      // Verify result
      expect(result).toMatchObject({
        success: true,
        milestones_created: 2,
        functionalities_created: 3,
      });
      expect((result as any).mvp_id).toMatch(/^mvp-\d+$/);

      // Verify database state
      const mvp = db.get<Mvp>('SELECT * FROM mvps LIMIT 1');
      expect(mvp).toBeDefined();
      expect(mvp!.title).toBe('Test MVP');
      expect(mvp!.description).toBe('Test Description');

      const milestones = db.query<Milestone>('SELECT * FROM milestones ORDER BY milestone');
      expect(milestones).toHaveLength(2);
      expect(milestones[0].milestone).toBe('M1');
      expect(milestones[0].title).toBe('基础设施');
      expect(milestones[0].target_date).toBe('2025-11-15');
      expect(milestones[1].milestone).toBe('M2');

      const functionalities = db.query<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities ORDER BY milestone, sequence'
      );
      expect(functionalities).toHaveLength(3);
      expect(functionalities[0].id).toBe('M1-F001');
      expect(functionalities[0].title).toBe('Monorepo 搭建');
      expect(functionalities[0].plan_id).toBeNull();
      expect(functionalities[1].id).toBe('M1-F002');
      expect(functionalities[2].id).toBe('M2-F001');
    });

    it('should use transaction and rollback on error', async () => {
      const tool = createMvpTool(db);

      // First, create a valid MVP
      await tool.handler({
        title: 'Valid MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [{ title: 'Test Func' }],
          },
        ],
      });

      // Try to create another MVP with invalid data (should fail due to validation)
      await expect(
        tool.handler({
          title: '', // Invalid: empty title
          milestones: [],
        })
      ).rejects.toThrow();

      // Verify only one MVP exists
      const mvps = db.query<Mvp>('SELECT * FROM mvps');
      expect(mvps).toHaveLength(1);
      expect(mvps[0].title).toBe('Valid MVP');
    });

    it('should auto-generate functionality IDs with zero-padding', async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: Array.from({ length: 12 }, (_, i) => ({
              title: `Func ${i + 1}`,
            })),
          },
        ],
      });

      const functionalities = db.query<MilestoneFunctionality>(
        'SELECT id FROM milestone_functionalities ORDER BY sequence'
      );
      expect(functionalities).toHaveLength(12);
      expect(functionalities[0].id).toBe('M1-F001');
      expect(functionalities[8].id).toBe('M1-F009');
      expect(functionalities[9].id).toBe('M1-F010');
      expect(functionalities[11].id).toBe('M1-F012');
    });
  });

  describe('create-milestone', () => {
    beforeEach(async () => {
      // Create MVP first
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [],
      });
    });

    it('should create a single milestone', async () => {
      const tool = createMilestoneTool(db);
      const result = await tool.handler({
        milestone: 'M3',
        title: '扩展功能',
        description: 'Advanced features',
        target_date: '2026-01-01',
      });

      expect(result).toMatchObject({
        success: true,
        milestone: 'M3',
      });

      const milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M3']);
      expect(milestone).toBeDefined();
      expect(milestone!.title).toBe('扩展功能');
      expect(milestone!.description).toBe('Advanced features');
      expect(milestone!.target_date).toBe('2026-01-01');
    });

    it('should fail if no MVP exists', async () => {
      // Create fresh database without MVP
      const freshDb = createDatabase(':memory:');
      const tool = createMilestoneTool(freshDb);

      await expect(
        tool.handler({
          milestone: 'M1',
          title: 'Test',
        })
      ).rejects.toThrow('No MVP found');
    });
  });

  describe('update-milestone', () => {
    beforeEach(async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Old Title',
            functionalities: [],
          },
        ],
      });
    });

    it('should update milestone title', async () => {
      const tool = updateMilestoneTool(db);
      const result = await tool.handler({
        milestone: 'M1',
        title: 'New Title',
      });

      expect(result).toMatchObject({
        success: true,
        milestone: 'M1',
      });

      const milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone!.title).toBe('New Title');
    });

    it('should update milestone description and target_date', async () => {
      const tool = updateMilestoneTool(db);
      await tool.handler({
        milestone: 'M1',
        description: 'New Description',
        target_date: '2025-12-31',
      });

      const milestone = db.get<Milestone>('SELECT * FROM milestones WHERE milestone = ?', ['M1']);
      expect(milestone!.description).toBe('New Description');
      expect(milestone!.target_date).toBe('2025-12-31');
    });

    it('should fail if no fields to update', async () => {
      const tool = updateMilestoneTool(db);
      await expect(
        tool.handler({
          milestone: 'M1',
        })
      ).rejects.toThrow('No fields to update');
    });
  });

  describe('add-functionality', () => {
    beforeEach(async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [
              { title: 'Existing Func 1' },
              { title: 'Existing Func 2' },
            ],
          },
        ],
      });
    });

    it('should add functionality to milestone', async () => {
      const tool = addFunctionalityTool(db);
      const result = await tool.handler({
        milestone: 'M1',
        title: 'New Functionality',
        description: 'New Description',
        sequence: 10,
      });

      expect(result).toMatchObject({
        success: true,
        functionality_id: 'M1-F003', // Next ID after M1-F001, M1-F002
        milestone: 'M1',
      });

      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F003']
      );
      expect(func).toBeDefined();
      expect(func!.title).toBe('New Functionality');
      expect(func!.description).toBe('New Description');
      expect(func!.sequence).toBe(10);
    });

    it('should auto-assign sequence if not provided', async () => {
      const tool = addFunctionalityTool(db);
      await tool.handler({
        milestone: 'M1',
        title: 'Auto Sequence Func',
      });

      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F003']
      );
      expect(func!.sequence).toBe(3); // Auto-assigned based on count
    });
  });

  describe('update-functionality', () => {
    beforeEach(async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [{ title: 'Old Title' }],
          },
        ],
      });
    });

    it('should update functionality title', async () => {
      const tool = updateFunctionalityTool(db);
      const result = await tool.handler({
        functionality_id: 'M1-F001',
        title: 'New Title',
      });

      expect(result).toMatchObject({
        success: true,
        functionality_id: 'M1-F001',
      });

      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func!.title).toBe('New Title');
    });

    it('should update functionality description and sequence', async () => {
      const tool = updateFunctionalityTool(db);
      await tool.handler({
        functionality_id: 'M1-F001',
        description: 'New Description',
        sequence: 99,
      });

      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func!.description).toBe('New Description');
      expect(func!.sequence).toBe(99);
    });

    it('should fail if functionality not found', async () => {
      const tool = updateFunctionalityTool(db);
      await expect(
        tool.handler({
          functionality_id: 'M1-F999',
          title: 'New Title',
        })
      ).rejects.toThrow('Functionality M1-F999 not found');
    });

    it('should fail if no fields to update', async () => {
      const tool = updateFunctionalityTool(db);
      await expect(
        tool.handler({
          functionality_id: 'M1-F001',
        })
      ).rejects.toThrow('No fields to update');
    });
  });

  describe('link-functionality-to-plan', () => {
    beforeEach(async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [{ title: 'Test Func' }],
          },
        ],
      });

      // Create a plan (simplified - normally would use create-plan tool)
      db.exec(
        `INSERT INTO plans (id, title, milestone, status, priority, progress_percentage, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['M1-001', 'Test Plan', 'M1', 'pending', 3, 0, new Date().toISOString(), new Date().toISOString()]
      );
    });

    it('should link functionality to plan', async () => {
      const tool = linkFunctionalityToPlanTool(db);
      const result = await tool.handler({
        functionality_id: 'M1-F001',
        plan_id: 'M1-001',
      });

      expect(result).toMatchObject({
        success: true,
        functionality_id: 'M1-F001',
        plan_id: 'M1-001',
      });

      const func = db.get<MilestoneFunctionality>(
        'SELECT * FROM milestone_functionalities WHERE id = ?',
        ['M1-F001']
      );
      expect(func!.plan_id).toBe('M1-001');
    });

    it('should fail if functionality not found', async () => {
      const tool = linkFunctionalityToPlanTool(db);
      await expect(
        tool.handler({
          functionality_id: 'M1-F999',
          plan_id: 'M1-001',
        })
      ).rejects.toThrow('Functionality M1-F999 not found');
    });
  });

  describe('list-functionalities', () => {
    beforeEach(async () => {
      const tool = createMvpTool(db);
      await tool.handler({
        title: 'Test MVP',
        milestones: [
          {
            milestone: 'M1',
            title: 'Test',
            functionalities: [
              { title: 'Func 1' },
              { title: 'Func 2' },
              { title: 'Func 3' },
            ],
          },
        ],
      });

      // Create plan and link one functionality
      db.exec(
        `INSERT INTO plans (id, title, milestone, status, priority, progress_percentage, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['M1-001', 'Test Plan', 'M1', 'in_progress', 3, 50, new Date().toISOString(), new Date().toISOString()]
      );

      db.exec(
        'UPDATE milestone_functionalities SET plan_id = ? WHERE id = ?',
        ['M1-001', 'M1-F001']
      );
    });

    it('should list all functionalities for milestone', async () => {
      const tool = listFunctionalitiesTool(db);
      const result = await tool.handler({
        milestone: 'M1',
      });

      expect((result as any).functionalities).toHaveLength(3);
      expect((result as any).summary).toContain('找到 3 个功能');
      expect((result as any).summary).toContain('1 个已创建计划');
      expect((result as any).summary).toContain('2 个待规划');
    });

    it('should filter functionalities with plan (has_plan: true)', async () => {
      const tool = listFunctionalitiesTool(db);
      const result = await tool.handler({
        milestone: 'M1',
        has_plan: true,
      });

      expect((result as any).functionalities).toHaveLength(1);
      expect((result as any).functionalities[0].id).toBe('M1-F001');
      expect((result as any).functionalities[0].plan_id).toBe('M1-001');
      expect((result as any).functionalities[0].plan_status).toBe('in_progress');
    });

    it('should filter functionalities without plan (has_plan: false)', async () => {
      const tool = listFunctionalitiesTool(db);
      const result = await tool.handler({
        milestone: 'M1',
        has_plan: false,
      });

      expect((result as any).functionalities).toHaveLength(2);
      expect((result as any).functionalities[0].id).toBe('M1-F002');
      expect((result as any).functionalities[1].id).toBe('M1-F003');
      expect((result as any).functionalities[0].plan_id).toBeNull();
    });
  });

  describe('input validation', () => {
    it('should validate milestone enum', async () => {
      const tool = createMilestoneTool(db);

      // Setup: create MVP first
      const mvpTool = createMvpTool(db);
      await mvpTool.handler({
        title: 'Test MVP',
        milestones: [],
      });

      await expect(
        tool.handler({
          milestone: 'M5', // Invalid
          title: 'Test',
        })
      ).rejects.toThrow();
    });

    it('should validate functionality_id format', async () => {
      const tool = updateFunctionalityTool(db);

      await expect(
        tool.handler({
          functionality_id: 'invalid-id',
          title: 'Test',
        })
      ).rejects.toThrow('Invalid functionality ID format');
    });

    it('should validate required fields', async () => {
      const tool = createMvpTool(db);

      await expect(
        tool.handler({
          title: '', // Invalid: empty
          milestones: [],
        })
      ).rejects.toThrow();
    });
  });
});
