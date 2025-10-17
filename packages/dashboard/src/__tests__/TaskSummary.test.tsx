/**
 * TaskSummary component tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TaskSummary } from '../components/TaskSummary.js';
import type { TaskSummary as TaskSummaryType } from '../api/client.js';

// Mock the queries module
vi.mock('../api/queries.js', () => ({
  useTaskSummary: vi.fn(),
}));

import { useTaskSummary } from '../api/queries.js';

describe('TaskSummary', () => {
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

  const renderComponent = (planId: string = 'M1-001') => {
    return render(
      <QueryClientProvider client={queryClient}>
        <TaskSummary planId={planId} />
      </QueryClientProvider>
    );
  };

  it('should display loading state', () => {
    vi.mocked(useTaskSummary).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('should display error state', () => {
    vi.mocked(useTaskSummary).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Database error'),
    } as any);

    renderComponent();

    expect(screen.getByText(/错误：Database error/)).toBeInTheDocument();
  });

  it('should display empty state when no data', () => {
    vi.mocked(useTaskSummary).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('暂无任务数据')).toBeInTheDocument();
  });

  it('should render task summary statistics', () => {
    const mockSummary: TaskSummaryType = {
      total: 10,
      completed: 5,
      in_progress: 3,
      pending: 2,
      blocked: 0,
    };

    vi.mocked(useTaskSummary).mockReturnValue({
      data: mockSummary,
      isLoading: false,
      error: null,
    } as any);

    renderComponent('M1-001');

    // Check plan ID in title
    expect(screen.getByText(/任务汇总 - M1-001/)).toBeInTheDocument();

    // Check stat cards
    expect(screen.getByText('总任务')).toBeInTheDocument();
    expect(screen.getByText('已完成')).toBeInTheDocument();
    expect(screen.getByText('进行中')).toBeInTheDocument();
    expect(screen.getByText('待执行')).toBeInTheDocument();

    // Check values
    expect(screen.getByText('10')).toBeInTheDocument(); // total
    expect(screen.getByText('5')).toBeInTheDocument();  // completed
    expect(screen.getByText('3')).toBeInTheDocument();  // in_progress
    expect(screen.getByText('2')).toBeInTheDocument();  // pending
  });

  it('should calculate completion rate correctly', () => {
    const mockSummary: TaskSummaryType = {
      total: 10,
      completed: 5,
      in_progress: 3,
      pending: 2,
      blocked: 0,
    };

    vi.mocked(useTaskSummary).mockReturnValue({
      data: mockSummary,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('should show blocked tasks when present', () => {
    const mockSummary: TaskSummaryType = {
      total: 10,
      completed: 4,
      in_progress: 3,
      pending: 1,
      blocked: 2,
    };

    vi.mocked(useTaskSummary).mockReturnValue({
      data: mockSummary,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('阻塞中')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('should handle zero tasks', () => {
    const mockSummary: TaskSummaryType = {
      total: 0,
      completed: 0,
      in_progress: 0,
      pending: 0,
      blocked: 0,
    };

    vi.mocked(useTaskSummary).mockReturnValue({
      data: mockSummary,
      isLoading: false,
      error: null,
    } as any);

    renderComponent();

    expect(screen.getByText('0%')).toBeInTheDocument();
  });
});
