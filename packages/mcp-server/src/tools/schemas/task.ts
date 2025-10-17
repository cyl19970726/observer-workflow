/**
 * Zod schemas for Task CRUD tools
 */

import { z } from 'zod';

/**
 * Schema for create-task tool
 * Creates a new task with optional dependencies
 */
export const CreateTaskSchema = z.object({
  task_id: z.string()
    .min(1, 'task_id is required')
    .describe('Task identifier (e.g., "T001")'),
  plan_id: z.string()
    .min(1, 'plan_id is required')
    .describe('Plan identifier this task belongs to'),
  title: z.string()
    .min(1, 'title is required')
    .describe('Task title'),
  description: z.string()
    .optional()
    .describe('Optional task description'),
  depends_on: z.array(z.string())
    .optional()
    .describe('Array of task IDs this task depends on'),
  sequence: z.number()
    .int()
    .positive()
    .optional()
    .describe('Display sequence number (auto-generated if not provided)')
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

/**
 * Schema for update-task-status tool
 * Updates task status with validation and cascade updates
 */
export const UpdateTaskStatusSchema = z.object({
  task_id: z.string()
    .min(1, 'task_id is required')
    .describe('Task identifier to update'),
  status: z.enum(['pending', 'in_progress', 'blocked', 'completed'])
    .describe('New status for the task'),
  reason: z.string()
    .optional()
    .describe('Optional reason for status change')
});

export type UpdateTaskStatusInput = z.infer<typeof UpdateTaskStatusSchema>;

/**
 * Schema for add-task-dependency tool
 * Adds a dependency relationship between two tasks
 */
export const AddTaskDependencySchema = z.object({
  task_id: z.string()
    .min(1, 'task_id is required')
    .describe('Task identifier that will depend on another task'),
  depends_on_task_id: z.string()
    .min(1, 'depends_on_task_id is required')
    .describe('Task identifier that must be completed first')
});

export type AddTaskDependencyInput = z.infer<typeof AddTaskDependencySchema>;
