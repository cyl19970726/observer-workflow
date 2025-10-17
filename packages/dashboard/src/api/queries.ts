/**
 * React Query hooks for workflow data
 *
 * These hooks use WorkflowClient to fetch data and manage caching with React Query.
 * Data is automatically refetched every 5 seconds to stay up-to-date.
 */

import { useQuery } from '@tanstack/react-query';
import { WorkflowClient, type PlanFilter } from './client.js';

// Get database path from environment variable or use default
// Note: In production, this should be configured via environment variables
const DB_PATH = (import.meta as any).env?.VITE_DB_PATH || 'workflow.db';

// Create a singleton client instance
const client = new WorkflowClient(DB_PATH);

/**
 * Hook to fetch all milestones
 *
 * Auto-refetches every 5 seconds
 */
export function useMilestones() {
  return useQuery({
    queryKey: ['milestones'],
    queryFn: () => client.getMilestones(),
    refetchInterval: 5000, // Auto-refresh every 5 seconds
  });
}

/**
 * Hook to fetch plans with optional filtering
 *
 * @param filter - Optional filter for milestone and status
 *
 * Auto-refetches every 5 seconds
 */
export function usePlans(filter?: PlanFilter) {
  return useQuery({
    queryKey: ['plans', filter],
    queryFn: () => client.getPlans(filter),
    refetchInterval: 5000,
  });
}

/**
 * Hook to fetch tasks for a specific plan
 *
 * @param planId - Plan ID
 *
 * Auto-refetches every 5 seconds
 */
export function useTasks(planId: string) {
  return useQuery({
    queryKey: ['tasks', planId],
    queryFn: () => client.getTasks(planId),
    refetchInterval: 5000,
    enabled: !!planId, // Only fetch if planId is provided
  });
}

/**
 * Hook to fetch task summary for a specific plan
 *
 * @param planId - Plan ID
 *
 * Auto-refetches every 5 seconds
 */
export function useTaskSummary(planId: string) {
  return useQuery({
    queryKey: ['task-summary', planId],
    queryFn: () => client.getTaskSummary(planId),
    refetchInterval: 5000,
    enabled: !!planId,
  });
}

/**
 * Hook to fetch the MVP record
 *
 * Auto-refetches every 5 seconds
 */
export function useMvp() {
  return useQuery({
    queryKey: ['mvp'],
    queryFn: () => client.getMvp(),
    refetchInterval: 5000,
  });
}
