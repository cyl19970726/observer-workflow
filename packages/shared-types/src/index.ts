/**
 * Shared types for workflow-mcp monorepo
 */

export type { PlanStatus, TaskStatus, StatusTransitionMap, DependencyCheckResult } from './status.js';
export { PLAN_STATUSES, TASK_STATUSES, PLAN_STATUS_TRANSITIONS, TASK_STATUS_TRANSITIONS } from './status.js';

export type { Plan, CreatePlanInput, UpdatePlanInput } from './plan.js';

export type { Task, TaskDependency, CreateTaskInput, UpdateTaskInput } from './task.js';

// Database types
export type {
  Mvp,
  Milestone,
  MilestoneFunctionality,
  Adr,
  AdrImpact,
  Migration,
  ApprovalStatus,
  AdrStatus,
  AdrImpactType,
  CreateMvpInput,
  CreateMilestoneInput,
  CreateMilestoneFunctionalityInput,
  CreateAdrInput,
  CreateAdrImpactInput,
  CreateTaskDependencyInput,
} from './database.js';

export {
  ADR_STATUSES,
  APPROVAL_STATUSES,
  ADR_IMPACT_TYPES,
} from './database.js';
