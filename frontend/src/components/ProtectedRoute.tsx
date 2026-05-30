/**
 * ProtectedRoute Component
 * 
 * Restricts access to authenticated users with optional role-based filtering.
 * Handles session expiry events and redirects to auth page.
 */

import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requiredMode?: 'explorer' | 'classroom';
}

export default function ProtectedRoute({ children, allowedRoles, requiredMode }: ProtectedRouteProps) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();
  const navigate = useNavigate();

  // Listen for session expired events (from API interceptor)
  useEffect(() => {
    const handleSessionExpired = () => {
      logout();
      navigate('/auth', { state: { from: location, expired: true }, replace: true });
    };

    window.addEventListener('auth:session-expired', handleSessionExpired);
    return () => window.removeEventListener('auth:session-expired', handleSessionExpired);
  }, [logout, navigate, location]);

  if (!isAuthenticated) {
    // Redirect to login, save attempted location for post-auth redirect
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role as UserRole)) {
    // User is authenticated but doesn't have required role
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white p-8">
        <div className="max-w-md text-center">
          <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold mb-3">Accès refusé</h1>
          <p className="text-slate-400 mb-2">
            Votre rôle <span className="text-cyan-300 font-medium">({user.role})</span> ne vous permet
            pas d'accéder à cette ressource.
          </p>
          <p className="text-sm text-slate-500 mb-6">
            Rôles requis : {allowedRoles.join(', ')}
          </p>
          <button
            onClick={() => navigate('/explorer')}
            className="rounded-xl border border-white/10 bg-white/5 px-6 py-2.5 text-sm text-white transition hover:bg-white/10"
          >
            Aller à l'Explorateur
          </button>
        </div>
      </div>
    );
  }

  if (requiredMode && user) {
    const userMode = user.preferredMode || 'explorer';
    if (userMode !== requiredMode) {
      // User is on wrong mode — allow access but show info
      // (We don't block, just inform)
    }
  }

  return <>{children}</>;
}
