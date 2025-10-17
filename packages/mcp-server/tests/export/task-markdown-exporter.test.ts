/**
 * Unit tests for TaskMarkdownExporter
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase } from '../../src/db/index.js';
import { TaskMarkdownExporter } from '../../src/export/task-markdown-exporter.js';
import fs from 'fs';
import path from 'path';

describe('TaskMarkdownExporter', () => {
  let db: WorkflowDatabase;
  let exporter: TaskMarkdownExporter;
  const exportDir = path.join(process.cwd(), '.agent-context', 'tasks');

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
    exporter = new TaskMarkdownExporter(db);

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
      `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['M1-001', 'Test Plan 1', 'M1', 'in_progress', 'Test goal 1', 0, 50]
    );

    db.exec(
      `INSERT INTO plans (id, title, milestone, status, goal, priority, progress_percentage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['M1-002', 'Test Plan 2', 'M1', 'completed', 'Test goal 2', 1, 100]
    );

    // Add tasks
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

    db.exec(
      `INSERT INTO tasks (id, plan_id, title, description, status, sequence, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['T003', 'M1-001', 'Task 3', 'Description 3', 'blocked', 3]
    );

    db.exec(
      `INSERT INTO tasks (id, plan_id, title, description, status, sequence, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      ['T004', 'M1-002', 'Task 4', 'Description 4', 'completed', 1]
    );

    // Add task dependencies
    db.exec('INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?)', [
      'T003',
      'T001',
    ]);
    db.exec('INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?)', [
      'T003',
      'T002',
    ]);
  });

  afterEach(() => {
    // Clean up export directory
    if (fs.existsSync(exportDir)) {
      fs.rmSync(exportDir, { recursive: true });
    }
    db.close();
  });

  describe('exportTask', () => {
    it('should export a single task to Markdown file', async () => {
      const filePath = await exporter.exportTask('T001');

      // Verify file was created
      expect(fs.existsSync(filePath)).toBe(true);
      expect(filePath).toContain('.agent-context/tasks/T001.md');

      // Verify file content
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('# T001: Task 1');
      expect(content).toContain('所属计划：M1-001');
      expect(content).toContain('状态：✅ completed');
      expect(content).toContain('Description 1');
    });

    it('should export task with dependencies', async () => {
      const filePath = await exporter.exportTask('T003');

      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('# T003: Task 3');
      expect(content).toContain('## 依赖');
      expect(content).toContain('- T001');
      expect(content).toContain('- T002');
    });

    it('should create export directory if it does not exist', async () => {
      expect(fs.existsSync(exportDir)).toBe(false);

      await exporter.exportTask('T001');

      expect(fs.existsSync(exportDir)).toBe(true);
    });

    it('should throw error if task does not exist', async () => {
      await expect(exporter.exportTask('T999')).rejects.toThrow();
    });

    it('should overwrite existing file', async () => {
      // Export once
      const filePath1 = await exporter.exportTask('T002');
      const content1 = fs.readFileSync(filePath1, 'utf-8');

      // Update task status
      db.exec('UPDATE tasks SET status = ? WHERE id = ?', ['completed', 'T002']);

      // Export again
      const filePath2 = await exporter.exportTask('T002');
      const content2 = fs.readFileSync(filePath2, 'utf-8');

      // Same file path
      expect(filePath1).toBe(filePath2);

      // Different content (status changed)
      expect(content1).toContain('状态：🔄 in_progress');
      expect(content2).toContain('状态：✅ completed');
    });
  });

  describe('exportTasks', () => {
    it('should export multiple tasks by plan_id', async () => {
      const exportedFiles = await exporter.exportTasks({ plan_id: 'M1-001' });

      expect(exportedFiles.length).toBe(3);
      expect(exportedFiles.some((f) => f.includes('T001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('T002.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('T003.md'))).toBe(true);

      // Verify all files exist
      for (const file of exportedFiles) {
        expect(fs.existsSync(file)).toBe(true);
      }
    });

    it('should export multiple tasks by status', async () => {
      const exportedFiles = await exporter.exportTasks({ status: 'completed' });

      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('T001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('T004.md'))).toBe(true);
    });

    it('should export multiple tasks by plan_id and status', async () => {
      const exportedFiles = await exporter.exportTasks({
        plan_id: 'M1-001',
        status: 'completed',
      });

      expect(exportedFiles.length).toBe(1);
      expect(exportedFiles[0]).toContain('T001.md');
    });

    it('should export multiple tasks by task_ids', async () => {
      const exportedFiles = await exporter.exportTasks({
        task_ids: ['T001', 'T003'],
      });

      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('T001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('T003.md'))).toBe(true);
    });

    it('should return empty array if no tasks match filter', async () => {
      const exportedFiles = await exporter.exportTasks({ plan_id: 'M999-999' });

      expect(exportedFiles.length).toBe(0);
    });

    it('should export all tasks if no filter is provided', async () => {
      const exportedFiles = await exporter.exportTasks({});

      expect(exportedFiles.length).toBe(4);
    });

    it('should continue exporting even if one task fails', async () => {
      // Delete one task from database but try to export it
      db.exec('DELETE FROM tasks WHERE id = ?', ['T002']);

      const exportedFiles = await exporter.exportTasks({
        task_ids: ['T001', 'T002', 'T003'],
      });

      // Should export 2 out of 3 tasks (T002 will fail)
      expect(exportedFiles.length).toBe(2);
      expect(exportedFiles.some((f) => f.includes('T001.md'))).toBe(true);
      expect(exportedFiles.some((f) => f.includes('T003.md'))).toBe(true);
    });
  });

  describe('export directory structure', () => {
    it('should export to .agent-context/tasks/ directory', async () => {
      const filePath = await exporter.exportTask('T001');

      expect(filePath).toContain(path.join('.agent-context', 'tasks'));
    });

    it('should use task ID as filename', async () => {
      const filePath = await exporter.exportTask('T001');

      expect(path.basename(filePath)).toBe('T001.md');
    });
  });
});
