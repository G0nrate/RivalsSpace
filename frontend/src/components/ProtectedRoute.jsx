import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';

export default function ProtectedRoute({ children, requireAdmin, requireOrganizer }) {
  const { user, token } = useAuthStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Даём zustand один тик чтобы восстановить данные из localStorage
    setReady(true);
  }, []);

  if (!ready) return null;

  if (!token || !user) return <Navigate to="/login" replace />;
  if (requireAdmin && !user.isAdmin) return <Navigate to="/" replace />;
  if (requireOrganizer && !user.isOrganizer) return <Navigate to="/" replace />;

  return children;
}
