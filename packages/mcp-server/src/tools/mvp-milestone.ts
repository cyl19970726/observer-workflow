/**
 * MVP & Milestone Management Tools
 * Implements 8 MCP tools for managing MVP, Milestones, and Functionalities
 */

import type { WorkflowDatabase } from '../db/index.js';
import type { Mvp, Milestone, MilestoneFunctionality } from '@workflow-mcp/shared-types';
import {
  CreateMvpSchema,
  CreateMilestoneSchema,
  UpdateMilestoneSchema,
  AddFunctionalitySchema,
  UpdateFunctionalitySchema,
  LinkFunctionalityToPlanSchema,
  ListFunctionalitiesSchema,
  type CreateMvpInput,
  type CreateMilestoneInput,
  type UpdateMilestoneInput,
  type AddFunctionalityInput,
  type UpdateFunctionalityInput,
  type LinkFunctionalityToPlanInput,
  type ListFunctionalitiesInput,
} from './schemas/mvp-milestone.js';
import type { ToolDefinition } from './index.js';

/**
 * create-mvp tool
 * Creates MVP with all milestones and functionalities in one transaction
 * This is Phase 0 initialization - called once per project
 */
export function createMvpTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'create-mvp',
    description: 'Create new MVP with milestones and functionalities (Phase 0 initialization)',
    inputSchema: CreateMvpSchema,
    handler: async (input: unknown) => {
      const validated = CreateMvpSchema.parse(input) as CreateMvpInput;
      const now = new Date().toISOString();
      const mvpId = `mvp-${Date.now()}`;

      const result = db.transaction(() => {
        // 1. Create MVP
        db.exec(
          `INSERT INTO mvps (id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [mvpId, validated.title, validated.description ?? null, now, now]
        );

        let milestonesCreated = 0;
        let functionalitiesCreated = 0;

        // 2. Create all Milestones and their Functionalities
        for (const milestone of validated.milestones) {
          // Create Milestone
          db.exec(
            `INSERT INTO milestones
             (milestone, mvp_id, title, description, target_date,
              total_plans, completed_plans, progress_percentage,
              created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`,
            [
              milestone.milestone,
              mvpId,
              milestone.title,
              milestone.description ?? null,
              milestone.target_date ?? null,
              now,
              now,
            ]
          );
          milestonesCreated++;

          // Create Functionalities for this Milestone
          for (const [index, func] of milestone.functionalities.entries()) {
            const funcId = `${milestone.milestone}-F${String(index + 1).padStart(3, '0')}`;
            db.exec(
              `INSERT INTO milestone_functionalities
               (id, milestone, title, description, sequence, plan_id, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
              [
                funcId,
                milestone.milestone,
                func.title,
                func.description ?? null,
                func.sequence ?? index + 1,
                now,
                now,
              ]
            );
            functionalitiesCreated++;
          }
        }

        return { mvpId, milestonesCreated, functionalitiesCreated };
      });

      return {
        success: true,
        mvp_id: result.mvpId,
        milestones_created: result.milestonesCreated,
        functionalities_created: result.functionalitiesCreated,
        message: `成功创建 MVP，包含 ${result.milestonesCreated} 个里程碑和 ${result.functionalitiesCreated} 个功能清单`,
      };
    },
  };
}

/**
 * create-milestone tool
 * Creates a single milestone
 */
export function createMilestoneTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'create-milestone',
    description: 'Create a new milestone',
    inputSchema: CreateMilestoneSchema,
    handler: async (input: unknown) => {
      const validated = CreateMilestoneSchema.parse(input) as CreateMilestoneInput;
      const now = new Date().toISOString();

      // Get default MVP ID (assumes only one MVP exists)
      const mvp = db.get<Mvp>('SELECT id FROM mvps LIMIT 1');
      if (!mvp) {
        throw new Error('No MVP found. Please create an MVP first using create-mvp tool.');
      }

      db.exec(
        `INSERT INTO milestones
         (milestone, mvp_id, title, description, target_date,
          total_plans, completed_plans, progress_percentage,
          created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`,
        [
          validated.milestone,
          mvp.id,
          validated.title,
          validated.description ?? null,
          validated.target_date ?? null,
          now,
          now,
        ]
      );

      return {
        success: true,
        milestone: validated.milestone,
        message: `成功创建里程碑 ${validated.milestone}`,
      };
    },
  };
}

/**
 * update-milestone tool
 * Updates milestone details
 */
export function updateMilestoneTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'update-milestone',
    description: 'Update milestone details',
    inputSchema: UpdateMilestoneSchema,
    handler: async (input: unknown) => {
      const validated = UpdateMilestoneSchema.parse(input) as UpdateMilestoneInput;
      const now = new Date().toISOString();

      const updates: string[] = [];
      const params: unknown[] = [];

      if (validated.title !== undefined) {
        updates.push('title = ?');
        params.push(validated.title);
      }
      if (validated.description !== undefined) {
        updates.push('description = ?');
        params.push(validated.description);
      }
      if (validated.target_date !== undefined) {
        updates.push('target_date = ?');
        params.push(validated.target_date);
      }

      if (updates.length === 0) {
        throw new Error('No fields to update');
      }

      updates.push('updated_at = ?');
      params.push(now);
      params.push(validated.milestone);

      db.exec(
        `UPDATE milestones
         SET ${updates.join(', ')}
         WHERE milestone = ?`,
        params
      );

      return {
        success: true,
        milestone: validated.milestone,
        message: `成功更新里程碑 ${validated.milestone}`,
      };
    },
  };
}

/**
 * add-functionality tool
 * Adds a functionality to a milestone's checklist
 */
export function addFunctionalityTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'add-functionality',
    description: 'Add functionality to milestone checklist',
    inputSchema: AddFunctionalitySchema,
    handler: async (input: unknown) => {
      const validated = AddFunctionalitySchema.parse(input) as AddFunctionalityInput;
      const now = new Date().toISOString();

      // Get current count of functionalities for this milestone
      const countResult = db.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM milestone_functionalities WHERE milestone = ?',
        [validated.milestone]
      );
      const count = countResult?.count ?? 0;

      // Generate functionality ID (e.g., M1-F001, M1-F002, ...)
      const funcId = `${validated.milestone}-F${String(count + 1).padStart(3, '0')}`;

      db.exec(
        `INSERT INTO milestone_functionalities
         (id, milestone, title, description, sequence, plan_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
        [funcId, validated.milestone, validated.title, validated.description ?? null, validated.sequence ?? count + 1, now, now]
      );

      return {
        success: true,
        functionality_id: funcId,
        milestone: validated.milestone,
        message: `成功添加功能 ${funcId}`,
      };
    },
  };
}

/**
 * update-functionality tool
 * Updates functionality details
 */
export function updateFunctionalityTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'update-functionality',
    description: 'Update functionality details',
    inputSchema: UpdateFunctionalitySchema,
    handler: async (input: unknown) => {
      const validated = UpdateFunctionalitySchema.parse(input) as UpdateFunctionalityInput;
      const now = new Date().toISOString();

      const updates: string[] = [];
      const params: unknown[] = [];

      if (validated.title !== undefined) {
        updates.push('title = ?');
        params.push(validated.title);
      }
      if (validated.description !== undefined) {
        updates.push('description = ?');
        params.push(validated.description);
      }
      if (validated.sequence !== undefined) {
        updates.push('sequence = ?');
        params.push(validated.sequence);
      }

      if (updates.length === 0) {
        throw new Error('No fields to update');
      }

      updates.push('updated_at = ?');
      params.push(now);
      params.push(validated.functionality_id);

      const result = db.exec(
        `UPDATE milestone_functionalities
         SET ${updates.join(', ')}
         WHERE id = ?`,
        params
      );

      if (result.changes === 0) {
        throw new Error(`Functionality ${validated.functionality_id} not found`);
      }

      return {
        success: true,
        functionality_id: validated.functionality_id,
        message: `成功更新功能 ${validated.functionality_id}`,
      };
    },
  };
}

/**
 * link-functionality-to-plan tool
 * Links a functionality to a plan
 * This is called when creating a plan from a functionality
 */
export function linkFunctionalityToPlanTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'link-functionality-to-plan',
    description: 'Link functionality to a plan',
    inputSchema: LinkFunctionalityToPlanSchema,
    handler: async (input: unknown) => {
      const validated = LinkFunctionalityToPlanSchema.parse(input) as LinkFunctionalityToPlanInput;
      const now = new Date().toISOString();

      // Update functionality's plan_id
      const result = db.exec(
        `UPDATE milestone_functionalities
         SET plan_id = ?, updated_at = ?
         WHERE id = ?`,
        [validated.plan_id, now, validated.functionality_id]
      );

      if (result.changes === 0) {
        throw new Error(`Functionality ${validated.functionality_id} not found`);
      }

      return {
        success: true,
        functionality_id: validated.functionality_id,
        plan_id: validated.plan_id,
        message: `成功关联功能 ${validated.functionality_id} 到计划 ${validated.plan_id}`,
      };
    },
  };
}

/**
 * list-functionalities tool
 * Lists functionalities for a milestone
 * Can filter by has_plan status (true = has plan, false = no plan, undefined = all)
 */
export function listFunctionalitiesTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'list-functionalities',
    description: 'List functionalities for a milestone',
    inputSchema: ListFunctionalitiesSchema,
    handler: async (input: unknown) => {
      const validated = ListFunctionalitiesSchema.parse(input) as ListFunctionalitiesInput;

      let query = `
        SELECT f.*, p.status as plan_status
        FROM milestone_functionalities f
        LEFT JOIN plans p ON f.plan_id = p.id
        WHERE f.milestone = ?
      `;

      const params: unknown[] = [validated.milestone];

      if (validated.has_plan === true) {
        query += ' AND f.plan_id IS NOT NULL';
      } else if (validated.has_plan === false) {
        query += ' AND f.plan_id IS NULL';
      }

      query += ' ORDER BY f.sequence';

      const functionalities = db.query<MilestoneFunctionality & { plan_status?: string }>(query, params);

      const withPlan = functionalities.filter((f) => f.plan_id !== null).length;
      const withoutPlan = functionalities.filter((f) => f.plan_id === null).length;

      return {
        functionalities,
        summary: `找到 ${functionalities.length} 个功能，${withPlan} 个已创建计划，${withoutPlan} 个待规划`,
      };
    },
  };
}

/**
 * Helper: Get all tool definitions
 * Used for registering all MVP/Milestone tools at once
 */
export function getAllMvpMilestoneTools(db: WorkflowDatabase): ToolDefinition[] {
  return [
    createMvpTool(db),
    createMilestoneTool(db),
    updateMilestoneTool(db),
    addFunctionalityTool(db),
    updateFunctionalityTool(db),
    linkFunctionalityToPlanTool(db),
    listFunctionalitiesTool(db),
  ];
}
