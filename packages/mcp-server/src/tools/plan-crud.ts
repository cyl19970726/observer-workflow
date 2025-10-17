/**
 * Plan CRUD Tools
 * Implements 3 MCP tools for managing Plans
 */

import type { WorkflowDatabase } from '../db/index.js';
import type { StatusManager } from '../core/status-manager.js';
import type { Plan, PlanStatus, Milestone } from '@workflow-mcp/shared-types';
import {
  CreatePlanSchema,
  UpdatePlanStatusSchema,
  LinkPlanToMilestoneSchema,
  type CreatePlanInput,
  type UpdatePlanStatusInput,
  type LinkPlanToMilestoneInput,
} from './schemas/plan.js';
import type { ToolDefinition } from './index.js';

/**
 * create-plan tool
 * Creates a new plan with optional functionality linking
 * If functionality_id is provided, automatically links the functionality to the plan
 */
export function createPlanTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'create-plan',
    description: 'Create a new plan (optionally from functionality checklist)',
    inputSchema: CreatePlanSchema,
    handler: async (input: unknown) => {
      const validated = CreatePlanSchema.parse(input) as CreatePlanInput;
      const now = new Date().toISOString();

      const result = db.transaction(() => {
        // 1. Create Plan record
        db.exec(
          `INSERT INTO plans
           (id, title, milestone, status, goal, priority,
            progress_percentage, created_at, updated_at)
           VALUES (?, ?, ?, 'pending', ?, ?, 0, ?, ?)`,
          [
            validated.plan_id,
            validated.title,
            validated.milestone,
            validated.goal ?? null,
            validated.priority ?? 2,
            now,
            now,
          ]
        );

        // 2. If functionality_id provided, link functionality to plan
        if (validated.functionality_id) {
          const result = db.exec(
            `UPDATE milestone_functionalities
             SET plan_id = ?, updated_at = ?
             WHERE id = ?`,
            [validated.plan_id, now, validated.functionality_id]
          );

          if (result.changes === 0) {
            throw new Error(`Functionality ${validated.functionality_id} not found`);
          }
        }

        // 3. Update Milestone's total_plans counter
        db.exec(
          `UPDATE milestones
           SET total_plans = total_plans + 1,
               updated_at = ?
           WHERE milestone = ?`,
          [now, validated.milestone]
        );

        return {
          linked_functionality: validated.functionality_id ?? null,
        };
      });

      return {
        success: true,
        plan_id: validated.plan_id,
        message: `成功创建计划 ${validated.plan_id}`,
        linked_functionality: result.linked_functionality,
      };
    },
  };
}

/**
 * update-plan-status tool
 * Updates plan status using StatusManager for validation
 * Triggers cascade updates (milestone progress, etc.)
 */
export function updatePlanStatusTool(
  db: WorkflowDatabase,
  statusManager: StatusManager
): ToolDefinition {
  return {
    name: 'update-plan-status',
    description: 'Update plan status (validates transitions and dependencies)',
    inputSchema: UpdatePlanStatusSchema,
    handler: async (input: unknown) => {
      const validated = UpdatePlanStatusSchema.parse(input) as UpdatePlanStatusInput;

      // Get current plan
      const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', [validated.plan_id]);

      if (!plan) {
        throw new Error(`Plan ${validated.plan_id} not found`);
      }

      // Use StatusManager to transition (validates rules + dependencies)
      try {
        statusManager.transitionPlan(validated.plan_id, validated.status);
      } catch (error) {
        throw new Error(
          `Failed to update plan status: ${error instanceof Error ? error.message : String(error)}`
        );
      }

      // TODO: Record status history when status_history table is added
      // db.exec(
      //   `INSERT INTO status_history
      //    (entity_type, entity_id, old_status, new_status, reason, changed_by, changed_at)
      //    VALUES ('plan', ?, ?, ?, ?, 'system', ?)`,
      //   [validated.plan_id, plan.status, validated.status, validated.reason ?? null, now]
      // );

      return {
        success: true,
        plan_id: validated.plan_id,
        old_status: plan.status,
        new_status: validated.status,
        message: `成功更新计划 ${validated.plan_id} 状态: ${plan.status} → ${validated.status}`,
        cascaded_updates: [
          {
            type: 'milestone_progress',
            target: plan.milestone,
          },
        ],
      };
    },
  };
}

/**
 * link-plan-to-milestone tool
 * Moves a plan to a different milestone
 * Updates milestone progress for both old and new milestones
 */
export function linkPlanToMilestoneTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'link-plan-to-milestone',
    description: 'Link plan to a milestone (or move to different milestone)',
    inputSchema: LinkPlanToMilestoneSchema,
    handler: async (input: unknown) => {
      const validated = LinkPlanToMilestoneSchema.parse(input) as LinkPlanToMilestoneInput;
      const now = new Date().toISOString();

      const result = db.transaction(() => {
        // 1. Get current plan info
        const plan = db.get<Plan>('SELECT milestone, status FROM plans WHERE id = ?', [
          validated.plan_id,
        ]);

        if (!plan) {
          throw new Error(`Plan ${validated.plan_id} not found`);
        }

        const oldMilestone = plan.milestone;

        // Skip if already in target milestone
        if (oldMilestone === validated.milestone) {
          const stats = db.get<{ total: number; completed: number }>(
            `SELECT COUNT(*) as total,
                    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
             FROM plans
             WHERE milestone = ?`,
            [validated.milestone]
          );

          const progress =
            stats && stats.total > 0
              ? Math.round((stats.completed / stats.total) * 100)
              : 0;

          return { progress };
        }

        // 2. Update plan's milestone
        db.exec(
          `UPDATE plans
           SET milestone = ?, updated_at = ?
           WHERE id = ?`,
          [validated.milestone, now, validated.plan_id]
        );

        // 3. Update old milestone counters
        if (true) {
          db.exec(
            `UPDATE milestones
             SET total_plans = total_plans - 1,
                 completed_plans = completed_plans - CASE WHEN ? = 'completed' THEN 1 ELSE 0 END,
                 updated_at = ?
             WHERE milestone = ?`,
            [plan.status, now, oldMilestone]
          );

          // Recalculate old milestone progress
          const oldStats = db.get<{ total: number; completed: number }>(
            `SELECT COUNT(*) as total,
                    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
             FROM plans
             WHERE milestone = ?`,
            [oldMilestone]
          );

          if (oldStats && oldStats.total > 0) {
            const oldProgress = Math.round((oldStats.completed / oldStats.total) * 100);
            db.exec(
              `UPDATE milestones
               SET progress_percentage = ?, updated_at = ?
               WHERE milestone = ?`,
              [oldProgress, now, oldMilestone]
            );
          }
        }

        // 4. Update new milestone counters
        db.exec(
          `UPDATE milestones
           SET total_plans = total_plans + 1,
               completed_plans = completed_plans + CASE WHEN ? = 'completed' THEN 1 ELSE 0 END,
               updated_at = ?
           WHERE milestone = ?`,
          [plan.status, now, validated.milestone]
        );

        // 5. Recalculate new milestone progress
        const newStats = db.get<{ total: number; completed: number }>(
          `SELECT COUNT(*) as total,
                  SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
           FROM plans
           WHERE milestone = ?`,
          [validated.milestone]
        );

        const newProgress =
          newStats && newStats.total > 0
            ? Math.round((newStats.completed / newStats.total) * 100)
            : 0;

        db.exec(
          `UPDATE milestones
           SET progress_percentage = ?, updated_at = ?
           WHERE milestone = ?`,
          [newProgress, now, validated.milestone]
        );

        return { progress: newProgress };
      });

      return {
        success: true,
        plan_id: validated.plan_id,
        milestone: validated.milestone,
        milestone_progress: result.progress,
        message: `成功关联计划 ${validated.plan_id} 到里程碑 ${validated.milestone}`,
      };
    },
  };
}

/**
 * Helper: Get all Plan CRUD tool definitions
 * Used for registering all plan tools at once
 */
export function getAllPlanCrudTools(
  db: WorkflowDatabase,
  statusManager: StatusManager
): ToolDefinition[] {
  return [
    createPlanTool(db),
    updatePlanStatusTool(db, statusManager),
    linkPlanToMilestoneTool(db),
  ];
}
