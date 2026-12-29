import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarDays, Plus, ChevronLeft, ChevronRight, Percent, ListChecks, Check, ClipboardList, Palmtree, PenLine, ChevronDown, Wrench } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { greetingEs, capitalize, ymd, fmtHora, horaSugerida, DIAS, MESES } from '@/lib/time';
import { catStyle, puedeVerTickets, puede, canAccessVacaciones, puedeVerTareas } from '@/lib/constants';
import ActivityModal from '@/components/ActivityModal';
import FichaActividad, { claveNotas } from '@/components/FichaActividad';
import { useActividadGuardada } from '@/lib/persona';
import Tour, { useTour } from '@/components/Tour';
import { DayView, startOfWeek, addDays, ocupaDia, esVariosDias, rangoCortoCal } from '@/components/CalendarViews';
import { MantResumen, mantComoActividad, rutaMant } from '@/pages/Agenda';
import { useTheme } from '@/context/ThemeContext';
import { Button } from '@/components/ui/button';
import { periodoLabel } from '@/pages/PromocionesHome';
import { ESTADO_TAREA, estadoVisible } from '@/components/promociones/PromoRevision';
import { PlazoChip } from '@/lib/promoPlazos';
import { PrioridadTarea, FechaLimite } from '@/pages/Tareas';
import { cuandoVence } from '@/lib/formularios';
import { Arbolito, Nieve, SaludoNavidad, Luces, Pesebre, useNavidad } from '@/components/Navidad';

// Promociones del mes en Inicio: al coordinador de tienda, lo que falta por
// contestar y lo que ya contestó; al jefe y al gerente de tienda (revisan),
// cada categoría de su tienda. A nadie más se le muestra.
function PromosPendientes() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [tickets, setTickets] = useState(0);
  useEffect(() => { api.get('/promo-tareas/mias').then(({ data: d }) => setData(d)).catch(() => {}); }, []);
  useEffect(() => {
    if (!puedeVerTickets(user)) return;
    api.get('/tickets/contador').then(({ data: d }) => setTickets(d.pendientes || 0)).catch(() => {});
  }, [user]);
  const hayPubs = !!data?.rol && data.publicaciones.length > 0;
  if (!hayPubs && !tickets) return null;
  const jefe = data?.rol === 'revisor';
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.16 }}
      className="rounded-[18px] bg-card border shadow-card p-5 mb-6" data-testid="dashboard-promos-card">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="h-9 w-9 rounded-full grid place-items-center bg-[rgba(22,163,74,0.12)]"><Percent className="h-4 w-4 text-[#16a34a]" /></span>
        <div>
          <h2 className="font-heading font-semibold">Promociones del mes</h2>
          <p className="text-xs text-muted-foreground">{!hayPubs ? 'Seguimientos por atender' : jefe ? `Lo que contestó ${data.publicaciones[0].tienda}` : 'Elige tu tienda y categoría al contestar'}</p>
        </div>
      </div>
      <div className="space-y-2.5">
        {tickets > 0 && (
          <div className="rounded-xl border border-[#dc2626]/40 bg-[rgba(220,38,38,0.05)] p-3.5 flex flex-wrap items-center gap-3" data-testid="dashboard-tickets">
            <p className="flex-1 min-w-[180px] text-sm font-medium">
              {tickets} ticket{tickets === 1 ? '' : 's'} por atender
              <span className="block text-xs text-muted-foreground font-normal">{jefe ? 'Correcciones por validar' : 'Inconsistencias por corregir'}</span>
            </p>
            <Button size="sm" className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" onClick={() => navigate('/formularios/tickets')}>Ver seguimientos</Button>
          </div>
        )}
        {hayPubs && data.publicaciones.map((p) => {
          return (
            <div key={p.id} className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{p.titulo} · {periodoLabel(p.periodo)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {jefe
                    ? `${p.tareas.length - p.tareas.filter((t) => t.estado === 'pendiente').length} de ${p.tareas.length} categorías contestadas${p.por_revisar ? ` · ${p.por_revisar} por revisar` : ''}`
                    : p.pendientes ? `${p.pendientes} categoría${p.pendientes === 1 ? '' : 's'} sin contestar entre las tiendas` : 'Todas las categorías tienen respuesta'}
                </p>
                {jefe ? (p.por_revisar > 0 && <PlazoChip vence={p.vence_revision} prefijo="Revisar: " />)
                  : (p.pendientes > 0 && <PlazoChip vence={p.vence_respuesta} prefijo="Contestar: " />)}
                {p.tareas.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {p.tareas.map((t) => (
                      <span key={`${t.tienda}-${t.categoria}`} className={`text-[11px] font-medium rounded-full px-2 py-0.5 ${(ESTADO_TAREA[estadoVisible(t)] || ESTADO_TAREA.pendiente).cls}`}>
                        {jefe ? t.categoria : `${t.tienda} · ${t.categoria}`} · {(ESTADO_TAREA[estadoVisible(t)] || ESTADO_TAREA.pendiente).label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {(() => {
                const destacar = jefe ? p.por_revisar > 0 : p.pendientes > 0;
                return (
                  <Button size="sm" onClick={() => navigate(`/formularios/custom/${p.id}${jefe ? '?tab=revision' : ''}`)}
                    className={`rounded-xl shrink-0 ${destacar ? 'bg-[#1e395e] hover:bg-[#162c49] text-white' : ''}`}
                    variant={destacar ? 'default' : 'outline'} data-testid="dashboard-promos-open">
                    {jefe ? (p.por_revisar ? 'Revisar' : 'Ver') : p.pendientes ? 'Contestar' : 'Ver'}
                  </Button>
                );
              })()}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

// Mis formularios en Inicio: cuántos tiene por entregar o revisar y qué vence primero.
function FormulariosInicio() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [c, setC] = useState(null);
  const conModulo = puede(user, 'mis_formularios');
  useEffect(() => { if (conModulo) api.get('/formularios-v2/mis/contador').then(({ data }) => setC(data)).catch(() => {}); }, [conModulo]);
  if (!c?.total && !c?.vencidos) return null;
  const partes = [];
  if (c.proximo) partes.push(`El próximo vence ${cuandoVence(c.proximo).texto}`);
  if (c.devueltos) partes.push(`${c.devueltos} ${c.devueltos === 1 ? 'devuelto' : 'devueltos'}`);
  if (c.revisar) partes.push(`${c.revisar} por revisar`);
  if (c.vencidos) partes.push(`${c.vencidos} ${c.vencidos === 1 ? 'vencido' : 'vencidos'}`);
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.16 }}
      className="rounded-[18px] bg-card border shadow-card p-5 mb-6 flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="dashboard-formularios-card">
      <span className="h-11 w-11 rounded-xl grid place-items-center bg-[#e8eef7] text-[#1e395e] dark:bg-[rgba(60,190,246,0.14)] dark:text-[#3cbef6] shrink-0"><ClipboardList className="h-5 w-5" /></span>
      <div className="flex-[1_1_220px] min-w-0">
        <p className="font-heading text-[22px] font-semibold leading-tight">{c.pendientes} {c.pendientes === 1 ? 'pendiente' : 'pendientes'}</p>
        <p className="text-[13px] text-muted-foreground">{partes.join(' · ') || 'Mis formularios'}</p>
      </div>
      <Button variant="outline" className="rounded-[10px]" onClick={() => navigate('/mis-formularios')}>Ver pendientes</Button>
    </motion.div>
  );
}

// Tareas en Inicio: al coordinador, lo suyo por hacer (pendientes y devueltas,
// vencidas arriba); al gerente/jefe, lo que espera su validación.
function TareasInicio() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  useEffect(() => { api.get('/tareas/inicio').then(({ data: d }) => setData(d)).catch(() => {}); }, []);
  if (!data?.rol || !data.tareas.length) return null;
  const rev = data.rol === 'revisor';
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.18 }}
      className="rounded-[18px] bg-card border shadow-card p-5 mb-6" data-testid="dashboard-tareas-card">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="h-9 w-9 rounded-full grid place-items-center bg-[rgba(0,165,223,0.12)]"><ListChecks className="h-4 w-4 text-[#00a5df]" /></span>
        <div>
          <h2 className="font-heading font-semibold">Tareas</h2>
          <p className="text-xs text-muted-foreground">{rev ? 'Por validar' : 'Lo que tienes que hacer'}</p>
        </div>
        <button onClick={() => navigate('/tareas')} className="ml-auto text-xs font-medium text-[#00a5df] hover:underline">Ver todas →</button>
      </div>
      <div className="space-y-2">
        {data.tareas.slice(0, 6).map((t) => {
          const terminada = !rev && t.mi_estado === 'validada';
          const etiqueta = rev ? 'Validar'
            : t.mi_estado === 'validada' ? 'Validada'
            : t.mi_estado === 'hecha' ? 'Esperando validación'
            : t.mi_estado === 'devuelta' ? 'Corregir' : 'Abrir';
          return (
            <button key={t.id} onClick={() => navigate(`/tareas/${t.id}`)}
              className={`w-full text-left rounded-xl border p-3 flex flex-wrap items-center gap-x-3 gap-y-1 hover:shadow-card transition-shadow ${t.vencida ? 'border-[#dc2626]/40 bg-[rgba(220,38,38,0.04)]' : ''} ${terminada ? 'opacity-60' : ''}`}
              data-testid="dashboard-tarea-row">
              <span className="flex-1 min-w-[160px]">
                <span className="block text-sm font-medium truncate">{t.titulo}</span>
                <span className="block text-xs text-muted-foreground">
                  {rev ? `${t.por_validar} ${t.por_validar === 1 ? 'parte marcada hecha' : 'partes marcadas hechas'} · ${t.tienda}` : `Asignó ${t.creado_por?.name}`}
                </span>
              </span>
              <PrioridadTarea prioridad={t.prioridad} />
              {!rev && <FechaLimite fecha={t.fecha_limite} vencida={t.vencida} />}
              <span className={`inline-flex items-center gap-1 text-xs font-medium ${terminada ? 'text-[#16a34a]' : 'text-[#00a5df]'}`}>
                {terminada && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{etiqueta}
              </span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const DIA_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const minDeHora = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
// "2 – 8 de noviembre" o "27 de octubre – 2 de noviembre"
const rangoSemana = (lunes) => {
  const dom = addDays(lunes, 6);
  return lunes.getMonth() === dom.getMonth()
    ? `${lunes.getDate()} – ${dom.getDate()} de ${MESES[dom.getMonth()]}`
    : `${lunes.getDate()} de ${MESES[lunes.getMonth()]} – ${dom.getDate()} de ${MESES[dom.getMonth()]}`;
};
// "en 25 min", "en 1 h", "en 2 h 10 min"
const faltaTexto = (m) => {
  if (m < 60) return `en ${Math.max(1, m)} min`;
  const h = Math.floor(m / 60); const r = m % 60;
  return `en ${h} h${r ? ` ${r} min` : ''}`;
};

// Tira de la semana: arriba el rango y las flechas; cada día con su número en
// un círculo (azul el elegido, naranja hoy) y un puntito por actividad, hasta
// 3 (rojo si vence algo). Al tocarlo, abajo se ve ese día.
function TiraSemana({ lunes, dia, onDia, onMover, cosasDe, enTarjeta = false }) {
  const hoy = ymd(new Date());
  const flecha = 'grid h-8 w-8 place-items-center rounded-full border bg-card text-muted-foreground hover:text-foreground';
  const flechaLimpia = 'grid h-9 w-9 place-items-center rounded-full text-foreground hover:bg-muted';
  return (
    <div className={enTarjeta ? 'rounded-[20px] border bg-card p-4 pb-3 shadow-card space-y-3' : 'space-y-2.5'} data-testid="inicio-semana">
      <div className="flex items-center justify-between gap-2">
        <span className="font-heading text-[15px] font-semibold">{rangoSemana(lunes)}</span>
        <div className="flex gap-1.5">
          <button onClick={() => onMover(-1)} aria-label="Semana anterior" className={enTarjeta ? flechaLimpia : flecha}><ChevronLeft className={enTarjeta ? 'h-5 w-5' : 'h-4 w-4'} /></button>
          <button onClick={() => onMover(1)} aria-label="Semana siguiente" className={enTarjeta ? flechaLimpia : flecha}><ChevronRight className={enTarjeta ? 'h-5 w-5' : 'h-4 w-4'} /></button>
        </div>
      </div>
      <div className={enTarjeta ? 'grid grid-cols-7' : 'grid grid-cols-7 rounded-[20px] border bg-card px-2 py-3 shadow-card'}>
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(lunes, i); const ds = ymd(d);
          const { puntos, total } = cosasDe(ds);
          const sel = ds === ymd(dia); const esHoy = ds === hoy;
          return (
            <button key={ds} onClick={() => onDia(d)} aria-pressed={sel} data-testid="inicio-dia"
              aria-label={`${DIAS[d.getDay()]} ${d.getDate()}, ${total ? `${total} ${total === 1 ? 'actividad' : 'actividades'}` : 'libre'}`}
              className="group min-w-0 rounded-xl py-0.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a5df]">
              <span className={`block text-[11px] uppercase tracking-[0.06em] ${esHoy ? 'font-semibold text-[#b45309] dark:text-[#f5b56b]' : 'font-medium text-muted-foreground'}`}>
                {esHoy ? 'Hoy' : DIA_CORTO[d.getDay()]}
              </span>
              <span className={`mx-auto mt-1.5 grid h-9 w-9 sm:h-[42px] sm:w-[42px] place-items-center rounded-full font-heading text-[17px] sm:text-[19px] font-semibold tabular-nums transition-colors ${sel ? 'bg-[#1e395e] text-white dark:bg-[#3cbef6] dark:text-[#0a1220]' : esHoy ? 'text-[#b45309] dark:text-[#f5b56b] group-hover:bg-muted' : 'group-hover:bg-muted'}`}>
                {d.getDate()}
              </span>
              <span className="mt-[7px] flex h-1.5 justify-center gap-[3px]">
                {puntos.slice(0, 3).map((rojo, k) => <i key={k} className={`h-[5px] w-[5px] rounded-full ${rojo ? 'bg-[#dc2626]' : 'bg-[#00a5df]'}`} />)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Vacaciones en Inicio: lo que espera su aprobación, su próxima solicitud y
// quién del equipo falta esta semana (vacas = calendario de la semana). En PC
// va en una columna a la derecha del día; en el teléfono, debajo.
function CuadroVacaciones({ vacas, lunes }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [porAprobar, setPorAprobar] = useState([]);
  const [mias, setMias] = useState([]);
  useEffect(() => {
    api.get('/vacations/to-review').then(({ data }) => setPorAprobar(data)).catch(() => {});
    api.get('/vacations/mine').then(({ data }) => setMias(data)).catch(() => {});
  }, []);
  const hoy = ymd(new Date());
  const proxima = mias.filter((v) => ['pending', 'approved'].includes(v.status) && v.end_date >= hoy)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const ini = ymd(lunes); const fin = ymd(addDays(lunes, 6));
  const faltan = vacas.filter((v) => v.user_id !== user?.id && v.status === 'approved' && v.start_date <= fin && v.end_date >= ini);
  const rango = (v) => rangoCortoCal({ date: v.start_date, end_date: v.end_date });
  const corto = (n) => (n || '').split(' ').slice(0, 2).join(' ');
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.1 }}
      className="min-w-0 rounded-[18px] bg-card border shadow-card p-4 sm:p-5 xl:sticky xl:top-4" data-testid="inicio-vacaciones">
      <div className="flex items-center gap-2.5">
        <span className="h-9 w-9 rounded-full grid place-items-center bg-[rgba(236,144,50,0.14)]"><Palmtree className="h-4 w-4 text-[#ec9032]" /></span>
        <h2 className="font-heading font-semibold flex-1">Vacaciones</h2>
        <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/vacaciones')}>Pedir</Button>
      </div>
      {/* minmax(0,1fr): un nombre largo se corta con "…" en vez de ensanchar el cuadro */}
      <div className={`mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 ${porAprobar.length ? 'md:grid-cols-3' : 'md:grid-cols-2'} xl:grid-cols-[minmax(0,1fr)] xl:gap-5`}>
      {porAprobar.length > 0 && (
        <button onClick={() => navigate('/vacaciones')} className="w-full self-start text-left rounded-xl border border-[#ec9032]/50 bg-[rgba(236,144,50,0.07)] p-3 flex items-center gap-3" data-testid="inicio-vacaciones-aprobar">
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium truncate">{porAprobar.length} {porAprobar.length === 1 ? 'solicitud' : 'solicitudes'} por aprobar</span>
            <span className="block text-xs text-muted-foreground truncate">{porAprobar.slice(0, 3).map((v) => corto(v.user_name)).join(', ')}{porAprobar.length > 3 ? ' y más' : ''}</span>
          </span>
          <span className="text-xs font-semibold text-[#ec9032] shrink-0">Revisar</span>
        </button>
      )}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tu próxima solicitud</p>
        {proxima ? (
          <p className="text-sm mt-1">{proxima.type} · {rango(proxima)}
            <span className={`ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 ${proxima.status === 'approved' ? 'bg-[rgba(22,163,74,0.12)] text-[#16a34a]' : 'bg-[rgba(236,144,50,0.14)] text-[#ec9032]'}`}>
              {proxima.status === 'approved' ? 'Aprobada' : 'Esperando aprobación'}
            </span>
          </p>
        ) : <p className="text-sm text-muted-foreground mt-1">No tienes solicitudes pendientes.</p>}
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Faltan esta semana</p>
        {faltan.length ? (
          <ul className="mt-1 space-y-1">
            {faltan.slice(0, 5).map((v) => (
              <li key={v.id} className="flex items-center gap-2 text-sm"><span className="flex-1 min-w-0 truncate">{corto(v.user_name)}</span><span className="text-xs text-muted-foreground shrink-0 whitespace-nowrap">{v.type} · {rango(v)}</span></li>
            ))}
            {faltan.length > 5 && <li className="text-xs text-muted-foreground">y {faltan.length - 5} más</li>}
          </ul>
        ) : <p className="text-sm text-muted-foreground mt-1">Nadie de tu equipo falta esta semana.</p>}
      </div>
      </div>
    </motion.section>
  );
}

// ── Inicio en el teléfono ───────────────────────────────────────────────────

// "9:00 p. m." -> ["9:00", "p.m."]; en 24 h solo la hora.
const horaPartida = (h) => {
  const [n, ...r] = fmtHora(h).split(' ');
  return [n, r.join('').replace(/\s/g, '')];
};
const iniciales = (n) => (n || '').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
// "4 de vacaciones · 2 permisos · 1 incapacidad"
const resumenTipos = (lista) => {
  const c = {};
  lista.forEach((v) => { const t = (v.type || 'Vacaciones').toLowerCase(); c[t] = (c[t] || 0) + 1; });
  const plural = (t, n) => (t === 'vacaciones' ? 'de vacaciones' : n === 1 || t.endsWith('s') ? t : (/[aeiou]$/.test(t) ? `${t}s` : `${t}es`));
  return Object.entries(c).map(([t, n]) => `${n} ${plural(t, n)}`).join(' · ');
};

// Lo que ya está aprobado cuenta como ausente; lo que espera aprobación va aparte.
const partirAusentes = (lista) => ({ ausentes: lista.filter((v) => v.status !== 'pending'), pendientes: lista.filter((v) => v.status === 'pending') });

// Quién del equipo falta el día elegido (vacaciones, permisos, incapacidades):
// avatares con iniciales y, al tocar, la lista.
function TarjetaAusentes({ lista, esHoy, dia }) {
  const navigate = useNavigate();
  const [abierta, setAbierta] = useState(false);
  if (!lista.length) return null;
  const cuando = esHoy ? 'hoy' : `el ${DIAS[dia.getDay()]} ${dia.getDate()}`;
  const { ausentes, pendientes } = partirAusentes(lista);
  const caras = ausentes.length ? ausentes : pendientes;
  const detalle = [ausentes.length && resumenTipos(ausentes), pendientes.length && `${pendientes.length} por aprobar`].filter(Boolean).join(' · ');
  return (
    <section className="rounded-[20px] border bg-card shadow-card" data-testid="inicio-ausentes">
      <button type="button" onClick={() => setAbierta((x) => !x)} aria-expanded={abierta}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className="flex shrink-0 -space-x-2">
          {caras.slice(0, 3).map((v) => (
            <span key={v.id} className="grid h-9 w-9 place-items-center rounded-full border-2 border-card bg-[#fde9d3] text-[11px] font-semibold text-[#9a5a12] dark:bg-[#4a2f12] dark:text-[#f5b56b]">{iniciales(v.user_name)}</span>
          ))}
          {caras.length > 3 && (
            <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-card bg-muted text-[11px] font-semibold text-muted-foreground">+{caras.length - 3}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-[15px] font-semibold">{ausentes.length ? `${ausentes.length} ${ausentes.length === 1 ? 'ausente' : 'ausentes'} ${cuando}` : `Nadie falta ${cuando}`}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{detalle}</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && (
        <ul className="space-y-2 border-t px-4 py-3">
          {lista.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => navigate('/vacaciones')} className="flex w-full items-center gap-2 text-left text-sm">
                <span className="min-w-0 flex-1 truncate">{(v.user_name || '').split(' ').slice(0, 2).join(' ')}</span>
                <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                  {v.type || 'Vacaciones'} · {rangoCortoCal({ date: v.start_date, end_date: v.end_date })}{v.status === 'pending' ? ' · por aprobar' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Vista Lista del día: lo de todo el día primero, luego por hora; las tareas
// y los vencimientos con su color.
function ListaDia({ evs, ds, tareas, vences, onNuevo, onEvento, onTarea, onVence, isDark }) {
  const filas = [
    ...evs.map((a) => {
      const largo = esVariosDias(a) || a.all_day;
      return {
        id: `a-${a.id}-${a.date}`, orden: largo ? '00:00' : a.start_time, color: a.mant ? '#7c3aed' : (a.color || catStyle(a.category, isDark).solid),
        hora: largo ? 'Todo el día' : fmtHora(a.start_time), fin: largo ? (esVariosDias(a) ? rangoCortoCal(a) : '') : fmtHora(a.end_time),
        titulo: (a.title || '').trim(), mant: a.mant, onClick: () => onEvento(a),
      };
    }),
    ...tareas.filter((t) => t.fecha_limite === ds).map((t) => ({
      id: `t-${t.id}`, orden: '23:58', color: t.vencida ? '#dc2626' : '#ec9032', hora: 'Tarea', fin: t.estado === 'cerrada' ? 'terminada' : 'fecha límite', titulo: t.titulo, onClick: () => onTarea(t),
    })),
    ...vences.map((v) => ({ id: v.id, orden: v.hora || '23:59', color: '#dc2626', hora: v.hora ? fmtHora(v.hora) : 'Hoy', fin: 'vence', titulo: v.texto, onClick: () => onVence(v) })),
  ].sort((a, b) => a.orden.localeCompare(b.orden));
  if (!filas.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[20px] border bg-card px-4 py-6 text-center shadow-card">
        <p className="text-sm text-muted-foreground">No hay actividades este día</p>
        {onNuevo && (
          <button type="button" onClick={onNuevo} data-testid="inicio-vacio-crear"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold text-[#1e395e] hover:bg-muted dark:text-[#3cbef6]">
            <Plus className="h-4 w-4" />Crear actividad
          </button>
        )}
      </div>
    );
  }
  return (
    <ul className="divide-y rounded-[20px] border bg-card shadow-card" data-testid="inicio-lista">
      {filas.map((f) => (
        <li key={f.id}>
          <button type="button" onClick={f.onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left">
            <span className="w-[74px] shrink-0">
              <span className="block text-[13px] font-semibold tabular-nums">{f.hora}</span>
              {f.fin && <span className="block text-[11.5px] text-muted-foreground tabular-nums">{f.fin}</span>}
            </span>
            <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: f.color }} />
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">
              {f.mant && <Wrench className="mr-1 inline h-3.5 w-3.5 text-[#7c3aed]" />}{f.titulo}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}

// ── Inicio en la computadora ────────────────────────────────────────────────

const TIPO_COLOR = {
  vacaciones: 'bg-[rgba(236,144,50,0.14)] text-[#c2410c] dark:text-[#f5b56b]',
  permiso: 'bg-[rgba(124,58,237,0.12)] text-[#6d28d9] dark:text-[#c4b5fd]',
  incapacidad: 'bg-[rgba(220,38,38,0.1)] text-[#b91c1c] dark:text-[#fca5a5]',
};

// Semana en cuadros: cada día con hasta 2 actividades y cuántos faltan.
function SemanaCuadros({ lunes, dia, onDia, onMover, evsDe, ausentesDe, onAgenda }) {
  const hoy = ymd(new Date());
  const flecha = 'grid h-9 w-9 place-items-center rounded-full text-foreground hover:bg-muted';
  return (
    <section className="min-w-0 rounded-[20px] border bg-card p-5 shadow-card" data-testid="inicio-semana">
      <div className="mb-4 flex items-center gap-2">
        <h2 className="flex-1 font-heading text-[18px] font-semibold">{rangoSemana(lunes)}</h2>
        <button onClick={() => onMover(-1)} aria-label="Semana anterior" className={flecha}><ChevronLeft className="h-5 w-5" /></button>
        <button onClick={() => onMover(1)} aria-label="Semana siguiente" className={flecha}><ChevronRight className="h-5 w-5" /></button>
        <button onClick={onAgenda} className="ml-2 text-sm font-semibold text-[#1e395e] hover:underline dark:text-[#3cbef6]">Abrir agenda</button>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(lunes, i); const ds = ymd(d);
          const sel = ds === ymd(dia); const esHoy = ds === hoy;
          const evs = evsDe(ds); const faltan = ausentesDe(ds);
          return (
            <button key={ds} onClick={() => onDia(d)} aria-pressed={sel} data-testid="inicio-dia"
              aria-label={`${DIAS[d.getDay()]} ${d.getDate()}, ${evs.length ? `${evs.length} ${evs.length === 1 ? 'actividad' : 'actividades'}` : 'libre'}`}
              className={`flex min-h-[96px] min-w-0 flex-col rounded-[14px] border p-2 xl:min-h-[132px] xl:p-2.5 text-left transition-colors ${sel ? 'border-transparent bg-[#1e395e] text-white dark:bg-[#3cbef6] dark:text-[#0a1220]' : 'bg-card hover:bg-muted/50'}`}>
              <span className={`truncate text-[11px] xl:text-[12px] font-semibold uppercase tracking-[0.04em] ${sel ? '' : esHoy ? 'text-[#b45309] dark:text-[#f5b56b]' : 'text-muted-foreground'}`}>{esHoy ? 'Hoy' : DIA_CORTO[d.getDay()]}</span>
              <span className="font-heading text-[20px] font-semibold leading-tight tabular-nums xl:text-[22px]">{d.getDate()}</span>
              <span className="mt-2 flex h-1.5 gap-[3px] xl:hidden">
                {evs.slice(0, 3).map((a) => <i key={`${a.id}-${a.date}`} className={`h-[5px] w-[5px] rounded-full ${sel ? 'bg-white' : 'bg-[#00a5df]'}`} />)}
              </span>
              <span className="mt-1.5 hidden min-w-0 flex-col gap-1 xl:flex">
                {evs.slice(0, 2).map((a) => (
                  <span key={`${a.id}-${a.date}`} className={`truncate rounded-[6px] px-1.5 py-[3px] text-[11.5px] font-medium ${sel ? 'bg-white/15' : 'bg-[rgba(0,165,223,0.12)] text-[#1e395e] dark:text-[#3cbef6]'}`}>{(a.title || '').trim()}</span>
                ))}
                {evs.length > 2 && <span className={`text-[11px] font-medium ${sel ? 'opacity-80' : 'text-muted-foreground'}`}>+{evs.length - 2} más</span>}
              </span>
              {faltan > 0 && (
                <span title={`${faltan} ${faltan === 1 ? 'ausente' : 'ausentes'}`}
                  className={`mt-auto inline-flex items-center gap-1 whitespace-nowrap pt-1.5 text-[12px] font-semibold ${sel ? '' : 'text-[#c2410c] dark:text-[#f5b56b]'}`}>
                  <Palmtree className="h-3.5 w-3.5 shrink-0" />{faltan}<span className="hidden 2xl:inline">{faltan === 1 ? ' ausente' : ' ausentes'}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// La actividad de ahora (con su avance) o la próxima, con el botón para tomar nota.
function TarjetaAhora({ ev, enCurso, faltan, onAbrir, onNota }) {
  const ahora = new Date(); const m = ahora.getHours() * 60 + ahora.getMinutes();
  const avance = enCurso ? Math.min(100, Math.max(0, ((m - minDeHora(ev.start_time)) / Math.max(1, minDeHora(ev.end_time) - minDeHora(ev.start_time))) * 100)) : 0;
  return (
    <section className="rounded-[20px] border border-l-4 border-l-[#00a5df] bg-card p-5 shadow-card" data-testid="inicio-ahora">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(0,165,223,0.12)] px-2.5 py-1 text-[13px] font-semibold text-[#0077a8] dark:text-[#3cbef6]">
          <span className={`h-2 w-2 rounded-full bg-[#00a5df] ${enCurso ? 'animate-pulse' : ''}`} />{enCurso ? 'Ahora' : 'Próxima'}
        </span>
        <span className="text-[13px] font-semibold text-[#c2410c] dark:text-[#f5b56b]">{enCurso ? `hasta las ${fmtHora(ev.end_time)}` : faltaTexto(faltan)}</span>
      </div>
      <button type="button" onClick={onAbrir} data-testid="inicio-proxima" className="mt-3 block w-full text-left">
        <span className="block truncate font-heading text-[20px] font-semibold">{ev.title.trim()}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{fmtHora(ev.start_time)} – {fmtHora(ev.end_time)}</span>
      </button>
      {enCurso && <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[#0089c2]" style={{ width: `${avance}%` }} /></div>}
      {!ev.mant && (
        <button type="button" onClick={onNota} aria-label={`Tomar nota en ${ev.title.trim()}`} data-testid="inicio-proxima-nota" data-tour="inicio-nota"
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[rgba(236,144,50,0.14)] text-[15px] font-semibold text-[#c2410c] hover:bg-[rgba(236,144,50,0.22)] dark:text-[#f5b56b]">
          <PenLine className="h-4 w-4" />Tomar nota
        </button>
      )}
    </section>
  );
}

// Quién falta el día elegido, con su tipo; y lo que espera su aprobación.
function AusentesInicio({ lista, esHoy, dia }) {
  const navigate = useNavigate();
  const [porAprobar, setPorAprobar] = useState([]);
  useEffect(() => { api.get('/vacations/to-review').then(({ data }) => setPorAprobar(data)).catch(() => {}); }, []);
  const cuando = esHoy ? 'hoy' : `el ${DIAS[dia.getDay()]} ${dia.getDate()}`;
  const { ausentes, pendientes } = partirAusentes(lista);
  return (
    <section className="rounded-[20px] border bg-card p-5 shadow-card" data-testid="inicio-ausentes">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-[17px] font-semibold">{ausentes.length ? `${ausentes.length} ${ausentes.length === 1 ? 'ausente' : 'ausentes'} ${cuando}` : `Nadie falta ${cuando}`}</h2>
          {lista.length > 0 && <p className="text-[13px] text-muted-foreground">{[ausentes.length && resumenTipos(ausentes), pendientes.length && `${pendientes.length} por aprobar`].filter(Boolean).join(' · ')}</p>}
        </div>
        <button onClick={() => navigate('/vacaciones')} className="shrink-0 pt-0.5 text-sm font-semibold text-[#1e395e] hover:underline dark:text-[#3cbef6]">Ver todas</button>
      </div>
      {porAprobar.length > 0 && (
        <button onClick={() => navigate('/vacaciones')} className="mt-3 flex w-full items-center gap-2 rounded-xl border border-[#ec9032]/50 bg-[rgba(236,144,50,0.07)] px-3 py-2 text-left text-sm" data-testid="inicio-vacaciones-aprobar">
          <span className="min-w-0 flex-1 truncate font-medium">{porAprobar.length} {porAprobar.length === 1 ? 'solicitud' : 'solicitudes'} por aprobar</span>
          <span className="shrink-0 text-xs font-semibold text-[#ec9032]">Revisar</span>
        </button>
      )}
      {lista.length > 0 && (
        <ul className="mt-2 max-h-[372px] divide-y overflow-y-auto">
          {lista.map((v) => {
            const t = (v.type || 'Vacaciones');
            return (
              <li key={v.id} className="flex items-center gap-3 py-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#fde9d3] text-[11px] font-semibold text-[#9a5a12] dark:bg-[#4a2f12] dark:text-[#f5b56b]">{iniciales(v.user_name)}</span>
                <span className="min-w-0 flex-1 truncate text-[15px]">{(v.user_name || '').split(' ').slice(0, 2).join(' ')}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${TIPO_COLOR[t.toLowerCase()] || TIPO_COLOR.vacaciones}`}>{t}{v.status === 'pending' ? ' · por aprobar' : ''}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Lo que viene el día siguiente, para no sorprenderse.
function TarjetaManana({ dia, evs, ausentes, esHoy, onClick }) {
  const partes = [evs ? `${evs} ${evs === 1 ? 'actividad' : 'actividades'}` : 'Sin actividades'];
  if (ausentes) partes.push(`${ausentes} ${ausentes === 1 ? 'ausente' : 'ausentes'}`);
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-[20px] border bg-card px-5 py-4 text-left shadow-card hover:bg-muted/40" data-testid="inicio-manana">
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{esHoy ? 'Mañana · ' : ''}{DIA_CORTO[dia.getDay()]} {dia.getDate()}</span>
        <span className="block font-heading text-[16px] font-semibold">{partes.join(' · ')}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

// Lo que tiene fecha y hora para entregar o revisar: formularios y promociones.
function vencimientosDe(forms, promos) {
  const out = [];
  if (forms) {
    for (const a of [...(forms.pendientes || []), ...(forms.proceso || []), ...(forms.devueltos || [])]) {
      if (!a.vence) continue;
      out.push({ id: `f-${a.id}`, fecha: a.vence.slice(0, 10), hora: a.vence.slice(11, 16), texto: `Vence: ${a.titulo}`, ruta: `/mis-formularios/${a.id}` });
    }
  }
  if (promos?.rol) {
    const rev = promos.rol === 'revisor';
    for (const p of promos.publicaciones || []) {
      const v = rev ? (p.por_revisar ? p.vence_revision : null) : (p.pendientes ? p.vence_respuesta : null);
      if (!v) continue;
      out.push({ id: `p-${p.id}`, fecha: v.slice(0, 10), hora: v.slice(11, 16), texto: `${rev ? 'Revisar' : 'Contestar'}: ${p.titulo}`, ruta: `/formularios/custom/${p.id}${rev ? '?tab=revision' : ''}` });
    }
  }
  return out;
}

// Esqueleto del Inicio mientras llega la primera carga: misma forma que la
// pantalla real (saludo, semana, lista) para que no «salte» al aparecer.
function EsqueletoInicio({ movil }) {
  const b = 'animate-pulse rounded-lg bg-muted';
  const tarjeta = 'rounded-[22px] border bg-card shadow-card';
  return (
    <div className={movil ? 'space-y-3.5 pb-24 pt-1' : 'mx-auto max-w-[1400px] space-y-5 pt-1'} data-testid="inicio-esqueleto" aria-busy="true" aria-label="Cargando">
      <div className={`${tarjeta} px-5 pb-5 pt-8`}>
        <div className={`${b} h-3 w-36`} />
        <div className={`${b} mt-3 h-8 w-56`} />
        <div className={`${b} mt-4 h-7 w-52 rounded-full`} />
        {!movil && <div className={`${b} mt-4 h-3 w-80`} />}
      </div>
      <div className={movil ? 'space-y-3.5' : 'grid grid-cols-[minmax(0,1fr)_340px] gap-5'}>
        <div className="space-y-3.5">
          <div className={`${tarjeta} p-4`}>
            <div className="flex justify-between"><div className={`${b} h-4 w-36`} /><div className={`${b} h-4 w-14`} /></div>
            <div className="mt-4 grid grid-cols-7 gap-2">{Array.from({ length: 7 }, (_, i) => <div key={i} className={`${b} ${movil ? 'h-12' : 'h-24'} rounded-xl`} />)}</div>
          </div>
          <div className={`${b} h-6 w-44`} />
          {[0, 1, 2].map((i) => <div key={i} className={`${tarjeta} flex items-center gap-3 p-4`}><div className={`${b} h-10 w-10 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${b} h-3.5 w-2/3`} /><div className={`${b} h-3 w-1/3`} /></div></div>)}
        </div>
        {!movil && <div className={`${tarjeta} h-48 p-4`}><div className={`${b} h-4 w-32`} /><div className={`${b} mt-4 h-10 w-full`} /><div className={`${b} mt-3 h-8 w-full`} /></div>}
      </div>
    </div>
  );
}

// Últimos datos del Inicio en memoria: al volver a la pantalla se muestra
// enseguida con ellos (sin esqueleto) y se actualiza por detrás.
// También en sessionStorage: si la app se recarga sola (p. ej. tras una
// actualización) se muestra enseguida con lo último, sin esqueleto.
const CLAVE_MEMORIA = 'herco_inicio_memoria';
const memoria = (() => { try { return JSON.parse(sessionStorage.getItem(CLAVE_MEMORIA)) || {}; } catch (e) { return {}; } })();
const guardarMemoria = () => { try { sessionStorage.setItem(CLAVE_MEMORIA, JSON.stringify(memoria)); } catch (e) { /* lleno: solo en memoria */ } };

export default function Dashboard() {
  const navidad = useNavidad();
  const { user } = useAuth();
  // otra persona en el mismo navegador: no reutilizar lo guardado
  if (memoria.uid !== user?.id) { Object.keys(memoria).forEach((k) => delete memoria[k]); memoria.uid = user?.id; guardarMemoria(); }
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const conAgenda = puede(user, 'agenda'); // sin Agenda en su perfil no ve actividades
  const [dia, setDia] = useState(() => new Date());
  // cada minuto, para que "en 25 min" y la próxima actividad se mantengan al día
  const [, setMinuto] = useState(0);
  useEffect(() => { const t = setInterval(() => setMinuto((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const lunes = startOfWeek(dia);
  const ini = ymd(lunes); const fin = ymd(addDays(lunes, 6));
  const [acts, setActs] = useState(() => memoria.acts || []);
  const [tareas, setTareas] = useState(() => memoria.tareas || []);
  const [mants, setMants] = useState(() => memoria.mants || { ahora: '', mantenimientos: [] });
  const [vacas, setVacas] = useState(() => memoria.vacas || []);
  const [forms, setForms] = useState(() => memoria.forms ?? null);
  const [promos, setPromos] = useState(() => memoria.promos ?? null);
  const [modalOpen, setModalOpen] = useState(false);
  const [contTareas, setContTareas] = useState(() => memoria.contTareas ?? null);
  const [contForms, setContForms] = useState(() => memoria.contForms ?? null);
  // la primera carga se espera entera (con esqueleto) para que la pantalla no se llene a pedazos
  const [listo, setListo] = useState(() => !!memoria.listo);
  const primeras = useRef([]);
  const guarda = (k, set) => (v) => { memoria[k] = v; guardarMemoria(); set(v); };
  useEffect(() => {
    const ps = [];
    if (puedeVerTareas(user)) ps.push(api.get('/tareas/contador').then(({ data }) => guarda('contTareas', setContTareas)(data.pendientes || 0)).catch(() => {}));
    if (puede(user, 'mis_formularios')) ps.push(api.get('/formularios-v2/mis/contador').then(({ data }) => guarda('contForms', setContForms)((data.formularios || []).reduce((n, f) => n + (f.pendientes || 0), 0))).catch(() => {})); // igual que el número del menú
    if (!listo) primeras.current.push(...ps);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editing, setEditing] = useState(null);
  const [pendingDate, setPendingDate] = useState(ymd(new Date()));
  const [pendingTime, setPendingTime] = useState('09:00');
  const [mantSel, setMantSel] = useState(null);
  // ficha de la actividad con sus notas (foco: abrir directo en el cuadro para escribir)
  const [ficha, setFicha] = useState(null);
  const [conteoNotas, setConteoNotas] = useState(() => memoria.conteoNotas || {});
  const [pc, setPc] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  // en el teléfono el Inicio tiene su propio acomodo (tarjetas, Lista / Horario y botón +)
  const [movil, setMovil] = useState(() => window.matchMedia('(max-width: 1279px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(max-width: 1279px)'); const f = () => setMovil(m.matches);
    m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  const [vistaDia, setVistaDia] = useState(() => localStorage.getItem('herco_inicio_vista') || 'lista');
  const cambiarVista = (v) => { setVistaDia(v); localStorage.setItem('herco_inicio_vista', v); };
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)'); const f = () => setPc(m.matches);
    m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);

  const load = useCallback(async () => {
    const r = `start=${ini}&end=${fin}`;
    // todo a la vez (antes iba una petición tras otra) y se pinta junto
    const [a, t, m, v] = await Promise.allSettled([
      api.get(`/activities?${r}`), api.get(`/tareas/agenda?${r}`), api.get(`/mantenimiento/agenda?${r}`),
      canAccessVacaciones(user) ? api.get(`/vacations/calendar?${r}`) : Promise.resolve({ data: [] }),
    ]);
    const evs = a.status === 'fulfilled' ? a.value.data : [];
    guarda('acts', setActs)(evs);
    guarda('tareas', setTareas)(t.status === 'fulfilled' ? t.value.data : []);
    guarda('mants', setMants)(m.status === 'fulfilled' ? m.value.data : { ahora: '', mantenimientos: [] });
    guarda('vacas', setVacas)(v.status === 'fulfilled' ? v.value.data : []);
    const ids = [...new Set(evs.map((x) => x.id))];
    if (ids.length) api.get(`/activities/notas/conteo?ids=${ids.join(',')}`).then(({ data: c }) => guarda('conteoNotas', setConteoNotas)(c)).catch(() => {});
  }, [ini, fin, user]);
  useEffect(() => { if (conAgenda) { const p = load(); if (!listo) primeras.current.push(p); } }, [load, conAgenda]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!conAgenda) return;
    const ps = [api.get('/promo-tareas/mias').then(({ data }) => guarda('promos', setPromos)(data)).catch(() => {})];
    if (puede(user, 'mis_formularios')) ps.push(api.get('/formularios-v2/mis').then(({ data }) => guarda('forms', setForms)(data)).catch(() => {}));
    if (!listo) primeras.current.push(...ps);
  }, [user, conAgenda]); // eslint-disable-line react-hooks/exhaustive-deps
  useActividadGuardada(load); // la que se creó desde el perfil de alguien
  // se muestra cuando llegó todo, o a los 4 s como mucho (nunca se queda colgado)
  useEffect(() => {
    if (memoria.listo) return undefined;
    let vivo = true;
    const tope = new Promise((r) => setTimeout(r, 4000));
    // queda «listo» aunque se haya salido antes: al volver se muestra con lo que llegó
    Promise.race([Promise.allSettled(primeras.current), tope]).then(() => { memoria.listo = true; guardarMemoria(); if (vivo) setListo(true); });
    return () => { vivo = false; };
  }, []);
  // guarda lo último para la próxima vez que se abra el Inicio
  useEffect(() => { Object.assign(memoria, { acts, tareas, mants, vacas, forms, promos, contTareas, contForms, conteoNotas }); guardarMemoria(); },
    [acts, tareas, mants, vacas, forms, promos, contTareas, contForms, conteoNotas]);

  const recargarNotas = () => {
    const ids = [...new Set(acts.map((a) => a.id))];
    if (ids.length) api.get(`/activities/notas/conteo?ids=${ids.join(',')}`).then(({ data: c }) => setConteoNotas(c)).catch(() => {});
  };
  const enCalendario = [...acts.map((a) => ({ ...a, notas: conteoNotas[claveNotas(a)] || 0 })), ...mants.mantenimientos.map((m) => mantComoActividad(m, mants.ahora))];
  const vences = vencimientosDe(forms, promos);
  // vacaciones y permisos del equipo (las propias aprobadas ya salen como actividad)
  const ausencias = (ds) => vacas.filter((v) => v.user_id !== user?.id && v.start_date <= ds && ds <= v.end_date).map((v) => ({
    id: `v-${v.id}`, color: '#ec9032', icono: Palmtree, onClick: () => navigate('/vacaciones'),
    texto: `${v.user_name?.split(' ').slice(0, 2).join(' ')} · ${(v.type || 'Vacaciones').toLowerCase()}${v.status === 'pending' ? ' (por aprobar)' : ''}`,
  }));
  const cosasDe = (ds) => {
    const evs = enCalendario.filter((a) => ocupaDia(a, ds));
    const rojos = vences.filter((v) => v.fecha === ds).length + tareas.filter((t) => t.fecha_limite === ds && t.estado !== 'cerrada').length;
    // los vencimientos primero, para que el puntito rojo no se quede fuera de los 3
    return { puntos: [...Array(rojos).fill(true), ...evs.map(() => false)], total: evs.length + rojos };
  };

  // tocar una actividad abre su ficha con las notas; desde ahí se edita
  const openEvent = (ev, foco = false) => { if (ev.mant) { setMantSel(ev.datos); return; } setFicha({ ev, foco }); };
  const editar = (ev) => { setFicha(null); setEditing(ev); setModalOpen(true); };
  const openNew = (ds, t) => { setEditing(null); const f = typeof ds === 'string' ? ds : ymd(dia); setPendingDate(f); setPendingTime(t || horaSugerida(f)); setModalOpen(true); };

  // la actividad de ahora o la próxima de hoy, para la tarjetita del saludo
  const ahoraD = new Date(); const hoyDs = ymd(ahoraD); const ya = hhmm(ahoraD);
  const deHoy = enCalendario.filter((a) => a.date === hoyDs && !esVariosDias(a)).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const enCurso = deHoy.find((a) => a.start_time <= ya && ya < a.end_time);
  const sigue = deHoy.find((a) => a.start_time > ya);
  const destacada = enCurso || sigue;
  const faltan = sigue && !enCurso ? minDeHora(sigue.start_time) - (ahoraD.getHours() * 60 + ahoraD.getMinutes()) : 0;

  // Recorrido de las notas (el mismo globo de Activos): la primera vez que entra
  const conNota = !!(destacada && !destacada.mant);
  const tourNotas = useTour('tour-inicio-notas', conAgenda && acts.length > 0);
  const pasosNotas = [
    ...(conNota ? [{ target: 'inicio-nota', titulo: 'Nuevo: notas en tus actividades',
      texto: 'Con el botón Nota anotas lo que se habló, acuerdos o pendientes de tu próxima actividad.' }] : []),
    { target: 'inicio-agenda', titulo: conNota ? 'En cualquier actividad' : 'Nuevo: notas en tus actividades',
      texto: 'Toca una actividad de tu agenda para abrir su ficha y ver o agregar notas. Cada nota dice quién la escribió y a qué hora.\n\nLas ven todos los participantes; marca "Solo para mí" si quieres que solo la veas tú.' },
  ];

  const ds = ymd(dia);
  const esHoy = ds === hoyDs;
  const delDia = enCalendario.filter((a) => ocupaDia(a, ds)).length;
  const vencesDia = vences.filter((v) => v.fecha === ds);

  const modales = (
    <>
      <ActivityModal open={modalOpen} onOpenChange={setModalOpen} activity={editing} defaultDate={pendingDate} defaultTime={pendingTime} onSaved={load} />
      <Tour tour={tourNotas} pasos={pasosNotas} />
      <FichaActividad ev={ficha?.ev} foco={ficha?.foco} pc={pc} onClose={() => setFicha(null)} onEditar={editar} onCambio={recargarNotas} />
      <MantResumen m={mantSel} ahora={mants.ahora} onClose={() => setMantSel(null)} onIr={(m) => { setMantSel(null); navigate(rutaMant(m)); }} />
    </>
  );

  if (!listo) return <EsqueletoInicio movil={movil} />;

  if (movil && conAgenda) {
    const ausentesDia = vacas.filter((v) => v.user_id !== user?.id && v.start_date <= ds && ds <= v.end_date);
    const evsDia = enCalendario.filter((a) => ocupaDia(a, ds));
    const [hNum, hSuf] = destacada ? horaPartida(destacada.start_time) : ['', ''];
    const tituloDia = esHoy ? `Hoy, ${DIAS[dia.getDay()]} ${dia.getDate()}` : capitalize(`${DIAS[dia.getDay()]} ${dia.getDate()} de ${MESES[dia.getMonth()]}`);
    const segm = (v) => `h-9 rounded-[10px] px-3.5 text-sm font-medium transition-colors ${vistaDia === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`;
    return (
      <div className="space-y-3.5 pb-24 pt-1" data-testid="inicio-movil">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
          className={`relative isolate overflow-hidden rounded-[22px] border bg-card px-5 pb-3.5 shadow-card ${navidad ? 'pt-7' : 'pt-4'}`}>
          {navidad && <Nieve copos={22} />}
          {navidad && <Luces />}
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{DIAS[ahoraD.getDay()]} {ahoraD.getDate()} de {MESES[ahoraD.getMonth()]}</p>
              <h1 className="font-heading text-[22px] font-semibold leading-[1.2] text-foreground">{greetingEs()}, {user?.name?.split(' ')[0]}</h1>
              {navidad && <SaludoNavidad className="mt-2.5 whitespace-nowrap !gap-1.5 !px-2.5 !py-1 !text-xs" />}
            </div>
            {navidad && <Arbolito className="h-[74px] w-[56px] shrink-0" />}
          </div>
        </motion.section>

        {destacada && (
          <div className="flex items-center gap-3 rounded-[20px] border bg-card p-3 shadow-card">
            <button type="button" onClick={() => openEvent(destacada)} data-testid="inicio-proxima" className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <span className="grid h-[60px] w-[66px] shrink-0 place-content-center rounded-[14px] bg-[rgba(0,165,223,0.12)] text-center text-[#1e395e] dark:text-[#3cbef6]">
                <span className="font-heading text-[19px] font-semibold leading-none tabular-nums">{hNum}</span>
                {hSuf && <span className="mt-1 text-[11px] font-medium leading-none">{hSuf}</span>}
              </span>
              <span className="min-w-0">
                <span className="block text-[12.5px] text-muted-foreground">
                  {enCurso ? <>Ahora · <span className="font-semibold text-[#c2410c] dark:text-[#f5b56b]">hasta las {fmtHora(enCurso.end_time)}</span></>
                    : <>Tu próxima actividad · <span className="font-semibold text-[#c2410c] dark:text-[#f5b56b]">{faltaTexto(faltan)}</span></>}
                </span>
                <span className="block truncate font-heading text-[16px] font-semibold">{destacada.title.trim()}</span>
              </span>
            </button>
            {!destacada.mant && (
              <button type="button" onClick={() => openEvent(destacada, true)} aria-label={`Tomar nota en ${destacada.title.trim()}`} data-testid="inicio-proxima-nota" data-tour="inicio-nota"
                className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-[14px] bg-[rgba(236,144,50,0.14)] px-4 text-[15px] font-semibold text-[#c2410c] dark:text-[#f5b56b]">
                <PenLine className="h-4 w-4" />Nota
              </button>
            )}
          </div>
        )}

        <TiraSemana enTarjeta lunes={lunes} dia={dia} onDia={setDia} onMover={(n) => setDia(addDays(dia, n * 7))} cosasDe={cosasDe} />

        {canAccessVacaciones(user) && <TarjetaAusentes lista={ausentesDia} esHoy={esHoy} dia={dia} />}

        <div className="flex items-end justify-between gap-3 px-1 pt-1.5">
          <div className="min-w-0">
            <h2 className="font-heading text-[20px] font-semibold leading-tight">{tituloDia}</h2>
            <p className="text-[13px] text-muted-foreground">
              {delDia} {delDia === 1 ? 'actividad' : 'actividades'}{vencesDia.length ? ` · ${vencesDia.length} ${vencesDia.length === 1 ? 'vencimiento' : 'vencimientos'}` : ''}
              {!esHoy && <button onClick={() => setDia(new Date())} className="ml-2 font-semibold text-[#0077a8] dark:text-[#3cbef6]">Ir a hoy</button>}
            </p>
          </div>
          <div className="flex shrink-0 rounded-[12px] bg-muted p-1" role="tablist" data-testid="inicio-vista">
            <button type="button" role="tab" aria-selected={vistaDia === 'lista'} onClick={() => cambiarVista('lista')} className={segm('lista')}>Lista</button>
            <button type="button" role="tab" aria-selected={vistaDia === 'horario'} onClick={() => cambiarVista('horario')} className={segm('horario')}>Horario</button>
          </div>
        </div>

        <div data-tour="inicio-agenda" data-testid="dashboard-today-activities-card">
          {vistaDia === 'lista' ? (
            <ListaDia onNuevo={() => openNew(ds)} evs={evsDia} ds={ds} tareas={tareas} vences={vencesDia} isDark={isDark}
              onEvento={openEvent} onTarea={(t) => navigate(`/tareas/${t.id}`)} onVence={(v) => navigate(v.ruta)} />
          ) : (
            <div className="rounded-[20px] border bg-card p-3 shadow-card">
              <DayView anchor={dia} activities={enCalendario} onEventClick={openEvent} onSlotClick={(d, t) => openNew(d, t)} onNuevoEnDia={(d) => openNew(d)}
                tareas={tareas} onTareaClick={(t) => navigate(`/tareas/${t.id}`)}
                vencimientos={vencesDia.map((v) => ({ ...v, onClick: () => navigate(v.ruta) }))} marcarAhora />
            </div>
          )}
        </div>

        <button type="button" onClick={() => openNew(ymd(dia))} aria-label="Nueva actividad" data-testid="dashboard-new-activity"
          style={{ bottom: 'calc(var(--barra-abajo, 0px) + 20px)' }} className="fixed right-5 z-40 grid h-14 w-14 place-items-center rounded-[18px] bg-[#1e395e] text-white shadow-[0_10px_24px_rgba(30,57,94,0.35)] active:scale-95 dark:bg-[#3cbef6] dark:text-[#0a1220]">
          <Plus className="h-6 w-6" />
        </button>
        {modales}
      </div>
    );
  }

  if (conAgenda) {
    const conVacas = canAccessVacaciones(user);
    const enFechas = (d) => vacas.filter((v) => v.user_id !== user?.id && v.start_date <= d && d <= v.end_date);
    const ausentesDe = (d) => partirAusentes(enFechas(d)).ausentes;
    const evsDe = (d) => enCalendario.filter((a) => ocupaDia(a, d)).sort((a, b) => (esVariosDias(a) ? '00:00' : a.start_time).localeCompare(esVariosDias(b) ? '00:00' : b.start_time));
    const sig = addDays(dia, 1); const sigDs = ymd(sig);
    const sigCargado = sigDs <= fin;
    const hoyEvs = enCalendario.filter((a) => ocupaDia(a, hoyDs)).length;
    const segm = (v) => `h-11 rounded-[12px] px-5 text-[15px] font-semibold transition-colors ${vistaDia === v ? 'bg-card text-foreground shadow-sm border' : 'text-muted-foreground hover:text-foreground'}`;
    return (
      <div className="mx-auto max-w-[1400px] space-y-5 pt-1" data-testid="inicio-pc">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
          className={`relative isolate overflow-hidden rounded-[22px] border bg-card px-7 pb-6 shadow-card ${navidad ? 'pt-9' : 'pt-6'}`}>
          {navidad && <Nieve copos={32} />}
          {navidad && <Luces focos={22} />}
          <div className="flex items-center gap-6">
            <div className="min-w-0">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{DIAS[ahoraD.getDay()]} {ahoraD.getDate()} de {MESES[ahoraD.getMonth()]}</p>
              <h1 className="font-heading text-3xl font-semibold text-foreground xl:text-[34px]">{greetingEs()}, {user?.name?.split(' ')[0]}</h1>
              {navidad && <SaludoNavidad className="mt-3 whitespace-nowrap text-[13px]" />}
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground" data-testid="inicio-resumen">
                {[
                  { n: hoyEvs, t: hoyEvs === 1 ? 'actividad hoy' : 'actividades hoy', ir: () => setDia(new Date()) },
                  conVacas && { n: ausentesDe(hoyDs).length, t: ausentesDe(hoyDs).length === 1 ? 'ausente' : 'ausentes', ir: () => navigate('/vacaciones') },
                  contTareas !== null && { n: contTareas, t: contTareas === 1 ? 'tarea pendiente' : 'tareas pendientes', ir: () => navigate('/tareas') },
                  contForms !== null && { n: contForms, t: contForms === 1 ? 'formulario por responder' : 'formularios por responder', ir: () => navigate('/mis-formularios') },
                ].filter(Boolean).map((d, k) => (
                  <React.Fragment key={d.t}>
                    {k > 0 && <span aria-hidden="true">·</span>}
                    <button type="button" onClick={d.ir} className="hover:text-foreground hover:underline">
                      <span className="font-semibold text-foreground tabular-nums">{d.n}</span> {d.t}
                    </button>
                  </React.Fragment>
                ))}
              </p>
            </div>
            <div className="flex min-w-0 flex-1 justify-center">{navidad && <Pesebre className="-my-3 h-auto w-[360px] max-w-full" />}</div>
            {navidad && <Arbolito className="h-[100px] w-[76px] shrink-0" />}
          </div>
        </motion.section>

        <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${destacada || conVacas ? 'lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]' : ''}`}>
          <div className="min-w-0 space-y-5">
            <SemanaCuadros lunes={lunes} dia={dia} onDia={setDia} onMover={(n) => setDia(addDays(dia, n * 7))}
              evsDe={evsDe} ausentesDe={(d) => (conVacas ? ausentesDe(d).length : 0)} onAgenda={() => navigate('/agenda')} />
            <div className="flex flex-wrap items-end gap-3 px-1">
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-[24px] font-semibold leading-tight">{esHoy ? `Hoy, ${DIAS[dia.getDay()]} ${dia.getDate()}` : capitalize(`${DIAS[dia.getDay()]} ${dia.getDate()} de ${MESES[dia.getMonth()]}`)}</h2>
                <p className="text-sm text-muted-foreground">
                  {delDia} {delDia === 1 ? 'actividad' : 'actividades'}{vencesDia.length ? ` · ${vencesDia.length} ${vencesDia.length === 1 ? 'vencimiento' : 'vencimientos'}` : ''}
                  {!esHoy && <button onClick={() => setDia(new Date())} className="ml-2 font-medium text-[#0077a8] hover:underline dark:text-[#3cbef6]">Ir a hoy</button>}
                </p>
              </div>
              <div className="flex items-center gap-1" role="tablist" data-testid="inicio-vista">
                <button type="button" role="tab" aria-selected={vistaDia === 'lista'} onClick={() => cambiarVista('lista')} className={segm('lista')}>Lista</button>
                <button type="button" role="tab" aria-selected={vistaDia === 'horario'} onClick={() => cambiarVista('horario')} className={segm('horario')}>Horario</button>
              </div>
              <Button onClick={() => openNew(ds)} className="h-11 rounded-[12px] bg-[#1e395e] px-5 text-[15px] text-white hover:bg-[#162c49]" data-testid="dashboard-new-activity"><Plus className="mr-1 h-4 w-4" /> Nueva actividad</Button>
            </div>
            <div data-tour="inicio-agenda" data-testid="dashboard-today-activities-card">
              {vistaDia === 'lista' ? (
                <ListaDia onNuevo={() => openNew(ds)} evs={evsDe(ds)} ds={ds} tareas={tareas} vences={vencesDia} isDark={isDark}
                  onEvento={openEvent} onTarea={(t) => navigate(`/tareas/${t.id}`)} onVence={(v) => navigate(v.ruta)} />
              ) : (
                <div className="rounded-[20px] border bg-card p-4 shadow-card">
                  <DayView anchor={dia} activities={enCalendario} onEventClick={openEvent} onSlotClick={(d, t) => openNew(d, t)} onNuevoEnDia={(d) => openNew(d)}
                    tareas={tareas} onTareaClick={(t) => navigate(`/tareas/${t.id}`)}
                    vencimientos={vencesDia.map((v) => ({ ...v, onClick: () => navigate(v.ruta) }))} marcarAhora />
                </div>
              )}
            </div>
          </div>
          {(destacada || conVacas) && (
            <div className="min-w-0 space-y-5 lg:sticky lg:top-4">
              {destacada && <TarjetaAhora ev={destacada} enCurso={!!enCurso} faltan={faltan} onAbrir={() => openEvent(destacada)} onNota={() => openEvent(destacada, true)} />}
              {conVacas && <AusentesInicio lista={enFechas(ds)} esHoy={esHoy} dia={dia} />}
              {sigCargado && <TarjetaManana dia={sig} esHoy={esHoy} evs={evsDe(sigDs).length} ausentes={conVacas ? ausentesDe(sigDs).length : 0} onClick={() => setDia(sig)} />}
            </div>
          )}
        </div>
        {modales}
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto pt-2 space-y-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="relative isolate flex flex-wrap items-end justify-between gap-x-4 gap-y-5">
        {navidad && <Nieve copos={16} />}
        <div className="flex min-w-0 items-start gap-4">
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{DIAS[ahoraD.getDay()]} {ahoraD.getDate()} de {MESES[ahoraD.getMonth()]}</p>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-foreground">
            {greetingEs()}, {user?.name?.split(' ')[0]} <span className="inline-block">👋</span>
          </h1>
          {navidad && <SaludoNavidad className="mt-2.5" />}
          {conAgenda && destacada && (
            <div className="mt-4 flex max-w-full items-center gap-2 rounded-[14px] border bg-card py-2.5 pl-2.5 pr-2.5 shadow-card w-fit">
            <button type="button" onClick={() => openEvent(destacada)} data-testid="inicio-proxima"
              className="flex min-w-0 items-center gap-3 rounded-[10px] pr-1 text-left">
              <span className="grid h-11 min-w-[56px] shrink-0 place-items-center rounded-[10px] bg-[rgba(0,165,223,0.12)] px-2 font-heading text-[15px] font-semibold tabular-nums text-[#1e395e] dark:text-[#3cbef6]">
                {fmtHora(destacada.start_time)}
              </span>
              <span className="min-w-0">
                <span className="block text-[11.5px] font-medium text-muted-foreground">
                  {enCurso ? <>Ahora · <span className="font-semibold text-[#ec9032]">hasta las {fmtHora(enCurso.end_time)}</span></>
                    : <>Tu próxima actividad · <span className="font-semibold text-[#ec9032]">{faltaTexto(faltan)}</span></>}
                </span>
                <span className="block truncate text-[14.5px] font-medium">{destacada.title.trim()}</span>
              </span>
            </button>
            {!destacada.mant && (
              <button type="button" onClick={() => openEvent(destacada, true)} aria-label={`Tomar nota en ${destacada.title.trim()}`} data-testid="inicio-proxima-nota" data-tour="inicio-nota"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-[rgba(236,144,50,0.13)] px-2.5 text-[13px] font-medium text-[#9a5a12] hover:bg-[rgba(236,144,50,0.22)] dark:text-[#f5b56b]">
                <PenLine className="h-4 w-4" /><span className="hidden sm:inline">Nota</span>
              </button>
            )}
            </div>
          )}
        </div>
        {navidad && <Arbolito className="mt-3 h-[84px] w-[64px] shrink-0 sm:h-[100px] sm:w-[76px]" />}
        </div>
        {conAgenda && (
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
            <Button onClick={() => openNew(ymd(dia))} className="h-11 sm:h-10 rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" data-testid="dashboard-new-activity"><Plus className="h-4 w-4 mr-1" /> Nueva actividad</Button>
            <Button variant="outline" onClick={() => navigate('/agenda')} className="h-11 sm:h-10 rounded-xl"><CalendarDays className="h-4 w-4 mr-1" /> Abrir agenda</Button>
          </div>
        )}
      </motion.div>

      {conAgenda ? (
        <>
          <TiraSemana lunes={lunes} dia={dia} onDia={setDia} onMover={(n) => setDia(addDays(dia, n * 7))} cosasDe={cosasDe} />
          <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 items-start ${canAccessVacaciones(user) ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
          <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.06 }}
            className="rounded-[18px] bg-card border shadow-card p-4 sm:p-5 min-w-0" data-testid="dashboard-today-activities-card" data-tour="inicio-agenda">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="font-heading text-lg font-semibold">{esHoy ? 'Hoy, ' : ''}{(esHoy ? (s) => s : capitalize)(`${DIAS[dia.getDay()]} ${dia.getDate()} de ${MESES[dia.getMonth()]}`)}</h2>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  {delDia} {delDia === 1 ? 'actividad' : 'actividades'}{vencesDia.length ? ` · ${vencesDia.length} ${vencesDia.length === 1 ? 'vencimiento' : 'vencimientos'}` : ''}
                </span>
                {!esHoy && <button onClick={() => setDia(new Date())} className="text-xs font-medium text-[#0077a8] hover:underline dark:text-[#3cbef6]">Ir a hoy</button>}
              </div>
            </div>
            <DayView anchor={dia} activities={enCalendario} onEventClick={openEvent} onSlotClick={(d, t) => openNew(d, t)} onNuevoEnDia={(d) => openNew(d)}
              tareas={tareas} onTareaClick={(t) => navigate(`/tareas/${t.id}`)} extrasDia={ausencias(ds)}
              vencimientos={vencesDia.map((v) => ({ ...v, onClick: () => navigate(v.ruta) }))} marcarAhora />
          </motion.section>
          {canAccessVacaciones(user) && <CuadroVacaciones vacas={vacas} lunes={lunes} />}
          </div>
        </>
      ) : (
        <>
          <PromosPendientes />
          <FormulariosInicio />
          <TareasInicio />
        </>
      )}

      {modales}
    </div>
  );
}
