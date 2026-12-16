import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminRoute from './components/AdminRoute.jsx';
import { Spinner } from './components/Feedback.jsx';
import LoginPage from './pages/LoginPage.jsx';

// Route-level code splitting: each page is downloaded only when first visited.
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const AccountPage = lazy(() => import('./pages/AccountPage.jsx'));
const TransferPage = lazy(() => import('./pages/TransferPage.jsx'));
const AssistantPage = lazy(() => import('./pages/AssistantPage.jsx'));
const KnowledgeBasePage = lazy(() => import('./pages/KnowledgeBasePage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="accounts/:accountId" element={<AccountPage />} />
            <Route path="transfers" element={<TransferPage />} />
            <Route path="assistant" element={<AssistantPage />} />
            <Route element={<AdminRoute />}>
              <Route path="knowledge-base" element={<KnowledgeBasePage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
