/**
 * WorkflowClient - Direct SQLite database access for Dashboard
 *
 * This client provides type-safe methods to read workflow data from SQLite.
 * It does NOT go through MCP - direct database access for Dashboard only.
 */

import Database from 'better-sqlite3';
import type { Milestone, Plan, Task } from '@workflow-mcp/shared-types';

export interface TaskSummary {
  total: number;
  completed: number;
  in_progress: number;
  pending: number;
  blocked: number;
}

export interface PlanFilter {
  milestone?: string;
  status?: string;
}

export class WorkflowClient {
  private db: Database.Database;

  /**
   * Create a new WorkflowClient instance
   *
   * @param dbPath - Path to workflow.db file
   */
  constructor(dbPath: string) {
    this.db = new Database(dbPath, { readonly: true });
  }

  /**
   * Get all milestones with their progress
   *
   * @returns Array of milestones ordered by milestone name
   */
  getMilestones(): Milestone[] {
    return this.db.prepare(`
      SELECT * FROM milestones ORDER BY milestone
    `).all() as Milestone[];
  }

  /**
   * Get all plans, optionally filtered by milestone and/or status
   *
   * @param filter - Optional filter for milestone and status
   * @returns Array of plans ordered by milestone and id
   */
  getPlans(filter?: PlanFilter): Plan[] {
    let query = 'SELECT * FROM plans WHERE 1=1';
    const params: unknown[] = [];

    if (filter?.milestone) {
      query += ' AND milestone = ?';
      params.push(filter.milestone);
    }

    if (filter?.status) {
      query += ' AND status = ?';
      params.push(filter.status);
    }

    query += ' ORDER BY milestone, id';

    return this.db.prepare(query).all(...params) as Plan[];
  }

  /**
   * Get all tasks for a specific plan
   *
   * @param planId - Plan ID
   * @returns Array of tasks ordered by sequence
   */
  getTasks(planId: string): Task[] {
    return this.db.prepare(`
      SELECT * FROM tasks WHERE plan_id = ? ORDER BY sequence
    `).all(planId) as Task[];
  }

  /**
   * Get task summary statistics for a specific plan
   *
   * @param planId - Plan ID
   * @returns Task summary with counts by status
   */
  getTaskSummary(planId: string): TaskSummary {
    const result = this.db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked
      FROM tasks
      WHERE plan_id = ?
    `).get(planId) as TaskSummary;

    return result;
  }

  /**
   * Get the MVP record
   *
   * @returns MVP record or undefined if not exists
   */
  getMvp() {
    return this.db.prepare(`
      SELECT * FROM mvps LIMIT 1
    `).get();
  }

  /**
   * Close the database connection
   */
  close(): void {
    this.db.close();
  }
}
