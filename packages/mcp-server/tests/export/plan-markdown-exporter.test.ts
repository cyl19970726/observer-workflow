/**
 * Unit tests for PlanMarkdownExporter
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase } from '../../src/db/index.js';
import { StatusManager } from '../../src/core/status-manager.js';
import { PlanMarkdownExporter } from '../../src/export/plan-markdown-exporter.js';
import fs from 'fs';
import path from 'path';

describe('PlanMarkdownExporter', () => {
  let db: WorkflowDatabase;
  let statusManager: StatusManager;
  let exporter: PlanMarkdownExporter;
  const exportDir = path.join(process.cwd(), '.agent-context', 'plan');

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    statusManager = new StatusManager(db);
    exporter = new PlanMarkdownExporter(db);

    // Clean up export directory
    if (fs.existsSync(exportDir)) {
      fs.rmSync(exportDir, { recursive: true });
    }

    // Create test data
    db.exec('INSERT INTO mvps (id, title, description) VALUES (?, ?, ?)', [
      'mvp-1',
      'Test MVP',
      'Test Description',
    ]);

    db.exec(
      'INSERT INTO milestones (milestone, mvp_id, title, description, target_date) VALUES (?, ?, ?, ?, ?)',
      ['M1', 'mvp-1', 'Milestone 1', 'Test milestone', '2025-12-01']
    );

    db.exec(
      'INSERT INTO milestones (milestone, mvp_id, title, description, target_date) VALUES (?, ?, ?, ?, ?)',
      ['M2', 'mvp-1', 'Milestone 2', 'Test milestone 2', '2025-12-15']
    );

    db.exec(
      `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['M1-001', 'Test Plan 1', 'M1', 'in_progress', 'Test goal 1', 0, 50]
    );

    db.exec(
      `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['M1-002', 'Test Plan 2', 'M1', 'completed', 'Test goal 2', 1, 100]
    );

    db.exec(
      `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['M2-001', 'Test Plan 3', 'M2', 'pending', 'Test goal 3', 2, 0]
    );

    // Add some tasks
    db.exec(
      `INSERT INTO tasks (id, plan_id, title, description, status, sequence, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['T001', 'M1-001', 'Task 1', 'Description 1', 'completed', 1]
    );

    db.exec(
      `INSERT INTO tasks (id, plan_id, title, description, status, sequence, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['T002', 'M1-001', 'Task 2', 'Description 2', 'in_progress', 2]
    );
  });

  afterEach(() => {
    // Clean up export directory
    if (fs.existsSync(exportDir)) {
      fs.rmSync(exportDir, { recursive: true });
    }
    db.close();
  });

  describe('exportPlan', () => {
    it('should export a single plan to Markdown file', async () => {
      const filePath = await exporter.exportPlan('M1-001');

      // Verify file was created
      expect(fs.existsSync(filePath)).toBe(true);
      expect(filePath).toContain('.agent-context/plan/M1-001.md');

      // Verify file content
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('# M1-001: Test Plan 1');
      expect(content).toContain('里程碑：M1');
      expect(content).toContain('状态：🔄 in_progress');
      expect(content).toContain('进度：50%');
      expect(content).toContain('Test goal 1');
      expect(content).toContain('T001: Task 1');
      expect(content).toContain('T002: Task 2');
    });

    it('should create export directory if it does not exist', async () => {
      expect(fs.existsSync(exportDir)).toBe(false);

      await exporter.exportPlan('M1-001');

      expect(fs.existsSync(exportDir)).toBe(true);
    });

    it('should throw error if plan does not exist', async () => {
      await expect(exporter.exportPlan('M999-999')).rejects.toThrow();
    });

    it('should overwrite existing file', async () => {
      // Export once
      const filePath1 = await exporter.exportPlan('M1-001');
      const content1 = fs.readFileSync(filePath1, 'utf-8');

      // Update plan status
      db.exec('UPDATE plans SET status = ? WHERE id = ?', ['completed', 'M1-001']);

      // Export again
      const filePath2 = await exporter.exportPlan('M1-001');
      const content2 = fs.readFileSync(filePath2, 'utf-8');

      // Same file path
      expect(filePath1).toBe(filePath2);

      // Different content (status changed)
      expect(content1).toContain('状态：🔄 in_progress');
      expect(content2).toContain('状态：✅ completed');
    });
  });

  describe('exportPlans', () => {
    it('should export multiple plans by milestone', async () => {
      const exportedFiles = await exporter.exportPlans({ milestone: 'M1' });

      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('M1-001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('M1-002.md'))).toBe(true);

      // Verify all files exist
      for (const file of exportedFiles) {
        expect(fs.existsSync(file)).toBe(true);
      }
    });

    it('should export multiple plans by status', async () => {
      const exportedFiles = await exporter.exportPlans({ status: 'completed' });

      expect(exportedFiles.length).toBe(1);
      expect(exportedFiles[0]).toContain('M1-002.md');
    });

    it('should export multiple plans by milestone and status', async () => {
      const exportedFiles = await exporter.exportPlans({
        milestone: 'M1',
        status: 'in_progress',
      });

      expect(exportedFiles.length).toBe(1);
      expect(exportedFiles[0]).toContain('M1-001.md');
    });

    it('should export multiple plans by plan_ids', async () => {
      const exportedFiles = await exporter.exportPlans({
        plan_ids: ['M1-001', 'M2-001'],
      });

      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('M1-001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('M2-001.md'))).toBe(true);
    });

    it('should return empty array if no plans match filter', async () => {
      const exportedFiles = await exporter.exportPlans({ milestone: 'M4' });

      expect(exportedFiles.length).toBe(0);
    });

    it('should export all plans if no filter is provided', async () => {
      const exportedFiles = await exporter.exportPlans({});

      expect(exportedFiles.length).toBe(3);
    });

    it('should continue exporting even if one plan fails', async () => {
      // Delete one plan from database but try to export it
      db.exec('DELETE FROM plans WHERE id = ?', ['M1-002']);

      const exportedFiles = await exporter.exportPlans({
        plan_ids: ['M1-001', 'M1-002', 'M2-001'],
      });

      // Should export 2 out of 3 plans (M1-002 will fail)
      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('M1-001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('M2-001.md'))).toBe(true);
    });
  });

  describe('export directory structure', () => {
    it('should export to .agent-context/plan/ directory', async () => {
      const filePath = await exporter.exportPlan('M1-001');

      expect(filePath).toContain(path.join('.agent-context', 'plan'));
    });

    it('should use plan ID as filename', async () => {
      const filePath = await exporter.exportPlan('M1-001');

      expect(path.basename(filePath)).toBe('M1-001.md');
    });
  });
});
