import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Eye, EyeOff, ArrowRight, Mail, Lock, User, Briefcase, Building } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Logo, AppWordmark, APP_NAME, APP_FULL_NAME } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SUCURSALES, RETAIL } from '@/lib/constants';
import { useOrgPublica } from '@/lib/organizacion';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', departamento: RETAIL, cargo_id: '', area_id: '', sucursal: '', password: '' });
  // departamentos con sus áreas y cargos (los define cada departamento)
  const deptos = useOrgPublica();
  const depto = (deptos || []).find((d) => d.id === form.departamento);
  const cargos = depto?.cargos || [];
  const areas = depto?.areas || [];
  // "Tienda" sin subárea pide la sucursal; una subárea de tienda ya la trae
  const areaElegida = areas.find((a) => a.id === form.area_id);
  const enTienda = areaElegida?.clave === 'Tienda' && !areaElegida?.sucursal;
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setVal = (k) => (v) => setForm({ ...form, [k]: v });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.cargo_id) { toast.error('Selecciona un cargo'); return; }
    if (!form.area_id) { toast.error('Selecciona un área'); return; }
    if (enTienda && !form.sucursal) { toast.error('Selecciona tu tienda'); return; }
    if ((form.password || '').length < 8) { toast.error('La contraseña debe tener al menos 8 caracteres'); return; }
    setLoading(true);
    try {
      const data = await register({ ...form, sucursal: enTienda ? form.sucursal : '' });
      if (data?.token) { toast.success(`Cuenta creada. ¡Bienvenido a ${APP_NAME}!`); navigate('/'); }
      else {
        // la cuenta queda pendiente hasta que un administrador la apruebe
        toast.success(data?.message || 'Cuenta creada. Un administrador debe aprobarla antes de que puedas entrar.', { duration: 8000 });
        navigate('/login');
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Error al crear la cuenta');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 auth-bg">
      <div className="hidden lg:flex flex-col justify-between p-12">
        <Logo size="lg" />
        <div className="max-w-md">
          <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="font-heading text-5xl font-semibold text-[#1e395e] leading-[1.05]">
            Únete al equipo <span className="text-[#00a5df]">HERCO</span>.
          </motion.h1>
          <p className="mt-5 text-[#5b667a] text-lg">
            Crea tu cuenta y accede a {APP_NAME}, toda tu operación en un solo lugar.
          </p>
        </div>
        <p className="text-sm text-[#8a8b8b]">© 2026 HERCO — {APP_NAME} · {APP_FULL_NAME}</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
          className="w-full max-w-md glass rounded-[24px] border border-white/60 dark:border-white/10 shadow-float p-8">
          <div className="lg:hidden mb-6 flex flex-col items-center gap-2.5"><Logo size="md" /><AppWordmark className="text-center" /></div>
          <h2 className="font-heading text-2xl font-semibold text-foreground">Crear cuenta</h2>
          <p className="text-sm text-muted-foreground mt-1">Registra tus datos para unirte a <span className="whitespace-nowrap">{APP_NAME}</span></p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Nombre completo</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="name" data-testid="register-name-input" required value={form.name} onChange={set('name')} placeholder="Tu nombre" className="pl-10 h-11" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo corporativo</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="email" data-testid="register-email-input" type="email" required value={form.email} onChange={set('email')} placeholder="nombre@herco.com" className="pl-10 h-11" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Departamento</Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Departamento">
                {(deptos || []).map((d) => (
                  <button key={d.id} type="button" role="radio" aria-checked={form.departamento === d.id}
                    onClick={() => setForm({ ...form, departamento: d.id, cargo_id: '', area_id: '', sucursal: '' })}
                    data-testid={`register-departamento-${d.id}`}
                    className={`min-h-11 px-2 py-2 rounded-md border text-sm font-medium transition-colors ${form.departamento === d.id
                      ? 'border-[#1e395e] bg-[#1e395e] text-white' : 'border-input bg-background text-foreground hover:bg-muted'}`}>
                    {d.nombre}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cargo</Label>
                <Select value={form.cargo_id} onValueChange={setVal('cargo_id')}>
                  <SelectTrigger className="h-11" data-testid="register-position-select">
                    <div className="flex items-center gap-2 min-w-0">
                      <Briefcase className="h-4 w-4 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Selecciona" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {cargos.map((c) => <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Área</Label>
                <Select value={form.area_id} onValueChange={(v) => setForm({ ...form, area_id: v })}>
                  <SelectTrigger className="h-11" data-testid="register-area-select">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building className="h-4 w-4 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Selecciona" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {enTienda && (
              <div className="space-y-1.5">
                <Label>Tienda / Sucursal</Label>
                <Select value={form.sucursal} onValueChange={setVal('sucursal')}>
                  <SelectTrigger className="h-11" data-testid="register-sucursal-select">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building className="h-4 w-4 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Selecciona tu tienda" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {SUCURSALES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="password" data-testid="register-password-input" type={show ? 'text' : 'password'} required value={form.password} onChange={set('password')} placeholder="Mínimo 8 caracteres" className="pl-10 pr-10 h-11" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" data-testid="register-submit-button" disabled={loading}
              className="w-full h-11 bg-[#1e395e] hover:bg-[#162c49] text-white rounded-xl font-medium group">
              {loading ? 'Creando cuenta…' : <>Crear cuenta <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></>}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            ¿Ya tienes cuenta?{' '}
            <Link to="/login" className="font-medium text-[#1e395e] dark:text-[#3cbef6] hover:underline">Iniciar sesión</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
