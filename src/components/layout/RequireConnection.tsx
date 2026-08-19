import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';

export function RequireConnection({ children }: { children: ReactNode }) {
  const isConfigured = useAuthStore((s) => s.isConfigured);
  if (!isConfigured) return <Navigate to="/setup" replace />;
  return <>{children}</>;
}
