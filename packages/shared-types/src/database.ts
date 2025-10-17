/**
 * Database types for workflow-mcp
 * These types match the SQL schema defined in packages/mcp-server/src/db/schema.sql
 */

import type { PlanStatus, TaskStatus } from './status.js';

// ==============================================================================
// TABLE TYPES
// ==============================================================================

export interface Mvp {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  milestone: string;
  mvp_id: string;
  title: string;
  description: string | null;
  target_date: string | null;
  total_plans: number;
  completed_plans: number;
  progress_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface MilestoneFunctionality {
  id: string;
  milestone: string;
  title: string;
  description: string | null;
  sequence: number | null;
  plan_id: string | null;
  created_at: string;
  updated_at: string;
}

export type ApprovalStatus = 'pending_review' | 'approved' | 'rejected' | null;

export interface Plan {
  id: string;
  title: string;
  milestone: string;
  status: PlanStatus;
  goal: string | null;
  priority: number;
  progress_percentage: number;
  depends_on_plan_id: string | null;
  blocked_by_adr: string | null;
  blocked_at: string | null;
  cancelled_reason: string | null;
  cancelled_at: string | null;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  plan_id: string;
  title: string;
  status: TaskStatus;
  description: string | null;
  sequence: number | null;
  created_at: string;
  updated_at: string;
}

export interface TaskDependency {
  task_id: string;
  depends_on_task_id: string;
  created_at: string;
}

export type AdrStatus = 'proposed' | 'accepted' | 'deprecated' | 'superseded';

export interface Adr {
  adr_number: number;
  title: string;
  context: string;
  decision: string;
  consequences: string | null;
  status: AdrStatus;
  superseded_by: number | null;
  created_at: string;
  updated_at: string;
}

export type AdrImpactType = 'document' | 'code' | 'plan' | 'process';

export interface AdrImpact {
  id: number;
  adr_number: number;
  impact_type: AdrImpactType;
  impact_target: string;
  impact_description: string | null;
  created_at: string;
}

export interface Migration {
  version: number;
  description: string;
  applied_at: string;
}

// ==============================================================================
// INPUT TYPES (for inserts/updates)
// ==============================================================================

export interface CreateMvpInput {
  id: string;
  title: string;
  description?: string | null;
}

export interface CreateMilestoneInput {
  milestone: string;
  mvp_id: string;
  title: string;
  description?: string | null;
  target_date?: string | null;
}

export interface CreateMilestoneFunctionalityInput {
  id: string;
  milestone: string;
  title: string;
  description?: string | null;
  sequence?: number | null;
  plan_id?: string | null;
}

export interface CreatePlanInput {
  id: string;
  title: string;
  milestone: string;
  status?: PlanStatus;
  goal?: string | null;
  priority?: number;
  depends_on_plan_id?: string | null;
  blocked_by_adr?: string | null;
  approval_status?: ApprovalStatus;
}

export interface UpdatePlanInput {
  title?: string;
  status?: PlanStatus;
  goal?: string | null;
  priority?: number;
  progress_percentage?: number;
  depends_on_plan_id?: string | null;
  blocked_by_adr?: string | null;
  blocked_at?: string | null;
  cancelled_reason?: string | null;
  cancelled_at?: string | null;
  approval_status?: ApprovalStatus;
  approved_by?: string | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
}

export interface CreateTaskInput {
  id: string;
  plan_id: string;
  title: string;
  status?: TaskStatus;
  description?: string | null;
  sequence?: number | null;
}

export interface UpdateTaskInput {
  title?: string;
  status?: TaskStatus;
  description?: string | null;
  sequence?: number | null;
}

export interface CreateTaskDependencyInput {
  task_id: string;
  depends_on_task_id: string;
}

export interface CreateAdrInput {
  adr_number: number;
  title: string;
  context: string;
  decision: string;
  consequences?: string | null;
  status?: AdrStatus;
  superseded_by?: number | null;
}

export interface CreateAdrImpactInput {
  adr_number: number;
  impact_type: AdrImpactType;
  impact_target: string;
  impact_description?: string | null;
}

// ==============================================================================
// CONSTANTS
// ==============================================================================

export const PLAN_STATUSES: PlanStatus[] = [
  'pending',
  'in_progress',
  'paused',
  'completed',
  'cancelled',
];

export const TASK_STATUSES: TaskStatus[] = [
  'pending',
  'in_progress',
  'blocked',
  'completed',
];

export const ADR_STATUSES: AdrStatus[] = [
  'proposed',
  'accepted',
  'deprecated',
  'superseded',
];

export const APPROVAL_STATUSES: NonNullable<ApprovalStatus>[] = [
  'pending_review',
  'approved',
  'rejected',
];

export const ADR_IMPACT_TYPES: AdrImpactType[] = [
  'document',
  'code',
  'plan',
  'process',
];
