/**
 * PlanMarkdownExporter - Export plans to Markdown files
 * Converts database plan data to Markdown format using read-plan tool output
 */

import fs from 'fs';
import path from 'path';
import type { WorkflowDatabase } from '../db/index.js';
import { readPlanTool } from '../tools/read.js';

export interface ExportFilter {
  milestone?: string;
  status?: string;
  plan_ids?: string[];
}

export class PlanMarkdownExporter {
  constructor(private db: WorkflowDatabase) {}

  /**
   * Export a single plan to Markdown file
   * Uses read-plan tool to generate content
   *
   * @param planId - Plan ID to export
   * @returns Path to exported file
   */
  async exportPlan(planId: string): Promise<string> {
    // 1. Use read-plan tool to get Markdown content
    const readPlan = readPlanTool(this.db);
    const planData = await readPlan.handler({ plan_id: planId });

    if (!planData || typeof planData !== 'object' || !('content' in planData)) {
      throw new Error(`Failed to read plan ${planId}`);
    }

    const content = planData.content as string;

    // 2. Ensure export directory exists
    const exportDir = path.join(process.cwd(), '.agent-context', 'plan');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    // 3. Write to file
    const filePath = path.join(exportDir, `${planId}.md`);
    fs.writeFileSync(filePath, content, 'utf-8');

    return filePath;
  }

  /**
   * Batch export plans based on filter
   * Supports filtering by milestone, status, or specific plan IDs
   *
   * @param filter - Filter criteria
   * @returns Array of exported file paths
   */
  async exportPlans(filter: ExportFilter): Promise<string[]> {
    // 1. Build query based on filter
    let query = 'SELECT id FROM plans WHERE 1=1';
    const params: unknown[] = [];

    if (filter.milestone) {
      query += ' AND milestone = ?';
      params.push(filter.milestone);
    }

    if (filter.status) {
      query += ' AND status = ?';
      params.push(filter.status);
    }

    if (filter.plan_ids && filter.plan_ids.length > 0) {
      const placeholders = filter.plan_ids.map(() => '?').join(',');
      query += ` AND id IN (${placeholders})`;
      params.push(...filter.plan_ids);
    }

    // 2. Get all matching plan IDs
    const plans = this.db.query<{ id: string }>(query, params);

    // 3. Export each plan
    const exportedFiles: string[] = [];
    for (const plan of plans) {
      try {
        const filePath = await this.exportPlan(plan.id);
        exportedFiles.push(filePath);
      } catch (error) {
        console.error(`Failed to export plan ${plan.id}:`, error);
        // Continue with other plans
      }
    }

    return exportedFiles;
  }
}
