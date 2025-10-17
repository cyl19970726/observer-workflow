/**
 * StatusManager - Manages state transitions for Plans and Tasks
 *
 * Features:
 * - State transition validation
 * - Dependency resolution
 * - Cascade updates (Task → Plan → Milestone)
 * - Automatic unblocking of dependent tasks
 */

import type { WorkflowDatabase } from '../db/index.js';
import type {
  DependencyCheckResult,
  Plan,
  Task,
  PlanStatus,
  TaskStatus,
  Milestone
} from '@workflow-mcp/shared-types';
import {
  PLAN_STATUS_TRANSITIONS,
  TASK_STATUS_TRANSITIONS
} from '@workflow-mcp/shared-types';

export class StatusManager {
  constructor(private db: WorkflowDatabase) {}

  // ============================================================
  // Plan Status Management
  // ============================================================

  /**
   * Check if a plan status transition is valid
   */
  canTransitionPlan(from: PlanStatus, to: PlanStatus): boolean {
    const validTransitions = PLAN_STATUS_TRANSITIONS[from] as PlanStatus[];
    return validTransitions.includes(to);
  }

  /**
   * Get list of valid transitions from current plan status
   */
  getPlanValidTransitions(status: PlanStatus): PlanStatus[] {
    return PLAN_STATUS_TRANSITIONS[status] as PlanStatus[];
  }

  /**
   * Transition a plan to a new status
   * Validates transition rules and dependencies
   * Triggers cascade updates to milestone progress
   *
   * @throws Error if transition is invalid or dependencies not satisfied
   */
  transitionPlan(planId: string, toStatus: PlanStatus): void {
    const plan = this.db.get<Plan>(
      'SELECT * FROM plans WHERE id = ?',
      [planId]
    );

    if (!plan) {
      throw new Error(`Plan not found: ${planId}`);
    }

    // Validate transition
    if (!this.canTransitionPlan(plan.status, toStatus)) {
      throw new Error(
        `Invalid transition: ${plan.status} → ${toStatus} for plan ${planId}`
      );
    }

    // Check dependencies when starting a plan
    if (toStatus === 'in_progress') {
      const depCheck = this.checkPlanDependencies(planId);
      if (!depCheck.canProceed) {
        throw new Error(
          `Cannot start plan ${planId}: ${depCheck.message || 'blocked by ' + depCheck.blockedBy.join(', ')}`
        );
      }
    }

    // Update plan status
    this.db.exec(
      `UPDATE plans SET status = ?, updated_at = datetime('now') WHERE id = ?`,
      [toStatus, planId]
    );

    // Trigger cascade update to milestone
    this.recalculateMilestoneProgress(plan.milestone);
  }

  /**
   * Check if a plan's dependencies are satisfied
   */
  checkPlanDependencies(planId: string): DependencyCheckResult {
    const plan = this.db.get<Plan>(
      'SELECT depends_on_plan_id FROM plans WHERE id = ?',
      [planId]
    );

    if (!plan || !plan.depends_on_plan_id) {
      return { canProceed: true, blockedBy: [] };
    }

    const depPlan = this.db.get<Plan>(
      'SELECT id, status FROM plans WHERE id = ?',
      [plan.depends_on_plan_id]
    );

    if (!depPlan || depPlan.status !== 'completed') {
      return {
        canProceed: false,
        blockedBy: [plan.depends_on_plan_id],
        message: `Blocked by plan: ${plan.depends_on_plan_id} (status: ${depPlan?.status || 'not found'})`
      };
    }

    return { canProceed: true, blockedBy: [] };
  }

  /**
   * Check if a plan can be started (dependencies satisfied + valid transition)
   */
  canStartPlan(planId: string): boolean {
    const plan = this.db.get<Plan>(
      'SELECT status FROM plans WHERE id = ?',
      [planId]
    );

    if (!plan) return false;

    // Check if transition to in_progress is valid
    if (!this.canTransitionPlan(plan.status, 'in_progress')) {
      return false;
    }

    // Check dependencies
    const depCheck = this.checkPlanDependencies(planId);
    return depCheck.canProceed;
  }

  // ============================================================
  // Task Status Management
  // ============================================================

  /**
   * Check if a task status transition is valid
   */
  canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
    const validTransitions = TASK_STATUS_TRANSITIONS[from] as TaskStatus[];
    return validTransitions.includes(to);
  }

  /**
   * Get list of valid transitions from current task status
   */
  getTaskValidTransitions(status: TaskStatus): TaskStatus[] {
    return TASK_STATUS_TRANSITIONS[status] as TaskStatus[];
  }

  /**
   * Transition a task to a new status
   * Validates transition rules and dependencies
   * Triggers cascade updates (unblock dependent tasks, update plan progress)
   *
   * @throws Error if transition is invalid or dependencies not satisfied
   */
  transitionTask(taskId: string, toStatus: TaskStatus): void {
    const task = this.db.get<Task>(
      'SELECT * FROM tasks WHERE id = ?',
      [taskId]
    );

    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    // Validate transition
    if (!this.canTransitionTask(task.status, toStatus)) {
      throw new Error(
        `Invalid transition: ${task.status} → ${toStatus} for task ${taskId}`
      );
    }

    // Check dependencies when starting a task
    if (toStatus === 'in_progress') {
      const depCheck = this.checkTaskDependencies(taskId);
      if (!depCheck.canProceed) {
        throw new Error(
          `Cannot start task ${taskId}: ${depCheck.message || 'blocked by ' + depCheck.blockedBy.join(', ')}`
        );
      }
    }

    // Update task status
    this.db.exec(
      `UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?`,
      [toStatus, taskId]
    );

    // Trigger cascade updates
    if (toStatus === 'completed') {
      this.onTaskCompleted(taskId);
    }

    // Update plan progress
    this.recalculatePlanProgress(task.plan_id);
  }

  /**
   * Check if a task's dependencies are satisfied
   */
  checkTaskDependencies(taskId: string): DependencyCheckResult {
    const dependencies = this.db.query<{ depends_on_task_id: string }>(
      'SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?',
      [taskId]
    );

    if (dependencies.length === 0) {
      return { canProceed: true, blockedBy: [] };
    }

    const blockedBy: string[] = [];
    for (const dep of dependencies) {
      const depTask = this.db.get<Task>(
        'SELECT id, status FROM tasks WHERE id = ?',
        [dep.depends_on_task_id]
      );

      if (!depTask || depTask.status !== 'completed') {
        blockedBy.push(dep.depends_on_task_id);
      }
    }

    return {
      canProceed: blockedBy.length === 0,
      blockedBy,
      message: blockedBy.length > 0
        ? `Blocked by tasks: ${blockedBy.join(', ')}`
        : undefined
    };
  }

  /**
   * Check if a task can be started (dependencies satisfied + valid transition)
   */
  canStartTask(taskId: string): boolean {
    const task = this.db.get<Task>(
      'SELECT status FROM tasks WHERE id = ?',
      [taskId]
    );

    if (!task) return false;

    // Check if transition to in_progress is valid
    if (!this.canTransitionTask(task.status, 'in_progress')) {
      return false;
    }

    // Check dependencies
    const depCheck = this.checkTaskDependencies(taskId);
    return depCheck.canProceed;
  }

  // ============================================================
  // Cascade Updates
  // ============================================================

  /**
   * Handle task completion event
   * Attempts to unblock dependent tasks
   */
  private onTaskCompleted(taskId: string): void {
    // Find all tasks that depend on this completed task
    const blockedTasks = this.db.query<Task>(
      `SELECT t.* FROM tasks t
       JOIN task_dependencies td ON t.id = td.task_id
       WHERE td.depends_on_task_id = ? AND t.status = 'blocked'`,
      [taskId]
    );

    // Try to unblock each blocked task
    for (const blockedTask of blockedTasks) {
      const depCheck = this.checkTaskDependencies(blockedTask.id);
      if (depCheck.canProceed) {
        // All dependencies satisfied, unblock the task
        this.db.exec(
          `UPDATE tasks SET status = 'pending', updated_at = datetime('now') WHERE id = ?`,
          [blockedTask.id]
        );
      }
    }
  }

  /**
   * Recalculate plan progress based on completed tasks
   * Automatically completes the plan if all tasks are done
   */
  private recalculatePlanProgress(planId: string): void {
    const stats = this.db.get<{ total: number; completed: number }>(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
       FROM tasks
       WHERE plan_id = ?`,
      [planId]
    );

    if (!stats || stats.total === 0) {
      return;
    }

    const percentage = Math.round((stats.completed / stats.total) * 100);

    this.db.exec(
      `UPDATE plans SET progress_percentage = ?, updated_at = datetime('now') WHERE id = ?`,
      [percentage, planId]
    );

    // Auto-complete plan if all tasks are done
    if (percentage === 100) {
      const plan = this.db.get<Plan>(
        'SELECT status, milestone FROM plans WHERE id = ?',
        [planId]
      );

      if (plan && plan.status === 'in_progress') {
        this.db.exec(
          `UPDATE plans SET status = 'completed', updated_at = datetime('now') WHERE id = ?`,
          [planId]
        );

        // Update milestone progress
        this.recalculateMilestoneProgress(plan.milestone);
      }
    }
  }

  /**
   * Recalculate milestone progress based on completed plans
   */
  private recalculateMilestoneProgress(milestone: string): void {
    const stats = this.db.get<{ total: number; completed: number }>(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed
       FROM plans
       WHERE milestone = ?`,
      [milestone]
    );

    if (!stats || stats.total === 0) {
      return;
    }

    const percentage = Math.round((stats.completed / stats.total) * 100);

    this.db.exec(
      `UPDATE milestones
       SET total_plans = ?, completed_plans = ?, progress_percentage = ?, updated_at = datetime('now')
       WHERE milestone = ?`,
      [stats.total, stats.completed, percentage, milestone]
    );
  }
}
