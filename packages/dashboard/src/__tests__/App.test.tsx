/**
 * App component tests
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../App.js';

// Mock the queries module
vi.mock('../api/queries.js', () => ({
  useMilestones: vi.fn(() => ({
    data: [],
    isLoading: false,
    error: null,
  })),
  usePlans: vi.fn(() => ({
    data: [],
    isLoading: false,
    error: null,
  })),
}));

describe('App', () => {
  const renderComponent = () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    );
  };

  it('renders the app header', () => {
    renderComponent();
    expect(screen.getByText('observer-workflow Dashboard')).toBeInTheDocument();
  });

  it('renders the app subtitle', () => {
    renderComponent();
    expect(screen.getByText('实时项目进度监控')).toBeInTheDocument();
  });

  it('renders the footer', () => {
    renderComponent();
    expect(screen.getByText(/observer-workflow v0.1.0/)).toBeInTheDocument();
  });
});
