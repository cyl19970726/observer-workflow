/**
 * Database types for workflow-mcp
 * These types match the SQL schema defined in packages/mcp-server/src/db/schema.sql
 */
// ==============================================================================
// CONSTANTS
// ==============================================================================
export const PLAN_STATUSES = [
    'pending',
    'in_progress',
    'paused',
    'completed',
    'cancelled',
];
export const TASK_STATUSES = [
    'pending',
    'in_progress',
    'blocked',
    'completed',
];
export const ADR_STATUSES = [
    'proposed',
    'accepted',
    'deprecated',
    'superseded',
];
export const APPROVAL_STATUSES = [
    'pending_review',
    'approved',
    'rejected',
];
export const ADR_IMPACT_TYPES = [
    'document',
    'code',
    'plan',
    'process',
];
//# sourceMappingURL=database.js.map