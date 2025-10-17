/**
 * Zod schemas for Plan CRUD tools
 * Used for input validation in MCP tools
 */

import { z } from 'zod';

/**
 * Schema for create-plan tool input
 * Creates a new plan with optional functionality linking
 */
export const CreatePlanSchema = z.object({
  plan_id: z.string().min(1, 'Plan ID is required'),
  title: z.string().min(1, 'Plan title is required'),
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
  goal: z.string().optional(),
  priority: z.number().int().min(0).max(4).optional().default(2),
  functionality_id: z
    .string()
    .regex(/^M[1-4]-F\d{3}$/, 'Invalid functionality ID format (expected M1-F001)')
    .optional(),
});

export type CreatePlanInput = z.infer<typeof CreatePlanSchema>;

/**
 * Schema for update-plan-status tool input
 * Updates plan status with optional reason
 */
export const UpdatePlanStatusSchema = z.object({
  plan_id: z.string().min(1, 'Plan ID is required'),
  status: z.enum(['pending', 'in_progress', 'paused', 'completed', 'cancelled'], {
    errorMap: () => ({
      message: 'Status must be: pending, in_progress, paused, completed, or cancelled',
    }),
  }),
  reason: z.string().optional(),
});

export type UpdatePlanStatusInput = z.infer<typeof UpdatePlanStatusSchema>;

/**
 * Schema for link-plan-to-milestone tool input
 * Links a plan to a different milestone
 */
export const LinkPlanToMilestoneSchema = z.object({
  plan_id: z.string().min(1, 'Plan ID is required'),
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
});

export type LinkPlanToMilestoneInput = z.infer<typeof LinkPlanToMilestoneSchema>;
