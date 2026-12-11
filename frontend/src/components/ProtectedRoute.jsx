import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function ProtectedRoute({ children, permission }) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="erp-card p-8 max-w-md mx-auto mt-12 text-center">
        <h2 className="text-lg font-semibold">Access Restricted</h2>
        <p className="text-sm mt-1" style={{ color: 'var(--color-ink-muted)' }}>
          Your role ({user.roleDisplayName}) does not have permission to open this module.
        </p>
      </div>
    );
  }

  return children;
}
