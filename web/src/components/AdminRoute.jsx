import { useSelector } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';
import { selectIsAdmin } from '../features/auth/authSlice.js';

/** Sends non-admin users back to the dashboard. Use inside ProtectedRoute. */
export default function AdminRoute() {
  const isAdmin = useSelector(selectIsAdmin);
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
