import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, EyeOff, ArrowRight, Mail, Lock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { APP_NAME } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import MarcoAcceso, { useTelefono } from '@/components/MarcoAcceso';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const telefono = useTelefono();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success(`Bienvenido a ${APP_NAME}`);
      navigate('/');
    } catch (err) {
      const detail = err?.response?.data?.detail || 'Error al iniciar sesión';
      if (err?.response?.status === 403) {
        toast.error(detail);
        if (detail.includes('pendiente')) navigate('/pending');
      } else {
        toast.error(detail);
      }
    } finally {
      setLoading(false);
    }
  };

  // formulario y enlaces: los mismos en computadora y en el teléfono
  const formulario = (
    <>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo corporativo</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input id="email" data-testid="login-email-input" type="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="nombre@herco.com" className="pl-10 h-11" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input id="password" data-testid="login-password-input" type={show ? 'text' : 'password'} required value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pl-10 pr-10 h-11" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <Button type="submit" data-testid="login-submit-button" disabled={loading}
          className="w-full h-11 bg-[#1e395e] hover:bg-[#162c49] text-white rounded-xl font-medium group">
          {loading ? 'Ingresando…' : <>Ingresar <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></>}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm">
        <Link to="/recuperar" data-testid="forgot-password-link" className="text-[#00a5df] hover:text-[#0093c7] hover:underline font-medium">¿Olvidaste tu contraseña?</Link>
      </p>

      <p className="mt-3 text-center text-sm text-muted-foreground">
        ¿No tienes cuenta?{' '}
        <Link to="/register" className="font-medium text-[#1e395e] dark:text-[#3cbef6] hover:underline">Crear usuario</Link>
      </p>
    </>
  );

  // hora del día para el saludo del teléfono
  const h = new Date().getHours();
  const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <MarcoAcceso titulo={saludo} testid="login"
      subtitulo={<>Entra a <span className="font-semibold text-white">HERCO OPS</span> y revisa tu día</>}
      etiquetas={['Formularios y auditorías', 'Activos y mantenimiento', 'Tareas y agenda']}>
      <h2 className="font-heading text-[22px] lg:text-3xl font-semibold text-foreground">Iniciar sesión</h2>
      <p className="mt-1 mb-6 lg:mb-8 text-sm text-muted-foreground">{telefono ? 'Tu sesión se queda abierta en este teléfono' : 'Tu sesión se queda abierta en esta computadora'}</p>
      {formulario}
    </MarcoAcceso>
  );
}
