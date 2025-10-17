/**
 * Status types for Plans and Tasks
 * These match the database schema and state machine definitions
 */
export const PLAN_STATUSES = [
    'pending',
    'in_progress',
    'paused',
    'completed',
    'cancelled'
];
export const TASK_STATUSES = [
    'pending',
    'in_progress',
    'blocked',
    'completed'
];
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
export const PLAN_STATUS_TRANSITIONS = {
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
export const TASK_STATUS_TRANSITIONS = {
    pending: ['in_progress', 'blocked'],
    in_progress: ['blocked', 'completed'],
    blocked: ['pending', 'in_progress'],
    completed: []
};
//# sourceMappingURL=status.js.map