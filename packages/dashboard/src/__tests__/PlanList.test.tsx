/**
 * PlanList component tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlanList } from '../components/PlanList.js';
import type { Plan } from '@workflow-mcp/shared-types';

// Mock the queries module
vi.mock('../api/queries.js', () => ({
  usePlans: vi.fn(),
}));

import { usePlans } from '../api/queries.js';

describe('PlanList', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    vi.clearAllMocks();
  });

  const renderComponent = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <PlanList />
      </QueryClientProvider>
    );
  };

  it('should display loading state', () => {
    vi.mocked(usePlans).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('should display error state', () => {
    vi.mocked(usePlans).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Database error'),
    } as any);

    renderComponent();

    expect(screen.getByText(/错误：Database error/)).toBeInTheDocument();
  });

  it('should display empty state when no plans', () => {
    vi.mocked(usePlans).mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('暂无计划数据')).toBeInTheDocument();
  });

  it('should render plans in table format', () => {
    const mockPlans: Plan[] = [
      {
        id: 'M1-001',
        title: 'Setup Monorepo',
        milestone: 'M1',
        status: 'completed',
        priority: 0,
        goal: 'Initialize project structure',
        progress_percentage: 100,
        depends_on_plan_id: null,
        blocked_by_adr: null,
        blocked_at: null,
        cancelled_reason: null,
        cancelled_at: null,
        approval_status: 'approved',
        approved_by: null,
        approved_at: null,
        rejection_reason: null,
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
      {
        id: 'M2-001',
        title: 'Implement MVP Tools',
        milestone: 'M2',
        status: 'in_progress',
        priority: 1,
        goal: 'Create MVP management tools',
        progress_percentage: 50,
        depends_on_plan_id: null,
        blocked_by_adr: null,
        blocked_at: null,
        cancelled_reason: null,
        cancelled_at: null,
        approval_status: null,
        approved_by: null,
        approved_at: null,
        rejection_reason: null,
        created_at: '2025-10-10T00:00:00Z',
        updated_at: '2025-10-17T00:00:00Z',
      },
    ];

    vi.mocked(usePlans).mockReturnValue({
      data: mockPlans,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    // Check table headers
    expect(screen.getByText('状态')).toBeInTheDocument();
    expect(screen.getByText('计划 ID')).toBeInTheDocument();
    expect(screen.getByText('标题')).toBeInTheDocument();

    // Check plan data
    expect(screen.getByText('M1-001')).toBeInTheDocument();
    expect(screen.getByText('Setup Monorepo')).toBeInTheDocument();
    expect(screen.getByText('M2-001')).toBeInTheDocument();
    expect(screen.getByText('Implement MVP Tools')).toBeInTheDocument();

    // Check progress
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('should display milestone badges', () => {
    const mockPlans: Plan[] = [
      {
        id: 'M1-001',
        title: 'Test Plan',
        milestone: 'M1',
        status: 'pending',
        goal: null,
        priority: 1,
        progress_percentage: 0,
        depends_on_plan_id: null,
        blocked_by_adr: null,
        blocked_at: null,
        cancelled_reason: null,
        cancelled_at: null,
        approval_status: null,
        approved_by: null,
        approved_at: null,
        rejection_reason: null,
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
    ];

    vi.mocked(usePlans).mockReturnValue({
      data: mockPlans,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('M1')).toBeInTheDocument();
  });

  it('should display priority badges', () => {
    const mockPlans: Plan[] = [
      {
        id: 'M1-001',
        title: 'High Priority Plan',
        milestone: 'M1',
        status: 'in_progress',
        goal: null,
        priority: 0,
        progress_percentage: 0,
        depends_on_plan_id: null,
        blocked_by_adr: null,
        blocked_at: null,
        cancelled_reason: null,
        cancelled_at: null,
        approval_status: null,
        approved_by: null,
        approved_at: null,
        rejection_reason: null,
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
    ];

    vi.mocked(usePlans).mockReturnValue({
      data: mockPlans,
      isLoading: false,
      error: null,
    } as any);

    const { container } = renderComponent();

    // Check for priority badge class
    expect(container.querySelector('.priority-badge')).toBeTruthy();
  });
});
