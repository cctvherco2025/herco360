import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, CalendarDays, Building2, Users, Settings, Plus, X, LogOut, Moon, Sun, Boxes, FileText,
  Palmtree, Network, Video, ClipboardCheck, ClipboardList, ChevronDown, Percent, Ticket, ListChecks, ShieldCheck, Route as RouteIcon, Tags, Package, Wrench, Map as MapIcon, BarChart3,
} from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  canAccessInventory, canAccessReports, canAccessOrgChart, canAccessCams, canAccessFlos, canAccessRutina,
  canAccessFormulariosPrincipal, canAccessPromocionesMes, canAccessVacaciones, puedeVerTickets, puedeVerTareas, canAccessGuardias, canAccessRecorridos, canAccessEtiquetas,
  esSuperAdmin, puede,
} from '@/lib/constants';
import { Logo, AppWordmark } from '@/components/Logo';
import { Arbolito, Gorrito, useNavidad } from '@/components/Navidad';
import { NovedadPunto } from '@/components/Novedad';
import { useVistos, NOVEDADES, abrirNovedad } from '@/lib/novedades';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

const baseNavItems = [
  { to: '/', label: 'Inicio', icon: Home, testid: 'sidebar-nav-inicio', end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, testid: 'sidebar-nav-agenda' },
  { to: '/vacaciones', label: 'Vacaciones', icon: Palmtree, testid: 'sidebar-nav-vacaciones' },
  { to: '/sala-de-juntas', label: 'Sala de Juntas', icon: Building2, testid: 'sidebar-nav-sala' },
  { to: '/usuarios', label: 'Usuarios', icon: Users, testid: 'sidebar-nav-usuarios' },
  { to: '/configuracion', label: 'Configuración', icon: Settings, testid: 'sidebar-nav-configuracion' },
];

function NavItem({ item, onNavigate }) {
  const { vistos, marcar } = useVistos();
  const { pathname } = useLocation();
  // una línea puede quedar marcada en varias pantallas (ej. Formularios)
  const marcada = (isActive) => (item.activa ? item.activa(pathname) : isActive);
  return (
    <NavLink
      to={item.to}
      end={item.end}
      data-testid={item.testid}
      data-tour={item.tour}
      onClick={() => { onNavigate?.(); if (item.nuevo && !vistos.includes(item.nuevo)) marcar(item.nuevo); }}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
          marcada(isActive)
            ? 'bg-[rgba(0,165,223,0.12)] text-[#1e395e] dark:text-[#3cbef6]'
            : 'text-muted-foreground hover:bg-[rgba(60,190,246,0.08)] hover:text-foreground'
        }`
      }>
      {({ isActive }) => (
        <>
          {marcada(isActive) && (
            <motion.span layoutId="sidebar-active" className="absolute left-0 inset-y-0 my-auto h-6 w-1 rounded-full bg-[#00a5df]" />
          )}
          <item.icon className="h-[18px] w-[18px] shrink-0" />
          <span className="flex-1">{item.label}</span>
          {item.nuevo && <NovedadPunto clave={item.nuevo} />}
          {item.count > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#dc2626] text-white text-[11px] font-semibold grid place-items-center">{item.count}</span>
          )}
        </>
      )}
    </NavLink>
  );
}

// Item de navegación con subitems plegables (ej. "Formulario" -> Formularios /
// Evaluación FLOS). Se abre solo si uno de sus hijos está activo, y se puede
// desplegar/plegar a mano con la flecha. Los subitems van con el mismo estilo
// que el resto de la barra (sin tarjeta), colgando de una línea guía, y solo
// el subitem activo se resalta.
function NavGroup({ item, onNavigate }) {
  const location = useLocation();
  // una línea puede abarcar varias pantallas (`activa`), p. ej. Activos con su mantenimiento
  const childActive = item.children.some((c) => (c.activa ? c.activa(location.pathname)
    : location.pathname === c.to || location.pathname.startsWith(`${c.to}/`)));
  const [open, setOpen] = useState(childActive);
  const pendientes = item.children.reduce((n, c) => n + (c.count || 0), 0);
  const { vistos, marcar } = useVistos();
  const primeraNueva = item.children.find((c) => c.nuevo && NOVEDADES[c.nuevo] && !vistos.includes(c.nuevo));
  const hayNuevo = !!primeraNueva;
  // el punto del grupo plegado: despliega el grupo y abre la primera novedad
  // cuando el submenú ya terminó de abrirse (así el globo apunta a su ítem)
  const verNovedad = (e) => {
    e.stopPropagation();
    setOpen(true);
    setTimeout(() => abrirNovedad(primeraNueva.nuevo), 320);
  };

  useEffect(() => { if (childActive) setOpen(true); }, [childActive]);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        data-testid={item.testid}
        data-tour={item.tour}
        aria-expanded={open}
        className={`group relative w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-[rgba(60,190,246,0.08)] ${
          childActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
        }`}>
        <item.icon className="h-[18px] w-[18px] shrink-0" />
        <span className="flex-1 text-left">{item.label}</span>
        {hayNuevo && !open && (
          <span role="button" tabIndex={0} onClick={verNovedad} onKeyDown={(e) => { if (e.key === 'Enter') verNovedad(e); }}
            className="relative inline-flex h-2.5 w-2.5 cursor-pointer" aria-label="Ver novedades" data-testid={`${item.testid}-novedad`}>
            <span className="absolute inset-0 rounded-full bg-[#00a5df] opacity-60 animate-ping" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-[#00a5df]" />
          </span>
        )}
        {pendientes > 0 && !open && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#dc2626] text-white text-[11px] font-semibold grid place-items-center">{pendientes}</span>
        )}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="ml-[22px] mt-0.5 mb-1 space-y-0.5 border-l border-border pl-2">
              {item.children.map((c) => {
                // una línea puede cubrir varias rutas (Equipos y mantenimiento: /activos y /mantenimiento)
                const marcada = (isActive) => (c.activa ? c.activa(location.pathname) : isActive);
                return (
                <NavLink key={c.to} to={c.to} end={c.end} data-testid={c.testid} data-tour={c.tour}
                  onClick={() => { onNavigate?.(); if (c.nuevo && !vistos.includes(c.nuevo)) marcar(c.nuevo); }}
                  className={({ isActive }) =>
                    `relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      marcada(isActive)
                        ? 'bg-[rgba(0,165,223,0.12)] text-[#1e395e] dark:text-[#3cbef6]'
                        : 'text-muted-foreground hover:bg-[rgba(60,190,246,0.08)] hover:text-foreground'
                    }`
                  }>
                  {({ isActive: activa }) => { const isActive = marcada(activa); return (
                    <>
                      {/* la marca celeste del item activo, sobre la línea guía */}
                      {isActive && (
                        <motion.span layoutId="sidebar-active" className="absolute -left-[10.5px] inset-y-0 my-auto h-6 w-1 rounded-full bg-[#00a5df]" />
                      )}
                      <c.icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1">{c.label}</span>
                      {c.nuevo && <NovedadPunto clave={c.nuevo} />}
                      {c.count > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#dc2626] text-white text-[11px] font-semibold grid place-items-center"
                          data-testid={`${c.testid}-count`}>{c.count}</span>
                      )}
                    </>
                  ); }}
                </NavLink>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Líneas del menú según los permisos de la persona, con sus contadores.
// La usan el menú lateral y la pantalla «Menú» del teléfono.
export function useMenuItems() {
  const { user } = useAuth();
  const location = useLocation();

  // Tickets que esperan algo de la persona (se refresca al cambiar de pantalla).
  // Los de formularios llegan a cualquier departamento: quien tenga alguno también ve el menú.
  const conSeguimientos = puede(user, 'seguimientos');
  const [tickets, setTickets] = useState({ pendientes: 0, tiene: false });
  useEffect(() => {
    if (!conSeguimientos) return;
    api.get('/tickets/contador').then(({ data }) => setTickets(data)).catch(() => {});
  }, [conSeguimientos, location.pathname]);
  const verTickets = puedeVerTickets(user) || (conSeguimientos && tickets.tiene);
  const ticketsPendientes = tickets.pendientes || 0;
  const conFormularios = puede(user, 'mis_formularios');
  const [misFormularios, setMisFormularios] = useState([]);
  useEffect(() => {
    if (!conFormularios) return;
    api.get('/formularios-v2/mis/contador').then(({ data }) => setMisFormularios(data.formularios || [])).catch(() => {});
  }, [conFormularios, location.pathname]);
  const verTareas = puedeVerTareas(user);
  const [tareasPendientes, setTareasPendientes] = useState(0);
  useEffect(() => {
    if (!verTareas) return;
    api.get('/tareas/contador').then(({ data }) => setTareasPendientes(data.pendientes || 0)).catch(() => {});
  }, [verTareas, location.pathname]);
  // Activos: lo ven los administradores y los responsables de alguna categoría.
  const [verActivos, setVerActivos] = useState(false);
  useEffect(() => {
    if (!user?.id) return;
    api.get('/activos/acceso').then(({ data }) => setVerActivos(!!data.ver)).catch(() => setVerActivos(false));
  }, [user?.id, user?.acceso]);
  // Mantenimiento: mis tareas (con contador), planificaciones y checklists.
  const [mant, setMant] = useState({});
  useEffect(() => {
    if (!user?.id) return;
    api.get('/mantenimiento/acceso').then(({ data }) => setMant(data || {})).catch(() => setMant({}));
  }, [user?.id, user?.acceso, location.pathname]);

  // Orden del menú: Inicio, Agenda, Tareas, Vacaciones, Formularios,
  // Seguimientos, Activos, Planogramas, Reportes, Reportes CAMS, Sala de
  // Juntas, Usuarios, Jerarquía y Configuración. Cada línea sale solo si la
  // persona tiene el permiso.
  const base = Object.fromEntries(baseNavItems.map((n) => [n.to, n]));

  // Formularios es una sola línea: FLOS, Rutina, Guardias, Recorridos,
  // Etiquetas, Promociones, Seguimientos y los formularios asignados se abren
  // desde esa pantalla. Su número suma los asignados y los seguimientos pendientes.
  const fijos = [];
  if (canAccessFlos(user)) fijos.push({ to: '/formulario', label: 'Evaluación FLOS', icon: ClipboardCheck, testid: 'sidebar-nav-formulario-flos' });
  if (canAccessRutina(user)) fijos.push({ to: '/rutina-operativa', label: 'Rutina Operativa', icon: ClipboardList, testid: 'sidebar-nav-rutina-operativa' });
  if (canAccessGuardias(user)) fijos.push({ to: '/revision-guardias', label: 'Revisión de Guardias', icon: ShieldCheck, testid: 'sidebar-nav-revision-guardias', nuevo: 'guardias' });
  if (canAccessRecorridos(user)) fijos.push({ to: '/recorridos-preventivos', label: 'Recorridos Preventivos', icon: RouteIcon, testid: 'sidebar-nav-recorridos-preventivos', nuevo: 'recorridos' });
  if (canAccessEtiquetas(user)) fijos.push({ to: '/auditoria-etiquetas', label: 'Auditoría de Etiquetas', icon: Tags, testid: 'sidebar-nav-auditoria-etiquetas', nuevo: 'etiquetas' });
  if (canAccessPromocionesMes(user)) fijos.push({ to: '/formularios/promociones', label: 'Promociones del mes', icon: Percent, testid: 'sidebar-nav-promociones-mes' });
  const asignados = misFormularios.map((f) => ({ to: `/formularios/custom/${f.id}`, label: f.titulo, icon: ClipboardList, testid: `sidebar-nav-form-${f.id}`, count: f.pendientes }));
  const seguimientos = verTickets
    ? { to: '/formularios/tickets', label: 'Seguimientos', icon: Ticket, testid: 'sidebar-nav-tickets', count: ticketsPendientes }
    : null;
  let formularios = [];
  if (canAccessFormulariosPrincipal(user)) {
    const rutas = fijos.map((f) => f.to);
    formularios = [{
      to: '/formularios', label: 'Formularios', icon: FileText, testid: 'sidebar-nav-formularios',
      count: asignados.reduce((n, f) => n + (f.count || 0), 0) + (seguimientos ? ticketsPendientes : 0),
      // queda marcada en cualquier formulario y en Seguimientos
      activa: (p) => p === '/formularios' || p.startsWith('/formularios/') || rutas.some((r) => p === r || p.startsWith(`${r}/`)),
    }];
  } else {
    // sin la pantalla Formularios, cada formulario sigue con su propia línea
    formularios = [...fijos, ...asignados, seguimientos];
  }
  const tareas = verTareas
    ? { to: '/tareas', label: 'Tareas', icon: ListChecks, testid: 'sidebar-nav-tareas', count: tareasPendientes }
    : null;

  // Activos es una sola línea: adentro, las pestañas Por hacer · Equipos ·
  // Checklists (y Planificaciones, indicadores y reportes desde Equipos).
  // Abre en Equipos; quien solo hace mantenimientos, en Por hacer. Su número
  // son los mantenimientos que la persona tiene por hacer.
  const destinoActivos = verActivos ? '/activos'
    : mant.mis_tareas ? '/mantenimiento'
      : mant.checklists ? '/mantenimiento/checklists'
        : mant.ver_planes ? '/mantenimiento/planificaciones' : null;
  const lineaActivos = destinoActivos ? {
    to: destinoActivos, label: 'Equipos y mantenimiento', icon: Wrench, testid: 'sidebar-nav-activos', nuevo: 'activos', tour: 'menu-activos',
    count: mant.mis_tareas ? mant.pendientes : 0,
    activa: (p) => p === '/activos' || p.startsWith('/activos/') || p === '/mantenimiento' || p.startsWith('/mantenimiento/'),
  } : null;
  const inventario = canAccessInventory(user)
    ? { to: '/inventario', label: 'Inventarios Autoservicio', icon: Boxes, testid: 'sidebar-nav-inventario' } : null;
  // Grupo Activos: equipos y mantenimiento, e Inventarios Autoservicio.
  // Con una sola de las dos, esa va sola (la de equipos, con el nombre Activos).
  const activosHijos = [lineaActivos, inventario].filter(Boolean);
  const activos = activosHijos.length === 2
    ? { label: 'Activos', icon: Package, testid: 'sidebar-nav-grupo-activos', tour: 'menu-grupo-activos', children: activosHijos }
    : activosHijos[0] === lineaActivos && lineaActivos ? { ...lineaActivos, label: 'Activos', icon: Package }
      : activosHijos[0] || null;

  const navItems = [
    base['/'], base['/agenda'], tareas, base['/vacaciones'],
    ...formularios, activos,
    puede(user, 'planogramas') ? { to: '/planogramas', label: 'Planogramas', icon: MapIcon, testid: 'sidebar-nav-planogramas' } : null,
    canAccessReports(user) ? { to: '/reportes', label: 'Reportes', icon: BarChart3, testid: 'sidebar-nav-reportes' } : null,
    canAccessCams(user) ? { to: '/reportes-cams', label: 'Reportes CAMS', icon: Video, testid: 'sidebar-nav-reportes-cams' } : null,
    base['/sala-de-juntas'], base['/usuarios'],
    // quien edita la estructura entra a Jerarquía y permisos; los demás, solo al organigrama
    { to: '/organigrama', label: canAccessOrgChart(user) ? 'Jerarquía y permisos' : 'Organigrama', icon: Network, testid: 'sidebar-nav-organigrama' },
    base['/configuracion'],
  ].filter(Boolean);
  // Vacaciones, Agenda y Sala de Juntas dependen del perfil de la persona.
  if (!canAccessVacaciones(user)) {
    const idx = navItems.findIndex((n) => n.to === '/vacaciones');
    if (idx >= 0) navItems.splice(idx, 1);
  }
  // Agenda y Sala de Juntas, con su módulo encendido en el perfil (la Sala es de Ventas Retail)
  for (const [ruta, modulo] of [['/agenda', 'agenda'], ['/sala-de-juntas', 'sala']]) {
    const idx = navItems.findIndex((n) => n.to === ruta);
    if (idx >= 0 && !puede(user, modulo)) navItems.splice(idx, 1);
  }

  return navItems;
}

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const navItems = useMenuItems();

  const navidad = useNavidad();
  return (
    <div className="flex h-full flex-col">
      <div className="relative px-5 pt-5 pb-3">
        <Logo size="md" />
        <AppWordmark className="mt-2.5" />
        {navidad && <Arbolito className="absolute right-12 top-[22px] h-[52px] w-[40px] lg:right-6" />}
      </div>

      <button
        data-testid="sidebar-new-activity"
        onClick={() => { navigate('/agenda?new=1'); onNavigate?.(); }}
        className="mx-4 mt-2 mb-4 flex items-center justify-center gap-2 rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white py-2.5 text-sm font-medium shadow-card transition-colors active:scale-[0.98]">
        <Plus className="h-4 w-4" /> Nueva actividad
      </button>

      <nav className="flex-1 px-3 space-y-1 overflow-y-auto no-scrollbar">
        {navItems.map((item) => (
          item.children
            ? <NavGroup key={item.label} item={item} onNavigate={onNavigate} />
            : <NavItem key={item.to} item={item} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className="px-3 pb-3">
        <button onClick={toggleTheme} data-testid="sidebar-theme-toggle"
          className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-[rgba(60,190,246,0.08)] hover:text-foreground transition-colors">
          {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          {isDark ? 'Modo claro' : 'Modo oscuro'}
        </button>
      </div>

      <div className="border-t p-3">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <span className="relative shrink-0">
            {navidad && <Gorrito className="left-1/2 -top-[23px] h-[32px] w-[43px] -translate-x-1/2" />}
            <Avatar className="h-9 w-9 border">
              <AvatarImage src={user?.avatar_url} alt={user?.name} />
              <AvatarFallback>{user?.name?.[0]}</AvatarFallback>
            </Avatar>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
            <p className="truncate text-xs text-[#00a5df] capitalize">{esSuperAdmin(user) ? 'Super admin' : user?.role === 'admin' ? 'Administrador' : user?.position || 'Usuario'}</p>
          </div>
          <button onClick={logout} data-testid="sidebar-logout" title="Cerrar sesión"
            className="text-muted-foreground hover:text-[#dc2626] transition-colors">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Sidebar({ mobileOpen, setMobileOpen }) {
  return (
    <>
      {/* Desktop floating sidebar */}
      <aside className="hidden lg:block fixed left-4 top-4 bottom-4 w-[272px] z-40">
        <div className="h-full glass rounded-[22px] border shadow-float overflow-hidden">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
           <motion.div
  initial={{ opacity: 0, pointerEvents: 'none' }}
  animate={{ opacity: 1, pointerEvents: 'auto' }}
  exit={{ opacity: 0, pointerEvents: 'none' }}
  onClick={() => setMobileOpen(false)}
  className="lg:hidden fixed inset-0 z-[45] bg-black/40 backdrop-blur-sm" />
            <motion.aside initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="lg:hidden fixed left-3 top-3 bottom-3 w-[272px] z-50">
              <div className="h-full glass rounded-[22px] border shadow-float overflow-hidden relative">
                <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 z-10 text-muted-foreground"><X className="h-5 w-5" /></button>
                <SidebarContent onNavigate={() => setMobileOpen(false)} />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
