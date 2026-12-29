import '@fontsource-variable/mona-sans/wdth.css';
import './styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { Shell } from './components/Shell';
import { ApiError } from './lib/api';
import { ToastProvider } from './lib/toast';
import { Crash } from './pages/Crash';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { NotesPage } from './pages/NotesPage';
import { TimePage } from './pages/TimePage';
import { WeavePage } from './pages/WeavePage';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // A waking database answers 503 for a few seconds. Other client errors will not fix themselves.
      retry: (count, err) => count < 6 && (!(err instanceof ApiError) || err.status === 0 || err.status >= 500),
      retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 5_000),
    },
  },
});

const router = createBrowserRouter([
  { path: '/', element: <LandingPage />, errorElement: <Crash /> },
  {
    element: <Shell />,
    errorElement: <Crash />,
    children: [
      { path: 'home', element: <HomePage /> },
      { path: 'notes/:id?', element: <NotesPage /> },
      { path: 'weave', element: <WeavePage /> },
      { path: 'time', element: <TimePage /> },
      { path: '*', element: <Navigate to="/home" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>
);
