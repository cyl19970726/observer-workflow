/**
 * Zod schemas for Export Tools
 * Validates input for export-plans, export-plan, export-tasks
 */

import { z } from 'zod';

/**
 * Schema for export-plans tool
 * Batch export plans by milestone/status/plan_ids
 */
export const ExportPlansSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4']).optional(),
  status: z.enum(['pending', 'in_progress', 'paused', 'completed', 'cancelled']).optional(),
  plan_ids: z.array(z.string()).optional(),
});

export type ExportPlansInput = z.infer<typeof ExportPlansSchema>;

/**
 * Schema for export-plan tool
 * Export a single plan by ID
 */
export const ExportPlanSchema = z.object({
  plan_id: z.string(),
});

export type ExportPlanInput = z.infer<typeof ExportPlanSchema>;

/**
 * Schema for export-tasks tool
 * Batch export tasks by plan_id/status/task_ids
 */
export const ExportTasksSchema = z.object({
  plan_id: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'blocked', 'completed']).optional(),
  task_ids: z.array(z.string()).optional(),
});

export type ExportTasksInput = z.infer<typeof ExportTasksSchema>;
