import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../lib/api';
import { setTimeFormat } from '@/lib/time';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

// Fecha (ms) en que se emitió el token, leída de adentro del token
const emitidoEl = (token) => {
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).iat * 1000; } catch { return 0; }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    const token = localStorage.getItem('herco_token');
    if (!token) { setLoading(false); return; }
    let reintentar = false;
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
      // sesión larga: si el token tiene más de un día, se pide uno nuevo (dura otros 60 días)
      if (Date.now() - emitidoEl(token) > 24 * 3600 * 1000) {
        api.post('/auth/renovar').then(({ data: r }) => { if (r?.token) localStorage.setItem('herco_token', r.token); }).catch(() => {});
      }
    } catch (e) {
      // solo se cierra la sesión si el servidor dice que el token ya no vale (401);
      // si no hay internet o el servidor se está reiniciando, se queda la sesión
      if (e?.response?.status === 401) {
        localStorage.removeItem('herco_token');
        setUser(null);
      } else {
        reintentar = true; // sigue "cargando" y vuelve a probar en 5 s
      }
    } finally {
      if (reintentar) setTimeout(loadMe, 5000);
      else setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => { setTimeFormat(user?.time_format || '24h'); }, [user]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('herco_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    if (data.token) {
      localStorage.setItem('herco_token', data.token);
      setUser(data.user);
    }
    return data;
  };

  const logout = () => {
    localStorage.removeItem('herco_token');
    setUser(null);
    window.location.href = '/login';
  };

  const refreshUser = async () => {
    try { const { data } = await api.get('/auth/me'); setUser(data); } catch (e) {}
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};
