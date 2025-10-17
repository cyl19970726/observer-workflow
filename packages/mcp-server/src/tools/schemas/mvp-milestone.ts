/**
 * Zod schemas for MVP & Milestone tools
 * Used for input validation in MCP tools
 */

import { z } from 'zod';

/**
 * Schema for create-mvp tool input
 * Creates an MVP with all milestones and functionalities in one transaction
 */
export const CreateMvpSchema = z.object({
  title: z.string().min(1, 'MVP title is required'),
  description: z.string().optional(),
  milestones: z.array(
    z.object({
      milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
        errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
      }),
      title: z.string().min(1, 'Milestone title is required'),
      description: z.string().optional(),
      target_date: z.string().optional(),
      functionalities: z.array(
        z.object({
          title: z.string().min(1, 'Functionality title is required'),
          description: z.string().optional(),
          sequence: z.number().int().positive().optional(),
        })
      ),
    })
  ),
});

export type CreateMvpInput = z.infer<typeof CreateMvpSchema>;

/**
 * Schema for create-milestone tool input
 * Creates a single milestone
 */
export const CreateMilestoneSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
  title: z.string().min(1, 'Milestone title is required'),
  description: z.string().optional(),
  target_date: z.string().optional(),
});

export type CreateMilestoneInput = z.infer<typeof CreateMilestoneSchema>;

/**
 * Schema for update-milestone tool input
 * Updates milestone details
 */
export const UpdateMilestoneSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  target_date: z.string().optional(),
});

export type UpdateMilestoneInput = z.infer<typeof UpdateMilestoneSchema>;

/**
 * Schema for add-functionality tool input
 * Adds a functionality to a milestone's checklist
 */
export const AddFunctionalitySchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
  title: z.string().min(1, 'Functionality title is required'),
  description: z.string().optional(),
  sequence: z.number().int().positive().optional(),
});

export type AddFunctionalityInput = z.infer<typeof AddFunctionalitySchema>;

/**
 * Schema for update-functionality tool input
 * Updates functionality details
 */
export const UpdateFunctionalitySchema = z.object({
  functionality_id: z.string().regex(/^M[1-4]-F\d{3}$/, 'Invalid functionality ID format (expected M1-F001)'),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  sequence: z.number().int().positive().optional(),
});

export type UpdateFunctionalityInput = z.infer<typeof UpdateFunctionalitySchema>;

/**
 * Schema for link-functionality-to-plan tool input
 * Links a functionality to a plan
 */
export const LinkFunctionalityToPlanSchema = z.object({
  functionality_id: z.string().regex(/^M[1-4]-F\d{3}$/, 'Invalid functionality ID format (expected M1-F001)'),
  plan_id: z.string().min(1, 'Plan ID is required'),
});

export type LinkFunctionalityToPlanInput = z.infer<typeof LinkFunctionalityToPlanSchema>;

/**
 * Schema for list-functionalities tool input
 * Lists functionalities for a milestone
 */
export const ListFunctionalitiesSchema = z.object({
  milestone: z.enum(['M1', 'M2', 'M3', 'M4'], {
    errorMap: () => ({ message: 'Milestone must be M1, M2, M3, or M4' }),
  }),
  has_plan: z.boolean().optional(),
});

export type ListFunctionalitiesInput = z.infer<typeof ListFunctionalitiesSchema>;
