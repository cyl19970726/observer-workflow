/**
 * Export Tools
 * Implements export-plans, export-plan, export-tasks
 * On-demand export mechanism - exports to .agent-context/ directories
 */

import type { WorkflowDatabase } from '../db/index.js';
import {
  ExportPlansSchema,
  ExportPlanSchema,
  ExportTasksSchema,
  type ExportPlansInput,
  type ExportPlanInput,
  type ExportTasksInput,
} from './schemas/export.js';
import { PlanMarkdownExporter } from '../export/plan-markdown-exporter.js';
import { TaskMarkdownExporter } from '../export/task-markdown-exporter.js';
import type { ToolDefinition } from './index.js';

/**
 * export-plans tool
 * Batch export plans to .agent-context/plan/
 */
export function exportPlansTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'export-plans',
    description: 'Batch export plans to Markdown files (filter by milestone/status/plan_ids)',
    inputSchema: ExportPlansSchema,
    handler: async (input: unknown) => {
      const validated = ExportPlansSchema.parse(input) as ExportPlansInput;

      const exporter = new PlanMarkdownExporter(db);
      const exportedFiles = await exporter.exportPlans({
        milestone: validated.milestone,
        status: validated.status,
        plan_ids: validated.plan_ids,
      });

      return {
        success: true,
        exported_files: exportedFiles,
        count: exportedFiles.length,
        message: `成功导出 ${exportedFiles.length} 个计划到 .agent-context/plan/`,
      };
    },
  };
}

/**
 * export-plan tool
 * Export a single plan to .agent-context/plan/
 */
export function exportPlanTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'export-plan',
    description: 'Export a single plan to Markdown file',
    inputSchema: ExportPlanSchema,
    handler: async (input: unknown) => {
      const validated = ExportPlanSchema.parse(input) as ExportPlanInput;

      const exporter = new PlanMarkdownExporter(db);
      const filePath = await exporter.exportPlan(validated.plan_id);

      return {
        success: true,
        file_path: filePath,
        message: `成功导出计划 ${validated.plan_id} 到 ${filePath}`,
      };
    },
  };
}

/**
 * export-tasks tool
 * Batch export tasks to .agent-context/tasks/
 */
export function exportTasksTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'export-tasks',
    description: 'Batch export tasks to Markdown files (filter by plan_id/status/task_ids)',
    inputSchema: ExportTasksSchema,
    handler: async (input: unknown) => {
      const validated = ExportTasksSchema.parse(input) as ExportTasksInput;

      const exporter = new TaskMarkdownExporter(db);
      const exportedFiles = await exporter.exportTasks({
        plan_id: validated.plan_id,
        status: validated.status,
        task_ids: validated.task_ids,
      });

      return {
        success: true,
        exported_files: exportedFiles,
        count: exportedFiles.length,
        message: `成功导出 ${exportedFiles.length} 个任务到 .agent-context/tasks/`,
      };
    },
  };
}

/**
 * Export all export tools
 */
export function getAllExportTools(db: WorkflowDatabase): ToolDefinition[] {
  return [exportPlansTool(db), exportPlanTool(db), exportTasksTool(db)];
}
