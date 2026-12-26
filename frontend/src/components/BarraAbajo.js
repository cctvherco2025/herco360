import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, CalendarDays, Palmtree, ListChecks, MoreHorizontal } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { puede, canAccessVacaciones, puedeVerTareas } from '@/lib/constants';

// Barra de abajo del teléfono: Inicio, Agenda, Vacaciones, Tareas y Más.
// Cada una aparece solo si la persona tiene ese módulo (igual que el menú lateral).
// «Más» abre la pantalla de menú (MenuPantalla); tocarlo otra vez la cierra.
// Va en azul HERCO liso, con iconos blancos bien definidos. En computadora (lg) no se muestra. Su alto queda en --barra-abajo (AppLayout).
export default function BarraAbajo({ onMas, onIr, menuAbierto = false }) {
  const { user } = useAuth();
  const items = [
    { to: '/', label: 'Inicio', icon: Home, fin: true },
    puede(user, 'agenda') && { to: '/agenda', label: 'Agenda', icon: CalendarDays },
    canAccessVacaciones(user) && { to: '/vacaciones', label: 'Vacaciones', icon: Palmtree },
    puedeVerTareas(user) && { to: '/tareas', label: 'Tareas', icon: ListChecks },
  ].filter(Boolean);

  const clase = (activa) => `flex min-w-0 flex-col items-center justify-center gap-[2px] text-[11px] transition-colors ${
    activa ? 'font-bold text-white' : 'font-semibold text-white/85'}`;

  // el ícono del botón activo lleva una pastilla de color detrás, para que se note dónde estás
  const icono = (Icono, activa) => (
    <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${activa ? 'bg-[#00a5df] shadow-[0_2px_8px_rgba(0,165,223,0.45)]' : ''}`}>
      <Icono className="h-[23px] w-[23px]" strokeWidth={activa ? 2.4 : 2.1} />
    </span>
  );

  return (
    <nav aria-label="Navegación principal" data-testid="barra-abajo"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 isolate overflow-hidden bg-[#1e395e] shadow-[0_-4px_18px_rgba(20,42,71,0.18)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="relative grid h-16" style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}>
        {items.map(({ to, label, icon: Icono, fin }) => (
          <NavLink key={to} to={to} end={fin} replace={menuAbierto || undefined} onClick={onIr} className={({ isActive }) => clase(isActive && !menuAbierto)} data-testid={`barra-abajo-${label.toLowerCase()}`}>
            {({ isActive }) => (<>{icono(Icono, isActive && !menuAbierto)}<span className="truncate">{label}</span></>)}
          </NavLink>
        ))}
        <button type="button" onClick={onMas} className={clase(menuAbierto)} aria-label="Menú" aria-expanded={menuAbierto} data-testid="barra-abajo-mas">
          {icono(MoreHorizontal, menuAbierto)}<span>Más</span>
        </button>
      </div>
    </nav>
  );
}
