/**
 * Plan type definitions
 */

import type { PlanStatus } from './status.js';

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
  approval_status: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatePlanInput {
  plan_id: string;
  title: string;
  milestone: string;
  goal?: string;
  priority?: number;
  functionality_id?: string;
}

export interface UpdatePlanInput {
  plan_id: string;
  status: PlanStatus;
  reason?: string;
}

export interface LinkPlanToMilestoneInput {
  plan_id: string;
  milestone: string;
}
