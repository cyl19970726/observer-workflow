/**
 * Read Tools
 * Implements read-mvp, read-milestone, read-plan, read-task
 * Generates dynamic Markdown content from database
 */

import type { WorkflowDatabase } from '../db/index.js';
import {
  ReadMilestoneSchema,
  ReadPlanSchema,
  ReadTaskSchema,
  type ReadMilestoneInput,
  type ReadPlanInput,
  type ReadTaskInput,
} from './schemas/read.js';
import type { ToolDefinition } from './index.js';

/**
 * read-mvp tool
 * Generate MVP.md content from database (includes all milestones and functionalities)
 */
export function readMvpTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'read-mvp',
    description: 'Read MVP overview with all milestones and functionalities (generates Markdown)',
    inputSchema: ReadMilestoneSchema.pick({}), // Empty schema
    handler: async () => {
      // 1. Get MVP and all Milestones
      const mvp = db.get<{
        id: string;
        title: string;
        description: string;
      }>('SELECT * FROM mvps LIMIT 1');

      const milestones = db.query<{
        milestone: string;
        title: string;
        description: string;
        target_date: string;
        total_plans: number;
        completed_plans: number;
        progress_percentage: number;
      }>('SELECT * FROM milestones ORDER BY milestone');

      // 2. For each Milestone, get functionalities and plans
      const milestonesData = [];

      for (const milestone of milestones) {
        const functionalities = db.query<{
          id: string;
          title: string;
          description: string;
          sequence: number;
          plan_id: string | null;
        }>(
          `SELECT * FROM milestone_functionalities
           WHERE milestone = ?
           ORDER BY sequence`,
          [milestone.milestone]
        );

        const plans = db.query<{
          id: string;
          title: string;
          status: string;
        }>(
          `SELECT id, title, status FROM plans
           WHERE milestone = ?
           ORDER BY id`,
          [milestone.milestone]
        );

        milestonesData.push({
          name: milestone.milestone,
          title: milestone.title,
          total_plans: milestone.total_plans,
          completed_plans: milestone.completed_plans,
          progress: milestone.progress_percentage,
          functionalities,
          plans,
        });
      }

      // 3. Generate Markdown content
      const markdown = generateMvpMarkdown(mvp ?? null, milestonesData);

      return {
        content: markdown,
        milestones: milestonesData,
      };
    },
  };
}

/**
 * Generate MVP Markdown content
 */
function generateMvpMarkdown(
  mvp: { title: string; description: string } | null,
  milestones: Array<{
    name: string;
    title: string;
    total_plans: number;
    completed_plans: number;
    progress: number;
    functionalities: Array<{ id: string; title: string; plan_id: string | null }>;
    plans: Array<{ id: string; title: string; status: string }>;
  }>
): string {
  let markdown = `# MVP — 项目里程碑\n\n`;
  markdown += `**项目**：${mvp?.title || '（未定义）'}\n`;
  markdown += `**描述**：${mvp?.description || '（无）'}\n\n`;

  for (const milestone of milestones) {
    markdown += `## ${milestone.name}: ${milestone.title}\n\n`;
    markdown += `**进度**: ${milestone.progress}% (${milestone.completed_plans}/${milestone.total_plans} 计划完成)\n\n`;

    // Functionalities
    markdown += `### 功能清单\n\n`;
    for (const func of milestone.functionalities) {
      const icon = func.plan_id ? '✅' : '📋';
      const planLink = func.plan_id ? ` (→ ${func.plan_id})` : '';
      markdown += `- [${icon}] ${func.title}${planLink}\n`;
    }
    markdown += `\n`;

    // Plans
    markdown += `### 关联 Plans\n\n`;
    if (milestone.plans.length === 0) {
      markdown += `（暂无）\n\n`;
    } else {
      for (const plan of milestone.plans) {
        const statusIcon = getStatusIcon(plan.status);
        markdown += `- ${statusIcon} ${plan.id}: ${plan.title}\n`;
      }
      markdown += `\n`;
    }

    markdown += `---\n\n`;
  }

  return markdown;
}

/**
 * read-milestone tool
 * Generate Milestone detail Markdown (includes functionalities and plans)
 */
export function readMilestoneTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'read-milestone',
    description: 'Read milestone detail with functionalities and plans (generates Markdown)',
    inputSchema: ReadMilestoneSchema,
    handler: async (input: unknown) => {
      const validated = ReadMilestoneSchema.parse(input) as ReadMilestoneInput;

      // 1. Get Milestone
      const milestone = db.get<{
        milestone: string;
        title: string;
        description: string;
        target_date: string;
        total_plans: number;
        completed_plans: number;
        progress_percentage: number;
      }>('SELECT * FROM milestones WHERE milestone = ?', [validated.milestone]);

      if (!milestone) {
        throw new Error(`Milestone ${validated.milestone} 不存在`);
      }

      // 2. Get functionalities
      const functionalities = db.query<{
        id: string;
        title: string;
        description: string;
        sequence: number;
        plan_id: string | null;
        plan_status?: string;
      }>(
        `SELECT f.*, p.status as plan_status
         FROM milestone_functionalities f
         LEFT JOIN plans p ON f.plan_id = p.id
         WHERE f.milestone = ?
         ORDER BY f.sequence`,
        [validated.milestone]
      );

      // 3. Get plans
      const plans = db.query<{
        id: string;
        title: string;
        status: string;
        total_tasks: number;
        completed_tasks: number;
      }>(
        `SELECT
          p.*,
          COUNT(t.id) as total_tasks,
          SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed_tasks
        FROM plans p
        LEFT JOIN tasks t ON p.id = t.plan_id
        WHERE p.milestone = ?
        GROUP BY p.id
        ORDER BY p.id`,
        [validated.milestone]
      );

      // 4. Generate Markdown
      const markdown = generateMilestoneMarkdown(milestone, functionalities, plans);

      return {
        milestone,
        functionalities,
        plans,
        content: markdown,
      };
    },
  };
}

/**
 * Generate Milestone Markdown content
 */
function generateMilestoneMarkdown(
  milestone: {
    milestone: string;
    title: string;
    description: string;
    target_date: string;
    total_plans: number;
    completed_plans: number;
    progress_percentage: number;
  },
  functionalities: Array<{ id: string; title: string; plan_id: string | null; plan_status?: string }>,
  plans: Array<{ id: string; title: string; status: string; total_tasks: number; completed_tasks: number }>
): string {
  let markdown = `# ${milestone.milestone}: ${milestone.title}\n\n`;
  markdown += `**目标**: ${milestone.description || '（无）'}\n`;
  markdown += `**目标日期**: ${milestone.target_date || '（未设定）'}\n`;
  markdown += `**进度**: ${milestone.progress_percentage}% (${milestone.completed_plans}/${milestone.total_plans})\n\n`;

  markdown += `## 功能清单\n\n`;
  for (const func of functionalities) {
    const icon = func.plan_id ? '✅' : '📋';
    const status = func.plan_status ? ` (${func.plan_status})` : '';
    markdown += `- [${icon}] ${func.title}${status}\n`;
  }
  markdown += `\n`;

  markdown += `## 关联 Plans\n\n`;
  if (plans.length === 0) {
    markdown += `（暂无）\n`;
  } else {
    for (const plan of plans) {
      const statusIcon = getStatusIcon(plan.status);
      markdown += `- ${statusIcon} ${plan.id}: ${plan.title} (${plan.completed_tasks}/${plan.total_tasks} tasks)\n`;
    }
  }

  return markdown;
}

/**
 * read-plan tool
 * Generate Plan detail Markdown (includes tasks)
 */
export function readPlanTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'read-plan',
    description: 'Read plan detail with tasks (generates Markdown)',
    inputSchema: ReadPlanSchema,
    handler: async (input: unknown) => {
      const validated = ReadPlanSchema.parse(input) as ReadPlanInput;

      // 1. Get Plan
      const plan = db.get<{
        id: string;
        title: string;
        milestone: string;
        status: string;
        goal: string;
        priority: number;
        progress_percentage: number;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM plans WHERE id = ?', [validated.plan_id]);

      if (!plan) {
        throw new Error(`Plan ${validated.plan_id} 不存在`);
      }

      // 2. Get Tasks
      const tasks = db.query<{
        id: string;
        title: string;
        status: string;
        description: string;
        sequence: number;
      }>('SELECT * FROM tasks WHERE plan_id = ? ORDER BY sequence', [validated.plan_id]);

      // 3. Generate Markdown
      const markdown = generatePlanMarkdown(plan, tasks);

      return {
        plan,
        tasks,
        content: markdown,
      };
    },
  };
}

/**
 * Generate Plan Markdown content
 */
function generatePlanMarkdown(
  plan: {
    id: string;
    title: string;
    milestone: string;
    status: string;
    goal: string;
    priority: number;
    progress_percentage: number;
    created_at: string;
  },
  tasks: Array<{ id: string; title: string; status: string; description: string }>
): string {
  const statusIcon = getStatusIcon(plan.status);

  let markdown = `# ${plan.id}: ${plan.title}\n\n`;
  markdown += `> 创建日期：${plan.created_at}\n`;
  markdown += `> 里程碑：${plan.milestone}\n`;
  markdown += `> 状态：${statusIcon} ${plan.status}\n`;
  markdown += `> 优先级：P${plan.priority}\n`;
  markdown += `> 进度：${plan.progress_percentage}%\n\n`;

  markdown += `## 目标\n\n${plan.goal || '（待补充）'}\n\n`;

  markdown += `## 任务清单\n\n`;
  if (tasks.length === 0) {
    markdown += `（暂无任务）\n`;
  } else {
    for (const task of tasks) {
      const checkbox = task.status === 'completed' ? 'X' : ' ';
      const statusBadge = task.status === 'blocked' ? ' 🔒' : '';
      markdown += `- [${checkbox}] ${task.id}: ${task.title}${statusBadge}\n`;
    }
  }

  return markdown;
}

/**
 * read-task tool
 * Generate Task detail Markdown (includes dependencies)
 */
export function readTaskTool(db: WorkflowDatabase): ToolDefinition {
  return {
    name: 'read-task',
    description: 'Read task detail with dependencies (generates Markdown)',
    inputSchema: ReadTaskSchema,
    handler: async (input: unknown) => {
      const validated = ReadTaskSchema.parse(input) as ReadTaskInput;

      // 1. Get Task
      const task = db.get<{
        id: string;
        title: string;
        plan_id: string;
        status: string;
        description: string;
        sequence: number;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM tasks WHERE id = ?', [validated.task_id]);

      if (!task) {
        throw new Error(`Task ${validated.task_id} 不存在`);
      }

      // 2. Get dependencies
      const dependencies = db
        .query<{ depends_on_task_id: string }>(
          'SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?',
          [validated.task_id]
        )
        .map((d) => d.depends_on_task_id);

      // 3. Generate Markdown
      const markdown = generateTaskMarkdown(task, dependencies);

      return {
        task,
        dependencies,
        content: markdown,
      };
    },
  };
}

/**
 * Generate Task Markdown content
 */
function generateTaskMarkdown(
  task: {
    id: string;
    title: string;
    plan_id: string;
    status: string;
    description: string;
    created_at: string;
  },
  dependencies: string[]
): string {
  const statusIcon = getTaskStatusIcon(task.status);

  let markdown = `# ${task.id}: ${task.title}\n\n`;
  markdown += `> 所属计划：${task.plan_id}\n`;
  markdown += `> 状态：${statusIcon} ${task.status}\n`;
  markdown += `> 创建日期：${task.created_at}\n\n`;

  markdown += `## 描述\n\n${task.description || '（无）'}\n\n`;

  if (dependencies.length > 0) {
    markdown += `## 依赖\n\n`;
    for (const dep of dependencies) {
      markdown += `- ${dep}\n`;
    }
    markdown += `\n`;
  }

  return markdown;
}

/**
 * Helper: Get status icon for plans
 */
function getStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    pending: '📋',
    in_progress: '🔄',
    paused: '⏸️',
    completed: '✅',
    cancelled: '❌',
  };
  return icons[status] || '❓';
}

/**
 * Helper: Get status icon for tasks
 */
function getTaskStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    pending: '📋',
    in_progress: '🔄',
    blocked: '🔒',
    completed: '✅',
  };
  return icons[status] || '❓';
}

/**
 * Export all read tools
 */
export function getAllReadTools(db: WorkflowDatabase): ToolDefinition[] {
  return [readMvpTool(db), readMilestoneTool(db), readPlanTool(db), readTaskTool(db)];
}
