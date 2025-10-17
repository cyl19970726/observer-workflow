/**
 * TaskMarkdownExporter - Export tasks to Markdown files
 * Converts database task data to Markdown format using read-task tool output
 */

import fs from 'fs';
import path from 'path';
import type { WorkflowDatabase } from '../db/index.js';
import { readTaskTool } from '../tools/read.js';

export interface TaskExportFilter {
  plan_id?: string;
  status?: string;
  task_ids?: string[];
}

export class TaskMarkdownExporter {
  constructor(private db: WorkflowDatabase) {}

  /**
   * Export a single task to Markdown file
   * Uses read-task tool to generate content
   *
   * @param taskId - Task ID to export
   * @returns Path to exported file
   */
  async exportTask(taskId: string): Promise<string> {
    // 1. Use read-task tool to get Markdown content
    const readTask = readTaskTool(this.db);
    const taskData = await readTask.handler({ task_id: taskId });

    if (!taskData || typeof taskData !== 'object' || !('content' in taskData)) {
      throw new Error(`Failed to read task ${taskId}`);
    }

    const content = taskData.content as string;

    // 2. Ensure export directory exists
    const exportDir = path.join(process.cwd(), '.agent-context', 'tasks');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    // 3. Write to file
    const filePath = path.join(exportDir, `${taskId}.md`);
    fs.writeFileSync(filePath, content, 'utf-8');

    return filePath;
  }

  /**
   * Batch export tasks based on filter
   * Supports filtering by plan_id, status, or specific task IDs
   *
   * @param filter - Filter criteria
   * @returns Array of exported file paths
   */
  async exportTasks(filter: TaskExportFilter): Promise<string[]> {
    // 1. Build query based on filter
    let query = 'SELECT id FROM tasks WHERE 1=1';
    const params: unknown[] = [];

    if (filter.plan_id) {
      query += ' AND plan_id = ?';
      params.push(filter.plan_id);
    }

    if (filter.status) {
      query += ' AND status = ?';
      params.push(filter.status);
    }

    if (filter.task_ids && filter.task_ids.length > 0) {
      const placeholders = filter.task_ids.map(() => '?').join(',');
      query += ` AND id IN (${placeholders})`;
      params.push(...filter.task_ids);
    }

    // 2. Get all matching task IDs
    const tasks = this.db.query<{ id: string }>(query, params);

    // 3. Export each task
    const exportedFiles: string[] = [];
    for (const task of tasks) {
      try {
        const filePath = await this.exportTask(task.id);
        exportedFiles.push(filePath);
      } catch (error) {
        console.error(`Failed to export task ${task.id}:`, error);
        // Continue with other tasks
      }
    }

    return exportedFiles;
  }
}
