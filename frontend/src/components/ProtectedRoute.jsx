import { Navigate, Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getStaffHomeRoute } from '../config/constants';
import { Button } from './ui/Button';
import { MorphingInfinity } from '@/components/loading-ui/morphing-infinity';

export function ProtectedRoute({ children, permission }) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return <MorphingInfinity fullScreen className="size-24" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (permission && !hasPermission(permission)) {
    const allowedHome = getStaffHomeRoute(user);
    return (
      <div className="erp-card p-8 max-w-md mx-auto mt-12 text-center space-y-3">
        <div
          className="h-12 w-12 mx-auto rounded-xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--color-warning-soft)', color: 'var(--color-warning)' }}
        >
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold">Access Restricted</h2>
        <p className="text-sm" style={{ color: 'var(--color-ink-muted)' }}>
          Your role ({user.roleDisplayName}) does not have permission to open this module.
        </p>
        <div className="pt-2 flex items-center justify-center gap-2">
          <Link to={allowedHome}>
            <Button size="sm">
              <ArrowLeft className="h-3.5 w-3.5" /> Go to Allowed Workspace
            </Button>
          </Link>
          <Link to="/">
            <Button size="sm" variant="secondary">
              Storefront
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
