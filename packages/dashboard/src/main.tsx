import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';

// Create QueryClient with optimized settings for dashboard
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000, // Data becomes stale after 1 second
      retry: 1, // Only retry once on failure
      refetchOnWindowFocus: true, // Refetch when user returns to tab
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
