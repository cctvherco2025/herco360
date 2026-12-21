import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/Logo';
import { CargaNocheNavidad, useNavidad } from '@/components/Navidad';
import Estrellas from '@/components/Estrellas';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const navidad = useNavidad();

  if (loading) {
    // noche estrellada como el login; en temporada, con el trineo de Santa
    if (navidad) return <CargaNocheNavidad logo={<Logo size="lg" />} />;
    return (
      <div className="relative isolate flex min-h-[100dvh] flex-col items-center justify-center gap-5 overflow-hidden bg-[radial-gradient(120%_90%_at_70%_0%,#2a4f7f_0%,#1e395e_45%,#122640_100%)]">
        <Estrellas cantidad={90} brillantes={6} />
        <div className="relative"><Logo size="lg" /></div>
        <div className="relative h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#00a5df]" />
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  return children;
};

export default ProtectedRoute;
