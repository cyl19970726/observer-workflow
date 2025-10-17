/**
 * List Tools
 * Implements list-milestones, list-plans, list-tasks
 * Returns summary data from database with filtering support
 */

import type { WorkflowDatabase } from '../db/index.js';
import {
  ListPlansSchema,
  ListTasksSchema,
  type ListPlansInput,
  type ListTasksInput,
} from './schemas/list.js';
import type { ToolDefinition } from './index.js';

/**
 * list-milestones tool
 * List all milestones with progress information
 */
export function listMilestonesTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'list-milestones',
    description: 'List all milestones with progress information',
    inputSchema: ListPlansSchema.pick({}), // Empty schema (no input required)
    handler: async () => {
      const milestones = db.query<{
        milestone: string;
        title: string;
        description: string;
        target_date: string;
        total_plans: number;
        completed_plans: number;
        progress_percentage: number;
      }>(
        `SELECT
          milestone,
          title,
          description,
          target_date,
          total_plans,
          completed_plans,
          progress_percentage
        FROM milestones
        ORDER BY milestone`
      );

      // Generate summary
      const totalMilestones = milestones.length;
      const completedMilestones = milestones.filter((m) => m.progress_percentage === 100).length;
      const inProgressMilestones = milestones.filter(
        (m) => m.progress_percentage > 0 && m.progress_percentage < 100
      ).length;

      return {
        milestones,
        summary: `找到 ${totalMilestones} 个里程碑，${completedMilestones} 个已完成，${inProgressMilestones} 个进行中`,
      };
    },
  };
}

/**
 * list-plans tool
 * List plans with optional filtering by milestone, status
 */
export function listPlansTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'list-plans',
    description: 'List plans with optional filtering (milestone, status, limit)',
    inputSchema: ListPlansSchema,
    handler: async (input: unknown) => {
      const validated = ListPlansSchema.parse(input) as ListPlansInput;

      let query = `
        SELECT
          p.id,
          p.title,
          p.milestone,
          p.status,
          p.priority,
          COUNT(t.id) as total_tasks,
          SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed_tasks
        FROM plans p
        LEFT JOIN tasks t ON p.id = t.plan_id
        WHERE 1=1
      `;

      const params: (string | number)[] = [];

      if (validated.milestone) {
        query += ' AND p.milestone = ?';
        params.push(validated.milestone);
      }

      if (validated.status) {
        query += ' AND p.status = ?';
        params.push(validated.status);
      }

      query += ' GROUP BY p.id ORDER BY p.milestone, p.id';

      if (validated.limit) {
        query += ' LIMIT ?';
        params.push(validated.limit);
      }

      const plans = db.query<{
        id: string;
        title: string;
        milestone: string;
        status: string;
        priority: number;
        total_tasks: number;
        completed_tasks: number;
      }>(query, params);

      // Calculate status counts
      const statusCounts: Record<string, number> = {};
      for (const plan of plans) {
        statusCounts[plan.status] = (statusCounts[plan.status] || 0) + 1;
      }

      const statusSummary = Object.entries(statusCounts)
        .map(([status, count]) => `${count} 个 ${status}`)
        .join('，');

      const summary = `找到 ${plans.length} 个计划（${statusSummary}）`;

      return {
        plans,
        summary,
      };
    },
  };
}

/**
 * list-tasks tool
 * List tasks with optional filtering by plan_id, status, dependencies
 */
export function listTasksTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'list-tasks',
    description: 'List tasks with optional filtering (plan_id, status, has_dependencies, limit)',
    inputSchema: ListTasksSchema,
    handler: async (input: unknown) => {
      const validated = ListTasksSchema.parse(input) as ListTasksInput;

      let query = `
        SELECT
          t.id,
          t.title,
          t.status,
          t.plan_id,
          GROUP_CONCAT(td.depends_on_task_id) as dependencies,
          (SELECT GROUP_CONCAT(td2.task_id)
           FROM task_dependencies td2
           WHERE td2.depends_on_task_id = t.id) as blocked_by
        FROM tasks t
        LEFT JOIN task_dependencies td ON t.id = td.task_id
        WHERE 1=1
      `;

      const params: (string | number)[] = [];

      if (validated.plan_id) {
        query += ' AND t.plan_id = ?';
        params.push(validated.plan_id);
      }

      if (validated.status) {
        query += ' AND t.status = ?';
        params.push(validated.status);
      }

      if (validated.has_dependencies) {
        query += ' AND td.depends_on_task_id IS NOT NULL';
      }

      query += ' GROUP BY t.id ORDER BY t.sequence';

      if (validated.limit) {
        query += ' LIMIT ?';
        params.push(validated.limit);
      }

      const tasks = db.query<{
        id: string;
        title: string;
        status: string;
        plan_id: string;
        dependencies: string | null;
        blocked_by: string | null;
      }>(query, params);

      // Transform dependencies from comma-separated string to array
      const formattedTasks = tasks.map((t) => ({
        ...t,
        dependencies: t.dependencies ? t.dependencies.split(',') : [],
        blocked_by: t.blocked_by ? t.blocked_by.split(',') : [],
      }));

      // Calculate status counts
      const statusCounts: Record<string, number> = {};
      for (const task of tasks) {
        statusCounts[task.status] = (statusCounts[task.status] || 0) + 1;
      }

      const statusSummary = Object.entries(statusCounts)
        .map(([status, count]) => `${count} 个 ${status}`)
        .join('，');

      const summary = `找到 ${tasks.length} 个任务（${statusSummary}）`;

      return {
        tasks: formattedTasks,
        summary,
      };
    },
  };
}

/**
 * Export all list tools
 */
export function getAllListTools(db: WorkflowDatabase): ToolDefinition[] {
  return [listMilestonesTool(db), listPlansTool(db), listTasksTool(db)];
}
