/**
 * MilestoneProgress component tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MilestoneProgress } from '../components/MilestoneProgress.js';
import type { Milestone } from '@workflow-mcp/shared-types';

// Mock the queries module
vi.mock('../api/queries.js', () => ({
  useMilestones: vi.fn(),
}));

import { useMilestones } from '../api/queries.js';

describe('MilestoneProgress', () => {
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
        <MilestoneProgress />
      </QueryClientProvider>
    );
  };

  it('should display loading state', () => {
    vi.mocked(useMilestones).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('should display error state', () => {
    vi.mocked(useMilestones).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Database error'),
    } as any);

    renderComponent();

    expect(screen.getByText(/错误：Database error/)).toBeInTheDocument();
  });

  it('should display empty state when no milestones', () => {
    vi.mocked(useMilestones).mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('暂无里程碑数据')).toBeInTheDocument();
  });

  it('should render milestones with progress', () => {
    const mockMilestones: Milestone[] = [
      {
        milestone: 'M1',
        mvp_id: 'mvp-001',
        title: '基础设施',
        description: 'Setup monorepo',
        total_plans: 5,
        completed_plans: 3,
        progress_percentage: 60,
        target_date: '2025-10-20',
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
      {
        milestone: 'M2',
        mvp_id: 'mvp-001',
        title: '核心功能',
        description: 'Core features',
        total_plans: 10,
        completed_plans: 0,
        progress_percentage: 0,
        target_date: '2025-11-15',
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
    ];

    vi.mocked(useMilestones).mockReturnValue({
      data: mockMilestones,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    // Check milestone titles
    expect(screen.getByText(/M1: 基础设施/)).toBeInTheDocument();
    expect(screen.getByText(/M2: 核心功能/)).toBeInTheDocument();

    // Check progress percentages
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();

    // Check statistics (use getAllByText because there are multiple milestones)
    expect(screen.getAllByText('总计划').length).toBeGreaterThan(0);
    expect(screen.getAllByText('已完成').length).toBeGreaterThan(0);
  });

  it('should display target date if provided', () => {
    const mockMilestones: Milestone[] = [
      {
        milestone: 'M1',
        mvp_id: 'mvp-001',
        title: '基础设施',
        description: 'Setup',
        total_plans: 5,
        completed_plans: 5,
        progress_percentage: 100,
        target_date: '2025-10-20',
        created_at: '2025-10-01T00:00:00Z',
        updated_at: '2025-10-15T00:00:00Z',
      },
    ];

    vi.mocked(useMilestones).mockReturnValue({
      data: mockMilestones,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('2025-10-20')).toBeInTheDocument();
  });
});
