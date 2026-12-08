import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wrench, Package, ListChecks, BarChart3 } from 'lucide-react';
import api from '@/lib/api';

/* Pestañas del módulo Activos: Por hacer (Mis mantenimientos), Equipos y
   Checklists. Cada una sale solo si la persona tiene ese acceso; con una
   sola, no se muestran. */
const TABS = [
  { key: 'porhacer', label: 'Por hacer', to: '/mantenimiento', icon: Wrench },
  { key: 'equipos', label: 'Equipos', to: '/activos', icon: Package },
  { key: 'checklists', label: 'Checklists', to: '/mantenimiento/checklists', icon: ListChecks },
  // indicadores y reportes: solo quien planifica (antes era un enlace al pie de Equipos)
  { key: 'reportes', label: 'Reportes', to: '/mantenimiento/reportes', icon: BarChart3, acceso: 'planificar' },
];

let cache = null; // para no parpadear al cambiar de pestaña

async function cargar() {
  const [m, a] = await Promise.all([
    api.get('/mantenimiento/acceso').then((r) => r.data || {}).catch(() => ({})),
    api.get('/activos/acceso').then((r) => r.data || {}).catch(() => ({})),
  ]);
  cache = {
    porhacer: !!m.mis_tareas, equipos: !!a.ver, checklists: !!m.checklists, pendientes: m.pendientes || 0,
    planificar: !!m.planificar, ver_planes: !!m.ver_planes, admin: !!a.admin,
  };
  return cache;
}

// Accesos del módulo (los mismos que deciden las pestañas).
export function useActivosAcceso() {
  const [v, setV] = useState(cache);
  useEffect(() => { let vivo = true; cargar().then((x) => { if (vivo) setV(x); }); return () => { vivo = false; }; }, []);
  return v;
}

// Si la persona solo tiene una sección, la página conserva su propio título.
const SOLA = {
  porhacer: { icon: Wrench, titulo: 'Mis mantenimientos', sub: 'Checklists que tienes asignados en los activos.' },
  equipos: { icon: Package, titulo: 'Activos', sub: 'Cada equipo con su mantenimiento' },
  checklists: { icon: ListChecks, titulo: 'Checklists', sub: 'Las preguntas de cada mantenimiento.' },
  reportes: { icon: BarChart3, titulo: 'Reportes', sub: 'Indicadores y reportes de los mantenimientos.' },
};
const visibles = (v) => TABS.filter((t) => v[t.acceso || t.key]);

/* Encabezado común de las tres pestañas: mismo título, mismo lugar y mismas
   pestañas, para que cambiar de una a otra se sienta como un tab y no como
   otra página. Solo cambian los botones de la derecha (acciones). */
export function ActivosEncabezado({ actual, acciones }) {
  const v = useActivosAcceso();
  const unaSola = v && visibles(v).length < 2;
  const h = unaSola ? SOLA[actual] : SOLA.equipos;
  const Icon = h.icon;
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl sm:text-3xl font-semibold flex items-center gap-2">
            <Icon className="h-7 w-7 text-[#00a5df]" /> {h.titulo}
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">{h.sub}</p>
        </div>
        {acciones && <div className="flex flex-wrap gap-2 w-full sm:w-auto">{acciones}</div>}
      </div>
      <ActivosTabs actual={actual} />
    </div>
  );
}

export default function ActivosTabs({ actual }) {
  const navigate = useNavigate();
  const v = useActivosAcceso();
  if (!v) return <div className="mt-5 h-[48px]" aria-hidden="true" />;
  const tabs = visibles(v);
  if (tabs.length < 2) return null;
  const cuatro = tabs.length > 3; // en teléfono, sin íconos para que quepan los nombres
  return (
    <div role="tablist" aria-label="Secciones de Activos" data-testid="activos-tabs"
      className={`mt-5 grid w-full gap-0.5 rounded-xl border bg-card p-1 ${cuatro ? 'sm:max-w-[620px]' : 'sm:max-w-[480px]'}`}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => {
        const on = t.key === actual;
        const Icon = t.icon;
        return (
          <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => { if (!on) navigate(t.to); }}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-1 text-[13.5px] font-medium transition-colors sm:text-sm ${on ? 'bg-[#1e395e] text-white' : 'text-muted-foreground hover:text-foreground'}`}
            data-testid={`activos-tab-${t.key}`}>
            <Icon className={`hidden h-4 w-4 ${cuatro ? 'sm:block' : 'min-[360px]:block'}`} />{t.label}
            {t.key === 'porhacer' && v.pendientes > 0 && (
              <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#dc2626] px-1 text-[11px] font-semibold text-white">{v.pendientes}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
