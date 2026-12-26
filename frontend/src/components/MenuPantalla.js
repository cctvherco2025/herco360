import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, Moon, Sun, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { esSuperAdmin, puede } from '@/lib/constants';
import { useMenuItems } from '@/components/Sidebar';
import { Gorrito, Nieve, useNavidad } from '@/components/Navidad';
import Estrellas from '@/components/Estrellas';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

// Pantalla «Menú» del teléfono (como la de Facebook): se abre con «Más» de la barra
// de abajo y ocupa toda la pantalla encima de la barra. Muestra la persona arriba y
// cada sección como un cuadro con su icono; los grupos (ej. Mantenimiento) salen con
// su título y sus cuadros. Las líneas y permisos son los mismos del menú lateral.
function Cuadro({ item, onIr }) {
  return (
    <button type="button" onClick={() => onIr(item.to)} data-testid={`menu-pantalla-${item.testid || item.to}`}
      className="relative flex min-h-[84px] flex-col items-start justify-between gap-2 rounded-2xl border bg-card p-3 text-left shadow-xs active:scale-[0.98] transition-transform">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[rgba(0,165,223,0.12)] text-[#1e395e] dark:text-[#3cbef6]">
        <item.icon className="h-[19px] w-[19px]" />
      </span>
      <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-foreground">{item.label}</span>
      {item.count > 0 && (
        <span className="absolute right-2.5 top-2.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-[#dc2626] px-1.5 text-[11px] font-semibold text-white">{item.count}</span>
      )}
    </button>
  );
}

export default function MenuPantalla({ onCerrar }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const navidad = useNavidad();
  const items = useMenuItems();
  const ir = (to) => { onCerrar(); navigate(to, { replace: true }); }; // ocupa el paso que agregó el menú (useAtrasCierra)

  // Escape cierra el menú (el «atrás» del teléfono, en AppLayout)
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCerrar]);

  const sueltos = items.filter((i) => !i.children);
  const grupos = items.filter((i) => i.children?.length);

  return (
    <motion.div role="dialog" aria-label="Menú" data-testid="menu-pantalla"
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.18 }}
      className="lg:hidden fixed inset-x-0 top-0 z-[41] overflow-y-auto overscroll-contain bg-background"
      style={{ bottom: 'var(--barra-abajo, 0px)' }}>
      {/* franja azul con cielo estrellado (como la barra de arriba y el login) */}
      <div className="relative isolate overflow-hidden bg-[radial-gradient(120%_140%_at_70%_0%,#2a4f7f_0%,#1e395e_45%,#142a47_100%)] pb-10 pt-[calc(env(safe-area-inset-top,0px)+16px)]">
        <Estrellas cantidad={60} brillantes={5} semilla={11} />
        {navidad && <Nieve copos={18} />}
        <div className="relative mx-auto max-w-xl px-4">
          <h1 className="mb-7 text-2xl font-bold text-white">Menú</h1>

          {/* persona */}
          <div className="flex items-center gap-3">
            <span className="relative shrink-0">
              {navidad && <Gorrito className="left-1/2 -top-[24px] h-[34px] w-[46px] -translate-x-1/2" />}
              <Avatar className="h-12 w-12 ring-2 ring-white/70">
                <AvatarImage src={user?.avatar_url} alt={user?.name} />
                <AvatarFallback>{user?.name?.[0]}</AvatarFallback>
              </Avatar>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-semibold text-white">{user?.name}</p>
              <p className="truncate text-xs text-[#8fd3f5]">{esSuperAdmin(user) ? 'Super admin' : user?.role === 'admin' ? 'Administrador' : user?.position || 'Usuario'}</p>
            </div>
          </div>

          {puede(user, 'agenda') && <button type="button" onClick={() => ir('/agenda?new=1')} data-testid="menu-pantalla-nueva"
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-[#1e395e] shadow-card active:scale-[0.98]">
            <Plus className="h-4 w-4" /> Nueva actividad
          </button>}
        </div>
      </div>

      <div className="relative z-10 -mt-6 rounded-t-[28px] bg-background">
      <div className="mx-auto max-w-xl px-4 pb-6 pt-5">
        <div className="grid grid-cols-2 gap-2.5">
          {sueltos.map((it) => <Cuadro key={it.to} item={it} onIr={ir} />)}
        </div>

        {grupos.map((g) => (
          <section key={g.label} className="mt-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <g.icon className="h-4 w-4" />{g.label}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {g.children.map((c) => <Cuadro key={c.to} item={c} onIr={ir} />)}
            </div>
          </section>
        ))}

        <div className="mt-5 overflow-hidden rounded-2xl border bg-card">
          <button type="button" onClick={toggleTheme} className="flex h-12 w-full items-center gap-3 px-4 text-sm font-medium text-foreground">
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            {isDark ? 'Modo claro' : 'Modo oscuro'}
          </button>
          <button type="button" onClick={logout} data-testid="menu-pantalla-salir" className="flex h-12 w-full items-center gap-3 border-t px-4 text-sm font-medium text-[#dc2626]">
            <LogOut className="h-[18px] w-[18px]" /> Cerrar sesión
          </button>
        </div>
      </div>
      </div>
    </motion.div>
  );
}
