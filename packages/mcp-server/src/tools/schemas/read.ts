/**
 * Zod schemas for Read Tools
 * Defines input validation for read-milestone, read-plan, read-task
 */

import { z } from 'zod';

/**
 * read-milestone input schema
 */
export const ReadMilestoneSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
});

export type ReadMilestoneInput = z.infer<typeof ReadMilestoneSchema>;

/**
 * read-plan input schema
 */
export const ReadPlanSchema = z.object({
  plan_id: z.string(),
});

export type ReadPlanInput = z.infer<typeof ReadPlanSchema>;

/**
 * read-task input schema
 */
export const ReadTaskSchema = z.object({
  task_id: z.string(),
});

export type ReadTaskInput = z.infer<typeof ReadTaskSchema>;
