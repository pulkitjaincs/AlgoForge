import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useUser } from '../hooks/useAuth';
import { LoadingSpinner } from './shared/LoadingSpinner';

export default function ProtectedRoute() {
  const { data: user, isLoading } = useUser();
  const location = useLocation();

  if (isLoading) {
    return <LoadingSpinner fullScreen label="Authenticating..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
