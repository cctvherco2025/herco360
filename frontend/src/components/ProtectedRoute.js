import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/Logo';
import { Nieve, CargaArranqueNavidad, useNavidad } from '@/components/Navidad';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const navidad = useNavidad();

  if (loading) {
    return (
      <div className="relative isolate min-h-screen flex flex-col items-center justify-center gap-4 auth-bg">
        {navidad && <Nieve copos={30} />}
        <Logo size="lg" />
        {navidad ? <CargaArranqueNavidad /> : (
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-1/2 rounded-full bg-[#00a5df] animate-pulse" />
          </div>
        )}
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  return children;
};

export default ProtectedRoute;
