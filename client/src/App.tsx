import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';

import AuthLayout from './layouts/AuthLayout';
import AppLayout from './layouts/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { LoadingSpinner } from './components/shared/LoadingSpinner';

const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const RegisterPage = React.lazy(() => import('./pages/RegisterPage'));
const SheetPage = React.lazy(() => import('./pages/SheetPage'));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const ReviewPage = React.lazy(() => import('./pages/ReviewPage'));
const PracticePage = React.lazy(() => import('./pages/PracticePage'));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage'));

const DiscoverSheetsPage = React.lazy(() => import('./pages/DiscoverSheetsPage'));
const GroupsPage = React.lazy(() => import('./pages/GroupsPage'));
const StudyRoomPage = React.lazy(() => import('./pages/StudyRoomPage'));
const PublicProfilePage = React.lazy(() => import('./pages/PublicProfilePage'));
const TrashPage = React.lazy(() => import('./pages/TrashPage'));
const IntegrationsPage = React.lazy(() => import('./pages/IntegrationsPage'));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage'));
const ContestsPage = React.lazy(() => import('./pages/ContestsPage'));
const LandingPage = React.lazy(() => import('./pages/LandingPage'));
const LandingLayout = React.lazy(() => import('./layouts/LandingLayout'));

export default function App() {
  return (
    <>
      <Toaster position="top-right" richColors closeButton />
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner fullScreen />}>
          <Routes>
            {/* Public Landing & Public Discover */}
            <Route element={<LandingLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/discover"
                element={
                  <div className="max-w-7xl mx-auto px-4 md:px-6 py-6">
                    <DiscoverSheetsPage />
                  </div>
                }
              />
            </Route>

            {/* Auth Routes */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            {/* Public Profiles */}
            <Route path="/u/:username" element={<PublicProfilePage />} />

            {/* Protected App Routes */}
            <Route path="/app" element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<Navigate to="/app/dashboard" replace />} />
                <Route path="sheet" element={<SheetPage />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="contests" element={<ContestsPage />} />
                <Route path="review" element={<ReviewPage />} />
                <Route path="practice" element={<PracticePage />} />
                <Route path="practice/:questionId" element={<PracticePage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="discover" element={<DiscoverSheetsPage />} />
                <Route path="groups" element={<GroupsPage />} />
                <Route path="rooms/:roomId" element={<StudyRoomPage />} />
                <Route path="trash" element={<TrashPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="integrations" element={<IntegrationsPage />} />
              </Route>
            </Route>

            {/* Catch-all */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </>
  );
}
