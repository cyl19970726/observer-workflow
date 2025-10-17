/**
 * Task CRUD Tools
 *
 * Provides 3 MCP tools for task management:
 * - create-task: Create a new task with optional dependencies
 * - update-task-status: Update task status (with cascade updates)
 * - add-task-dependency: Add dependency relationship between tasks
 */

import type { WorkflowDatabase } from '../db/index.js';
import type { StatusManager } from '../core/status-manager.js';
import type { ToolDefinition } from './index.js';
import type { Task } from '@workflow-mcp/shared-types';
import {
  CreateTaskSchema,
  UpdateTaskStatusSchema,
  AddTaskDependencySchema,
  type CreateTaskInput,
  type UpdateTaskStatusInput,
  type AddTaskDependencyInput
} from './schemas/task.js';

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Detect circular dependency using Depth-First Search (DFS)
 * Returns true if adding newDepId as a dependency of taskId would create a cycle
 *
 * Checks two directions:
 * 1. Does newDepId eventually depend on taskId? (would create immediate cycle)
 * 2. Does taskId eventually depend on newDepId? (would create reverse cycle)
 */
function detectCircularDependency(
  db: WorkflowDatabase,
  taskId: string,
  newDepId: string
): boolean {
  // Helper: Check if 'from' eventually depends on 'to'
  const dependsOn = (from: string, to: string): boolean => {
    const visited = new Set<string>();
    const stack: string[] = [from];

    while (stack.length > 0) {
      const current = stack.pop()!;

      // Found the target
      if (current === to) {
        return true;
      }

      // Skip already visited nodes
      if (visited.has(current)) {
        continue;
      }

      visited.add(current);

      // Get all dependencies of current task
      const deps = db.query<{ depends_on_task_id: string }>(
        'SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?',
        [current]
      );

      // Add all dependencies to the stack
      for (const dep of deps) {
        stack.push(dep.depends_on_task_id);
      }
    }

    return false;
  };

  // Check both directions:
  // 1. Would newDepId → ... → taskId create a cycle? (direct)
  if (dependsOn(newDepId, taskId)) {
    return true;
  }

  // 2. Would taskId → ... → newDepId create a cycle? (reverse)
  if (dependsOn(taskId, newDepId)) {
    return true;
  }

  return false;
}

/**
 * Check if all dependencies of a task are completed
 */
function checkDependenciesCompleted(
  db: WorkflowDatabase,
  taskId: string
): boolean {
  const dependencies = db.query<{ depends_on_task_id: string }>(
    'SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?',
    [taskId]
  );

  if (dependencies.length === 0) {
    return true;
  }

  return dependencies.every(dep => {
    const depTask = db.get<Task>(
      'SELECT status FROM tasks WHERE id = ?',
      [dep.depends_on_task_id]
    );
    return depTask?.status === 'completed';
  });
}

// ============================================================================
// Tool 1: create-task
// ============================================================================

/**
 * Create a new task with optional dependencies
 *
 * Features:
 * - Auto-assigns sequence number if not provided
 * - Validates all dependencies exist
 * - Detects circular dependencies
 * - Auto-blocks task if dependencies are not completed
 *
 * @throws Error if plan doesn't exist, circular dependency detected, or dependency not found
 */
export async function createTask(
  db: WorkflowDatabase,
  input: unknown
): Promise<{
  success: boolean;
  task_id: string;
  message: string;
  sequence: number;
  has_dependencies: boolean;
  auto_blocked: boolean;
}> {
  const validated = CreateTaskSchema.parse(input);

  // Validate plan exists
  const plan = db.get<{ id: string }>(
    'SELECT id FROM plans WHERE id = ?',
    [validated.plan_id]
  );

  if (!plan) {
    throw new Error(`Plan not found: ${validated.plan_id}`);
  }

  // Check if task already exists
  const existingTask = db.get<{ id: string }>(
    'SELECT id FROM tasks WHERE id = ?',
    [validated.task_id]
  );

  if (existingTask) {
    throw new Error(`Task already exists: ${validated.task_id}`);
  }

  // Validate dependencies exist and check for cycles
  if (validated.depends_on && validated.depends_on.length > 0) {
    for (const depTaskId of validated.depends_on) {
      // Check dependency exists
      const depTask = db.get<{ id: string }>(
        'SELECT id FROM tasks WHERE id = ?',
        [depTaskId]
      );

      if (!depTask) {
        throw new Error(`Dependency task not found: ${depTaskId}`);
      }

      // Check for circular dependency
      if (detectCircularDependency(db, validated.task_id, depTaskId)) {
        throw new Error(
          `Circular dependency detected: ${validated.task_id} → ${depTaskId}`
        );
      }
    }
  }

  const now = new Date().toISOString();

  // Get next sequence number
  const taskCount = db.get<{ count: number }>(
    'SELECT COUNT(*) as count FROM tasks WHERE plan_id = ?',
    [validated.plan_id]
  );

  const sequence = validated.sequence || (taskCount?.count ?? 0) + 1;

  let autoBlocked = false;

  // Create task in transaction
  autoBlocked = db.transaction(() => {
    // 1. Create the task
    db.exec(
      `INSERT INTO tasks
       (id, plan_id, title, description, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
      [
        validated.task_id,
        validated.plan_id,
        validated.title,
        validated.description || null,
        now,
        now
      ]
    );

    // 2. Add dependencies if provided
    if (validated.depends_on && validated.depends_on.length > 0) {
      for (const depTaskId of validated.depends_on) {
        db.exec(
          `INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at)
           VALUES (?, ?, ?)`,
          [validated.task_id, depTaskId, now]
        );
      }

      // 3. Check if all dependencies are completed
      const allCompleted = checkDependenciesCompleted(db, validated.task_id);

      // 4. If dependencies not completed, auto-block the task
      if (!allCompleted) {
        db.exec(
          'UPDATE tasks SET status = ? WHERE id = ?',
          ['blocked', validated.task_id]
        );
        return true; // autoBlocked = true
      }
    }
    return false; // autoBlocked = false
  });

  return {
    success: true,
    task_id: validated.task_id,
    message: `Successfully created task ${validated.task_id}${autoBlocked ? ' (auto-blocked due to incomplete dependencies)' : ''}`,
    sequence,
    has_dependencies: (validated.depends_on?.length ?? 0) > 0,
    auto_blocked: autoBlocked
  };
}

// ============================================================================
// Tool 2: update-task-status
// ============================================================================

/**
 * Update task status with validation and cascade updates
 *
 * Features:
 * - Uses StatusManager for state machine validation
 * - Auto-unblocks dependent tasks when task completes
 * - Auto-updates plan progress
 * - Returns cascade update information
 *
 * @throws Error if task not found or invalid transition
 */
export async function updateTaskStatus(
  db: WorkflowDatabase,
  statusManager: StatusManager,
  input: unknown
): Promise<{
  success: boolean;
  message: string;
  cascaded_updates: Array<{
    type: 'unblock_task' | 'plan_progress';
    target: string;
  }>;
}> {
  const validated = UpdateTaskStatusSchema.parse(input);

  // Get task
  const task = db.get<Task>(
    'SELECT * FROM tasks WHERE id = ?',
    [validated.task_id]
  );

  if (!task) {
    throw new Error(`Task not found: ${validated.task_id}`);
  }

  // Use StatusManager to transition task
  // This handles:
  // - State machine validation
  // - Dependency checking (when transitioning to in_progress)
  // - Auto-unblocking dependent tasks (when completing)
  // - Plan progress recalculation
  statusManager.transitionTask(validated.task_id, validated.status);

  // Collect cascade update information
  const cascadedUpdates: Array<{
    type: 'unblock_task' | 'plan_progress';
    target: string;
  }> = [];

  // If task completed, find tasks that were unblocked
  if (validated.status === 'completed') {
    const unblockedTasks = db.query<Task>(
      `SELECT t.* FROM tasks t
       JOIN task_dependencies td ON t.id = td.task_id
       WHERE td.depends_on_task_id = ? AND t.status = 'pending'`,
      [validated.task_id]
    );

    for (const unblockedTask of unblockedTasks) {
      cascadedUpdates.push({
        type: 'unblock_task',
        target: unblockedTask.id
      });
    }
  }

  // Plan progress is always recalculated
  cascadedUpdates.push({
    type: 'plan_progress',
    target: task.plan_id
  });

  return {
    success: true,
    message: `Successfully updated task ${validated.task_id} status to ${validated.status}`,
    cascaded_updates: cascadedUpdates
  };
}

// ============================================================================
// Tool 3: add-task-dependency
// ============================================================================

/**
 * Add a dependency relationship between two tasks
 *
 * Features:
 * - Validates both tasks exist
 * - Detects circular dependencies
 * - Auto-blocks dependent task if dependency not completed
 *
 * @throws Error if tasks not found, circular dependency, or dependency already exists
 */
export async function addTaskDependency(
  db: WorkflowDatabase,
  input: unknown
): Promise<{
  success: boolean;
  message: string;
  task_blocked: boolean;
}> {
  const validated = AddTaskDependencySchema.parse(input);

  // Validate both tasks exist
  const task = db.get<Task>(
    'SELECT * FROM tasks WHERE id = ?',
    [validated.task_id]
  );

  if (!task) {
    throw new Error(`Task not found: ${validated.task_id}`);
  }

  const depTask = db.get<Task>(
    'SELECT * FROM tasks WHERE id = ?',
    [validated.depends_on_task_id]
  );

  if (!depTask) {
    throw new Error(`Dependency task not found: ${validated.depends_on_task_id}`);
  }

  // Check if dependency already exists
  const existingDep = db.get<{ task_id: string }>(
    'SELECT task_id FROM task_dependencies WHERE task_id = ? AND depends_on_task_id = ?',
    [validated.task_id, validated.depends_on_task_id]
  );

  if (existingDep) {
    throw new Error(
      `Dependency already exists: ${validated.task_id} → ${validated.depends_on_task_id}`
    );
  }

  // Check for circular dependency
  if (detectCircularDependency(db, validated.task_id, validated.depends_on_task_id)) {
    throw new Error(
      `Circular dependency detected: ${validated.task_id} → ${validated.depends_on_task_id}`
    );
  }

  const now = new Date().toISOString();

  // Add dependency in transaction
  const taskBlocked = db.transaction(() => {
    // 1. Insert dependency relationship
    db.exec(
      `INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at)
       VALUES (?, ?, ?)`,
      [validated.task_id, validated.depends_on_task_id, now]
    );

    // 2. Check if dependency is completed
    if (depTask.status !== 'completed') {
      // Dependency not completed, block the task
      db.exec(
        'UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?',
        ['blocked', now, validated.task_id]
      );
      return true; // taskBlocked = true
    }
    return false; // taskBlocked = false
  });

  return {
    success: true,
    message: `Successfully added dependency ${validated.task_id} → ${validated.depends_on_task_id}${taskBlocked ? ' (task auto-blocked)' : ''}`,
    task_blocked: taskBlocked
  };
}

// ============================================================================
// Export All Tools
// ============================================================================

/**
 * Get all Task CRUD tools
 */
export function getAllTaskCrudTools(
  db: WorkflowDatabase,
  statusManager: StatusManager
): ToolDefinition[] {
  return [
    {
      name: 'create-task',
      description: 'Create a new task with optional dependencies. Auto-assigns sequence number and detects circular dependencies.',
      inputSchema: CreateTaskSchema,
      handler: async (input: unknown) => createTask(db, input)
    },
    {
      name: 'update-task-status',
      description: 'Update task status with state machine validation. Auto-unblocks dependent tasks and updates plan progress.',
      inputSchema: UpdateTaskStatusSchema,
      handler: async (input: unknown) => updateTaskStatus(db, statusManager, input)
    },
    {
      name: 'add-task-dependency',
      description: 'Add a dependency relationship between two tasks. Detects circular dependencies and auto-blocks dependent task.',
      inputSchema: AddTaskDependencySchema,
      handler: async (input: unknown) => addTaskDependency(db, input)
    }
  ];
}
