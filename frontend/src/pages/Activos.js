import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Search, Info, ChevronRight, Shapes } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ActivoForm from '@/components/activos/ActivoForm';
import { ActivosEncabezado } from '@/components/activos/ActivosTabs';
import ProgramarMantenimiento from '@/components/activos/ProgramarMantenimiento';
import { ProximoChip, notaProximo, cadaCuanto } from '@/components/activos/programado';
import Tour, { useTour, BotonTour, BotonRecorrido } from '@/components/Tour';
import { useRecorridoPrimeraVez } from '@/lib/recorridoActivos';
import { useActivosMeta, CategoriaIcono, perteneceA } from '@/components/activos/comunes';

const nombreCorto = (n) => (n || '').trim().split(/\s+/).slice(0, 2).join(' ');

const FILTROS = [
  { key: 'todos', label: 'Todos', fn: () => true },
  { key: 'vencidos', label: 'Vencidos', fn: (a, p) => !!p?.proximo?.vencida },
  { key: 'sin', label: 'Sin mantenimiento', fn: (a, p) => !p },
];

// Una fila: el equipo y su mantenimiento (cada cuánto, próximo y quién).
function FilaEquipo({ a, cat, p, ahora, puedeProgramar, onAbrir, onProgramar }) {
  const nota = notaProximo(p?.proximo, ahora);
  const sub = [a.sucursal, a.padre ? perteneceA(a, cat) : a.ubicacion].filter(Boolean).join(' · ');
  return (
    <div role="button" tabIndex={0} onClick={onAbrir} onKeyDown={(e) => { if (e.key === 'Enter') onAbrir(); }} data-testid="equipo-fila"
      className="grid w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-x-3 gap-y-1.5 border-t px-3 py-3 text-left transition-colors first:border-t-0 hover:bg-muted/40 md:grid-cols-[44px_minmax(0,1.5fr)_minmax(0,.8fr)_minmax(0,.9fr)_minmax(0,1fr)_16px] md:gap-x-3.5 md:gap-y-0 md:px-4">
      <span className="row-span-2 grid h-10 w-10 place-items-center rounded-xl bg-[rgba(0,165,223,0.12)] text-[#00a5df] md:row-span-1 md:h-11 md:w-11">
        <CategoriaIcono icono={cat?.icono} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block break-words text-[14.5px] font-semibold leading-snug md:text-[15px]">{a.nombre}</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground"><span className="font-mono text-[11.5px]">{a.codigo}</span>{sub ? ` · ${sub}` : ''}</span>
      </span>
      <span className="hidden truncate text-sm text-slate-700 dark:text-slate-300 md:block">{p ? cadaCuanto(p) : <span className="text-muted-foreground">—</span>}</span>
      <span className="col-start-2 row-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:col-start-auto md:row-start-auto md:flex-col md:items-start md:gap-0.5">
        {p ? (
          <>
            {p.proximo ? <ProximoChip prox={p.proximo} /> : <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{p.plan_estado === 'pausada' ? 'Pausado' : 'Sin fecha'}</span>}
            {nota && <span className={`text-xs ${p.proximo?.vencida ? 'font-medium text-[#dc2626]' : 'text-muted-foreground'}`}>{nota}</span>}
            <span className="text-xs text-muted-foreground md:hidden">{cadaCuanto(p)} · {nombreCorto(p.responsable?.name)}</span>
          </>
        ) : puedeProgramar && a.estado === 'activo' ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); onProgramar(); }} data-testid="equipo-programar"
            className="toque rounded-full bg-[rgba(236,144,50,0.16)] px-2.5 py-0.5 text-xs font-semibold text-[#a85c10] hover:bg-[rgba(236,144,50,0.26)] dark:text-[#ec9032]">Programar</button>
        ) : (
          <span className="text-xs text-muted-foreground">Sin mantenimiento</span>
        )}
      </span>
      <span className="hidden truncate text-sm text-slate-700 dark:text-slate-300 md:block">{p ? p.responsable?.name : <span className="text-muted-foreground">—</span>}</span>
      <ChevronRight className="col-start-3 row-start-1 h-4 w-4 text-muted-foreground md:col-start-auto md:row-start-auto" />
    </div>
  );
}

/* Equipos (activos) con su mantenimiento: cada cuánto, cuándo toca y quién
   lo hace. Desde aquí se programa el de los que no tienen. */
export default function Activos() {
  const navigate = useNavigate();
  const { meta, error, categoria } = useActivosMeta();
  const [rows, setRows] = useState(null);
  const [mant, setMant] = useState(null);
  const [verBajas, setVerBajas] = useState(false);
  const [bajas, setBajas] = useState(0);
  const [filtro, setFiltro] = useState('todos');
  const [q, setQ] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const [programar, setProgramar] = useState(null);

  const load = useCallback(async () => {
    try {
      const [{ data }, { data: m }, { data: r }] = await Promise.all([
        api.get('/activos', { params: { estado: verBajas ? 'baja' : 'activo' } }),
        api.get('/mantenimiento/equipos').catch(() => ({ data: { programados: {}, puede_planificar: false } })),
        api.get('/activos/resumen'),
      ]);
      setRows(data); setMant(m); setBajas(r.bajas || 0);
    } catch (e) { toast.error('No se pudieron cargar los equipos'); setRows([]); }
  }, [verBajas]);
  useEffect(() => { if (meta) load(); }, [meta, load]);

  const prog = useCallback((a) => mant?.programados?.[a.id]?.[0] || null, [mant]);
  const palabras = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const coincide = (a) => !palabras.length || palabras.every((w) => [a.codigo, a.nombre, a.ubicacion, a.sucursal, categoria(a.categoria_id)?.nombre, a.padre?.codigo,
    prog(a)?.responsable?.name, ...Object.values(a.datos || {})].some((v) => (v ?? '').toString().toLowerCase().includes(w)));
  const f = FILTROS.find((x) => x.key === filtro);
  const lista = useMemo(() => (rows || []).filter((a) => f.fn(a, prog(a)) && coincide(a)), [rows, f, prog, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = rows?.length || 0;
  const conPlan = (rows || []).filter((a) => prog(a)).length;
  const vencidos = (rows || []).filter((a) => prog(a)?.proximo?.vencida).length;

  const puedeRegistrar = meta?.categorias.some((c) => c.puede_editar);
  const puedeProgramar = !!mant?.puede_planificar;

  const listoTour = !!meta && rows !== null && meta.categorias.length > 0;
  const tour = useTour('tour-activos', listoTour, { auto: false });
  const recorrido = useRecorridoPrimeraVez(listoTour);
  const pasos = !meta ? [] : [
    { target: null, titulo: 'Bienvenido a Activos',
      texto: 'Aquí están los equipos de Herco con su mantenimiento: cada cuánto se hace, cuándo toca y quién lo hace.' },
    { target: 'activos-filtros', titulo: 'Buscar y filtrar',
      texto: 'Mira solo los vencidos o los que no tienen mantenimiento, o busca por código, nombre, persona o cualquier dato.' },
    { target: 'activos-lista', titulo: 'Cada equipo',
      texto: 'Tócalo para ver su ficha: su mantenimiento, su bitácora de trabajos y su historial. Los que no tienen mantenimiento muestran «Programar».' },
    ...(puedeRegistrar ? [{ target: 'activos-nuevo', titulo: 'Registrar un equipo',
      texto: 'Elige el tipo y llena sus datos. La plataforma le pone el código (ej. CAM-003) y crea su ficha con QR.' }] : []),
  ];

  return (
    <div className="max-w-[1100px] mx-auto pt-2">
      <ActivosEncabezado actual="equipos" acciones={<>
        {meta?.categorias.length > 0 && <><BotonRecorrido onClick={recorrido} /><BotonTour tour={tour} /></>}
        {/* crear y editar tipos de equipo (categorías): solo quien administra Activos */}
        {meta?.admin && (
          <Button variant="outline" onClick={() => navigate('/activos/categorias')} className="rounded-xl flex-1 sm:flex-none" data-testid="activos-tipos" data-tour="activos-tipos">
            <Shapes className="h-4 w-4 mr-1.5" /> Tipos de equipo
          </Button>
        )}
        {puedeRegistrar && (
          <Button onClick={() => setNuevo(true)} className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white flex-1 sm:flex-none" data-testid="activos-nuevo" data-tour="activos-nuevo">
            <Plus className="h-4 w-4 mr-1" /> Registrar equipo
          </Button>
        )}
      </>} />

      {error ? (
        <div className="rounded-[18px] bg-card border shadow-card p-8 text-center">
          <Info className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-sm text-muted-foreground">No tienes acceso a Activos o no se pudo cargar el módulo.</p>
        </div>
      ) : !meta ? (
        <p className="text-sm text-muted-foreground text-center py-16">Cargando…</p>
      ) : !meta.categorias.length ? (
        <div className="rounded-[18px] border border-dashed bg-card p-10 text-center">
          <Shapes className="h-9 w-9 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-sm text-muted-foreground">Aún no hay tipos de equipo.</p>
          {meta.admin && <Button onClick={() => navigate('/activos/categorias')} className="rounded-xl mt-4 bg-[#1e395e] hover:bg-[#162c49] text-white">Crear el primero</Button>}
        </div>
      ) : (
        <>
          {rows && !verBajas && (
            <p className="mx-0.5 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-muted-foreground" data-testid="equipos-resumen">
              <span><b className="text-foreground">{total}</b> equipo{total === 1 ? '' : 's'}</span>
              <span><b className="text-foreground">{conPlan}</b> con mantenimiento</span>
              {vencidos > 0 && <span className="text-[#dc2626]"><b>{vencidos}</b> vencido{vencidos === 1 ? '' : 's'}</span>}
              {total - conPlan > 0 && <span className="text-[#a85c10] dark:text-[#ec9032]"><b>{total - conPlan}</b> sin mantenimiento</span>}
            </p>
          )}
          {verBajas && (
            <p className="mx-0.5 text-sm">
              Equipos dados de baja · <button type="button" onClick={() => setVerBajas(false)} className="font-semibold text-[#00a5df] hover:underline">Ver los que están en uso</button>
            </p>
          )}

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3" data-tour="activos-filtros">
            {!verBajas && (
              <div className="flex justify-between gap-1 max-[340px]:gap-0.5 sm:shrink-0 sm:justify-start sm:gap-1.5" role="tablist" aria-label="Filtrar equipos">
                {FILTROS.map((x) => {
                  const n = (rows || []).filter((a) => x.fn(a, prog(a))).length;
                  const activo = filtro === x.key;
                  return (
                    <button key={x.key} type="button" role="tab" aria-selected={activo} onClick={() => setFiltro(x.key)}
                      className={`min-h-9 flex-1 whitespace-nowrap rounded-full border px-2 text-[12.5px] font-medium transition-colors max-[340px]:px-1.5 max-[340px]:text-xs sm:flex-none sm:px-3 sm:text-sm ${activo ? 'bg-[#1e395e] text-white border-transparent' : 'bg-card text-muted-foreground hover:text-foreground'}`}
                      data-testid={`equipos-filtro-${x.key}`}>
                      {x.label}{rows ? <span className={activo ? '' : 'hidden sm:inline'}> · {n}</span> : ''}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar equipo, código o persona" aria-label="Buscar equipo"
                className="h-10 rounded-xl bg-card pl-9" data-testid="activos-buscar" />
            </div>
          </div>

          {rows === null ? (
            <p className="text-sm text-muted-foreground text-center py-12">Cargando…</p>
          ) : !lista.length ? (
            <p className="mt-3 rounded-[18px] border bg-card py-12 text-center text-sm text-muted-foreground shadow-card">
              {palabras.length ? `Ningún equipo coincide con “${q.trim()}”.` : verBajas ? 'No hay equipos dados de baja.'
                : filtro === 'vencidos' ? 'No hay equipos con mantenimiento vencido.' : filtro === 'sin' ? 'Todos los equipos tienen mantenimiento.' : 'Aún no hay equipos registrados.'}
            </p>
          ) : (
            <div className="mt-3 overflow-hidden rounded-[18px] border bg-card shadow-card" data-tour="activos-lista">
              <div className="hidden grid-cols-[44px_minmax(0,1.5fr)_minmax(0,.8fr)_minmax(0,.9fr)_minmax(0,1fr)_16px] gap-x-3.5 border-b bg-muted/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground md:grid">
                <span /><span>Equipo</span><span>Cada cuánto</span><span>Próximo</span><span>Quién lo hace</span><span />
              </div>
              {lista.map((a) => (
                <FilaEquipo key={a.id} a={a} cat={categoria(a.categoria_id)} p={prog(a)} ahora={mant?.ahora} puedeProgramar={puedeProgramar}
                  onAbrir={() => navigate(`/activos/${a.id}`)} onProgramar={() => setProgramar(a)} />
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap justify-end gap-x-4 gap-y-1">
            {!verBajas && bajas > 0 && (
              <button type="button" onClick={() => setVerBajas(true)} className="min-h-8 text-[13px] font-semibold text-muted-foreground hover:text-foreground">Dados de baja · {bajas}</button>
            )}
          </div>
        </>
      )}

      <Tour tour={tour} pasos={pasos} />
      {meta && (
        <ActivoForm open={nuevo} onOpenChange={setNuevo} meta={meta} ofrecerProgramar={puedeProgramar}
          onSaved={(a, o) => { if (o?.programar) { load(); setProgramar(a); } else navigate(`/activos/${a.id}`); }} />
      )}
      <ProgramarMantenimiento open={!!programar} onOpenChange={(v) => { if (!v) setProgramar(null); }} activo={programar} onSaved={load} />
    </div>
  );
}
