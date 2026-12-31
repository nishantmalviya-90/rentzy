import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ApiError } from './lib/api.ts';
import { AuthProvider } from './lib/auth.tsx';
import { ToastProvider } from './lib/toast.tsx';
import { router } from './router.tsx';
import './index.css';

const queryClient = new QueryClient({
  // api.ts already waits for a sleeping server, so a clear "no" from it is final
  defaultOptions: { queries: { staleTime: 15_000, retry: (count, err) => !(err instanceof ApiError) && count < 1 } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ToastProvider onOpen={(to) => router.navigate(to)}>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
