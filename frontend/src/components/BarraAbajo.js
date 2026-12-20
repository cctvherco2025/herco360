import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, CalendarDays, Palmtree, ListChecks, MoreHorizontal } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { puede, canAccessVacaciones, puedeVerTareas } from '@/lib/constants';

// Barra de abajo del teléfono: Inicio, Agenda, Vacaciones, Tareas y Más.
// Cada una aparece solo si la persona tiene ese módulo (igual que el menú lateral).
// «Más» abre la pantalla de menú (MenuPantalla); tocarlo otra vez la cierra.
// En computadora (lg) no se muestra. Su alto queda en --barra-abajo (AppLayout).
export default function BarraAbajo({ onMas, onIr, menuAbierto = false }) {
  const { user } = useAuth();
  const items = [
    { to: '/', label: 'Inicio', icon: Home, fin: true },
    puede(user, 'agenda') && { to: '/agenda', label: 'Agenda', icon: CalendarDays },
    canAccessVacaciones(user) && { to: '/vacaciones', label: 'Vacaciones', icon: Palmtree },
    puedeVerTareas(user) && { to: '/tareas', label: 'Tareas', icon: ListChecks },
  ].filter(Boolean);

  const clase = (activa) => `flex min-w-0 flex-col items-center justify-center gap-[3px] text-[11px] transition-colors ${
    activa ? 'font-bold text-[#1e395e] dark:text-[#3cbef6]' : 'font-medium text-muted-foreground'}`;

  return (
    <nav aria-label="Navegación principal" data-testid="barra-abajo"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}>
        {items.map(({ to, label, icon: Icono, fin }) => (
          <NavLink key={to} to={to} end={fin} onClick={onIr} className={({ isActive }) => clase(isActive && !menuAbierto)} data-testid={`barra-abajo-${label.toLowerCase()}`}>
            {({ isActive }) => (<><Icono className="h-[22px] w-[22px]" strokeWidth={isActive && !menuAbierto ? 2.2 : 1.8} /><span className="truncate">{label}</span></>)}
          </NavLink>
        ))}
        <button type="button" onClick={onMas} className={clase(menuAbierto)} aria-label="Menú" aria-expanded={menuAbierto} data-testid="barra-abajo-mas">
          <MoreHorizontal className="h-[22px] w-[22px]" strokeWidth={menuAbierto ? 2.2 : 1.8} /><span>Más</span>
        </button>
      </div>
    </nav>
  );
}
