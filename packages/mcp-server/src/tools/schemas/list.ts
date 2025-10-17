/**
 * Zod schemas for List Tools
 * Defines input validation for list-milestones, list-plans, list-tasks
 */

import { z } from 'zod';

/**
 * list-functionalities input schema
 * (Already defined in mvp-milestone.ts but included here for reference)
 */
export const ListFunctionalitiesSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4']),
  has_plan: z.boolean().optional(),
});

export type ListFunctionalitiesInput = z.infer<typeof ListFunctionalitiesSchema>;

/**
 * list-plans input schema
 * Filter plans by milestone, status, or limit
 */
export const ListPlansSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4']).optional(),
  status: z.enum(['pending', 'in_progress', 'paused', 'completed', 'cancelled']).optional(),
  limit: z.number().optional(),
});

export type ListPlansInput = z.infer<typeof ListPlansSchema>;

/**
 * list-tasks input schema
 * Filter tasks by plan_id, status, dependencies, or limit
 */
export const ListTasksSchema = z.object({
  plan_id: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'blocked', 'completed']).optional(),
  has_dependencies: z.boolean().optional(),
  limit: z.number().optional(),
});

export type ListTasksInput = z.infer<typeof ListTasksSchema>;
