/**
 * Status types for Plans and Tasks
 * These match the database schema and state machine definitions
 */

// ==============================================================================
// STATUS TYPES
// ==============================================================================

export type PlanStatus =
  | 'pending'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'cancelled';

export type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'blocked'
  | 'completed';

export const PLAN_STATUSES: readonly PlanStatus[] = [
  'pending',
  'in_progress',
  'paused',
  'completed',
  'cancelled'
] as const;

export const TASK_STATUSES: readonly TaskStatus[] = [
  'pending',
  'in_progress',
  'blocked',
  'completed'
] as const;

// ==============================================================================
// STATE TRANSITION RULES
// ==============================================================================

/**
 * Generic status transition map type
 * Maps each status to a list of valid next statuses
 */
export type StatusTransitionMap<T extends string> = {
  [K in T]: T[];
};

/**
 * Plan status transition rules
 *
 * State machine:
 * - pending → in_progress, cancelled
 * - in_progress → paused, completed, cancelled
 * - paused → in_progress, cancelled
 * - completed → (terminal state)
 * - cancelled → (terminal state)
 */
export const PLAN_STATUS_TRANSITIONS: StatusTransitionMap<PlanStatus> = {
  pending: ['in_progress', 'cancelled'],
  in_progress: ['paused', 'completed', 'cancelled'],
  paused: ['in_progress', 'cancelled'],
  completed: [],
  cancelled: []
};

/**
 * Task status transition rules
 *
 * State machine:
 * - pending → in_progress, blocked
 * - in_progress → blocked, completed
 * - blocked → pending, in_progress
 * - completed → (terminal state)
 */
export const TASK_STATUS_TRANSITIONS: StatusTransitionMap<TaskStatus> = {
  pending: ['in_progress', 'blocked'],
  in_progress: ['blocked', 'completed'],
  blocked: ['pending', 'in_progress'],
  completed: []
};

// ==============================================================================
// DEPENDENCY CHECK RESULT
// ==============================================================================

/**
 * Result of a dependency check
 * Used to determine if a Plan or Task can start
 */
export interface DependencyCheckResult {
  /** Whether the item can proceed (all dependencies satisfied) */
  canProceed: boolean;
  /** List of IDs that are blocking this item */
  blockedBy: string[];
  /** Optional human-readable message explaining the blockage */
  message?: string;
}
